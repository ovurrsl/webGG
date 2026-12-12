/**
 * Extracts a compact GNU Unifont 15.1.04 glyph subset for `@webgg/effects` OLED rendering.
 *
 * Source (read-only, SIL Open Font License v1.1 / GNU Unifont 15.1.04):
 *   C:\Program Files\SteelSeries\GG\apps\engine\fonts\unifont_all-15.1.04.hex.gz
 *
 * Usage:
 *   node scripts/extract-unifont-subset.mjs [path/to/unifont_all-15.1.04.hex.gz]
 *
 * Output:
 *   packages/effects/src/oled/unifont-glyphs.data.ts
 *   One `"<hex codepoint>:<base64 glyph bytes>"` string per glyph:
 *   16 B = 8x16 narrow glyph (1 byte per row), 32 B = 16x16 wide glyph (2 bytes per row), MSB = leftmost.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");

const DEFAULT_SOURCE =
  "C:\\Program Files\\SteelSeries\\GG\\apps\\engine\\fonts\\unifont_all-15.1.04.hex.gz";
const SOURCE_PATH = process.argv[2] ?? DEFAULT_SOURCE;
const OUTPUT_PATH = join(REPO_ROOT, "packages", "effects", "src", "oled", "unifont-glyphs.data.ts");

/** Inclusive codepoint ranges packed into the subset. */
const RANGES = [
  // ASCII printable + Latin-1 Supplement + Latin Extended-A/B (full Turkish: U+011E/F, U+0130/1, U+015E/F)
  [0x0020, 0x024f],
  // General Punctuation, Super/Subscripts, Currency, Letterlike, Number Forms, Arrows, Math Operators,
  // Misc Technical, Control Pictures, OCR, Enclosed Alphanumerics, Box Drawing, Block Elements,
  // Geometric Shapes, Misc Symbols, Dingbats, Misc Math Symbols-A, Supplemental Arrows-A
  [0x2000, 0x27bf],
];

function inRanges(cp) {
  return RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
}

const text = gunzipSync(readFileSync(SOURCE_PATH)).toString("latin1");
const entries = [];
let narrow = 0;
let wide = 0;

for (const rawLine of text.split(/\r?\n/)) {
  const sep = rawLine.indexOf(":");
  if (sep <= 0) continue;
  const cp = Number.parseInt(rawLine.slice(0, sep), 16);
  if (!Number.isFinite(cp) || !inRanges(cp)) continue;
  const hex = rawLine.slice(sep + 1).trim();
  if (!/^[0-9A-Fa-f]+$/.test(hex) || (hex.length !== 32 && hex.length !== 64)) {
    throw new Error(`Unexpected Unifont glyph length for U+${cp.toString(16)}: ${hex.length}`);
  }
  if (hex.length === 32) narrow++;
  else wide++;
  entries.push([cp, Buffer.from(hex, "hex").toString("base64")]);
}

entries.sort((a, b) => a[0] - b[0]);

const lines = [
  "/**",
  " * GENERATED FILE — do not edit by hand. Regenerate with `node scripts/extract-unifont-subset.mjs`.",
  " *",
  " * GNU Unifont 15.1.04 glyph subset (U+0020..U+024F, U+2000..U+27BF).",
  " * Copyright (C) Roman Czyborra, Paul Hardy, and the GNU Unifont contributors.",
  " * Licensed under the SIL Open Font License, Version 1.1 (SIL OFL v1.1): https://openfontlicense.org",
  " * (GNU Unifont is dual-licensed GPLv2+ with the GNU font embedding exception / SIL OFL v1.1.)",
  " *",
  ` * Glyphs: ${entries.length} (${narrow} narrow 8x16 = 16 B, ${wide} wide 16x16 = 32 B).`,
  ' * Entry format: "<hex codepoint>:<base64 glyph bytes>", rows top-to-bottom, MSB = leftmost pixel.',
  " */",
  'export const UNIFONT_VERSION = "15.1.04";',
  "",
  "export const UNIFONT_GLYPH_ENTRIES: readonly string[] = [",
  ...entries.map(([cp, b64]) => `  "${cp.toString(16)}:${b64}",`),
  "];",
  "",
];

writeFileSync(OUTPUT_PATH, lines.join("\n"), "utf8");
console.log(
  `Wrote ${entries.length} glyphs (${narrow} narrow, ${wide} wide) to ${OUTPUT_PATH} from ${SOURCE_PATH}`,
);
