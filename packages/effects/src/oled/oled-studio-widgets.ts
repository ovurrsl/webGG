import { OLED_HEIGHT, OLED_WIDTH, Oled128x40Buffer } from "./oled-128x40.js";
import { NOVA_OLED_HEIGHT, NOVA_OLED_WIDTH, Oled128x64Buffer } from "./oled-128x64.js";
import { MonochromeOledRaster } from "./oled-common.js";
import { drawUnifontText, measureUnifontText } from "./unifont-renderer.js";

export type OledStudioTarget = "128x40" | "128x64";
type GlyphMap = ReadonlyMap<number, Uint8Array>;

export type PomodoroPhase = "focus" | "short_break" | "long_break";

export interface PomodoroWidgetOptions {
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly phase: PomodoroPhase;
  readonly cyclesCompleted?: number | undefined;
  /** Optional label override; rendered with Unifont when `glyphMap` is provided (Turkish-safe). */
  readonly label?: string | undefined;
  readonly glyphMap?: GlyphMap | undefined;
}

export interface WpmWidgetOptions {
  readonly wpm: number;
  readonly peakWpm?: number | undefined;
  readonly accuracyPercent?: number | undefined;
  /** Recent WPM samples (oldest first) for the sparkline. */
  readonly history?: readonly number[] | undefined;
  readonly label?: string | undefined;
}

export interface SpectrumWidgetOptions {
  /** FFT magnitudes `0..255` (low → high frequency). */
  readonly bins: Uint8Array | readonly number[];
  /** Optional peak-hold magnitudes `0..255`, same indexing as `bins`. */
  readonly peakHold?: Uint8Array | readonly number[] | undefined;
  readonly label?: string | undefined;
}

export interface QuickSetBadgeWidgetOptions {
  readonly loadoutName: string;
  readonly deviceCount?: number | undefined;
  readonly active?: boolean | undefined;
  readonly label?: string | undefined;
  readonly glyphMap?: GlyphMap | undefined;
}

const PHASE_LABELS: Readonly<Record<PomodoroPhase, string>> = {
  focus: "FOCUS",
  short_break: "SHORT BREAK",
  long_break: "LONG BREAK",
};

function finiteOr(n: number | undefined, fallback: number): number {
  return n !== undefined && Number.isFinite(n) ? n : fallback;
}

function text5x7Width(text: string): number {
  const len = Array.from(text).length;
  return len > 0 ? len * 6 - 1 : 0;
}

/** Draws 5x7 bitmap text magnified by an integer `scale` (blocky pixel-art digits). */
function drawScaledText5x7(
  buf: MonochromeOledRaster,
  text: string,
  x: number,
  y: number,
  scale: number,
  on = true,
): void {
  const width = Math.max(1, Array.from(text).length * 6);
  const tmp = new MonochromeOledRaster(width, 7);
  tmp.drawBitmapText5x7(text, 0, 0, true);
  for (let py = 0; py < 7; py++) {
    for (let px = 0; px < width; px++) {
      if (tmp.getPixel(px, py))
        buf.drawRect(x + px * scale, y + py * scale, scale, scale, true, on);
    }
  }
}

/** Draws a label with Unifont (16 px, Unicode/Turkish) when available, else 5x7. Returns its width. */
function drawLabel(
  buf: MonochromeOledRaster,
  text: string,
  x: number,
  y5x7: number,
  yUnifont: number,
  glyphMap: GlyphMap | undefined,
  on = true,
): number {
  if (glyphMap) return drawUnifontText(buf, text, x, yUnifont, glyphMap, on);
  buf.drawBitmapText5x7(text, x, y5x7, on);
  return text5x7Width(text);
}

function labelWidth(text: string, glyphMap: GlyphMap | undefined): number {
  return glyphMap ? measureUnifontText(text, glyphMap) : text5x7Width(text);
}

function drawProgressBar(
  buf: MonochromeOledRaster,
  x: number,
  y: number,
  w: number,
  h: number,
  fraction: number,
): void {
  buf.drawRect(x, y, w, h, false, true);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const innerW = Math.round((w - 4) * clamped);
  if (innerW > 0 && h > 4) buf.drawRect(x + 2, y + 2, innerW, h - 4, true, true);
}

