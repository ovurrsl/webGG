import "fake-indexeddb/auto";
import {
  type AsyncHardwareEvent,
  ChannelGate,
  computeCrc32Ieee,
  DEFAULT_AEROX3_BUTTON_SLOTS,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  encodeTenthsMmToActuationPair,
  PacketDemuxer,
  SafetyFirewall,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  SleepCommandQueue,
  WebGGLocalStore,
} from "@webgg/core";
import {
  createHardwareFixtureTransport,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  MockTransport,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  Aerox3Gen2Driver,
  Aerox5Driver,
  ApexProGen3Driver,
  Arena9Driver,
  createDeviceDriver,
  DEFAULT_AEROX5_STAGES,
  DeviceSleepError,
  decodeSchema19Profile,
  encodeTrueMoveAirCpiByte,
  ISO_UK_TKL_88_KEYS,
  isSleepNackError,
  NovaProDriver,
  patchSchema19Profile,
  ShadowConfirmationRequiredError,
} from "../index.js";

function makeMockBlob(name: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);
  // Global mode active initially (level 11 = 2.0mm)
  blob[11_278] = 1;
  blob[11_279] = 11;
  for (let i = 1398; i <= 10997; i++) blob[i] = i & 0xff;
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("Clean-Room @webgg/drivers contracts", () => {
  it("Aerox3Gen2Driver reads firmware/battery/polling/DPI, auto-confirms shadow, and writes 1..5 DPI stages", async () => {
    const mock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    const asyncMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2 Async",
      channel: "asyncEvent",
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });
    await mock.open();
    await asyncMock.open();
    const demuxer = new PacketDemuxer(mock);
    const gate = new ChannelGate(mock, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const store = new WebGGLocalStore({ dbName: `drv-a3-${crypto.randomUUID()}` });
    const driver = createDeviceDriver({
      logicalId: "mouse-aerox3-gen2",
      transport: mock,
      asyncTransport: asyncMock,
      gate,
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    }) as Aerox3Gen2Driver;

    expect(driver.writeOnlyDpi).toBe(false);

    let sleepDpi = false;
    let sleepFw = false;
    mock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) {
        if (sleepFw) {
          emit(0x00, new Uint8Array([0x40, 0xff]));
          return;
        }
        const fw = new TextEncoder().encode("1.1.6");
        const rep = new Uint8Array(64);
        rep[0] = 0xd0;
        rep.set(fw, 1);
        emit(0x00, rep);
      } else if (op === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0x00, 83]));
      } else if (op === 0xeb) {
        emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      } else if (op === 0xed) {
        if (sleepDpi) {
          emit(0x00, new Uint8Array([0x40, 0xff]));
          return;
        }
        const rep = new Uint8Array(28);
        rep[0] = 0xed;
        rep[1] = 2;
        rep[2] = 1;
        const view = new DataView(rep.buffer);
        view.setUint16(3, 800, true);
        view.setUint16(5, 800, true);
        view.setUint16(8, 1600, true);
        view.setUint16(10, 1600, true);
        emit(0x00, rep);
      }
    });

    expect(await driver.readFirmware()).toBe("1.1.6");
    const bat = await driver.readBattery();
    expect(bat.percent).toBe(83);
    expect(bat.isCharging).toBe(false);
    expect(await driver.readPollingRate()).toEqual({ wirelessHz: 4000, wiredHz: 1000 });
    expect(await driver.readDpiStages()).toEqual({
      activeIndex: 1,
      stages: [
        { x: 800, y: 800, lod: 0 },
        { x: 1600, y: 1600, lod: 0 },
      ],
    });

    sleepDpi = true;
    await expect(driver.readDpiStages()).rejects.toThrowError(DeviceSleepError);

    sleepFw = true;
    await expect(driver.readFirmware()).rejects.toThrowError(
      new DeviceSleepError(
        "mouse-aerox3-gen2",
        "Aerox 3 Gen 2 is sleeping while reading firmware.",
      ),
    );

    // No ShadowConfirmationRequiredError: auto-creates confirmed shadow and allows 2 stages
    const twoStages = [
      { x: 400, y: 400, lod: 0 },
      { x: 1600, y: 1600, lod: 1 },
    ];
    const savedShadow = await driver.writeDpiStages(twoStages, 1);
    expect(savedShadow.firstWriteConfirmed).toBe(true);
    expect(savedShadow.activeDpiIndex).toBe(1);
    expect(savedShadow.dpiStages).toEqual(twoStages);
    const dpiFrame = mock.sentOutputs.find((f) => f.payload[0] === 0x6d);
    expect(dpiFrame?.payload[1]).toBe(2);
    expect(dpiFrame?.payload[2]).toBe(1);
    expect(dpiFrame?.payload.slice(13, 28)).toEqual(new Uint8Array(15));

    const events: AsyncHardwareEvent[] = [];
    const unsub = driver.subscribeAsyncEvents((ev) => events.push(ev));
    asyncMock.emitInputReport(0x00, new Uint8Array([0x2e, 0x01]));
    asyncMock.emitInputReport(0x00, new Uint8Array([0x12, 0x01, 88]));
    unsub();
    expect(events).toEqual([
      { kind: "dpiStageChanged", activeIndex: 1 },
      { kind: "battery", rawStatus: 0x01, percent: 88, isCharging: true },
    ]);

    // Wired 0x1892 readBattery keeps the hardware charging bit from status 0x00
    const wiredMock = createHardwareFixtureTransport("aerox-3-gen2-wired");
    await wiredMock.open();
    wiredMock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      if (report.payload[0] === 0x92) {
        emit(0x00, new Uint8Array([0x92, 0x00, 70]));
      } else if (report.payload[0] === 0xa8) {
        emit(0x00, new Uint8Array([0xa8, 0x01]));
      }
    });
    const wiredDemuxer = new PacketDemuxer(wiredMock);
    const wiredDriver = new Aerox3Gen2Driver({
      logicalId: "mouse-aerox3-gen2-wired",
      transport: wiredMock,
      gate: new ChannelGate(wiredMock, wiredDemuxer, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });
    const wiredBat = await wiredDriver.readBattery();
    expect(wiredBat).toMatchObject({ percent: 70, isCharging: false });
    expect(await wiredDriver.readHighEfficiencyMode()).toBe(true);

    wiredDemuxer.dispose();
    demuxer.dispose();
    await store.close();
  });

  it("ApexProGen3Driver handles ISO UK key layout, expands Global Actuation safely, and commits dual-namespace flash", async () => {
    expect(ISO_UK_TKL_88_KEYS.find((k) => k.id === "HASH")?.physicalIndex).toBe(40);
    expect(ISO_UK_TKL_88_KEYS.find((k) => k.id === "ISO_BS")?.physicalIndex).toBe(43);

    const mock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    await mock.open();
    const demuxer = new PacketDemuxer(mock);
    const gate = new ChannelGate(mock, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });
    const store = new WebGGLocalStore({ dbName: `drv-ap-${crypto.randomUUID()}` });
    const driver = new ApexProGen3Driver({
      logicalId: "keyboard-apex-pro-gen3",
      transport: mock,
      gate,
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    const slot2 = makeMockBlob("Default 1");
    const patched = patchSchema19Profile(slot2, {
      keyUpdates: [{ physicalIndex: 16, actuationTenthsMm: 4, rtEnabled: true, rtTenthsMm: 2 }],
    });
    const decoded = decodeSchema19Profile(patched);
    expect(decoded.wasGlobalActuation).toBe(false);
    expect(decoded.keys[16]?.actuationTenthsMm).toBe(4);
    expect(decoded.keys[16]?.rtEnabled).toBe(true);
    expect(decoded.keys[17]?.actuationTenthsMm).toBe(20);
    expect(patched[1500]).toBe(slot2[1500]);

    let currentNs1Blob = slot2.slice();
    const workingNs1 = new Uint8Array(SCHEMA19_PROFILE_SIZE);

    mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (report.kind === "feature") {
        if (op === 0x83) {
          const offset = new DataView(
            report.payload.buffer,
            report.payload.byteOffset,
            report.payload.byteLength,
          ).getUint32(5, true);
          const feat = new Uint8Array(641);
          feat[0] = 0x83;
          feat[1] = 0x00;
          feat.set(currentNs1Blob.subarray(offset, offset + 512), 2);
          mock.enqueueFeatureResponse(feat);
          emit(0x00, new Uint8Array([0x83, 0x00]));
        } else if (op === 0x03) {
          const offset = new DataView(
            report.payload.buffer,
            report.payload.byteOffset,
            report.payload.byteLength,
          ).getUint32(5, true);
          workingNs1.set(report.payload.subarray(9, 9 + 512), offset);
          emit(0x00, new Uint8Array([0x03, 0x00]));
        } else if (op === 0x43 || op === 0x6f) {
          emit(0x00, new Uint8Array([op, 0x00]));
        }
      } else if (op === 0x42 || op === 0x02) {
        emit(0x00, new Uint8Array([op, 0x00]));
      } else if (op === 0xe6) {
        currentNs1Blob = workingNs1.slice();
        emit(0x00, new Uint8Array([0xe6, 0x00]));
      }
    });

    await driver.applyLiveActuation([{ hidUsage: 26, tenthsMm: 4 }]);
    const sentAct = mock.sentFeatures.find((f) => f.payload[0] === 0x6f);
    expect(sentAct?.payload[4]).toBe(encodeTenthsMmToActuationPair(4).actuationByte);

    const committed = await driver.commitSlotFlash(2, patched);
    expect(committed.backupId).toBeTruthy();

    demuxer.dispose();
    await store.close();
  });

  it("Aerox5Driver handles 0x40 0xFF sleep NACK cleanly and NovaProDriver parses -1 offset telemetry", async () => {
    const mockA5 = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1852,
      productName: "Aerox 5 Wireless",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    await mockA5.open();
    const d5 = new PacketDemuxer(mockA5);
    const store = new WebGGLocalStore({ dbName: `drv-w2-${crypto.randomUUID()}` });
    const a5 = new Aerox5Driver({
      logicalId: "mouse-aerox5-wireless",
      transport: mockA5,
      gate: new ChannelGate(mockA5, d5, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    mockA5.setAutoResponder((report, emit) => {
      if (report.kind === "output" && report.payload[0] === 0xd2) {
        emit(0x00, new Uint8Array([0x40, 0xff, 0x31, 0x31]));
      }
    });
    const bat5 = await a5.readBattery();
    expect(bat5.connectionState).toBe("connected_sleeping");
    expect(DEFAULT_AEROX5_STAGES).toHaveLength(5);
    await expect(a5.writeDpiStages(DEFAULT_AEROX5_STAGES, 0)).rejects.toThrowError(
      ShadowConfirmationRequiredError,
    );

    const mockNp = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: { reportId: 0x06, byteLength: 1023 },
    });
    await mockNp.open();
    const dNp = new PacketDemuxer(mockNp);
    const np = new NovaProDriver({
      logicalId: "headset-nova-pro",
      transport: mockNp,
      gate: new ChannelGate(mockNp, dNp, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    mockNp.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      if (report.payload[0] === 0xb0) {
        const rep = new Uint8Array(63);
        rep[0] = 0xb0;
        rep[1] = 0x01; // bluetoothStartup = true
        rep[2] = 0x02; // bluetoothCallAutoMode = mute
        rep[5] = 6;
        rep[6] = 8;
        rep[11] = 0x05; // auto-off enum 5 = 30 min
        rep[14] = 0x08;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        rep[2] = 40;
        rep[3] = 0x01; // low gain
        rep[5] = 0x04; // Custom preset
        rep[6] = 24; // Band 0 (+2 dB) at offset 6..15
        rep[16] = 8; // micVolume 8
        rep[17] = 2; // sidetone level 2
        rep[18] = 0x02; // lineOutMode = stream
        rep[21] = 80;
        rep[23] = 60;
        rep[24] = 90;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x80) {
        const rep = new Uint8Array(63);
        rep[0] = 0x80;
        rep[1] = 10;
        rep[2] = 8;
        rep[4] = 0x01;
        emit(0x06, rep);
      }
    });

    const status = await np.readStatus();
    expect(status.headsetBatteryBars).toBe(6);
    expect(status.dockBatteryBars).toBe(8);
    expect(status.wheelVolumeByte).toBe(40);
    expect(status.eqPreset).toBe(4);
    expect(status.eqBandsDb[0]).toBe(2);
    expect(status.gainMode).toBe("low");
    expect(status.micVolume).toBe(8);
    expect(status.sidetoneLevel).toBe(2);
    expect(status.lineOutMode).toBe("stream");
    expect(status.lineOutStreamMix).toEqual({ mainLeft: 80, mainRight: 80, aux: 60, mic: 90 });
    expect(status.bluetoothStartup).toBe(true);
    expect(status.bluetoothCallAutoMode).toBe("mute");
    expect(status.autoOffMinutes).toBe(30);
    expect(status.oledBrightness).toBe(8);
    expect(status.homeScreenType).toBe("simple");

    d5.dispose();
    dNp.dispose();
    await store.close();
  });

  it("ApexProGen3Driver decodes step-based battery, 0x00 unreported, 0x40 0x0F sleep NACK, and 0xFFC1 events", async () => {
    const wirelessMock = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    const asyncMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3 Async",
      channel: "asyncEvent",
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });
    await wirelessMock.open();
    await asyncMock.open();
    const demuxer = new PacketDemuxer(wirelessMock);
    const store = new WebGGLocalStore({ dbName: `drv-ap-bat-${crypto.randomUUID()}` });
    const driver = new ApexProGen3Driver({
      logicalId: "keyboard-apex-pro-gen3",
      transport: wirelessMock,
      asyncTransport: asyncMock,
      gate: new ChannelGate(wirelessMock, demuxer, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    let nextBat = new Uint8Array([0xd2, 0x05]);
    wirelessMock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      if (report.payload[0] === 0xbc) {
        emit(0x00, new Uint8Array([0xbc, 0x01]));
      } else if (report.payload[0] === 0xd2) {
        emit(0x00, nextBat);
      }
    });

    expect(await driver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: 20,
      isCharging: false,
      rawStatus: 0x05,
    });

    nextBat = new Uint8Array([0xd2, 0x85]);
    expect(await driver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: 20,
      isCharging: true,
      rawStatus: 0x85,
    });

    nextBat = new Uint8Array([0xd2, 0x00]);
    expect(await driver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: null,
      isCharging: false,
      rawStatus: 0x00,
    });

    nextBat = new Uint8Array([0x40, 0x0f]);
    expect(await driver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected_sleeping",
      percent: null,
    });

    const wiredMock = createHardwareFixtureTransport("apex-pro-gen3-wired");
    await wiredMock.open();
    const wiredDemuxer = new PacketDemuxer(wiredMock);
    const wiredDriver = new ApexProGen3Driver({
      logicalId: "keyboard-apex-pro-gen3-wired",
      transport: wiredMock,
      gate: new ChannelGate(wiredMock, wiredDemuxer, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    let wiredBat = new Uint8Array([0x92, 0x00]);
    wiredMock.setAutoResponder((report, emit) => {
      if (report.kind === "output" && report.payload[0] === 0x92) {
        emit(0x00, wiredBat);
      }
    });

    expect(await wiredDriver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: null,
      isCharging: false,
      rawStatus: 0x00,
    });

    wiredBat = new Uint8Array([0x92, 0x05]);
    expect(await wiredDriver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: 20,
      isCharging: false,
    });

    wiredBat = new Uint8Array([0x92, 0x15]);
    expect(await wiredDriver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: 100,
      isCharging: false,
    });

    const events: AsyncHardwareEvent[] = [];
    const unsub = driver.subscribeAsyncEvents((ev) => events.push(ev));
    asyncMock.emitInputReport(0x00, new Uint8Array([0x3c, 0x01]));
    asyncMock.emitInputReport(0x00, new Uint8Array([0x2f, 0x02]));
    unsub();
    expect(events).toEqual([
      { kind: "wirelessConnection", connected: true },
      { kind: "pollingChanged", profileIndex: 2 },
    ]);

    wiredDemuxer.dispose();
    demuxer.dispose();
    await store.close();
  });

  it("ApexProGen3Driver & Schema 19 codec handle Dual Actuation (<=8 keys), keybindings (0x71 preserved), polling, protection & 10-pair Rapid Tap", async () => {
    const base = makeMockBlob("Wave25");
    // Place an existing 0x71 macro at primary physicalIndex 5 and fnMeta physicalIndex 7
    base.set([0x71, 0x09, 0x01, 0x02, 0x03], 48 + 5 * 5);
    base.set([0x71, 0x0a, 0x04, 0x05, 0x06], 548 + 7 * 5);
    new DataView(base.buffer).setUint32(
      0,
      computeCrc32Ieee(base.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)),
      true,
    );

    const rapidPairs = Array.from({ length: 10 }, (_, idx) => ({
      hidA: 0x04 + idx * 2,
      hidB: 0x05 + idx * 2,
      mode: idx % 4,
    }));

    const patched = patchSchema19Profile(base, {
      pollingByte: 0x02,
      protectionDurationMs: 750,
      primaryBindings: [
        { physicalIndex: 5, fnCode: 0x51, param0: 0x04 }, // MUST be preserved (0x71 macro)
        { physicalIndex: 16, fnCode: 0x51, param0: 0x1a },
      ],
      fnMetaBindings: [
        { physicalIndex: 7, fnCode: 0x51, param0: 0x04 }, // MUST be preserved (0x71 macro)
        { physicalIndex: 16, fnCode: 0x61, param0: 0xe9 },
      ],
      keyUpdates: [
        {
          physicalIndex: 16,
          protectionEnabled: true,
          protectionSensitivity: 42,
          dualActuationEnabled: true,
          secondaryActuationTenthsMm: 36,
          dualConsumeFirst: true,
          secondaryAction: { fnCode: 0x51, param0: 0x2c },
        },
      ],
      rapidTap: { enabled: true, pairs: rapidPairs },
    });

    // Macro container 1398..10997 and 0x71 macro bindings MUST remain untouched
    expect(patched.subarray(1398, 10998)).toEqual(base.subarray(1398, 10998));
    expect(Array.from(patched.subarray(48 + 5 * 5, 48 + 5 * 5 + 5))).toEqual([
      0x71, 0x09, 0x01, 0x02, 0x03,
    ]);
    expect(Array.from(patched.subarray(548 + 7 * 5, 548 + 7 * 5 + 5))).toEqual([
      0x71, 0x0a, 0x04, 0x05, 0x06,
    ]);
    expect(patched[11_293]).toBe(16);
    expect(patched[11_294]).toBe(0xff);

    const decoded = decodeSchema19Profile(patched);
    expect(decoded.pollingByte).toBe(0x02);
    expect(decoded.protectionDurationMs).toBe(750);
    expect(decoded.dualActuationIndices).toEqual([16]);
    expect(decoded.keys[16]?.protectionSensitivity).toBe(42);
    expect(decoded.keys[16]?.dualActuationEnabled).toBe(true);
    expect(decoded.keys[16]?.secondaryActuationTenthsMm).toBe(36);
    expect(decoded.keys[16]?.dualConsumeFirst).toBe(true);
    expect(decoded.keys[16]?.secondaryAction).toMatchObject({ fnCode: 0x51, param0: 0x2c });
    expect(decoded.primaryBindings?.[16]).toMatchObject({ fnCode: 0x51, param0: 0x1a });
    expect(decoded.fnMetaBindings?.[16]).toMatchObject({ fnCode: 0x61, param0: 0xe9 });
    expect(decoded.rapidTapEnabled).toBe(true);
    expect(decoded.rapidTapPairs).toEqual(rapidPairs);

    // Enforcing <= 8 active Dual Actuation keys MUST reject a 9th key
    expect(() =>
      patchSchema19Profile(patched, {
        keyUpdates: [0, 1, 2, 3, 4, 6, 8, 9].map((physicalIndex) => ({
          physicalIndex,
          dualActuationEnabled: true,
        })),
      }),
    ).toThrow(/8 Dual Actuation/i);

    const wirelessMock = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await wirelessMock.open();
    wirelessMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (report.kind === "feature" && op === 0x6f) {
        emit(0x00, new Uint8Array([0x6f, 0x00]));
      } else if (report.kind === "output" && (op === 0x57 || op === 0x58)) {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    });
    const demuxer = new PacketDemuxer(wirelessMock);
    const store = new WebGGLocalStore({ dbName: `drv-ap-w25-${crypto.randomUUID()}` });
    const driver = new ApexProGen3Driver({
      logicalId: "keyboard-apex-pro-gen3",
      transport: wirelessMock,
      gate: new ChannelGate(wirelessMock, demuxer, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    await driver.applyLiveSecondaryActuation([{ hidUsage: 0x1a, tenthsMm: 36 }]);
    const layer1Frame = wirelessMock.sentFeatures.find((f) => f.payload[0] === 0x6f);
    expect(layer1Frame?.payload[1]).toBe(0x01);
    expect(layer1Frame?.payload[2]).toBe(0x01);

    await driver.applyLiveRapidTap(true, rapidPairs);
    const rt58 = wirelessMock.sentOutputs.find((f) => f.payload[0] === 0x58);
    expect(rt58?.payload[1]).toBe(10);
    expect(rt58?.payload.byteLength).toBe(64);
    expect(rt58?.payload[2 + 9 * 6 + 1]).toBe(0x04 + 18);
    expect(rt58?.payload[2 + 9 * 6 + 3]).toBe(9 % 4);

    demuxer.dispose();
    await store.close();
  });

  it("Aerox3Gen2Driver, Aerox5Driver, and NovaProDriver support Wave 2.5 button map, power, lighting, and 128x64 OLED APIs", async () => {
    const store = new WebGGLocalStore({ dbName: `drv-w25-${crypto.randomUUID()}` });

    // Aerox 3 Gen 2
    const a3Mock = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await a3Mock.open();
    const d3 = new PacketDemuxer(a3Mock);
    const a3 = new Aerox3Gen2Driver({
      logicalId: "mouse-aerox3-gen2",
      transport: a3Mock,
      gate: new ChannelGate(a3Mock, d3, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });
    const a3Shadow = await a3.writeButtonMap(DEFAULT_AEROX3_BUTTON_SLOTS);
    expect(a3Shadow.buttonSlots).toHaveLength(8);
    const a3Dim = await a3.writeDimTimerSeconds(120);
    expect(a3Dim.dimSeconds).toBe(120);
    const a3Eco = await a3.writeHighEfficiencyMode(true);
    expect(a3Eco.highEfficiencyMode).toBe(true);
    expect(a3Mock.sentOutputs.map((o) => o.payload[0])).toEqual([0x6a, 0x63, 0x68]);

    // Aerox 5 Wireless
    const a5Mock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1852,
      productName: "Aerox 5 Wireless",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    await a5Mock.open();
    const d5 = new PacketDemuxer(a5Mock);
    const a5 = new Aerox5Driver({
      logicalId: "mouse-aerox5-wireless",
      transport: a5Mock,
      gate: new ChannelGate(a5Mock, d5, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });
    await store.confirmDeviceFirstWrite("mouse-aerox5-wireless", "mouse-aerox5-wireless", {
      dpiStages: DEFAULT_AEROX5_STAGES,
      activeDpiIndex: 0,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: [
        { r: 255, g: 0, b: 0 },
        { r: 0, g: 255, b: 0 },
        { r: 0, g: 0, b: 255 },
      ],
    });
    const a5Map = await a5.writeButtonMap(DEFAULT_AEROX5_BUTTON_SLOTS);
    expect(a5Map.buttonSlots).toHaveLength(11);
    expect((await a5.writeDimTimerSeconds(90)).dimSeconds).toBe(90);
    expect((await a5.writeSleepTimerMinutes(10)).sleepMinutes).toBe(10);
    expect((await a5.writeRainbowEffect()).rainbowEnabled).toBe(true);
    expect((await a5.writeReactiveColor({ r: 10, g: 20, b: 30 })).reactiveColor).toEqual({
      r: 10,
      g: 20,
      b: 30,
    });
    expect((await a5.writeStartupLighting(3)).startupLighting).toBe(3);
    expect(a5Mock.sentOutputs[4]?.payload.slice(0, 6)).toEqual(
      new Uint8Array([0x66, 0x01, 0x00, 10, 20, 30]),
    );
    await a5.writeDpiStages(DEFAULT_AEROX5_STAGES, 1);
    expect(encodeTrueMoveAirCpiByte(100)).toBe(0x00);
    expect(encodeTrueMoveAirCpiByte(400)).toBe(0x04);
    expect(encodeTrueMoveAirCpiByte(800)).toBe(0x09);
    expect(encodeTrueMoveAirCpiByte(1600)).toBe(0x12);
    expect(encodeTrueMoveAirCpiByte(3200)).toBe(0x26);
    expect(encodeTrueMoveAirCpiByte(18000)).toBe(0xd6);
    expect(a5Mock.sentOutputs[6]?.payload.slice(0, 8)).toEqual(
      new Uint8Array([0x6d, 5, 1, 0x04, 0x09, 0x12, 0x1b, 0x26]),
    );
    a5Mock.setAutoResponder((report, emit) => {
      if (report.kind === "output" && report.payload[0] === 0xd0) {
        emit(0x00, new Uint8Array([0xd0, 0x32, 0x2e, 0x31, 0x2e, 0x30]));
      }
    });
    expect(await a5.readFirmware()).toBe("2.1.0");
    a5Mock.setAutoResponder((report, emit) => {
      if (report.kind === "output" && report.payload[0] === 0xd0) {
        emit(0x00, new Uint8Array([0x40, 0xff]));
      }
    });
    expect(await a5.readFirmware()).toBeNull();
    expect(a5Mock.sentOutputs.slice(0, 6).map((o) => o.payload[0])).toEqual([
      0x6a, 0x63, 0x69, 0x62, 0x66, 0x67,
    ]);

    // Nova Pro Base Station
    const npMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: { reportId: 0x06, byteLength: 1023 },
    });
    await npMock.open();
    npMock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      if (report.payload[0] === 0xb0) {
        const rep = new Uint8Array(63);
        rep[0] = 0xb0;
        rep[5] = 7;
        rep[6] = 8;
        rep[7] = 7; // transparency level 7
        rep[14] = 0x08;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        rep[2] = 36;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x80) {
        const rep = new Uint8Array(63);
        rep[0] = 0x80;
        rep[2] = 6;
        emit(0x06, rep);
      }
    });
    const dNp = new PacketDemuxer(npMock);
    const np = new NovaProDriver({
      logicalId: "headset-nova-pro",
      transport: npMock,
      gate: new ChannelGate(npMock, dNp, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    const status = await np.readStatus();
    expect(status.ancMode).toBe("transparency");
    expect(status.transparencyLevel).toBe(7);

    await np.setWirelessSpeedMode("range");
    await np.setLineOutMode("stream");
    await np.setAutoOffMinutes(15);
    await np.setMicVolume(7);
    await np.setCustomEq([2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    await np.setBluetoothStartup(true);
    await np.setBluetoothCallAutoMode("mute");
    await np.setHomeScreenType("simple");
    await np.setLineOutStreamMix({ mainLeft: 90, mainRight: 90, aux: 60, mic: 80 });
    await np.setOledBrightness(8);
    await np.setOledDimTimeout(4);
    await np.saveOnboard();
    const fakeStrip0 = new Uint8Array(517);
    fakeStrip0.set([0x93, 0, 0, 64, 64], 0);
    const fakeStrip1 = new Uint8Array(517);
    fakeStrip1.set([0x93, 64, 0, 64, 64], 0);
    await np.drawBaseStationOled({
      packNovaProFeatureStrips: () => [fakeStrip0, fakeStrip1] as const,
    });
    await np.restoreBaseStationOled();

    expect(npMock.sentFeatures.map((f) => f.payload[0])).toEqual([0x93, 0x93]);
    expect(npMock.sentOutputs.slice(3).map((o) => [o.payload[0], o.payload[1]])).toEqual([
      [0xc3, 0x01],
      [0x43, 0x02],
      [0xc1, 0x04],
      [0x37, 0x07],
      [0x33, 24],
      [0x2e, 0x04],
      [0xb2, 0x01],
      [0xb3, 0x02],
      [0x89, 0x01],
      [0x47, 90],
      [0x85, 0x08],
      [0x83, 0x04],
      [0x09, 0x00],
      [0x95, 0x00],
    ]);
    const streamMixOut = npMock.sentOutputs.find((o) => o.payload[0] === 0x47);
    expect(Array.from(streamMixOut?.payload.slice(0, 5) ?? [])).toEqual([0x47, 90, 0x00, 60, 80]);

    d3.dispose();
    d5.dispose();
    dNp.dispose();
    await store.close();
  });

  it("QckPrismDriver writes 524-byte 0x0E feature and 64-byte 0x0D output and persists RGB zones", async () => {
    const qckMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x150d,
      productName: "QcK Prism Cloth XL",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 524 },
    });
    await qckMock.open();
    const store = new WebGGLocalStore({ dbName: `qck-drv-${crypto.randomUUID()}` });
    const demux = new PacketDemuxer(qckMock);
    const driver = createDeviceDriver({
      logicalId: "mousemat-qck-prism",
      transport: qckMock,
      gate: new ChannelGate(qckMock, demux, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    expect(driver).not.toBeNull();
    if (!driver || !("writeTwoZoneRgb" in driver)) {
      throw new Error("Expected QckPrismDriver instance");
    }

    const saved = await driver.writeTwoZoneRgb([
      { r: 255, g: 82, b: 0 },
      { r: 0, g: 168, b: 255 },
    ]);
    expect(saved.rgbZones).toEqual([
      { r: 255, g: 82, b: 0 },
      { r: 0, g: 168, b: 255 },
    ]);
    expect(qckMock.sentFeatures).toHaveLength(1);
    const feat = qckMock.sentFeatures[0]?.payload;
    expect(feat?.byteLength).toBe(524);
    expect(feat?.[0x00]).toBe(0x0e);
    expect(feat?.[0x02]).toBe(0x02);
    expect([feat?.[0x04], feat?.[0x05], feat?.[0x06]]).toEqual([255, 82, 0]);
    expect([feat?.[0x10], feat?.[0x11], feat?.[0x12]]).toEqual([0, 168, 255]);
    expect(qckMock.sentOutputs).toHaveLength(1);
    expect(qckMock.sentOutputs[0]?.payload.byteLength).toBe(64);
    expect(qckMock.sentOutputs[0]?.payload[0]).toBe(0x0d);

    await driver.setGlobalBrightness(0xaa);
    expect(qckMock.sentOutputs).toHaveLength(3);
    expect(Array.from(qckMock.sentOutputs[1]?.payload.slice(0, 3) ?? [])).toEqual([
      0x0c, 0x00, 0xaa,
    ]);
    expect(qckMock.sentOutputs[2]?.payload[0]).toBe(0x0d);

    demux.dispose();
    await store.close();
  });

  it("Arena9Driver decodes live-captured 0x10/0x20/0x80 telemetry and dispatches verified Stage 3 runtime opcodes", async () => {
    const arenaMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1a05,
      productName: "SteelSeries Arena 9",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: null,
    });
    await arenaMock.open();
    arenaMock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      const op = report.payload[0] ?? 0;
      if (op === 0x10) {
        const rep = new Uint8Array(63);
        rep[0] = 0x10;
        rep.set(new TextEncoder().encode("2.7.11\x00\x002.2.17\x00\x002.0.76"), 1);
        emit(0x06, rep);
      } else if (op === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        rep[4] = 22; // +1 dB
        for (let i = 1; i < 10; i++) rep[4 + i] = 20;
        rep[17] = 100;
        rep[18] = 100;
        rep[19] = 100;
        rep[20] = 80;
        rep[21] = 80;
        rep[22] = 100;
        rep[24] = 0x01;
        emit(0x06, rep);
      } else if (op === 0x80) {
        const rep = new Uint8Array(63);
        rep[0] = 0x80;
        rep[1] = 3;
        rep[2] = 8;
        emit(0x06, rep);
      }
    });

    const store = new WebGGLocalStore({ dbName: `arena9-drv-${crypto.randomUUID()}` });
    const demux = new PacketDemuxer(arenaMock);
    const driver = createDeviceDriver({
      logicalId: "audio-arena-9",
      transport: arenaMock,
      gate: new ChannelGate(arenaMock, demux, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });

    expect(driver).toBeInstanceOf(Arena9Driver);
    if (!(driver instanceof Arena9Driver)) {
      throw new Error("Expected Arena9Driver instance");
    }

    const status = await driver.readStatus();
    expect(status.firmware).toBe("2.7.11/2.2.17/2.0.76");
    expect(status.eqBandsDb[0]).toBe(1);
    expect(status.surroundChannels).toEqual([100, 100, 100, 80, 80, 100]);
    expect(status.surroundUpmix).toBe(true);
    expect(status.oledDimTimeout).toBe(3);
    expect(status.oledBrightness).toBe(8);

    await driver.setEqPreset(2);
    await driver.setCustomEq([2, 0, 0, 0, 0, 0, 0, 0, 0, -2]);
    await driver.setSurroundUpmix(false);
    await driver.setSurroundChannels([100, 100, 90, 75, 75, 95]);
    await driver.setOledBrightness(10);
    await driver.setOledDimTimeout(2);
    await driver.setLightingIdleTimeout(5);
    await driver.writeFourZoneRgb([
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 255, g: 255, b: 0 },
    ]);
    await driver.saveOnboard();

    expect(arenaMock.sentOutputs.slice(3).map((o) => [o.payload[0], o.payload[1]])).toEqual([
      [0x2e, 0x02],
      [0x33, 24],
      [0x2e, 0x05],
      [0x51, 0x00],
      [0x4b, 100],
      [0x85, 10],
      [0x83, 2],
      [0x8f, 5],
      [0xa7, 0x0f],
      [0x09, 0x00],
    ]);

    // Also verify Aerox 5 Wireless 0x68/0x28 high efficiency mode
    const a5Mock = createHardwareFixtureTransport("aerox-5-dongle");
    await a5Mock.open();
    const dA5 = new PacketDemuxer(a5Mock);
    const a5 = createDeviceDriver({
      logicalId: "mouse-aerox5-wireless",
      transport: a5Mock,
      gate: new ChannelGate(a5Mock, dA5, new SafetyFirewall(), { minIntervalMs: 0 }),
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    });
    if (!(a5 instanceof Aerox5Driver) || !a5.writeHighEfficiencyMode) {
      throw new Error("Expected Aerox5Driver with writeHighEfficiencyMode");
    }
    await store.saveDeviceShadow({
      logicalId: "mouse-aerox5-wireless",
      deviceFamily: "mouse-aerox5-wireless",
      firstWriteConfirmed: true,
      dpiStages: [{ x: 800, y: 800, lod: 0 }],
      activeDpiIndex: 0,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: [],
    });
    const nextShadow = await a5.writeHighEfficiencyMode(true);
    expect(nextShadow.highEfficiencyMode).toBe(true);
    expect(Array.from(a5Mock.sentOutputs[0]?.payload.slice(0, 2) ?? [])).toEqual([0x68, 0x01]);

    dA5.dispose();
    demux.dispose();
    await store.close();
  });
});
