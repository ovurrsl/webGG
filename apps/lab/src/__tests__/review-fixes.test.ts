import "fake-indexeddb/auto";
import {
  ChannelGate,
  computeCrc32Ieee,
  PacketDemuxer,
  SafetyFirewall,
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
  runAerox3PollingWriteTest,
  runAerox3ProbeReadback,
  runApexSlot5NoOpFlashTest,
} from "../lab/phase0-runners.js";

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
