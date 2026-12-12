import { clampByte, hslToRgb, type RgbTriplet } from "./rgb-effects.js";

export type PrismTemplateId =
  | "rainbow_wave"
  | "disco_mode"
  | "vaporwave"
  | "aurora"
  | "solar"
  | "breathing"
  | "color_shift"
  | "reactive"
  | "cyberpunk"
  | "ember"
  | "ambilight"
  | "audio_spectrum";

export interface PrismTemplate {
  readonly id: PrismTemplateId;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly source: "prism" | "engine" | "reactive";
}

export const PRISM_TEMPLATES: readonly PrismTemplate[] = [
  { id: "rainbow_wave", nameTr: "Gökkuşağı Dalgası", nameEn: "Rainbow Wave", source: "prism" },
  { id: "disco_mode", nameTr: "Disko Modu", nameEn: "Disco Mode", source: "prism" },
  { id: "vaporwave", nameTr: "Vaporwave", nameEn: "Vaporwave", source: "prism" },
  { id: "aurora", nameTr: "Kutup Işıkları", nameEn: "Aurora", source: "prism" },
  { id: "solar", nameTr: "Güneş Patlaması", nameEn: "Solar", source: "prism" },
  { id: "breathing", nameTr: "Nefes", nameEn: "Breathing", source: "engine" },
  { id: "color_shift", nameTr: "Renk Geçişi", nameEn: "Color Shift", source: "engine" },
  { id: "reactive", nameTr: "Tepkisel Dalga", nameEn: "Reactive Ripple", source: "reactive" },
  { id: "cyberpunk", nameTr: "Siberpunk", nameEn: "Cyberpunk", source: "prism" },
  { id: "ember", nameTr: "Kor Ateşi", nameEn: "Ember", source: "prism" },
  { id: "ambilight", nameTr: "Ekran Ambiyansı", nameEn: "Ambilight", source: "engine" },
  { id: "audio_spectrum", nameTr: "Ses Spektrumu", nameEn: "Audio Spectrum", source: "engine" },
];

