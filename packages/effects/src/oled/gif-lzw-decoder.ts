import { OLED_HEIGHT, OLED_WIDTH } from "./oled-128x40.js";
import { NOVA_OLED_BYTE_SIZE, NOVA_OLED_HEIGHT, NOVA_OLED_WIDTH } from "./oled-128x64.js";
import { rgbaToOled128x40, rgbaToOled128x64 } from "./oled-widgets.js";

/** One fully composited GIF frame (logical screen size, tightly packed RGBA). */
export interface DecodedGifFrame {
  readonly rgba: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly delayMs: number;
}

export type GifOledTarget = "128x40" | "128x64";

/** Safety caps against decompression bombs on user uploads. */
export const GIF_MAX_DIMENSION = 2048;
export const GIF_DEFAULT_MAX_FRAMES = 300;
/** Browsers clamp GIF delays of `0..1` cs to 100 ms; mirror that so frames never spin at 0 ms. */
export const GIF_MIN_DELAY_FALLBACK_MS = 100;

const LZW_MAX_CODES = 4096;

class GifReader {
  pos = 0;
  constructor(private readonly bytes: Uint8Array) {}

  get remaining(): number {
    return this.bytes.byteLength - this.pos;
  }

  u8(what: string): number {
    if (this.pos >= this.bytes.byteLength) {
      throw new Error(
        `Truncated GIF: unexpected end of data while reading ${what} at byte ${this.pos}.`,
      );
    }
    return this.bytes[this.pos++] ?? 0;
  }

  u16(what: string): number {
    const lo = this.u8(what);
    return lo | (this.u8(what) << 8);
  }

  take(n: number, what: string): Uint8Array {
    if (n > this.remaining) {
      throw new Error(
        `Truncated GIF: ${what} needs ${n} B at byte ${this.pos}, only ${this.remaining} B left.`,
      );
    }
    const out = this.bytes.subarray(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }

  /** Reads a data sub-block chain until the 0-length terminator. Each iteration consumes >= 1 byte. */
  subBlocks(what: string): Uint8Array {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const size = this.u8(`${what} sub-block size`);
      if (size === 0) break;
      const chunk = this.take(size, `${what} sub-block`);
      chunks.push(chunk);
      total += size;
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.byteLength;
    }
    return out;
  }

  skipSubBlocks(what: string): void {
    for (;;) {
      const size = this.u8(`${what} sub-block size`);
      if (size === 0) return;
      this.take(size, `${what} sub-block`);
    }
  }
}

function readColorTable(reader: GifReader, sizeField: number, what: string): Uint8Array {
  const entries = 1 << ((sizeField & 0x07) + 1);
  return reader.take(entries * 3, what).slice();
}

/**
 * Pure-TS GIF LZW decompressor (variable code width 3..12 bits, LSB-first).
 * Bounded: every loop iteration consumes input bits or emits pixels; throws on corrupt/truncated data.
 */
