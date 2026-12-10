import {
  evaluatePerKeyRgb,
  type PerKeyRgbEffectSpec,
  type PerKeySpatialDescriptor,
} from "../rgb/per-key-rgb.js";
import { evaluateRgbZones, type RgbEffectSpec, type RgbTriplet } from "../rgb/rgb-effects.js";

export interface EffectsSchedulerOptions {
  readonly maxFps?: number;
  readonly zoneCount?: number;
  readonly onFrame: (zones: readonly RgbTriplet[], elapsedMs: number) => void;
}

/**
 * Throttled RGB frame scheduler designed to keep continuous animations out of React VDOM
 * and within 2.4 GHz wireless HID throughput budgets (`<= 15 FPS` cap).
 */
export class EffectsScheduler {
  private readonly intervalMs: number;
  private readonly zoneCount: number;
  private readonly onFrame: (zones: readonly RgbTriplet[], elapsedMs: number) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private elapsedMs = 0;

  constructor(options: EffectsSchedulerOptions) {
    const cappedFps = Math.max(1, Math.min(15, options.maxFps ?? 12));
    this.intervalMs = Math.round(1000 / cappedFps);
    this.zoneCount = options.zoneCount ?? 3;
    this.onFrame = options.onFrame;
  }

  getIntervalMs(): number {
    return this.intervalMs;
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  start(spec: RgbEffectSpec): void {
    this.stop();
    this.elapsedMs = 0;
    this.onFrame(evaluateRgbZones(spec, 0, this.zoneCount), 0);
    this.timer = setInterval(() => {
      this.elapsedMs += this.intervalMs;
      this.onFrame(evaluateRgbZones(spec, this.elapsedMs, this.zoneCount), this.elapsedMs);
    }, this.intervalMs);
  }

  step(spec: RgbEffectSpec, dtMs: number): readonly RgbTriplet[] {
    this.elapsedMs += Math.max(0, dtMs);
    const frame = evaluateRgbZones(spec, this.elapsedMs, this.zoneCount);
    this.onFrame(frame, this.elapsedMs);
    return frame;
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export interface PerKeyEffectsSchedulerOptions {
  readonly maxFps?: number;
  readonly keys: readonly PerKeySpatialDescriptor[];
  readonly shouldPause?: () => boolean;
  readonly onFrame: (colors: Record<string, RgbTriplet>, elapsedMs: number) => void;
}

/**
 * Throttled per-key RGB scheduler honoring `<= 15 FPS` wireless throughput ceiling and pause gates.
 */
export class PerKeyEffectsScheduler {
  private readonly intervalMs: number;
  private readonly keys: readonly PerKeySpatialDescriptor[];
  private readonly shouldPause: (() => boolean) | undefined;
  private readonly onFrame: (colors: Record<string, RgbTriplet>, elapsedMs: number) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private elapsedMs = 0;

  constructor(options: PerKeyEffectsSchedulerOptions) {
    const cappedFps = Math.max(1, Math.min(15, options.maxFps ?? 10));
    this.intervalMs = Math.round(1000 / cappedFps);
    this.keys = options.keys;
    this.shouldPause = options.shouldPause;
    this.onFrame = options.onFrame;
  }

  getIntervalMs(): number {
    return this.intervalMs;
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  start(spec: PerKeyRgbEffectSpec): void {
    this.stop();
    this.elapsedMs = 0;
    if (!this.shouldPause?.()) {
      this.onFrame(evaluatePerKeyRgb(this.keys, spec, 0), 0);
    }
    this.timer = setInterval(() => {
      if (this.shouldPause?.()) return;
      this.elapsedMs += this.intervalMs;
      this.onFrame(evaluatePerKeyRgb(this.keys, spec, this.elapsedMs), this.elapsedMs);
    }, this.intervalMs);
  }

  step(spec: PerKeyRgbEffectSpec, dtMs: number): Record<string, RgbTriplet> {
    this.elapsedMs += Math.max(0, dtMs);
    const frame = evaluatePerKeyRgb(this.keys, spec, this.elapsedMs);
    if (!this.shouldPause?.()) {
      this.onFrame(frame, this.elapsedMs);
    }
    return frame;
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