function drawSparkline(
  buf: MonochromeOledRaster,
  x: number,
  y: number,
  w: number,
  h: number,
  samples: readonly number[],
  maxValue: number,
): void {
  buf.drawRect(x, y, w, h, false, true);
  const values = samples.filter((v) => Number.isFinite(v));
  if (values.length === 0 || w < 4 || h < 4) return;
  const max = Math.max(1, maxValue, ...values);
  const innerW = w - 4;
  const innerH = h - 4;
  const pointAt = (i: number): readonly [number, number] => {
    const px = x + 2 + (values.length === 1 ? innerW : (i * innerW) / (values.length - 1));
    const v = Math.max(0, values[i] ?? 0);
    const py = y + 2 + innerH - (v / max) * innerH;
    return [px, py];
  };
  let [prevX, prevY] = pointAt(0);
  buf.setPixel(prevX, prevY, true);
  for (let i = 1; i < values.length; i++) {
    const [px, py] = pointAt(i);
    buf.drawLine(prevX, prevY, px, py, true);
    prevX = px;
    prevY = py;
  }
}

function formatMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(finiteOr(ms, 0) / 1000));
  const mm = Math.min(99, Math.floor(totalSec / 60));
  const ss = totalSec % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

function pomodoroFraction(o: PomodoroWidgetOptions): number {
  const total = finiteOr(o.totalMs, 0);
  if (total <= 0) return 1;
  return 1 - Math.max(0, Math.min(total, finiteOr(o.remainingMs, 0))) / total;
}

// ---------------------------------------------------------------------------------------------
// Pomodoro
// ---------------------------------------------------------------------------------------------

export function renderPomodoroOledWidget128x40(options: PomodoroWidgetOptions): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  const label = options.label ?? PHASE_LABELS[options.phase];
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  drawLabel(buf, label, 4, 5, 1, options.glyphMap);
  const time = formatMmSs(options.remainingMs);
  drawScaledText5x7(buf, time, OLED_WIDTH - 4 - text5x7Width(time) * 2, 3, 2);
  const fraction = pomodoroFraction(options);
  drawProgressBar(buf, 4, 20, OLED_WIDTH - 8, 8, fraction);
  const cycles = Math.max(0, Math.floor(finiteOr(options.cyclesCompleted, 0)));
  buf.drawBitmapText5x7(`CYCLE ${cycles}`, 4, 31, true);
  const pct = `${Math.round(fraction * 100)}%`;
  buf.drawBitmapText5x7(pct, OLED_WIDTH - 4 - text5x7Width(pct), 31, true);
  return buf;
}

export function renderPomodoroOledWidget128x64(options: PomodoroWidgetOptions): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  const label = options.label ?? PHASE_LABELS[options.phase];
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  drawLabel(buf, label, 5, 6, 2, options.glyphMap);
  const cycles = Math.max(0, Math.floor(finiteOr(options.cyclesCompleted, 0)));
  const cycleText = `X${cycles}`;
  buf.drawBitmapText5x7(cycleText, NOVA_OLED_WIDTH - 5 - text5x7Width(cycleText), 6, true);
  buf.drawLine(4, 19, NOVA_OLED_WIDTH - 5, 19, true);
  const time = formatMmSs(options.remainingMs);
  const timeW = text5x7Width(time) * 3;
  drawScaledText5x7(buf, time, Math.floor((NOVA_OLED_WIDTH - timeW) / 2), 24, 3);
  drawProgressBar(buf, 6, 50, NOVA_OLED_WIDTH - 12, 9, pomodoroFraction(options));
  return buf;
}

