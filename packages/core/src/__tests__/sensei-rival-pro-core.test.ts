import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  encodeSenseiRivalButtonMapPayload,
  encodeSenseiRivalClickResponseWrite,
  encodeSenseiRivalDpiPayload,
  encodeSenseiRivalFlagWrite,
  encodeSenseiRivalFlashSave,
  encodeSenseiRivalHighEfficiencyWrite,
  encodeSenseiRivalLedIndicatorWrite,
  encodeSenseiRivalPerfPayload,
  encodeSenseiRivalScrollJumpWrite,
  encodeSenseiRivalSleepTimerWrite,
  exportShadowBackupJson,
  isBootloaderPid,
  isSenseiRivalOverdriveDpi,
  LogicalDeviceManager,
  parseAndVerifyBackupJson,
  parseSenseiRivalAsyncEvent,
  parseSenseiRivalBatteryReply,
  parseSenseiRivalButtonMapReply,
  parseSenseiRivalDpiReply,
  parseSenseiRivalFirmwareReply,
  parseSenseiRivalPerfReply,
  parseSenseiRivalScrollJumpReply,
  resolveDeviceByPid,
  resolveSenseiRivalIdentity,
  resolveSiblingModePid,
  SafetyFirewall,
  SafetyViolationError,
} from "../index.js";

