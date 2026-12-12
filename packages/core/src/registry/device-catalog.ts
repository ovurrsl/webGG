import {
  type DescriptorSummary,
  DUALSENSE_PRODUCT_ID,
  detectDualSenseTransportFromSummary,
  isDualSenseProductId,
  SONY_VENDOR_ID,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";

export type DeviceFamilyId =
  | "mouse-aerox3-gen2"
  | "keyboard-apex-pro-gen3"
  | "mouse-aerox5-wireless"
  | "mouse-sensei-pro"
  | "mouse-rival-pro"
  | "headset-nova-pro"
  | "audio-arena-9"
  | "mousemat-qck-prism"
  | "controller-dualsense";

export type DeviceVendorId = "steelseries" | "sony";

export type DeviceCategory =
  | "mouse"
  | "keyboard"
  | "headset"
  | "speaker"
  | "mousepad"
  | "controller";

export type DeviceWave = 1 | 2 | 3;

export type ConnectionMode = "wired" | "wireless" | "baseStation";

export interface DeviceCatalogEntry {
  readonly family: DeviceFamilyId;
  readonly vendor: DeviceVendorId;
  readonly category: DeviceCategory;
  readonly displayName: string;
  readonly imagePath: string;
  readonly wave: DeviceWave;
  readonly vendorId: number;
  readonly pids: Readonly<Partial<Record<ConnectionMode, number>>>;
  readonly minCommandIntervalMs: number;
  readonly hasReceiverCacheWarning: boolean;
}

export interface PlannedMultiVendorDevice {
  readonly id: string;
  readonly vendor: DeviceVendorId;
  readonly category: DeviceCategory;
  readonly displayName: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly notes: string;
}

export const BOOTLOADER_PIDS: ReadonlySet<number> = new Set([
  0x12e1, // Arctis Nova Pro Wireless Base Station Bootloader
  0x150e, // QcK Prism Cloth XL Bootloader
  0x1645, // Apex Pro TKL Gen 3 Dongle Bootloader
  0x1647, // Apex Pro TKL Gen 3 Wired Bootloader
  0x1853, // Aerox 5 Wireless Dongle Bootloader
  0x1855, // Aerox 5 Wireless Wired Bootloader
  0x1881, // Sensei Pro / Rival Pro Base Station Bootloader
  0x1883, // Sensei Pro / Rival Pro 8K Travel Dongle Bootloader
  0x1891, // Aerox 3 Wireless Gen 2 Dongle Bootloader
  0x1893, // Aerox 3 Wireless Gen 2 Wired Bootloader
  0x1a06, // Arena 9 Bootloader
]);

export const SENSEI_RIVAL_PRO_PIDS: Readonly<Record<ConnectionMode, number>> = {
  baseStation: 0x1880,
  wireless: 0x1882,
  wired: 0x1884,
};

export function isSenseiRivalProFamily(
  family: string | null | undefined,
): family is "mouse-sensei-pro" | "mouse-rival-pro" {
  return family === "mouse-sensei-pro" || family === "mouse-rival-pro";
}

export const DEVICE_CATALOG: readonly DeviceCatalogEntry[] = [
  {
    family: "mouse-sensei-pro",
    vendor: "steelseries",
    category: "mouse",
    displayName: "Sensei Pro",
    imagePath: "/assets/devices/sensei-pro-black.webp",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: SENSEI_RIVAL_PRO_PIDS,
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "mouse-rival-pro",
    vendor: "steelseries",
    category: "mouse",
    displayName: "Rival Pro",
    imagePath: "/assets/devices/rival-pro-black.webp",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: SENSEI_RIVAL_PRO_PIDS,
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "mouse-aerox3-gen2",
    vendor: "steelseries",
    category: "mouse",
    displayName: "Aerox 3 Wireless Gen 2",
    imagePath: "/assets/devices/aerox-3-wireless-gen2.webp",
    wave: 1,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1890, wired: 0x1892 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "keyboard-apex-pro-gen3",
    vendor: "steelseries",
    category: "keyboard",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    imagePath: "/assets/devices/apex-pro-tkl-wl-gen3.webp",
    wave: 1,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1644, wired: 0x1646 },
    minCommandIntervalMs: 31,
    hasReceiverCacheWarning: true,
  },
  {
    family: "mouse-aerox5-wireless",
    vendor: "steelseries",
    category: "mouse",
    displayName: "Aerox 5 Wireless",
    imagePath: "/assets/devices/aerox-5-wireless.webp",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1852, wired: 0x1854 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "headset-nova-pro",
    vendor: "steelseries",
    category: "headset",
    displayName: "Arctis Nova Pro Wireless",
    imagePath: "/assets/devices/arctis-nova-pro-wireless.webp",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { baseStation: 0x12e0 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "audio-arena-9",
    vendor: "steelseries",
    category: "speaker",
    displayName: "Arena 9",
    imagePath: "/assets/devices/arena-9.webp",
    wave: 3,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { baseStation: 0x1a05, wired: 0x1a02 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "mousemat-qck-prism",
    vendor: "steelseries",
    category: "mousepad",
    displayName: "QcK Prism Cloth XL",
    imagePath: "/assets/devices/qck-prism-cloth-xl.webp",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wired: 0x150d },
    minCommandIntervalMs: 30,
    hasReceiverCacheWarning: false,
  },
  {
    family: "controller-dualsense",
    vendor: "sony",
    category: "controller",
    displayName: "PlayStation DualSense Wireless Controller",
    imagePath: "/assets/devices/dualsense-wireless.svg",
    wave: 3,
    vendorId: SONY_VENDOR_ID,
    pids: { wired: DUALSENSE_PRODUCT_ID, wireless: DUALSENSE_PRODUCT_ID },
    minCommandIntervalMs: 8,
    hasReceiverCacheWarning: false,
  },
] as const;

export const PLANNED_MULTI_VENDOR_DEVICES: readonly PlannedMultiVendorDevice[] = [
  {
    id: "sony-dualsense-edge",
    vendor: "sony",
    category: "controller",
    displayName: "PlayStation DualSense Edge Wireless Controller",
    vendorId: SONY_VENDOR_ID,
    productId: 0x0df2,
    notes:
      "Fn buttons, Back Paddles, Onboard Profile Indicator & EEPROM calibration notice supported via controller-dualsense.",
  },
] as const;

export interface ResolvedPidMatch {
  readonly entry: DeviceCatalogEntry;
  readonly mode: ConnectionMode;
}

export interface SiblingPidInfo {
  readonly entry: DeviceCatalogEntry;
  readonly currentMode: ConnectionMode;
  readonly siblingMode: ConnectionMode;
  readonly siblingPid: number;
}

export function getDeviceCatalogEntryByFamily(
  family: string | null | undefined,
): DeviceCatalogEntry | null {
  if (!family) return null;
  return DEVICE_CATALOG.find((entry) => entry.family === family) ?? null;
}

const SIBLING_MODE_PRIORITY: readonly ConnectionMode[] = ["wired", "baseStation", "wireless"];

export function resolveDeviceByPid(
  productId: number,
  summaryOrHint?:
    | string
    | (Pick<
        DescriptorSummary,
        "input" | "output" | "inputReports" | "outputReports" | "allCollections"
      > & { readonly productName?: string }),
): ResolvedPidMatch | null {
  const productNameHint =
    typeof summaryOrHint === "string" ? summaryOrHint : summaryOrHint?.productName;
  const summary = typeof summaryOrHint === "string" ? undefined : summaryOrHint;
  const preferRival = Boolean(productNameHint && /\brival\b/i.test(productNameHint));
  for (const entry of DEVICE_CATALOG) {
    if (entry.family === "mouse-sensei-pro" && preferRival) continue;
    if (entry.family === "mouse-rival-pro" && !preferRival) continue;
    if (entry.family === "controller-dualsense" && isDualSenseProductId(productId)) {
      const mode: ConnectionMode =
        summary && detectDualSenseTransportFromSummary(summary) === "bluetooth"
          ? "wireless"
          : "wired";
      return { entry, mode };
    }
    for (const [mode, pid] of Object.entries(entry.pids) as [ConnectionMode, number][]) {
      if (pid === productId) {
        return { entry, mode };
      }
    }
  }
  return null;
}

export function resolveSiblingModePid(
  productId: number,
  productNameHint?: string,
): SiblingPidInfo | null {
  const match = resolveDeviceByPid(productId, productNameHint);
  if (!match) return null;
  for (const mode of SIBLING_MODE_PRIORITY) {
    const pid = match.entry.pids[mode];
    if (mode !== match.mode && pid !== undefined && pid !== productId) {
      return {
        entry: match.entry,
        currentMode: match.mode,
        siblingMode: mode,
        siblingPid: pid,
      };
    }
  }
  return null;
}

export function isBootloaderPid(productId: number): boolean {
  return BOOTLOADER_PIDS.has(productId);
}
