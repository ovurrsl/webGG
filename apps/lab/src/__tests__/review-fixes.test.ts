import "fake-indexeddb/auto";
import {
  ChannelGate,
  computeCrc32Ieee,
  DEFAULT_LOCAL_DB_NAME,
  PacketDemuxer,
  SafetyFirewall,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
  WebGGLocalStore,
} from "@webgg/core";
import { createHardwareFixtureTransport } from "@webgg/transport";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  runAerox3BatteryTest,
  runAerox3FirmwareTest,
  runAerox3PollingWriteTest,
  runAerox3ProbeReadback,
  runApexLiveActuationTest,
  runApexOledRamTest,
  runApexReadSlot2AndBackup,
  runApexSlot5NoOpFlashTest,
} from "../lab/phase0-runners.js";
import { useLabStore } from "../store/lab-store.js";

function makeSchema19(name: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("Review Fixes: Aerox 3 demuxing (#1), AP-06 & A3-06 runners (#8)", () => {
  it("ignores unsolicited 0x61 RGB heartbeat frames during A3-01 firmware, A3-02 battery, and A3-03 probe (#1)", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });

    transport.setAutoResponder((report, emit) => {
      // Always inject a noisy 64B RGB heartbeat first!
      emit(0x00, new Uint8Array([0x61, 0x00, 0xde, 0xad]));
      if (report.payload[0] === 0xd0) {
        emit(0x00, new Uint8Array([0xd0, ...new TextEncoder().encode("2.4.1"), 0x00]));
      }
      if (report.payload[0] === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0x01, 0x4b])); // 75%
      }
      // Do NOT answer 0xEB -> must time out rather than falsely matching 0x61 heartbeat!
    });

    const fw = await runAerox3FirmwareTest(transport, gate);
    expect(fw.ok).toBe(true);
    expect(fw.summary).toContain("2.4.1");

    const bat = await runAerox3BatteryTest(transport, gate);
    expect(bat.ok).toBe(true);
    expect(bat.summary).toContain("75%");

    await expect(runAerox3ProbeReadback(transport, gate, 0xab, "A3-03")).rejects.toThrow(
      /timeout/i,
    );
    demuxer.dispose();
  });

  it("executes A3-06 polling write with wired cap <=1000 Hz and AP-06 Slot 5 safe dual-namespace no-op flash (#8)", async () => {
    // A3-06 Polling Write
    const mouse = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await mouse.open();
    const mDemux = new PacketDemuxer(mouse);
    const mGate = new ChannelGate(mouse, mDemux, new SafetyFirewall(), { minIntervalMs: 0 });
    const pollRes = await runAerox3PollingWriteTest(mouse, mGate, 1000, 1000);
    expect(pollRes.ok).toBe(true);
    expect(mouse.sentOutputs[0]?.payload.slice(0, 3)).toEqual(new Uint8Array([0x6b, 0x02, 0x02]));
    mDemux.dispose();

    // A3-06 Self-Restoring Polling Roundtrip (4000/1000 -> 1000/1000 -> 4000/1000) & Sleep Skip
    const rtMouse = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await rtMouse.open();
    const rtDemux = new PacketDemuxer(rtMouse);
    const rtGate = new ChannelGate(rtMouse, rtDemux, new SafetyFirewall(), { minIntervalMs: 0 });
    let currentWirelessCode = 0x00; // 4000 Hz
    let currentWiredCode = 0x02; // 1000 Hz
    rtMouse.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0x6b) {
        currentWirelessCode = report.payload[1] ?? 0;
        currentWiredCode = report.payload[2] ?? 0;
      } else if (op === 0xeb) {
        emit(0x00, new Uint8Array([0xeb, currentWirelessCode, currentWiredCode]));
      }
    });
    const rtRes = await runAerox3PollingWriteTest(rtMouse, rtGate, 1000, 1000, {
      verifyAndRestoreOriginal: true,
    });
    expect(rtRes.ok).toBe(true);
    expect(rtRes.summary).toContain(
      "4000/1000Hz -> 1000/1000Hz (300ms verified) -> restored 4000/1000Hz",
    );
    expect(currentWirelessCode).toBe(0x00);
    expect(currentWiredCode).toBe(0x02);

    rtMouse.setAutoResponder((report, emit) => {
      if ((report.payload[0] ?? 0) === 0xeb) {
        emit(0x00, new Uint8Array([0x40, 0xff]));
      }
    });
    const sleepSkipRes = await runAerox3PollingWriteTest(rtMouse, rtGate, 1000, 1000, {
      verifyAndRestoreOriginal: true,
    });
    expect(sleepSkipRes.ok).toBe(true);
    expect(sleepSkipRes.summary).toContain("SLEEPING");
    rtDemux.dispose();

    // AP-06 Slot 5 Dual-Namespace No-Op Flash on Wireless 0x1644
    const kb = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await kb.open();
    const kDemux = new PacketDemuxer(kb);
    const kGate = new ChannelGate(kb, kDemux, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });

    const slot5 = makeSchema19("Slot5-Safe");
    const writtenKb = new Uint8Array(SCHEMA19_PROFILE_SIZE);
    const writtenRx = new Uint8Array(SCHEMA19_PROFILE_SIZE);

    kb.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0x83) {
        expect(report.payload[1]).toBe(0x01);
        expect(report.payload[2]).toBe(15); // decimal 10 + 5 = 15 (0x0F)
        const offset = new DataView(report.payload.buffer, report.payload.byteOffset).getUint32(
          5,
          true,
        );
        const reply = new Uint8Array(641);
        reply[0] = 0x83;
        reply[1] = 0x00;
        reply.set(slot5.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 2);
        kb.enqueueFeatureResponse(reply);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else if (op === 0x42 || op === 0x02 || op === 0xe6) {
        emit(0x00, new Uint8Array([op, 0x00]));
      } else if (op === 0x43) {
        const offset = new DataView(report.payload.buffer, report.payload.byteOffset).getUint32(
          5,
          true,
        );
        writtenKb.set(report.payload.subarray(9, 9 + SCHEMA19_BLOCK_SIZE), offset);
        emit(0x00, new Uint8Array([0x43, 0x00]));
      } else if (op === 0x03) {
        const offset = new DataView(report.payload.buffer, report.payload.byteOffset).getUint32(
          5,
          true,
        );
        writtenRx.set(report.payload.subarray(9, 9 + SCHEMA19_BLOCK_SIZE), offset);
        emit(0x00, new Uint8Array([0x03, 0x00]));
      }
    });

    const store = new WebGGLocalStore({ dbName: `ap06-test-${crypto.randomUUID()}` });
    const ap06 = await runApexSlot5NoOpFlashTest(kb, kGate, store);
    expect(ap06.ok).toBe(true);
    expect(writtenKb).toEqual(slot5);
    expect(writtenRx).toEqual(slot5);
    expect((await store.listProfileBackups()).length).toBe(1);
    await store.close();
    kDemux.dispose();
  });
});

