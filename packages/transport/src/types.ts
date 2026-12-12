export const STEELSERIES_VENDOR_ID = 0x1038;
export const SONY_VENDOR_ID = 0x054c;
export const DUALSENSE_PRODUCT_ID = 0x0ce6;
export const DUALSENSE_EDGE_PRODUCT_ID = 0x0df2;
export const SUPPORTED_VENDOR_IDS = [STEELSERIES_VENDOR_ID, SONY_VENDOR_ID] as const;

export function isDualSenseProductId(productId: number): boolean {
  return productId === DUALSENSE_PRODUCT_ID || productId === DUALSENSE_EDGE_PRODUCT_ID;
}

export const HID_USAGE_PAGE = {
  GENERIC_DESKTOP: 0x0001,
  CONTROL: 0xffc0,
  ASYNC_EVENT: 0xffc1,
  NOVA_SYNC: 0xff00,
} as const;

export const HID_USAGE_VENDOR_DEFAULT = 0x0001;
export const HID_USAGE_GAMEPAD = 0x0005;

export type HidChannelKind = "control" | "asyncEvent" | "novaSync" | "gamepad";

export interface ReportLayout {
  readonly reportId: number;
  readonly byteLength: number;
}

export interface ChannelLayout {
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

export interface CollectionInspectionRow {
  readonly index: number;
  readonly usagePage: number;
  readonly usage: number;
  readonly input: ReportLayout | null;
  readonly output: ReportLayout | null;
  readonly feature: ReportLayout | null;
  readonly inputReports?: readonly ReportLayout[];
  readonly outputReports?: readonly ReportLayout[];
  readonly featureReports?: readonly ReportLayout[];
}

export interface DescriptorSummary {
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
  readonly allCollections: readonly CollectionInspectionRow[];
}

export interface InputReportFrame {
  readonly reportId: number;
  readonly data: Uint8Array;
  readonly timestampMs: number;
}

export type InputReportListener = (frame: InputReportFrame) => void;

export type TransportErrorCode =
  | "NOT_SUPPORTED"
  | "NOT_OPEN"
  | "CHANNEL_UNAVAILABLE"
  | "READ_ONLY_CHANNEL"
  | "PAYLOAD_TOO_LARGE"
  | "INVALID_LENGTH"
  | "NO_RESPONSE"
  | "IO_FAILED";

export class TransportError extends Error {
  readonly code: TransportErrorCode;

  constructor(code: TransportErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TransportError";
    this.code = code;
  }
}

export interface ITransport {
  readonly id: string;
  open(): Promise<void>;
  close(): Promise<void>;
  isOpen(): boolean;
  getSummary(): DescriptorSummary;
  sendOutput(payload: Uint8Array, reportId?: number): Promise<void>;
  sendFeature(payload: Uint8Array, reportId?: number): Promise<void>;
  receiveFeature(reportId?: number): Promise<Uint8Array>;
  onInputReport(listener: InputReportListener): () => void;
}
