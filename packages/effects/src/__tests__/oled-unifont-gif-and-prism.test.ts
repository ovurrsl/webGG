import { describe, expect, it } from "vitest";
import {
  type DecodedGifFrame,
  type DeviceDeskPlacement,
  decodeAnimatedGif,
  ditherGifFramesToOled,
  drawUnifontText,
  evaluatePrismDeskPlacements,
  evaluatePrismSpatialPoint,
  loadUnifontGlyphMap,
  NOVA_OLED_BYTE_SIZE,
  OLED_BYTE_SIZE,
  Oled128x40Buffer,
  Oled128x64Buffer,
  PRISM_TEMPLATES,
  type PrismTemplateId,
  renderPomodoroOledWidget,
  renderPomodoroOledWidget128x40,
  renderPomodoroOledWidget128x64,
  renderQuickSetBadgeOledWidget,
  renderQuickSetBadgeOledWidget128x40,
  renderQuickSetBadgeOledWidget128x64,
  renderSpectrumOledWidget,
  renderSpectrumOledWidget128x40,
  renderSpectrumOledWidget128x64,
  renderWpmOledWidget,
  renderWpmOledWidget128x40,
  renderWpmOledWidget128x64,
} from "../index.js";

type Raster = Oled128x40Buffer | Oled128x64Buffer;

function countLit(buf: Raster, x = 0, y = 0, w = buf.width, h = buf.height): number {
  let lit = 0;
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (buf.getPixel(px, py)) lit++;
    }
  }
  return lit;
}

/** 8x16 cell pixel signature (`#` lit / `.` unlit). */
function cellSignature(buf: Raster, x: number, y: number, w = 8, h = 16): string {
  let sig = "";
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      sig += buf.getPixel(px, py) ? "#" : ".";
    }
  }
  return sig;
}

/**
 * Packs explicit `[code, bitWidth]` pairs LSB-first into GIF LZW data bytes.
 * Code widths are hand-derived from the GIF89a spec (width grows once the decoder's
 * next free table slot reaches `1 << width`), so the decoder is not tested against itself.
 */
function packLzwCodes(codes: ReadonlyArray<readonly [number, number]>): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const [code, width] of codes) {
    acc |= code << bits;
    bits += width;
    while (bits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      bits -= 8;
    }
  }
  if (bits > 0) out.push(acc & 0xff);
  return out;
}

function ascii(s: string): number[] {
  return Array.from(s, (c) => c.charCodeAt(0));
}

/** Builds a valid 2x2, 2-frame GIF89a (4-color global table, NETSCAPE loop, comment, 2 GCEs). */
function buildTwoFrameGif(): Uint8Array {
  // Frame 1 pixels [0,1,2,3]: min code size 2 -> clear=4, eoi=5, width 3 until slot 8 is reached.
  const frame1 = packLzwCodes([
    [4, 3],
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 4],
    [5, 4],
  ]);
  // Frame 2 pixels [3,3,3,3]: exercises the KwKwK case (code 6 == next free slot).
  const frame2 = packLzwCodes([
    [4, 3],
    [3, 3],
    [6, 3],
    [3, 3],
    [5, 4],
  ]);
  const bytes: number[] = [
    ...ascii("GIF89a"),
    // Logical screen descriptor: 2x2, GCT present, color resolution 1, GCT size field 1 (4 entries)
    0x02,
    0x00,
    0x02,
    0x00,
    0b1001_0001,
    0x00,
    0x00,
    // Global color table: black, red, green, white
    0,
    0,
    0,
    255,
    0,
    0,
    0,
    255,
    0,
    255,
    255,
    255,
    // NETSCAPE2.0 infinite loop application extension
    0x21,
    0xff,
    0x0b,
    ...ascii("NETSCAPE2.0"),
    0x03,
    0x01,
    0x00,
    0x00,
    0x00,
    // Comment extension (must be skipped)
    0x21,
    0xfe,
    0x05,
    ...ascii("webGG"),
    0x00,
    // GCE frame 1: disposal 1 (do not dispose), delay 10 cs, no transparency
    0x21,
    0xf9,
    0x04,
    0b0000_0100,
    10,
    0x00,
    0x00,
    0x00,
    // Image descriptor frame 1
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x02,
    0x00,
    0x02,
    0x00,
    0x00,
    0x02,
    frame1.length,
    ...frame1,
    0x00,
    // GCE frame 2: delay 25 cs
    0x21,
    0xf9,
    0x04,
    0b0000_0100,
    25,
    0x00,
    0x00,
    0x00,
    // Image descriptor frame 2
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x02,
    0x00,
    0x02,
    0x00,
    0x00,
    0x02,
    frame2.length,
    ...frame2,
    0x00,
    // Trailer
    0x3b,
  ];
  return Uint8Array.from(bytes);
}

