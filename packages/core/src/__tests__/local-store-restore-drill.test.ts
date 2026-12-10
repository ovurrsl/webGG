import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
} from "../profile/crc32-ieee.js";
import { computeSha256Hex, WebGGLocalStore } from "../storage/local-store.js";
import { CURRENT_SCHEMA_VERSION } from "../storage/migrations.js";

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
    expect(saved.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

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
    const rawDb = await openDB(dbName, CURRENT_SCHEMA_VERSION);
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

  it("logs category='profile_restore', severity='error' audit entries on SHA-256 mismatch and Schema 19 failure (A9)", async () => {
    const dbName = `webgg-audit-fail-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName });
    const original = makeValidBlob("Slot2-AuditFail");
    const saved = await store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob: original,
    });

    // 1. Tamper stored bytes -> SHA-256 mismatch must throw AND append error audit log
    const rawDb1 = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    const rec1 = await rawDb1.get("profileBackups", saved.id);
    rec1.blob[100] = (rec1.blob[100] ?? 0) ^ 0xff;
    await rawDb1.put("profileBackups", rec1);
    rawDb1.close();

    await expect(store.verifyAndRestoreBackup(saved.id)).rejects.toThrow(/SHA-256/i);

    const auditsAfterSha = await store.listAuditEntries();
    expect(
      auditsAfterSha.some(
        (e) =>
          e.category === "profile_restore" && e.severity === "error" && /SHA-256/i.test(e.summary),
      ),
    ).toBe(true);

    // 2. Replace stored blob with invalid Schema 19 bytes AND matching SHA-256 -> Schema 19 check must throw AND append error audit log
    const badSchemaBlob = original.slice();
    new DataView(badSchemaBlob.buffer).setUint32(4, 8, true); // wrong schema
    const badSha = await computeSha256Hex(badSchemaBlob);
    const rawDb2 = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    const rec2 = await rawDb2.get("profileBackups", saved.id);
    rec2.blob = badSchemaBlob;
    rec2.sha256Hex = badSha;
    await rawDb2.put("profileBackups", rec2);
    rawDb2.close();

    await expect(store.verifyAndRestoreBackup(saved.id)).rejects.toThrow(/Schema 19/i);

    const auditsAfterSchema = await store.listAuditEntries();
    expect(
      auditsAfterSchema.some(
        (e) =>
          e.category === "profile_restore" &&
          e.severity === "error" &&
          /Schema 19/i.test(e.summary),
      ),
    ).toBe(true);

    await store.close();
  });

  it("handles sliced Uint8Array views (byteOffset > 0), plain ArrayBuffer blobs, and concurrent close() safely (A9)", async () => {
    const dbName = `webgg-views-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName });
    const original = makeValidBlob("Slot5-Views");
    const saved = await store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1646,
      slot: 5,
      blob: original,
    });

    // Store a sliced view with non-zero byteOffset directly into IDB
    const backing = new Uint8Array(original.byteLength + 32);
    backing.fill(0xaa);
    backing.set(original, 16);
    const slicedView = new Uint8Array(backing.buffer, 16, original.byteLength);

    const rawDb1 = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    const rec1 = await rawDb1.get("profileBackups", saved.id);
    rec1.blob = slicedView;
    await rawDb1.put("profileBackups", rec1);
    rawDb1.close();

    const restoredFromView = await store.verifyAndRestoreBackup(saved.id);
    expect(restoredFromView.blob).toEqual(original);

    // Store a DataView (non-Uint8Array ArrayBufferView with byteOffset > 0) into IDB
    const rawDbView = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    const recView = await rawDbView.get("profileBackups", saved.id);
    recView.blob = new DataView(backing.buffer, 16, original.byteLength);
    await rawDbView.put("profileBackups", recView);
    rawDbView.close();

    const restoredFromDataView = await store.verifyAndRestoreBackup(saved.id);
    expect(restoredFromDataView.blob).toEqual(original);

    // Store a plain ArrayBuffer directly into IDB
    const rawDb2 = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    const rec2 = await rawDb2.get("profileBackups", saved.id);
    rec2.blob = original.buffer.slice(0);
    await rawDb2.put("profileBackups", rec2);
    rawDb2.close();

    const restoredFromArrayBuffer = await store.verifyAndRestoreBackup(saved.id);
    expect(restoredFromArrayBuffer.blob).toEqual(original);

    // Concurrent close() calls must not race or throw, and subsequent reads reopen cleanly
    await Promise.all([store.close(), store.close()]);
    const listed = await store.listProfileBackups();
    expect(listed).toHaveLength(1);
    await store.close();
  });
});
