import { describe, expect, it, vi } from "vitest";
import { HID_USAGE_PAGE, HID_USAGE_VENDOR_DEFAULT, STEELSERIES_VENDOR_ID } from "../types.js";
import { requestSteelSeriesDevice } from "../webhid-transport.js";

describe("requestSteelSeriesDevice companion channel filters", () => {
  it("includes 0xFFC0, 0xFFC1, and 0xFF00 companion filters for control by default", async () => {
    const requestDevice = vi.fn(async (_opts: HIDDeviceRequestOptions) => []);
    const origNav = globalThis.navigator;
    vi.stubGlobal("navigator", { hid: { requestDevice } });
    try {
      await requestSteelSeriesDevice("control");
      expect(requestDevice).toHaveBeenCalledWith({
        filters: [
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.CONTROL,
            usage: HID_USAGE_VENDOR_DEFAULT,
          },
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
            usage: HID_USAGE_VENDOR_DEFAULT,
          },
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.NOVA_SYNC,
          },
        ],
      });

      await requestSteelSeriesDevice("control", 0x1890);
      expect(requestDevice).toHaveBeenLastCalledWith({
        filters: [
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.CONTROL,
            usage: HID_USAGE_VENDOR_DEFAULT,
            productId: 0x1890,
          },
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
            usage: HID_USAGE_VENDOR_DEFAULT,
            productId: 0x1890,
          },
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.NOVA_SYNC,
            productId: 0x1890,
          },
        ],
      });
    } finally {
      vi.stubGlobal("navigator", origNav);
    }
  });

  it("can disable companion filters or request single secondary channels", async () => {
    const requestDevice = vi.fn(async (_opts: HIDDeviceRequestOptions) => []);
    const origNav = globalThis.navigator;
    vi.stubGlobal("navigator", { hid: { requestDevice } });
    try {
      await requestSteelSeriesDevice("control", 0x1644, { includeCompanionChannels: false });
      expect(requestDevice).toHaveBeenCalledWith({
        filters: [
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.CONTROL,
            usage: HID_USAGE_VENDOR_DEFAULT,
            productId: 0x1644,
          },
        ],
      });

      await requestSteelSeriesDevice("asyncEvent");
      expect(requestDevice).toHaveBeenLastCalledWith({
        filters: [
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
            usage: HID_USAGE_VENDOR_DEFAULT,
          },
        ],
      });

      await requestSteelSeriesDevice("novaSync", 0x12e0);
      expect(requestDevice).toHaveBeenLastCalledWith({
        filters: [
          {
            vendorId: STEELSERIES_VENDOR_ID,
            usagePage: HID_USAGE_PAGE.NOVA_SYNC,
            productId: 0x12e0,
          },
        ],
      });
    } finally {
      vi.stubGlobal("navigator", origNav);
    }
  });
});
