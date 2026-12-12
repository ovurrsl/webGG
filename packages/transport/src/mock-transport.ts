import { padPayload } from "./descriptor.js";
import {
  type DescriptorSummary,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  type HidChannelKind,
  type InputReportListener,
  type ITransport,
  type ReportLayout,
  STEELSERIES_VENDOR_ID,
  TransportError,
} from "./types.js";

export interface MockTransportConfig {
  readonly id?: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly channel: HidChannelKind;
  readonly usagePage: number;
  readonly usage: number;
  readonly input: ReportLayout | null;
  readonly output: ReportLayout | null;
  readonly feature: ReportLayout | null;
}

export interface RecordedReport {
  readonly kind: "output" | "feature";
  readonly reportId: number;
  readonly payload: Uint8Array;
  readonly timestampMs: number;
}

export type MockAutoResponder = (
  report: RecordedReport,
  emit: (reportId: number, data: Uint8Array) => void,
) => void;

export class MockTransport implements ITransport {
  readonly id: string;
  private readonly config: MockTransportConfig;
  private opened = false;
  private readonly listeners = new Set<InputReportListener>();
  private readonly featureQueue: Uint8Array[] = [];
  private autoResponder: MockAutoResponder | null = null;

  readonly sentOutputs: RecordedReport[] = [];
  readonly sentFeatures: RecordedReport[] = [];

  constructor(config: MockTransportConfig) {
    this.config = config;
    this.id =
      config.id ??
      `mock:${config.vendorId.toString(16)}:${config.productId.toString(16)}:${config.channel}`;
  }

  isOpen(): boolean {
    return this.opened;
  }

  async open(): Promise<void> {
    this.opened = true;
  }

  async close(): Promise<void> {
    this.opened = false;
  }

  getSummary(): DescriptorSummary {
    return {
      vendorId: this.config.vendorId,
      productId: this.config.productId,
      productName: this.config.productName,
      channel: this.config.channel,
      usagePage: this.config.usagePage,
      usage: this.config.usage,
      input: this.config.input,
      output: this.config.output,
      feature: this.config.feature,
      allCollections: [
        {
          index: 0,
          usagePage: this.config.usagePage,
          usage: this.config.usage,
          input: this.config.input,
          output: this.config.output,
          feature: this.config.feature,
        },
      ],
    };
  }

  setAutoResponder(responder: MockAutoResponder | null): void {
    this.autoResponder = responder;
  }

  enqueueFeatureResponse(data: Uint8Array): void {
    if (!this.config.feature) {
      throw new TransportError("READ_ONLY_CHANNEL", "Fixture has no feature report.");
    }
    this.featureQueue.push(padPayload(data, this.config.feature.byteLength));
  }

  emitInputReport(reportId: number, data: Uint8Array): void {
    if (this.config.input === null || reportId !== this.config.input.reportId) {
      return;
    }
    const length = this.config.input.byteLength;
    const padded = data.byteLength <= length ? padPayload(data, length) : data.slice();
    const frame = {
      reportId,
      data: padded,
      timestampMs: Date.now(),
    };
    for (const listener of [...this.listeners]) {
      listener(frame);
    }
  }

  async sendOutput(payload: Uint8Array): Promise<void> {
    if (!this.opened) {
      throw new TransportError("NOT_OPEN", `MockTransport ${this.id} is not open.`);
    }
    if (!this.config.output) {
      throw new TransportError("READ_ONLY_CHANNEL", "Output report unavailable.");
    }
    const padded = padPayload(payload, this.config.output.byteLength);
    const entry: RecordedReport = {
      kind: "output",
      reportId: this.config.output.reportId,
      payload: padded,
      timestampMs: Date.now(),
    };
    this.sentOutputs.push(entry);
    this.autoResponder?.(entry, (id, data) => this.emitInputReport(id, data));
  }

  async sendFeature(payload: Uint8Array): Promise<void> {
    if (!this.opened) {
      throw new TransportError("NOT_OPEN", `MockTransport ${this.id} is not open.`);
    }
    if (!this.config.feature) {
      throw new TransportError("READ_ONLY_CHANNEL", "Feature report unavailable.");
    }
    const padded = padPayload(payload, this.config.feature.byteLength);
    const entry: RecordedReport = {
      kind: "feature",
      reportId: this.config.feature.reportId,
      payload: padded,
      timestampMs: Date.now(),
    };
    this.sentFeatures.push(entry);
    this.autoResponder?.(entry, (id, data) => this.emitInputReport(id, data));
  }

