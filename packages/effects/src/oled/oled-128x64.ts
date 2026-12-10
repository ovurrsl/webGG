import { MonochromeOledRaster } from "./oled-common.js";

export const NOVA_OLED_WIDTH = 128;
export const NOVA_OLED_HEIGHT = 64;
export const NOVA_OLED_BYTE_SIZE = 1024;
export const NOVA_OLED_STRIP_WIDTH = 64;
export const NOVA_OLED_STRIP_BYTES = 512;
export const NOVA_OLED_FEATURE_PAYLOAD_BYTES = 517;

/**
 * Clean-room 128x64 monochrome OLED buffer for Arctis Nova Pro Base Station (`ReportID 0x06`, opcode `0x93`).
 */
export class Oled128x64Buffer extends MonochromeOledRaster {
  constructor() {
    super(NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT);
  }

  /**
   * Packs the 128x64 frame into two 517-byte `0x93` feature payloads:
   * `[0x93, 0, 0, 64, 64, ...512B]` and `[0x93, 64, 0, 64, 64, ...512B]`.
   * Each strip uses column-major LSB-first packing (`bytesPerCol = paddedH >> 3`).
   */
  packNovaProFeatureStrips(): readonly [Uint8Array, Uint8Array] {
    return [this.packStrip(0, 0, 64, 64), this.packStrip(64, 0, 64, 64)];
  }

  private packStrip(dstX: number, dstY: number, w: number, paddedH: number): Uint8Array {
    const bytesPerCol = paddedH >> 3;
    const out = new Uint8Array(5 + w * bytesPerCol);
    out[0] = 0x93;
    out[1] = dstX;
    out[2] = dstY;
    out[3] = w;
    out[4] = paddedH;

    for (let col = 0; col < w; col++) {
      const x = dstX + col;
      const colBase = 5 + col * bytesPerCol;
      for (let yOff = 0; yOff < paddedH; yOff++) {
        const y = dstY + yOff;
        if (this.getPixel(x, y)) {
          const byteIndex = colBase + (yOff >> 3);
          out[byteIndex] = (out[byteIndex] ?? 0) | (1 << (yOff & 7));
        }
      }
    }
    return out;
  }

  /**
   * Unpacks one or more `0x93` feature payloads back into an `Oled128x64Buffer` for UI/3D preview.
   */
  static unpackNovaProFeatureStrips(strips: readonly Uint8Array[]): Oled128x64Buffer {
    const buf = new Oled128x64Buffer();
    for (const strip of strips) {
      if (strip.byteLength < 6 || strip[0] !== 0x93) {
        throw new Error(`Invalid Nova Pro OLED 0x93 strip header (len=${strip.byteLength}).`);
      }
      const dstX = strip[1] ?? 0;
      const dstY = strip[2] ?? 0;
      const w = strip[3] ?? 0;
      const paddedH = strip[4] ?? 0;
      if (
        w < 1 ||
        w > 64 ||
        paddedH < 8 ||
        paddedH > 64 ||
        paddedH % 8 !== 0 ||
        dstX + w > NOVA_OLED_WIDTH ||
        dstY + paddedH > NOVA_OLED_HEIGHT
      ) {
        throw new Error(
          `Nova Pro OLED strip geometry out of bounds (dstX=${dstX}, dstY=${dstY}, w=${w}, paddedH=${paddedH}).`,
        );
      }
      const bytesPerCol = paddedH >> 3;
      const needed = 5 + w * bytesPerCol;
      if (strip.byteLength < needed) {
        throw new Error(
          `Truncated Nova Pro OLED strip (expected >= ${needed} B, got ${strip.byteLength} B).`,
        );
      }
      for (let col = 0; col < w; col++) {
        const colBase = 5 + col * bytesPerCol;
        for (let yOff = 0; yOff < paddedH; yOff++) {
          const byteVal = strip[colBase + (yOff >> 3)] ?? 0;
          const on = (byteVal & (1 << (yOff & 7))) !== 0;
          buf.setPixel(dstX + col, dstY + yOff, on);
        }
      }
    }
    return buf;
  }
}
