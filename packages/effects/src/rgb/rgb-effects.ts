export interface RgbTriplet {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export type RgbEffectKind = "static" | "breathing" | "spectrum";

export interface RgbEffectSpec {
  readonly kind: RgbEffectKind;
  readonly baseColor: RgbTriplet;
  readonly periodMs?: number;
}

export function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function hslToRgb(hueDeg: number, sat = 1, light = 0.5): RgbTriplet {
  const h = (((hueDeg % 360) + 360) % 360) / 60;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = light - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 1) {
    r1 = c;
    g1 = x;
  } else if (h < 2) {
    r1 = x;
    g1 = c;
  } else if (h < 3) {
    g1 = c;
    b1 = x;
  } else if (h < 4) {
    g1 = x;
    b1 = c;
  } else if (h < 5) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
  };
}

export function evaluateRgbZones(
  spec: RgbEffectSpec,
  elapsedMs: number,
  zoneCount = 3,
): RgbTriplet[] {
  const period = Math.max(400, spec.periodMs ?? 2400);
  const phase = (elapsedMs % period) / period;
  const out: RgbTriplet[] = [];

  for (let i = 0; i < zoneCount; i++) {
    if (spec.kind === "static") {
      out.push({
        r: clampByte(spec.baseColor.r),
        g: clampByte(spec.baseColor.g),
        b: clampByte(spec.baseColor.b),
      });
    } else if (spec.kind === "breathing") {
      const wave = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
      out.push({
        r: clampByte(spec.baseColor.r * wave),
        g: clampByte(spec.baseColor.g * wave),
        b: clampByte(spec.baseColor.b * wave),
      });
    } else {
      const hue = (phase * 360 + i * (360 / Math.max(1, zoneCount))) % 360;
      out.push(hslToRgb(hue, 0.95, 0.5));
    }
  }
  return out;
}
