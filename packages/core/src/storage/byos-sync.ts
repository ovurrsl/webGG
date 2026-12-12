import { type QuickSetLoadoutRecord, validateQuickSetLoadoutRecord } from "../loadouts/quickset.js";
import { computeSha256Hex } from "./local-store.js";
import type {
  BatteryHealthSampleRecord,
  DeviceShadowStateRecord,
  ProfileBackupRecord,
} from "./migrations.js";

export const BYOS_SYNC_FILENAME = "webgg-workspace-sync.json";
export const BYOS_SYNC_SCHEMA = "webgg-workspace-sync-v1" as const;

export interface SerializedProfileBackupV1 {
  readonly id: string;
  readonly schemaVersion: number;
  readonly createdAtUtc: string;
  readonly deviceFamily: ProfileBackupRecord["deviceFamily"];
  readonly productId: number;
  readonly slot: number;
  readonly sha256Hex: string;
  readonly profileName: string;
  readonly blobBase64: string;
  readonly note: string;
}

export interface WebGGWorkspaceSyncPayloadV1 {
  readonly deviceShadows: readonly DeviceShadowStateRecord[];
  readonly quicksetLoadouts: readonly QuickSetLoadoutRecord[];
  readonly batteryHistory: readonly BatteryHealthSampleRecord[];
  readonly profileBackups: readonly SerializedProfileBackupV1[];
}

export interface WebGGWorkspaceSyncSnapshotV1 {
  readonly schema: typeof BYOS_SYNC_SCHEMA;
  readonly exportedAtUtc: string;
  readonly sha256Hex: string;
  readonly payload: WebGGWorkspaceSyncPayloadV1;
}

export interface WorkspaceSyncInput {
  readonly deviceShadows: readonly DeviceShadowStateRecord[];
  readonly quicksetLoadouts: readonly QuickSetLoadoutRecord[];
  readonly batteryHistory: readonly BatteryHealthSampleRecord[];
  readonly profileBackups: readonly ProfileBackupRecord[];
}

export interface WorkspaceSyncParsedResult {
  readonly exportedAtUtc: string;
  readonly sha256Hex: string;
  readonly deviceShadows: readonly DeviceShadowStateRecord[];
  readonly quicksetLoadouts: readonly QuickSetLoadoutRecord[];
  readonly batteryHistory: readonly BatteryHealthSampleRecord[];
  readonly profileBackups: readonly ProfileBackupRecord[];
}

export interface ISyncProvider {
  readonly kind: "local-directory" | "google-drive";
  readonly label: string;
  isSupported(): boolean;
  isConnected(): boolean;
  getDirectoryName(): string | null;
  getLastSyncedAt(): string | null;
  connect(): Promise<string>;
  disconnect(): void;
  pushSnapshot(snapshot: WebGGWorkspaceSyncSnapshotV1): Promise<string>;
  pullSnapshot(): Promise<WebGGWorkspaceSyncSnapshotV1 | null>;
}

interface WritableFileLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FileHandleLike {
  getFile(): Promise<{ text(): Promise<string> }>;
  createWritable(): Promise<WritableFileLike>;
}

export interface DirectoryHandleLike {
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
}