function createFakeHidDevice(options: {
  productId: number;
  productName: string;
  usagePage?: number;
  failOpen?: boolean;
}): HIDDevice {
  const usagePage = options.usagePage ?? 0xffc0;
  let opened = false;
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const reportInfo = (byteLength: number): HIDReportInfo => ({
    reportId: 0x00,
    items: [{ reportSize: 8, reportCount: byteLength }],
  });

  const dev = {
    vendorId: 0x1038,
    productId: options.productId,
    productName: options.productName,
    get opened() {
      return opened;
    },
    collections: [
      {
        usagePage,
        usage: 0x01,
        type: 0,
        children: [],
        inputReports: [reportInfo(64)],
        outputReports: [reportInfo(64)],
        featureReports: [reportInfo(641)],
      },
    ],
    open: vi.fn(async () => {
      if (options.failOpen) {
        throw new Error("Simulated HID open failure");
      }
      opened = true;
    }),
    close: vi.fn(async () => {
      opened = false;
    }),
    sendReport: vi.fn(async () => undefined),
    sendFeatureReport: vi.fn(async () => undefined),
    receiveFeatureReport: vi.fn(async () => new DataView(new ArrayBuffer(641))),
    forget: vi.fn(async () => undefined),
    addEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject | null) => {
      if (!cb) return;
      const set = listeners.get(type) ?? new Set();
      set.add(cb);
      listeners.set(type, set);
    }),
    removeEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject | null) => {
      if (!cb) return;
      listeners.get(type)?.delete(cb);
    }),
    dispatchEvent: vi.fn(() => true),
    oninputreport: null,
  };
  return dev as unknown as HIDDevice;
}

