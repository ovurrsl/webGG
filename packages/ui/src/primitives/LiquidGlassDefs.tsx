/**
 * Pure clean-room neutral Apple Crystal Liquid Glass SVG optical lens definitions.
 * Generates deterministic rounded-rect SDF displacement maps as uncompressed RGBA PNG
 * data URIs without calling `<canvas>` (so headless unit tests and strict zero-inline-style
 * CSP `img-src 'self' data: blob:` work identically without DOM style attributes).
 */

export interface NeutralLensMapOptions {
  readonly width: number;
  readonly height: number;
  readonly cornerRadiusPx: number;
  readonly bezelPx: number;
  readonly yAspectGain: number;
  readonly superellipseExponent?: number | undefined;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    const idx = (crc ^ (bytes[i] ?? 0)) & 0xff;
    crc = (CRC32_TABLE[idx] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  const MOD = 65521;
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + (bytes[i] ?? 0)) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crcInput = chunk.subarray(4, 8 + data.length);
  view.setUint32(8 + data.length, crc32(crcInput), false);
  return chunk;
}

function encodeUncompressedZlib(rawScanlines: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(rawScanlines.length / maxBlock));
  const out = new Uint8Array(2 + rawScanlines.length + blockCount * 5 + 4);
  // Standard zlib header (CM=8 deflate, CINFO=7 32K window, FCHECK makes 0x7801 % 31 === 0)
  out[0] = 0x78;
  out[1] = 0x01;

  let srcOffset = 0;
  let dstOffset = 2;
  while (srcOffset < rawScanlines.length || dstOffset === 2) {
    const remaining = rawScanlines.length - srcOffset;
    const len = Math.min(maxBlock, remaining);
    const isFinal = srcOffset + len >= rawScanlines.length ? 1 : 0;
    out[dstOffset++] = isFinal;
    out[dstOffset++] = len & 0xff;
    out[dstOffset++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[dstOffset++] = nlen & 0xff;
    out[dstOffset++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(rawScanlines.subarray(srcOffset, srcOffset + len), dstOffset);
      dstOffset += len;
      srcOffset += len;
    }
    if (remaining === 0) break;
  }

  const trailer = adler32(rawScanlines);
  const view = new DataView(out.buffer);
  view.setUint32(dstOffset, trailer, false);
  return out;
}

