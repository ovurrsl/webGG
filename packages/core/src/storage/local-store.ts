import { type IDBPDatabase, openDB } from "idb";
import {
  BUILTIN_QUICKSET_LOADOUTS,
  isBuiltInQuickSetLoadoutId,
  type QuickSetLoadoutRecord,
  validateQuickSetLoadoutRecord,
} from "../loadouts/quickset.js";
import type { Aerox3ButtonSlotBinding } from "../profile/aerox3-codecs.js";
import { validateSchema19Profile } from "../profile/crc32-ieee.js";
import type { DeviceFamilyId } from "../registry/device-catalog.js";
import {
  type AuditCategory,
  type AuditLogRecord,
  type AuditSeverity,
  type BatteryHealthSampleRecord,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_LOCAL_DB_NAME,
  type DeviceShadowStateRecord,
  type DpiStageRecord,
  type ProfileBackupRecord,
  type RgbColorRecord,
  runLocalDbMigrations,
  type WebGGDbSchema,
} from "./migrations.js";

export interface LocalStoreOptions {
  readonly dbName?: string;
  readonly targetSchemaVersion?: number;
  readonly maxAuditEntries?: number;
  readonly maxBatterySamples?: number;
}

export interface AppendBatterySampleInput {
  readonly logicalId: string;
  readonly displayName: string;
  readonly batteryPercent: number;
  readonly isCharging: boolean;
  readonly dockBatteryPercent?: number | null | undefined;
  readonly mode: "wired" | "wireless";
  readonly timestampUtc?: string | undefined;
}

export interface BatteryHealthSummary {
  readonly sampleCount: number;
  readonly latestPercent: number | null;
  readonly minPercent: number | null;
  readonly maxPercent: number | null;
  readonly avgPercent: number | null;
  readonly estimatedDrainPerHour: number | null;
  readonly chargeTransitions: number;
}

export function summarizeBatteryHealth(
  samples: readonly BatteryHealthSampleRecord[],
): BatteryHealthSummary {
  if (samples.length === 0) {
    return {
      sampleCount: 0,
      latestPercent: null,
      minPercent: null,
      maxPercent: null,
      avgPercent: null,
      estimatedDrainPerHour: null,
      chargeTransitions: 0,
    };
  }

  const ordered = [...samples].sort((a, b) => a.timestampUtc.localeCompare(b.timestampUtc));
  let minPct = 100;
  let maxPct = 0;
  let sum = 0;
  let chargeTransitions = 0;
  let drainDropSum = 0;
  let drainHoursSum = 0;

  for (let i = 0; i < ordered.length; i++) {
    const cur = ordered[i];
    if (!cur) continue;
    minPct = Math.min(minPct, cur.batteryPercent);
    maxPct = Math.max(maxPct, cur.batteryPercent);
    sum += cur.batteryPercent;

    if (i > 0) {
      const prev = ordered[i - 1];
      if (!prev) continue;
      if (!prev.isCharging && cur.isCharging) {
        chargeTransitions++;
      }
      if (!prev.isCharging && !cur.isCharging) {
        const dtMs = Date.parse(cur.timestampUtc) - Date.parse(prev.timestampUtc);
        const drop = prev.batteryPercent - cur.batteryPercent;
        if (dtMs >= 60_000 && drop > 0) {
          drainDropSum += drop;
          drainHoursSum += dtMs / 3_600_000;
        }
      }
    }
  }

  const latest = ordered[ordered.length - 1];
  return {
    sampleCount: ordered.length,
    latestPercent: latest ? latest.batteryPercent : null,
    minPercent: minPct,
    maxPercent: maxPct,
    avgPercent: Math.round(sum / ordered.length),
    estimatedDrainPerHour:
      drainHoursSum > 0 ? Number((drainDropSum / drainHoursSum).toFixed(1)) : null,
    chargeTransitions,
  };
}

export interface SaveProfileBackupInput {
  readonly deviceFamily: DeviceFamilyId;
  readonly productId: number;
  readonly slot: number;
  readonly blob: Uint8Array;
  readonly note?: string;
}

export interface SaveDeviceShadowInput {
  readonly logicalId: string;
  readonly deviceFamily: DeviceFamilyId;
  readonly firstWriteConfirmed?: boolean;
  readonly confirmedAtUtc?: string | null;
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
  readonly novaSettings?: import("./migrations.js").NovaProPersistedSettings | undefined;
  readonly dualSenseSettings?: import("./migrations.js").DualSensePersistedSettings | undefined;
  readonly senseiRivalSettings?:
    | import("./migrations.js").SenseiRivalProPersistedSettings
    | undefined;
}

