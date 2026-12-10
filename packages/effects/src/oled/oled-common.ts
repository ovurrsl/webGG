const FONT_5X7: Readonly<Record<string, readonly number[]>> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [14, 16, 30, 17, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 1, 14],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ":": [0, 12, 12, 0, 12, 12, 0],
  "-": [0, 0, 0, 31, 0, 0, 0],
  "+": [0, 4, 4, 31, 4, 4, 0],
  "/": [1, 2, 2, 4, 8, 8, 16],
  "%": [25, 25, 2, 4, 8, 19, 19],
};

function normalizeGlyphChar(ch: string): string {
  switch (ch) {
    case "İ":
    case "ı":
      return "I";
    case "Ş":
    case "ş":
      return "S";
    case "Ğ":
    case "ğ":
      return "G";
    case "Ü":
    case "ü":
      return "U";
    case "Ö":
    case "ö":
      return "O";
    case "Ç":
    case "ç":
      return "C";
    default:
      return ch.toUpperCase();
  }
}

/**
 * Shared clean-room monochrome OLED pixel surface with 5x7 bitmap text and Floyd-Steinberg dithering.
 */
export class MonochromeOledRaster {
  readonly width: number;
  readonly height: number;
  protected readonly pixels: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height);
  }

  clear(): void {
    this.pixels.fill(0);
  }

  invert(): void {
    for (let i = 0; i < this.pixels.length; i++) {
      this.pixels[i] = this.pixels[i] ? 0 : 1;
    }
  }

  setPixel(x: number, y: number, on: boolean): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    this.pixels[iy * this.width + ix] = on ? 1 : 0;
  }

  getPixel(x: number, y: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return (this.pixels[iy * this.width + ix] ?? 0) !== 0;
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, on = true): void {
    let cx = Math.round(x0);
    let cy = Math.round(y0);
    const tx = Math.round(x1);
    const ty = Math.round(y1);
    const dx = Math.abs(tx - cx);
    const dy = -Math.abs(ty - cy);
    const sx = cx < tx ? 1 : -1;
    const sy = cy < ty ? 1 : -1;
    let err = dx + dy;

    while (true) {
      this.setPixel(cx, cy, on);
      if (cx === tx && cy === ty) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        cx += sx;
      }
      if (e2 <= dx) {
        err += dx;
        cy += sy;
      }
    }
  }

  drawRect(x: number, y: number, w: number, h: number, filled = false, on = true): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.round(w);
    const ih = Math.round(h);
    if (iw <= 0 || ih <= 0) return;

    if (filled) {
      for (let py = iy; py < iy + ih; py++) {
        for (let px = ix; px < ix + iw; px++) {
          this.setPixel(px, py, on);
        }
      }
      return;
    }

    for (let px = ix; px < ix + iw; px++) {
      this.setPixel(px, iy, on);
      this.setPixel(px, iy + ih - 1, on);
    }
    for (let py = iy; py < iy + ih; py++) {
      this.setPixel(ix, py, on);
      this.setPixel(ix + iw - 1, py, on);
    }
  }

  drawBitmapText5x7(text: string, x: number, y: number, on = true): void {
    let curX = Math.round(x);
    const startY = Math.round(y);
    for (const rawCh of text) {
      const ch = normalizeGlyphChar(rawCh);
      const glyph = FONT_5X7[ch] ?? FONT_5X7[" "];
      if (!glyph) continue;
      for (let r = 0; r < 7; r++) {
        const rowBits = glyph[r] ?? 0;
        for (let c = 0; c < 5; c++) {
          if (((rowBits >> (4 - c)) & 1) === 1) {
            this.setPixel(curX + c, startY + r, on);
          }
        }
      }
      curX += 6;
    }
  }

  /**
   * Converts grayscale luminance values (`0..255`) using Floyd-Steinberg error diffusion.
   */
  fromGrayscaleWithFloydSteinberg(luma: Uint8Array, threshold = 128): void {
    const expected = this.width * this.height;
    if (luma.byteLength !== expected) {
      throw new Error(`Expected ${expected} grayscale pixels, got ${luma.byteLength}.`);
    }
    const clampedThreshold = Math.max(0, Math.min(255, Math.round(threshold)));
    const work = new Float32Array(luma.byteLength);
    for (let i = 0; i < luma.byteLength; i++) {
      work[i] = luma[i] ?? 0;
    }

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        const oldVal = work[idx] ?? 0;
        const newVal = oldVal >= clampedThreshold ? 255 : 0;
        this.pixels[idx] = newVal === 255 ? 1 : 0;
        const err = oldVal - newVal;

        if (x + 1 < this.width) {
          work[idx + 1] = (work[idx + 1] ?? 0) + (err * 7) / 16;
        }
        if (y + 1 < this.height) {
          if (x > 0) {
            work[idx + this.width - 1] = (work[idx + this.width - 1] ?? 0) + (err * 3) / 16;
          }
          work[idx + this.width] = (work[idx + this.width] ?? 0) + (err * 5) / 16;
          if (x + 1 < this.width) {
            work[idx + this.width + 1] = (work[idx + this.width + 1] ?? 0) + (err * 1) / 16;
          }
        }
      }
    }
  }

  /**
   * Renders the monochrome surface to a tightly packed RGBA buffer (`width * height * 4` bytes).
   */
  toRgba(
    fgRgba: readonly [number, number, number, number] = [235, 246, 255, 255],
    bgRgba: readonly [number, number, number, number] = [8, 11, 16, 255],
  ): Uint8ClampedArray {
    const out = new Uint8ClampedArray(this.width * this.height * 4);
    for (let i = 0; i < this.pixels.length; i++) {
      const c = (this.pixels[i] ?? 0) !== 0 ? fgRgba : bgRgba;
      const off = i * 4;
      out[off] = c[0];
      out[off + 1] = c[1];
      out[off + 2] = c[2];
      out[off + 3] = c[3];
    }
    return out;
  }
}
