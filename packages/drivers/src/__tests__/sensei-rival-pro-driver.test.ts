import "fake-indexeddb/auto";
import {
  ChannelGate,
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  encodeSenseiRivalDpiPayload,
  encodeSenseiRivalPerfPayload,
  PacketDemuxer,
  SafetyFirewall,
  type SenseiRivalAsyncEvent,
  SleepCommandQueue,
  WebGGLocalStore,
} from "@webgg/core";
import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  createDeviceDriver,
  DeviceSleepError,
  isSleepNackError,
  SenseiRivalProDriver,
} from "../index.js";

describe("SenseiRivalProDriver (0x1880 Base Station, 0x1882 8K Dongle, 0x1884 USB-C Wired)", () => {
  it("reads full 17-opcode snapshot, writes 65K DPI/LOD/LAD (RAM-only, zero 0x09 spam), SuperSync 8K, 4-Key Chord, and handles 0xFFC1 events", async () => {
    const base = createHardwareFixtureTransport("sensei-pro-base");
    const asyncCh = createHardwareFixtureTransport("sensei-pro-async");
    await base.open();
    await asyncCh.open();

    let sleeping = false;
    base.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      const out = new Uint8Array(64);
      out[0] = op;
      out[1] = 0x00;

      if (op === 0xc4) {
        out[2] = 1; // Sensei Pro Mini
      } else if (op === 0xc3) {
        out[2] = 1; // White
      } else if (op === 0x90) {
        out.set(new TextEncoder().encode("2.15.1"), 2);
        out.set(new TextEncoder().encode("2.16.4"), 32);
      } else if (op === 0xb0) {
        const fsId = report.payload[1] ?? 0;
        out.set(new TextEncoder().encode(fsId === 0 ? "SS-BASE-8K01" : "SS-MINI-8K99"), 2);
      } else if (op === 0xbc) {
        out[2] = sleeping ? 0 : 1;
      } else if (op === 0x92) {
        out[2] = sleeping ? 255 : 94;
        out[3] = 0;
        out[4] = 100; // Spare dock battery 100%
      } else if (op === 0xb4) {
        const dpi = encodeSenseiRivalDpiPayload(
          [
            { x: 800, y: 800, lodTenthsMm: 10, ladTenthsMm: 10 },
            { x: 54000, y: 54000, lodTenthsMm: 7, ladTenthsMm: 14 },
          ],
          1,
        );
        out.set(dpi.subarray(1), 2);
      } else if (op === 0xad) {
        const perf = encodeSenseiRivalPerfPayload(
          [
            { pollingHz: 1000, reportHz: 1000 },
            { pollingHz: 8000, reportHz: 8000 },
          ],
          1,
        );
        out.set(perf.subarray(1), 2);
      } else if (op === 0xaa) {
        for (let i = 0; i < DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS.length; i++) {
          out[2 + i * 5] = DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS[i]?.actionCode ?? 0;
        }
      } else if (op === 0x98) {
        out[2] = 1; // Motion Sync
      } else if (op === 0x9a) {
        out[2] = 0; // LAN Mode
      } else if (op === 0x9b) {
        out[2] = 1; // Max Perf
      } else if (op === 0x9c) {
        new DataView(out.buffer).setUint32(2, 4, true);
      } else if (op === 0x96) {
        out[2] = 0;
        out[3] = 1;
        new DataView(out.buffer).setUint16(4, 600, true);
      } else if (op === 0x99) {
        out[2] = 0;
        out[3] = 15;
        out[4] = 6;
      } else if (op === 0xa9) {
        new DataView(out.buffer).setUint32(2, 600_000, true); // 10 min
      } else if (op === 0xa5) {
        out[2] = 1; // Battery LED
      }
      emit(0x00, out);
    });

    const demuxer = new PacketDemuxer(base);
    const gate = new ChannelGate(base, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const store = new WebGGLocalStore({ dbName: `drv-sr-${crypto.randomUUID()}` });
    const driver = createDeviceDriver({
      logicalId: "mouse-sensei-pro",
      transport: base,
      asyncTransport: asyncCh,
      gate,
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    }) as SenseiRivalProDriver;

    expect(driver).toBeInstanceOf(SenseiRivalProDriver);
    expect(driver.family).toBe("mouse-sensei-pro");
    expect(driver.supportsChargerBattery).toBe(true);

    const snap = await driver.readFullSnapshot();
    expect(snap.identity).toMatchObject({
      modelName: "Sensei Pro Mini",
      colorName: "White",
      imagePath: "/assets/devices/sensei-pro-white.webp",
    });
    expect(snap.firmware).toEqual({
      endpointFirmware: "2.15.1",
      mouseFirmware: "2.16.4",
    });
    expect(snap.endpointSerial).toBe("SS-BASE-8K01");
    expect(snap.mouseSerial).toBe("SS-MINI-8K99");
    expect(snap.battery).toMatchObject({
      connectionState: "connected",
      percent: 94,
      chargerBatteryPercent: 100,
      dockBatteryBars: 3,
    });
    expect(snap.dpi.stages[1]).toEqual({ x: 54000, y: 54000, lodTenthsMm: 7, ladTenthsMm: 14 });
    expect(snap.perf.profiles[1]).toEqual({ pollingHz: 8000, reportHz: 8000 });
    expect(snap.scrollJump).toEqual({ enabled: true, delayMs: 600 });
    expect(snap.sleepMinutes).toBe(10);

    // RAM-only Smart DPI write MUST NOT emit 0x09 flash save!
    const beforeCount = base.sentOutputs.length;
    await driver.writeDpiAndLodStages([{ x: 65000, y: 65000, lodTenthsMm: 8, ladTenthsMm: 11 }], 0);
    const sentAfterDpi = base.sentOutputs.slice(beforeCount).map((r) => r.payload[0]);
    expect(sentAfterDpi).toEqual([0x34]);
    expect(sentAfterDpi).not.toContain(0x09);

    // SuperSync preset orchestrates 0x2D, 0x1C, 0x18, 0x1B, 0x1A cleanly
    const beforeSync = base.sentOutputs.length;
    await driver.applySuperSyncPreset("tournament-2k");
    expect(base.sentOutputs.slice(beforeSync).map((r) => r.payload[0])).toEqual([
      0x2d, 0x1c, 0x18, 0x1b, 0x1a,
    ]);

    // 4-key chord button write + explicit 0x09 flash commit
    const chordSlots = DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS.map((s, idx) =>
      idx === 3
        ? { actionCode: 0x51, paramBytes: [0xe0, 0xe1, 0x16, 0x00] as const }
        : { actionCode: s.actionCode, paramBytes: s.paramBytes },
    );
    const savedShadow = await driver.writeButtonMap(chordSlots);
    expect(savedShadow.buttonSlots?.[3]?.actionName).toBe("Chord (Left Ctrl + Left Shift + 0x16)");
    await driver.commitFlash();
    expect(base.sentOutputs.at(-1)?.payload[0]).toBe(0x09);

    // Async 0xFFC1 events
    const events: SenseiRivalAsyncEvent[] = [];
    const unsub = driver.subscribeAsyncEvents((ev) => events.push(ev));
    asyncCh.emitInputReport(0x00, new Uint8Array([0x12, 81, 1, 95]));
    asyncCh.emitInputReport(0x00, new Uint8Array([0x2e, 0]));
    asyncCh.emitInputReport(0x00, new Uint8Array([0x2f, 1]));
    unsub();
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ kind: "battery", mousePercent: 81, chargerPercent: 95 });

    // Sleeping wireless state throws DeviceSleepError on readFullSnapshot and marks connected_sleeping on readBattery
    sleeping = true;
    const sleepBat = await driver.readBattery();
    expect(sleepBat.connectionState).toBe("connected_sleeping");
    await expect(driver.readFullSnapshot()).rejects.toThrowError(DeviceSleepError);
  });
});