export interface AppendAuditInput {
  readonly category: AuditCategory;
  readonly severity: AuditSeverity;
  readonly deviceFamily?: DeviceFamilyId | null;
  readonly productId?: number | null;
  readonly summary: string;
  readonly hexPayload?: string | null;
}

export interface StoragePersistenceStatus {
  readonly supported: boolean;
  readonly persisted: boolean;
  readonly usageBytes: number | null;
  readonly quotaBytes: number | null;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function requestPersistentStorage(): Promise<StoragePersistenceStatus> {
  if (typeof navigator === "undefined" || !navigator.storage) {
    return { supported: false, persisted: false, usageBytes: null, quotaBytes: null };
  }
  let persisted = false;
  try {
    persisted = (await navigator.storage.persisted?.()) ?? false;
    if (!persisted && typeof navigator.storage.persist === "function") {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    const estimate = await navigator.storage.estimate?.();
    usageBytes = estimate?.usage ?? null;
    quotaBytes = estimate?.quota ?? null;
  } catch {
    // Ignore storage estimate failures
  }

  return { supported: true, persisted, usageBytes, quotaBytes };
}

function normalizeStoredBlob(raw: unknown, backupId: string): Uint8Array {
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (
    raw instanceof ArrayBuffer ||
    Object.prototype.toString.call(raw) === "[object ArrayBuffer]"
  ) {
    return new Uint8Array(raw as ArrayBuffer);
  }
  throw new Error(`Backup "${backupId}" contains an unsupported binary payload type.`);
}

export class WebGGLocalStore {
  private readonly dbName: string;
  private readonly targetSchemaVersion: number;
  private readonly maxAuditEntries: number;
  private readonly maxBatterySamples: number;
  private dbPromise: Promise<IDBPDatabase<WebGGDbSchema>> | null = null;

  constructor(options: LocalStoreOptions = {}) {
    this.dbName = options.dbName ?? DEFAULT_LOCAL_DB_NAME;
    this.targetSchemaVersion = options.targetSchemaVersion ?? CURRENT_SCHEMA_VERSION;
    this.maxAuditEntries = options.maxAuditEntries ?? 1000;
    this.maxBatterySamples = options.maxBatterySamples ?? 500;
  }

  private getDb(): Promise<IDBPDatabase<WebGGDbSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<WebGGDbSchema>(this.dbName, this.targetSchemaVersion, {
        upgrade: (db, oldVersion, newVersion) => {
          runLocalDbMigrations(db, oldVersion, newVersion ?? this.targetSchemaVersion);
        },
        blocking: () => {
          void this.close().catch(() => undefined);
        },
      }).catch((err: unknown) => {
        this.dbPromise = null;
        throw err;
      });
    }
    return this.dbPromise;
  }

  async saveProfileBackup(input: SaveProfileBackupInput): Promise<ProfileBackupRecord> {
    let profileName = "";
    if (input.deviceFamily === "keyboard-apex-pro-gen3") {
      const check = validateSchema19Profile(input.blob);
      if (!check.valid) {
        throw new Error(`Refusing to back up invalid Schema 19 profile: ${check.reason}`);
      }
      profileName = check.profileName;
    }

    const blobCopy = new Uint8Array(input.blob.byteLength);
    blobCopy.set(input.blob);
    const sha256Hex = await computeSha256Hex(blobCopy);

    const record: ProfileBackupRecord = {
      id: crypto.randomUUID(),
      schemaVersion: this.targetSchemaVersion,
      createdAtUtc: new Date().toISOString(),
      deviceFamily: input.deviceFamily,
      productId: input.productId,
      slot: input.slot,
      sha256Hex,
      profileName,
      blob: blobCopy,
      note: input.note ?? "",
    };

    const db = await this.getDb();
    await db.put("profileBackups", record);
    await this.appendAuditEntry({
      category: "profile_backup",
      severity: "info",
      deviceFamily: input.deviceFamily,
      productId: input.productId,
      summary: `Saved slot ${input.slot} backup ${record.id} (SHA-256 ${sha256Hex.slice(0, 12)}...)`,
    });
    return record;
  }

