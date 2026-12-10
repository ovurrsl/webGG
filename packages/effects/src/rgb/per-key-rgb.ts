import { clampByte, hslToRgb, type RgbTriplet } from "./rgb-effects.js";

export interface PerKeySpatialDescriptor {
  readonly id: string;
  readonly xUnits: number;
  readonly row: number;
  readonly hidUsage: number | null;
}

export type PerKeyRgbEffectKind = "static" | "breathing" | "spectrum" | "wave" | "tacticalWasd";

export interface PerKeyRgbEffectSpec {
  readonly kind: PerKeyRgbEffectKind;
  readonly baseColor: RgbTriplet;
  readonly accentColor?: RgbTriplet | undefined;
  readonly periodMs?: number | undefined;
}

export type StreamingPolicyMode = "smartBattery" | "continuous" | "singleFrame";

export interface LiveStreamGateInput {
  readonly policy: StreamingPolicyMode;
  readonly documentHidden: boolean;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly studioQuality?: "ultra" | "balanced" | "eco" | undefined;
}

const TACTICAL_USAGES = new Set<number>([
  0x1a, // W
  0x04, // A
  0x16, // S
  0x07, // D
  0x29, // Esc
  0x2c, // Space
  0xe1, // Left Shift
  0xe0, // Left Ctrl
  0x4f, // Right Arrow
  0x50, // Left Arrow
  0x51, // Down Arrow
  0x52, // Up Arrow
]);

/**
 * Evaluates spatial per-key RGB colors across all keyboard keys (e.g. 88 ISO-UK keys).
 */
export function evaluatePerKeyRgb(
  keys: readonly PerKeySpatialDescriptor[],
  spec: PerKeyRgbEffectSpec,
  elapsedMs: number,
): Record<string, RgbTriplet> {
  const period = Math.max(400, spec.periodMs ?? 2400);
  const phase = (elapsedMs % period) / period;
  const out: Record<string, RgbTriplet> = {};

  for (const key of keys) {
    switch (spec.kind) {
      case "static":
        out[key.id] = {
          r: clampByte(spec.baseColor.r),
          g: clampByte(spec.baseColor.g),
          b: clampByte(spec.baseColor.b),
        };
        break;
      case "breathing": {
        const wave = 0.2 + 0.8 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
        out[key.id] = {
          r: clampByte(spec.baseColor.r * wave),
          g: clampByte(spec.baseColor.g * wave),
          b: clampByte(spec.baseColor.b * wave),
        };
        break;
      }
      case "spectrum": {
        const hue = (phase * 360) % 360;
        out[key.id] = hslToRgb(hue, 0.95, 0.5);
        break;
      }
      case "wave": {
        const hue = phase * 360 - key.xUnits * 18 - key.row * 14;
        out[key.id] = hslToRgb(hue, 0.95, 0.5);
        break;
      }
      case "tacticalWasd": {
        const isTactical = key.hidUsage !== null && TACTICAL_USAGES.has(key.hidUsage);
        if (isTactical) {
          const accent = spec.accentColor ?? spec.baseColor;
          out[key.id] = {
            r: clampByte(accent.r),
            g: clampByte(accent.g),
            b: clampByte(accent.b),
          };
        } else {
          out[key.id] = {
            r: clampByte(spec.baseColor.r * 0.2),
            g: clampByte(spec.baseColor.g * 0.2),
            b: clampByte(spec.baseColor.b * 0.2),
          };
        }
        break;
      }
    }
  }
  return out;
}

/**
 * Determines whether live per-key RGB/OLED streaming should pause to save battery or GPU resources.
 */
export function shouldPauseLiveStream(input: LiveStreamGateInput): boolean {
  if (input.documentHidden) {
    return true;
  }
  if (input.policy === "singleFrame") {
    return true;
  }
  if (input.policy === "continuous") {
    return false;
  }
  // smartBattery policy
  if (input.studioQuality === "eco") {
    return true;
  }
  if (!input.isCharging && input.batteryPercent !== null && input.batteryPercent <= 20) {
    return true;
  }
  return false;
}
