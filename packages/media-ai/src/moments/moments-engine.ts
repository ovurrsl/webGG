export interface ReplayChunk {
  blob: Blob;
  durationMs: number;
  timestampMs: number;
}

/**
 * Bounded rolling replay ring buffer for WebGG Moments screen/audio capture.
 */
export class RollingReplayBuffer {
  private readonly maxDurationMs: number;
  private chunks: ReplayChunk[] = [];
  private totalDurationMs = 0;

  constructor(maxDurationMs = 120_000) {
    this.maxDurationMs = Math.max(1_000, maxDurationMs);
  }

  pushChunk(blob: Blob, durationMs: number, timestampMs: number): void {
    const safeDuration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
    this.chunks.push({ blob, durationMs: safeDuration, timestampMs });
    this.totalDurationMs += safeDuration;

    while (this.chunks.length > 0 && this.totalDurationMs > this.maxDurationMs) {
      const removed = this.chunks.shift();
      if (removed) {
        this.totalDurationMs -= removed.durationMs;
      }
    }
  }

  exportLastSeconds(seconds: number, mimeType = "video/webm"): Blob {
    const targetMs = Math.max(0, seconds * 1000);
    if (this.chunks.length === 0 || targetMs === 0) {
      return new Blob([], { type: mimeType });
    }

    const selected: Blob[] = [];
    let accumulatedMs = 0;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const chunk = this.chunks[i];
      if (!chunk) continue;
      if (accumulatedMs + chunk.durationMs > targetMs && selected.length > 0) {
        break;
      }
      selected.push(chunk.blob);
      accumulatedMs += chunk.durationMs;
      if (accumulatedMs >= targetMs) {
        break;
      }
    }

    selected.reverse();
    return new Blob(selected, { type: mimeType });
  }

  clear(): void {
    this.chunks = [];
    this.totalDurationMs = 0;
  }
}

export interface HybridHighlightResult {
  triggered: boolean;
  reason: "hud_flash" | "audio_peak" | "none";
  score: number;
}

/**
 * Fast hybrid highlight detector combining HUD ROI RGBA luminance delta and audio RMS.
 */
export function detectHybridFrameHighlight(
  rgbaSample: Uint8ClampedArray,
  prevRgbaSample: Uint8ClampedArray | null,
  audioRms: number,
): HybridHighlightResult {
  let lumaDeltaScore = 0;

  if (prevRgbaSample && prevRgbaSample.length === rgbaSample.length && rgbaSample.length >= 4) {
    let deltaSum = 0;
    const pixelCount = Math.floor(rgbaSample.length / 4);
    for (let i = 0; i < pixelCount * 4; i += 4) {
      const lumaNow =
        0.299 * (rgbaSample[i] ?? 0) +
        0.587 * (rgbaSample[i + 1] ?? 0) +
        0.114 * (rgbaSample[i + 2] ?? 0);
      const lumaPrev =
        0.299 * (prevRgbaSample[i] ?? 0) +
        0.587 * (prevRgbaSample[i + 1] ?? 0) +
        0.114 * (prevRgbaSample[i + 2] ?? 0);
      deltaSum += Math.abs(lumaNow - lumaPrev) / 255;
    }
    lumaDeltaScore = deltaSum / pixelCount;
  }

  const clampedAudio = Math.max(0, Math.min(1, audioRms));

  if (lumaDeltaScore >= 0.35) {
    return {
      triggered: true,
      reason: "hud_flash",
      score: Math.min(1, lumaDeltaScore),
    };
  }

  if (clampedAudio >= 0.7) {
    return {
      triggered: true,
      reason: "audio_peak",
      score: clampedAudio,
    };
  }

  return {
    triggered: false,
    reason: "none",
    score: Math.max(lumaDeltaScore, clampedAudio),
  };
}
