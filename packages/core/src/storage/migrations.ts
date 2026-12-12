import type { DBSchema, IDBPDatabase } from "idb";
import type { QuickSetLoadoutRecord } from "../loadouts/quickset.js";
import type { Aerox3ButtonSlotBinding } from "../profile/aerox3-codecs.js";
import type {
  SenseiRivalColorCode,
  SenseiRivalDpiStage,
  SenseiRivalHighEfficiencyRateCode,
  SenseiRivalLedIndicatorMode,
  SenseiRivalModelCode,
  SenseiRivalPerfProfile,
} from "../profile/sensei-rival-pro-codecs.js";
import type { DeviceFamilyId } from "../registry/device-catalog.js";

export const DEFAULT_LOCAL_DB_NAME = "webgg-local-db";
export const CURRENT_SCHEMA_VERSION = 4;

export type AuditCategory =
  | "device_connect"
  | "device_disconnect"
  | "hid_tx"
  | "hid_rx"
  | "safety_block"
  | "profile_backup"
  | "profile_restore"
  | "shadow_state"
  | "storage_persist"
  | "quickset_loadout"
  | "byos_sync"
  | "error";

export type AuditSeverity = "info" | "warn" | "error";

export interface DpiStageRecord {
  readonly x: number;
  readonly y: number;
  readonly lod: number;
}

