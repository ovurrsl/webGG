import { describe, expect, it, vi } from "vitest";
import {
  EffectsScheduler,
  evaluatePerKeyRgb,
  evaluateRgbZones,
  NOVA_OLED_FEATURE_PAYLOAD_BYTES,
  NOVA_OLED_HEIGHT,
  NOVA_OLED_WIDTH,
  OLED_BYTE_SIZE,
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
  Oled128x64Buffer,
  PerKeyEffectsScheduler,
  renderBatteryOledWidget128x40,
  renderBatteryOledWidget128x64,
  renderClockOledWidget128x40,
  renderClockOledWidget128x64,
  renderTelemetryOledWidget128x40,
  renderTelemetryOledWidget128x64,
  rgbaToOled128x40,
  rgbaToOled128x64,
  shouldPauseLiveStream,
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

  it("packs/unpacks Nova Pro 128x64 column-major LSB-first 0x93 strips and renders RGBA", () => {
    const buf = new Oled128x64Buffer();
    buf.setPixel(0, 0, true); // left strip col 0, byte 0 bit 0
    buf.setPixel(0, 8, true); // left strip col 0, byte 1 bit 0
    buf.setPixel(63, 63, true); // left strip col 63, byte 7 bit 7
    buf.setPixel(64, 0, true); // right strip col 0, byte 0 bit 0
    buf.setPixel(127, 63, true); // right strip col 63, byte 7 bit 7

    const [left, right] = buf.packNovaProFeatureStrips();
    expect(left.byteLength).toBe(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
    expect(right.byteLength).toBe(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
    expect(Array.from(left.subarray(0, 5))).toEqual([0x93, 0, 0, 64, 64]);
    expect(Array.from(right.subarray(0, 5))).toEqual([0x93, 64, 0, 64, 64]);
    expect(left[5]).toBe(0x01);
    expect(left[6]).toBe(0x01);
    expect(left[5 + 63 * 8 + 7]).toBe(0x80);
    expect(right[5]).toBe(0x01);
    expect(right[5 + 63 * 8 + 7]).toBe(0x80);

    const unpacked = Oled128x64Buffer.unpackNovaProFeatureStrips([left, right]);
    expect(unpacked.getPixel(0, 0)).toBe(true);
    expect(unpacked.getPixel(0, 8)).toBe(true);
    expect(unpacked.getPixel(63, 63)).toBe(true);
    expect(unpacked.getPixel(64, 0)).toBe(true);
    expect(unpacked.getPixel(127, 63)).toBe(true);
    expect(unpacked.getPixel(1, 1)).toBe(false);

    const rgba = unpacked.toRgba([255, 255, 255, 255], [0, 0, 0, 255]);
    expect(rgba.byteLength).toBe(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4);
    expect(rgba[0]).toBe(255);
    expect(rgba[4]).toBe(0);
  });

  it("converts RGBA buffers via Floyd-Steinberg and renders 128x40 + 128x64 OLED widgets", () => {
    const rgba40 = new Uint8ClampedArray(OLED_WIDTH * OLED_HEIGHT * 4);
    for (let y = 0; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        const v = Math.round((x / (OLED_WIDTH - 1)) * 255);
        const off = (y * OLED_WIDTH + x) * 4;
        rgba40[off] = v;
        rgba40[off + 1] = v;
        rgba40[off + 2] = v;
        rgba40[off + 3] = 255;
      }
    }
    const oled40 = rgbaToOled128x40(rgba40, 128);
    expect(oled40.getPixel(0, 0)).toBe(false);
    expect(oled40.getPixel(127, 20)).toBe(true);

    const rgba64 = new Uint8ClampedArray(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4);
    for (let i = 0; i < rgba64.length; i += 4) {
      rgba64[i] = 250;
      rgba64[i + 1] = 250;
      rgba64[i + 2] = 250;
      rgba64[i + 3] = 255;
    }
    const oled64 = rgbaToOled128x64(rgba64, 128);
    expect(oled64.getPixel(64, 32)).toBe(true);

    const fixedDate = new Date(2026, 11, 10, 14, 30, 5);
    expect(
      renderClockOledWidget128x40({ date: fixedDate })
        .packVerticalPages640()
        .some((b) => b !== 0),
    ).toBe(true);
    expect(
      renderClockOledWidget128x64({ date: fixedDate })
        .packNovaProFeatureStrips()[0]
        .some((b) => b !== 0),
    ).toBe(true);
    expect(
      renderBatteryOledWidget128x40({ primaryPercent: 80, isCharging: true })
        .packVerticalPages640()
        .some((b) => b !== 0),
    ).toBe(true);
    expect(
      renderBatteryOledWidget128x64({ primaryPercent: 75, secondaryPercent: 100 })
        .packNovaProFeatureStrips()[1]
        .some((b) => b !== 0),
    ).toBe(true);
    expect(
      renderTelemetryOledWidget128x40({ title: "FPS", primaryMetric: "1600 CPI" })
        .packVerticalPages640()
        .some((b) => b !== 0),
    ).toBe(true);
    expect(
      renderTelemetryOledWidget128x64({
        title: "NOVA PRO",
        primaryMetric: "ANC ON",
        secondaryMetric: "VOL 40",
      })
        .packNovaProFeatureStrips()[0]
        .some((b) => b !== 0),
    ).toBe(true);
  });

  it("evaluates per-key spatial RGB effects and enforces streaming policy pause gates", () => {
    const sampleKeys = [
      { id: "W", xUnits: 2.5, row: 2, hidUsage: 0x1a },
      { id: "A", xUnits: 1.75, row: 3, hidUsage: 0x04 },
      { id: "P", xUnits: 10.5, row: 2, hidUsage: 0x13 },
    ];

    const tactical = evaluatePerKeyRgb(
      sampleKeys,
      {
        kind: "tacticalWasd",
        baseColor: { r: 100, g: 150, b: 200 },
        accentColor: { r: 255, g: 100, b: 0 },
      },
      0,
    );
    expect(tactical.W).toEqual({ r: 255, g: 100, b: 0 });
    expect(tactical.A).toEqual({ r: 255, g: 100, b: 0 });
    expect(tactical.P).toEqual({ r: 20, g: 30, b: 40 });

    const wave = evaluatePerKeyRgb(
      sampleKeys,
      { kind: "wave", baseColor: { r: 255, g: 255, b: 255 }, periodMs: 2000 },
      500,
    );
    expect(wave.W).not.toEqual(wave.P);

    expect(
      shouldPauseLiveStream({
        policy: "continuous",
        documentHidden: true,
        batteryPercent: 90,
        isCharging: false,
      }),
    ).toBe(true);
    expect(
      shouldPauseLiveStream({
        policy: "singleFrame",
        documentHidden: false,
        batteryPercent: 100,
        isCharging: true,
      }),
    ).toBe(true);
    expect(
      shouldPauseLiveStream({
        policy: "smartBattery",
        documentHidden: false,
        batteryPercent: 15,
        isCharging: false,
        studioQuality: "ultra",
      }),
    ).toBe(true);
    expect(
      shouldPauseLiveStream({
        policy: "smartBattery",
        documentHidden: false,
        batteryPercent: 15,
        isCharging: true,
        studioQuality: "balanced",
      }),
    ).toBe(false);
    expect(
      shouldPauseLiveStream({
        policy: "smartBattery",
        documentHidden: false,
        batteryPercent: 80,
        isCharging: false,
        studioQuality: "eco",
      }),
    ).toBe(true);

    const onPerKey = vi.fn();
    let paused = false;
    const perKeySched = new PerKeyEffectsScheduler({
      maxFps: 30,
      keys: sampleKeys,
      shouldPause: () => paused,
      onFrame: onPerKey,
    });
    expect(perKeySched.getIntervalMs()).toBeGreaterThanOrEqual(66);
    perKeySched.step({ kind: "wave", baseColor: { r: 255, g: 255, b: 255 } }, 100);
    expect(onPerKey).toHaveBeenCalledTimes(1);
    paused = true;
    perKeySched.step({ kind: "wave", baseColor: { r: 255, g: 255, b: 255 } }, 100);
    expect(onPerKey).toHaveBeenCalledTimes(1);
    perKeySched.stop();
  });
});
