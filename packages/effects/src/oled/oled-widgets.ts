import { OLED_HEIGHT, OLED_WIDTH, Oled128x40Buffer } from "./oled-128x40.js";
import { NOVA_OLED_HEIGHT, NOVA_OLED_WIDTH, Oled128x64Buffer } from "./oled-128x64.js";
import type { MonochromeOledRaster } from "./oled-common.js";

/**
 * Converts a tightly-packed RGBA `Uint8ClampedArray` into a grayscale luminance array (`0..255`).
 */
export function rgbaToGrayscaleLuma(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const expectedBytes = width * height * 4;
  if (rgba.byteLength !== expectedBytes) {
    throw new Error(
      `Expected ${expectedBytes} RGBA bytes for ${width}x${height}, got ${rgba.byteLength}.`,
    );
  }
  const luma = new Uint8Array(width * height);
  for (let i = 0; i < luma.length; i++) {
    const off = i * 4;
    const r = rgba[off] ?? 0;
    const g = rgba[off + 1] ?? 0;
    const b = rgba[off + 2] ?? 0;
    const a = (rgba[off + 3] ?? 255) / 255;
    luma[i] = Math.round((0.299 * r + 0.587 * g + 0.114 * b) * a);
  }
  return luma;
}

export function rgbaToOled128x40(rgba: Uint8ClampedArray, threshold = 128): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  buf.fromGrayscaleWithFloydSteinberg(
    rgbaToGrayscaleLuma(rgba, OLED_WIDTH, OLED_HEIGHT),
    threshold,
  );
  return buf;
}

export function rgbaToOled128x64(rgba: Uint8ClampedArray, threshold = 128): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  buf.fromGrayscaleWithFloydSteinberg(
    rgbaToGrayscaleLuma(rgba, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT),
    threshold,
  );
  return buf;
}

export interface ClockWidgetOptions {
  readonly date?: Date | undefined;
  readonly label?: string | undefined;
}

export interface BatteryWidgetOptions {
  readonly label?: string | undefined;
  readonly primaryPercent: number | null;
  readonly secondaryPercent?: number | null | undefined;
  readonly isCharging?: boolean | undefined;
}

export interface TelemetryWidgetOptions {
  readonly title: string;
  readonly primaryMetric: string;
  readonly secondaryMetric?: string | undefined;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function formatClockText(date: Date): { readonly time: string; readonly dateLine: string } {
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  const yyyy = date.getFullYear();
  const mon = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  return {
    time: `${hh}:${mm}:${ss}`,
    dateLine: `${yyyy}-${mon}-${dd}`,
  };
}

function drawBatteryGauge(
  buf: MonochromeOledRaster,
  x: number,
  y: number,
  w: number,
  h: number,
  percent: number | null,
  charging: boolean,
): void {
  buf.drawRect(x, y, w, h, false, true);
  // Battery terminal nub on right edge
  buf.drawRect(x + w, y + Math.floor(h / 4), 2, Math.max(2, Math.floor(h / 2)), true, true);
  if (percent !== null && percent > 0) {
    const clamped = Math.max(0, Math.min(100, percent));
    const innerW = Math.max(0, Math.round(((w - 4) * clamped) / 100));
    if (innerW > 0 && h > 4) {
      buf.drawRect(x + 2, y + 2, innerW, h - 4, true, true);
    }
  }
  if (charging) {
    buf.drawBitmapText5x7("+", x + w + 5, y + Math.max(0, Math.floor((h - 7) / 2)), true);
  }
}

export function renderClockOledWidget128x40(options: ClockWidgetOptions = {}): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  const { time, dateLine } = formatClockText(options.date ?? new Date());
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "WEBGG CLOCK", 6, 4, true);
  buf.drawLine(4, 13, OLED_WIDTH - 5, 13, true);
  buf.drawBitmapText5x7(time, 38, 17, true);
  buf.drawBitmapText5x7(dateLine, 32, 28, true);
  return buf;
}

export function renderClockOledWidget128x64(options: ClockWidgetOptions = {}): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  const { time, dateLine } = formatClockText(options.date ?? new Date());
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "WEBGG NOVA PRO", 8, 6, true);
  buf.drawLine(4, 16, NOVA_OLED_WIDTH - 5, 16, true);
  buf.drawBitmapText5x7(time, 38, 25, true);
  buf.drawBitmapText5x7(dateLine, 32, 40, true);
  buf.drawRect(10, 53, NOVA_OLED_WIDTH - 20, 4, true, true);
  return buf;
}

export function renderBatteryOledWidget128x40(options: BatteryWidgetOptions): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  const pctLabel = options.primaryPercent === null ? "SLEEP" : `${options.primaryPercent}%`;
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "BATTERY", 6, 5, true);
  buf.drawBitmapText5x7(pctLabel, 84, 5, true);
  drawBatteryGauge(buf, 8, 18, 92, 14, options.primaryPercent, Boolean(options.isCharging));
  return buf;
}

export function renderBatteryOledWidget128x64(options: BatteryWidgetOptions): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  const mainPct = options.primaryPercent === null ? "SLEEP" : `${options.primaryPercent}%`;
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  buf.drawBitmapText5x7(options.label ?? "NOVA BATTERY", 6, 5, true);
  buf.drawBitmapText5x7(mainPct, 92, 5, true);
  drawBatteryGauge(buf, 8, 16, 94, 12, options.primaryPercent, Boolean(options.isCharging));

  const dockPct =
    options.secondaryPercent !== undefined && options.secondaryPercent !== null
      ? `${options.secondaryPercent}%`
      : "N/A";
  buf.drawBitmapText5x7(`DOCK: ${dockPct}`, 6, 35, true);
  drawBatteryGauge(buf, 8, 46, 94, 10, options.secondaryPercent ?? null, false);
  return buf;
}

export function renderTelemetryOledWidget128x40(options: TelemetryWidgetOptions): Oled128x40Buffer {
  const buf = new Oled128x40Buffer();
  buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  buf.drawRect(0, 0, OLED_WIDTH, 12, true, true);
  buf.drawBitmapText5x7(options.title, 4, 3, false);
  buf.drawBitmapText5x7(options.primaryMetric, 6, 17, true);
  if (options.secondaryMetric) {
    buf.drawBitmapText5x7(options.secondaryMetric, 6, 28, true);
  }
  return buf;
}

export function renderTelemetryOledWidget128x64(options: TelemetryWidgetOptions): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
  buf.drawRect(0, 0, NOVA_OLED_WIDTH, 14, true, true);
  buf.drawBitmapText5x7(options.title, 6, 4, false);
  buf.drawBitmapText5x7(options.primaryMetric, 6, 22, true);
  if (options.secondaryMetric) {
    buf.drawLine(6, 36, NOVA_OLED_WIDTH - 7, 36, true);
    buf.drawBitmapText5x7(options.secondaryMetric, 6, 43, true);
  }
  return buf;
}
