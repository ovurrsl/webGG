import {
  type ChannelLayout,
  type CollectionInspectionRow,
  type DescriptorSummary,
  HID_USAGE_GAMEPAD,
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
  gamepad: HID_USAGE_PAGE.GENERIC_DESKTOP,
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

function resolveAllReports(reports: readonly HIDReportInfo[] | undefined): ReportLayout[] {
  if (!reports || reports.length === 0) {
    return [];
  }
  return reports.map((r) => ({
    reportId: r.reportId ?? 0,
    byteLength: calculateReportByteLength(r),
  }));
}

function resolvePrimaryReport(
  reports: readonly ReportLayout[],
  channel: HidChannelKind,
  direction: "input" | "output" | "feature",
): ReportLayout | null {
  if (reports.length === 0) {
    return null;
  }
  if (channel === "gamepad" && direction !== "feature") {
    const btReport = reports.find((r) => r.reportId === 0x31 && r.byteLength >= 70);
    if (btReport) return btReport;
    const usbId = direction === "input" ? 0x01 : 0x02;
    const usbReport = reports.find((r) => r.reportId === usbId);
    if (usbReport) return usbReport;
  }
  return reports[0] ?? null;
}

export function findReportLayout(
  reports: readonly ReportLayout[] | undefined,
  fallback: ReportLayout | null,
  reportId?: number,
): ReportLayout | null {
  if (reportId === undefined) {
    return fallback;
  }
  if (reports && reports.length > 0) {
    const matched = reports.find((r) => r.reportId === reportId);
    if (matched) return matched;
  }
  if (fallback && fallback.reportId === reportId) {
    return fallback;
  }
  return null;
}

export function inspectHidCollections(
  collections: readonly HIDCollectionInfo[],
): CollectionInspectionRow[] {
  return collections.map((collection, index) => {
    const inputReports = resolveAllReports(collection.inputReports);
    const outputReports = resolveAllReports(collection.outputReports);
    const featureReports = resolveAllReports(collection.featureReports);
    return {
      index,
      usagePage: collection.usagePage ?? 0,
      usage: collection.usage ?? 0,
      input: inputReports[0] ?? null,
      output: outputReports[0] ?? null,
      feature: featureReports[0] ?? null,
      ...(inputReports.length > 1 ? { inputReports } : {}),
      ...(outputReports.length > 1 ? { outputReports } : {}),
      ...(featureReports.length > 1 ? { featureReports } : {}),
    };
  });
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
        : channel === "gamepad"
          ? HID_USAGE_GAMEPAD
          : HID_USAGE_VENDOR_DEFAULT;
  const matched = collections.find(
    (c) =>
      c.usagePage === targetUsagePage && (usageToMatch === undefined || c.usage === usageToMatch),
  );
  if (!matched) return null;

  const inputReports = resolveAllReports(matched.inputReports);
  const outputReports = resolveAllReports(matched.outputReports);
  const featureReports = resolveAllReports(matched.featureReports);

  return {
    channel,
    usagePage: matched.usagePage ?? targetUsagePage,
    usage: matched.usage ?? usageToMatch ?? 0,
    input: resolvePrimaryReport(inputReports, channel, "input"),
    output: resolvePrimaryReport(outputReports, channel, "output"),
    feature: resolvePrimaryReport(featureReports, channel, "feature"),
    ...(inputReports.length > 1 ? { inputReports } : {}),
    ...(outputReports.length > 1 ? { outputReports } : {}),
    ...(featureReports.length > 1 ? { featureReports } : {}),
  };
}

export function listAvailableChannels(collections: readonly HIDCollectionInfo[]): HidChannelKind[] {
  const channels: HidChannelKind[] = [];
  for (const kind of ["control", "asyncEvent", "novaSync", "gamepad"] as const) {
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
  if (resolveChannelLayout(collections, "gamepad")) return "gamepad";
  return null;
}

/**
 * DualSense uses PID 0x0CE6 on both USB and Bluetooth. Distinguish transport
 * solely from HID descriptor report geometry (0x31 77-byte report = Bluetooth).
 */
export function detectDualSenseTransportKind(
  collections: readonly HIDCollectionInfo[],
): "usb" | "bluetooth" {
  const layout = resolveChannelLayout(collections, "gamepad");
  if (!layout) {
    return "usb";
  }
  const hasBtOutput =
    (layout.output?.reportId === 0x31 && layout.output.byteLength >= 70) ||
    (layout.outputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70);
  const hasBtInput =
    (layout.input?.reportId === 0x31 && layout.input.byteLength >= 70) ||
    (layout.inputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70);
  return hasBtOutput || hasBtInput ? "bluetooth" : "usb";
}

export function detectDualSenseTransportFromSummary(
  summary: Pick<
    DescriptorSummary,
    "input" | "output" | "inputReports" | "outputReports" | "allCollections"
  >,
): "usb" | "bluetooth" {
  const hasBtOutput =
    (summary.output?.reportId === 0x31 && summary.output.byteLength >= 70) ||
    (summary.outputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70) ||
    summary.allCollections.some(
      (c) =>
        (c.output?.reportId === 0x31 && c.output.byteLength >= 70) ||
        (c.outputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70),
    );
  const hasBtInput =
    (summary.input?.reportId === 0x31 && summary.input.byteLength >= 70) ||
    (summary.inputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70) ||
    summary.allCollections.some(
      (c) =>
        (c.input?.reportId === 0x31 && c.input.byteLength >= 70) ||
        (c.inputReports ?? []).some((r) => r.reportId === 0x31 && r.byteLength >= 70),
    );
  return hasBtOutput || hasBtInput ? "bluetooth" : "usb";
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