export function decodeGifLzw(
  data: Uint8Array,
  minCodeSize: number,
  pixelCount: number,
): Uint8Array {
  if (minCodeSize < 2 || minCodeSize > 8) {
    throw new Error(`Invalid GIF LZW minimum code size ${minCodeSize} (expected 2..8).`);
  }
  const out = new Uint8Array(pixelCount);
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const prefix = new Int16Array(LZW_MAX_CODES);
  const suffix = new Uint8Array(LZW_MAX_CODES);
  const stack = new Uint8Array(LZW_MAX_CODES + 1);
  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
  }

  let codeSize = minCodeSize + 1;
  let nextCode = clearCode + 2;
  let prevCode = -1;
  let firstChar = 0;
  let acc = 0;
  let bits = 0;
  let inPos = 0;
  let outPos = 0;
  let sawEoi = false;

  while (outPos < pixelCount) {
    while (bits < codeSize && inPos < data.byteLength) {
      acc |= (data[inPos++] ?? 0) << bits;
      bits += 8;
    }
    if (bits < codeSize) break; // input exhausted
    const code = acc & ((1 << codeSize) - 1);
    acc >>>= codeSize;
    bits -= codeSize;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      nextCode = clearCode + 2;
      prevCode = -1;
      continue;
    }
    if (code === eoiCode) {
      sawEoi = true;
      break;
    }
    if (prevCode === -1) {
      if (code >= clearCode) {
        throw new Error(`Corrupt GIF LZW stream: first code ${code} after clear is not a literal.`);
      }
      out[outPos++] = code;
      firstChar = code;
      prevCode = code;
      continue;
    }
    if (code > nextCode || (code === nextCode && nextCode >= LZW_MAX_CODES)) {
      throw new Error(`Corrupt GIF LZW stream: code ${code} exceeds next table slot ${nextCode}.`);
    }

    let sp = 0;
    let cur = code;
    if (code === nextCode) {
      // KwKwK: string(prev) + firstChar(string(prev))
      stack[sp++] = firstChar;
      cur = prevCode;
    }
    while (cur >= clearCode) {
      if (sp >= LZW_MAX_CODES) {
        throw new Error("Corrupt GIF LZW stream: dictionary chain loop detected.");
      }
      stack[sp++] = suffix[cur] ?? 0;
      cur = prefix[cur] ?? 0;
    }
    firstChar = cur;
    stack[sp++] = cur;

    if (nextCode < LZW_MAX_CODES) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode === 1 << codeSize && codeSize < 12) codeSize++;
    }
    while (sp > 0 && outPos < pixelCount) {
      out[outPos++] = stack[--sp] ?? 0;
    }
    prevCode = code;
  }

  if (outPos < pixelCount && !sawEoi) {
    throw new Error(
      `Truncated GIF LZW image data: decoded ${outPos}/${pixelCount} pixels before data ended.`,
    );
  }
  return out;
}

function deinterlace(indices: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(indices.byteLength);
  let src = 0;
  const passes: readonly (readonly [number, number])[] = [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ];
  for (const [start, step] of passes) {
    for (let y = start; y < height; y += step) {
      out.set(indices.subarray(src * width, (src + 1) * width), y * width);
      src++;
    }
  }
  return out;
}

const FALLBACK_PALETTE: Uint8Array = (() => {
  const p = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) p.fill(i, i * 3, i * 3 + 3);
  return p;
})();

/**
 * Decodes an (animated) GIF87a/GIF89a into fully composited RGBA frames, honoring
 * Graphic Control Extension delays, transparency and disposal methods 0-3.
 *
 * @throws Error with a descriptive message on non-GIF, truncated or corrupt input.
 */
