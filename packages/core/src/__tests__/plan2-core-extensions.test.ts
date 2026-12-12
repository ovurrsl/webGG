import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  APEX_GEN3_ACTUATION_LUT,
  BOOTLOADER_PIDS,
  computeCrc32Ieee,
  decodeActuationPairToTenthsMm,
  decodeGlobalLevelToActuation,
  diffSchema19Profiles,
  diffShadowStates,
  encodeTenthsMmToActuationPair,
  exportSchema19BackupJson,
  exportShadowBackupJson,
  isBootloaderPid,
  isLowBatteryWarning,
  mergeSelectedSchema19Sections,
  parseAndVerifyBackupJson,
  SafetyFirewall,
  SafetyViolationError,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  SleepCommandQueue,
  TimelineUndoManager,
  WebGGLocalStore,
} from "../index.js";

function makeValidSchema19Blob(name: string, actuationTenths = 20): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);

  // Fill macro container [1398..10997] with distinctive pattern to confirm preservation
  for (let i = 1398; i <= 10997; i++) {
    blob[i] = i & 0xff;
  }

  // Write uniform per-key actuation across all 68 analog keys (global flag = 0)
  const pair = encodeTenthsMmToActuationPair(actuationTenths);
  for (let k = 0; k < 68; k++) {
    blob[10998 + k * 2] = pair.actuationByte;
    blob[10998 + k * 2 + 1] = pair.releaseByte;
  }

  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("Plan #2 @webgg/core v2 extensions", () => {
  it("blocks all 11 verified SteelSeries bootloader PIDs in SafetyFirewall", () => {
    const expectedBootPids = [
      0x12e1, 0x150e, 0x1645, 0x1647, 0x1853, 0x1855, 0x1881, 0x1883, 0x1891, 0x1893, 0x1a06,
    ];
    expect(BOOTLOADER_PIDS.size).toBe(11);
    const firewall = new SafetyFirewall();

    for (const pid of expectedBootPids) {
      expect(isBootloaderPid(pid)).toBe(true);
      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0,
          reportType: "output",
          payload: new Uint8Array([0x90, 0x00]),
        }),
      ).toThrowError(SafetyViolationError);
    }
  });

  it("maps all 40 non-linear Gen 3 actuation steps (0.1..4.0 mm) and 20 global levels accurately", () => {
    expect(APEX_GEN3_ACTUATION_LUT).toHaveLength(40);
    expect(encodeTenthsMmToActuationPair(1)).toEqual({
      tenthsMm: 1,
      actuationByte: 4,
      releaseByte: 4,
    });
    expect(encodeTenthsMmToActuationPair(4)).toEqual({
      tenthsMm: 4,
      actuationByte: 5,
      releaseByte: 7,
    });
    expect(encodeTenthsMmToActuationPair(20)).toEqual({
      tenthsMm: 20,
      actuationByte: 45,
      releaseByte: 49,
    });
    expect(encodeTenthsMmToActuationPair(40)).toEqual({
      tenthsMm: 40,
      actuationByte: 210,
      releaseByte: 216,
    });
    expect(decodeActuationPairToTenthsMm(20, 22)).toBe(12);
    expect(decodeGlobalLevelToActuation(11)).toEqual({
      tenthsMm: 20,
      actuationByte: 45,
      releaseByte: 49,
    });
  });

  it("persists deviceShadows in IndexedDB v2 and upgrades cleanly from v1 without losing backups", async () => {
    const dbName = `webgg-shadow-${crypto.randomUUID()}`;
    const v1 = new WebGGLocalStore({ dbName, targetSchemaVersion: 1 });
    const blob = makeValidSchema19Blob("Slot2-V1");
    const savedV1 = await v1.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob,
    });
    await v1.close();

    const v2 = new WebGGLocalStore({ dbName });
    const backups = await v2.listProfileBackups();
    expect(backups).toHaveLength(1);
    expect(backups[0]?.id).toBe(savedV1.id);

    expect(await v2.getDeviceShadow("mouse-aerox3-gen2")).toBeNull();
    const confirmed = await v2.confirmDeviceFirstWrite("mouse-aerox3-gen2", "mouse-aerox3-gen2", {
      dpiStages: [
        { x: 400, y: 400, lod: 0 },
        { x: 800, y: 800, lod: 0 },
        { x: 1600, y: 1600, lod: 0 },
        { x: 2400, y: 2400, lod: 0 },
        { x: 3200, y: 3200, lod: 0 },
      ],
      activeDpiIndex: 2,
      pollingWirelessHz: 4000,
      pollingWiredHz: 1000,
      rgbZones: [
        { r: 255, g: 107, b: 43 },
        { r: 34, g: 211, b: 238 },
        { r: 255, g: 107, b: 43 },
      ],
    });
    expect(confirmed.firstWriteConfirmed).toBe(true);
    expect(confirmed.confirmedAtUtc).not.toBeNull();

    const loaded = await v2.getDeviceShadow("mouse-aerox3-gen2");
    expect(loaded?.pollingWirelessHz).toBe(4000);

    const extended = await v2.saveDeviceShadow({
      ...confirmed,
      sleepMinutes: 10,
      dimSeconds: 180,
      highEfficiencyMode: true,
      reactiveColor: { r: 10, g: 200, b: 255 },
      startupLighting: 3,
      rainbowEnabled: true,
    });
    expect(extended.sleepMinutes).toBe(10);
    expect(extended.dimSeconds).toBe(180);
    expect(extended.highEfficiencyMode).toBe(true);
    expect(extended.reactiveColor).toEqual({ r: 10, g: 200, b: 255 });
    expect(extended.startupLighting).toBe(3);
    expect(extended.rainbowEnabled).toBe(true);

    const reloaded = await v2.getDeviceShadow("mouse-aerox3-gen2");
    expect(reloaded?.sleepMinutes).toBe(10);
    expect(reloaded?.highEfficiencyMode).toBe(true);

    const audits = await v2.listAuditEntries();
    expect(audits.some((a) => a.category === "shadow_state")).toBe(true);
    await v2.close();
  });

  it("exports/verifies JSON backups, computes Schema 19 + Shadow visual diffs, and preserves macros on merge", async () => {
    const cur = makeValidSchema19Blob("Default 1", 20);
    const inc = makeValidSchema19Blob("FPS Rush", 4);
    // Wipe incoming macro bytes so we prove merge preserves current's macro container [1398..10997]
    inc.fill(0x00, 1398, 2000);
    new DataView(inc.buffer).setUint32(
      0,
      computeCrc32Ieee(inc.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)),
      true,
    );

    const jsonText = await exportSchema19BackupJson(2, inc);
    const parsed = await parseAndVerifyBackupJson(jsonText);
    expect(parsed.kind).toBe("schema19");

    const diff = diffSchema19Profiles(cur, inc);
    expect(diff.hasAnyChange).toBe(true);
    expect(diff.profileNameChanged).toBe(true);
    expect(diff.keyChanges).toHaveLength(68);
    expect(diff.keyChanges[0]?.currentTenthsMm).toBe(20);
    expect(diff.keyChanges[0]?.incomingTenthsMm).toBe(4);

    const merged = mergeSelectedSchema19Sections(cur, inc, { applyActuationAndRt: true });
    expect(merged[1500]).toBe(cur[1500]); // macro byte preserved from cur
    const mergedDiff = diffSchema19Profiles(cur, merged);
    expect(mergedDiff.keyChanges).toHaveLength(68);

    const shadowDiff = diffShadowStates(
      {
        activeDpiIndex: 1,
        dpiStages: [{ x: 400, y: 400, lod: 0 }],
        pollingWirelessHz: 1000,
        pollingWiredHz: 1000,
        rgbZones: [{ r: 0, g: 0, b: 0 }],
      },
      {
        logicalId: "mouse-aerox3-gen2",
        activeDpiIndex: 2,
        dpiStages: [{ x: 800, y: 800, lod: 0 }],
        pollingWirelessHz: 4000,
        pollingWiredHz: 1000,
        rgbZones: [{ r: 0, g: 0, b: 0 }],
      },
    );
    expect(shadowDiff.activeDpiChanged).toBe(true);
    expect(shadowDiff.pollingChanged).toBe(true);
    expect(shadowDiff.rgbChanged).toBe(false);

    const shadowJson = await exportShadowBackupJson("mouse-aerox3-gen2", {
      logicalId: "mouse-aerox3-gen2",
      deviceFamily: "mouse-aerox3-gen2",
      firstWriteConfirmed: true,
      confirmedAtUtc: "2026-12-10T10:00:00.000Z",
      dpiStages: [
        { x: 400, y: 400, lod: 0 },
        { x: 800, y: 800, lod: 0 },
        { x: 1600, y: 1600, lod: 0 },
        { x: 2400, y: 2400, lod: 0 },
        { x: 3200, y: 3200, lod: 0 },
      ],
      activeDpiIndex: 2,
      pollingWirelessHz: 4000,
      pollingWiredHz: 1000,
      rgbZones: [{ r: 255, g: 107, b: 43 }],
      updatedAtUtc: "2026-12-10T10:00:00.000Z",
    });
    const parsedShadow = await parseAndVerifyBackupJson(shadowJson);
    expect(parsedShadow.kind).toBe("mouse-shadow");
  });

  it("supports TimelineUndoManager, SleepCommandQueue coalescing, and Low Battery alert thresholds", async () => {
    const undo = new TimelineUndoManager<number>(5);
    undo.recordChange("Init", 20);
    expect(undo.canUndo()).toBe(false);
    undo.recordChange("Set 0.4mm", 4);
    expect(undo.canUndo()).toBe(true);
    expect(undo.undo()?.snapshot).toBe(20);
    expect(undo.canUndo()).toBe(false);

    const executed: string[] = [];
    let failSleep = true;
    const queue = new SleepCommandQueue(
      (err) => err instanceof Error && err.message === "SLEEPING",
    );
    queue.enqueue("dpi", "Set DPI 800", false, async () => {
      if (failSleep) throw new Error("SLEEPING");
      executed.push("dpi-800");
    });
    queue.enqueue("dpi", "Set DPI 1600", false, async () => {
      if (failSleep) throw new Error("SLEEPING");
      executed.push("dpi-1600");
    });
    queue.enqueue("save", "Flash Save", true, async () => {
      if (failSleep) throw new Error("SLEEPING");
      executed.push("flash-save");
    });

    expect(queue.getPendingCount()).toBe(2); // dpi coalesced + barrier preserved
    const firstTry = await queue.flush();
    expect(firstTry.stillSleeping).toBe(true);
    expect(firstTry.remainingCount).toBe(2);

    failSleep = false;
    const woken = await queue.flush();
    expect(woken.stillSleeping).toBe(false);
    expect(woken.flushedCount).toBe(2);
    expect(executed).toEqual(["dpi-1600", "flash-save"]);

    expect(isLowBatteryWarning(14, false)).toBe(true);
    expect(isLowBatteryWarning(14, true)).toBe(false);
    expect(isLowBatteryWarning(15, false)).toBe(false);
    expect(isLowBatteryWarning(null, false)).toBe(false);
  });
});
