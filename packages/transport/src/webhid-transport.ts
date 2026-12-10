import {
  detectBestChannelKind,
  inspectHidCollections,
  listAvailableChannels,
  padPayload,
  resolveChannelLayout,
} from "./descriptor.js";
import {
  type ChannelLayout,
  type DescriptorSummary,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  type HidChannelKind,
  type InputReportListener,
  type ITransport,
  STEELSERIES_VENDOR_ID,
  TransportError,
} from "./types.js";

const CHANNEL_FILTERS: Record<HidChannelKind, HIDDeviceFilter[]> = {
  control: [
    {
      vendorId: STEELSERIES_VENDOR_ID,
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
    },
  ],
  asyncEvent: [
    {
      vendorId: STEELSERIES_VENDOR_ID,
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      usage: HID_USAGE_VENDOR_DEFAULT,
    },
  ],
  novaSync: [
    {
      vendorId: STEELSERIES_VENDOR_ID,
      usagePage: HID_USAGE_PAGE.NOVA_SYNC,
    },
  ],
};

const deviceOpenRefCounts = new WeakMap<HIDDevice, number>();
const deviceOpenInFlight = new WeakMap<HIDDevice, Promise<void>>();

function wrapIoError(operation: string, err: unknown): TransportError {
  if (err instanceof TransportError) {
    return err;
  }
  const detail = err instanceof Error ? err.message : String(err);
  return new TransportError("IO_FAILED", `WebHID ${operation} failed: ${detail}`, {
    cause: err,
  });
}

export function isWebHidSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "hid" in navigator &&
    navigator.hid !== undefined &&
    typeof navigator.hid.requestDevice === "function"
  );
}

export interface RequestSteelSeriesDeviceOptions {
  readonly includeCompanionChannels?: boolean | undefined;
}

export async function requestSteelSeriesDevice(
  channel: HidChannelKind,
  productId?: number,
  options?: RequestSteelSeriesDeviceOptions,
): Promise<HIDDevice[]> {
  if (!isWebHidSupported()) {
    throw new TransportError(
      "NOT_SUPPORTED",
      "WebHID API is not supported in this browser. Use a Chromium-based browser.",
    );
  }
  const includeCompanionChannels = options?.includeCompanionChannels ?? true;
  const baseFilters =
    channel === "control" && includeCompanionChannels
      ? [...CHANNEL_FILTERS.control, ...CHANNEL_FILTERS.asyncEvent, ...CHANNEL_FILTERS.novaSync]
      : CHANNEL_FILTERS[channel];
  const filters: HIDDeviceFilter[] = baseFilters.map((f) =>
    productId !== undefined ? { ...f, productId } : { ...f },
  );
  try {
    return await navigator.hid.requestDevice({ filters });
  } catch (err) {
    throw wrapIoError("requestDevice", err);
  }
}

export interface WebHidHotplugHandlers {
  readonly onConnect?: ((device: HIDDevice) => void) | undefined;
  readonly onDisconnect?: ((device: HIDDevice) => void) | undefined;
}

export function listDeviceChannels(device: HIDDevice): HidChannelKind[] {
  return listAvailableChannels(device.collections);
}

export function subscribeWebHidHotplug(handlers: WebHidHotplugHandlers): () => void {
  if (!isWebHidSupported() || typeof navigator.hid.addEventListener !== "function") {
    return () => undefined;
  }

  const handleConnect = (event: HIDConnectionEvent): void => {
    if (event.device.vendorId === STEELSERIES_VENDOR_ID) {
      handlers.onConnect?.(event.device);
    }
  };

  const handleDisconnect = (event: HIDConnectionEvent): void => {
    if (event.device.vendorId === STEELSERIES_VENDOR_ID) {
      handlers.onDisconnect?.(event.device);
    }
  };

  navigator.hid.addEventListener("connect", handleConnect);
  navigator.hid.addEventListener("disconnect", handleDisconnect);

  return () => {
    navigator.hid.removeEventListener?.("connect", handleConnect);
    navigator.hid.removeEventListener?.("disconnect", handleDisconnect);
  };
}

export async function getGrantedSteelSeriesDevices(): Promise<HIDDevice[]> {
  if (!isWebHidSupported()) return [];
  try {
    const all = await navigator.hid.getDevices();
    return all.filter((device) => device.vendorId === STEELSERIES_VENDOR_ID);
  } catch (err) {
    throw wrapIoError("getDevices", err);
  }
}

export class WebHidTransport implements ITransport {
  readonly id: string;
  private readonly device: HIDDevice;
  private readonly layout: ChannelLayout;
  private readonly listeners = new Set<InputReportListener>();
  private attached = false;
  private countedOpen = false;

  private readonly handleInputReport = (event: HIDInputReportEvent): void => {
    if (this.layout.input === null || event.reportId !== this.layout.input.reportId) {
      return;
    }
    const view = event.data;
    const copy = new Uint8Array(view.byteLength);
    copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    const frame = {
      reportId: event.reportId,
      data: copy,
      timestampMs: Date.now(),
    };
    for (const listener of [...this.listeners]) {
      listener(frame);
    }
  };

