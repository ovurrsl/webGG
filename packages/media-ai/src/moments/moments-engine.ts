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

const KNOWN_WINDOW_GAME_MATCHERS: readonly { readonly name: string; readonly pattern: RegExp }[] = [
  { name: "Counter-Strike 2", pattern: /counter[- ]?strike\s*2|\bcs2\b/i },
  { name: "VALORANT", pattern: /\bvalorant\b/i },
  { name: "Apex Legends", pattern: /apex\s*legends/i },
  { name: "League of Legends", pattern: /league\s*of\s*legends|\blol\b/i },
  { name: "Fortnite", pattern: /\bfortnite\b/i },
  { name: "Overwatch 2", pattern: /overwatch/i },
  { name: "Dota 2", pattern: /dota\s*2/i },
  { name: "Call of Duty", pattern: /call\s*of\s*duty|warzone|modern\s*warfare|black\s*ops/i },
  { name: "Rainbow Six Siege", pattern: /rainbow\s*six|siege/i },
  { name: "PUBG: BATTLEGROUNDS", pattern: /\bpubg\b|battlegrounds/i },
  { name: "Diablo IV", pattern: /diablo\s*(iv|4)/i },
  { name: "Minecraft", pattern: /\bminecraft\b/i },
  { name: "Rocket League", pattern: /rocket\s*league/i },
  { name: "Escape from Tarkov", pattern: /tarkov/i },
  { name: "Cyberpunk 2077", pattern: /cyberpunk\s*2077/i },
  { name: "Battlefield", pattern: /\bbattlefield\b/i },
  { name: "Destiny 2", pattern: /destiny\s*2/i },
  { name: "Deadlock", pattern: /\bdeadlock\b/i },
  { name: "Marvel Rivals", pattern: /marvel\s*rivals/i },
  { name: "THE FINALS", pattern: /the\s*finals/i },
];

/**
 * Pure-browser semi-automatic game recognition from a shared getDisplayMedia() videoTrack.label.
 */
export function detectGameFromWindowTitle(trackLabel: string | null | undefined): string | null {
  if (!trackLabel || typeof trackLabel !== "string") return null;
  const trimmed = trackLabel.trim();
  if (!trimmed) return null;
  for (const matcher of KNOWN_WINDOW_GAME_MATCHERS) {
    if (matcher.pattern.test(trimmed)) {
      return matcher.name;
    }
  }
  return null;
}