describe("Sensei Pro & Rival Pro 8K Core Safety, Registry & Codecs", () => {
  const firewall = new SafetyFirewall();

  it("blocks Bootloader PIDs 0x1881 and 0x1883 globally with BOOTLOADER_PID_BLOCKED", () => {
    expect(isBootloaderPid(0x1881)).toBe(true);
    expect(isBootloaderPid(0x1883)).toBe(true);

    for (const pid of [0x1881, 0x1883]) {
      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "output",
          payload: new Uint8Array([0x90]),
        }),
      ).toThrowError(SafetyViolationError);
    }
  });

  it("blocks all DFU/firmware opcodes (0x01, 0x02, 0x03, 0x2C, 0x3D, 0x84), DFU-prep 0x19 zero-bytes, and factory reset (0xFD)", () => {
    for (const pid of [0x1880, 0x1882, 0x1884]) {
      for (const forbidden of [0x01, 0x02, 0x03, 0x2c, 0x3d, 0x84, 0xfd]) {
        let caught: SafetyViolationError | null = null;
        try {
          firewall.assertAllowed({
            productId: pid,
            reportId: 0x00,
            reportType: "output",
            payload: new Uint8Array([forbidden, 0x00]),
          });
        } catch (err) {
          caught = err as SafetyViolationError;
        }
        expect(caught).toBeInstanceOf(SafetyViolationError);
        expect(caught?.code).toBe("FORBIDDEN_OPCODE");
      }

      // DFU prep pattern 0x19 0x00 0x00 0x00 MUST be rejected
      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "output",
          payload: new Uint8Array([0x19, 0x00, 0x00, 0x00]),
        }),
      ).toThrowError(SafetyViolationError);

      // Feature report writes MUST be rejected
      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "feature",
          payload: new Uint8Array([0x90]),
        }),
      ).toThrowError(SafetyViolationError);
    }
  });

  it("allows valid 65K Overdrive DPI (0x34), 8000 Hz UWB Perf (0x2D), 4-Key Chord Buttons (0x2A), and rejects invalid bounds", () => {
    const dpiPayload = encodeSenseiRivalDpiPayload(
      [
        { x: 800, y: 800, lodTenthsMm: 7, ladTenthsMm: 10 },
        { x: 65000, y: 42500, lodTenthsMm: 17, ladTenthsMm: 12 },
      ],
      1,
    );
    expect(isSenseiRivalOverdriveDpi(65000)).toBe(true);
    expect(isSenseiRivalOverdriveDpi(42000)).toBe(false);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1880,
        reportId: 0x00,
        reportType: "output",
        payload: dpiPayload,
      }),
    ).not.toThrow();

    const perfPayload = encodeSenseiRivalPerfPayload(
      [
        { pollingHz: 1000, reportHz: 1000 },
        { pollingHz: 8000, reportHz: 8000 },
      ],
      1,
    );
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1882,
        reportId: 0x00,
        reportType: "output",
        payload: perfPayload,
      }),
    ).not.toThrow();

    // Violating reportHz <= pollingHz (reportCode=0 [8000Hz] < pollingCode=3 [1000Hz]) MUST fail firewall
    const badPerf = new Uint8Array(perfPayload);
    badPerf[3] = 0; // 8000 Hz report
    badPerf[4] = 3; // 1000 Hz polling
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1882,
        reportId: 0x00,
        reportType: "output",
        payload: badPerf,
      }),
    ).toThrowError(SafetyViolationError);

    // 4-key hardware chord on Button 4 (Left Ctrl + Left Shift + Key S) while keeping Left Click on Button 1
    const chordSlots = DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS.map((s, idx) =>
      idx === 3
        ? { actionCode: 0x51, paramBytes: [0xe0, 0xe1, 0x16, 0x00] as const }
        : { actionCode: s.actionCode, paramBytes: s.paramBytes },
    );
    const btnPayload = encodeSenseiRivalButtonMapPayload(chordSlots);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1884,
        reportId: 0x00,
        reportType: "output",
        payload: btnPayload,
      }),
    ).not.toThrow();

    // All safe config writes pass firewall
    for (const pkt of [
      encodeSenseiRivalFlagWrite(0x18, true),
      encodeSenseiRivalFlagWrite(0x1a, true),
      encodeSenseiRivalFlagWrite(0x1b, false),
      encodeSenseiRivalLedIndicatorWrite(1),
      encodeSenseiRivalHighEfficiencyWrite({ batteryThresholdPercent: 15, rateCode: 6 }),
      encodeSenseiRivalSleepTimerWrite(10),
      encodeSenseiRivalScrollJumpWrite({ enabled: true, delayMs: 600 }),
      encodeSenseiRivalClickResponseWrite(2),
      encodeSenseiRivalFlashSave(),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x1880,
          reportId: 0x00,
          reportType: "output",
          payload: pkt,
        }),
      ).not.toThrow();
    }
  });

  it("decodes Byte[2..] replies (0x90, 0x92, 0xB4, 0xAD, 0xAA, 0x96) and Byte[1..] 0xFFC1 async events accurately", () => {
    const fwFrame = new Uint8Array(64);
    fwFrame[0] = 0x90;
    fwFrame[1] = 0x00;
    fwFrame.set(new TextEncoder().encode("2.15.1"), 2);
    fwFrame.set(new TextEncoder().encode("2.16.0"), 32);
    expect(parseSenseiRivalFirmwareReply(fwFrame)).toEqual({
      endpointFirmware: "2.15.1",
      mouseFirmware: "2.16.0",
    });

    const batFrame = new Uint8Array(64);
    batFrame.set([0x92, 0x00, 91, 1, 100]);
    expect(parseSenseiRivalBatteryReply(batFrame)).toMatchObject({
      mousePercent: 91,
      isCharging: true,
      chargerPercent: 100,
      sleeping: false,
    });

    const dpiReq = encodeSenseiRivalDpiPayload(
      [
        { x: 400, y: 400, lodTenthsMm: 7, ladTenthsMm: 8 },
        { x: 52000, y: 52000, lodTenthsMm: 14, ladTenthsMm: 17 },
      ],
      1,
    );
    const dpiReply = new Uint8Array(64);
    dpiReply[0] = 0xb4;
    dpiReply[1] = 0x00;
    dpiReply.set(dpiReq.subarray(1), 2);
    expect(parseSenseiRivalDpiReply(dpiReply)).toEqual({
      activeIndex: 1,
      stages: [
        { x: 400, y: 400, lodTenthsMm: 7, ladTenthsMm: 8 },
        { x: 52000, y: 52000, lodTenthsMm: 14, ladTenthsMm: 17 },
      ],
    });

    const perfReq = encodeSenseiRivalPerfPayload(
      [
        { pollingHz: 2000, reportHz: 1000 },
        { pollingHz: 8000, reportHz: 8000 },
      ],
      1,
    );
    const perfReply = new Uint8Array(64);
    perfReply[0] = 0xad;
    perfReply[1] = 0x00;
    perfReply.set(perfReq.subarray(1), 2);
    expect(parseSenseiRivalPerfReply(perfReply)).toEqual({
      activeIndex: 1,
      profiles: [
        { pollingHz: 2000, reportHz: 1000 },
        { pollingHz: 8000, reportHz: 8000 },
      ],
    });

    const chordSlots = DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS.map((s, idx) =>
      idx === 4
        ? { actionCode: 0x51, paramBytes: [0xe0, 0xe1, 0x06, 0x00] as const }
        : { actionCode: s.actionCode, paramBytes: s.paramBytes },
    );
    const btnReq = encodeSenseiRivalButtonMapPayload(chordSlots);
    const btnReply = new Uint8Array(64);
    btnReply[0] = 0xaa;
    btnReply[1] = 0x00;
    btnReply.set(btnReq.subarray(1), 2);
    const parsedBtns = parseSenseiRivalButtonMapReply(btnReply);
    expect(parsedBtns[4]?.actionName).toBe("Chord (Left Ctrl + Left Shift + Key C)");

    const sjReply = new Uint8Array([0x96, 0x00, 0x00, 0x01, 0xf4, 0x01]);
    expect(parseSenseiRivalScrollJumpReply(sjReply)).toEqual({ enabled: true, delayMs: 500 });

    expect(parseSenseiRivalAsyncEvent(new Uint8Array([0x12, 77, 0, 99]))).toEqual({
      kind: "battery",
      mousePercent: 77,
      isCharging: false,
      chargerPercent: 99,
      sleeping: false,
    });
    expect(parseSenseiRivalAsyncEvent(new Uint8Array([0x2e, 3]))).toEqual({
      kind: "dpiStageChanged",
      activeIndex: 3,
    });
    expect(parseSenseiRivalAsyncEvent(new Uint8Array([0x2f, 2]))).toEqual({
      kind: "perfProfileChanged",
      activeIndex: 2,
    });
    expect(parseSenseiRivalAsyncEvent(new Uint8Array([0x3c, 0]))).toEqual({
      kind: "wirelessConnection",
      connected: false,
    });
  });

  it("coexists as two distinct showcase cards (mouse-sensei-pro & mouse-rival-pro) and supports live 0xC4/0xC3 identity updates and JSON backup", async () => {
    expect(resolveDeviceByPid(0x1880)?.entry.family).toBe("mouse-sensei-pro");
    expect(resolveDeviceByPid(0x1882, "SteelSeries Rival Pro 8K")?.entry.family).toBe(
      "mouse-rival-pro",
    );
    expect(resolveSiblingModePid(0x1880)).toMatchObject({
      currentMode: "baseStation",
      siblingMode: "wired",
      siblingPid: 0x1884,
    });

    const mgr = new LogicalDeviceManager();
    mgr.attachTransport(createHardwareFixtureTransport("sensei-pro-base"));
    mgr.attachTransport(createHardwareFixtureTransport("rival-pro-dongle"));

    expect(mgr.listLogicalDevices().map((d) => d.logicalId)).toEqual([
      "mouse-sensei-pro",
      "mouse-rival-pro",
    ]);

    const miniWhite = resolveSenseiRivalIdentity(3, 1);
    expect(miniWhite).toMatchObject({
      modelName: "Rival Pro Mini",
      colorName: "White",
      imagePath: "/assets/devices/rival-pro-white.webp",
    });

    const updated = mgr.updateResolvedIdentity("mouse-rival-pro", {
      displayName: `${miniWhite.modelName} (${miniWhite.colorName})`,
      imagePath: miniWhite.imagePath,
    });
    expect(updated?.displayName).toBe("Rival Pro Mini (White)");
    expect(updated?.imagePath).toBe("/assets/devices/rival-pro-white.webp");

    const backupJson = await exportShadowBackupJson("mouse-sensei-pro", {
      logicalId: "mouse-sensei-pro",
      deviceFamily: "mouse-sensei-pro",
      firstWriteConfirmed: true,
      confirmedAtUtc: new Date().toISOString(),
      dpiStages: [
        { x: 800, y: 800, lod: 10 },
        { x: 55000, y: 55000, lod: 15 },
      ],
      activeDpiIndex: 1,
      pollingWirelessHz: 8000,
      pollingWiredHz: 8000,
      rgbZones: [],
      updatedAtUtc: new Date().toISOString(),
    });
    const verified = await parseAndVerifyBackupJson(backupJson);
    expect(verified.kind).toBe("mouse-shadow");
    if (verified.kind === "mouse-shadow") {
      expect(verified.deviceFamily).toBe("mouse-sensei-pro");
      expect(verified.shadow.dpiStages[1]?.x).toBe(55000);
      expect(verified.shadow.pollingWiredHz).toBe(8000);
    }
  });
});
