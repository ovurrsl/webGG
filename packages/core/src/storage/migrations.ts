import type { DBSchema, IDBPDatabase } from "idb";
import type { DeviceFamilyId } from "../registry/device-catalog.js";

export const DEFAULT_LOCAL_DB_NAME = "webgg-local-db";
export const CURRENT_SCHEMA_VERSION = 1;

export type AuditCategory =
  | "device_connect"
  | "device_disconnect"
  | "hid_tx"
  | "hid_rx"
  | "safety_block"
  | "profile_backup"
  | "profile_restore"
  | "storage_persist"
  | "error";

export type AuditSeverity = "info" | "warn" | "error";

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

  // Forward-compatible v2 expansion (non-destructive; keeps v1 records 100% intact)
  if (oldVersion < 2 && newVersion >= 2) {
    if (!db.objectStoreNames.contains("meta")) {
      db.createObjectStore("meta", { keyPath: "key" });
    }
  }
}