function rgbaAt(frame: DecodedGifFrame, x: number, y: number): number[] {
  const off = (y * frame.width + x) * 4;
  return Array.from(frame.rgba.subarray(off, off + 4));
}

describe("@webgg/effects GNU Unifont 15.1.04 renderer", () => {
  const turkishChars = Array.from("ğüşiöçĞÜŞİÖÇ");
  const asciiBase: Record<string, string> = {
    ğ: "g",
    ü: "u",
    ş: "s",
    ö: "o",
    ç: "c",
    Ğ: "G",
    Ü: "U",
    Ş: "S",
    İ: "I",
    Ö: "O",
    Ç: "C",
    i: "ı",
  };

  it("lazily loads a cached glyph map with 8x16 (16 B) and 16x16 (32 B) glyphs incl. Turkish", async () => {
    const map = await loadUnifontGlyphMap();
    expect(await loadUnifontGlyphMap()).toBe(map);
    expect(map.size).toBe(2544);
    for (const glyph of map.values()) {
      expect([16, 32]).toContain(glyph.byteLength);
    }
    for (const cp of [0x011e, 0x011f, 0x0130, 0x0131, 0x015e, 0x015f, 0x00e7, 0x00f6, 0x00fc]) {
      expect(map.get(cp)?.byteLength).toBe(16);
    }
    expect([...map.values()].some((g) => g.byteLength === 32)).toBe(true);
  });

  for (const [label, makeBuf] of [
    ["Oled128x40Buffer", () => new Oled128x40Buffer()],
    ["Oled128x64Buffer", () => new Oled128x64Buffer()],
  ] as const) {
    it(`renders every Turkish glyph with distinct, non-fallback lit pixels on ${label}`, async () => {
      const map = await loadUnifontGlyphMap();
      const signatureOf = (ch: string): string => {
        const buf = makeBuf();
        const advance = drawUnifontText(buf, ch, 0, 0, map);
        expect(advance).toBe(8);
        return cellSignature(buf, 0, 0);
      };
      const fallback = signatureOf("?");
      const sigs = new Map<string, string>();
      for (const ch of turkishChars) {
        const sig = signatureOf(ch);
        expect(sig.includes("#"), `glyph ${ch} has lit pixels`).toBe(true);
        expect(sig, `glyph ${ch} is not the '?' fallback`).not.toBe(fallback);
        const base = asciiBase[ch];
        if (base) {
          expect(sig, `glyph ${ch} differs from ${base}`).not.toBe(signatureOf(base));
        }
        sigs.set(ch, sig);
      }
      expect(new Set(sigs.values()).size).toBe(turkishChars.length);

      // Full phrase: every rendered cell matches its reference glyph exactly.
      const buf = makeBuf();
      const line1 = "Şampiyon ğüşiöç";
      const line2 = "ĞÜŞİÖÇ";
      const phrase = "Şampiyon ğüşiöç ĞÜŞİÖÇ";
      expect(Array.from(phrase)).toHaveLength(22);
      const fullAdvance = drawUnifontText(buf, phrase, 0, 0, map);
      expect(fullAdvance).toBe(22 * 8);
      buf.clear();
      expect(drawUnifontText(buf, line1, 0, 0, map)).toBe(line1.length * 8);
      expect(drawUnifontText(buf, line2, 0, 20, map)).toBe(line2.length * 8);
      Array.from(line1).forEach((ch, i) => {
        if (ch === " ") return;
        expect(cellSignature(buf, i * 8, 0), `line1 cell ${i} (${ch})`).toBe(
          sigs.get(ch) ?? signatureOf(ch),
        );
      });
      Array.from(line2).forEach((ch, i) => {
        expect(cellSignature(buf, i * 8, 20), `line2 cell ${i} (${ch})`).toBe(sigs.get(ch));
      });

      // NFD input (S + combining cedilla) is normalized to precomposed U+015E.
      const nfd = makeBuf();
      expect(drawUnifontText(nfd, "S\u0327", 0, 0, map)).toBe(8);
      expect(cellSignature(nfd, 0, 0)).toBe(sigs.get("Ş"));
    });
  }

  it("draws wide 16x16 glyphs, respects `on=false`, and falls back to '?' for unknown codepoints", async () => {
    const map = await loadUnifontGlyphMap();
    const wideCp = [...map.entries()].find(([, g]) => g.byteLength === 32)?.[0] ?? 0;
    const buf = new Oled128x64Buffer();
    expect(drawUnifontText(buf, String.fromCodePoint(wideCp), 0, 0, map)).toBe(16);

    const unknown = new Oled128x40Buffer();
    expect(drawUnifontText(unknown, "\u4e2d", 0, 0, map)).toBe(8);
    const question = new Oled128x40Buffer();
    drawUnifontText(question, "?", 0, 0, map);
    expect(cellSignature(unknown, 0, 0)).toBe(cellSignature(question, 0, 0));

    const erase = new Oled128x40Buffer();
    erase.drawRect(0, 0, 8, 16, true, true);
    drawUnifontText(erase, "Ş", 0, 0, map, false);
    expect(countLit(erase, 0, 0, 8, 16)).toBeLessThan(8 * 16);
  });
});

