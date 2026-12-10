import { describe, expect, it } from "vitest";
import {
  AEROX3_BUTTON_SLOT_COUNT,
  AEROX5_BUTTON_MAP_MIN_BYTES,
  AEROX5_BUTTON_SLOT_COUNT,
  AEROX5_SLOT_NAMES,
  COMMON_HID_KEY_BINDINGS,
  DEFAULT_AEROX3_BUTTON_SLOTS,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  encodeLittleEndian24,
  encodeMouseButtonMapPayload,
  parseAerox3ButtonMapReply,
  parseAerox3DpiReply,
  parseAerox3PollingReply,
  parseAsyncHardwareEvent,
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

  it("decodes 0xAD / 0xED Aerox 3 DPI readback replies and rejects invalid frames", () => {
    const payload = new Uint8Array(28);
    payload[0] = 0xed;
    payload[1] = 3;
    payload[2] = 1;
    const view = new DataView(payload.buffer);
    view.setUint16(3, 400, true);
    view.setUint16(5, 400, true);
    payload[7] = 0x01;
    view.setUint16(8, 1600, true);
    view.setUint16(10, 1600, true);
    payload[12] = 0x02;
    view.setUint16(13, 3200, true);
    view.setUint16(15, 3200, true);
    payload[17] = 0x00;

    expect(parseAerox3DpiReply(payload)).toEqual({
      opcode: 0xed,
      activeIndex: 1,
      stages: [
        { x: 400, y: 400, lod: 1 },
        { x: 1600, y: 1600, lod: 2 },
        { x: 3200, y: 3200, lod: 0 },
      ],
    });

    const wiredOne = new Uint8Array(8);
    wiredOne[0] = 0xad;
    wiredOne[1] = 1;
    wiredOne[2] = 0;
    const wiredView = new DataView(wiredOne.buffer);
    wiredView.setUint16(3, 800, true);
    wiredView.setUint16(5, 800, true);
    expect(parseAerox3DpiReply(wiredOne)).toEqual({
      opcode: 0xad,
      activeIndex: 0,
      stages: [{ x: 800, y: 800, lod: 0 }],
    });

    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 1]))).toThrow(/short/i);
    expect(() => parseAerox3DpiReply(new Uint8Array([0xab, 1, 0, 0, 0, 0, 0, 0]))).toThrow(
      /opcode/i,
    );
    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 0, 0, 0, 0, 0, 0, 0]))).toThrow(
      /count/i,
    );
    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 6, 0, 0, 0, 0, 0, 0]))).toThrow(
      /count/i,
    );
    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 1, 1, 90, 0, 90, 0, 0]))).toThrow(
      /index/i,
    );
    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 2, 0, 90, 0, 90, 0, 0]))).toThrow(
      /short/i,
    );
    expect(() => parseAerox3DpiReply(new Uint8Array([0xad, 1, 0, 50, 0, 400, 0, 0]))).toThrow(
      /100\.\.26000/,
    );
  });

  it("parses 0xFFC1 push events (battery, dpiStageChanged, pollingChanged, wirelessConnection)", () => {
    expect(parseAsyncHardwareEvent(new Uint8Array([0x12, 0x01, 75]))).toEqual({
      kind: "battery",
      rawStatus: 0x01,
      percent: 75,
      isCharging: true,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x12, 0x80, 0xff]))).toEqual({
      kind: "battery",
      rawStatus: 0x80,
      percent: null,
      isCharging: true,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x12, 0x00, 62]))).toEqual({
      kind: "battery",
      rawStatus: 0x00,
      percent: 62,
      isCharging: false,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x2e, 2]))).toEqual({
      kind: "dpiStageChanged",
      activeIndex: 2,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x2f, 3]))).toEqual({
      kind: "pollingChanged",
      profileIndex: 3,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x3c, 0x01]))).toEqual({
      kind: "wirelessConnection",
      connected: true,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x3c, 0x00]))).toEqual({
      kind: "wirelessConnection",
      connected: false,
    });
    expect(parseAsyncHardwareEvent(new Uint8Array([0x99, 0x00]))).toBeNull();
    expect(parseAsyncHardwareEvent(new Uint8Array([0x12]))).toBeNull();
  });

  it("provides Aerox 3/5 button defaults, Left-Click guard encoder, LE24 helper, and HID key binding catalog", () => {
    expect(AEROX5_BUTTON_SLOT_COUNT).toBe(11);
    expect(AEROX5_BUTTON_MAP_MIN_BYTES).toBe(56);
    expect(AEROX5_SLOT_NAMES).toHaveLength(11);
    expect(AEROX5_SLOT_NAMES[6]).toMatch(/Flick Up/i);
    expect(AEROX5_SLOT_NAMES[7]).toMatch(/Flick Down/i);
    expect(AEROX5_SLOT_NAMES[8]).toMatch(/Sniper/i);
    expect(DEFAULT_AEROX3_BUTTON_SLOTS).toHaveLength(8);
    expect(DEFAULT_AEROX5_BUTTON_SLOTS).toHaveLength(11);

    const encodedA3 = encodeMouseButtonMapPayload(0x6a, DEFAULT_AEROX3_BUTTON_SLOTS);
    expect(encodedA3.byteLength).toBe(41);
    expect(encodedA3[0]).toBe(0x6a);
    expect(encodedA3[1]).toBe(0x01);

    const encodedA5 = encodeMouseButtonMapPayload(0x2a, DEFAULT_AEROX5_BUTTON_SLOTS);
    expect(encodedA5.byteLength).toBe(56);
    expect(encodedA5[0]).toBe(0x2a);

    const noLeftClick = DEFAULT_AEROX3_BUTTON_SLOTS.map((s) => ({
      ...s,
      actionCode: s.actionCode === 0x01 ? 0x02 : s.actionCode,
    }));
    expect(() => encodeMouseButtonMapPayload(0x2a, noLeftClick)).toThrow(/Left Click/i);

    expect(encodeLittleEndian24(300_000)).toEqual([0xe0, 0x93, 0x04]);
    expect(encodeLittleEndian24(0)).toEqual([0x00, 0x00, 0x00]);
    expect(COMMON_HID_KEY_BINDINGS.some((b) => b.actionCode === 0x51 && b.hidCode === 0x28)).toBe(
      true,
    );
    expect(COMMON_HID_KEY_BINDINGS.some((b) => b.actionCode === 0x61 && b.hidCode === 0xe9)).toBe(
      true,
    );
  });
});