export function decodeAnimatedGif(
  bytes: Uint8Array,
  maxFrames = GIF_DEFAULT_MAX_FRAMES,
): readonly DecodedGifFrame[] {
  if (bytes.byteLength < 13) {
    throw new Error(`Not a GIF: expected at least 13 header bytes, got ${bytes.byteLength}.`);
  }
  const sig = String.fromCharCode(...bytes.subarray(0, 6));
  if (sig !== "GIF89a" && sig !== "GIF87a") {
    throw new Error(`Not a GIF: missing "GIF89a"/"GIF87a" signature.`);
  }
  const frameLimit = Math.max(
    1,
    Math.floor(Number.isNaN(maxFrames) ? GIF_DEFAULT_MAX_FRAMES : maxFrames),
  );
  const reader = new GifReader(bytes);
  reader.pos = 6;
  const width = reader.u16("logical screen width");
  const height = reader.u16("logical screen height");
  const lsdPacked = reader.u8("logical screen flags");
  reader.u8("background color index");
  reader.u8("pixel aspect ratio");
  if (width < 1 || height < 1 || width > GIF_MAX_DIMENSION || height > GIF_MAX_DIMENSION) {
    throw new Error(
      `Unsupported GIF logical screen ${width}x${height} (allowed 1..${GIF_MAX_DIMENSION}).`,
    );
  }
  const globalPalette =
    (lsdPacked & 0x80) !== 0 ? readColorTable(reader, lsdPacked, "global color table") : null;

  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: DecodedGifFrame[] = [];
  let delayCs = 0;
  let transparentIndex = -1;
  let disposal = 0;

  // Each iteration consumes at least one byte (block introducer), so the loop is bounded by input size.
  while (frames.length < frameLimit) {
    const introducer = reader.u8("block introducer (missing trailer 0x3B?)");
    if (introducer === 0x3b) break;

    if (introducer === 0x21) {
      const label = reader.u8("extension label");
      if (label === 0xf9) {
        const gce = reader.subBlocks("graphic control extension");
        if (gce.byteLength < 4) {
          throw new Error(`Corrupt GIF: graphic control extension has ${gce.byteLength} B (< 4).`);
        }
        const packed = gce[0] ?? 0;
        disposal = (packed >> 2) & 0x07;
        delayCs = (gce[1] ?? 0) | ((gce[2] ?? 0) << 8);
        transparentIndex = (packed & 0x01) !== 0 ? (gce[3] ?? 0) : -1;
      } else {
        reader.skipSubBlocks(`extension 0x${label.toString(16)}`);
      }
      continue;
    }

    if (introducer !== 0x2c) {
      throw new Error(
        `Corrupt GIF: unknown block introducer 0x${introducer.toString(16)} at byte ${reader.pos - 1}.`,
      );
    }

    const left = reader.u16("image left");
    const top = reader.u16("image top");
    const fw = reader.u16("image width");
    const fh = reader.u16("image height");
    const imgPacked = reader.u8("image flags");
    if (fw < 1 || fh < 1 || fw > GIF_MAX_DIMENSION || fh > GIF_MAX_DIMENSION) {
      throw new Error(`Unsupported GIF frame size ${fw}x${fh}.`);
    }
    const localPalette =
      (imgPacked & 0x80) !== 0 ? readColorTable(reader, imgPacked, "local color table") : null;
    const interlaced = (imgPacked & 0x40) !== 0;
    const minCodeSize = reader.u8("LZW minimum code size");
    const lzwData = reader.subBlocks("image data");
    let indices = decodeGifLzw(lzwData, minCodeSize, fw * fh);
    if (interlaced) indices = deinterlace(indices, fw, fh);

    const palette = localPalette ?? globalPalette ?? FALLBACK_PALETTE;
    const paletteEntries = palette.byteLength / 3;
    const saved = disposal === 3 ? canvas.slice() : null;

    for (let y = 0; y < fh; y++) {
      const cy = top + y;
      if (cy >= height) break;
      for (let x = 0; x < fw; x++) {
        const cx = left + x;
        if (cx >= width) break;
        const idx = indices[y * fw + x] ?? 0;
        if (idx === transparentIndex) continue;
        const off = (cy * width + cx) * 4;
        if (idx < paletteEntries) {
          canvas[off] = palette[idx * 3] ?? 0;
          canvas[off + 1] = palette[idx * 3 + 1] ?? 0;
          canvas[off + 2] = palette[idx * 3 + 2] ?? 0;
        } else {
          canvas[off] = 0;
          canvas[off + 1] = 0;
          canvas[off + 2] = 0;
        }
        canvas[off + 3] = 255;
      }
    }

    frames.push({
      rgba: canvas.slice(),
      width,
      height,
      delayMs: delayCs <= 1 ? GIF_MIN_DELAY_FALLBACK_MS : delayCs * 10,
    });

    if (disposal === 2) {
      for (let y = top; y < Math.min(height, top + fh); y++) {
        const rowStart = (y * width + left) * 4;
        const rowEnd = (y * width + Math.min(width, left + fw)) * 4;
        if (rowEnd > rowStart) canvas.fill(0, rowStart, rowEnd);
      }
    } else if (disposal === 3 && saved) {
      canvas.set(saved);
    }
    // GCE values apply to the next image only.
    delayCs = 0;
    transparentIndex = -1;
    disposal = 0;
  }

  if (frames.length === 0) {
    throw new Error("GIF contains no image frames.");
  }
  return frames;
}

/**
 * Resamples RGBA (composited over black) into a `dw x dh` RGBA canvas with aspect-preserving
 * letterboxing: box/area averaging when downscaling, bilinear filtering when upscaling.
 */
