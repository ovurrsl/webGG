import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
} from "../profile/crc32-ieee.js";
import { WebGGLocalStore } from "../storage/local-store.js";

function makeValidBlob(tag: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(tag).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("WebGGLocalStore IndexedDB backup restore drill and Audit Log (Karar 6/8)", () => {
  it("saves 12,288 B backup with UUID, UTC ISO timestamp, SHA-256 and restores it byte-for-byte", async () => {
    const dbName = `webgg-test-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName, maxAuditEntries: 500 });
    const original = makeValidBlob("Slot5-Backup");

    const saved = await store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 5,
      blob: original,
      note: "Pre-write backup",
    });

    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(saved.createdAtUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(saved.sha256Hex).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.schemaVersion).toBe(1);

    const restored = await store.verifyAndRestoreBackup(saved.id);
    expect(restored.blob).toEqual(original);
    expect(restored.sha256Hex).toBe(saved.sha256Hex);

    await store.close();
  });

  it("refuses to restore a backup whose stored bytes were tampered (SHA-256 mismatch)", async () => {
    const dbName = `webgg-tamper-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName });
    const original = makeValidBlob("Slot2-Integrity");
    const saved = await store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1646,
      slot: 2,
      blob: original,
    });

    // Tamper directly in raw IndexedDB (no test-only methods on production class)
    const rawDb = await openDB(dbName, 1);
    const rec = await rawDb.get("profileBackups", saved.id);
    rec.blob[120] = (rec.blob[120] ?? 0) ^ 0xff;
    await rawDb.put("profileBackups", rec);
    rawDb.close();

    await expect(store.verifyAndRestoreBackup(saved.id)).rejects.toThrow(/SHA-256|integrity/i);
    await store.close();
  });

  it("preserves existing backups cleanly across an Expand-Contract schema migration (v1 -> v2)", async () => {
    const dbName = `webgg-migrate-${crypto.randomUUID()}`;
    const v1Store = new WebGGLocalStore({ dbName, targetSchemaVersion: 1 });
    const original = makeValidBlob("PreMigration");
    const saved = await v1Store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob: original,
    });
    await v1Store.close();

    // Open same DB at v2 — must expand cleanly without losing v1 records
    const v2Store = new WebGGLocalStore({ dbName, targetSchemaVersion: 2 });
    const list = await v2Store.listProfileBackups();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(saved.id);
    const restored = await v2Store.verifyAndRestoreBackup(saved.id);
    expect(restored.blob).toEqual(original);
    await v2Store.close();
  });

  it("enforces bounded Audit Log ring buffer (drops oldest entries past maxAuditEntries)", async () => {
    const dbName = `webgg-audit-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName, maxAuditEntries: 5 });

    for (let i = 1; i <= 8; i++) {
      await store.appendAuditEntry({
        category: "hid_tx",
        severity: "info",
        deviceFamily: "mouse-aerox3-gen2",
        productId: 0x1890,
        summary: `Event #${i}`,
      });
    }

    const entries = await store.listAuditEntries();
    expect(entries).toHaveLength(5);
    expect(entries[0]?.summary).toBe("Event #8");
    expect(entries[4]?.summary).toBe("Event #4");
    await store.close();
  });
});
