import type * as ort from "onnxruntime-web";

export const DEFAULT_ONNX_WASM_PATH = "/onnx/";
export const DEFAULT_CLEARCAST_MODEL_URL = "/models/clearcast-denoiser.onnx";
export const DEFAULT_MOMENTS_MODEL_URL = "/models/moments-highlight-crnn.onnx";

export type MomentsHighlightClass = "ambient" | "voice_callout" | "combat_burst" | "victory_flash";

export const MOMENTS_HIGHLIGHT_CLASSES: readonly [
  "ambient",
  "voice_callout",
  "combat_burst",
  "victory_flash",
] = ["ambient", "voice_callout", "combat_burst", "victory_flash"] as const;

export interface OnnxInferenceOptions {
  modelUrlOrBuffer?: string | Uint8Array;
  wasmPath?: string;
  preferWasmOnly?: boolean;
  /** Strictly requires WebNN hardware NPU (`deviceType: "npu"`). Defaults to `true` in browsers. */
  requireNpu?: boolean;
  /** Explicit opt-in for Node/Vitest unit tests without physical NPU silicon. */
  allowTestWasmFallback?: boolean;
}

export interface WebNnNpuProbeResult {
  readonly available: boolean;
  readonly reason: "ok" | "no_webnn_api" | "no_npu_hardware" | "non_browser";
  readonly detail: string;
}

export class NpuUnavailableError extends Error {
  readonly probe: WebNnNpuProbeResult;
  constructor(probe: WebNnNpuProbeResult) {
    super(
      `Hardware NPU is required for AI audio/highlight inference (WebNN deviceType: "npu" unavailable: ${probe.detail}).`,
    );
    this.name = "NpuUnavailableError";
    this.probe = probe;
  }
}

export interface ClearCastDenoiserResult {
  gainMask64: Float32Array;
  vadProbability: number;
  backend: "webnn-npu" | "wasm";
}

export interface MomentsHighlightResult {
  predictedClass: MomentsHighlightClass;
  probabilities: readonly [number, number, number, number];
  confidence: number;
  backend?: "webnn-npu" | "wasm";
}

interface CachedSession {
  session: ort.InferenceSession;
  backend: "webnn-npu" | "wasm";
}

interface NavigatorWithWebNn extends Navigator {
  readonly ml?: {
    createContext?: (options: {
      deviceType: "npu" | "gpu" | "cpu";
      powerPreference?: "default" | "high-performance" | "low-power";
    }) => Promise<unknown>;
  };
}

let cachedNpuProbePromise: Promise<WebNnNpuProbeResult> | null = null;

/**
 * Strictly probes for a physical Neural Processing Unit (NPU) via W3C WebNN API
 * (`navigator.ml.createContext({ deviceType: "npu" })`). Never falls back to CPU/GPU.
 */
export function probeWebNnNpu(forceRefresh = false): Promise<WebNnNpuProbeResult> {
  if (!forceRefresh && cachedNpuProbePromise) {
    return cachedNpuProbePromise;
  }
  const run = async (): Promise<WebNnNpuProbeResult> => {
    if (typeof navigator === "undefined") {
      return {
        available: false,
        reason: "non_browser",
        detail: "Navigator is unavailable outside browser context.",
      };
    }
    const ml = (navigator as NavigatorWithWebNn).ml;
    if (!ml || typeof ml.createContext !== "function") {
      return {
        available: false,
        reason: "no_webnn_api",
        detail: "WebNN API (navigator.ml) is not enabled in this browser.",
      };
    }
    try {
      const ctx = await ml.createContext({ deviceType: "npu", powerPreference: "low-power" });
      if (ctx) {
        return {
          available: true,
          reason: "ok",
          detail: "WebNN hardware NPU context ready.",
        };
      }
      return {
        available: false,
        reason: "no_npu_hardware",
        detail: "WebNN returned an empty NPU context.",
      };
    } catch (err: unknown) {
      return {
        available: false,
        reason: "no_npu_hardware",
        detail: err instanceof Error ? err.message : "No NPU hardware detected by WebNN.",
      };
    }
  };
  cachedNpuProbePromise = run();
  return cachedNpuProbePromise;
}

