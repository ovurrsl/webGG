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
import { runApexReadSlot2AndBackup, runNovaProStatusTest } from "../lab/phase0-runners.js";

function makeSchema19Profile(): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode("UK-Slot2"), 10);
  blob.set([0x51, 0x32, 0, 0, 0], 48 + 5 * 0);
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

    const expectedProfile = makeSchema19Profile();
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
    expect(result.summary).toContain("key 0x32");
    expect(result.summary).toContain("key 0x64");
    expect(transport.sentFeatures).toHaveLength(SCHEMA19_BLOCK_COUNT);

    const backups = await store.listProfileBackups();
    expect(backups).toHaveLength(1);
    const verified = await store.verifyAndRestoreBackup(backups[0]?.id as string);
    expect(verified.blob).toEqual(expectedProfile);
    await store.close();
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