describe("@webgg/effects GIF89a LZW decoder", () => {
  it("decodes a valid 2-frame GIF89a with delays and exact palette colors", () => {
    const frames = decodeAnimatedGif(buildTwoFrameGif());
    expect(frames).toHaveLength(2);
    const [f1, f2] = frames;
    if (!f1 || !f2) throw new Error("missing frames");
    expect(f1.width).toBe(2);
    expect(f1.height).toBe(2);
    expect(f1.rgba.byteLength).toBe(16);
    expect(f1.delayMs).toBe(100);
    expect(f2.delayMs).toBe(250);
    expect(rgbaAt(f1, 0, 0)).toEqual([0, 0, 0, 255]);
    expect(rgbaAt(f1, 1, 0)).toEqual([255, 0, 0, 255]);
    expect(rgbaAt(f1, 0, 1)).toEqual([0, 255, 0, 255]);
    expect(rgbaAt(f1, 1, 1)).toEqual([255, 255, 255, 255]);
    for (let i = 0; i < 4; i++) {
      expect(rgbaAt(f2, i % 2, i >> 1)).toEqual([255, 255, 255, 255]);
    }
  });

  it("honors maxFrames", () => {
    expect(decodeAnimatedGif(buildTwoFrameGif(), 1)).toHaveLength(1);
  });

  it("throws descriptive Errors on non-GIF, truncated, and corrupt LZW input (no hangs)", () => {
    expect(() => decodeAnimatedGif(new Uint8Array(0))).toThrow(/GIF/);
    expect(() =>
      decodeAnimatedGif(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])),
    ).toThrow(/Not a GIF/);
    const valid = buildTwoFrameGif();
    for (let len = 0; len < valid.length; len++) {
      expect(() => decodeAnimatedGif(valid.slice(0, len)), `prefix ${len}`).toThrow(Error);
    }
    expect(() => decodeAnimatedGif(valid.slice(0, valid.length - 1))).toThrow(/[Tt]runcated/);

    // Corrupt LZW: code 7 while the next free slot is 6.
    const corrupt = buildTwoFrameGif();
    const bad = packLzwCodes([
      [4, 3],
      [0, 3],
      [7, 3],
      [5, 3],
    ]);
    const idx = corrupt.indexOf(0x2c);
    const header = Array.from(corrupt.subarray(0, idx + 10));
    const broken = Uint8Array.from([...header, 0x02, bad.length, ...bad, 0x00, 0x3b]);
    expect(() => decodeAnimatedGif(broken)).toThrow(/LZW/);
  });

  it("dithers decoded frames to packed 128x40 (640 B) and 128x64 (1024 B) OLED frames", () => {
    const frames = decodeAnimatedGif(buildTwoFrameGif());
    const apex = ditherGifFramesToOled(frames, "128x40");
    const nova = ditherGifFramesToOled(frames, "128x64", 128);
    expect(apex.map((f) => f.delayMs)).toEqual([100, 250]);
    expect(nova.map((f) => f.delayMs)).toEqual([100, 250]);
    for (const f of apex) expect(f.packed.byteLength).toBe(OLED_BYTE_SIZE);
    for (const f of nova) expect(f.packed.byteLength).toBe(NOVA_OLED_BYTE_SIZE);
    // Frame 2 is all white -> a large lit area inside the letterboxed square.
    const litBits = (bytes: Uint8Array): number =>
      bytes.reduce((n, b) => {
        let c = 0;
        for (let v = b; v; v >>= 1) c += v & 1;
        return n + c;
      }, 0);
    expect(litBits(apex[1]?.packed ?? new Uint8Array())).toBeGreaterThan(40 * 40 * 0.9);
    expect(litBits(nova[1]?.packed ?? new Uint8Array())).toBeGreaterThan(64 * 64 * 0.9);
    expect(litBits(apex[1]?.packed ?? new Uint8Array())).toBeLessThan(128 * 40 * 0.5);
  });
});

