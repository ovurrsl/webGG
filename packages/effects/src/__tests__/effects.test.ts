import { describe, expect, it, vi } from "vitest";
import {
  EffectsScheduler,
  evaluateRgbZones,
  OLED_BYTE_SIZE,
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
} from "../index.js";

describe("@webgg/effects OLED 128x40 & Worker RGB scheduler", () => {
  it("packs and unpacks vertical pages LSB-first (5 pages x 128 B = 640 B)", () => {
    const buf = new Oled128x40Buffer();
    buf.setPixel(0, 0, true); // byte 0 bit 0
    buf.setPixel(127, 0, true); // byte 127 bit 0
    buf.setPixel(0, 8, true); // page 1 byte 128 bit 0
    buf.setPixel(127, 39, true); // page 4 byte 639 bit 7

    const packed = buf.packVerticalPages640();
    expect(packed.byteLength).toBe(OLED_BYTE_SIZE);
    expect(packed[0]).toBe(0x01);
    expect(packed[127]).toBe(0x01);
    expect(packed[128]).toBe(0x01);
    expect(packed[639]).toBe(0x80);

    const unpacked = Oled128x40Buffer.unpackVerticalPages640(packed);
    expect(unpacked.getPixel(0, 0)).toBe(true);
    expect(unpacked.getPixel(127, 0)).toBe(true);
    expect(unpacked.getPixel(0, 8)).toBe(true);
    expect(unpacked.getPixel(127, 39)).toBe(true);
    expect(unpacked.getPixel(1, 1)).toBe(false);
  });

  it("renders 5x7 text and Floyd-Steinberg dithered grayscale frames cleanly", () => {
    const buf = new Oled128x40Buffer();
    buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
    buf.drawBitmapText5x7("WEBGG 0.4MM", 8, 12, true);
    const textPacked = buf.packVerticalPages640();
    expect(textPacked.some((b) => b !== 0)).toBe(true);

    const luma = new Uint8Array(OLED_WIDTH * OLED_HEIGHT);
    for (let y = 0; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        luma[y * OLED_WIDTH + x] = Math.round((x / (OLED_WIDTH - 1)) * 255);
      }
    }
    const dithered = new Oled128x40Buffer();
    dithered.fromGrayscaleWithFloydSteinberg(luma, 128);
    expect(dithered.getPixel(0, 0)).toBe(false);
    expect(dithered.getPixel(127, 20)).toBe(true);
  });

  it("evaluates static/breathing/spectrum RGB effects and enforces wireless FPS ceiling", () => {
    const spec = {
      kind: "breathing" as const,
      baseColor: { r: 200, g: 100, b: 0 },
      periodMs: 2000,
    };
    const t0 = evaluateRgbZones(spec, 0, 3);
    const tMid = evaluateRgbZones(spec, 1000, 3);
    expect(t0[0]?.r).toBeLessThan(tMid[0]?.r ?? 0);

    const onFrame = vi.fn();
    const scheduler = new EffectsScheduler({ maxFps: 60, zoneCount: 3, onFrame });
    // Requested 60 FPS must be capped at 15 FPS (~67 ms minimum interval) for wireless HID safety
    expect(scheduler.getIntervalMs()).toBeGreaterThanOrEqual(66);
    scheduler.step({ kind: "spectrum", baseColor: { r: 255, g: 255, b: 255 } }, 100);
    expect(onFrame).toHaveBeenCalledTimes(1);
    scheduler.stop();
  });
});
