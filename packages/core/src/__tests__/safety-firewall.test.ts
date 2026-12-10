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

  it("allows QcK Prism 0x0E feature (28..524 B) and 0x0D output while blocking 0x150E bootloader", () => {
    const firewall = new SafetyFirewall();
    const feat524 = new Uint8Array(524);
    feat524[0] = 0x0e;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x00,
        reportType: "feature",
        payload: feat524,
      }),
    ).not.toThrow();

    const out64 = new Uint8Array(64);
    out64[0] = 0x0d;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x00,
        reportType: "output",
        payload: out64,
      }),
    ).not.toThrow();

    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x01,
        reportType: "feature",
        payload: feat524,
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x150e,
        reportId: 0x00,
        reportType: "feature",
        payload: feat524,
      }),
    ).toThrow(SafetyViolationError);
  });

  it("enforces wired-vs-wireless PID opcode mode strictly on Aerox 3 Gen 2 and Aerox 5 (A1)", () => {
    const validWiredDpi = new Uint8Array(28);
    validWiredDpi[0] = 0x2d;
    validWiredDpi[1] = 5;
    validWiredDpi[2] = 0;
    const wiredView = new DataView(validWiredDpi.buffer);
    for (let i = 0; i < 5; i++) {
      wiredView.setUint16(3 + i * 5, 800, true);
      wiredView.setUint16(5 + i * 5, 800, true);
    }

    const validWirelessDpi = validWiredDpi.slice();
    validWirelessDpi[0] = 0x6d;

    // Reject wireless opcodes on wired Aerox 3 (0x1892)
    for (const payload of [
      new Uint8Array([0xd0, 0x00]),
      validWirelessDpi,
      new Uint8Array([0x51, 0x00]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x1892,
          reportId: 0x00,
          reportType: "output",
          payload,
        }),
      ).toThrow(SafetyViolationError);
    }

    // Reject wired opcodes on wireless Aerox 3 dongle (0x1890)
    for (const payload of [
      new Uint8Array([0x90, 0x00]),
      validWiredDpi,
      new Uint8Array([0x11, 0x00]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x1890,
          reportId: 0x00,
          reportType: "output",
          payload,
        }),
      ).toThrow(SafetyViolationError);
    }

    // Accept mode-matched opcodes on Aerox 3
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x00,
        reportType: "output",
        payload: validWiredDpi,
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: validWirelessDpi,
      }),
    ).not.toThrow();

    // Aerox 5: reject wireless opcodes on wired 0x1854 and wired opcodes on wireless 0x1852
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1854,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xd2]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1852,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x92]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1854,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x92]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1852,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xd2]),
      }),
    ).not.toThrow();
  });

  it("allows Aerox 3 Gen 2 read-only DPI readback probe 0xAD (wired) / 0xED (wireless) with strict mode separation", () => {
    // Allow wired 0xAD on 0x1892 and wireless 0xED on 0x1890 (output, ReportID 0x00)
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xad]),
      }),
    ).not.toThrow();

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xed]),
      }),
    ).not.toThrow();

    // Strict mode separation: reject wireless 0xED on wired 0x1892 and wired 0xAD on wireless 0x1890
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xed]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xad]),
      }),
    ).toThrow(SafetyViolationError);

    // Reject wrong report type or report ID
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0xed]),
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0xad]),
      }),
    ).toThrow(SafetyViolationError);
  });

  it("enforces exact Gen 3 (mode, opcode, namespace, fileId) binding on 0x1644 vs 0x1646 (A1)", () => {
    const makeBlock0Write = (
      opcode: number,
      ns: number,
      fileId: number,
      schema = 19,
      len = 521,
    ) => {
      const buf = new Uint8Array(len);
      buf[0] = opcode;
      buf[1] = ns;
      buf[2] = fileId;
      const view = new DataView(buf.buffer);
      view.setUint16(3, 512, true);
      view.setUint32(5, 0, true);
      view.setUint32(13, schema, true);
      return buf;
    };

    // Wireless 0x1644: 0x42/0x43 MUST target (ns=0x03, 1..5), NEVER ns=0x01
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x42, 0x01, 0x0c]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x43, 0x01, 0x0c),
      }),
    ).toThrow(SafetyViolationError);

    // Wireless 0x1644: 0x02/0x03/0x83 MUST target (ns=0x01, 11..15), NEVER ns=0x03
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x02, 0x03, 0x02]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x03, 0x03, 0x02),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x03, 0x02, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00]),
      }),
    ).toThrow(SafetyViolationError);

    // Wired 0x1646: reject ns=0x01 and reject wireless-only opcodes 0x42/0x43/0xBC/0xE6/0xD2
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x02, 0x01, 0x0c]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x01, 0x0c, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x42, 0x03, 0x05]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0xbc]),
      }),
    ).toThrow(SafetyViolationError);

    // Valid pairs PASS
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x42, 0x03, 0x05]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x02, 0x01, 0x0f]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "feature",
        payload: new Uint8Array([0x83, 0x03, 0x05, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00]),
      }),
    ).not.toThrow();
  });

  it("enforces Gen 3 flash write payload.byteLength <= 641 and block-0 Schema 19 header guard (A1)", () => {
    const makeBlock0Write = (
      opcode: number,
      ns: number,
      fileId: number,
      schema: number,
      len = 521,
    ) => {
      const buf = new Uint8Array(len);
      buf[0] = opcode;
      buf[1] = ns;
      buf[2] = fileId;
      const view = new DataView(buf.buffer);
      view.setUint16(3, 512, true);
      view.setUint32(5, 0, true);
      view.setUint32(13, schema, true);
      return buf;
    };

    // Wrong schema (8 instead of 19) at offset 0 MUST be rejected for both 0x43 and 0x03
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x43, 0x03, 0x05, 8),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x03, 0x03, 0x05, 0),
      }),
    ).toThrow(SafetyViolationError);

    // Payload exceeding 641 bytes MUST be rejected
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x43, 0x03, 0x05, 19, 642),
      }),
    ).toThrow(SafetyViolationError);

    // Valid block-0 with schema=19 and length <= 641 PASSES
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x43, 0x03, 0x05, 19, 521),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x03, 0x01, 0x0f, 19, 641),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1646,
        reportId: 0x00,
        reportType: "feature",
        payload: makeBlock0Write(0x03, 0x03, 0x05, 19, 521),
      }),
    ).not.toThrow();

    // Subsequent block (offset = 512) does not enforce schema=19 at bytes 13..16
    const block1 = makeBlock0Write(0x43, 0x03, 0x05, 0, 521);
    new DataView(block1.buffer).setUint32(5, 512, true);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1644,
        reportId: 0x00,
        reportType: "feature",
        payload: block1,
      }),
    ).not.toThrow();
  });

  it("allows 1..5 DPI stages with zero-padded trailing slots on Aerox 3 Gen 2 and rejects invalid counts", () => {
    const dpi2 = new Uint8Array(28);
    dpi2[0] = 0x6d;
    dpi2[1] = 2;
    dpi2[2] = 1;
    const view = new DataView(dpi2.buffer);
    view.setUint16(3, 800, true);
    view.setUint16(5, 800, true);
    view.setUint16(8, 1600, true);
    view.setUint16(10, 1600, true);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: dpi2,
      }),
    ).not.toThrow();

    // activeIdx >= count must fail
    const badIdx = dpi2.slice();
    badIdx[2] = 2;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: badIdx,
      }),
    ).toThrow(SafetyViolationError);

    // count = 0 or count = 6 must fail
    const badCount0 = dpi2.slice();
    badCount0[1] = 0;
    badCount0[2] = 0;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: badCount0,
      }),
    ).toThrow(SafetyViolationError);
  });

  it("enforces Nova Pro 0x93 feature OLED bounds, 0x85 brightness 1..10, and 0x95 restore while keeping 0x8D/0x49 blocked", () => {
    const validStrip = new Uint8Array(517);
    validStrip[0] = 0x93;
    validStrip[1] = 0;
    validStrip[2] = 0;
    validStrip[3] = 64;
    validStrip[4] = 64;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "feature",
        payload: validStrip,
      }),
    ).not.toThrow();

    // Reject 0x93 as output report
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: validStrip,
      }),
    ).toThrow(SafetyViolationError);

    // Reject out-of-bounds width/height/dstX/truncated payload
    const badWidth = validStrip.slice();
    badWidth[3] = 65;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "feature",
        payload: badWidth,
      }),
    ).toThrow(SafetyViolationError);

    const badHeightMult = validStrip.slice();
    badHeightMult[4] = 10;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "feature",
        payload: badHeightMult,
      }),
    ).toThrow(SafetyViolationError);

    const badDstX = validStrip.slice();
    badDstX[1] = 65;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "feature",
        payload: badDstX,
      }),
    ).toThrow(SafetyViolationError);

    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "feature",
        payload: validStrip.slice(0, 516),
      }),
    ).toThrow(SafetyViolationError);

    // Brightness 1..10 allowed; 0 and 11 rejected
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x85, 10]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x85, 0]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x85, 11]),
      }),
    ).toThrow(SafetyViolationError);

    // 0x95 restore to stock UI allowed
    expect(() =>
      firewall.assertAllowed({
        productId: 0x12e0,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x95]),
      }),
    ).not.toThrow();

    // Verified Stage 2B Nova Pro opcodes & bounds: 0x80, 0xB2, 0xB3, 0x89, 0x47, 0x43 (1..2), 0xC1 (0..6), 0x37 (1..10), 0x2E (0..4)
    for (const valid of [
      new Uint8Array([0x80]),
      new Uint8Array([0xb2, 0x01]),
      new Uint8Array([0xb3, 0x02]),
      new Uint8Array([0x89, 0x01]),
      new Uint8Array([0x83, 0x05]),
      new Uint8Array([0x09, 0x00]),
      new Uint8Array([0x47, 100, 0, 50, 75]),
      new Uint8Array([0x43, 0x01]),
      new Uint8Array([0x43, 0x02]),
      new Uint8Array([0xc1, 0x06]),
      new Uint8Array([0x37, 0x0a]),
      new Uint8Array([0x2e, 0x05]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x12e0,
          reportId: 0x06,
          reportType: "output",
          payload: valid,
        }),
      ).not.toThrow();
    }

    for (const invalid of [
      new Uint8Array([0xb2, 0x02]),
      new Uint8Array([0xb3, 0x03]),
      new Uint8Array([0x89, 0x02]),
      new Uint8Array([0x83, 0x0b]),
      new Uint8Array([0x47, 101, 0, 50, 50]),
      new Uint8Array([0x47, 50, 50]),
      new Uint8Array([0x43, 0x00]),
      new Uint8Array([0xc1, 0x07]),
      new Uint8Array([0x37, 0x00]),
      new Uint8Array([0x37, 0x0b]),
      new Uint8Array([0x2e, 0x06]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x12e0,
          reportId: 0x06,
          reportType: "output",
          payload: invalid,
        }),
      ).toThrow(SafetyViolationError);
    }
  });

  it("allows live-verified Arena 9 (0x1A05) ReportID 0x06 output commands, QcK Prism 0x0C brightness, and Aerox 5 0x68/0x28 while blocking 0x1A06 bootloader", () => {
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1a06,
        reportId: 0x06,
        reportType: "output",
        payload: new Uint8Array([0x10]),
      }),
    ).toThrow(SafetyViolationError);

    for (const validArena9 of [
      new Uint8Array([0x09, 0x00]),
      new Uint8Array([0x10]),
      new Uint8Array([0x20]),
      new Uint8Array([0x80]),
      new Uint8Array([0x2e, 0x05]),
      new Uint8Array([0x33, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20]),
      new Uint8Array([0x4b, 100, 100, 100, 80, 80, 100]),
      new Uint8Array([0x51, 0x01]),
      new Uint8Array([0x83, 0x03]),
      new Uint8Array([0x85, 0x08]),
      new Uint8Array([0x8f, 0x05]),
      new Uint8Array([0xa7, 0x0f, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 0]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x1a05,
          reportId: 0x06,
          reportType: "output",
          payload: validArena9,
        }),
      ).not.toThrow();
    }

    for (const invalidArena9 of [
      new Uint8Array([0x4b, 101, 100, 100, 80, 80, 100]),
      new Uint8Array([0x51, 0x02]),
      new Uint8Array([0x85, 0x00]),
      new Uint8Array([0x83, 0x0b]),
      new Uint8Array([0xaa, 0x00]),
    ]) {
      expect(() =>
        firewall.assertAllowed({
          productId: 0x1a05,
          reportId: 0x06,
          reportType: "output",
          payload: invalidArena9,
        }),
      ).toThrow(SafetyViolationError);
    }

    // QcK Prism 0x0C global brightness + Aerox 5 0x68/0x28 high efficiency
    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x0c, 0x00, 0xaa]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x150d,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x0c, 0x01, 0xaa]),
      }),
    ).toThrow(SafetyViolationError);
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1852,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x68, 0x01]),
      }),
    ).not.toThrow();
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1854,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x28, 0x01]),
      }),
    ).not.toThrow();
  });

  it("enforces mouse button-map payload bounds and Left Click (0x01) guard on Aerox 3 & Aerox 5", () => {
    const a3Map = new Uint8Array(41);
    a3Map[0] = 0x6a;
    a3Map[1] = 0x01; // Left Click on slot 0
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: a3Map,
      }),
    ).not.toThrow();

    // Removing Left Click (0x01) MUST be rejected
    const a3NoLeft = a3Map.slice();
    a3NoLeft[1] = 0x02;
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1890,
        reportId: 0x00,
        reportType: "output",
        payload: a3NoLeft,
      }),
    ).toThrow(SafetyViolationError);

    // Truncated < 41 B MUST be rejected
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1892,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x2a, 0x01, 0x00]),
      }),
    ).toThrow(SafetyViolationError);

    // Aerox 5 requires >= 56 B and Left Click (0x01)
    const a5Map = new Uint8Array(56);
    a5Map[0] = 0x2a;
    a5Map[1 + 5 * 2] = 0x01; // Left Click on slot 2
    expect(() =>
      firewall.assertAllowed({
        productId: 0x1854,
        reportId: 0x00,
        reportType: "output",
        payload: a5Map,
      }),
    ).not.toThrow();

    expect(() =>
      firewall.assertAllowed({
        productId: 0x1854,
        reportId: 0x00,
        reportType: "output",
        payload: a5Map.slice(0, 41),
      }),
    ).toThrow(SafetyViolationError);
  });

  it("allows Apex Pro Gen 3 0x6F/0x2F layer 0 and layer 1 while rejecting invalid layers", () => {
    for (const [pid, op] of [
      [0x1644, 0x6f],
      [0x1646, 0x2f],
    ] as const) {
      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "feature",
          payload: new Uint8Array([op, 0, 1, 0x04, 16, 18]),
        }),
      ).not.toThrow();

      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "feature",
          payload: new Uint8Array([op, 1, 1, 0x04, 45, 49]),
        }),
      ).not.toThrow();

      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x00,
          reportType: "feature",
          payload: new Uint8Array([op, 2, 1, 0x04, 45, 49]),
        }),
      ).toThrow(SafetyViolationError);
    }
  });
});