export function renderPomodoroOledWidget(
  target: "128x40",
  options: PomodoroWidgetOptions,
): Oled128x40Buffer;
export function renderPomodoroOledWidget(
  target: "128x64",
  options: PomodoroWidgetOptions,
): Oled128x64Buffer;
export function renderPomodoroOledWidget(
  target: OledStudioTarget,
  options: PomodoroWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer;
export function renderPomodoroOledWidget(
  target: OledStudioTarget,
  options: PomodoroWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer {
  return target === "128x40"
    ? renderPomodoroOledWidget128x40(options)
    : renderPomodoroOledWidget128x64(options);
}

// ---------------------------------------------------------------------------------------------
// WPM
// ---------------------------------------------------------------------------------------------

function wpmText(wpm: number): string {
  return String(Math.max(0, Math.min(999, Math.round(finiteOr(wpm, 0)))));
}

export function renderWpmOledWidget128x40(options: WpmWidgetOptions): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "WPM", 4, 3, true);
  drawScaledText5x7(buf, wpmText(options.wpm), 4, 13, 2);
  if (options.peakWpm !== undefined) {
    buf.drawBitmapText5x7(`PK ${wpmText(options.peakWpm)}`, 4, 30, true);
  }
  const history = options.history ?? [options.wpm];
  drawSparkline(
    buf,
    56,
    3,
    OLED_WIDTH - 60,
    OLED_HEIGHT - 6,
    history,
    finiteOr(options.peakWpm, 0),
  );
  return buf;
}

export function renderWpmOledWidget128x64(options: WpmWidgetOptions): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "WPM", 5, 4, true);
  drawScaledText5x7(buf, wpmText(options.wpm), 5, 14, 3);
  if (options.peakWpm !== undefined) {
    buf.drawBitmapText5x7(`PEAK ${wpmText(options.peakWpm)}`, 72, 14, true);
  }
  if (options.accuracyPercent !== undefined && Number.isFinite(options.accuracyPercent)) {
    const acc = Math.max(0, Math.min(100, options.accuracyPercent));
    buf.drawBitmapText5x7(`ACC ${acc.toFixed(1)}%`, 72, 25, true);
  }
  const history = options.history ?? [options.wpm];
  drawSparkline(buf, 4, 40, NOVA_OLED_WIDTH - 8, 20, history, finiteOr(options.peakWpm, 0));
  return buf;
}

export function renderWpmOledWidget(target: "128x40", options: WpmWidgetOptions): Oled128x40Buffer;
export function renderWpmOledWidget(target: "128x64", options: WpmWidgetOptions): Oled128x64Buffer;
export function renderWpmOledWidget(
  target: OledStudioTarget,
  options: WpmWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer;
export function renderWpmOledWidget(
  target: OledStudioTarget,
  options: WpmWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer {
  return target === "128x40"
    ? renderWpmOledWidget128x40(options)
    : renderWpmOledWidget128x64(options);
}

// ---------------------------------------------------------------------------------------------
// Spectrum
// ---------------------------------------------------------------------------------------------

function drawSpectrumBars(
  buf: MonochromeOledRaster,
  x: number,
  y: number,
  w: number,
  h: number,
  options: SpectrumWidgetOptions,
): void {
  const baseline = y + h - 1;
  buf.drawLine(x, baseline, x + w - 1, baseline, true);
  const count = Math.min(options.bins.length, Math.floor(w / 2));
  if (count === 0) return;
  const slot = w / count;
  const barW = Math.max(1, Math.floor(slot) - 1);
  for (let i = 0; i < count; i++) {
    const raw = Number(options.bins[i] ?? 0);
    const mag = Math.max(0, Math.min(255, Number.isFinite(raw) ? raw : 0)) / 255;
    const barH = Math.round(mag * (h - 1));
    const bx = x + Math.floor(i * slot);
    if (barH > 0) buf.drawRect(bx, baseline - barH, barW, barH, true, true);
    const peakRaw = options.peakHold ? Number(options.peakHold[i] ?? 0) : Number.NaN;
    if (Number.isFinite(peakRaw)) {
      const peakH = Math.round((Math.max(0, Math.min(255, peakRaw)) / 255) * (h - 1));
      if (peakH > 0) buf.drawLine(bx, baseline - peakH, bx + barW - 1, baseline - peakH, true);
    }
  }
}

export function renderSpectrumOledWidget128x40(options: SpectrumWidgetOptions): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  let top = 3;
  if (options.label) {
    buf.drawBitmapText5x7(options.label, 4, 3, true);
    top = 12;
  }
  drawSpectrumBars(buf, 3, top, OLED_WIDTH - 6, OLED_HEIGHT - top - 2, options);
  return buf;
}

export function renderSpectrumOledWidget128x64(options: SpectrumWidgetOptions): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  let top = 3;
  if (options.label) {
    buf.drawBitmapText5x7(options.label, 5, 4, true);
    buf.drawLine(4, 13, NOVA_OLED_WIDTH - 5, 13, true);
    top = 16;
  }
  drawSpectrumBars(buf, 3, top, NOVA_OLED_WIDTH - 6, NOVA_OLED_HEIGHT - top - 2, options);
  return buf;
}