interface FileSystemPickerWindow {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: "read" | "readwrite";
  }) => Promise<DirectoryHandleLike>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: readonly {
      description?: string;
      accept: Readonly<Record<string, readonly string[]>>;
    }[];
  }) => Promise<FileHandleLike>;
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: readonly {
      description?: string;
      accept: Readonly<Record<string, readonly string[]>>;
    }[];
  }) => Promise<readonly FileHandleLike[]>;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function createWorkspaceSyncSnapshot(
  input: WorkspaceSyncInput,
): Promise<WebGGWorkspaceSyncSnapshotV1> {
  const payload: WebGGWorkspaceSyncPayloadV1 = {
    deviceShadows: [...input.deviceShadows],
    quicksetLoadouts: [...input.quicksetLoadouts],
    batteryHistory: [...input.batteryHistory],
    profileBackups: input.profileBackups.map((b) => ({
      id: b.id,
      schemaVersion: b.schemaVersion,
      createdAtUtc: b.createdAtUtc,
      deviceFamily: b.deviceFamily,
      productId: b.productId,
      slot: b.slot,
      sha256Hex: b.sha256Hex,
      profileName: b.profileName,
      blobBase64: bytesToBase64(b.blob),
      note: b.note,
    })),
  };

  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const sha256Hex = await computeSha256Hex(payloadBytes);

  return {
    schema: BYOS_SYNC_SCHEMA,
    exportedAtUtc: new Date().toISOString(),
    sha256Hex,
    payload,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertDeviceShadowRecord(value: unknown, index: number): DeviceShadowStateRecord {
  if (!isRecord(value)) {
    throw new Error(`BYOS device shadow at index ${index} must be an object.`);
  }
  if (typeof value.logicalId !== "string" || value.logicalId.length === 0) {
    throw new Error(`BYOS device shadow at index ${index} is missing logicalId.`);
  }
  if (typeof value.deviceFamily !== "string" || value.deviceFamily.length === 0) {
    throw new Error(`BYOS device shadow at index ${index} is missing deviceFamily.`);
  }
  if (!Array.isArray(value.dpiStages) || !Array.isArray(value.rgbZones)) {
    throw new Error(`BYOS device shadow at index ${index} has an invalid stage or zone list.`);
  }
  if (typeof value.updatedAtUtc !== "string") {
    throw new Error(`BYOS device shadow at index ${index} is missing updatedAtUtc.`);
  }
  return value as unknown as DeviceShadowStateRecord;
}

function assertBatterySampleRecord(value: unknown, index: number): BatteryHealthSampleRecord {
  if (!isRecord(value)) {
    throw new Error(`BYOS battery sample at index ${index} must be an object.`);
  }
  if (typeof value.logicalId !== "string" || value.logicalId.length === 0) {
    throw new Error(`BYOS battery sample at index ${index} is missing logicalId.`);
  }
  if (typeof value.timestampUtc !== "string" || value.timestampUtc.length === 0) {
    throw new Error(`BYOS battery sample at index ${index} is missing timestampUtc.`);
  }
  if (typeof value.batteryPercent !== "number" || !Number.isFinite(value.batteryPercent)) {
    throw new Error(`BYOS battery sample at index ${index} has an invalid batteryPercent.`);
  }
  if (typeof value.isCharging !== "boolean") {
    throw new Error(`BYOS battery sample at index ${index} has an invalid charging flag.`);
  }
  if (value.mode !== "wired" && value.mode !== "wireless") {
    throw new Error(`BYOS battery sample at index ${index} has an invalid mode.`);
  }
  return value as unknown as BatteryHealthSampleRecord;
}

export async function parseAndVerifyWorkspaceSyncSnapshot(
  rawJson: string,
): Promise<WorkspaceSyncParsedResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid BYOS workspace sync JSON file.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("BYOS sync file must contain a JSON object.");
  }
  const obj = parsed as Partial<WebGGWorkspaceSyncSnapshotV1>;
  if (obj.schema !== BYOS_SYNC_SCHEMA) {
    throw new Error(`Unsupported BYOS sync schema: ${String(obj.schema ?? "unknown")}`);
  }
  if (typeof obj.sha256Hex !== "string" || typeof obj.exportedAtUtc !== "string" || !obj.payload) {
    throw new Error("BYOS sync snapshot is missing checksum or payload fields.");
  }

  const expectedHash = await computeSha256Hex(
    new TextEncoder().encode(JSON.stringify(obj.payload)),
  );
  if (expectedHash !== obj.sha256Hex) {
    throw new Error("BYOS sync snapshot failed SHA-256 integrity verification.");
  }

  const rawShadows = Array.isArray(obj.payload.deviceShadows)
    ? obj.payload.deviceShadows.map((item, index) => assertDeviceShadowRecord(item, index))
    : [];
  const rawLoadouts = Array.isArray(obj.payload.quicksetLoadouts)
    ? obj.payload.quicksetLoadouts.map((item) => validateQuickSetLoadoutRecord(item))
    : [];
  const rawBattery = Array.isArray(obj.payload.batteryHistory)
    ? obj.payload.batteryHistory.map((item, index) => assertBatterySampleRecord(item, index))
    : [];
  const rawBackups = Array.isArray(obj.payload.profileBackups) ? obj.payload.profileBackups : [];

  const decodedBackups: ProfileBackupRecord[] = [];
  for (const item of rawBackups) {
    const blob = base64ToBytes(item.blobBase64);
    const blobHash = await computeSha256Hex(blob);
    if (blobHash !== item.sha256Hex) {
      throw new Error(`Backup "${item.id}" inside BYOS snapshot failed SHA-256 check.`);
    }
    decodedBackups.push({
      id: item.id,
      schemaVersion: item.schemaVersion,
      createdAtUtc: item.createdAtUtc,
      deviceFamily: item.deviceFamily,
      productId: item.productId,
      slot: item.slot,
      sha256Hex: item.sha256Hex,
      profileName: item.profileName,
      blob,
      note: item.note,
    });
  }

  return {
    exportedAtUtc: obj.exportedAtUtc,
    sha256Hex: obj.sha256Hex,
    deviceShadows: rawShadows,
    quicksetLoadouts: rawLoadouts,
    batteryHistory: rawBattery,
    profileBackups: decodedBackups,
  };
}

