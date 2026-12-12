import "fake-indexeddb/auto";
import {
  ChannelGate,
  computeSeededCrc32Ieee,
  PacketDemuxer,
  SafetyFirewall,
  SafetyViolationError,
  SleepCommandQueue,
  WebGGLocalStore,
} from "@webgg/core";
import {
  createDualSenseBluetoothMock,
  createDualSenseUsbMock,
  DUALSENSE_CAPTURED_FEATURE_0X0B,
  DUALSENSE_CAPTURED_FEATURE_0X05,
  DUALSENSE_CAPTURED_FEATURE_0X09,
  DUALSENSE_CAPTURED_FEATURE_0X20,
  DUALSENSE_CAPTURED_FEATURE_0X22,
  DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD,
  type ITransport,
} from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  applyDualSenseImuCalibration,
  applyStickResponseCurve,
  assessDualSenseFirmwareCurrency,
  computeDynamicDualSenseLightbar,
  createDeviceDriver,
  DEFAULT_DUALSENSE_OUTPUT_STATE,
  DUALSENSE_TRIGGER_PRESETS,
  DualSenseAudioHapticsEngine,
  DualSenseButtonMatrixTracker,
  DualSenseDriver,
  DualSenseImuOrientationTracker,
  DualSensePollingTracker,
  DualSenseTouchGestureTracker,
  decodeTriggerFeedbackStatus,
  encodeAdaptiveTriggerBlock,
  encodeDualSenseBtHapticState0x32,
  encodeDualSenseBtOutput0x31,
  encodeDualSenseBtPowerOff0x08,
  encodeDualSenseUsbOutput0x02,
  evaluateDualSenseAuthenticity,
  evaluateDualSenseSceneShortcut,
  parseDualSenseCalibration0x05,
  parseDualSenseExtInfo0x22,
  parseDualSenseFirmware0x20,
  parseDualSenseInputReport,
  parseDualSenseMac0x09,
  parseDualSensePairingSlots0x0B,
  parseTriggerProfileJson,
  projectCubeVertices,
  sampleAdaptiveTriggerCurve,
  serializeTriggerProfileJson,
} from "../index.js";

function createTestDriverContext(transport: ITransport, firewall: SafetyFirewall) {
  const demuxer = new PacketDemuxer(transport);
  const gate = new ChannelGate(transport, demuxer, firewall, { minIntervalMs: 0 });
  const localStore = new WebGGLocalStore({ dbName: `ds-test-${Math.random()}` });
  const sleepQueue = new SleepCommandQueue();
  return {
    demuxer,
    ctx: {
      logicalId: "controller-dualsense",
      transport,
      gate,
      localStore,
      sleepQueue,
    },
  };
}

