import { STEELSERIES_VENDOR_ID } from "@webgg/transport";

export type DeviceFamilyId =
  | "mouse-aerox3-gen2"
  | "keyboard-apex-pro-gen3"
  | "mouse-aerox5-wireless"
  | "headset-nova-pro"
  | "audio-arena-9"
  | "mousemat-qck-prism";

export type DeviceWave = 1 | 2 | 3;

export type ConnectionMode = "wired" | "wireless" | "baseStation";

export interface DeviceCatalogEntry {
  readonly family: DeviceFamilyId;
  readonly displayName: string;
  readonly wave: DeviceWave;
  readonly vendorId: number;
  readonly pids: Readonly<Partial<Record<ConnectionMode, number>>>;
  readonly minCommandIntervalMs: number;
  readonly hasReceiverCacheWarning: boolean;
}

export const BOOTLOADER_PIDS: ReadonlySet<number> = new Set([
  0x12e1, // Arctis Nova Pro Base Station Bootloader
  0x150e, // QcK Prism Cloth XL Bootloader
  0x1645, // Apex Pro TKL Gen 3 Dongle Bootloader
  0x1647, // Apex Pro TKL Gen 3 Wired Bootloader
  0x1853, // Aerox 5 Wireless Dongle Bootloader
  0x1855, // Aerox 5 Wireless Wired Bootloader
  0x1891, // Aerox 3 Wireless Gen 2 Dongle Bootloader
  0x1893, // Aerox 3 Wireless Gen 2 Wired Bootloader
  0x1a06, // Arena 9 Bootloader
]);

export const DEVICE_CATALOG: readonly DeviceCatalogEntry[] = [
  {
    family: "mouse-aerox3-gen2",
    displayName: "Aerox 3 Wireless Gen 2",
    wave: 1,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1890, wired: 0x1892 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "keyboard-apex-pro-gen3",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    wave: 1,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1644, wired: 0x1646 },
    minCommandIntervalMs: 31,
    hasReceiverCacheWarning: true,
  },
  {
    family: "mouse-aerox5-wireless",
    displayName: "Aerox 5 Wireless",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wireless: 0x1852, wired: 0x1854 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "headset-nova-pro",
    displayName: "Arctis Nova Pro Wireless (PC/PS)",
    wave: 2,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { baseStation: 0x12e0 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "audio-arena-9",
    displayName: "SteelSeries Arena 9",
    wave: 3,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { baseStation: 0x1a05, wired: 0x1a02 },
    minCommandIntervalMs: 50,
    hasReceiverCacheWarning: false,
  },
  {
    family: "mousemat-qck-prism",
    displayName: "SteelSeries QcK Prism Cloth XL",
    wave: 3,
    vendorId: STEELSERIES_VENDOR_ID,
    pids: { wired: 0x150d },
    minCommandIntervalMs: 30,
    hasReceiverCacheWarning: false,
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

export function resolveDeviceByPid(productId: number): ResolvedPidMatch | null {
  for (const entry of DEVICE_CATALOG) {
    for (const [mode, pid] of Object.entries(entry.pids) as [ConnectionMode, number][]) {
      if (pid === productId) {
        return { entry, mode };
      }
    }
  }
  return null;
}

export function resolveSiblingModePid(productId: number): SiblingPidInfo | null {
  const match = resolveDeviceByPid(productId);
  if (!match) return null;
  for (const [mode, pid] of Object.entries(match.entry.pids) as [ConnectionMode, number][]) {
    if (mode !== match.mode && pid !== undefined) {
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
