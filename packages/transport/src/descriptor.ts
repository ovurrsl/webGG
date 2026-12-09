import {
  type ChannelLayout,
  type CollectionInspectionRow,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  type HidChannelKind,
  type ReportLayout,
  TransportError,
} from "./types.js";

const CHANNEL_USAGE_PAGE: Record<HidChannelKind, number> = {
  control: HID_USAGE_PAGE.CONTROL,
  asyncEvent: HID_USAGE_PAGE.ASYNC_EVENT,
  novaSync: HID_USAGE_PAGE.NOVA_SYNC,
};

export function calculateReportByteLength(report: HIDReportInfo): number {
  let totalBits = 0;
  for (const item of report.items ?? []) {
    const size = item.reportSize ?? 0;
    const count = item.reportCount ?? 0;
    totalBits += size * count;
  }
  return Math.ceil(totalBits / 8);
}

function resolveFirstReport(reports: readonly HIDReportInfo[] | undefined): ReportLayout | null {
  if (!reports || reports.length === 0) {
    return null;
  }
  const first = reports[0];
  if (!first) return null;
  return {
    reportId: first.reportId ?? 0,
    byteLength: calculateReportByteLength(first),
  };
}

export function inspectHidCollections(
  collections: readonly HIDCollectionInfo[],
): CollectionInspectionRow[] {
  return collections.map((collection, index) => ({
    index,
    usagePage: collection.usagePage ?? 0,
    usage: collection.usage ?? 0,
    input: resolveFirstReport(collection.inputReports),
    output: resolveFirstReport(collection.outputReports),
    feature: resolveFirstReport(collection.featureReports),
  }));
}

export function resolveChannelLayout(
  collections: readonly HIDCollectionInfo[],
  channel: HidChannelKind,
  expectedUsage?: number,
): ChannelLayout | null {
  const targetUsagePage = CHANNEL_USAGE_PAGE[channel];
  // For novaSync (0xFF00), match any vendor usage unless explicitly specified
  const usageToMatch =
    expectedUsage !== undefined
      ? expectedUsage
      : channel === "novaSync"
        ? undefined
        : HID_USAGE_VENDOR_DEFAULT;
  const matched = collections.find(
    (c) =>
      c.usagePage === targetUsagePage && (usageToMatch === undefined || c.usage === usageToMatch),
  );
  if (!matched) return null;

  return {
    channel,
    usagePage: matched.usagePage ?? targetUsagePage,
    usage: matched.usage ?? usageToMatch ?? 0,
    input: resolveFirstReport(matched.inputReports),
    output: resolveFirstReport(matched.outputReports),
    feature: resolveFirstReport(matched.featureReports),
  };
}

export function listAvailableChannels(collections: readonly HIDCollectionInfo[]): HidChannelKind[] {
  const channels: HidChannelKind[] = [];
  for (const kind of ["control", "asyncEvent", "novaSync"] as const) {
    if (resolveChannelLayout(collections, kind)) {
      channels.push(kind);
    }
  }
  return channels;
}

export function detectBestChannelKind(
  collections: readonly HIDCollectionInfo[],
): HidChannelKind | null {
  if (resolveChannelLayout(collections, "control")) return "control";
  if (resolveChannelLayout(collections, "asyncEvent")) return "asyncEvent";
  if (resolveChannelLayout(collections, "novaSync")) return "novaSync";
  return null;
}

export function padPayload(data: Uint8Array, exactLength: number): Uint8Array {
  if (!Number.isInteger(exactLength) || exactLength <= 0) {
    throw new TransportError(
      "INVALID_LENGTH",
      `Expected positive integer payload length, received ${exactLength}.`,
    );
  }
  if (data.byteLength > exactLength) {
    throw new TransportError(
      "PAYLOAD_TOO_LARGE",
      `Payload length ${data.byteLength} exceeds descriptor report length ${exactLength}.`,
    );
  }
  const buffer = new Uint8Array(exactLength);
  buffer.set(data, 0);
  return buffer;
}
