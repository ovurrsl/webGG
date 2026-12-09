import "fake-indexeddb/auto";
import {
  ChannelGate,
  computeCrc32Ieee,
  PacketDemuxer,
  SafetyFirewall,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
  WebGGLocalStore,
} from "@webgg/core";
import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  runAerox3BatteryTest,
  runAerox3FirmwareTest,
  runAerox3ProbeReadback,
  runAerox5BatteryTest,
  runApexConnectionAndBattery,
  runApexReadSlot2AndBackup,
  runNovaProStatusTest,
  runNovaProVolumeTest,
} from "../lab/phase0-runners.js";

function makeSchema19Profile(options?: {
  idx0Key?: number;
  hashKeyIndex?: number;
  name?: string;
}): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(options?.name ?? "UK-Slot2"), 10);
  blob.set([0x51, options?.idx0Key ?? 0x35, 0, 0, 0], 48 + 5 * 0);
  blob.set([0x51, 0x32, 0, 0, 0], 48 + 5 * (options?.hashKeyIndex ?? 39));
  blob.set([0x51, 0x64, 0, 0, 0], 48 + 5 * 43);
  blob.set([0x51, 0x28, 0, 0, 0], 48 + 5 * 41);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("Phase 0 hardware runners contract tests", () => {
  it("reads 24x512 B Apex Gen 3 Slot 2 using decimal fileId 0x0C, verifies CRC-32 + ISO UK and saves backup", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    const expectedProfile = makeSchema19Profile({ idx0Key: 0x35, hashKeyIndex: 39 });
    transport.setAutoResponder((report, emit) => {
      if (report.kind === "feature" && report.payload[0] === 0x83) {
        // Verify decimal 10 + 2 = 12 (0x0C), NEVER hex 0x12!
        expect(report.payload[1]).toBe(0x01);
        expect(report.payload[2]).toBe(0x0c);
        const view = new DataView(report.payload.buffer, report.payload.byteOffset);
        const offset = view.getUint32(5, true);

        // Queue feature reply: [0x83, 0x00, data512...] (WebHID reportId=0 separate)
        const reply = new Uint8Array(641);
        reply[0] = 0x83;
        reply[1] = 0x00;
        reply.set(expectedProfile.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 2);
        transport.enqueueFeatureResponse(reply);

        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    const store = new WebGGLocalStore({ dbName: `runner-test-${crypto.randomUUID()}` });
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });
    const result = await runApexReadSlot2AndBackup(transport, gate, store);

    expect(result.ok).toBe(true);
    expect(result.summary).toContain("UK-Slot2");
    expect(result.summary).toContain("idx39");
    expect(result.summary).toContain("analog");
    expect(result.summary).toContain("key 0x32");
    expect(result.summary).toContain("key 0x64");
    expect(result.summary).toContain("key 0x35");
    expect(transport.sentFeatures).toHaveLength(SCHEMA19_BLOCK_COUNT);

    const backups = await store.listProfileBackups();
    expect(backups).toHaveLength(1);
    const verified = await store.verifyAndRestoreBackup(backups[0]?.id as string);
    expect(verified.blob).toEqual(expectedProfile);
    await store.close();
    demuxer.dispose();
  });

  it("reports digital zone when 0x32 (#~) is placed at physical index >= 70 (B2)", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    const expectedProfile = makeSchema19Profile({ idx0Key: 0x35, hashKeyIndex: 72 });
    transport.setAutoResponder((report, emit) => {
      if (report.kind === "feature" && report.payload[0] === 0x83) {
        const view = new DataView(report.payload.buffer, report.payload.byteOffset);
        const offset = view.getUint32(5, true);
        const reply = new Uint8Array(641);
        reply[0] = 0x83;
        reply[1] = 0x00;
        reply.set(expectedProfile.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 2);
        transport.enqueueFeatureResponse(reply);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    const store = new WebGGLocalStore({ dbName: `runner-digital-${crypto.randomUUID()}` });
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });
    const result = await runApexReadSlot2AndBackup(transport, gate, store);

    expect(result.ok).toBe(true);
    expect(result.summary).toContain("idx72");
    expect(result.summary).toContain("digital");
    await store.close();
    demuxer.dispose();
  });

  it("handles wireless sleep NACK 40 ff immediately in runAerox5BatteryTest (B1)", async () => {
    const transport = createHardwareFixtureTransport("aerox-5-dongle");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0xd2) {
        emit(0x00, new Uint8Array([0x40, 0xff, 0x31, 0x31, 0x2e, 0x34]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const result = await runAerox5BatteryTest(transport, gate);

    expect(result.ok).toBe(true);
    expect(result.summary).toContain("SLEEPING (0x40 0xFF)");
    expect(result.hex).toContain("40 ff 31 31 2e 34");
    demuxer.dispose();
  });

  it("ignores non-zero byte-1 RGB heartbeats (0x61/0x21) and handles 40 ff sleep NACK in Aerox 3 runners (B1)", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      // Inject non-zero byte-1 RGB heartbeats before every real reply
      emit(0x00, new Uint8Array([0x61, 0x01, 0x34, 0x32]));
      emit(0x00, new Uint8Array([0x21, 0x05, 0xaa, 0xbb]));
      if (report.payload[0] === 0xd0) {
        emit(0x00, new Uint8Array([0xd0, ...new TextEncoder().encode("1.8.0"), 0x00]));
      } else if (report.payload[0] === 0xd2) {
        emit(0x00, new Uint8Array([0x40, 0xff, 0x00, 0x00]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });

    const fw = await runAerox3FirmwareTest(transport, gate);
    expect(fw.ok).toBe(true);
    expect(fw.summary).toContain("1.8.0");

    const bat = await runAerox3BatteryTest(transport, gate);
    expect(bat.ok).toBe(true);
    expect(bat.summary).toContain("SLEEPING (0x40 0xFF)");
    demuxer.dispose();
  });

  it("parses AP-01 connection + rawBat byte separate from trailing FW tail and handles sleep NACK inside runExclusive (B1)", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    const observedOrder: number[] = [];
    transport.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      observedOrder.push(op);
      if (op === 0xbc) {
        emit(0x00, new Uint8Array([0xbc, 0x01]));
      } else if (op === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0x05, 0x32, 0x34, 0x2e, 0x31]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });

    // Queue a concurrent command right after starting AP-01; runExclusive must prevent interleaving
    const ap01Promise = runApexConnectionAndBattery(transport, gate);
    const concurrentPromise = gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x62]),
    });
    const [res] = await Promise.all([ap01Promise, concurrentPromise]);

    expect(res.ok).toBe(true);
    expect(res.summary).toContain("connected=true");
    expect(res.summary).toContain("rawBat=0x05 (5)");
    expect(res.summary).toContain("32 34 2e 31");
    expect(observedOrder.slice(0, 3)).toEqual([0xbc, 0xd2, 0x62]);

    // Now test sleeping [0x40, 0xff] reply on 0xD2
    transport.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) {
        emit(0x00, new Uint8Array([0xbc, 0x00]));
      } else if (op === 0xd2) {
        emit(0x00, new Uint8Array([0x40, 0xff, 0x32, 0x34, 0x2e, 0x31]));
      }
    });

    const sleepRes = await runApexConnectionAndBattery(transport, gate);
    expect(sleepRes.ok).toBe(true);
    expect(sleepRes.summary).toContain("connected=false");
    expect(sleepRes.summary).toContain("SLEEPING (0x40 0xFF)");

    // And [0xd2, 0xff] sleep NACK
    transport.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) {
        emit(0x00, new Uint8Array([0xbc, 0x00]));
      } else if (op === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0xff, 0x00, 0x00]));
      }
    });
    const d2SleepRes = await runApexConnectionAndBattery(transport, gate);
    expect(d2SleepRes.ok).toBe(true);
    expect(d2SleepRes.summary).toContain("SLEEPING");
    demuxer.dispose();
  });

  it("decodes Aerox 3 A3-03 polling rates (0xAB) and A3-04 8-slot button map (0xAA) alongside hex (B3)", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-wired");
    await transport.open();

    const buttonReply = new Uint8Array(64);
    buttonReply[0] = 0xaa;
    // 8 slots x 5 bytes each (action code in byte 0 of each slot)
    const slotActions = [0x01, 0x02, 0x03, 0x04, 0x05, 0x30, 0x31, 0x32];
    for (let i = 0; i < slotActions.length; i++) {
      buttonReply[1 + i * 5] = slotActions[i] ?? 0;
    }

    transport.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0xab) {
        emit(0x00, new Uint8Array([0xab, 0x00, 0x02]));
      } else if (report.payload[0] === 0xaa) {
        emit(0x00, buttonReply);
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });

    const poll = await runAerox3ProbeReadback(transport, gate, 0xab, "A3-03");
    expect(poll.ok).toBe(true);
    expect(poll.summary).toContain("wireless=4000Hz");
    expect(poll.summary).toContain("wired=1000Hz");
    expect(poll.hex).toContain("ab 00 02");

    const buttons = await runAerox3ProbeReadback(transport, gate, 0xaa, "A3-04");
    expect(buttons.ok).toBe(true);
    expect(buttons.summary).toContain("Left Click");
    expect(buttons.summary).toContain("Right Click");
    expect(buttons.summary).toContain("DPI Cycle");
    expect(buttons.summary).toContain("Scroll Up");
    expect(buttons.summary).toContain("Scroll Down");
    expect(buttons.hex).toContain("aa 01 00 00 00 00 02");

    // Gracefully handle unexpected/invalid polling rate codes without throwing
    transport.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0xab) {
        emit(0x00, new Uint8Array([0xab, 0xfe, 0xff]));
      }
    });
    const fallback = await runAerox3ProbeReadback(transport, gate, 0xab, "A3-03");
    expect(fallback.ok).toBe(true);
    expect(fallback.hex).toContain("ab fe ff");
    demuxer.dispose();
  });

  it("preserves 20 bytes (volume + 10-band EQ) in runNovaProVolumeTest hex preview (B3)", async () => {
    const transport = createHardwareFixtureTransport("nova-pro-base");
    await transport.open();

    const reply = new Uint8Array(63);
    reply[0] = 0x20;
    reply[1] = 0x00;
    reply[2] = 0x1c; // wheel volume
    for (let i = 0; i < 10; i++) {
      reply[4 + i] = 0x10 + i; // 10-band EQ bytes
    }
    reply[19] = 0xee;

    transport.setAutoResponder((report, emit) => {
      if (report.reportId === 0x06 && report.payload[0] === 0x20) {
        emit(0x06, reply);
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const result = await runNovaProVolumeTest(transport, gate);

    expect(result.ok).toBe(true);
    expect(result.summary).toContain("wheelVolumeByte=28");
    // 20 bytes before "... (63B)" -> includes byte 19 (0xee) and all 10 EQ bytes (10..19)
    expect(result.hex).toContain("10 11 12 13 14 15 16 17 18 19");
    expect(result.hex).toContain("ee ... (63B)");
    demuxer.dispose();
  });

  it("queries Arctis Nova Pro dual battery on ReportID 0x06 using 63-byte payload", async () => {
    const transport = createHardwareFixtureTransport("nova-pro-base");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      if (report.reportId === 0x06 && report.payload[0] === 0xb0) {
        const reply = new Uint8Array(63);
        reply[0] = 0xb0;
        reply[5] = 7; // headset battery
        reply[6] = 8; // dock spare battery
        reply[14] = 0x08; // headset on
        emit(0x06, reply);
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), { minIntervalMs: 0 });
    const result = await runNovaProStatusTest(transport, gate);
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("headsetBat=7");
    expect(result.summary).toContain("dockBat=8");
    expect(result.summary).toContain("power=0x8");
    demuxer.dispose();
  });
});
