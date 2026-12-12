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
}

export interface ClearCastDenoiserResult {
  gainMask64: Float32Array;
  vadProbability: number;
  backend: "webgpu" | "wasm";
}

export interface MomentsHighlightResult {
  predictedClass: MomentsHighlightClass;
  probabilities: readonly [number, number, number, number];
  confidence: number;
}

interface CachedSession {
  session: ort.InferenceSession;
  backend: "webgpu" | "wasm";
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
  preferWasmOnly = true,
): Promise<CachedSession> {
  const ortMod = await loadOrt();
  configureOrtWasm(ortMod, wasmPath);

  if (!preferWasmOnly && typeof navigator !== "undefined" && "gpu" in navigator) {
    const gpu = (
      navigator as Navigator & {
        gpu?: { requestAdapter?: () => Promise<unknown | null> };
      }
    ).gpu;
    const adapter =
      gpu && typeof gpu.requestAdapter === "function"
        ? await gpu.requestAdapter().catch(() => null)
        : null;
    if (adapter) {
      try {
        const session =
          typeof modelUrlOrBuffer === "string"
            ? await ortMod.InferenceSession.create(modelUrlOrBuffer, {
                executionProviders: ["webgpu"],
              })
            : await ortMod.InferenceSession.create(modelUrlOrBuffer, {
                executionProviders: ["webgpu"],
              });
        return { session, backend: "webgpu" };
      } catch {
        // Fall back cleanly to same-origin WASM
      }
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
  preferWasmOnly = true,
): Promise<CachedSession> {
  if (typeof modelUrlOrBuffer === "string") {
    const cacheKey = `${modelUrlOrBuffer}::${wasmPath ?? DEFAULT_ONNX_WASM_PATH}::${preferWasmOnly ? "wasm" : "auto"}`;
    const existing = urlSessionCache.get(cacheKey);
    if (existing) return existing;
    const pending = createSession(modelUrlOrBuffer, wasmPath, preferWasmOnly).catch((err) => {
      urlSessionCache.delete(cacheKey);
      throw err;
    });
    urlSessionCache.set(cacheKey, pending);
    return pending;
  }

  const targetBufferCache = preferWasmOnly ? wasmOnlyBufferCache : autoBufferCache;
  const existing = targetBufferCache.get(modelUrlOrBuffer);
  if (existing) return existing;
  const pending = createSession(modelUrlOrBuffer, wasmPath, preferWasmOnly).catch((err) => {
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
  // Default to same-origin WASM so WebGPU JSEP Embind `new Function` is never invoked under strict CSP
  const preferWasmOnly = options?.preferWasmOnly ?? true;
  const { session, backend } = await getOrCreateSession(
    modelSource,
    options?.wasmPath,
    preferWasmOnly,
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
  // 1D Conv nodes in the CRNN model execute reliably on same-origin WASM across all GPUs/headless Chrome
  const preferWasmOnly = options?.preferWasmOnly ?? true;
  const { session } = await getOrCreateSession(modelSource, options?.wasmPath, preferWasmOnly);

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
  };
}
