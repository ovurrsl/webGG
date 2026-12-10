import "fake-indexeddb/auto";
import {
  type AsyncHardwareEvent,
  ChannelGate,
  computeCrc32Ieee,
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
  createDeviceDriver,
  DEFAULT_AEROX5_STAGES,
  DeviceSleepError,
  decodeSchema19Profile,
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

    // Wired 0x1892 readBattery marks isCharging=true when percent < 100
    const wiredMock = createHardwareFixtureTransport("aerox-3-gen2-wired");
    await wiredMock.open();
    wiredMock.setAutoResponder((report, emit) => {
      if (report.kind === "output" && report.payload[0] === 0x92) {
        emit(0x00, new Uint8Array([0x92, 0x00, 70]));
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
    expect(wiredBat).toMatchObject({ percent: 70, isCharging: true });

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
        rep[5] = 6;
        rep[6] = 8;
        rep[14] = 0x08;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        rep[2] = 40;
        rep[4] = 24;
        emit(0x06, rep);
      }
    });

    const status = await np.readStatus();
    expect(status.headsetBatteryBars).toBe(6);
    expect(status.dockBatteryBars).toBe(8);
    expect(status.wheelVolumeByte).toBe(40);
    expect(status.eqBandsDb[0]).toBe(2);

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
      isCharging: true,
      rawStatus: 0x00,
    });

    wiredBat = new Uint8Array([0x92, 0x05]);
    expect(await wiredDriver.readConnectionAndBattery()).toMatchObject({
      connectionState: "connected",
      percent: 20,
      isCharging: true,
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
});
