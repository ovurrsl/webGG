import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import { SafetyFirewall } from "../safety/safety-firewall.js";
import { ChannelGate } from "../transport/channel-gate.js";
import { classifyBatteryReply, PacketDemuxer } from "../transport/packet-demuxer.js";

describe("ChannelGate and PacketDemuxer", () => {
  it("arms input listener before sending and ignores unsolicited heartbeat packets", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0xd0) {
        // Emit unrelated RGB heartbeat packet first, then actual firmware reply
        emit(0x00, new Uint8Array([0x61, 0x00, 0x01]));
        emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32, 0x2e, 0x33, 0x00]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
    });

    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0xd0, 0x00]),
      expectedOpcode: 0xd0,
      timeoutMs: 500,
    });

    expect(reply.data[0]).toBe(0xd0);
    expect(reply.data[1]).toBe(0x31); // '1'
    demuxer.dispose();
  });

  it("classifies Aerox sleep NACK [D2, FF] as sleeping instead of 100% battery", () => {
    const sleeping = classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0xd2, 0xff, 0x00]));
    expect(sleeping).toEqual({ kind: "sleeping" });

    const activeGen2 = classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0x01, 0x55]));
    expect(activeGen2).toEqual({ kind: "ok", percent: 85, rawStatus: 0x01, isCharging: null });

    const activeAerox5 = classifyBatteryReply(
      "mouse-aerox5-wireless",
      new Uint8Array([0xd2, 0x91]),
    );
    // 0x91 = 0x80 (charging) | 0x11 (17 -> (17-1)*5 = 80%)
    expect(activeAerox5).toEqual({ kind: "ok", percent: 80, rawStatus: 0x91, isCharging: true });
  });

  it("releases temporary RGB (0x62) and waits >=31ms before Gen 3 feature command when RGB is active", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      if (report.kind === "feature" && report.payload[0] === 0x6f) {
        emit(0x00, new Uint8Array([0x6f, 0x00]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 31,
      rgbReleaseOpcode: 0x62,
    });

    gate.markTemporaryRgbActive();
    const start = Date.now();
    const ack = await gate.sendAndAwait({
      reportType: "feature",
      payload: new Uint8Array([0x6f, 0x00, 0x01, 0x04, 0x1c, 0x1f]),
      expectedOpcode: 0x6f,
      timeoutMs: 1000,
    });
    const elapsed = Date.now() - start;

    expect(ack.data[0]).toBe(0x6f);
    expect(ack.data[1]).toBe(0x00);
    expect(transport.sentOutputs).toHaveLength(1);
    expect(transport.sentOutputs[0]?.payload[0]).toBe(0x62);
    expect(elapsed).toBeGreaterThanOrEqual(25);
    demuxer.dispose();
  });

  it("supports multi-step transactions via runExclusive(session) without re-entrant deadlock", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    transport.setAutoResponder((report, emit) => {
      if (report.kind === "feature" && report.payload[0] === 0x83) {
        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
    });

    const blocks = await gate.runExclusive(async (session) => {
      const results: number[] = [];
      for (let i = 0; i < 2; i++) {
        const ack = await session.sendAndAwait({
          reportType: "feature",
          payload: new Uint8Array([0x83, 0x01, 0x0c, 0x00, 0x02, 0x00, i * 2, 0x00, 0x00]),
          expectedOpcode: 0x83,
          timeoutMs: 500,
        });
        results.push(ack.data[1] ?? -1);
      }
      return results;
    });

    expect(blocks).toEqual([0x00, 0x00]);
    expect(transport.sentFeatures).toHaveLength(2);
    demuxer.dispose();
  });
});
