import { describe, expect, it } from "vitest";
import {
  AEROX3_BUTTON_SLOT_COUNT,
  parseAerox3ButtonMapReply,
  parseAerox3PollingReply,
} from "../profile/aerox3-codecs.js";

describe("Aerox 3 Gen 2 verified readback codecs (0xAB/0xEB polling, 0xAA/0xEA buttons) (A4)", () => {
  it("decodes wired 0xAB and wireless 0xEB polling rate replies and rejects invalid inputs", () => {
    const wiredReply = parseAerox3PollingReply(new Uint8Array([0xab, 0x00, 0x02]));
    expect(wiredReply).toEqual({
      opcode: 0xab,
      wirelessCode: 0x00,
      wiredCode: 0x02,
      wirelessHz: 4000,
      wiredHz: 1000,
    });

    const wirelessReply = parseAerox3PollingReply(new Uint8Array([0xeb, 0x01, 0x05, 0x00, 0x00]));
    expect(wirelessReply).toEqual({
      opcode: 0xeb,
      wirelessCode: 0x01,
      wiredCode: 0x05,
      wirelessHz: 2000,
      wiredHz: 125,
    });

    // Reject wrong opcode, truncated buffer, or rate byte > 0x05
    expect(() => parseAerox3PollingReply(new Uint8Array([0xd0, 0x00, 0x02]))).toThrow(/opcode/i);
    expect(() => parseAerox3PollingReply(new Uint8Array([0xab, 0x00]))).toThrow(/short/i);
    expect(() => parseAerox3PollingReply(new Uint8Array([0xab, 0x06, 0x02]))).toThrow(/polling/i);
    expect(() => parseAerox3PollingReply(new Uint8Array([0xab, 0x00, 0xff]))).toThrow(/polling/i);
  });

  it("decodes live 41-byte 0xAA / 0xEA 8-slot button map replies and rejects truncated buffers", () => {
    const livePayload = new Uint8Array(64);
    livePayload[0] = 0xaa;
    // 8 x 5B default Aerox 3 Gen 2 button map
    livePayload.set([0x01, 0x00, 0x00, 0x00, 0x00], 1 + 0 * 5); // Left
    livePayload.set([0x02, 0x00, 0x00, 0x00, 0x00], 1 + 1 * 5); // Right
    livePayload.set([0x03, 0x00, 0x00, 0x00, 0x00], 1 + 2 * 5); // Middle
    livePayload.set([0x04, 0x00, 0x00, 0x00, 0x00], 1 + 3 * 5); // Back
    livePayload.set([0x05, 0x00, 0x00, 0x00, 0x00], 1 + 4 * 5); // Forward
    livePayload.set([0x30, 0x00, 0x00, 0x00, 0x00], 1 + 5 * 5); // DPI Cycle
    livePayload.set([0x31, 0x00, 0x00, 0x00, 0x00], 1 + 6 * 5); // Scroll Up
    livePayload.set([0x32, 0x00, 0x00, 0x00, 0x00], 1 + 7 * 5); // Scroll Down

    const parsed = parseAerox3ButtonMapReply(livePayload);
    expect(parsed.opcode).toBe(0xaa);
    expect(parsed.slots).toHaveLength(AEROX3_BUTTON_SLOT_COUNT);
    expect(parsed.slots[0]?.actionCode).toBe(0x01);
    expect(parsed.slots[0]?.actionName).toMatch(/Left/i);
    expect(parsed.slots[1]?.actionCode).toBe(0x02);
    expect(parsed.slots[1]?.actionName).toMatch(/Right/i);
    expect(parsed.slots[5]?.actionCode).toBe(0x30);
    expect(parsed.slots[5]?.actionName).toMatch(/DPI/i);
    expect(parsed.slots[6]?.actionCode).toBe(0x31);
    expect(parsed.slots[6]?.actionName).toMatch(/Scroll Up/i);
    expect(parsed.slots[7]?.actionCode).toBe(0x32);
    expect(parsed.slots[7]?.actionName).toMatch(/Scroll Down/i);

    // Wireless 0xEA with keyboard / media / disabled bindings
    const wirelessPayload = new Uint8Array(41);
    wirelessPayload[0] = 0xea;
    wirelessPayload.set([0x00, 0x00, 0x00, 0x00, 0x00], 1 + 0 * 5);
    wirelessPayload.set([0x51, 0x04, 0x00, 0x00, 0x00], 1 + 1 * 5);
    wirelessPayload.set([0x61, 0xe9, 0x00, 0x00, 0x00], 1 + 2 * 5);
    const parsedWireless = parseAerox3ButtonMapReply(wirelessPayload);
    expect(parsedWireless.opcode).toBe(0xea);
    expect(parsedWireless.slots[0]?.actionName).toMatch(/Disabled/i);
    expect(parsedWireless.slots[1]?.actionName).toMatch(/Keyboard/i);
    expect(parsedWireless.slots[2]?.actionName).toMatch(/Media/i);

    // Reject truncated <41B buffer and wrong opcode
    expect(() => parseAerox3ButtonMapReply(new Uint8Array(40))).toThrow(/short|41/i);
    const badOp = new Uint8Array(41);
    badOp[0] = 0xab;
    expect(() => parseAerox3ButtonMapReply(badOp)).toThrow(/opcode/i);
  });
});