function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const rowStride = width * 4;
  const scanlines = new Uint8Array(height * (1 + rowStride));
  for (let y = 0; y < height; y++) {
    const scanStart = y * (1 + rowStride);
    scanlines[scanStart] = 0; // filter none
    const srcStart = y * rowStride;
    scanlines.set(rgba.subarray(srcStart, srcStart + rowStride), scanStart + 1);
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const zlibStream = encodeUncompressedZlib(scanlines);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", zlibStream);
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(
    PNG_SIGNATURE.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let pos = 0;
  png.set(PNG_SIGNATURE, pos);
  pos += PNG_SIGNATURE.length;
  png.set(ihdrChunk, pos);
  pos += ihdrChunk.length;
  png.set(idatChunk, pos);
  pos += idatChunk.length;
  png.set(iendChunk, pos);
  return png;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const maybeBuffer = (
    globalThis as { Buffer?: { from(b: Uint8Array): { toString(enc: string): string } } }
  ).Buffer;
  if (typeof globalThis.btoa === "function") {
    let bin = "";
    const chunk = 0x4000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return globalThis.btoa(bin);
  }
  if (maybeBuffer) {
    return maybeBuffer.from(bytes).toString("base64");
  }
  throw new Error("Base64 encoder unavailable");
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Computes raw RGBA pixels for an Apple HIG L_p Superellipse (Squircle) + Fresnel meniscus displacement map.
 * Red encodes X displacement, Green encodes Y displacement, Blue is neutral 128 (zero chromatic dispersion).
 * Center interior pixels (`distInward >= bezelPx`) remain strictly neutral (128, 128, 128, 255) for razor-sharp UI text.
 */
export function computeNeutralLensMapRgba(options: NeutralLensMapOptions): Uint8Array {
  const { width, height, cornerRadiusPx, bezelPx, yAspectGain } = options;
  const p = Math.max(2, options.superellipseExponent ?? 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const innerHalfW = Math.max(1, halfW - cornerRadiusPx);
  const innerHalfH = Math.max(1, halfH - cornerRadiusPx);

  const rgba = new Uint8Array(width * height * 4);

  for (let py = 0; py < height; py++) {
    const cy = py + 0.5 - halfH;
    const signY = cy < 0 ? -1 : 1;
    const qy = Math.abs(cy) - innerHalfH;

    for (let px = 0; px < width; px++) {
      const cx = px + 0.5 - halfW;
      const signX = cx < 0 ? -1 : 1;
      const qx = Math.abs(cx) - innerHalfW;

      const mx = Math.max(qx, 0);
      const my = Math.max(qy, 0);
      const inCorner = mx > 0 || my > 0;
      const outsideDist = inCorner
        ? (mx ** p + my ** p) ** (1 / p) - cornerRadiusPx
        : Math.max(qx, qy) - cornerRadiusPx;
      const distInward = -outsideDist;

      const idx = (py * width + px) * 4;
      if (distInward >= bezelPx) {
        rgba[idx] = 128;
        rgba[idx + 1] = 128;
        rgba[idx + 2] = 128;
        rgba[idx + 3] = 255;
        continue;
      }

      let nx = 0;
      let ny = 0;
      if (inCorner) {
        const gx = signX * mx ** (p - 1);
        const gy = signY * my ** (p - 1);
        const len = Math.hypot(gx, gy) || 1;
        nx = gx / len;
        ny = gy / len;
      } else if (qx >= qy) {
        nx = signX;
      } else {
        ny = signY;
      }

      const t = Math.min(1, Math.max(0, 1 - distInward / bezelPx));
      const convex = 1 - Math.sqrt(Math.max(0, 1 - t * t));
      const fresnel = 0.04 + 0.96 * t ** 3.2;
      const mag = 0.72 * convex + 0.28 * fresnel;

      rgba[idx] = clampByte(128 - nx * mag * 127);
      rgba[idx + 1] = clampByte(128 - ny * Math.min(1, mag * yAspectGain) * 127);
      rgba[idx + 2] = 128;
      rgba[idx + 3] = 255;
    }
  }

  return rgba;
}

/**
 * Generates an uncompressed RGBA PNG data URI from a Superellipse + Fresnel lens map.
 */
export function buildNeutralLensMapDataUri(options: NeutralLensMapOptions): string {
  const rgba = computeNeutralLensMapRgba(options);
  const pngBytes = encodeRgbaPng(options.width, options.height, rgba);
  return `data:image/png;base64,${uint8ToBase64(pngBytes)}`;
}

const HUD_LENS_DATA_URI = buildNeutralLensMapDataUri({
  width: 256,
  height: 48,
  cornerRadiusPx: 14,
  bezelPx: 14,
  yAspectGain: 2.2,
  superellipseExponent: 4,
});

const DOCK_LENS_DATA_URI = buildNeutralLensMapDataUri({
  width: 256,
  height: 96,
  cornerRadiusPx: 16,
  bezelPx: 16,
  yAspectGain: 1.6,
  superellipseExponent: 4,
});

export function LiquidGlassDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      className="webgg-liquid-svg-defs"
    >
      <defs>
        <filter
          id="webgg-liquid-refract-hud"
          x="0"
          y="0"
          width="1"
          height="1"
          filterUnits="objectBoundingBox"
          primitiveUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={HUD_LENS_DATA_URI}
            x="0"
            y="0"
            width="1"
            height="1"
            preserveAspectRatio="none"
            result="lensMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="lensMap"
            scale="0.022"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter
          id="webgg-liquid-refract-dock"
          x="0"
          y="0"
          width="1"
          height="1"
          filterUnits="objectBoundingBox"
          primitiveUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={DOCK_LENS_DATA_URI}
            x="0"
            y="0"
            width="1"
            height="1"
            preserveAspectRatio="none"
            result="lensMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="lensMap"
            scale="0.02"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