function installFakeNavigatorHid(
  devices: HIDDevice[],
  options?: {
    failGetDevices?: () => Promise<HIDDevice[]>;
  },
): {
  emitDisconnect: (device: HIDDevice) => void;
  restore: () => void;
} {
  const originalDesc = Object.getOwnPropertyDescriptor(navigator, "hid");
  const disconnectListeners = new Set<(event: HIDConnectionEvent) => void>();

  const fakeHid = {
    getDevices: vi.fn(options?.failGetDevices ?? (async () => devices)),
    requestDevice: vi.fn(async () => devices),
    addEventListener: vi.fn((type: string, listener: (event: HIDConnectionEvent) => void) => {
      if (type === "disconnect") disconnectListeners.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: (event: HIDConnectionEvent) => void) => {
      if (type === "disconnect") disconnectListeners.delete(listener);
    }),
  };

  Object.defineProperty(navigator, "hid", {
    configurable: true,
    value: fakeHid,
  });

  return {
    emitDisconnect: (device: HIDDevice) => {
      for (const listener of [...disconnectListeners]) {
        listener({ device } as HIDConnectionEvent);
      }
    },
    restore: () => {
      if (originalDesc) {
        Object.defineProperty(navigator, "hid", originalDesc);
      } else {
        Reflect.deleteProperty(navigator, "hid");
      }
    },
  };
}

