import type { MonochromeOledRaster } from "./oled-common.js";

/** Unifont glyph height in pixels (both 8x16 narrow and 16x16 wide glyphs). */
export const UNIFONT_GLYPH_HEIGHT = 16;

const FALLBACK_CODEPOINT = 0x3f; // "?"

const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_LOOKUP: Readonly<Record<string, number>> = Object.fromEntries(
  Array.from(B64_ALPHABET, (ch, i) => [ch, i] as const),
);

/** Pure base64 decoder (no `atob`/`Buffer`) so the font works in Node, Workers and browsers alike. */
function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let o = 0;
  for (const ch of clean) {
    const v = B64_LOOKUP[ch];
    if (v === undefined) throw new Error(`Invalid base64 character "${ch}" in Unifont glyph data.`);
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

/**
 * Parses generated `"<hex codepoint>:<base64>"` entries into a glyph map
 * (`16 B` = 8x16 narrow glyph, `32 B` = 16x16 wide glyph).
 */
export function parseUnifontGlyphEntries(
  entries: readonly string[],
): ReadonlyMap<number, Uint8Array> {
  const map = new Map<number, Uint8Array>();
  for (const entry of entries) {
    const sep = entry.indexOf(":");
    if (sep <= 0) continue;
    const cp = Number.parseInt(entry.slice(0, sep), 16);
    const glyph = decodeBase64(entry.slice(sep + 1));
    if (!Number.isFinite(cp) || (glyph.byteLength !== 16 && glyph.byteLength !== 32)) {
      throw new Error(`Malformed Unifont glyph entry "${entry.slice(0, 16)}".`);
    }
    map.set(cp, glyph);
  }
  return map;
}

let glyphMapPromise: Promise<ReadonlyMap<number, Uint8Array>> | null = null;

/**
 * Lazily loads (and caches) the GNU Unifont 15.1.04 subset (U+0020..U+024F, U+2000..U+27BF; SIL OFL v1.1)
 * through a dynamic `import()` so the ~100 KB glyph table stays out of the initial bundle.
 */
export function loadUnifontGlyphMap(): Promise<ReadonlyMap<number, Uint8Array>> {
  if (!glyphMapPromise) {
    glyphMapPromise = import("./unifont-glyphs.data.js")
      .then((mod) => parseUnifontGlyphEntries(mod.UNIFONT_GLYPH_ENTRIES))
      .catch((err: unknown) => {
        glyphMapPromise = null;
        throw err;
      });
  }
  return glyphMapPromise;
}

/** Pixel width a glyph map would advance for `text` (8 px narrow, 16 px wide, `?` fallback). */
export function measureUnifontText(
  text: string,
  glyphMap: ReadonlyMap<number, Uint8Array>,
): number {
  let width = 0;
  for (const ch of text.normalize("NFC")) {
    const glyph = resolveGlyph(ch, glyphMap);
    if (glyph) width += glyph.byteLength === 32 ? 16 : 8;
  }
  return width;
}

function resolveGlyph(
  ch: string,
  glyphMap: ReadonlyMap<number, Uint8Array>,
): Uint8Array | undefined {
  const cp = ch.codePointAt(0) ?? FALLBACK_CODEPOINT;
  return glyphMap.get(cp) ?? glyphMap.get(FALLBACK_CODEPOINT);
}

/**
 * Draws UTF-8/UTF-16 text (NFC-normalized, so decomposed Turkish `S\u0327` renders as `Ş`) with
 * Unifont 8x16 / 16x16 glyphs. Only lit glyph pixels are written (transparent background).
 * Unknown codepoints render the `?` glyph.
 *
 * @returns Total horizontal advance in pixels.
 */
export function drawUnifontText(
  buf: MonochromeOledRaster,
  text: string,
  x: number,
  y: number,
  glyphMap: ReadonlyMap<number, Uint8Array>,
  on = true,
): number {
  const startX = Math.round(x);
  const startY = Math.round(y);
  let curX = startX;
  for (const ch of text.normalize("NFC")) {
    const glyph = resolveGlyph(ch, glyphMap);
    if (!glyph) continue;
    const bytesPerRow = glyph.byteLength === 32 ? 2 : 1;
    const glyphWidth = bytesPerRow * 8;
    // Skip glyph rasterization when fully off-screen (still advance the cursor).
    if (curX < buf.width && curX + glyphWidth > 0 && startY < buf.height && startY + 16 > 0) {
      for (let row = 0; row < UNIFONT_GLYPH_HEIGHT; row++) {
        for (let b = 0; b < bytesPerRow; b++) {
          const bits = glyph[row * bytesPerRow + b] ?? 0;
          if (bits === 0) continue;
          for (let bit = 0; bit < 8; bit++) {
            if ((bits & (0x80 >> bit)) !== 0) {
              buf.setPixel(curX + b * 8 + bit, startY + row, on);
            }
          }
        }
      }
    }
    curX += glyphWidth;
  }
  return curX - startX;
}
