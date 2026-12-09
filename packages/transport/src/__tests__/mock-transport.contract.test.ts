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

  it("validates receiveFeature(reportId?) and filters emitInputReport by configured input reportId (A7)", async () => {
    const nova = createHardwareFixtureTransport("nova-pro-base");
    await nova.open();
    nova.enqueueFeatureResponse(new Uint8Array([0xb0, 0x01]));

    await expect(nova.receiveFeature(0x07)).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
    });

    const validFeature = await nova.receiveFeature(0x06);
    expect(validFeature.byteLength).toBe(1023);
    expect(validFeature[0]).toBe(0xb0);

    const seen: number[] = [];
    nova.onInputReport((frame) => seen.push(frame.reportId));
    nova.emitInputReport(0x07, new Uint8Array([0xb7, 0x01]));
    nova.emitInputReport(0x06, new Uint8Array([0xb0, 0x01]));
    expect(seen).toEqual([0x06]);
  });

  it("exposes verified live hardware fixtures for Arena 9, QcK Prism XL, and Nova Pro Sync (A7)", () => {
    const arenaBase = createHardwareFixtureTransport("arena-9-base").getSummary();
    expect(arenaBase.productId).toBe(0x1a05);
    expect(arenaBase.usagePage).toBe(0xffc0);
    expect(arenaBase.channel).toBe("control");
    expect(arenaBase.input).toEqual({ reportId: 0x06, byteLength: 63 });
    expect(arenaBase.output).toEqual({ reportId: 0x06, byteLength: 63 });
    expect(arenaBase.feature).toEqual({ reportId: 0x06, byteLength: 520 });

    const arenaSync = createHardwareFixtureTransport("arena-9-sync").getSummary();
    expect(arenaSync.productId).toBe(0x1a05);
    expect(arenaSync.usagePage).toBe(0xff00);
    expect(arenaSync.channel).toBe("novaSync");
    expect(arenaSync.input).toEqual({ reportId: 0x07, byteLength: 63 });
    expect(arenaSync.output).toEqual({ reportId: 0x07, byteLength: 63 });
    expect(arenaSync.feature).toBeNull();

    const qck = createHardwareFixtureTransport("qck-prism-xl").getSummary();
    expect(qck.productId).toBe(0x150d);
    expect(qck.usagePage).toBe(0xffc0);
    expect(qck.channel).toBe("control");
    expect(qck.input).toEqual({ reportId: 0x00, byteLength: 64 });
    expect(qck.output).toEqual({ reportId: 0x00, byteLength: 64 });
    expect(qck.feature).toEqual({ reportId: 0x00, byteLength: 524 });

    const novaSync = createHardwareFixtureTransport("nova-pro-sync").getSummary();
    expect(novaSync.productId).toBe(0x12e0);
    expect(novaSync.usagePage).toBe(0xff00);
    expect(novaSync.channel).toBe("novaSync");
    expect(novaSync.input).toEqual({ reportId: 0x07, byteLength: 63 });
    expect(novaSync.output).toEqual({ reportId: 0x07, byteLength: 63 });
    expect(novaSync.feature).toEqual({ reportId: 0x07, byteLength: 63 });
  });
});
