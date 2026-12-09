import {
  detectBestChannelKind,
  inspectHidCollections,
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

export function isWebHidSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "hid" in navigator &&
    navigator.hid !== undefined &&
    typeof navigator.hid.requestDevice === "function"
  );
}

export async function requestSteelSeriesDevice(
  channel: HidChannelKind,
  productId?: number,
): Promise<HIDDevice[]> {
  if (!isWebHidSupported()) {
    throw new TransportError(
      "NOT_SUPPORTED",
      "WebHID API is not supported in this browser. Use a Chromium-based browser.",
    );
  }
  const baseFilters = CHANNEL_FILTERS[channel];
  const filters: HIDDeviceFilter[] = baseFilters.map((f) =>
    productId !== undefined ? { ...f, productId } : { ...f },
  );
  return navigator.hid.requestDevice({ filters });
}

export async function getGrantedSteelSeriesDevices(): Promise<HIDDevice[]> {
  if (!isWebHidSupported()) return [];
  const all = await navigator.hid.getDevices();
  return all.filter((device) => device.vendorId === STEELSERIES_VENDOR_ID);
}

export class WebHidTransport implements ITransport {
  readonly id: string;
  private readonly device: HIDDevice;
  private readonly layout: ChannelLayout;
  private readonly listeners = new Set<InputReportListener>();
  private attached = false;

  private readonly handleInputReport = (event: HIDInputReportEvent): void => {
    if (this.layout.input !== null && event.reportId !== this.layout.input.reportId) {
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
    return this.device.opened;
  }

  async open(): Promise<void> {
    if (!this.device.opened) {
      await this.device.open();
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
    if (this.device.opened) {
      await this.device.close();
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
    await this.device.sendReport(this.layout.output.reportId, padded as BufferSource);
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
    await this.device.sendFeatureReport(this.layout.feature.reportId, padded as BufferSource);
  }

  async receiveFeature(reportId?: number): Promise<Uint8Array> {
    this.assertOpen();
    if (!this.layout.feature) {
      throw new TransportError(
        "READ_ONLY_CHANNEL",
        `Channel "${this.layout.channel}" has no feature report.`,
      );
    }
    const id = reportId ?? this.layout.feature.reportId;
    const view = await this.device.receiveFeatureReport(id);
    const out = new Uint8Array(view.byteLength);
    out.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    return out;
  }

  onInputReport(listener: InputReportListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private assertOpen(): void {
    if (!this.device.opened) {
      throw new TransportError("NOT_OPEN", `Transport ${this.id} is not open.`);
    }
  }
}
