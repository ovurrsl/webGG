import { MonochromeOledRaster } from "./oled-common.js";

export const OLED_WIDTH = 128;
export const OLED_HEIGHT = 40;
export const OLED_BYTE_SIZE = 640; // 5 vertical pages * 128 bytes, LSB-first

export class Oled128x40Buffer extends MonochromeOledRaster {
  constructor() {
    super(OLED_WIDTH, OLED_HEIGHT);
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
