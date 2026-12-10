export const OLED_WIDTH = 128;
export const OLED_HEIGHT = 40;
export const OLED_BYTE_SIZE = 640; // 5 vertical pages * 128 bytes, LSB-first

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

export class Oled128x40Buffer {
  private readonly pixels = new Uint8Array(OLED_WIDTH * OLED_HEIGHT);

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
    if (ix < 0 || ix >= OLED_WIDTH || iy < 0 || iy >= OLED_HEIGHT) return;
    this.pixels[iy * OLED_WIDTH + ix] = on ? 1 : 0;
  }

  getPixel(x: number, y: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= OLED_WIDTH || iy < 0 || iy >= OLED_HEIGHT) return false;
    return (this.pixels[iy * OLED_WIDTH + ix] ?? 0) !== 0;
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
   * Converts 128x40 grayscale luminance values (`0..255`) using Floyd-Steinberg error diffusion.
   */
  fromGrayscaleWithFloydSteinberg(luma: Uint8Array, threshold = 128): void {
    if (luma.byteLength !== OLED_WIDTH * OLED_HEIGHT) {
      throw new Error(
        `Expected ${OLED_WIDTH * OLED_HEIGHT} grayscale pixels, got ${luma.byteLength}.`,
      );
    }
    const work = new Float32Array(luma.byteLength);
    for (let i = 0; i < luma.byteLength; i++) {
      work[i] = luma[i] ?? 0;
    }

    for (let y = 0; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        const idx = y * OLED_WIDTH + x;
        const oldVal = work[idx] ?? 0;
        const newVal = oldVal >= threshold ? 255 : 0;
        this.pixels[idx] = newVal === 255 ? 1 : 0;
        const err = oldVal - newVal;

        if (x + 1 < OLED_WIDTH) {
          work[idx + 1] = (work[idx + 1] ?? 0) + (err * 7) / 16;
        }
        if (y + 1 < OLED_HEIGHT) {
          if (x > 0) {
            work[idx + OLED_WIDTH - 1] = (work[idx + OLED_WIDTH - 1] ?? 0) + (err * 3) / 16;
          }
          work[idx + OLED_WIDTH] = (work[idx + OLED_WIDTH] ?? 0) + (err * 5) / 16;
          if (x + 1 < OLED_WIDTH) {
            work[idx + OLED_WIDTH + 1] = (work[idx + OLED_WIDTH + 1] ?? 0) + (err * 1) / 16;
          }
        }
      }
    }
  }

  /**
   * Encodes pixels to Apex Pro Gen 3 hardware layout:
   * 5 vertical pages x 128 bytes, LSB-first (`byteIndex = (y >> 3) * 128 + x`, `bitMask = 1 << (y & 7)`).
   */
  packVerticalPages640(): Uint8Array {
    const out = new Uint8Array(OLED_BYTE_SIZE);
    for (let y = 0; y < OLED_HEIGHT; y++) {
      const pageOffset = (y >> 3) * OLED_WIDTH;
      const bitMask = 1 << (y & 7);
      for (let x = 0; x < OLED_WIDTH; x++) {
        if ((this.pixels[y * OLED_WIDTH + x] ?? 0) !== 0) {
          const byteIndex = pageOffset + x;
          out[byteIndex] = (out[byteIndex] ?? 0) | bitMask;
        }
      }
    }
    return out;
  }

  static unpackVerticalPages640(bytes640: Uint8Array): Oled128x40Buffer {
    if (bytes640.byteLength !== OLED_BYTE_SIZE) {
      throw new Error(`Expected ${OLED_BYTE_SIZE} OLED bytes, received ${bytes640.byteLength}.`);
    }
    const buf = new Oled128x40Buffer();
    for (let y = 0; y < OLED_HEIGHT; y++) {
      const pageOffset = (y >> 3) * OLED_WIDTH;
      const bitMask = 1 << (y & 7);
      for (let x = 0; x < OLED_WIDTH; x++) {
        const byteVal = bytes640[pageOffset + x] ?? 0;
        buf.setPixel(x, y, (byteVal & bitMask) !== 0);
      }
    }
    return buf;
  }
}