/** A device footprint on the 2D desk canvas (arbitrary units; normalized against the bounding box). */
export interface DeviceDeskPlacement {
  readonly logicalId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const AMBILIGHT_GRID_WIDTH = 32;
export const AMBILIGHT_GRID_HEIGHT = 18;

type Rgb = readonly [number, number, number];

function unit(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

function safeByte(n: number): number {
  return Number.isFinite(n) ? clampByte(n) : 0;
}

function phase(t: number, periodMs: number): number {
  return (((t % periodMs) + periodMs) % periodMs) / periodMs;
}

function toTriplet(c: Rgb): RgbTriplet {
  return { r: safeByte(c[0]), g: safeByte(c[1]), b: safeByte(c[2]) };
}

function fromTriplet(c: RgbTriplet): Rgb {
  return [safeByte(c.r), safeByte(c.g), safeByte(c.b)];
}

function mix(a: Rgb, b: Rgb, f: number): Rgb {
  const k = unit(f);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function scale(c: Rgb, f: number): Rgb {
  return [c[0] * f, c[1] * f, c[2] * f];
}

function hsl(hueDeg: number, sat: number, light: number): Rgb {
  return fromTriplet(hslToRgb(hueDeg, sat, light));
}

/** Deterministic integer hash → `[0, 1)` (no `Math.random`, so frames are reproducible). */
function hash01(a: number, b: number, c: number): number {
  let h =
    Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Piecewise-linear gradient over evenly spaced color stops. */
function gradient(stops: readonly Rgb[], f: number): Rgb {
  const first = stops[0] ?? [0, 0, 0];
  if (stops.length < 2) return first;
  const pos = unit(f) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  return mix(stops[i] ?? first, stops[i + 1] ?? first, pos - i);
}

function sampleAmbilight(rgba: Uint8ClampedArray, nx: number, ny: number): Rgb {
  const w = AMBILIGHT_GRID_WIDTH;
  const h = AMBILIGHT_GRID_HEIGHT;
  const fx = nx * (w - 1);
  const fy = ny * (h - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const ax = fx - x0;
  const ay = fy - y0;
  const px = (x: number, y: number): Rgb => {
    const off = (y * w + x) * 4;
    const a = (rgba[off + 3] ?? 255) / 255;
    return [(rgba[off] ?? 0) * a, (rgba[off + 1] ?? 0) * a, (rgba[off + 2] ?? 0) * a];
  };
  return mix(mix(px(x0, y0), px(x1, y0), ax), mix(px(x0, y1), px(x1, y1), ax), ay);
}

function sampleFft(bins: Uint8Array, nx: number): number {
  if (bins.length === 1) return (bins[0] ?? 0) / 255;
  const f = nx * (bins.length - 1);
  const i = Math.floor(f);
  const a = bins[i] ?? 0;
  const b = bins[Math.min(bins.length - 1, i + 1)] ?? a;
  return (a + (b - a) * (f - i)) / 255;
}

const VAPOR_STOPS: readonly Rgb[] = [
  [255, 113, 206],
  [185, 103, 255],
  [1, 205, 254],
];
const CYBER_STOPS: readonly Rgb[] = [
  [255, 0, 170],
  [0, 240, 255],
  [252, 238, 10],
  [255, 0, 170],
];
const EMBER_STOPS: readonly Rgb[] = [
  [40, 0, 0],
  [200, 30, 0],
  [255, 140, 10],
  [255, 220, 120],
];
const SOLAR_STOPS: readonly Rgb[] = [
  [255, 240, 150],
  [255, 170, 20],
  [230, 60, 0],
  [90, 8, 0],
  [10, 0, 0],
];
const AURORA_SKY: Rgb = [2, 6, 24];

/**
 * Evaluates a 2D PrismSync template at a normalized desk position (`normX`, `normY` in `0..1`,
 * origin top-left). Pure and deterministic: identical inputs always yield the identical color.
 *
 * - `ambilight` bilinearly samples a 32x18 RGBA screen capture (`2304 B`); falls back to `baseColor`.
 * - `audio_spectrum` maps FFT magnitudes (`0..255`, low → high frequency across X) to bars rising from
 *   the bottom edge; unlit/absent regions glow at 8 % of `baseColor`.
 */
export function evaluatePrismSpatialPoint(
  templateId: PrismTemplateId,
  normX: number,
  normY: number,
  elapsedMs: number,
  baseColor: RgbTriplet,
  ambilightRgba32x18?: Uint8ClampedArray,
  fftBins?: Uint8Array,
): RgbTriplet {
  const x = unit(normX);
  const y = unit(normY);
  const t = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  const base = fromTriplet(baseColor);

  switch (templateId) {
    case "rainbow_wave":
      return toTriplet(hsl(x * 360 + y * 60 - phase(t, 4000) * 360, 1, 0.5));

    case "disco_mode": {
      const step = Math.floor(t / 300);
      const cx = Math.min(5, Math.floor(x * 6));
      const cy = Math.min(2, Math.floor(y * 3));
      const hue = hash01(cx, cy, step) * 360;
      const flash = hash01(cx + 17, cy + 31, step) > 0.3 ? 0.5 : 0.12;
      return toTriplet(hsl(hue, 1, flash));
    }

    case "vaporwave": {
      const f = y + 0.15 * Math.sin(2 * Math.PI * (x + phase(t, 6000)));
      return toTriplet(gradient(VAPOR_STOPS, f));
    }

    case "aurora": {
      const wave = 0.5 + 0.5 * Math.sin(2 * Math.PI * (x * 1.5 + phase(t, 8000)));
      const center = 0.3 + 0.3 * wave;
      const intensity = Math.exp(-(((y - center) / 0.22) ** 2));
      return toTriplet(mix(AURORA_SKY, hsl(120 + 80 * wave, 0.9, 0.5), intensity));
    }

    case "solar": {
      const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * phase(t, 3000));
      const dist = Math.hypot(x - 0.5, (y - 0.5) * 0.6);
      return toTriplet(gradient(SOLAR_STOPS, dist / (0.45 + 0.15 * pulse)));
    }

    case "breathing": {
      const wave = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase(t, 3000)));
      return toTriplet(scale(base, wave));
    }

    case "color_shift":
      return toTriplet(hsl(phase(t, 10_000) * 360, 1, 0.5));

    case "reactive": {
      const p = phase(t, 1600);
      const dist = Math.hypot(x - 0.5, y - 0.5);
      const ring = Math.exp(-(((dist - p * 0.9) / 0.08) ** 2)) * (1 - p);
      return toTriplet(scale(base, 0.06 + 0.94 * ring));
    }

    case "cyberpunk": {
      const s = x + y * 0.6 - phase(t, 5000);
      return toTriplet(gradient(CYBER_STOPS, s - Math.floor(s)));
    }

    case "ember": {
      const cx = Math.min(11, Math.floor(x * 12));
      const cy = Math.min(5, Math.floor(y * 6));
      const tf = t / 120;
      const step = Math.floor(tf);
      const a = hash01(cx, cy, step);
      const b = hash01(cx, cy, step + 1);
      const n = a + (b - a) * (tf - step);
      const heat = 0.25 + 0.75 * n * (0.55 + 0.45 * y);
      return toTriplet(gradient(EMBER_STOPS, heat));
    }

    case "ambilight": {
      const expected = AMBILIGHT_GRID_WIDTH * AMBILIGHT_GRID_HEIGHT * 4;
      if (!ambilightRgba32x18 || ambilightRgba32x18.byteLength !== expected) return toTriplet(base);
      return toTriplet(sampleAmbilight(ambilightRgba32x18, x, y));
    }

    case "audio_spectrum": {
      const dim = scale(base, 0.08);
      if (!fftBins || fftBins.length === 0) return toTriplet(dim);
      const magnitude = sampleFft(fftBins, x);
      const height = 1 - y;
      const lit = hsl(120 * (1 - height), 1, 0.5);
      return toTriplet(mix(dim, lit, (magnitude - height) * 25 + 1));
    }

    default:
      return toTriplet(base);
  }
}

/**
 * Evaluates a template at every placement's center, normalized against the desk bounding box
 * (degenerate axes map to `0.5`). Returns colors keyed by `logicalId` in placement order.
 */
export function evaluatePrismDeskPlacements(
  templateId: PrismTemplateId,
  placements: readonly DeviceDeskPlacement[],
  elapsedMs: number,
  baseColor: RgbTriplet,
  ambilightRgba32x18?: Uint8ClampedArray,
  fftBins?: Uint8Array,
): ReadonlyMap<string, RgbTriplet> {
  const out = new Map<string, RgbTriplet>();
  if (placements.length === 0) return out;
  const minX = Math.min(...placements.map((p) => p.x));
  const minY = Math.min(...placements.map((p) => p.y));
  const maxX = Math.max(...placements.map((p) => p.x + p.width));
  const maxY = Math.max(...placements.map((p) => p.y + p.height));
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  for (const p of placements) {
    const nx = spanX > 0 ? (p.x + p.width / 2 - minX) / spanX : 0.5;
    const ny = spanY > 0 ? (p.y + p.height / 2 - minY) / spanY : 0.5;
    out.set(
      p.logicalId,
      evaluatePrismSpatialPoint(
        templateId,
        nx,
        ny,
        elapsedMs,
        baseColor,
        ambilightRgba32x18,
        fftBins,
      ),
    );
  }
  return out;
}