export function isLocalDirectorySyncSupported(): boolean {
  if (typeof window === "undefined") return false;
  return typeof (window as unknown as FileSystemPickerWindow).showDirectoryPicker === "function";
}

/**
 * Zero-OAuth, zero-server BYOS provider built on Chrome File System Access API
 * (`docs/06-BYOS-STORAGE-RESEARCH.md`). Users can point it at any local folder
 * (including Google Drive, OneDrive, iCloud Drive, or Syncthing synced folders).
 */
export class LocalDirectorySyncProvider implements ISyncProvider {
  readonly kind = "local-directory" as const;
  readonly label = "Local Sync Folder (File System Access API)";
  private handle: DirectoryHandleLike | null = null;
  private lastSyncedAt: string | null = null;

  constructor(initialHandle?: DirectoryHandleLike | null) {
    this.handle = initialHandle ?? null;
  }

  isSupported(): boolean {
    return this.handle !== null || isLocalDirectorySyncSupported();
  }

  isConnected(): boolean {
    return this.handle !== null;
  }

  getDirectoryName(): string | null {
    return this.handle?.name ?? null;
  }

  getLastSyncedAt(): string | null {
    return this.lastSyncedAt;
  }

  async connect(): Promise<string> {
    if (this.handle) return this.handle.name;
    const picker =
      typeof window !== "undefined"
        ? (window as unknown as FileSystemPickerWindow).showDirectoryPicker
        : undefined;
    if (typeof picker !== "function") {
      throw new Error(
        "File System Access API (showDirectoryPicker) is not supported in this browser.",
      );
    }
    this.handle = await picker({ id: "webgg-byos-sync", mode: "readwrite" });
    return this.handle.name;
  }

  disconnect(): void {
    this.handle = null;
  }

  async pushSnapshot(snapshot: WebGGWorkspaceSyncSnapshotV1): Promise<string> {
    if (!this.handle) {
      throw new Error("No local sync directory connected.");
    }
    const fileHandle = await this.handle.getFileHandle(BYOS_SYNC_FILENAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(`${JSON.stringify(snapshot, null, 2)}\n`);
    await writable.close();
    this.lastSyncedAt = snapshot.exportedAtUtc;
    return this.lastSyncedAt;
  }

  async pullSnapshot(): Promise<WebGGWorkspaceSyncSnapshotV1 | null> {
    if (!this.handle) {
      throw new Error("No local sync directory connected.");
    }
    try {
      const fileHandle = await this.handle.getFileHandle(BYOS_SYNC_FILENAME, { create: false });
      const file = await fileHandle.getFile();
      const text = await file.text();
      const parsed = await parseAndVerifyWorkspaceSyncSnapshot(text);
      this.lastSyncedAt = parsed.exportedAtUtc;
      return JSON.parse(text) as WebGGWorkspaceSyncSnapshotV1;
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "NotFoundError") {
        return null;
      }
      throw err;
    }
  }
}
