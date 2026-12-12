import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import {
  BUILTIN_QUICKSET_LOADOUTS,
  CURRENT_SCHEMA_VERSION,
  computeCrc32Ieee,
  exportQuickSetLoadoutsJson,
  MESSAGES,
  parseQuickSetLoadoutsJson,
  type QuickSetLoadoutRecord,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  translate,
  WebGGLocalStore,
} from "../index.js";

function makeValidSchema19Blob(tag: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(tag).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("QuickSet Loadouts, IndexedDB v2 -> v3 Migration & Bilingual i18n", () => {
  it("exposes CURRENT_SCHEMA_VERSION >= 3 (v4) and upgrades an existing v2 IndexedDB database without losing backups, shadows, or audit logs", async () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(4);

    const dbName = `webgg-v2-to-v3-${crypto.randomUUID()}`;

    // 1. Seed a v2 database with a ProfileBackupRecord, DeviceShadowStateRecord, and AuditLogRecord
    const v2Store = new WebGGLocalStore({ dbName, targetSchemaVersion: 2 });
    const originalBlob = makeValidSchema19Blob("V2-Slot3-Seed");
    const seededBackup = await v2Store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 3,
      blob: originalBlob,
      note: "Seeded at schema v2",
    });

    const seededShadow = await v2Store.confirmDeviceFirstWrite(
      "mouse-aerox3-gen2",
      "mouse-aerox3-gen2",
      {
        dpiStages: [
          { x: 400, y: 400, lod: 0 },
          { x: 800, y: 800, lod: 0 },
          { x: 1600, y: 1600, lod: 0 },
          { x: 2400, y: 2400, lod: 1 },
          { x: 3200, y: 3200, lod: 1 },
        ],
        activeDpiIndex: 2,
        pollingWirelessHz: 4000,
        pollingWiredHz: 1000,
        rgbZones: [
          { r: 255, g: 107, b: 43 },
          { r: 34, g: 211, b: 238 },
          { r: 255, g: 107, b: 43 },
        ],
      },
    );
    const auditsAtV2 = await v2Store.listAuditEntries();
    expect(auditsAtV2.length).toBeGreaterThanOrEqual(2);
    await v2Store.close();

    // Verify raw v2 database lacks quicksetLoadouts prior to upgrade
    const rawV2 = await openDB(dbName, 2);
    expect(rawV2.objectStoreNames.contains("quicksetLoadouts")).toBe(false);
    expect(rawV2.objectStoreNames.contains("profileBackups")).toBe(true);
    expect(rawV2.objectStoreNames.contains("deviceShadows")).toBe(true);
    rawV2.close();

    // 2. Open at default CURRENT_SCHEMA_VERSION (v3) and assert non-destructive expansion
    const v3Store = new WebGGLocalStore({ dbName });
    const backupsAtV3 = await v3Store.listProfileBackups();
    expect(backupsAtV3).toHaveLength(1);
    expect(backupsAtV3[0]?.id).toBe(seededBackup.id);
    const restored = await v3Store.verifyAndRestoreBackup(seededBackup.id);
    expect(restored.blob).toEqual(originalBlob);

    const shadowAtV3 = await v3Store.getDeviceShadow("mouse-aerox3-gen2");
    expect(shadowAtV3).not.toBeNull();
    expect(shadowAtV3?.firstWriteConfirmed).toBe(true);
    expect(shadowAtV3?.activeDpiIndex).toBe(seededShadow.activeDpiIndex);
    expect(shadowAtV3?.pollingWirelessHz).toBe(4000);
    expect(shadowAtV3?.dpiStages).toEqual(seededShadow.dpiStages);

    const auditsAtV3 = await v3Store.listAuditEntries();
    expect(auditsAtV3.length).toBeGreaterThanOrEqual(auditsAtV2.length);

    // Confirm quicksetLoadouts object store was created at v3 and built-ins are listed
    const initialLoadouts = await v3Store.listQuickSetLoadouts();
    expect(initialLoadouts.map((l) => l.id)).toEqual(["fps", "productivity", "silent"]);
    await v3Store.close();

    const rawCurrent = await openDB(dbName, CURRENT_SCHEMA_VERSION);
    expect(rawCurrent.objectStoreNames.contains("quicksetLoadouts")).toBe(true);
    expect(rawCurrent.objectStoreNames.contains("batteryHistory")).toBe(true);
    rawCurrent.close();
  });

  it("stores and deletes custom QuickSetLoadoutRecord items while preventing deletion of built-in fps/productivity/silent", async () => {
    const dbName = `webgg-quickset-crud-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName });

    expect(BUILTIN_QUICKSET_LOADOUTS.map((l) => l.id)).toEqual(["fps", "productivity", "silent"]);
    expect(BUILTIN_QUICKSET_LOADOUTS.every((l) => l.builtIn)).toBe(true);

    const customCs2: QuickSetLoadoutRecord = {
      id: "cs2-premier",
      name: "CS2 Premier 4K",
      gameTitle: "Counter-Strike 2",
      builtIn: false,
      mouseDpi: 800,
      mousePollingHz: 4000,
      apexSlot: 1,
      apexActuationTenthsMm: 2,
      apexRapidTap: true,
      dacEqPresetId: "sonar:550e8400-e29b-41d4-a716-446655440000",
      prismTemplateId: "cyber-amber",
      oledBadgeText: "CS2 4K",
      updatedAtUtc: "2026-04-19T10:30:00.000Z",
    };

    const saved = await store.putQuickSetLoadout(customCs2);
    expect(saved).toEqual(customCs2);

    const afterPut = await store.listQuickSetLoadouts();
    expect(afterPut.map((l) => l.id)).toContain("cs2-premier");
    expect(afterPut.find((l) => l.id === "cs2-premier")).toEqual(customCs2);

    // Built-in loadouts cannot be deleted
    for (const builtInId of ["fps", "productivity", "silent"] as const) {
      await expect(store.deleteQuickSetLoadout(builtInId)).rejects.toThrow(/built-in/i);
    }

    // Custom loadout can be deleted cleanly
    await store.deleteQuickSetLoadout("cs2-premier");
    const afterDelete = await store.listQuickSetLoadouts();
    expect(afterDelete.map((l) => l.id)).toEqual(["fps", "productivity", "silent"]);

    // Rejects invalid out-of-range hardware parameters on putQuickSetLoadout too
    await expect(
      store.putQuickSetLoadout({
        ...customCs2,
        apexActuationTenthsMm: 0,
      }),
    ).rejects.toThrow(/actuation/i);
    await expect(
      store.putQuickSetLoadout({
        ...customCs2,
        mouseDpi: 30000,
      }),
    ).rejects.toThrow(/dpi/i);

    await store.close();
  });

  it("round-trips exportQuickSetLoadoutsJson -> parseQuickSetLoadoutsJson and rejects invalid JSON or out-of-range actuation/DPI", () => {
    const validOne: QuickSetLoadoutRecord = {
      id: "valorant-pro",
      name: "Valorant Radiant",
      gameTitle: "Valorant",
      builtIn: false,
      mouseDpi: 1600,
      mousePollingHz: 2000,
      apexSlot: 2,
      apexActuationTenthsMm: 3,
      apexRapidTap: true,
      dacEqPresetId: "engine:valorant-focus-v1",
      prismTemplateId: "valorant-crimson",
      oledBadgeText: "VALO",
      updatedAtUtc: "2026-04-19T11:00:00.000Z",
    };
    const sample: readonly QuickSetLoadoutRecord[] = [...BUILTIN_QUICKSET_LOADOUTS, validOne];

    const exported = exportQuickSetLoadoutsJson(sample);
    const parsed = parseQuickSetLoadoutsJson(exported);
    expect(parsed).toEqual(sample);

    // Malformed / wrong root JSON
    expect(() => parseQuickSetLoadoutsJson("{not-valid-json")).toThrow();
    expect(() => parseQuickSetLoadoutsJson("null")).toThrow();
    expect(() => parseQuickSetLoadoutsJson("{}")).toThrow();
    expect(() => parseQuickSetLoadoutsJson('{"format":"unknown","loadouts":[]}')).toThrow();

    // Out-of-range actuation (< 1 or > 40)
    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, apexActuationTenthsMm: 0 }],
        }),
      ),
    ).toThrow(/actuation/i);

    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, apexActuationTenthsMm: 41 }],
        }),
      ),
    ).toThrow(/actuation/i);

    // Out-of-range DPI (< 100 or > 26000)
    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, mouseDpi: 99 }],
        }),
      ),
    ).toThrow(/dpi/i);

    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, mouseDpi: 26001 }],
        }),
      ),
    ).toThrow(/dpi/i);

    // Oversized / blank dacEqPresetId (> 128 chars or empty whitespace)
    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, dacEqPresetId: "   " }],
        }),
      ),
    ).toThrow(/dacEqPresetId/i);

    expect(() =>
      parseQuickSetLoadoutsJson(
        JSON.stringify({
          format: "webgg-quickset-v1",
          exportedAtUtc: "2026-04-19T11:00:00.000Z",
          loadouts: [{ ...validOne, dacEqPresetId: `sonar:${"x".repeat(130)}` }],
        }),
      ),
    ).toThrow(/dacEqPresetId/i);
  });

  it("provides 100% TR/EN bilingual parity for PrismSync, Sonar, Aim Tools, Moments, QuickSet, OLED Unifont/GIF, and 401-PID Explorer keys", () => {
    expect(Object.keys(MESSAGES.tr).sort()).toEqual(Object.keys(MESSAGES.en).sort());
    for (const key of [
      "nav.prism",
      "nav.sonar",
      "nav.aimTools",
      "nav.moments",
      "nav.quickset",
      "nav.catalog",
      "prism.title",
      "sonar.title",
      "aim.title",
      "moments.title",
      "quickset.title",
      "oled.unifontTitle",
      "oled.uploadGif",
      "catalog.title",
    ] as const) {
      expect(translate("tr", key).trim().length).toBeGreaterThan(0);
      expect(translate("en", key).trim().length).toBeGreaterThan(0);
    }
  });
});