export interface RgbColorRecord {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface NovaProPersistedSettings {
  readonly sidetoneLevel: number;
  readonly micVolume: number;
  readonly gainMode: "low" | "high";
  readonly lineOutMode: "stream" | "speakers";
  readonly oledBrightness: number;
  readonly autoOffMinutes?: number | undefined;
  readonly bluetoothStartup?: boolean | undefined;
  readonly bluetoothCallAutoMode?: "none" | "attenuate12db" | "mute" | undefined;
  readonly homeScreenType?: "detailed" | "simple" | undefined;
  readonly oledDimTimer?: number | undefined;
}

export interface DualSensePersistedSettings {
  readonly lightbar: RgbColorRecord;
  readonly lightbarBrightness: 0 | 1 | 2;
  readonly playerLeds: number;
  readonly muteLed: "off" | "solid" | "pulse";
  readonly headphoneVolume: number;
  readonly speakerVolume: number;
  readonly micVolume: number;
  readonly speakerPreampGain: number;
  readonly rumbleAttenuation: number;
  readonly triggerAttenuation: number;
  readonly audioRoute: "headphone" | "headphone_mono" | "split_hp_spk" | "speaker_only";
  readonly hapticLowPassFilter: boolean;
  readonly leftTrigger: Record<string, unknown>;
  readonly rightTrigger: Record<string, unknown>;
  readonly dynamicLightbarMode?:
    | "static"
    | "battery"
    | "audio_reactive"
    | "trigger_reactive"
    | "rainbow_prism"
    | undefined;
  readonly prismSyncEnabled?: boolean | undefined;
  readonly sceneShortcutsEnabled?: boolean | undefined;
  readonly btSlotAliases?: Readonly<Record<string, string>> | undefined;
}

export interface SenseiRivalProPersistedSettings {
  readonly modelCode: SenseiRivalModelCode;
  readonly colorCode: SenseiRivalColorCode;
  readonly endpointFirmware?: string | undefined;
  readonly mouseFirmware?: string | undefined;
  readonly endpointSerial?: string | undefined;
  readonly mouseSerial?: string | undefined;
  readonly dpiStages: readonly SenseiRivalDpiStage[];
  readonly activeDpiIndex: number;
  readonly perfProfiles: readonly SenseiRivalPerfProfile[];
  readonly activePerfIndex: number;
  readonly motionSyncEnabled: boolean;
  readonly lanModeEnabled: boolean;
  readonly maxPerformanceEnabled: boolean;
  readonly clickResponseMs: number;
  readonly scrollJumpEnabled: boolean;
  readonly scrollJumpDelayMs: number;
  readonly highEfficiencyThresholdPercent: number;
  readonly highEfficiencyRateCode: SenseiRivalHighEfficiencyRateCode;
  readonly sleepMinutes: number;
  readonly ledIndicatorMode: SenseiRivalLedIndicatorMode;
  readonly smartMenuDpiEnabled?: boolean | undefined;
  readonly smartMenuDpiValue?: number | undefined;
}

export interface DeviceShadowStateRecord {
  readonly logicalId: string;
  readonly deviceFamily: DeviceFamilyId;
  readonly firstWriteConfirmed: boolean;
  readonly confirmedAtUtc: string | null;
  readonly dpiStages: readonly DpiStageRecord[];
  readonly activeDpiIndex: number;
  readonly pollingWirelessHz: number;
  readonly pollingWiredHz: number;
  readonly rgbZones: readonly RgbColorRecord[];
  readonly buttonSlots?: readonly Aerox3ButtonSlotBinding[] | undefined;
  readonly sleepMinutes?: number | undefined;
  readonly dimSeconds?: number | undefined;
  readonly highEfficiencyMode?: boolean | undefined;
  readonly reactiveColor?: RgbColorRecord | null | undefined;
  readonly startupLighting?: number | undefined;
  readonly rainbowEnabled?: boolean | undefined;
  readonly novaSettings?: NovaProPersistedSettings | undefined;
  readonly dualSenseSettings?: DualSensePersistedSettings | undefined;
  readonly senseiRivalSettings?: SenseiRivalProPersistedSettings | undefined;
  readonly updatedAtUtc: string;
}

export interface ProfileBackupRecord {
  readonly id: string;
  readonly schemaVersion: number;
  readonly createdAtUtc: string;
  readonly deviceFamily: DeviceFamilyId;
  readonly productId: number;
  readonly slot: number;
  readonly sha256Hex: string;
  readonly profileName: string;
  readonly blob: Uint8Array;
  readonly note: string;
}

export interface AuditLogRecord {
  readonly seq?: number;
  readonly id: string;
  readonly timestampUtc: string;
  readonly category: AuditCategory;
  readonly severity: AuditSeverity;
  readonly deviceFamily: DeviceFamilyId | null;
  readonly productId: number | null;
  readonly summary: string;
  readonly hexPayload: string | null;
}

export interface MetaRecord {
  readonly key: string;
  readonly value: string;
  readonly updatedAtUtc: string;
}

export interface BatteryHealthSampleRecord {
  readonly seq?: number;
  readonly timestampUtc: string;
  readonly logicalId: string;
  readonly displayName: string;
  readonly batteryPercent: number;
  readonly isCharging: boolean;
  readonly dockBatteryPercent: number | null;
  readonly mode: "wired" | "wireless";
}

export interface WebGGDbSchema extends DBSchema {
  profileBackups: {
    key: string;
    value: ProfileBackupRecord;
    indexes: { "by-created": string; "by-device-slot": [string, number] };
  };
  auditLogs: {
    key: number;
    value: AuditLogRecord;
    indexes: { "by-timestamp": string };
  };
  deviceShadows: {
    key: string;
    value: DeviceShadowStateRecord;
    indexes: { "by-family": string };
  };
  quicksetLoadouts: {
    key: string;
    value: QuickSetLoadoutRecord;
    indexes: { "by-updated": string };
  };
  batteryHistory: {
    key: number;
    value: BatteryHealthSampleRecord;
    indexes: { "by-logical-id": string; "by-timestamp": string };
  };
  meta: {
    key: string;
    value: MetaRecord;
  };
}

/**
 * Expand-Contract IndexedDB schema migration pipeline.
 * Every version upgrade is strictly additive (never drops existing user backups).
 */
export function runLocalDbMigrations(
  db: IDBPDatabase<WebGGDbSchema>,
  oldVersion: number,
  newVersion: number,
): void {
  if (oldVersion < 1) {
    const backups = db.createObjectStore("profileBackups", { keyPath: "id" });
    backups.createIndex("by-created", "createdAtUtc");
    backups.createIndex("by-device-slot", ["deviceFamily", "slot"]);

    const audit = db.createObjectStore("auditLogs", {
      keyPath: "seq",
      autoIncrement: true,
    });
    audit.createIndex("by-timestamp", "timestampUtc");

    db.createObjectStore("meta", { keyPath: "key" });
  }

  // Non-destructive v2 expansion: adds deviceShadows for Karar 3/8 Seçenek A
  if (oldVersion < 2 && newVersion >= 2) {
    if (!db.objectStoreNames.contains("meta")) {
      db.createObjectStore("meta", { keyPath: "key" });
    }
    if (!db.objectStoreNames.contains("deviceShadows")) {
      const shadows = db.createObjectStore("deviceShadows", { keyPath: "logicalId" });
      shadows.createIndex("by-family", "deviceFamily");
    }
  }

  // Non-destructive v3 expansion: adds quicksetLoadouts while keeping v1/v2 stores intact
  if (oldVersion < 3 && newVersion >= 3) {
    if (!db.objectStoreNames.contains("quicksetLoadouts")) {
      const loadouts = db.createObjectStore("quicksetLoadouts", { keyPath: "id" });
      loadouts.createIndex("by-updated", "updatedAtUtc");
    }
  }

  // Non-destructive v4 expansion: adds batteryHistory telemetry ring buffer for Wave 3 Battery Health Analytics
  if (oldVersion < 4 && newVersion >= 4) {
    if (!db.objectStoreNames.contains("batteryHistory")) {
      const battery = db.createObjectStore("batteryHistory", {
        keyPath: "seq",
        autoIncrement: true,
      });
      battery.createIndex("by-logical-id", "logicalId");
      battery.createIndex("by-timestamp", "timestampUtc");
    }
  }
}