  constructor(device: HIDDevice, channel?: HidChannelKind, instanceKey?: string) {
    const chosenChannel = channel ?? detectBestChannelKind(device.collections);
    if (!chosenChannel) {
      throw new TransportError(
        "CHANNEL_UNAVAILABLE",
        `Device 0x${device.productId.toString(16)} exposes no recognized SteelSeries vendor collection.`,
      );
    }
    const resolved = resolveChannelLayout(device.collections, chosenChannel);
    if (!resolved) {
      throw new TransportError(
        "CHANNEL_UNAVAILABLE",
        `Device 0x${device.productId.toString(16)} does not expose channel "${chosenChannel}".`,
      );
    }
    this.device = device;
    this.layout = resolved;
    this.id =
      instanceKey ??
      `webhid:${device.vendorId.toString(16)}:${device.productId.toString(16)}:${resolved.channel}:${crypto.randomUUID()}`;
  }

  get rawDevice(): HIDDevice {
    return this.device;
  }

  isOpen(): boolean {
    return this.countedOpen && this.device.opened;
  }

  async open(): Promise<void> {
    if (!this.device.opened) {
      let pending = deviceOpenInFlight.get(this.device);
      if (!pending) {
        pending = (async () => {
          try {
            if (!this.device.opened) {
              await this.device.open();
            }
          } catch (err) {
            throw wrapIoError("open", err);
          } finally {
            deviceOpenInFlight.delete(this.device);
          }
        })();
        deviceOpenInFlight.set(this.device, pending);
      }
      await pending;
    }
    if (!this.countedOpen) {
      deviceOpenRefCounts.set(this.device, (deviceOpenRefCounts.get(this.device) ?? 0) + 1);
      this.countedOpen = true;
    }
    if (!this.attached) {
      this.device.addEventListener("inputreport", this.handleInputReport);
      this.attached = true;
    }
  }

  async close(): Promise<void> {
    if (this.attached) {
      this.device.removeEventListener("inputreport", this.handleInputReport);
      this.attached = false;
    }
    if (!this.countedOpen) {
      return;
    }
    this.countedOpen = false;
    const remaining = Math.max(0, (deviceOpenRefCounts.get(this.device) ?? 1) - 1);
    if (remaining > 0) {
      deviceOpenRefCounts.set(this.device, remaining);
      return;
    }
    deviceOpenRefCounts.delete(this.device);
    if (this.device.opened) {
      try {
        await this.device.close();
      } catch (err) {
        throw wrapIoError("close", err);
      }
    }
  }

  getSummary(): DescriptorSummary {
    return {
      vendorId: this.device.vendorId,
      productId: this.device.productId,
      productName: this.device.productName || `SteelSeries 0x${this.device.productId.toString(16)}`,
      channel: this.layout.channel,
      usagePage: this.layout.usagePage,
      usage: this.layout.usage,
      input: this.layout.input,
      output: this.layout.output,
      feature: this.layout.feature,
      allCollections: inspectHidCollections(this.device.collections),
    };
  }

  async sendOutput(payload: Uint8Array): Promise<void> {
    this.assertOpen();
    if (!this.layout.output) {
      throw new TransportError(
        "READ_ONLY_CHANNEL",
        `Channel "${this.layout.channel}" has no output report.`,
      );
    }
    const padded = padPayload(payload, this.layout.output.byteLength);
    try {
      await this.device.sendReport(this.layout.output.reportId, padded as BufferSource);
    } catch (err) {
      throw wrapIoError("sendReport", err);
    }
  }

  async sendFeature(payload: Uint8Array): Promise<void> {
    this.assertOpen();
    if (!this.layout.feature) {
      throw new TransportError(
        "READ_ONLY_CHANNEL",
        `Channel "${this.layout.channel}" has no feature report.`,
      );
    }
    const padded = padPayload(payload, this.layout.feature.byteLength);
    try {
      await this.device.sendFeatureReport(this.layout.feature.reportId, padded as BufferSource);
    } catch (err) {
      throw wrapIoError("sendFeatureReport", err);
    }
  }

  async receiveFeature(reportId?: number): Promise<Uint8Array> {
    this.assertOpen();
    if (!this.layout.feature) {
      throw new TransportError(
        "READ_ONLY_CHANNEL",
        `Channel "${this.layout.channel}" has no feature report.`,
      );
    }
    const expectedId = this.layout.feature.reportId;
    if (reportId !== undefined && reportId !== expectedId) {
      throw new TransportError(
        "IO_FAILED",
        `Requested feature reportId 0x${reportId.toString(16)} does not match channel "${this.layout.channel}" feature reportId 0x${expectedId.toString(16)}.`,
      );
    }
    try {
      const view = await this.device.receiveFeatureReport(expectedId);
      const out = new Uint8Array(view.byteLength);
      out.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
      return out;
    } catch (err) {
      throw wrapIoError("receiveFeatureReport", err);
    }
  }

  onInputReport(listener: InputReportListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private assertOpen(): void {
    if (!this.isOpen()) {
      throw new TransportError("NOT_OPEN", `Transport ${this.id} is not open.`);
    }
  }
}
