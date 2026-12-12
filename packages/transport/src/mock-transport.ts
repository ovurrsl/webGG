import { findReportLayout, padPayload } from "./descriptor.js";
import {
  type DescriptorSummary,
  DUALSENSE_EDGE_PRODUCT_ID,
  DUALSENSE_PRODUCT_ID,
  HID_USAGE_GAMEPAD,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  type HidChannelKind,
  type InputReportListener,
  type ITransport,
  type ReportLayout,
  SONY_VENDOR_ID,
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
  readonly inputReports?: readonly ReportLayout[];
  readonly outputReports?: readonly ReportLayout[];
  readonly featureReports?: readonly ReportLayout[];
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
  private readonly featureQueuesById = new Map<number, Uint8Array[]>();
  private featureResponder: ((reportId: number) => Uint8Array | undefined) | null = null;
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
      ...(this.config.inputReports ? { inputReports: this.config.inputReports } : {}),
      ...(this.config.outputReports ? { outputReports: this.config.outputReports } : {}),
      ...(this.config.featureReports ? { featureReports: this.config.featureReports } : {}),
      allCollections: [
        {
          index: 0,
          usagePage: this.config.usagePage,
          usage: this.config.usage,
          input: this.config.input,
          output: this.config.output,
          feature: this.config.feature,
          ...(this.config.inputReports ? { inputReports: this.config.inputReports } : {}),
          ...(this.config.outputReports ? { outputReports: this.config.outputReports } : {}),
          ...(this.config.featureReports ? { featureReports: this.config.featureReports } : {}),
        },
      ],
    };
  }

  setAutoResponder(responder: MockAutoResponder | null): void {
    this.autoResponder = responder;
  }

  setFeatureResponder(responder: ((reportId: number) => Uint8Array | undefined) | null): void {
    this.featureResponder = responder;
  }

  enqueueFeatureResponse(data: Uint8Array, reportId?: number): void {
    const target = findReportLayout(this.config.featureReports, this.config.feature, reportId);
    if (!target) {
      throw new TransportError("READ_ONLY_CHANNEL", "Fixture has no feature report.");
    }
    if (reportId !== undefined) {
      const queue = this.featureQueuesById.get(reportId) ?? [];
      queue.push(data.slice());
      this.featureQueuesById.set(reportId, queue);
      return;
    }
    this.featureQueue.push(padPayload(data, target.byteLength));
  }

  emitInputReport(reportId: number, data: Uint8Array, timestampMs = Date.now()): void {
    const target = findReportLayout(this.config.inputReports, this.config.input, reportId);
    if (!target || reportId !== target.reportId) {
      return;
    }
    const length = target.byteLength;
    const padded = data.byteLength <= length ? padPayload(data, length) : data.slice();
    const frame = {
      reportId,
      data: padded,
      timestampMs,
    };
    for (const listener of [...this.listeners]) {
      listener(frame);
    }
  }

  async sendOutput(payload: Uint8Array, reportId?: number): Promise<void> {
    if (!this.opened) {
      throw new TransportError("NOT_OPEN", `MockTransport ${this.id} is not open.`);
    }
    const target = findReportLayout(this.config.outputReports, this.config.output, reportId);
    if (!target) {
      throw new TransportError("READ_ONLY_CHANNEL", "Output report unavailable.");
    }
    const padded = padPayload(payload, target.byteLength);
    const entry: RecordedReport = {
      kind: "output",
      reportId: target.reportId,
      payload: padded,
      timestampMs: Date.now(),
    };
    this.sentOutputs.push(entry);
    this.autoResponder?.(entry, (id, data) => this.emitInputReport(id, data));
  }

  async sendFeature(payload: Uint8Array, reportId?: number): Promise<void> {
    if (!this.opened) {
      throw new TransportError("NOT_OPEN", `MockTransport ${this.id} is not open.`);
    }
    const target = findReportLayout(this.config.featureReports, this.config.feature, reportId);
    if (!target) {
      throw new TransportError("READ_ONLY_CHANNEL", "Feature report unavailable.");
    }
    const padded = padPayload(payload, target.byteLength);
    const entry: RecordedReport = {
      kind: "feature",
      reportId: target.reportId,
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
    const target = findReportLayout(this.config.featureReports, this.config.feature, reportId);
    if (!target) {
      const expectedId = this.config.feature?.reportId ?? 0;
      if (reportId !== undefined && this.config.feature) {
        throw new TransportError(
          "IO_FAILED",
          `Requested feature reportId 0x${reportId.toString(16)} does not match fixture feature reportId 0x${expectedId.toString(16)}.`,
        );
      }
      throw new TransportError("READ_ONLY_CHANNEL", "Feature report unavailable.");
    }
    if (reportId !== undefined) {
      const keyed = this.featureQueuesById.get(reportId);
      if (keyed && keyed.length > 0) {
        const nextKeyed = keyed.shift();
        if (nextKeyed) return nextKeyed.slice();
      }
    }
    const next = this.featureQueue.shift();
    if (next) {
      return next.slice();
    }
    const generated = this.featureResponder?.(target.reportId);
    if (generated) {
      return generated.slice();
    }
    throw new TransportError("NO_RESPONSE", "No mock feature response queued.");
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
  | "qck-prism-xl"
  | "dualsense-usb"
  | "dualsense-bt"
  | "dualsense-edge-usb";

const DUALSENSE_SHARED_FEATURE_REPORTS: readonly ReportLayout[] = [
  { reportId: 0x05, byteLength: 40 },
  { reportId: 0x08, byteLength: 46 },
  { reportId: 0x09, byteLength: 19 },
  { reportId: 0x0b, byteLength: 41 },
  { reportId: 0x20, byteLength: 63 },
  { reportId: 0x22, byteLength: 63 },
  { reportId: 0x80, byteLength: 63 },
  { reportId: 0x81, byteLength: 63 },
  { reportId: 0x82, byteLength: 9 },
  { reportId: 0x83, byteLength: 63 },
];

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
  "dualsense-usb": {
    vendorId: SONY_VENDOR_ID,
    productId: DUALSENSE_PRODUCT_ID,
    productName: "DualSense Wireless Controller",
    channel: "gamepad",
    usagePage: HID_USAGE_PAGE.GENERIC_DESKTOP,
    usage: HID_USAGE_GAMEPAD,
    input: { reportId: 0x01, byteLength: 63 },
    output: { reportId: 0x02, byteLength: 47 },
    feature: { reportId: 0x05, byteLength: 40 },
    inputReports: [{ reportId: 0x01, byteLength: 63 }],
    outputReports: [{ reportId: 0x02, byteLength: 47 }],
    featureReports: DUALSENSE_SHARED_FEATURE_REPORTS,
  },
  "dualsense-edge-usb": {
    vendorId: SONY_VENDOR_ID,
    productId: DUALSENSE_EDGE_PRODUCT_ID,
    productName: "DualSense Edge Wireless Controller",
    channel: "gamepad",
    usagePage: HID_USAGE_PAGE.GENERIC_DESKTOP,
    usage: HID_USAGE_GAMEPAD,
    input: { reportId: 0x01, byteLength: 63 },
    output: { reportId: 0x02, byteLength: 47 },
    feature: { reportId: 0x05, byteLength: 40 },
    inputReports: [{ reportId: 0x01, byteLength: 63 }],
    outputReports: [{ reportId: 0x02, byteLength: 47 }],
    featureReports: [
      ...DUALSENSE_SHARED_FEATURE_REPORTS,
      { reportId: 0x60, byteLength: 63 },
      { reportId: 0x61, byteLength: 63 },
      { reportId: 0x62, byteLength: 63 },
      { reportId: 0x63, byteLength: 63 },
      { reportId: 0x68, byteLength: 63 },
      { reportId: 0x70, byteLength: 63 },
      { reportId: 0x71, byteLength: 63 },
      { reportId: 0x72, byteLength: 63 },
      { reportId: 0x73, byteLength: 63 },
      { reportId: 0x74, byteLength: 63 },
      { reportId: 0x75, byteLength: 63 },
      { reportId: 0x76, byteLength: 63 },
      { reportId: 0x77, byteLength: 63 },
      { reportId: 0x78, byteLength: 63 },
      { reportId: 0x79, byteLength: 63 },
      { reportId: 0x7a, byteLength: 63 },
      { reportId: 0x7b, byteLength: 63 },
    ],
  },
  "dualsense-bt": {
    vendorId: SONY_VENDOR_ID,
    productId: DUALSENSE_PRODUCT_ID,
    productName: "DualSense Wireless Controller",
    channel: "gamepad",
    usagePage: HID_USAGE_PAGE.GENERIC_DESKTOP,
    usage: HID_USAGE_GAMEPAD,
    input: { reportId: 0x31, byteLength: 77 },
    output: { reportId: 0x31, byteLength: 77 },
    feature: { reportId: 0x05, byteLength: 40 },
    inputReports: [
      { reportId: 0x01, byteLength: 9 },
      { reportId: 0x31, byteLength: 77 },
    ],
    outputReports: [
      { reportId: 0x31, byteLength: 77 },
      { reportId: 0x32, byteLength: 141 },
      { reportId: 0x39, byteLength: 546 },
    ],
    featureReports: DUALSENSE_SHARED_FEATURE_REPORTS,
  },
};

export const DUALSENSE_CAPTURED_FEATURE_0X20 = new Uint8Array([
  0x20, 0x4a, 0x75, 0x6c, 0x20, 0x20, 0x34, 0x20, 0x32, 0x30, 0x32, 0x35, 0x31, 0x30, 0x3a, 0x31,
  0x30, 0x3a, 0x33, 0x32, 0x02, 0x00, 0x04, 0x00, 0x21, 0x06, 0x00, 0x00, 0x2a, 0x00, 0x10, 0x01,
  0x00, 0xb8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x30, 0x06, 0x00, 0x00,
  0x3c, 0x00, 0x01, 0x00, 0x0a, 0x00, 0x02, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

export const DUALSENSE_CAPTURED_FEATURE_0X05 = new Uint8Array([
  0x05, 0xfe, 0xff, 0x00, 0x00, 0x02, 0x00, 0x31, 0x22, 0xcb, 0xdd, 0xb5, 0x22, 0x43, 0xdd, 0x01,
  0x23, 0xfa, 0xdc, 0x1c, 0x02, 0x1c, 0x02, 0xe1, 0x1f, 0xf3, 0xdf, 0xca, 0x1f, 0xaf, 0xdf, 0x34,
  0x20, 0x37, 0xe0, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

export const DUALSENSE_CAPTURED_FEATURE_0X09 = new Uint8Array([
  0x09, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x08, 0x25, 0x00, 0xa4, 0x97, 0x22, 0x4c, 0x8f, 0xe0,
  0x00, 0x00, 0x00, 0x00,
]);

export const DUALSENSE_CAPTURED_FEATURE_0X0B = new Uint8Array([
  0x0b, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x08, 0x25, 0x00, 0x01, 0xf2, 0x38, 0x2e, 0x93, 0xd7,
  0xf0, 0x00, 0xa4, 0x97, 0x22, 0x4c, 0x8f, 0xe0, 0x02, 0x31, 0x27, 0xf3, 0xdd, 0x50, 0x4c, 0x03,
  0x23, 0x97, 0xe8, 0xcd, 0xb5, 0x14, 0x00, 0x00, 0x00, 0x00,
]);

export const DUALSENSE_CAPTURED_FEATURE_0X22 = new Uint8Array([
  0x22, 0x02, 0x00, 0x21, 0x06, 0x00, 0x00, 0x2a, 0x00, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x0a, 0x00, 0x02, 0x00, 0x06, 0x00, 0x00, 0x00, 0x19,
  0x00, 0x00, 0x00, 0x21, 0x28, 0x01, 0x00, 0x04, 0x00, 0x02, 0x02, 0x00, 0x00, 0x7a, 0x5f, 0x32,
  0x08, 0x1c, 0x1b, 0x0b, 0x00, 0x3c, 0x00, 0x01, 0x00, 0x02, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

export const DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD = new Uint8Array([
  0x82, 0x80, 0x81, 0x7c, 0x00, 0x00, 0xa2, 0x08, 0x00, 0x00, 0x00, 0xba, 0xc9, 0x5c, 0x02, 0xff,
  0xff, 0x01, 0x00, 0xfd, 0xff, 0xcb, 0xfd, 0x0e, 0x1f, 0x49, 0x05, 0x25, 0x04, 0x6b, 0xfd, 0x09,
  0x85, 0x46, 0x72, 0x18, 0x80, 0x00, 0x00, 0x00, 0x16, 0x09, 0x09, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x16, 0x17, 0x6b, 0xfd, 0x11, 0x08, 0x00, 0x14, 0x13, 0xf6, 0x26, 0x75, 0xd9, 0xb1, 0xa4,
]);

function stampMockEdgeProfileCrc(
  parts: [Uint8Array, Uint8Array, Uint8Array],
  empty: boolean,
): void {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let bit = 0; bit < 8; bit++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  const crc32 = (bytes: Uint8Array, seed?: number): number => {
    let crc = 0xffffffff;
    if (seed !== undefined) {
      const idx = (crc ^ seed) & 0xff;
      crc = ((table[idx] ?? 0) ^ (crc >>> 8)) >>> 0;
    }
    for (let i = 0; i < bytes.byteLength; i++) {
      const idx = (crc ^ (bytes[i] ?? 0)) & 0xff;
      crc = ((table[idx] ?? 0) ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  if (!empty) {
    const payload170 = new Uint8Array(170);
    payload170.set(parts[0].subarray(2, 60), 0);
    payload170.set(parts[1].subarray(2, 60), 58);
    payload170.set(parts[2].subarray(2, 56), 116);
    new DataView(parts[2].buffer).setUint32(56, crc32(payload170), true);
  }
  for (const part of parts) {
    part.fill(0, 60, 64);
    const zeroed = new Uint8Array(64);
    zeroed.set(part.subarray(0, 60), 0);
    new DataView(part.buffer).setUint32(60, crc32(zeroed, 0xa3), true);
  }
}

function makeMockEdgeProfileParts(
  readBase: number,
  label: string,
  opts?: {
    readonly empty?: boolean;
    readonly leftCurveId?: number;
    readonly rightCurveId?: number;
    readonly leftTrigger?: readonly [number, number];
    readonly rightTrigger?: readonly [number, number];
    readonly paddles?: readonly [number, number];
  },
): [Uint8Array, Uint8Array, Uint8Array] {
  const p0 = new Uint8Array(64);
  const p1 = new Uint8Array(64);
  const p2 = new Uint8Array(64);
  p0[0] = readBase;
  p1[0] = readBase + 1;
  p2[0] = readBase + 2;
  if (opts?.empty) {
    p0[1] = 16;
    p1[1] = 1;
    p2[1] = 2;
    const emptyParts: [Uint8Array, Uint8Array, Uint8Array] = [p0, p1, p2];
    stampMockEdgeProfileCrc(emptyParts, true);
    return emptyParts;
  }
  p0[1] = 0;
  p0[2] = 1;
  p1[1] = 1;
  p2[1] = 2;
  const units = [...label].slice(0, 40).map((ch) => ch.charCodeAt(0));
  for (let i = 0; i < units.length; i++) {
    const u = units[i] ?? 0;
    if (i < 27) {
      p0[6 + i * 2] = u & 0xff;
      p0[7 + i * 2] = (u >>> 8) & 0xff;
    } else {
      const j = i - 27;
      p1[2 + j * 2] = u & 0xff;
      p1[3 + j * 2] = (u >>> 8) & 0xff;
    }
  }
  for (let i = 0; i < 16; i++) p1[28 + i] = (readBase + i) & 0xff;
  p1[44] = 3;
  p1.set([128, 128, 196, 196, 225, 225], 47);
  p1[53] = 3;
  p1.set([128, 128, 196, 196], 56);
  p2[2] = 225;
  p2[3] = 225;
  p2[4] = opts?.leftTrigger?.[0] ?? 0;
  p2[5] = opts?.leftTrigger?.[1] ?? 255;
  p2[6] = opts?.rightTrigger?.[0] ?? 0;
  p2[7] = opts?.rightTrigger?.[1] ?? 255;
  for (let i = 0; i < 16; i++) p2[10 + i] = i;
  if (opts?.paddles) {
    p2[10 + 14] = opts.paddles[0];
    p2[10 + 15] = opts.paddles[1];
  }
  p2[30] = opts?.leftCurveId ?? 0;
  p2[32] = opts?.rightCurveId ?? 0;
  const parts: [Uint8Array, Uint8Array, Uint8Array] = [p0, p1, p2];
  stampMockEdgeProfileCrc(parts, false);
  return parts;
}

function installDualSenseResponders(transport: MockTransport): MockTransport {
  let nvsUnlocked = false;
  let lastTestCmd: { deviceId: number; actionId: number } = { deviceId: 3, actionId: 3 };
  let lastCalibReply = new Uint8Array([0x83, 0x01, 0x01, 0x02]);
  const isEdge = transport.getSummary().productId === DUALSENSE_EDGE_PRODUCT_ID;

  // 4 DualSense Edge onboard slots: 0x70 (△ Default), 0x73 (□), 0x76 (✕), 0x79 (○)
  const edgeSlots = new Map<number, [Uint8Array, Uint8Array, Uint8Array]>(
    isEdge
      ? [
          [0x70, makeMockEdgeProfileParts(0x70, "Default")],
          [
            0x73,
            makeMockEdgeProfileParts(0x73, "FPS Competitive", {
              leftCurveId: 1,
              rightCurveId: 2,
              leftTrigger: [0, 120],
              rightTrigger: [0, 120],
              paddles: [5, 4], // Left Paddle -> Cross (5), Right Paddle -> Circle (4)
            }),
          ],
          [
            0x76,
            makeMockEdgeProfileParts(0x76, "Precision Aim", {
              leftCurveId: 3,
              rightCurveId: 2,
              paddles: [13, 10], // Left Paddle -> L3 (13), Right Paddle -> R3 (10)
            }),
          ],
          [0x79, makeMockEdgeProfileParts(0x79, "", { empty: true })],
        ]
      : [],
  );
  const selectorToReadBase: Record<number, number> = {
    99: 0x70,
    96: 0x73,
    97: 0x76,
    98: 0x79,
  };
  const clearCodeToReadBase: Record<number, number> = {
    2: 0x73,
    3: 0x76,
    4: 0x79,
  };

  transport.setFeatureResponder((reportId) => {
    if (isEdge && reportId >= 0x70 && reportId <= 0x7b) {
      const slotOffset = Math.floor((reportId - 0x70) / 3);
      const partIdx = (reportId - 0x70) % 3;
      const base = 0x70 + slotOffset * 3;
      const parts = edgeSlots.get(base);
      const part = parts?.[partIdx];
      if (part) return part.slice();
    }
    if (reportId === 0x20) return DUALSENSE_CAPTURED_FEATURE_0X20;
    if (reportId === 0x22) return DUALSENSE_CAPTURED_FEATURE_0X22;
    if (reportId === 0x05) return DUALSENSE_CAPTURED_FEATURE_0X05;
    if (reportId === 0x09) return DUALSENSE_CAPTURED_FEATURE_0X09;
    if (reportId === 0x0b) return DUALSENSE_CAPTURED_FEATURE_0X0B;
    if (reportId === 0x81) {
      const resp = new Uint8Array(64);
      resp[0] = 0x81;
      resp[1] = lastTestCmd.deviceId;
      resp[2] = lastTestCmd.actionId;
      resp[3] = 0x02;
      if (lastTestCmd.deviceId === 3 && lastTestCmd.actionId === 3) {
        resp[4] = nvsUnlocked ? 0x00 : 0x01;
      } else if (lastTestCmd.deviceId === 1 && lastTestCmd.actionId === 19) {
        const serial = new TextEncoder().encode("E442080CM10342049");
        resp.set(serial, 4);
      } else if (lastTestCmd.deviceId === 4 && lastTestCmd.actionId === 3) {
        resp[4] = 0xfb;
        resp[5] = 0x0c; // 3323 mV (live hardware capture)
      }
      return resp;
    }
    if (reportId === 0x83) {
      const resp = new Uint8Array(64);
      resp.set(lastCalibReply, 0);
      return resp;
    }
    return undefined;
  });

  transport.setAutoResponder((entry) => {
    if (entry.kind === "feature" && entry.reportId === 0x80) {
      const devId = entry.payload[0] ?? 0;
      const actId = entry.payload[1] ?? 0;
      lastTestCmd = { deviceId: devId, actionId: actId };
      if (devId === 3 && actId === 2) {
        nvsUnlocked = true;
      } else if (devId === 3 && actId === 1) {
        nvsUnlocked = false;
      }
    } else if (entry.kind === "feature" && entry.reportId === 0x82) {
      const action = entry.payload[0] ?? 1;
      const calibType = entry.payload[2] ?? 1;
      const status = action === 2 ? 2 : 1;
      lastCalibReply = new Uint8Array([0x83, 0x01, calibType, status]);
    } else if (
      isEdge &&
      entry.kind === "feature" &&
      (entry.reportId === 0x60 || entry.reportId === 0x61 || entry.reportId === 0x62)
    ) {
      const readBase = selectorToReadBase[entry.reportId];
      const partIdx = entry.payload[0] ?? 255;
      if (readBase !== undefined && partIdx >= 0 && partIdx <= 2) {
        const existing =
          edgeSlots.get(readBase) ?? makeMockEdgeProfileParts(readBase, "", { empty: true });
        const wire = new Uint8Array(64);
        wire[0] = readBase + partIdx;
        wire.set(entry.payload.subarray(0, 63), 1);
        existing[partIdx] = wire;
        if (partIdx === 2) {
          stampMockEdgeProfileCrc(existing, existing[0]?.[1] === 16);
        }
        edgeSlots.set(readBase, existing);
      }
    } else if (isEdge && entry.kind === "feature" && entry.reportId === 0x68) {
      const clearCode = entry.payload[0] ?? 0;
      const readBase = clearCodeToReadBase[clearCode];
      if (readBase !== undefined) {
        edgeSlots.set(readBase, makeMockEdgeProfileParts(readBase, "", { empty: true }));
      }
    }
  });

  return transport;
}

export function createDualSenseUsbMock(id?: string): MockTransport {
  const cfg = FIXTURES["dualsense-usb"];
  return installDualSenseResponders(new MockTransport(id ? { ...cfg, id } : cfg));
}

export function createDualSenseEdgeUsbMock(id?: string): MockTransport {
  const cfg = FIXTURES["dualsense-edge-usb"];
  return installDualSenseResponders(new MockTransport(id ? { ...cfg, id } : cfg));
}

export function createDualSenseBluetoothMock(id?: string): MockTransport {
  const cfg = FIXTURES["dualsense-bt"];
  return installDualSenseResponders(new MockTransport(id ? { ...cfg, id } : cfg));
}

export function createHardwareFixtureTransport(name: HardwareFixtureName): MockTransport {
  if (name === "dualsense-usb") return createDualSenseUsbMock();
  if (name === "dualsense-edge-usb") return createDualSenseEdgeUsbMock();
  if (name === "dualsense-bt") return createDualSenseBluetoothMock();
  return new MockTransport(FIXTURES[name]);
}