describe("@webgg/effects OLED studio widgets", () => {
  it("renders Pomodoro, WPM, Spectrum and QuickSet badge widgets in both sizes", async () => {
    const glyphMap = await loadUnifontGlyphMap();
    const widgets: Raster[] = [
      renderPomodoroOledWidget128x40({ remainingMs: 754_000, totalMs: 1_500_000, phase: "focus" }),
      renderPomodoroOledWidget128x64({
        remainingMs: 120_000,
        totalMs: 300_000,
        phase: "short_break",
        cyclesCompleted: 3,
        label: "Mola",
        glyphMap,
      }),
      renderWpmOledWidget128x40({ wpm: 92, peakWpm: 120, history: [40, 60, 92, 88] }),
      renderWpmOledWidget128x64({ wpm: 110, accuracyPercent: 97.5, history: [10, 50, 110] }),
      renderSpectrumOledWidget128x40({ bins: Uint8Array.from([0, 64, 128, 255, 200, 30]) }),
      renderSpectrumOledWidget128x64({ bins: [255, 128, 64, 32], label: "SONAR" }),
      renderQuickSetBadgeOledWidget128x40({ loadoutName: "FPS Rekabetçi", active: true, glyphMap }),
      renderQuickSetBadgeOledWidget128x64({ loadoutName: "Sessiz Gece", deviceCount: 4 }),
      renderPomodoroOledWidget("128x40", { remainingMs: 0, totalMs: 0, phase: "long_break" }),
      renderWpmOledWidget("128x64", { wpm: 0 }),
      renderSpectrumOledWidget("128x40", { bins: [] }),
      renderQuickSetBadgeOledWidget("128x64", { loadoutName: "Üretkenlik", glyphMap }),
    ];
    const expectedHeights = [40, 64, 40, 64, 40, 64, 40, 64, 40, 64, 40, 64];
    widgets.forEach((w, i) => {
      expect(w.width).toBe(128);
      expect(w.height).toBe(expectedHeights[i]);
      expect(countLit(w)).toBeGreaterThan(20);
    });
    expect(widgets[0]).toBeInstanceOf(Oled128x40Buffer);
    expect(widgets[1]).toBeInstanceOf(Oled128x64Buffer);
  });
});