async function clearDefaultLocalDb(): Promise<void> {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DEFAULT_LOCAL_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe("B4: AP-04/AP-05 ACK status enforcement, runExclusive, and session.receiveFeature()", () => {
  it("rejects non-zero ACK status on AP-04 OLED draw (0x4a) and restore (0x4b) and holds runExclusive across both", async () => {
    const kb = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await kb.open();
    const demux = new PacketDemuxer(kb);
    const gate = new ChannelGate(kb, demux, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });

    // 1. Draw ACK non-zero -> rejects loudly
    kb.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0x4a) {
        emit(0x00, new Uint8Array([0x4a, 0x01]));
      }
    });
    await expect(runApexOledRamTest(kb, gate, 0)).rejects.toThrow(/0x1|rejected|status/i);

    // 2. Restore ACK non-zero -> rejects loudly
    kb.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0x4a) {
        emit(0x00, new Uint8Array([0x4a, 0x00]));
      } else if (report.payload[0] === 0x4b) {
        emit(0x00, new Uint8Array([0x4b, 0x01]));
      }
    });
    await expect(runApexOledRamTest(kb, gate, 0)).rejects.toThrow(/0x1|rejected|status/i);

    // 3. runExclusive prevents interleaving between draw (0x4a) and restore (0x4b)
    const sequence: number[] = [];
    kb.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      sequence.push(op);
      if (op === 0x4a || op === 0x4b) {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    });
    const oledPromise = runApexOledRamTest(kb, gate, 15);
    const interleavedPromise = gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xbc]),
    });
    const [oledRes] = await Promise.all([oledPromise, interleavedPromise]);
    expect(oledRes.ok).toBe(true);
    const drawIdx = sequence.indexOf(0x4a);
    const restoreIdx = sequence.indexOf(0x4b);
    const bcIdx = sequence.indexOf(0xbc);
    expect(drawIdx).toBeGreaterThanOrEqual(0);
    expect(restoreIdx).toBeGreaterThan(drawIdx);
    expect(bcIdx).toBeGreaterThan(restoreIdx);
    demux.dispose();
  });

  it("rejects non-zero ACK status on AP-05 selectOp (0x53) and persistOp (0x68)", async () => {
    const kb = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await kb.open();
    const demux = new PacketDemuxer(kb);
    const gate = new ChannelGate(kb, demux, new SafetyFirewall(), { minIntervalMs: 0 });

    // selectOp 0x53 returns status 0x01 -> must reject
    kb.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0x6f) emit(0x00, new Uint8Array([0x6f, 0x00]));
      else if (op === 0x53) emit(0x00, new Uint8Array([0x53, 0x01]));
    });
    await expect(runApexLiveActuationTest(kb, gate)).rejects.toThrow(/0x53|0x1|rejected/i);

    // persistOp 0x68 returns status 0x01 -> must reject
    kb.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0x6f) emit(0x00, new Uint8Array([0x6f, 0x00]));
      else if (op === 0x53) emit(0x00, new Uint8Array([0x53, 0x00]));
      else if (op === 0x68) emit(0x00, new Uint8Array([0x68, 0x01]));
    });
    await expect(runApexLiveActuationTest(kb, gate)).rejects.toThrow(/0x68|0x1|rejected/i);
    demux.dispose();
  });

  it("reads 0x83 feature replies via session.receiveFeature() inside readApexSlotInSession", async () => {
    const kb = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await kb.open();
    const demux = new PacketDemuxer(kb);
    const gate = new ChannelGate(kb, demux, new SafetyFirewall(), { minIntervalMs: 0 });
    const profile = makeSchema19("SessionFeat");

    kb.setAutoResponder((report, emit) => {
      if (report.kind === "feature" && report.payload[0] === 0x83) {
        const offset = new DataView(report.payload.buffer, report.payload.byteOffset).getUint32(
          5,
          true,
        );
        const reply = new Uint8Array(641);
        reply[0] = 0x83;
        reply[1] = 0x00;
        reply.set(profile.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 2);
        kb.enqueueFeatureResponse(reply);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    let sessionReceiveFeatureCalls = 0;
    const origRunExclusive = gate.runExclusive.bind(gate);
    vi.spyOn(gate, "runExclusive").mockImplementation((fn) =>
      origRunExclusive(async (session) => {
        const wrappedSession = {
          sendNoReply: session.sendNoReply.bind(session),
          sendAndAwait: session.sendAndAwait.bind(session),
          receiveFeature: async (reportId?: number) => {
            sessionReceiveFeatureCalls++;
            return session.receiveFeature(reportId);
          },
        };
        return fn(wrappedSession);
      }),
    );

    const store = new WebGGLocalStore({ dbName: `session-feat-${crypto.randomUUID()}` });
    const res = await runApexReadSlot2AndBackup(kb, gate, store);
    expect(res.ok).toBe(true);
    expect(sessionReceiveFeatureCalls).toBe(24);
    await store.close();
    demux.dispose();
  });
});

describe("B5 & B6: lab-store write auto-lock, StrictMode initStorage dedup, disconnect cleanup, and refreshGrantedDevices", () => {
  let restoreHid: (() => void) | null = null;

  beforeEach(async () => {
    useLabStore.getState().resetForTest();
    await clearDefaultLocalDb();
  });

  afterEach(() => {
    restoreHid?.();
    restoreHid = null;
    useLabStore.getState().resetForTest();
  });

  it("resets all write sub-flags to false whenever labWriteUnlock is toggled off (B5)", () => {
    const store = useLabStore.getState();
    store.setFlag("labWriteUnlock", true);
    store.setFlag("aerox3ExperimentalWrites", true);
    store.setFlag("apexGen3RamWrites", true);
    store.setFlag("apexGen3FlashNoOpWrite", true);

    expect(useLabStore.getState().flags.apexGen3FlashNoOpWrite).toBe(true);

    // Disable master lock -> all write sub-flags must auto-reset
    store.setFlag("labWriteUnlock", false);
    // Re-enabling master lock must NOT re-arm previously checked write sub-flags
    store.setFlag("labWriteUnlock", true);

    const flags = useLabStore.getState().flags;
    expect(flags.labWriteUnlock).toBe(true);
    expect(flags.aerox3ExperimentalWrites).toBe(false);
    expect(flags.apexGen3RamWrites).toBe(false);
    expect(flags.apexGen3FlashNoOpWrite).toBe(false);
  });

  it("coalesces concurrent and back-to-back StrictMode initStorage() calls into one storage_persist audit record (B6)", async () => {
    const { initStorage } = useLabStore.getState();
    await Promise.all([initStorage(), initStorage()]);
    await useLabStore.getState().initStorage();

    const persistEntries = useLabStore
      .getState()
      .auditLogs.filter((entry) => entry.category === "storage_persist");
    expect(persistEntries).toHaveLength(1);
  });

  it("clears cacheWarningLogicalIds when the device disconnects (B6)", async () => {
    const wiredApex = createFakeHidDevice({
      productId: 0x1646,
      productName: "SteelSeries Apex Pro TKL Gen 3 Wired",
    });
    const wirelessApex = createFakeHidDevice({
      productId: 0x1644,
      productName: "SteelSeries Apex Pro TKL Gen 3 Dongle",
    });
    const hid = installFakeNavigatorHid([wiredApex, wirelessApex]);
    restoreHid = hid.restore;

    await useLabStore.getState().refreshGrantedDevices();
    expect(useLabStore.getState().logicalDevices).toHaveLength(1);

    // Switch wired -> wireless triggers cacheSyncWarning
    useLabStore.getState().switchTransportMode("keyboard-apex-pro-gen3", "wireless");
    expect(useLabStore.getState().cacheWarningLogicalIds).toContain("keyboard-apex-pro-gen3");

    // Disconnect wireless dongle (falls back to wired) -> warning must be cleared
    hid.emitDisconnect(wirelessApex);
    expect(useLabStore.getState().cacheWarningLogicalIds).not.toContain("keyboard-apex-pro-gen3");

    // Re-attach wireless, trigger warning again, then disconnect BOTH devices
    await useLabStore.getState().refreshGrantedDevices();
    useLabStore.getState().switchTransportMode("keyboard-apex-pro-gen3", "wireless");
    expect(useLabStore.getState().cacheWarningLogicalIds).toContain("keyboard-apex-pro-gen3");

    hid.emitDisconnect(wiredApex);
    hid.emitDisconnect(wirelessApex);
    expect(useLabStore.getState().cacheWarningLogicalIds).toEqual([]);
  });

  it("appends device_connect audit logs and records open errors to livePackets in refreshGrantedDevices() (B6)", async () => {
    const okDev = createFakeHidDevice({
      productId: 0x1892,
      productName: "SteelSeries Aerox 3 Gen 2",
    });
    const failingDev = createFakeHidDevice({
      productId: 0x12e0,
      productName: "SteelSeries Nova Pro",
      usagePage: 0xff00,
      failOpen: true,
    });
    const hid = installFakeNavigatorHid([okDev, failingDev]);
    restoreHid = hid.restore;

    await useLabStore.getState().refreshGrantedDevices();

    const state = useLabStore.getState();
    const connectAudits = state.auditLogs.filter((e) => e.category === "device_connect");
    expect(connectAudits).toHaveLength(1);
    expect(connectAudits[0]?.productId).toBe(0x1892);

    const errorPackets = state.livePackets.filter((p) => p.direction === "ERROR");
    expect(errorPackets.length).toBeGreaterThanOrEqual(1);
    expect(errorPackets[0]?.text).toMatch(/Simulated HID open failure|Nova Pro/i);
  });

  it("logs ERROR to livePackets and updates statusAnnouncement when navigator.hid.getDevices() rejects", async () => {
    const hid = installFakeNavigatorHid([], {
      failGetDevices: async () => {
        throw new DOMException("HID enumeration blocked", "SecurityError");
      },
    });
    restoreHid = hid.restore;

    await expect(useLabStore.getState().refreshGrantedDevices()).resolves.toBeUndefined();

    const state = useLabStore.getState();
    const errorPackets = state.livePackets.filter((p) => p.direction === "ERROR");
    expect(errorPackets).toHaveLength(1);
    expect(errorPackets[0]?.transportId).toBe("system");
    expect(errorPackets[0]?.channel).toBe("control");
    expect(errorPackets[0]?.text).toMatch(/WebHID getDevices failed.*HID enumeration blocked/i);
    expect(state.statusAnnouncement).toMatch(/WebHID getDevices failed.*HID enumeration blocked/i);
  });
});
