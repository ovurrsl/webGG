import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it, vi } from "vitest";
import { SafetyFirewall } from "../safety/safety-firewall.js";
import { ChannelGate, type ExclusiveChannelSession } from "../transport/channel-gate.js";
import {
  classifyBatteryReply,
  isApexWirelessSleepNackFrame,
  isWirelessSleepNackFrame,
  PacketDemuxer,
} from "../transport/packet-demuxer.js";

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
    expect(activeGen2).toEqual({ kind: "ok", percent: 85, rawStatus: 0x01, isCharging: true });

    const aerox3EchoedSleep = classifyBatteryReply(
      "mouse-aerox3-gen2",
      new Uint8Array([0xd2, 0x01, 0xff]),
    );
    expect(aerox3EchoedSleep).toEqual({ kind: "sleeping" });

    const aerox3Bit7Level = classifyBatteryReply(
      "mouse-aerox3-gen2",
      new Uint8Array([0xd2, 0x00, 0x80 | 50]),
    );
    expect(aerox3Bit7Level).toEqual({
      kind: "ok",
      percent: 50,
      rawStatus: 0x00,
      isCharging: true,
    });

    const apexSleepNack = classifyBatteryReply(
      "keyboard-apex-pro-gen3",
      new Uint8Array([0x40, 0x0f]),
    );
    expect(apexSleepNack).toEqual({ kind: "sleeping" });

    const apexStepZero = classifyBatteryReply(
      "keyboard-apex-pro-gen3",
      new Uint8Array([0xd2, 0x00]),
    );
    expect(apexStepZero).toEqual({
      kind: "invalid",
      reason: "Apex Pro Gen 3 battery step 0 (unreported)",
    });

    expect(classifyBatteryReply("keyboard-apex-pro-gen3", new Uint8Array([0xd2, 0x01]))).toEqual({
      kind: "ok",
      percent: 0,
      rawStatus: 0x01,
      isCharging: false,
    });
    expect(classifyBatteryReply("keyboard-apex-pro-gen3", new Uint8Array([0xd2, 0x05]))).toEqual({
      kind: "ok",
      percent: 20,
      rawStatus: 0x05,
      isCharging: false,
    });
    expect(classifyBatteryReply("keyboard-apex-pro-gen3", new Uint8Array([0xd2, 0x85]))).toEqual({
      kind: "ok",
      percent: 20,
      rawStatus: 0x85,
      isCharging: true,
    });
    expect(classifyBatteryReply("keyboard-apex-pro-gen3", new Uint8Array([0x92, 0x15]))).toEqual({
      kind: "ok",
      percent: 100,
      rawStatus: 0x15,
      isCharging: false,
    });
    expect(classifyBatteryReply("keyboard-apex-pro-gen3", new Uint8Array([0xd2, 0x16])).kind).toBe(
      "invalid",
    );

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

  it("matches wireless sleep NACK frames [0x40, 0xFF] with optional reportId validation (A4)", () => {
    const sleepFrame = {
      reportId: 0x00,
      data: new Uint8Array([0x40, 0xff, 0x31, 0x31, 0x2e, 0x34]),
      timestampMs: 1,
    };
    expect(isWirelessSleepNackFrame(sleepFrame)).toBe(true);
    expect(isWirelessSleepNackFrame(sleepFrame, 0x00)).toBe(true);
    expect(isWirelessSleepNackFrame(sleepFrame, 0x06)).toBe(false);

    expect(
      isWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0x40, 0x01]),
        timestampMs: 1,
      }),
    ).toBe(false);
    expect(
      isWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0x40]),
        timestampMs: 1,
      }),
    ).toBe(false);
  });

  it("matches Apex Gen 3 wireless sleep/disconnected NACK frames [0x40, 0x0F] and [0x40, 0xFF] with optional reportId", () => {
    const gen3Nack = {
      reportId: 0x00,
      data: new Uint8Array([0x40, 0x0f, 0x00, 0x00]),
      timestampMs: 1,
    };
    const legacyNack = {
      reportId: 0x00,
      data: new Uint8Array([0x40, 0xff, 0x32, 0x34]),
      timestampMs: 1,
    };

    expect(isApexWirelessSleepNackFrame(gen3Nack)).toBe(true);
    expect(isApexWirelessSleepNackFrame(gen3Nack, 0x00)).toBe(true);
    expect(isApexWirelessSleepNackFrame(gen3Nack, 0x06)).toBe(false);

    expect(isApexWirelessSleepNackFrame(legacyNack)).toBe(true);
    expect(isApexWirelessSleepNackFrame(legacyNack, 0x00)).toBe(true);
    expect(isApexWirelessSleepNackFrame(legacyNack, 0x01)).toBe(false);

    // Must not match unrelated 0x40 payloads, other opcodes, or truncated 1-byte frames
    expect(
      isApexWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0x40, 0x00]),
        timestampMs: 1,
      }),
    ).toBe(false);
    expect(
      isApexWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0x40, 0x01]),
        timestampMs: 1,
      }),
    ).toBe(false);
    expect(
      isApexWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0xd2, 0x0f]),
        timestampMs: 1,
      }),
    ).toBe(false);
    expect(
      isApexWirelessSleepNackFrame({
        reportId: 0x00,
        data: new Uint8Array([0x40]),
        timestampMs: 1,
      }),
    ).toBe(false);

    // Existing isWirelessSleepNackFrame remains strictly 0x40 0xFF
    expect(isWirelessSleepNackFrame(gen3Nack)).toBe(false);
  });

  it("isolates throwing matchers in PacketDemuxer.dispatch without blocking other waiters or listeners (A4)", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();
    const demuxer = new PacketDemuxer(transport);

    const faulting = demuxer.arm({
      matcher: () => {
        throw new Error("matcher exploded");
      },
      timeoutMs: 500,
    });
    const healthy = demuxer.arm({
      matcher: (frame) => frame.data[0] === 0xd2,
      timeoutMs: 500,
    });
    const unsolicited: number[] = [];
    demuxer.onUnsolicited((frame) => unsolicited.push(frame.data[0] ?? -1));

    // First frame triggers faulting matcher -> faulting rejects, healthy still receives it!
    transport.emitInputReport(0x00, new Uint8Array([0xd2, 0x01, 0x50]));
    await expect(faulting.promise).rejects.toThrow("matcher exploded");
    const delivered = await healthy.promise;
    expect(delivered.data[0]).toBe(0xd2);

    // A second faulting waiter with no other matching waiter still delivers frame to unsolicited listeners
    const faulting2 = demuxer.arm({
      matcher: () => {
        throw new Error("second fault");
      },
      timeoutMs: 500,
    });
    transport.emitInputReport(0x00, new Uint8Array([0x61, 0x00, 0x01]));
    await expect(faulting2.promise).rejects.toThrow("second fault");
    expect(unsolicited).toEqual([0x61]);

    demuxer.dispose();
  });

  it("rejects calls on a leaked ExclusiveChannelSession after runExclusive settles (A8)", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
    });

    let leaked: ExclusiveChannelSession | null = null;
    await gate.runExclusive(async (session) => {
      leaked = session;
      await session.sendNoReply({
        reportType: "output",
        payload: new Uint8Array([0x51, 0x00]),
      });
    });

    expect(leaked).not.toBeNull();
    const captured = leaked as unknown as ExclusiveChannelSession;
    await expect(
      captured.sendNoReply({
        reportType: "output",
        payload: new Uint8Array([0x51, 0x00]),
      }),
    ).rejects.toThrow(/released/i);
    await expect(
      captured.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0xd2]),
        expectedOpcode: 0xd2,
        timeoutMs: 100,
      }),
    ).rejects.toThrow(/released/i);
    await expect(captured.receiveFeature()).rejects.toThrow(/released/i);

    expect(transport.sentOutputs).toHaveLength(1);
    demuxer.dispose();
  });

  it("supports session.receiveFeature(reportId?) and updates pacing using monotonic performance.now() (A8)", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 35,
    });

    const payload = new Uint8Array(641);
    payload[0] = 0x83;
    payload[1] = 0x00;
    payload[2] = 0xab;
    transport.enqueueFeatureResponse(payload);

    // Even if Date.now() jumps backward (NTP clock step), pacing must rely on monotonic performance.now()
    const perfSpy = vi.spyOn(performance, "now");
    const dateSpy = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    try {
      const start = performance.now();
      const result = await gate.runExclusive(async (session) => {
        const feat = await session.receiveFeature(0x00);
        // Simulate wall clock stepping backwards by 10 seconds before next command
        dateSpy.mockReturnValue(990_000);
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0x62]),
        });
        return feat;
      });
      const elapsed = performance.now() - start;

      expect(result[0]).toBe(0x83);
      expect(result[2]).toBe(0xab);
      expect(perfSpy).toHaveBeenCalled();
      expect(elapsed).toBeGreaterThanOrEqual(28);
    } finally {
      perfSpy.mockRestore();
      dateSpy.mockRestore();
      demuxer.dispose();
    }
  });
});