export function resetWebNnNpuProbeForTests(): void {
  cachedNpuProbePromise = null;
}

let ortModulePromise: Promise<typeof import("onnxruntime-web")> | null = null;
const urlSessionCache = new Map<string, Promise<CachedSession>>();
const wasmOnlyBufferCache = new WeakMap<Uint8Array, Promise<CachedSession>>();
const autoBufferCache = new WeakMap<Uint8Array, Promise<CachedSession>>();

function loadOrt(): Promise<typeof import("onnxruntime-web")> {
  if (!ortModulePromise) {
    ortModulePromise = import("onnxruntime-web").catch((err) => {
      ortModulePromise = null;
      throw err;
    });
  }
  return ortModulePromise;
}

function configureOrtWasm(ortMod: typeof import("onnxruntime-web"), wasmPath?: string): void {
  const isNodeEnv =
    typeof process !== "undefined" &&
    Boolean(process.versions?.node) &&
    typeof window === "undefined";
  if (wasmPath) {
    ortMod.env.wasm.wasmPaths = wasmPath;
  } else if (!isNodeEnv) {
    // Pin same-origin WASM in both Window and Web Worker contexts (prevents jsDelivr CDN fetches)
    ortMod.env.wasm.wasmPaths = DEFAULT_ONNX_WASM_PATH;
  } else {
    // In Node (e.g. Vitest), keep single-threaded local WASM without CDN fetches
    ortMod.env.wasm.numThreads = 1;
  }
}

async function createSession(
  modelUrlOrBuffer: string | Uint8Array,
  wasmPath?: string,
  requireNpu = true,
  allowTestWasmFallback = false,
): Promise<CachedSession> {
  const ortMod = await loadOrt();
  configureOrtWasm(ortMod, wasmPath);

  if (requireNpu) {
    const probe = await probeWebNnNpu();
    if (probe.available) {
      const webnnProvider = {
        name: "webnn",
        deviceType: "npu",
        powerPreference: "low-power",
      } as unknown as ort.InferenceSession.ExecutionProviderConfig;
      const session =
        typeof modelUrlOrBuffer === "string"
          ? await ortMod.InferenceSession.create(modelUrlOrBuffer, {
              executionProviders: [webnnProvider],
            })
          : await ortMod.InferenceSession.create(modelUrlOrBuffer, {
              executionProviders: [webnnProvider],
            });
      return { session, backend: "webnn-npu" };
    }
    if (!allowTestWasmFallback) {
      throw new NpuUnavailableError(probe);
    }
  }

  const session =
    typeof modelUrlOrBuffer === "string"
      ? await ortMod.InferenceSession.create(modelUrlOrBuffer, {
          executionProviders: ["wasm"],
        })
      : await ortMod.InferenceSession.create(modelUrlOrBuffer, {
          executionProviders: ["wasm"],
        });

  return { session, backend: "wasm" };
}

function getOrCreateSession(
  modelUrlOrBuffer: string | Uint8Array,
  wasmPath?: string,
  requireNpu = true,
  allowTestWasmFallback = false,
): Promise<CachedSession> {
  if (typeof modelUrlOrBuffer === "string") {
    const cacheKey = `${modelUrlOrBuffer}::${wasmPath ?? DEFAULT_ONNX_WASM_PATH}::${requireNpu ? "npu" : "wasm"}::${allowTestWasmFallback ? "test" : "strict"}`;
    const existing = urlSessionCache.get(cacheKey);
    if (existing) return existing;
    const pending = createSession(
      modelUrlOrBuffer,
      wasmPath,
      requireNpu,
      allowTestWasmFallback,
    ).catch((err) => {
      urlSessionCache.delete(cacheKey);
      throw err;
    });
    urlSessionCache.set(cacheKey, pending);
    return pending;
  }

  const targetBufferCache =
    requireNpu && !allowTestWasmFallback ? autoBufferCache : wasmOnlyBufferCache;
  const existing = targetBufferCache.get(modelUrlOrBuffer);
  if (existing) return existing;
  const pending = createSession(
    modelUrlOrBuffer,
    wasmPath,
    requireNpu,
    allowTestWasmFallback,
  ).catch((err) => {
    targetBufferCache.delete(modelUrlOrBuffer);
    throw err;
  });
  targetBufferCache.set(modelUrlOrBuffer, pending);
  return pending;
}

