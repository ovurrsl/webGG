import { describe, expect, it } from "vitest";
import { SafetyFirewall, SafetyViolationError } from "../safety/safety-firewall.js";

describe("SafetyFirewall per-family & multi-byte flash policy", () => {
  const firewall = new SafetyFirewall();

  it("blocks global bootloader PID 0x12E1 unconditionally", () => {
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e1,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0xb0]),
      }),
    ).toThrow(SafetyViolationError);
  });

  it("blocks factory reset 0x91/0xD1 on Aerox 3 Gen 2 without blocking unrelated device families", () => {
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x91]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xd1]),
      }),
    ).toThrow(SafetyViolationError);

    // Valid read/write opcodes on Aerox 3 Gen 2 pass
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xd2]),
      }),
    ).not.toThrow();
  });

  it("blocks device reset 0x41/0x01 and invalid (namespace, fileId) flash targets on Apex Pro Gen 3", () => {
    // Hard-deny reset opcodes
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x41]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x01]),
      }),
    ).toThrow(SafetyViolationError);

    // CRITICAL Review Focus #2: hex 0x12 (18) instead of decimal 10+slot (0x0C = 12) MUST be rejected!
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x01, 0x12, 0x00, 0x02]),
      }),
    ).toThrow(SafetyViolationError);

    // Out-of-range namespace (e.g. ns 0x00 or ns 0x02 firmware/bootloader area) MUST be rejected!
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x42, 0x02, 0x01]),
      }),
    ).toThrow(SafetyViolationError);

    // Valid receiver slot 2 (ns 1, decimal 12 = 0x0C, blockLen=512, offset=0) and direct keyboard slot 5 PASS!
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x01, 0x0c, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00]),
      }),
    ).not.toThrow();

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x02, 0x03, 0x05]),
      }),
    ).not.toThrow();
  });

  it("blocks Sonar hijack commands 0x8D 0x01 and 0x49 0x01 on Arctis Nova Pro while allowing 0xB0 status and safe shutdown", () => {
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x8d, 0x01]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x49, 0x01]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0xb0]),
      }),
    ).not.toThrow();

    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x49, 0x00]),
      }),
    ).not.toThrow();
  });

  it("blocks unapproved writes to unregistered or Wave 3 future PIDs unless explicitly read-only", () => {
    expect(() =>
      firewall.assertAllowed({
        productId: 0x9999,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x2d]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x21]),
      }),
    ).toThrow(SafetyViolationError);
  });
});