  async listProfileBackups(): Promise<ProfileBackupRecord[]> {
    const db = await this.getDb();
    const all = await db.getAll("profileBackups");
    return all.sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc));
  }

  async importVerifiedProfileBackup(record: ProfileBackupRecord): Promise<void> {
    const blobBytes = normalizeStoredBlob(record.blob, record.id);
    const computedSha = await computeSha256Hex(blobBytes);
    if (computedSha !== record.sha256Hex) {
      throw new Error(`Refusing to import corrupted backup "${record.id}": SHA-256 mismatch.`);
    }
    if (record.deviceFamily === "keyboard-apex-pro-gen3") {
      const check = validateSchema19Profile(blobBytes);
      if (!check.valid) {
        throw new Error(`Refusing to import invalid Schema 19 backup: ${check.reason}`);
      }
    }
    const blobCopy = new Uint8Array(blobBytes.byteLength);
    blobCopy.set(blobBytes);
    const db = await this.getDb();
    await db.put("profileBackups", { ...record, blob: blobCopy });
  }

  async verifyAndRestoreBackup(backupId: string): Promise<ProfileBackupRecord> {
    const db = await this.getDb();
    const record = await db.get("profileBackups", backupId);
    if (!record) {
      throw new Error(`Backup "${backupId}" was not found in local IndexedDB.`);
    }

    const blobBytes = normalizeStoredBlob(record.blob, backupId);
    const computedSha = await computeSha256Hex(blobBytes);
    if (computedSha !== record.sha256Hex) {
      const reason = `Backup integrity failure for "${backupId}": SHA-256 mismatch (expected ${record.sha256Hex}, computed ${computedSha}).`;
      try {
        await this.appendAuditEntry({
          category: "profile_restore",
          severity: "error",
          deviceFamily: record.deviceFamily,
          productId: record.productId,
          summary: reason,
        });
      } catch {
        // Best-effort audit logging: always throw integrity error
      }
      throw new Error(reason);
    }

    if (record.deviceFamily === "keyboard-apex-pro-gen3") {
      const check = validateSchema19Profile(blobBytes);
      if (!check.valid) {
        const reason = `Backup Schema 19 validation failed for "${backupId}": ${check.reason}`;
        try {
          await this.appendAuditEntry({
            category: "profile_restore",
            severity: "error",
            deviceFamily: record.deviceFamily,
            productId: record.productId,
            summary: reason,
          });
        } catch {
          // Best-effort audit logging: always throw integrity error
        }
        throw new Error(reason);
      }
    }

    await this.appendAuditEntry({
      category: "profile_restore",
      severity: "info",
      deviceFamily: record.deviceFamily,
      productId: record.productId,
      summary: `Verified backup ${backupId} (slot ${record.slot}, SHA-256 OK)`,
    });

    return { ...record, blob: blobBytes.slice() };
  }

  async getDeviceShadow(logicalId: string): Promise<DeviceShadowStateRecord | null> {
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("deviceShadows")) {
      return null;
    }
    return (await db.get("deviceShadows", logicalId)) ?? null;
  }

  async listDeviceShadows(): Promise<DeviceShadowStateRecord[]> {
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("deviceShadows")) {
      return [];
    }
    return db.getAll("deviceShadows");
  }

  async saveDeviceShadow(input: SaveDeviceShadowInput): Promise<DeviceShadowStateRecord> {
    const db = await this.getDb();
    const existing = db.objectStoreNames.contains("deviceShadows")
      ? await db.get("deviceShadows", input.logicalId)
      : undefined;
    const nowUtc = new Date().toISOString();
    const firstWriteConfirmed = input.firstWriteConfirmed ?? existing?.firstWriteConfirmed ?? false;
    const confirmedAtUtc =
      input.confirmedAtUtc !== undefined
        ? input.confirmedAtUtc
        : firstWriteConfirmed
          ? (existing?.confirmedAtUtc ?? nowUtc)
          : null;

    const buttonSlots = input.buttonSlots ?? existing?.buttonSlots;
    const sleepMinutes = input.sleepMinutes ?? existing?.sleepMinutes;
    const dimSeconds = input.dimSeconds ?? existing?.dimSeconds;
    const highEfficiencyMode = input.highEfficiencyMode ?? existing?.highEfficiencyMode;
    const reactiveColor =
      input.reactiveColor !== undefined ? input.reactiveColor : existing?.reactiveColor;
    const startupLighting = input.startupLighting ?? existing?.startupLighting;
    const rainbowEnabled = input.rainbowEnabled ?? existing?.rainbowEnabled;
    const novaSettings = input.novaSettings ?? existing?.novaSettings;
    const dualSenseSettings = input.dualSenseSettings ?? existing?.dualSenseSettings;
    const senseiRivalSettings = input.senseiRivalSettings ?? existing?.senseiRivalSettings;

    const record: DeviceShadowStateRecord = {
      logicalId: input.logicalId,
      deviceFamily: input.deviceFamily,
      firstWriteConfirmed,
      confirmedAtUtc,
      dpiStages: input.dpiStages.map((s) => ({ x: s.x, y: s.y, lod: s.lod })),
      activeDpiIndex: input.activeDpiIndex,
      pollingWirelessHz: input.pollingWirelessHz,
      pollingWiredHz: input.pollingWiredHz,
      rgbZones: input.rgbZones.map((z) => ({ r: z.r, g: z.g, b: z.b })),
      ...(buttonSlots !== undefined ? { buttonSlots: buttonSlots.map((b) => ({ ...b })) } : {}),
      ...(sleepMinutes !== undefined ? { sleepMinutes } : {}),
      ...(dimSeconds !== undefined ? { dimSeconds } : {}),
      ...(highEfficiencyMode !== undefined ? { highEfficiencyMode } : {}),
      ...(reactiveColor !== undefined
        ? {
            reactiveColor:
              reactiveColor === null
                ? null
                : { r: reactiveColor.r, g: reactiveColor.g, b: reactiveColor.b },
          }
        : {}),
      ...(startupLighting !== undefined ? { startupLighting } : {}),
      ...(rainbowEnabled !== undefined ? { rainbowEnabled } : {}),
      ...(novaSettings !== undefined ? { novaSettings: { ...novaSettings } } : {}),
      ...(dualSenseSettings !== undefined ? { dualSenseSettings: { ...dualSenseSettings } } : {}),
      ...(senseiRivalSettings !== undefined
        ? { senseiRivalSettings: { ...senseiRivalSettings } }
        : {}),
      updatedAtUtc: nowUtc,
    };

    await db.put("deviceShadows", record);
    return record;
  }

  async confirmDeviceFirstWrite(
    logicalId: string,
    deviceFamily: DeviceFamilyId,
    defaults: Omit<SaveDeviceShadowInput, "logicalId" | "deviceFamily" | "firstWriteConfirmed">,
  ): Promise<DeviceShadowStateRecord> {
    const existing = await this.getDeviceShadow(logicalId);
    const nowUtc = new Date().toISOString();
    const record = await this.saveDeviceShadow({
      logicalId,
      deviceFamily,
      firstWriteConfirmed: true,
      confirmedAtUtc: existing?.confirmedAtUtc ?? nowUtc,
      dpiStages: existing?.dpiStages ?? defaults.dpiStages,
      activeDpiIndex: existing?.activeDpiIndex ?? defaults.activeDpiIndex,
      pollingWirelessHz: existing?.pollingWirelessHz ?? defaults.pollingWirelessHz,
      pollingWiredHz: existing?.pollingWiredHz ?? defaults.pollingWiredHz,
      rgbZones: existing?.rgbZones ?? defaults.rgbZones,
    });
    await this.appendAuditEntry({
      category: "shadow_state",
      severity: "info",
      deviceFamily,
      productId: null,
      summary: `Confirmed one-time write-only shadow state tracking for ${logicalId}`,
    });
    return record;
  }

  async appendAuditEntry(input: AppendAuditInput): Promise<AuditLogRecord> {
    const db = await this.getDb();
    const record: AuditLogRecord = {
      id: crypto.randomUUID(),
      timestampUtc: new Date().toISOString(),
      category: input.category,
      severity: input.severity,
      deviceFamily: input.deviceFamily ?? null,
      productId: input.productId ?? null,
      summary: input.summary,
      hexPayload: input.hexPayload ?? null,
    };

    const tx = db.transaction("auditLogs", "readwrite");
    const seq = await tx.store.add(record);

    const count = await tx.store.count();
    if (count > this.maxAuditEntries) {
      const excess = count - this.maxAuditEntries;
      let cursor = await tx.store.openCursor();
      let deleted = 0;
      while (cursor && deleted < excess) {
        await cursor.delete();
        deleted++;
        cursor = await cursor.continue();
      }
    }
    await tx.done;

    return { ...record, seq };
  }

  async listAuditEntries(limit = 200): Promise<AuditLogRecord[]> {
    const db = await this.getDb();
    const all = await db.getAll("auditLogs");
    return all.sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0)).slice(0, limit);
  }

  async listQuickSetLoadouts(): Promise<QuickSetLoadoutRecord[]> {
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("quicksetLoadouts")) {
      return BUILTIN_QUICKSET_LOADOUTS.map((item) => ({ ...item }));
    }

    const stored = await db.getAll("quicksetLoadouts");
    const byId = new Map<string, QuickSetLoadoutRecord>();
    for (const record of stored) {
      byId.set(record.id, {
        ...record,
        builtIn: isBuiltInQuickSetLoadoutId(record.id),
      });
    }

    const builtIns = BUILTIN_QUICKSET_LOADOUTS.map((preset) => {
      const override = byId.get(preset.id);
      return override ? { ...override, builtIn: true } : { ...preset };
    });

    const customs = stored
      .filter((record) => !isBuiltInQuickSetLoadoutId(record.id))
      .map((record) => ({ ...record, builtIn: false }))
      .sort((a, b) => b.updatedAtUtc.localeCompare(a.updatedAtUtc) || a.id.localeCompare(b.id));

    return [...builtIns, ...customs];
  }

  async putQuickSetLoadout(record: QuickSetLoadoutRecord): Promise<QuickSetLoadoutRecord> {
    const validated = validateQuickSetLoadoutRecord(record);
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("quicksetLoadouts")) {
      throw new Error(
        `Database "${this.dbName}" is opened below schema v3 and does not contain quicksetLoadouts.`,
      );
    }
    await db.put("quicksetLoadouts", validated);
    return validated;
  }

  async deleteQuickSetLoadout(id: string): Promise<void> {
    if (typeof id !== "string" || id.trim().length === 0) {
      throw new Error("Invalid QuickSet loadout id.");
    }
    const trimmedId = id.trim();
    if (isBuiltInQuickSetLoadoutId(trimmedId)) {
      throw new Error(`Cannot delete built-in QuickSet loadout "${trimmedId}".`);
    }

    const db = await this.getDb();
    if (!db.objectStoreNames.contains("quicksetLoadouts")) {
      return;
    }
    const existing = await db.get("quicksetLoadouts", trimmedId);
    if (existing?.builtIn) {
      throw new Error(`Cannot delete built-in QuickSet loadout "${trimmedId}".`);
    }
    await db.delete("quicksetLoadouts", trimmedId);
  }

  async appendBatterySample(input: AppendBatterySampleInput): Promise<BatteryHealthSampleRecord> {
    const db = await this.getDb();
    const record: BatteryHealthSampleRecord = {
      timestampUtc: input.timestampUtc ?? new Date().toISOString(),
      logicalId: input.logicalId,
      displayName: input.displayName,
      batteryPercent: Math.max(0, Math.min(100, Math.round(input.batteryPercent))),
      isCharging: Boolean(input.isCharging),
      dockBatteryPercent:
        input.dockBatteryPercent === null || input.dockBatteryPercent === undefined
          ? null
          : Math.max(0, Math.min(100, Math.round(input.dockBatteryPercent))),
      mode: input.mode,
    };

    if (!db.objectStoreNames.contains("batteryHistory")) {
      return record;
    }

    const tx = db.transaction("batteryHistory", "readwrite");
    const seq = await tx.store.add(record);
    const total = await tx.store.count();
    if (total > this.maxBatterySamples) {
      const stored = await tx.store.getAll();
      const oldestFirst = stored.toSorted(
        (a, b) => a.timestampUtc.localeCompare(b.timestampUtc) || (a.seq ?? 0) - (b.seq ?? 0),
      );
      let toDelete = total - this.maxBatterySamples;
      for (const sample of oldestFirst) {
        if (toDelete <= 0) break;
        if (sample.seq === undefined) continue;
        await tx.store.delete(sample.seq);
        toDelete--;
      }
    }
    await tx.done;
    return { ...record, seq };
  }

  async listBatterySamples(logicalId?: string, limit = 180): Promise<BatteryHealthSampleRecord[]> {
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("batteryHistory")) {
      return [];
    }
    const raw = logicalId
      ? await db.getAllFromIndex("batteryHistory", "by-logical-id", logicalId)
      : await db.getAll("batteryHistory");
    return raw
      .sort((a, b) => a.timestampUtc.localeCompare(b.timestampUtc) || (a.seq ?? 0) - (b.seq ?? 0))
      .slice(-Math.max(1, limit));
  }

  async clearBatteryHistory(): Promise<void> {
    const db = await this.getDb();
    if (!db.objectStoreNames.contains("batteryHistory")) {
      return;
    }
    await db.clear("batteryHistory");
  }

  async close(): Promise<void> {
    const pending = this.dbPromise;
    if (!pending) return;
    this.dbPromise = null;
    try {
      const db = await pending;
      db.close();
    } catch {
      // Ignore failures from an openDB call that never resolved
    }
  }
}
