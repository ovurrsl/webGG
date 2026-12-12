import {
  createDualSenseBluetoothMock,
  createDualSenseEdgeUsbMock,
  createDualSenseUsbMock,
  DUALSENSE_EDGE_PRODUCT_ID,
  DUALSENSE_PRODUCT_ID,
  SONY_VENDOR_ID,
} from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  ChannelGate,
  computeCrc32Ieee,
  computeSeededCrc32Ieee,
  DEFAULT_FEATURE_FLAGS,
  LogicalDeviceManager,
  PacketDemuxer,
  resolveDeviceByPid,
  SafetyFirewall,
  SafetyViolationError,
  translate,
} from "../index.js";

describe("DualSense core catalog, CRC-32, firewall, and channel gate", () => {
  it("resolves PID 0x0CE6 dynamically into wired (USB) vs wireless (Bluetooth)", () => {
    const usb = createDualSenseUsbMock();
    const bt = createDualSenseBluetoothMock();

    const usbMatch = resolveDeviceByPid(DUALSENSE_PRODUCT_ID, usb.getSummary());
    const btMatch = resolveDeviceByPid(DUALSENSE_PRODUCT_ID, bt.getSummary());

    expect(usbMatch?.entry.family).toBe("controller-dualsense");
    expect(usbMatch?.entry.vendor).toBe("sony");
    expect(usbMatch?.mode).toBe("wired");
    expect(btMatch?.entry.family).toBe("controller-dualsense");
    expect(btMatch?.mode).toBe("wireless");

    const edge = createDualSenseEdgeUsbMock();
    const edgeMatch = resolveDeviceByPid(DUALSENSE_EDGE_PRODUCT_ID, edge.getSummary());
    expect(edgeMatch?.entry.family).toBe("controller-dualsense");
    expect(edgeMatch?.mode).toBe("wired");

    const manager = new LogicalDeviceManager();
    const snapUsb = manager.attachTransport(usb);
    expect(snapUsb.logicalId).toBe("controller-dualsense");
    expect(snapUsb.activeMode).toBe("wired");

    const snapBoth = manager.attachTransport(bt);
    expect(snapBoth.availableModes).toEqual(["wired", "wireless"]);
  });

  it("computes seeded IEEE CRC-32 identically to prepended seed bytes", () => {
    const body = new Uint8Array(73);
    body[0] = 0x10;
    body[1] = 0x10;
    body[2] = 0x0f;
    body[4] = 0x40;

    const combined = new Uint8Array(75);
    combined[0] = 0xa2;
    combined[1] = 0x31;
    combined.set(body, 2);

    expect(computeSeededCrc32Ieee([0xa2, 0x31], body)).toBe(computeCrc32Ieee(combined));
  });

  it("keeps DualSense NVS calibration locked by default and blocks destructive opcodes", () => {
    expect(DEFAULT_FEATURE_FLAGS.dualsenseNvsCalibration).toBe(false);

    const fw = new SafetyFirewall();
    expect(fw.isDualSenseNvsWriteUnlocked()).toBe(false);

    // Normal USB output allowed
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x02,
        reportType: "output",
        payload: new Uint8Array(47),
      }),
    ).not.toThrow();

    // Debug Adaptive Trigger opcode 0xFD blocked on USB & BT
    const debugTrigger = new Uint8Array(47);
    debugTrigger[0] = 0x04; // enable R2 trigger flag
    debugTrigger[10] = 0xfd; // debug mode
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x02,
        reportType: "output",
        payload: debugTrigger,
      }),
    ).toThrowError(SafetyViolationError);

    // Factory reset [1, 1] permanently blocked
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x80,
        reportType: "feature",
        payload: new Uint8Array([0x01, 0x01]),
      }),
    ).toThrowError(SafetyViolationError);

    // Firmware/DFU reports blocked
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0xf0,
        reportType: "feature",
        payload: new Uint8Array([0x01]),
      }),
    ).toThrowError(SafetyViolationError);

    // Read-only NVS status query allowed without opt-in
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x80,
        reportType: "feature",
        payload: new Uint8Array([0x03, 0x03]),
      }),
    ).not.toThrow();

    // NVS Unlock rejected while locked
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x80,
        reportType: "feature",
        payload: new Uint8Array([0x03, 0x02, 101, 50, 64, 12]),
      }),
    ).toThrowError(/locked/i);

    // NVS Unlock rejected over Bluetooth even when unlocked
    fw.setDualSenseNvsWriteUnlocked(true);
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wireless",
        reportId: 0x80,
        reportType: "feature",
        payload: new Uint8Array([0x03, 0x02, 101, 50, 64, 12]),
      }),
    ).toThrowError(/Bluetooth/i);

    // USB NVS Unlock + Stick center calibration + Lock succeed when unlocked
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x80,
        reportType: "feature",
        payload: new Uint8Array([0x03, 0x02, 101, 50, 64, 12]),
      }),
    ).not.toThrow();

    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x82,
        reportType: "feature",
        payload: new Uint8Array([0x01, 0x01, 0x01]),
      }),
    ).not.toThrow();

    // BT 0x08 Power-Off [0x02, 0..0] allowed on wireless, rejected on USB & link-key [0x01]
    const btOff = new Uint8Array(46);
    btOff[0] = 0x02;
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wireless",
        reportId: 0x08,
        reportType: "feature",
        payload: btOff,
      }),
    ).not.toThrow();

    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x08,
        reportType: "feature",
        payload: btOff,
      }),
    ).toThrowError(SafetyViolationError);

    const badLinkKey = new Uint8Array(46);
    badLinkKey[0] = 0x01;
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wireless",
        reportId: 0x08,
        reportType: "feature",
        payload: badLinkKey,
      }),
    ).toThrowError(SafetyViolationError);

    // BT 0x32 141-byte haptic frame allowed on wireless
    expect(() =>
      fw.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_PRODUCT_ID,
        connectionMode: "wireless",
        reportId: 0x32,
        reportType: "output",
        payload: new Uint8Array(141),
      }),
    ).not.toThrow();
  });

  it("routes multi-report DualSense feature and output commands through ChannelGate", async () => {
    const usb = createDualSenseUsbMock();
    await usb.open();
    const demuxer = new PacketDemuxer(usb);
    const firewall = new SafetyFirewall();
    const gate = new ChannelGate(usb, demuxer, firewall, { minIntervalMs: 0 });

    await gate.sendNoReply({
      reportType: "feature",
      reportId: 0x80,
      payload: new Uint8Array([0x03, 0x03]),
    });
    const reply = await gate.receiveFeature(0x81);
    expect(reply[0]).toBe(0x81);
    expect(reply[4]).toBe(0x01);

    await gate.sendNoReply({
      reportType: "output",
      reportId: 0x02,
      payload: new Uint8Array(47),
    });
    expect(usb.sentOutputs[0]?.reportId).toBe(0x02);
    expect(translate("en", "web.dsTabTriggers")).toBe("Adaptive Triggers");
    expect(translate("tr", "web.dsTabTriggers")).toBe("Uyarlanabilir Tetikler");
    expect(translate("en", "web.dsPollingTitle")).toContain("Polling Rate");

    expect(() =>
      firewall.assertAllowed({
        vendorId: SONY_VENDOR_ID,
        productId: DUALSENSE_EDGE_PRODUCT_ID,
        connectionMode: "wired",
        reportId: 0x02,
        reportType: "output",
        payload: new Uint8Array(47),
      }),
    ).not.toThrow();

    demuxer.dispose();
    await usb.close();
  });
});
