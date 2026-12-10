import "fake-indexeddb/auto";
import {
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
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  MockTransport,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  type Aerox3Gen2Driver,
  Aerox5Driver,
  ApexProGen3Driver,
  createDeviceDriver,
  DEFAULT_AEROX3_STAGES,
  DEFAULT_AEROX5_STAGES,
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
  it("Aerox3Gen2Driver reads firmware/battery/polling, enforces shadow confirmation gate, and writes DPI/RGB", async () => {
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
    await mock.open();
    const demuxer = new PacketDemuxer(mock);
    const gate = new ChannelGate(mock, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const store = new WebGGLocalStore({ dbName: `drv-a3-${crypto.randomUUID()}` });
    const driver = createDeviceDriver({
      logicalId: "mouse-aerox3-gen2",
      transport: mock,
      gate,
      localStore: store,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
    }) as Aerox3Gen2Driver;

    mock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) {
        const fw = new TextEncoder().encode("1.1.6");
        const rep = new Uint8Array(64);
        rep[0] = 0xd0;
        rep.set(fw, 1);
        emit(0x00, rep);
      } else if (op === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0x00, 83]));
      } else if (op === 0xeb) {
        emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      }
    });

    expect(await driver.readFirmware()).toBe("1.1.6");
    const bat = await driver.readBattery();
    expect(bat.percent).toBe(83);
    expect(bat.isCharging).toBe(false);
    expect(await driver.readPollingRate()).toEqual({ wirelessHz: 4000, wiredHz: 1000 });

    await expect(driver.writeDpiStages(DEFAULT_AEROX3_STAGES, 1)).rejects.toThrowError(
      ShadowConfirmationRequiredError,
    );

    await store.confirmDeviceFirstWrite("mouse-aerox3-gen2", "mouse-aerox3-gen2", {
      dpiStages: DEFAULT_AEROX3_STAGES,
      activeDpiIndex: 1,
      pollingWirelessHz: 4000,
      pollingWiredHz: 1000,
      rgbZones: [
        { r: 255, g: 107, b: 43 },
        { r: 34, g: 211, b: 238 },
        { r: 255, g: 107, b: 43 },
      ],
    });

    const savedShadow = await driver.writeDpiStages(DEFAULT_AEROX3_STAGES, 2);
    expect(savedShadow.activeDpiIndex).toBe(2);
    expect(mock.sentOutputs.some((f) => f.payload[0] === 0x6d)).toBe(true);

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
});
