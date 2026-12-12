import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ONNX_WASM_PATH,
  detectGameFromWindowTitle,
  detectHybridFrameHighlight,
  NpuUnavailableError,
  probeWebNnNpu,
  RollingReplayBuffer,
  resetWebNnNpuProbeForTests,
  runClearCastDenoiserFrame,
  runMomentsHighlightCrnn,
  WebAudioSonarEngine,
} from "../index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const CLEARCAST_MODEL_PATH = path.join(
  REPO_ROOT,
  "apps",
  "web",
  "public",
  "models",
  "clearcast-denoiser.onnx",
);
const MOMENTS_MODEL_PATH = path.join(
  REPO_ROOT,
  "apps",
  "web",
  "public",
  "models",
  "moments-highlight-crnn.onnx",
);

describe("@webgg/media-ai ONNX ClearCast Denoiser & Moments CRNN", () => {
  it("pins same-origin ONNX WASM path to /onnx/ to satisfy connect-src 'self'", () => {
    expect(DEFAULT_ONNX_WASM_PATH).toBe("/onnx/");
  });

  it("strictly rejects ClearCast & Moments AI inference when hardware NPU (WebNN deviceType: npu) is absent", async () => {
    resetWebNnNpuProbeForTests();
    const probe = await probeWebNnNpu(true);
    expect(probe.available).toBe(false);

    const modelBuffer = new Uint8Array(readFileSync(CLEARCAST_MODEL_PATH));
    await expect(
      runClearCastDenoiserFrame(new Float32Array(64), { modelUrlOrBuffer: modelBuffer }),
    ).rejects.toBeInstanceOf(NpuUnavailableError);

    const momentsBuffer = new Uint8Array(readFileSync(MOMENTS_MODEL_PATH));
    await expect(
      runMomentsHighlightCrnn(new Float32Array(12 * 16), { modelUrlOrBuffer: momentsBuffer }),
    ).rejects.toBeInstanceOf(NpuUnavailableError);

    expect(detectGameFromWindowTitle("window:Counter-Strike 2")).toBe("Counter-Strike 2");
    expect(detectGameFromWindowTitle("VALORANT  ")).toBe("VALORANT");
    expect(detectGameFromWindowTitle("Chrome — Docs")).toBeNull();
  });

  it("runs real onnxruntime-web WASM inference on clearcast-denoiser.onnx when explicit test fallback is enabled", async () => {
    const modelBuffer = new Uint8Array(readFileSync(CLEARCAST_MODEL_PATH));

    // Speech-formant spectrum (energy in bins 6..28)
    const speechSpectrum = new Float32Array(64);
    for (let i = 6; i <= 28; i++) {
      speechSpectrum[i] = 0.8;
    }

    // Low-frequency fan hum spectrum (energy in bins 0..4)
    const humSpectrum = new Float32Array(64);
    for (let i = 0; i <= 4; i++) {
      humSpectrum[i] = 0.9;
    }

    const speechResult = await runClearCastDenoiserFrame(speechSpectrum, {
      modelUrlOrBuffer: modelBuffer,
      allowTestWasmFallback: true,
    });
    const humResult = await runClearCastDenoiserFrame(humSpectrum, {
      modelUrlOrBuffer: modelBuffer,
      allowTestWasmFallback: true,
    });

    expect(speechResult.backend).toBe("wasm");
    expect(speechResult.gainMask64).toHaveLength(64);
    for (const v of speechResult.gainMask64) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }

    // Speech-like input must yield high VAD probability (> 0.65) and preserve speech bins
    expect(speechResult.vadProbability).toBeGreaterThan(0.65);
    expect(speechResult.gainMask64[12]).toBeGreaterThan(0.7);

    // Fan hum input must yield low VAD probability (< 0.35) and attenuate hum bins
    expect(humResult.vadProbability).toBeLessThan(0.35);
    expect(humResult.gainMask64[2]).toBeLessThan(0.25);
    expect(speechResult.vadProbability).toBeGreaterThan(humResult.vadProbability);
  });

  it("runs real onnxruntime-web WASM inference on moments-highlight-crnn.onnx", async () => {
    const modelBuffer = new Uint8Array(readFileSync(MOMENTS_MODEL_PATH));

    // Strong audio (ch 0..7) + strong HUD ROI delta (ch 8..11) across 16 frames
    const combatBurst = new Float32Array(12 * 16);
    for (let ch = 0; ch < 12; ch++) {
      for (let t = 0; t < 16; t++) {
        combatBurst[ch * 16 + t] = 0.9;
      }
    }

    const result = await runMomentsHighlightCrnn(combatBurst, {
      modelUrlOrBuffer: modelBuffer,
      allowTestWasmFallback: true,
    });

    expect(result.probabilities).toHaveLength(4);
    const probSum = result.probabilities.reduce((acc, p) => acc + p, 0);
    expect(probSum).toBeCloseTo(1.0, 4);
    expect(result.predictedClass).toBe("combat_burst");
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it("retains strictly the trailing <= 30s chunks in RollingReplayBuffer", async () => {
    const buffer = new RollingReplayBuffer(60_000);
    // Push 5 chunks of 10s each (50s total)
    for (let i = 0; i < 5; i++) {
      buffer.pushChunk(new Blob([`chunk-${i}`], { type: "video/webm" }), 10_000, i * 10_000);
    }

    const exported = buffer.exportLastSeconds(30, "video/webm");
    const text = await exported.text();
    expect(text).toBe("chunk-2chunk-3chunk-4");

    buffer.clear();
    const emptyExport = buffer.exportLastSeconds(30, "video/webm");
    expect(emptyExport.size).toBe(0);
  });

  it("detects hybrid HUD flash and audio peak highlights cleanly", () => {
    const prev = new Uint8ClampedArray(64 * 4).fill(20);
    const nextFlash = new Uint8ClampedArray(64 * 4).fill(240);

    const flashResult = detectHybridFrameHighlight(nextFlash, prev, 0.1);
    expect(flashResult.triggered).toBe(true);
    expect(flashResult.reason).toBe("hud_flash");
    expect(flashResult.score).toBeGreaterThan(0.5);

    const audioResult = detectHybridFrameHighlight(prev, prev, 0.85);
    expect(audioResult.triggered).toBe(true);
    expect(audioResult.reason).toBe("audio_peak");

    const quietResult = detectHybridFrameHighlight(prev, prev, 0.05);
    expect(quietResult.triggered).toBe(false);
    expect(quietResult.reason).toBe("none");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("constructs WebAudioSonarEngine cleanly in non-DOM environments", () => {
    const engine = new WebAudioSonarEngine();
    expect(engine.isRunning()).toBe(false);
  });

  it("rejects runClearCastDenoiserFrame with NpuUnavailableError even when navigator.gpu is exposed without WebNN NPU", async () => {
    const modelBuffer = new Uint8Array(readFileSync(CLEARCAST_MODEL_PATH));
    const origNavDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const requestAdapter = vi.fn(async () => ({ name: "mock-gpu-adapter" }));
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { gpu: { requestAdapter } },
    });

    try {
      await expect(
        runClearCastDenoiserFrame(new Float32Array(64).fill(0.5), {
          modelUrlOrBuffer: modelBuffer,
        }),
      ).rejects.toBeInstanceOf(NpuUnavailableError);
      expect(requestAdapter).not.toHaveBeenCalled();
    } finally {
      if (origNavDescriptor) {
        Object.defineProperty(globalThis, "navigator", origNavDescriptor);
      }
    }
  });

  it("clears timer when MediaRecorder.start() throws synchronously in recordAbMicClip", async () => {
    const engine = new WebAudioSonarEngine();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const origMediaRecorder = globalThis.MediaRecorder;
    Object.defineProperty(globalThis, "MediaRecorder", {
      configurable: true,
      value: class {
        state = "inactive";
        mimeType = "audio/webm";
        start() {
          throw new Error("sync-start-fail");
        }
        stop() {}
      },
    });

    try {
      await expect(engine.recordAbMicClip({} as MediaStream, 5000)).rejects.toThrow(
        "sync-start-fail",
      );
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, "MediaRecorder", {
        configurable: true,
        value: origMediaRecorder,
      });
    }
  });
});