  async receiveFeature(reportId?: number): Promise<Uint8Array> {
    if (!this.opened) {
      throw new TransportError("NOT_OPEN", `MockTransport ${this.id} is not open.`);
    }
    if (!this.config.feature) {
      throw new TransportError("READ_ONLY_CHANNEL", "Feature report unavailable.");
    }
    if (reportId !== undefined && reportId !== this.config.feature.reportId) {
      throw new TransportError(
        "IO_FAILED",
        `Requested feature reportId 0x${reportId.toString(16)} does not match fixture feature reportId 0x${this.config.feature.reportId.toString(16)}.`,
      );
    }
    const next = this.featureQueue.shift();
    if (!next) {
      throw new TransportError("NO_RESPONSE", "No mock feature response queued.");
    }
    return next.slice();
  }

  onInputReport(listener: InputReportListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export type HardwareFixtureName =
  | "aerox-3-gen2-dongle"
  | "aerox-3-gen2-wired"
  | "apex-pro-gen3-dongle"
  | "apex-pro-gen3-wired"
  | "aerox-5-dongle"
  | "aerox-5-wired"
  | "sensei-pro-base"
  | "sensei-pro-dongle"
  | "sensei-pro-wired"
  | "sensei-pro-async"
  | "rival-pro-base"
  | "rival-pro-dongle"
  | "rival-pro-wired"
  | "nova-pro-base"
  | "nova-pro-sync"
  | "arena-9-base"
  | "arena-9-sync"
  | "qck-prism-xl";

const FIXTURES: Record<HardwareFixtureName, MockTransportConfig> = {
  "aerox-3-gen2-dongle": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1890,
    productName: "SteelSeries Aerox 3 Wireless Gen 2",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "aerox-3-gen2-wired": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1892,
    productName: "SteelSeries Aerox 3 Wireless Gen 2",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "apex-pro-gen3-dongle": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1644,
    productName: "SteelSeries Apex Pro TKL Wireless Gen 3",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 641 },
  },
  "apex-pro-gen3-wired": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1646,
    productName: "SteelSeries Apex Pro TKL Wireless Gen 3",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 641 },
  },
  "aerox-5-dongle": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1852,
    productName: "SteelSeries Aerox 5 Wireless",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "aerox-5-wired": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1854,
    productName: "SteelSeries Aerox 5 Wireless",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "sensei-pro-base": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1880,
    productName: "SteelSeries Sensei Pro Base Station",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "sensei-pro-dongle": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1882,
    productName: "SteelSeries Sensei Pro 8K Dongle",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "sensei-pro-wired": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1884,
    productName: "SteelSeries Sensei Pro",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "sensei-pro-async": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1880,
    productName: "SteelSeries Sensei Pro Base Station",
    channel: "asyncEvent",
    usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: null,
    feature: null,
  },
  "rival-pro-base": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1880,
    productName: "SteelSeries Rival Pro Base Station",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "rival-pro-dongle": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1882,
    productName: "SteelSeries Rival Pro 8K Dongle",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "rival-pro-wired": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1884,
    productName: "SteelSeries Rival Pro",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 512 },
  },
  "nova-pro-base": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x12e0,
    productName: "SteelSeries Arctis Nova Pro Wireless",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x06, byteLength: 63 },
    output: { reportId: 0x06, byteLength: 63 },
    feature: { reportId: 0x06, byteLength: 1023 },
  },
  "nova-pro-sync": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x12e0,
    productName: "SteelSeries Arctis Nova Pro Wireless",
    channel: "novaSync",
    usagePage: HID_USAGE_PAGE.NOVA_SYNC,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x07, byteLength: 63 },
    output: { reportId: 0x07, byteLength: 63 },
    feature: { reportId: 0x07, byteLength: 63 },
  },
  "arena-9-base": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1a05,
    productName: "SteelSeries Arena 9",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x06, byteLength: 63 },
    output: { reportId: 0x06, byteLength: 63 },
    feature: { reportId: 0x06, byteLength: 520 },
  },
  "arena-9-sync": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x1a05,
    productName: "SteelSeries Arena 9",
    channel: "novaSync",
    usagePage: HID_USAGE_PAGE.NOVA_SYNC,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x07, byteLength: 63 },
    output: { reportId: 0x07, byteLength: 63 },
    feature: null,
  },
  "qck-prism-xl": {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: 0x150d,
    productName: "SteelSeries QcK Prism Cloth XL",
    channel: "control",
    usagePage: HID_USAGE_PAGE.CONTROL,
    usage: HID_USAGE_VENDOR_DEFAULT,
    input: { reportId: 0x00, byteLength: 64 },
    output: { reportId: 0x00, byteLength: 64 },
    feature: { reportId: 0x00, byteLength: 524 },
  },
};

export function createHardwareFixtureTransport(name: HardwareFixtureName): MockTransport {
  return new MockTransport(FIXTURES[name]);
}