export function renderSpectrumOledWidget(
  target: "128x40",
  options: SpectrumWidgetOptions,
): Oled128x40Buffer;
export function renderSpectrumOledWidget(
  target: "128x64",
  options: SpectrumWidgetOptions,
): Oled128x64Buffer;
export function renderSpectrumOledWidget(
  target: OledStudioTarget,
  options: SpectrumWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer;
export function renderSpectrumOledWidget(
  target: OledStudioTarget,
  options: SpectrumWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer {
  return target === "128x40"
    ? renderSpectrumOledWidget128x40(options)
    : renderSpectrumOledWidget128x64(options);
}

// ---------------------------------------------------------------------------------------------
// QuickSet loadout badge
// ---------------------------------------------------------------------------------------------

function deviceCountText(count: number | undefined): string | null {
  if (count === undefined || !Number.isFinite(count)) return null;
  const n = Math.max(0, Math.floor(count));
  return `${n} DEVICE${n === 1 ? "" : "S"}`;
}

export function renderQuickSetBadgeOledWidget128x40(
  options: QuickSetBadgeWidgetOptions,
): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  buf.drawRect(0, 0, OLED_WIDTH, 11, true, true);
  buf.drawBitmapText5x7(options.label ?? "QUICKSET", 4, 2, false);
  if (options.active)
    buf.drawBitmapText5x7("ACTIVE", OLED_WIDTH - 4 - text5x7Width("ACTIVE"), 2, false);
  const name = options.loadoutName;
  const nameX = Math.max(4, Math.floor((OLED_WIDTH - labelWidth(name, options.glyphMap)) / 2));
  drawLabel(buf, name, nameX, 16, 13, options.glyphMap);
  const devices = deviceCountText(options.deviceCount);
  if (devices) buf.drawBitmapText5x7(devices, 4, options.glyphMap ? 31 : 28, true);
  return buf;
}

export function renderQuickSetBadgeOledWidget128x64(
  options: QuickSetBadgeWidgetOptions,
): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, 14, true, true);
  buf.drawBitmapText5x7(options.label ?? "QUICKSET LOADOUT", 5, 4, false);
  const name = options.loadoutName;
  const nameX = Math.max(4, Math.floor((NOVA_OLED_WIDTH - labelWidth(name, options.glyphMap)) / 2));
  drawLabel(buf, name, nameX, 25, 20, options.glyphMap);
  const devices = deviceCountText(options.deviceCount);
  if (devices) buf.drawBitmapText5x7(devices, 6, 45, true);
  if (options.active) {
    const pillW = text5x7Width("ACTIVE") + 8;
    const pillX = NOVA_OLED_WIDTH - 5 - pillW;
    buf.drawRect(pillX, 42, pillW, 13, true, true);
    buf.drawBitmapText5x7("ACTIVE", pillX + 4, 45, false);
  }
  return buf;
}

export function renderQuickSetBadgeOledWidget(
  target: "128x40",
  options: QuickSetBadgeWidgetOptions,
): Oled128x40Buffer;
export function renderQuickSetBadgeOledWidget(
  target: "128x64",
  options: QuickSetBadgeWidgetOptions,
): Oled128x64Buffer;
export function renderQuickSetBadgeOledWidget(
  target: OledStudioTarget,
  options: QuickSetBadgeWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer;
export function renderQuickSetBadgeOledWidget(
  target: OledStudioTarget,
  options: QuickSetBadgeWidgetOptions,
): Oled128x40Buffer | Oled128x64Buffer {
  return target === "128x40"
    ? renderQuickSetBadgeOledWidget128x40(options)
    : renderQuickSetBadgeOledWidget128x64(options);
}