export function resampleRgbaContain(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Uint8ClampedArray {
  if (src.byteLength !== sw * sh * 4) {
    throw new Error(`Expected ${sw * sh * 4} RGBA bytes for ${sw}x${sh}, got ${src.byteLength}.`);
  }
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  const scale = Math.min(dw / sw, dh / sh);
  const tw = Math.max(1, Math.min(dw, Math.round(sw * scale)));
  const th = Math.max(1, Math.min(dh, Math.round(sh * scale)));
  const ox = Math.floor((dw - tw) / 2);
  const oy = Math.floor((dh - th) / 2);
  const sx = sw / tw;
  const sy = sh / th;

  const premul = (x: number, y: number, c: number): number => {
    const off = (y * sw + x) * 4;
    return ((src[off + c] ?? 0) * (src[off + 3] ?? 0)) / 255;
  };

  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      const dOff = ((oy + ty) * dw + (ox + tx)) * 4;
      for (let c = 0; c < 3; c++) {
        let value: number;
        if (sx > 1 || sy > 1) {
          // Box filter with fractional edge coverage.
          const x0 = tx * sx;
          const x1 = x0 + sx;
          const y0 = ty * sy;
          const y1 = y0 + sy;
          let sum = 0;
          let wsum = 0;
          for (let py = Math.floor(y0); py < Math.min(sh, Math.ceil(y1)); py++) {
            const wy = Math.min(y1, py + 1) - Math.max(y0, py);
            for (let px = Math.floor(x0); px < Math.min(sw, Math.ceil(x1)); px++) {
              const wx = Math.min(x1, px + 1) - Math.max(x0, px);
              const w = wx * wy;
              sum += premul(px, py, c) * w;
              wsum += w;
            }
          }
          value = wsum > 0 ? sum / wsum : 0;
        } else {
          // Bilinear sample at the destination pixel center.
          const fx = Math.max(0, Math.min(sw - 1, (tx + 0.5) * sx - 0.5));
          const fy = Math.max(0, Math.min(sh - 1, (ty + 0.5) * sy - 0.5));
          const x0 = Math.floor(fx);
          const y0 = Math.floor(fy);
          const x1 = Math.min(sw - 1, x0 + 1);
          const y1 = Math.min(sh - 1, y0 + 1);
          const ax = fx - x0;
          const ay = fy - y0;
          const top = premul(x0, y0, c) * (1 - ax) + premul(x1, y0, c) * ax;
          const bottom = premul(x0, y1, c) * (1 - ax) + premul(x1, y1, c) * ax;
          value = top * (1 - ay) + bottom * ay;
        }
        out[dOff + c] = value;
      }
    }
  }
  return out;
}

/**
 * Letterboxes, resamples and Floyd-Steinberg dithers decoded GIF frames into packed OLED frames:
 * - `"128x40"` → Apex Pro 640 B vertical pages (`Oled128x40Buffer.packVerticalPages640`).
 * - `"128x64"` → Nova Pro 1024 B = the two 512 B `0x93` strip payloads (left strip, then right strip,
 *   column-major LSB-first) without their 5 B headers.
 */
export function ditherGifFramesToOled(
  frames: readonly DecodedGifFrame[],
  target: GifOledTarget,
  threshold = 128,
): readonly { packed: Uint8Array; delayMs: number }[] {
  return frames.map((frame) => {
    if (target === "128x40") {
      const rgba = resampleRgbaContain(
        frame.rgba,
        frame.width,
        frame.height,
        OLED_WIDTH,
        OLED_HEIGHT,
      );
      return {
        packed: rgbaToOled128x40(rgba, threshold).packVerticalPages640(),
        delayMs: frame.delayMs,
      };
    }
    const rgba = resampleRgbaContain(
      frame.rgba,
      frame.width,
      frame.height,
      NOVA_OLED_WIDTH,
      NOVA_OLED_HEIGHT,
    );
    const [left, right] = rgbaToOled128x64(rgba, threshold).packNovaProFeatureStrips();
    const packed = new Uint8Array(NOVA_OLED_BYTE_SIZE);
    packed.set(left.subarray(5), 0);
    packed.set(right.subarray(5), NOVA_OLED_BYTE_SIZE / 2);
    return { packed, delayMs: frame.delayMs };
  });
}
