import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import { LogicalDeviceManager } from "../registry/logical-device.js";
import { SafetyFirewall, SafetyViolationError } from "../safety/safety-firewall.js";
import { ChannelGate } from "../transport/channel-gate.js";
import { classifyBatteryReply, PacketDemuxer } from "../transport/packet-demuxer.js";

describe("Review Fixes: SafetyFirewall bounds, ChannelGate ordering, Sleep NACK, LogicalDevice overwrite", () => {
  it("enforces reportType, non-Nova reportId, Aerox 3 Gen 2 DPI/polling bounds and Gen 3 flash block bounds (#7)", () => {
    const fw = new SafetyFirewall();

    // Wrong reportType: 0x42 erase MUST be output, not feature
    expect(() =>
      fw.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x42, 0x03, 0x05]),
      }),
    ).toThrow(SafetyViolationError);

    // Non-zero reportId on Aerox 3 Gen 2 MUST fail
    expect(() =>
      fw.assertAllowed({
        productId: 0x1890,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0xd2]),
      }),
    ).toThrow(SafetyViolationError);

    // Out-of-bounds DPI (30000 > 26000) on Aerox 3 Gen 2 MUST fail
    const badDpi = new Uint8Array(28);
    badDpi[0] = 0x6d;
    badDpi[1] = 5;
    badDpi[2] = 0;
    new DataView(badDpi.buffer).setUint16(3, 30000, true);
    expect(() =>
      fw.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: badDpi,
      }),
    ).toThrow(SafetyViolationError);

    // Wired polling > 1000 Hz (wiredRate = 0x00 = 4000 Hz) MUST fail
    expect(() =>
      fw.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x6b, 0x00, 0x00]),
      }),
    ).toThrow(SafetyViolationError);

    // Truncated 0x83 flash read (<9 bytes) or bad blockSize MUST fail
    expect(() =>
      fw.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x01, 0x0c, 0x00, 0x02]),
      }),
    ).toThrow(SafetyViolationError);
  });

  it("checks SafetyFirewall BEFORE transmitting 0x62 RGB release and auto-tracks 0x61/0x62 state (#3)", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();
    const demuxer = new PacketDemuxer(transport);
    const gate = new ChannelGate(transport, demuxer, new SafetyFirewall(), {
      minIntervalMs: 0,
      rgbReleaseOpcode: 0x62,
    });

    // Mark active and attempt blocked command 0x41 -> must throw WITHOUT sending 0x62!
    gate.markTemporaryRgbActive();
    await expect(
      gate.sendNoReply({
        reportType: "output",
        payload: new Uint8Array([0x41]),
      }),
    ).rejects.toThrow(SafetyViolationError);
    expect(transport.sentOutputs).toHaveLength(0);

    // Explicit 0x62 clears temporaryRgbActive so next command does NOT send duplicate 0x62
    await gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x62]),
    });
    expect(transport.sentOutputs).toHaveLength(1);

    // Sending temporary RGB 0x61 MUST auto-mark temporaryRgbActive so next command emits 0x62 automatically
    await gate.sendNoReply({
      reportType: "feature",
      payload: new Uint8Array([0x61, 0x01, 0x04, 0xff, 0x00, 0x00]),
    });

    transport.setAutoResponder((report, emit) => {
      if (report.payload[0] === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
    });
    await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0xbc]),
      expectedOpcode: 0xbc,
      timeoutMs: 500,
    });
    // Expected outputs: [explicit 0x62, auto-released 0x62 after 0x61, 0xBC]
    expect(transport.sentOutputs.map((r) => r.payload[0])).toEqual([0x62, 0x62, 0xbc]);
    demuxer.dispose();
  });

  it("never clamps 0xFF or >100 battery bytes to 100% on Aerox 3 Gen 2 or Aerox 5 (#4)", () => {
    expect(classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0x00, 0xff]))).toEqual({
      kind: "sleeping",
    });
    expect(classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0x01, 0xe5])).kind).toBe(
      "invalid",
    );
    expect(classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0x01, 0x7f])).kind).toBe(
      "invalid",
    );
    expect(classifyBatteryReply("mouse-aerox3-gen2", new Uint8Array([0x00, 0xc8]))).toEqual({
      kind: "ok",
      percent: 72,
      rawStatus: 0x00,
      isCharging: true,
    });
    expect(classifyBatteryReply("mouse-aerox5-wireless", new Uint8Array([0x40, 0xff]))).toEqual({
      kind: "sleeping",
    });
    expect(classifyBatteryReply("mouse-aerox5-wireless", new Uint8Array([0xd2, 0x7f])).kind).toBe(
      "invalid",
    );
  });

  it("cleans up stale transport ID when LogicalDeviceManager replaces same (logicalId, mode) (#2)", () => {
    const manager = new LogicalDeviceManager();
    const first = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    const second = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    // Give second a distinct ID
    const secondWithId = Object.assign(Object.create(Object.getPrototypeOf(second)), second, {
      id: "mock:1038:1890:control:second",
    });

    manager.attachTransport(first);
    manager.attachTransport(secondWithId);
    // Detaching the replaced stale transport ID must NOT remove the active second transport
    manager.detachTransport(first.id);

    const list = manager.listLogicalDevices();
    expect(list).toHaveLength(1);
    expect(list[0]?.activeTransport.id).toBe("mock:1038:1890:control:second");
  });
});
