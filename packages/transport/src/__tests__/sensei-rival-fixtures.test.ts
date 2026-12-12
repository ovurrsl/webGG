import { describe, expect, it } from "vitest";
import { createHardwareFixtureTransport } from "../mock-transport.js";
import { HID_USAGE_PAGE, STEELSERIES_VENDOR_ID } from "../types.js";

describe("Sensei Pro & Rival Pro 8K WebHID fixture descriptors", () => {
  it("exposes 0xFFC0 64-byte control layout across Base Station (0x1880), 8K Dongle (0x1882), and USB-C Wired (0x1884)", async () => {
    const base = createHardwareFixtureTransport("sensei-pro-base");
    const dongle = createHardwareFixtureTransport("rival-pro-dongle");
    const wired = createHardwareFixtureTransport("sensei-pro-wired");

    expect(base.getSummary()).toMatchObject({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1880,
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
    });
    expect(dongle.getSummary()).toMatchObject({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1882,
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
    });
    expect(wired.getSummary()).toMatchObject({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1884,
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
    });

    await base.open();
    await base.sendOutput(new Uint8Array([0xc4]));
    expect(base.sentOutputs[0]?.payload).toHaveLength(64);
    expect(base.sentOutputs[0]?.payload[0]).toBe(0xc4);
  });

  it("exposes read-only 0xFFC1 64-byte async event layout on sensei-pro-async", async () => {
    const asyncCh = createHardwareFixtureTransport("sensei-pro-async");
    expect(asyncCh.getSummary()).toMatchObject({
      productId: 0x1880,
      channel: "asyncEvent",
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });
    await asyncCh.open();
    await expect(asyncCh.sendOutput(new Uint8Array([0x12]))).rejects.toThrow();
  });
});