describe("@webgg/effects 2D PrismSync spatial RGB", () => {
  const base = { r: 0, g: 160, b: 255 };
  const isValid = (c: { r: number; g: number; b: number }): boolean =>
    [c.r, c.g, c.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255);

  it("exposes 12 bilingual templates", () => {
    expect(PRISM_TEMPLATES).toHaveLength(12);
    const ids = new Set(PRISM_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(12);
    for (const t of PRISM_TEMPLATES) {
      expect(t.nameTr.length).toBeGreaterThan(0);
      expect(t.nameEn.length).toBeGreaterThan(0);
      expect(["prism", "engine", "reactive"]).toContain(t.source);
    }
  });

  it("returns valid deterministic 0..255 triplets for every template, incl. NaN/out-of-range input", () => {
    const pts = [0, 0.25, 0.5, 0.75, 1, -3, 7, Number.NaN];
    for (const t of PRISM_TEMPLATES) {
      for (const x of pts) {
        for (const y of pts) {
          for (const ms of [0, 1234, 98_765, Number.NaN]) {
            const a = evaluatePrismSpatialPoint(t.id, x, y, ms, base);
            expect(isValid(a), `${t.id} ${x},${y},${ms}`).toBe(true);
            expect(evaluatePrismSpatialPoint(t.id, x, y, ms, base)).toEqual(a);
          }
        }
      }
    }
  });

  it("maps a 32x18 ambilight RGBA capture spatially", () => {
    const rgba = new Uint8ClampedArray(32 * 18 * 4);
    for (let y = 0; y < 18; y++) {
      for (let x = 0; x < 32; x++) {
        const off = (y * 32 + x) * 4;
        rgba[off] = x < 16 ? 255 : 0;
        rgba[off + 1] = 0;
        rgba[off + 2] = x < 16 ? 0 : 255;
        rgba[off + 3] = 255;
      }
    }
    const id: PrismTemplateId = "ambilight";
    const left = evaluatePrismSpatialPoint(id, 0.05, 0.5, 0, base, rgba);
    const right = evaluatePrismSpatialPoint(id, 0.95, 0.5, 0, base, rgba);
    expect(left).toEqual({ r: 255, g: 0, b: 0 });
    expect(right).toEqual({ r: 0, g: 0, b: 255 });
    expect(evaluatePrismSpatialPoint(id, 0.05, 0.5, 500, base, rgba)).toEqual(left);
    const mid = evaluatePrismSpatialPoint(id, 0.5, 0.5, 0, base, rgba);
    expect(isValid(mid)).toBe(true);
    // Missing or wrongly sized capture falls back to the base color.
    expect(evaluatePrismSpatialPoint(id, 0.5, 0.5, 0, base)).toEqual(base);
    expect(evaluatePrismSpatialPoint(id, 0.5, 0.5, 0, base, new Uint8ClampedArray(10))).toEqual(
      base,
    );
  });

  it("maps FFT bins to an audio spectrum bar field", () => {
    const bins = new Uint8Array(16);
    bins[0] = 255; // loud bass on the left
    const id: PrismTemplateId = "audio_spectrum";
    const bassBottom = evaluatePrismSpatialPoint(id, 0, 0.95, 0, base, undefined, bins);
    const trebleBottom = evaluatePrismSpatialPoint(id, 1, 0.95, 0, base, undefined, bins);
    const lum = (c: { r: number; g: number; b: number }): number => c.r + c.g + c.b;
    expect(isValid(bassBottom)).toBe(true);
    expect(isValid(trebleBottom)).toBe(true);
    expect(lum(bassBottom)).toBeGreaterThan(lum(trebleBottom) + 100);
    expect(evaluatePrismSpatialPoint(id, 0, 0.95, 0, base, undefined, bins)).toEqual(bassBottom);
    expect(isValid(evaluatePrismSpatialPoint(id, 0.5, 0.5, 0, base))).toBe(true);
  });

  it("evaluates desk placements at their normalized centers", () => {
    const placements: DeviceDeskPlacement[] = [
      { logicalId: "keyboard", x: 0, y: 0, width: 40, height: 10 },
      { logicalId: "mouse", x: 90, y: 0, width: 10, height: 10 },
    ];
    const colors = evaluatePrismDeskPlacements("rainbow_wave", placements, 0, base);
    expect([...colors.keys()]).toEqual(["keyboard", "mouse"]);
    expect(colors.get("keyboard")).toEqual(
      evaluatePrismSpatialPoint("rainbow_wave", 0.2, 0.5, 0, base),
    );
    expect(colors.get("mouse")).toEqual(
      evaluatePrismSpatialPoint("rainbow_wave", 0.95, 0.5, 0, base),
    );
  });
});