describe("DualSense protocol codecs and driver", () => {
  it("parses real captured DualSense BDM-040 features (0x20/0x05/0x09/0x0B/0x22) and input 0x01", () => {
    const fw = parseDualSenseFirmware0x20(DUALSENSE_CAPTURED_FEATURE_0X20);
    expect(fw.buildDate).toBe("Jul  4 2025");
    expect(fw.buildTime).toBe("10:10:32");
    expect(fw.hardwareInfoHex).toBe("0x00000621");
    expect(fw.bdmRevision).toBe("BDM-040");
    expect(fw.mainFwVersionHex).toBe("0x0110002A");
    expect(fw.updateVersionHex).toBe("0x0630");

    const cal = parseDualSenseCalibration0x05(DUALSENSE_CAPTURED_FEATURE_0X05);
    expect(cal.valid).toBe(true);
    expect(cal.gyroSpeedPlus).toBe(540);
    expect(cal.gyroPitch.sensitivity).toBeGreaterThan(0);
    expect(cal.accelX.sensitivity).toBeGreaterThan(0);

    const mac = parseDualSenseMac0x09(DUALSENSE_CAPTURED_FEATURE_0X09);
    expect(mac.controllerMac).toBe("10:18:49:F6:50:4D");
    expect(mac.hostMac).toBe("E0:8F:4C:22:97:A4");

    const slots = parseDualSensePairingSlots0x0B(DUALSENSE_CAPTURED_FEATURE_0X0B, mac.hostMac);
    expect(slots).toHaveLength(4);
    expect(slots[0]?.hostMac).toBe("F0:D7:93:2E:38:F2");
    expect(slots[1]?.hostMac).toBe("E0:8F:4C:22:97:A4");
    expect(slots[1]?.isActiveHost).toBe(true);
    expect(slots[2]?.hostMac).toBe("4C:50:DD:F3:27:31");
    expect(slots[3]?.hostMac).toBe("14:B5:CD:E8:97:23");

    const ext = parseDualSenseExtInfo0x22(DUALSENSE_CAPTURED_FEATURE_0X22);
    expect(ext.mainFwVersionHex).toBe("0x0110002A");
    expect(ext.controllerMac).toBe("10:18:49:F6:50:4D");

    const input = parseDualSenseInputReport(0x01, DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD);
    expect(input.transportMode).toBe("usb");
    expect(input.minimalReportOnly).toBe(false);
    expect(input.crcValid).toBeNull();
    expect(input.leftStick.rawX).toBe(0x82);
    expect(input.leftStick.rawY).toBe(0x80);
    expect(input.dpad).toBe("neutral");
    expect(input.chargingState).toBe("charging");
    expect(input.batteryPercent).toBe(15);
    expect(input.usbDataConnected).toBe(true);

    const imu = applyDualSenseImuCalibration(input, cal);
    expect(Math.hypot(imu.accelG.x, imu.accelG.y, imu.accelG.z)).toBeGreaterThan(0.8);
    expect(Math.hypot(imu.accelG.x, imu.accelG.y, imu.accelG.z)).toBeLessThan(1.2);
  });

  it("parses Bluetooth minimal 9B 0x01 and full 77B 0x31 input reports with CRC-32 validation", () => {
    const minimal = new Uint8Array([0x80, 0x80, 0x80, 0x80, 0x28, 0x03, 0x01, 0xff, 0x40]);
    const parsedMin = parseDualSenseInputReport(0x01, minimal);
    expect(parsedMin.transportMode).toBe("bluetooth");
    expect(parsedMin.minimalReportOnly).toBe(true);
    expect(parsedMin.buttons.cross).toBe(true);
    expect(parsedMin.buttons.l1).toBe(true);
    expect(parsedMin.buttons.r1).toBe(true);
    expect(parsedMin.buttons.ps).toBe(true);
    expect(parsedMin.l2Analog).toBe(0xff);
    expect(parsedMin.r2Analog).toBe(0x40);

    const btFull = new Uint8Array(77);
    btFull.set(DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD.subarray(0, 63), 1);
    const crc = computeSeededCrc32Ieee([0xa1, 0x31], btFull.subarray(0, 73));
    btFull[73] = crc & 0xff;
    btFull[74] = (crc >>> 8) & 0xff;
    btFull[75] = (crc >>> 16) & 0xff;
    btFull[76] = (crc >>> 24) & 0xff;

    const parsedFull = parseDualSenseInputReport(0x31, btFull);
    expect(parsedFull.transportMode).toBe("bluetooth");
    expect(parsedFull.minimalReportOnly).toBe(false);
    expect(parsedFull.crcValid).toBe(true);
    expect(parsedFull.leftStick.rawX).toBe(0x82);
    expect(parsedFull.batteryPercent).toBe(15);

    btFull[76] ^= 0xff;
    expect(parseDualSenseInputReport(0x31, btFull).crcValid).toBe(false);
  });

  it("encodes all 7 Adaptive Trigger DSP modes into exact 11-byte payloads", () => {
    expect(encodeAdaptiveTriggerBlock({ mode: "off" })).toEqual(
      new Uint8Array([0x05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    );

    const fb = encodeAdaptiveTriggerBlock({ mode: "feedback", startPosition: 2, strength: 8 });
    expect(fb.byteLength).toBe(11);
    expect(fb[0]).toBe(0x21);
    expect(fb[1]).toBe(0xfc);
    expect(fb[2]).toBe(0x03);

    const wpn = encodeAdaptiveTriggerBlock({
      mode: "weapon",
      startPosition: 2,
      endPosition: 6,
      strength: 7,
    });
    expect(wpn[0]).toBe(0x25);
    expect((wpn[1] ?? 0) | ((wpn[2] ?? 0) << 8)).toBe((1 << 2) | (1 << 6));
    expect(wpn[3]).toBe(6);

    const vib = encodeAdaptiveTriggerBlock({
      mode: "vibration",
      startPosition: 3,
      amplitude: 6,
      frequencyHz: 45,
    });
    expect(vib[0]).toBe(0x26);
    expect(vib[9]).toBe(45);

    const bow = encodeAdaptiveTriggerBlock({
      mode: "bow",
      startPosition: 1,
      endPosition: 7,
      strength: 5,
      snapForce: 6,
    });
    expect(bow[0]).toBe(0x22);
    expect(bow[3]).toBe(4 | (5 << 3));

    const gal = encodeAdaptiveTriggerBlock({
      mode: "galloping",
      startPosition: 1,
      endPosition: 8,
      firstFoot: 2,
      secondFoot: 5,
      frequencyHz: 25,
    });
    expect(gal[0]).toBe(0x23);
    expect(gal[4]).toBe(25);

    const mach = encodeAdaptiveTriggerBlock({
      mode: "machine",
      startPosition: 1,
      endPosition: 8,
      strengthA: 3,
      strengthB: 6,
      frequencyHz: 40,
      periodTenths: 5,
    });
    expect(mach[0]).toBe(0x27);
    expect(mach[4]).toBe(40);
    expect(mach[5]).toBe(5);
  });

  it("clears valid_flag0 rumble bits when idle for USB HD Voice-Coil audio and signs BT 0x31/0x32/0x08 CRC-32", () => {
    const idleOut = encodeDualSenseUsbOutput0x02(DEFAULT_DUALSENSE_OUTPUT_STATE);
    expect(idleOut[0]).toBe(0xfc); // COMPATIBLE_VIBRATION & HAPTICS_SELECT cleared when rumble=0/0

    const usbOut = encodeDualSenseUsbOutput0x02({
      ...DEFAULT_DUALSENSE_OUTPUT_STATE,
      rumbleLeft: 180,
      rumbleRight: 90,
      rumbleAttenuation: 2,
      triggerAttenuation: 3,
      speakerPreampGain: 4,
      releaseLeds: true,
      lightbar: { r: 255, g: 80, b: 0 },
      muteLed: "pulse",
    });
    expect(usbOut.byteLength).toBe(47);
    expect((usbOut[0] ?? 0) & 0x03).toBe(0x03);
    expect(((usbOut[1] ?? 0) & 0x08) !== 0).toBe(true); // releaseLeds bit
    expect(usbOut[2]).toBe(90);
    expect(usbOut[3]).toBe(180);
    expect(usbOut[8]).toBe(2);
    expect(usbOut[36]).toBe(2 | (3 << 4));
    expect(usbOut[37]).toBe(4);
    expect(usbOut[44]).toBe(255);
    expect(usbOut[45]).toBe(80);

    const btOut = encodeDualSenseBtOutput0x31(DEFAULT_DUALSENSE_OUTPUT_STATE, 5);
    expect(btOut.byteLength).toBe(77);
    expect(btOut[0]).toBe(0x50);
    expect(btOut[1]).toBe(0x10);
    expect(btOut.subarray(2, 49)).toEqual(idleOut);
    const expectedCrc = computeSeededCrc32Ieee([0xa2, 0x31], btOut.subarray(0, 73));
    const actualCrc =
      ((btOut[73] ?? 0) |
        ((btOut[74] ?? 0) << 8) |
        ((btOut[75] ?? 0) << 16) |
        ((btOut[76] ?? 0) << 24)) >>>
      0;
    expect(actualCrc).toBe(expectedCrc);

    const powerOff = encodeDualSenseBtPowerOff0x08();
    expect(powerOff.byteLength).toBe(46);
    expect(powerOff[0]).toBe(0x02);
    const expectedOffCrc = computeSeededCrc32Ieee([0x53, 0x08], powerOff.subarray(0, 42));
    const actualOffCrc =
      ((powerOff[42] ?? 0) |
        ((powerOff[43] ?? 0) << 8) |
        ((powerOff[44] ?? 0) << 16) |
        ((powerOff[45] ?? 0) << 24)) >>>
      0;
    expect(actualOffCrc).toBe(expectedOffCrc);

    const btHaptic = encodeDualSenseBtHapticState0x32(DEFAULT_DUALSENSE_OUTPUT_STATE, 2);
    expect(btHaptic.byteLength).toBe(141);
    expect(btHaptic[0]).toBe(0x20);
    expect(btHaptic[1]).toBe(0x90);
    expect(btHaptic[2]).toBe(0x3f);
  });

  it("reads identity + 0x0B pairing slots, persists shadow in IndexedDB, releases LEDs, and powers off BT", async () => {
    const usb = createDualSenseUsbMock();
    await usb.open();
    const firewall = new SafetyFirewall();
    const { demuxer, ctx } = createTestDriverContext(usb, firewall);

    const created = createDeviceDriver(ctx);
    expect(created).toBeInstanceOf(DualSenseDriver);
    const driver = created as DualSenseDriver;

    const identity = await driver.readDeviceIdentity();
    expect(identity.firmware?.bdmRevision).toBe("BDM-040");
    expect(identity.serialNumber).toBe("E442080CM10342049");
    expect(identity.color?.code).toBe("08");
    expect(identity.color?.name).toBe("Sterling Silver");
    expect(identity.batteryMillivolts).toBe(3323);
    expect(identity.pairingSlots).toHaveLength(4);
    expect(identity.nvsStatus).toBe("locked");

    await driver.saveShadow({
      ...DEFAULT_DUALSENSE_OUTPUT_STATE,
      lightbar: { r: 255, g: 81, b: 0 },
    });
    const shadow = await driver.readShadow();
    expect(shadow?.dualSenseSettings?.lightbar).toEqual({ r: 255, g: 81, b: 0 });

    await driver.releaseLeds();
    expect(((usb.sentOutputs.at(-1)?.payload[1] ?? 0) & 0x08) !== 0).toBe(true);

    // NVS calibration MUST reject when firewall NVS flag is locked
    await expect(
      driver.runStickCalibration({ kind: "center", commitPermanent: true }),
    ).rejects.toThrowError(SafetyViolationError);

    firewall.setDualSenseNvsWriteUnlocked(true);
    const calRes = await driver.runStickCalibration({ kind: "center", commitPermanent: true });
    expect(calRes.statusCode).toBe(2);
    expect(calRes.nvsStatus).toBe("locked");
    expect(
      usb.sentFeatures.some((f) => f.reportId === 0x80 && f.payload[0] === 3 && f.payload[1] === 1),
    ).toBe(true);

    await expect(driver.powerOffBluetooth()).rejects.toThrowError(/Bluetooth/i);
    demuxer.dispose();
    await usb.close();

    // Verify Bluetooth power-off & sequence counter
    const bt = createDualSenseBluetoothMock();
    await bt.open();
    const btCtx = createTestDriverContext(bt, new SafetyFirewall());
    const btDriver = new DualSenseDriver(btCtx.ctx);
    expect(btDriver.getTransportMode()).toBe("bluetooth");
    await btDriver.applyOutputState({ lightbar: { r: 10, g: 20, b: 30 } });
    await btDriver.powerOffBluetooth();
    expect(bt.sentFeatures.at(-1)?.reportId).toBe(0x08);
    expect(bt.sentFeatures.at(-1)?.payload[0]).toBe(0x02);
    btCtx.demuxer.dispose();
    await bt.close();

    // Audio haptics engine checks SSR gracefully
    const audio = new DualSenseAudioHapticsEngine();
    expect(audio.getStatus().supported).toBe(false);
    expect(audio.getStatus().micSupported).toBe(false);
    expect(audio.getStatus().audioToHapticsSupported).toBe(false);
  });

  it("supports slope/raw triggers, presets JSON, polling/IMU/button/touch diagnostics, authenticity, shortcuts & curves", () => {
    const slope = encodeAdaptiveTriggerBlock({
      mode: "slope_feedback",
      startPosition: 1,
      endPosition: 6,
      startStrength: 2,
      endStrength: 8,
    });
    expect(slope[0]).toBe(0x21);
    const curve = sampleAdaptiveTriggerCurve({
      mode: "slope_feedback",
      startPosition: 1,
      endPosition: 6,
      startStrength: 2,
      endStrength: 8,
    });
    expect(curve).toHaveLength(10);
    expect(curve[1]?.force).toBe(2);
    expect(curve[6]?.force).toBe(8);

    const raw = encodeAdaptiveTriggerBlock({ mode: "raw", rawHex: "25 0A 00 06" });
    expect(raw[0]).toBe(0x25);
    expect(raw[1]).toBe(0x0a);
    expect(raw[3]).toBe(0x06);
    const rawWeaponCurve = sampleAdaptiveTriggerCurve({ mode: "raw", rawHex: "25 44 00 07" });
    expect(rawWeaponCurve[0]?.force).toBe(0);
    expect(rawWeaponCurve[2]?.force).toBe(8);
    expect(rawWeaponCurve[6]?.force).toBe(0);

    const rawSlopeHex = [...slope].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    const rawSlopeCurve = sampleAdaptiveTriggerCurve({ mode: "raw", rawHex: rawSlopeHex });
    expect(rawSlopeCurve[0]?.force).toBe(0);
    expect(rawSlopeCurve[1]?.force).toBe(2);
    expect(rawSlopeCurve[6]?.force).toBe(8);

    const preset = DUALSENSE_TRIGGER_PRESETS.find((p) => p.id === "fps_sniper");
    expect(preset).toBeDefined();
    if (preset) {
      const json = serializeTriggerProfileJson("Sniper", preset.left, preset.right);
      const parsed = parseTriggerProfileJson(json);
      expect(parsed.name).toBe("Sniper");
      expect(parsed.rightTrigger.mode).toBe("weapon");
    }

    const fb = decodeTriggerFeedbackStatus(2, 5);
    expect(fb).toEqual({ phase: "engaged", stopZone: 5 });

    const polling = new DualSensePollingTracker();
    polling.ingest(1000, null, "usb");
    polling.ingest(1004, null, "usb");
    polling.ingest(1008, null, "usb");
    const snap = polling.getSnapshot();
    expect(snap.pollingRateHz).toBe(250);
    expect(snap.jitterMs).toBe(0);
    expect(snap.overclockHint).toBe("usb_stock_250");

    const imuTracker = new DualSenseImuOrientationTracker();
    imuTracker.update(
      {
        gyroDegPerSec: { x: 0, y: 100, z: 0 },
        accelG: { x: 0, y: 1, z: 0 },
        tiltPitchDeg: 0,
        tiltRollDeg: 0,
      },
      0.016,
      1_000_000,
    );
    const orient = imuTracker.update(
      {
        gyroDegPerSec: { x: 0, y: 100, z: 0 },
        accelG: { x: 0, y: 1, z: 0 },
        tiltPitchDeg: 0,
        tiltRollDeg: 0,
      },
      0.08,
      1_030_000, // 30,000 ticks @ 3 MHz = 0.010 s -> +1.0 deg yaw (ignores 0.08 wall-clock jitter)
    );
    expect(orient.yawDeg).toBeCloseTo(2.6, 1);
    expect(projectCubeVertices(orient.quat, 90, 56, 36)).toHaveLength(12);

    const input = parseDualSenseInputReport(0x01, DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD);
    const pressedInput = {
      ...input,
      dpad: "n" as const,
      buttons: { ...input.buttons, cross: true, create: true, fnLeft: true, paddleRight: true },
    };
    const btnTracker = new DualSenseButtonMatrixTracker();
    expect(btnTracker.getSnapshot(false)).toHaveLength(19);
    expect(btnTracker.getSnapshot(true)).toHaveLength(23);
    btnTracker.ingest(input, 100, true);
    btnTracker.ingest(pressedInput, 110, true);
    btnTracker.ingest(input, 120, true);
    const stats = btnTracker.ingest(pressedInput, 130, true);
    expect(stats.find((s) => s.key === "cross")?.pressCount).toBe(2);
    expect(stats.find((s) => s.key === "cross")?.chatterCount).toBe(1);
    expect(stats.find((s) => s.key === "paddleRight")?.pressed).toBe(true);

    expect(evaluateDualSenseSceneShortcut(input, pressedInput)).toBe("competitive");

    const touchTracker = new DualSenseTouchGestureTracker();
    expect(touchTracker.getSnapshot().gestureLabel).toBe("Idle");
    const t0 = {
      ...input,
      touchPoints: [
        { active: true, trackingId: 1, x: 400, y: 400 },
        { active: false, trackingId: 0, x: 0, y: 0 },
      ] as const,
    };
    const t1 = {
      ...input,
      touchPoints: [
        { active: true, trackingId: 1, x: 1100, y: 400 },
        { active: false, trackingId: 0, x: 0, y: 0 },
      ] as const,
    };
    touchTracker.ingest(t0, 100);
    touchTracker.ingest(t1, 120);
    const swipe = touchTracker.ingest(input, 140);
    expect(swipe.gestureLabel).toBe("Swipe Right");

    const dynColor = computeDynamicDualSenseLightbar("trigger_reactive", {
      baseColor: { r: 0, g: 112, b: 243 },
      telemetry: { ...input, r2Analog: 0 },
      rumblePeak: 255,
    });
    expect(dynColor.r).toBeGreaterThan(200);

    const fw = parseDualSenseFirmware0x20(DUALSENSE_CAPTURED_FEATURE_0X20);
    expect(assessDualSenseFirmwareCurrency(fw).status).toBe("up_to_date");

    const cal = parseDualSenseCalibration0x05(DUALSENSE_CAPTURED_FEATURE_0X05);
    const mac = parseDualSenseMac0x09(DUALSENSE_CAPTURED_FEATURE_0X09);
    const auth = evaluateDualSenseAuthenticity(
      {
        firmware: fw,
        bluetooth: mac,
        pairingSlots: [],
        extInfo: null,
        calibration: cal,
        serialNumber: "E442080CM10342049",
        color: { code: "08", name: "Sterling Silver" },
        batteryMillivolts: 3323,
        nvsStatus: "locked",
      },
      "usb",
    );
    expect(auth.status).toBe("verified_authentic");
    expect(auth.score).toBe(100);

    expect(applyStickResponseCurve(0.05, 0.1, "s_curve")).toBe(0);
    expect(applyStickResponseCurve(0.5, 0, "exponential")).toBeLessThan(0.5);
  });
});
