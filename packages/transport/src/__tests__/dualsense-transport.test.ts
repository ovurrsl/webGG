import { describe, expect, it } from "vitest";
import {
  createDualSenseBluetoothMock,
  createDualSenseEdgeUsbMock,
  createDualSenseUsbMock,
  DUALSENSE_EDGE_PRODUCT_ID,
  DUALSENSE_PRODUCT_ID,
  detectBestChannelKind,
  detectDualSenseTransportFromSummary,
  detectDualSenseTransportKind,
  HID_USAGE_GAMEPAD,
  HID_USAGE_PAGE,
  isDualSenseProductId,
  listAvailableChannels,
  resolveChannelLayout,
  SONY_VENDOR_ID,
} from "../index.js";

function makeDualSenseCollections(mode: "usb" | "bluetooth"): HIDCollectionInfo[] {
  const report = (reportId: number, bytes: number): HIDReportInfo => ({
    reportId,
    items: [{ reportSize: 8, reportCount: bytes } as HIDReportItem],
  });

  return [
    {
      usagePage: HID_USAGE_PAGE.GENERIC_DESKTOP,
      usage: HID_USAGE_GAMEPAD,
      type: 1,
      children: [],
      inputReports: mode === "usb" ? [report(0x01, 63)] : [report(0x01, 9), report(0x31, 77)],
      outputReports: mode === "usb" ? [report(0x02, 47)] : [report(0x31, 77)],
      featureReports: [
        report(0x05, 40),
        report(0x09, 19),
        report(0x20, 63),
        report(0x80, 63),
        report(0x81, 63),
      ],
    },
  ];
}

describe("DualSense WebHID transport & descriptor support", () => {
  it("resolves gamepad channel layout on USB and Bluetooth collections", () => {
    const usbCols = makeDualSenseCollections("usb");
    const btCols = makeDualSenseCollections("bluetooth");

    expect(detectBestChannelKind(usbCols)).toBe("gamepad");
    expect(listAvailableChannels(usbCols)).toEqual(["gamepad"]);

    const usbLayout = resolveChannelLayout(usbCols, "gamepad");
    expect(usbLayout?.channel).toBe("gamepad");
    expect(usbLayout?.input).toEqual({ reportId: 0x01, byteLength: 63 });
    expect(usbLayout?.output).toEqual({ reportId: 0x02, byteLength: 47 });
    expect(detectDualSenseTransportKind(usbCols)).toBe("usb");

    const btLayout = resolveChannelLayout(btCols, "gamepad");
    expect(btLayout?.channel).toBe("gamepad");
    expect(btLayout?.input).toEqual({ reportId: 0x31, byteLength: 77 });
    expect(btLayout?.output).toEqual({ reportId: 0x31, byteLength: 77 });
    expect(detectDualSenseTransportKind(btCols)).toBe("bluetooth");
  });

  it("distinguishes USB vs Bluetooth mock fixtures from DescriptorSummary", async () => {
    const usb = createDualSenseUsbMock();
    const bt = createDualSenseBluetoothMock();

    expect(usb.getSummary().vendorId).toBe(SONY_VENDOR_ID);
    expect(usb.getSummary().productId).toBe(DUALSENSE_PRODUCT_ID);
    expect(detectDualSenseTransportFromSummary(usb.getSummary())).toBe("usb");
    expect(detectDualSenseTransportFromSummary(bt.getSummary())).toBe("bluetooth");

    await usb.open();
    const fw = await usb.receiveFeature(0x20);
    expect(fw[0]).toBe(0x20);
    expect(fw.byteLength).toBe(64);

    const btMac = await usb.receiveFeature(0x09);
    expect(btMac[0]).toBe(0x09);
    expect(btMac.slice(1, 7)).toEqual(new Uint8Array([0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10]));

    await usb.sendOutput(new Uint8Array([0x03, 0x03]), 0x02);
    expect(usb.sentOutputs[0]?.reportId).toBe(0x02);
    expect(usb.sentOutputs[0]?.payload.byteLength).toBe(47);

    await usb.sendFeature(new Uint8Array([0x03, 0x03]), 0x80);
    const nvsStatus = await usb.receiveFeature(0x81);
    expect(nvsStatus.slice(0, 5)).toEqual(new Uint8Array([0x81, 0x03, 0x03, 0x02, 0x01]));
    await usb.close();
  });

  it("supports Bluetooth 0x31 77-byte output and NVS status responder", async () => {
    const bt = createDualSenseBluetoothMock();
    await bt.open();

    await bt.sendOutput(new Uint8Array(77), 0x31);
    expect(bt.sentOutputs[0]?.reportId).toBe(0x31);
    expect(bt.sentOutputs[0]?.payload.byteLength).toBe(77);

    await bt.sendFeature(new Uint8Array([0x03, 0x02, 101, 50, 64, 12]), 0x80);
    const unlocked = await bt.receiveFeature(0x81);
    expect(unlocked.slice(0, 5)).toEqual(new Uint8Array([0x81, 0x03, 0x02, 0x02, 0x00]));

    await bt.sendFeature(new Uint8Array([0x03, 0x03]), 0x80);
    const status = await bt.receiveFeature(0x81);
    expect(status[4]).toBe(0x00);

    await bt.close();
  });

  it("supports DualSense Edge PID 0x0DF2 mock & product ID predicate", async () => {
    expect(isDualSenseProductId(DUALSENSE_PRODUCT_ID)).toBe(true);
    expect(isDualSenseProductId(DUALSENSE_EDGE_PRODUCT_ID)).toBe(true);
    expect(isDualSenseProductId(0x1890)).toBe(false);

    const edge = createDualSenseEdgeUsbMock();
    expect(edge.getSummary().productId).toBe(DUALSENSE_EDGE_PRODUCT_ID);
    expect(edge.getSummary().productName).toContain("DualSense Edge");
    expect(detectDualSenseTransportFromSummary(edge.getSummary())).toBe("usb");
  });
});