export async function runClearCastDenoiserFrame(
  spectrum64: Float32Array,
  options?: OnnxInferenceOptions,
): Promise<ClearCastDenoiserResult> {
  if (spectrum64.length !== 64) {
    throw new RangeError(`Expected 64-bin Float32Array spectrum, received ${spectrum64.length}`);
  }

  const ortMod = await loadOrt();
  const modelSource = options?.modelUrlOrBuffer ?? DEFAULT_CLEARCAST_MODEL_URL;
  const requireNpu = options?.requireNpu ?? true;
  const allowTestWasmFallback = options?.allowTestWasmFallback ?? false;
  const { session, backend } = await getOrCreateSession(
    modelSource,
    options?.wasmPath,
    requireNpu,
    allowTestWasmFallback,
  );

  const inputTensor = new ortMod.Tensor("float32", spectrum64, [1, 64]);
  const outputs = await session.run({ spectrum: inputTensor });

  const gainTensor = outputs.gain_mask;
  const vadTensor = outputs.vad_prob;
  if (!gainTensor || !vadTensor) {
    throw new Error("ClearCast denoiser ONNX model did not return gain_mask and vad_prob outputs");
  }

  const gainMask64 = Float32Array.from(gainTensor.data as Float32Array);
  const vadProbability = Number((vadTensor.data as Float32Array)[0] ?? 0);

  return {
    gainMask64,
    vadProbability,
    backend,
  };
}

export async function runMomentsHighlightCrnn(
  featureFrames16x12: Float32Array,
  options?: OnnxInferenceOptions,
): Promise<MomentsHighlightResult> {
  if (featureFrames16x12.length !== 12 * 16) {
    throw new RangeError(
      `Expected 192-element (12x16) Float32Array feature tensor, received ${featureFrames16x12.length}`,
    );
  }

  const ortMod = await loadOrt();
  const modelSource = options?.modelUrlOrBuffer ?? DEFAULT_MOMENTS_MODEL_URL;
  const requireNpu = options?.requireNpu ?? true;
  const allowTestWasmFallback = options?.allowTestWasmFallback ?? false;
  const { session, backend } = await getOrCreateSession(
    modelSource,
    options?.wasmPath,
    requireNpu,
    allowTestWasmFallback,
  );

  const inputTensor = new ortMod.Tensor("float32", featureFrames16x12, [1, 12, 16]);
  const outputs = await session.run({ features: inputTensor });

  const probsTensor = outputs.probs;
  if (!probsTensor) {
    throw new Error("Moments highlight CRNN ONNX model did not return probs output");
  }

  const raw = probsTensor.data as Float32Array;
  const probabilities: readonly [number, number, number, number] = [
    Number(raw[0] ?? 0),
    Number(raw[1] ?? 0),
    Number(raw[2] ?? 0),
    Number(raw[3] ?? 0),
  ];

  let bestIndex = 0;
  let bestProb = probabilities[0];
  for (let i = 1; i < 4; i++) {
    const p = probabilities[i] ?? 0;
    if (p > bestProb) {
      bestProb = p;
      bestIndex = i;
    }
  }

  return {
    predictedClass: MOMENTS_HIGHLIGHT_CLASSES[bestIndex] ?? "ambient",
    probabilities,
    confidence: bestProb,
    backend,
  };
}
