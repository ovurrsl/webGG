import { describe, expect, it } from "vitest";
import { createHardwareFixtureTransport, MockTransport } from "../mock-transport.js";
import { TransportError } from "../types.js";

describe("MockTransport ITransport contract", () => {
  it("pads outgoing output and feature reports to exact descriptor length and records them", async () => {
    const transport = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    await transport.open();

    await transport.sendOutput(new Uint8Array([0xbc]));
    await transport.sendFeature(new Uint8Array([0x83, 0x01, 0x0c, 0x00, 0x02]));

    expect(transport.sentOutputs).toHaveLength(1);
    expect(transport.sentOutputs[0]?.reportId).toBe(0x00);
    expect(transport.sentOutputs[0]?.payload.length).toBe(64);
    expect(transport.sentOutputs[0]?.payload[0]).toBe(0xbc);

    expect(transport.sentFeatures).toHaveLength(1);
    expect(transport.sentFeatures[0]?.reportId).toBe(0x00);
    expect(transport.sentFeatures[0]?.payload.length).toBe(641);
    expect(transport.sentFeatures[0]?.payload[2]).toBe(0x0c);
  });

  it("enforces Nova Pro ReportID 0x06 and 63-byte output payload without prepending ReportID", async () => {
    const transport = createHardwareFixtureTransport("nova-pro-base");
    await transport.open();

    await transport.sendOutput(new Uint8Array([0xb0]));
    expect(transport.sentOutputs[0]?.reportId).toBe(0x06);
    expect(transport.sentOutputs[0]?.payload.length).toBe(63);
    expect(transport.sentOutputs[0]?.payload[0]).toBe(0xb0);

    // Passing 64 bytes (as if 0x06 were mistakenly prepended) must fail loudly!
    await expect(transport.sendOutput(new Uint8Array(64))).rejects.toThrow(TransportError);
  });

  it("delivers queued input and feature responses and supports unsubscribe", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await transport.open();

    const received: Uint8Array[] = [];
    const unsubscribe = transport.onInputReport((frame) => {
      received.push(frame.data);
    });

    transport.emitInputReport(0x00, new Uint8Array([0xd2, 0x00, 0x55]));
    expect(received).toHaveLength(1);
    expect(received[0]?.[2]).toBe(0x55);

    unsubscribe();
    transport.emitInputReport(0x00, new Uint8Array([0xd2, 0x00, 0x54]));
    expect(received).toHaveLength(1);

    transport.enqueueFeatureResponse(new Uint8Array([0x83, 0x00, 0xaa, 0xbb]));
    const feat = await transport.receiveFeature();
    expect(feat.length).toBe(512);
    expect(feat[0]).toBe(0x83);
    expect(feat[2]).toBe(0xaa);
  });

  it("throws when sending on a closed transport or read-only asyncEvent channel", async () => {
    const transport = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    await expect(transport.sendOutput(new Uint8Array([0xd2]))).rejects.toThrow(TransportError);

    const asyncOnly = new MockTransport({
      vendorId: 0x1038,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2 (Async)",
      channel: "asyncEvent",
      usagePage: 0xffc1,
      usage: 0x0001,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });
    await asyncOnly.open();
    await expect(asyncOnly.sendOutput(new Uint8Array([0xd2]))).rejects.toThrow(TransportError);
  });
});
