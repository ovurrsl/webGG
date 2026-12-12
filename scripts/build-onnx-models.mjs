import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

// ---------------------------------------------------------------------------
// Minimal zero-dependency Protobuf wire encoder (ONNX IR v7, opset 13)
// ---------------------------------------------------------------------------

function encodeVarint(value) {
  let n = BigInt(value);
  if (n < 0n) {
    n = BigInt.asUintN(64, n);
  }
  const bytes = [];
  while (n >= 0x80n) {
    bytes.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  bytes.push(Number(n));
  return Uint8Array.from(bytes);
}

function concatBytes(chunks) {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function fieldTag(fieldNumber, wireType) {
  return encodeVarint((fieldNumber << 3) | wireType);
}

function fieldVarint(fieldNumber, value) {
  return concatBytes([fieldTag(fieldNumber, 0), encodeVarint(value)]);
}

function fieldBytes(fieldNumber, bytes) {
  return concatBytes([fieldTag(fieldNumber, 2), encodeVarint(bytes.length), bytes]);
}

function fieldString(fieldNumber, str) {
  return fieldBytes(fieldNumber, new TextEncoder().encode(str));
}

// ---------------------------------------------------------------------------
// ONNX Protobuf Builders
// ---------------------------------------------------------------------------

const ONNX_FLOAT = 1;
const ATTR_INT = 2;
const ATTR_INTS = 7;

function buildValueInfo(name, dims) {
  const dimMsgs = dims.map((d) => fieldBytes(1, fieldVarint(1, d)));
  const shapeMsg = concatBytes(dimMsgs);
  const tensorTypeMsg = concatBytes([fieldVarint(1, ONNX_FLOAT), fieldBytes(2, shapeMsg)]);
  const typeProtoMsg = fieldBytes(1, tensorTypeMsg);
  return concatBytes([fieldString(1, name), fieldBytes(2, typeProtoMsg)]);
}

function buildFloatTensor(name, dims, data) {
  const f32 = data instanceof Float32Array ? data : Float32Array.from(data);
  const rawBytes = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
  const parts = [];
  for (const d of dims) {
    parts.push(fieldVarint(1, d));
  }
  parts.push(fieldVarint(2, ONNX_FLOAT));
  parts.push(fieldString(8, name));
  parts.push(fieldBytes(9, rawBytes));
  return concatBytes(parts);
}

function buildIntAttr(name, value) {
  return concatBytes([fieldString(1, name), fieldVarint(3, value), fieldVarint(20, ATTR_INT)]);
}

function buildIntsAttr(name, values) {
  const parts = [fieldString(1, name)];
  for (const v of values) {
    parts.push(fieldVarint(8, v));
  }
  parts.push(fieldVarint(20, ATTR_INTS));
  return concatBytes(parts);
}

function buildNode({ opType, name, inputs, outputs, attributes = [] }) {
  const parts = [];
  for (const inp of inputs) {
    parts.push(fieldString(1, inp));
  }
  for (const out of outputs) {
    parts.push(fieldString(2, out));
  }
  parts.push(fieldString(3, name));
  parts.push(fieldString(4, opType));
  for (const attr of attributes) {
    parts.push(fieldBytes(5, attr));
  }
  return concatBytes(parts);
}

function buildModelProto({ graphName, inputs, outputs, initializers, nodes }) {
  const graphParts = [];
  for (const node of nodes) {
    graphParts.push(fieldBytes(1, node));
  }
  graphParts.push(fieldString(2, graphName));
  for (const init of initializers) {
    graphParts.push(fieldBytes(5, init));
  }
  for (const inp of inputs) {
    graphParts.push(fieldBytes(11, inp));
  }
  for (const out of outputs) {
    graphParts.push(fieldBytes(12, out));
  }
  const graphMsg = concatBytes(graphParts);
  const opsetMsg = concatBytes([fieldString(1, ""), fieldVarint(2, 13)]);

  return concatBytes([
    fieldVarint(1, 7), // ir_version = 7
    fieldString(2, "webGG-onnx-builder"),
    fieldString(3, "1.0.0"),
    fieldBytes(7, graphMsg),
    fieldBytes(8, opsetMsg),
  ]);
}

// ---------------------------------------------------------------------------
// Model 1: ClearCast AI Dual-Head Denoiser + VAD
// Input: spectrum [1, 64]
// Hidden: MatMul(W1[64,48]) + Add(b1[48]) -> Relu -> h [1, 48]
// Head A: MatMul(W2[48,64]) + Add(b2[64]) -> Sigmoid -> gain_mask [1, 64]
// Head B: MatMul(W_vad[48,1]) + Add(b_vad[1]) -> Sigmoid -> vad_prob [1, 1]
// ---------------------------------------------------------------------------

function buildClearCastDenoiserModel() {
  const inDim = 64;
  const hiddenDim = 48;

  const W1 = new Float32Array(inDim * hiddenDim);
  const b1 = new Float32Array(hiddenDim);

  // Hidden units 0..22: speech formant band (bins 6..28)
  for (let h = 0; h < 23; h++) {
    const bin = 6 + h;
    W1[bin * hiddenDim + h] = 1.5;
    b1[h] = 0.0;
  }
  // Hidden units 23..27: low-frequency fan hum (bins 0..4)
  for (let h = 0; h < 5; h++) {
    const bin = h;
    W1[bin * hiddenDim + (23 + h)] = 1.5;
    b1[23 + h] = 0.0;
  }
  // Hidden units 28..47: upper-band / key-click bins (29..63)
  for (let bin = 29; bin < 64; bin++) {
    const h = 28 + Math.min(19, Math.floor((bin - 29) / 2));
    W1[bin * hiddenDim + h] = 0.8;
  }

  const W2 = new Float32Array(hiddenDim * inDim);
  const b2 = new Float32Array(inDim);

  for (let bin = 0; bin < inDim; bin++) {
    if (bin <= 4) {
      // Attenuate low-frequency fan hum
      b2[bin] = -1.8;
      W2[(23 + bin) * inDim + bin] = -1.2;
    } else if (bin >= 6 && bin <= 28) {
      // Preserve speech-band bins
      b2[bin] = 0.2;
      W2[(bin - 6) * inDim + bin] = 1.8;
    } else {
      // Mild attenuation for transition / upper key-click band
      b2[bin] = -0.6;
      const h = bin >= 29 ? 28 + Math.min(19, Math.floor((bin - 29) / 2)) : 0;
      W2[h * inDim + bin] = -0.5;
    }
  }

  const Wvad = new Float32Array(hiddenDim * 1);
  const bvad = new Float32Array([0.0]);
  bvad[0] = -0.8;
  for (let h = 0; h < 23; h++) {
    Wvad[h] = 0.35;
  }
  for (let h = 23; h < 28; h++) {
    Wvad[h] = -0.6;
  }
  for (let h = 28; h < 48; h++) {
    Wvad[h] = -0.05;
  }

  return buildModelProto({
    graphName: "clearcast_denoiser",
    inputs: [buildValueInfo("spectrum", [1, 64])],
    outputs: [buildValueInfo("gain_mask", [1, 64]), buildValueInfo("vad_prob", [1, 1])],
    initializers: [
      buildFloatTensor("W1", [64, 48], W1),
      buildFloatTensor("b1", [48], b1),
      buildFloatTensor("W2", [48, 64], W2),
      buildFloatTensor("b2", [64], b2),
      buildFloatTensor("W_vad", [48, 1], Wvad),
      buildFloatTensor("b_vad", [1], bvad),
    ],
    nodes: [
      buildNode({ opType: "MatMul", name: "mm1", inputs: ["spectrum", "W1"], outputs: ["h1_raw"] }),
      buildNode({ opType: "Add", name: "add1", inputs: ["h1_raw", "b1"], outputs: ["h1_bias"] }),
      buildNode({ opType: "Relu", name: "relu1", inputs: ["h1_bias"], outputs: ["h1"] }),
      buildNode({ opType: "MatMul", name: "mm_gain", inputs: ["h1", "W2"], outputs: ["gain_raw"] }),
      buildNode({
        opType: "Add",
        name: "add_gain",
        inputs: ["gain_raw", "b2"],
        outputs: ["gain_logit"],
      }),
      buildNode({
        opType: "Sigmoid",
        name: "sig_gain",
        inputs: ["gain_logit"],
        outputs: ["gain_mask"],
      }),
      buildNode({
        opType: "MatMul",
        name: "mm_vad",
        inputs: ["h1", "W_vad"],
        outputs: ["vad_raw"],
      }),
      buildNode({
        opType: "Add",
        name: "add_vad",
        inputs: ["vad_raw", "b_vad"],
        outputs: ["vad_logit"],
      }),
      buildNode({
        opType: "Sigmoid",
        name: "sig_vad",
        inputs: ["vad_logit"],
        outputs: ["vad_prob"],
      }),
    ],
  });
}

// ---------------------------------------------------------------------------
// Model 2: Moments Highlight CRNN
// Input: features [1, 12, 16] (ch 0..7 = mel audio, ch 8..11 = HUD ROI delta)
// Conv(W[16, 12, 3], B[16], pads=[1,1]) -> Relu -> ReduceMean(axes=[2], keepdims=0)
// -> MatMul(W_cls[16, 4]) + Add(b_cls[4]) -> Softmax(axis=1) -> probs [1, 4]
// Classes: ["ambient", "voice_callout", "combat_burst", "victory_flash"]
// ---------------------------------------------------------------------------

function buildMomentsHighlightCrnnModel() {
  const outCh = 16;
  const inCh = 12;
  const kernel = 3;

  const Wconv = new Float32Array(outCh * inCh * kernel);
  const Bconv = new Float32Array(outCh);

  const setConvWeight = (oc, ic, k, val) => {
    Wconv[(oc * inCh + ic) * kernel + k] = val;
  };

  // Filters 0..3: ambient
  for (let oc = 0; oc < 4; oc++) {
    Bconv[oc] = 0.35;
    for (let ic = 0; ic < 12; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, -0.15);
      }
    }
  }

  // Filters 4..7: voice_callout (mid mel audio bands 2..5, low HUD delta)
  for (let oc = 4; oc < 8; oc++) {
    Bconv[oc] = -0.2;
    for (let ic = 2; ic <= 5; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, 0.35);
      }
    }
    for (let ic = 8; ic < 12; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, -0.25);
      }
    }
  }

  // Filters 8..11: combat_burst (strong audio 0..7 + strong HUD delta 8..11)
  for (let oc = 8; oc < 12; oc++) {
    Bconv[oc] = -1.0;
    for (let ic = 0; ic < 12; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, 0.25);
      }
    }
  }

  // Filters 12..15: victory_flash (strong HUD luminance/flash 8..11, quiet bass 0..1)
  for (let oc = 12; oc < 16; oc++) {
    Bconv[oc] = -0.7;
    for (let ic = 8; ic < 12; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, 0.55);
      }
    }
    for (let ic = 0; ic <= 1; ic++) {
      for (let k = 0; k < 3; k++) {
        setConvWeight(oc, ic, k, -0.35);
      }
    }
  }

  const Wcls = new Float32Array(16 * 4);
  const bcls = new Float32Array([0.4, -0.1, -0.2, -0.2]);

  for (let i = 0; i < 4; i++) {
    Wcls[i * 4 + 0] = 1.5; // ambient
    Wcls[(4 + i) * 4 + 1] = 1.5; // voice_callout
    Wcls[(8 + i) * 4 + 2] = 2.0; // combat_burst
    Wcls[(12 + i) * 4 + 3] = 1.6; // victory_flash
  }

  return buildModelProto({
    graphName: "moments_highlight_crnn",
    inputs: [buildValueInfo("features", [1, 12, 16])],
    outputs: [buildValueInfo("probs", [1, 4])],
    initializers: [
      buildFloatTensor("W_conv", [16, 12, 3], Wconv),
      buildFloatTensor("B_conv", [16], Bconv),
      buildFloatTensor("W_cls", [16, 4], Wcls),
      buildFloatTensor("b_cls", [4], bcls),
    ],
    nodes: [
      buildNode({
        opType: "Conv",
        name: "conv1",
        inputs: ["features", "W_conv", "B_conv"],
        outputs: ["c1"],
        attributes: [buildIntsAttr("pads", [1, 1])],
      }),
      buildNode({ opType: "Relu", name: "relu1", inputs: ["c1"], outputs: ["r1"] }),
      buildNode({
        opType: "ReduceMean",
        name: "pool1",
        inputs: ["r1"],
        outputs: ["pooled"],
        attributes: [buildIntsAttr("axes", [2]), buildIntAttr("keepdims", 0)],
      }),
      buildNode({
        opType: "MatMul",
        name: "mm_cls",
        inputs: ["pooled", "W_cls"],
        outputs: ["raw"],
      }),
      buildNode({ opType: "Add", name: "add_cls", inputs: ["raw", "b_cls"], outputs: ["logits"] }),
      buildNode({
        opType: "Softmax",
        name: "softmax1",
        inputs: ["logits"],
        outputs: ["probs"],
        attributes: [buildIntAttr("axis", 1)],
      }),
    ],
  });
}

// ---------------------------------------------------------------------------
// Main: emit models & copy same-origin onnxruntime-web WASM assets
// ---------------------------------------------------------------------------

function main() {
  const modelsDir = path.join(REPO_ROOT, "apps", "web", "public", "models");
  const onnxDir = path.join(REPO_ROOT, "apps", "web", "public", "onnx");
  mkdirSync(modelsDir, { recursive: true });
  mkdirSync(onnxDir, { recursive: true });

  const clearcastBytes = buildClearCastDenoiserModel();
  const clearcastPath = path.join(modelsDir, "clearcast-denoiser.onnx");
  writeFileSync(clearcastPath, clearcastBytes);
  console.log(`Wrote ${clearcastPath} (${clearcastBytes.length} bytes)`);

  const momentsBytes = buildMomentsHighlightCrnnModel();
  const momentsPath = path.join(modelsDir, "moments-highlight-crnn.onnx");
  writeFileSync(momentsPath, momentsBytes);
  console.log(`Wrote ${momentsPath} (${momentsBytes.length} bytes)`);

  const candidateDistDirs = [
    path.join(REPO_ROOT, "packages", "media-ai", "node_modules", "onnxruntime-web", "dist"),
    path.join(REPO_ROOT, "node_modules", "onnxruntime-web", "dist"),
  ];
  const ortDistDir = candidateDistDirs.find((dir) => existsSync(dir));
  if (!ortDistDir) {
    throw new Error("Could not locate onnxruntime-web/dist. Run pnpm install first.");
  }

  const copied = [];
  for (const entry of readdirSync(ortDistDir)) {
    if (entry.startsWith("ort-wasm") && (entry.endsWith(".wasm") || entry.endsWith(".mjs"))) {
      copyFileSync(path.join(ortDistDir, entry), path.join(onnxDir, entry));
      copied.push(entry);
    }
  }
  console.log(`Copied ${copied.length} ONNX WASM assets into ${onnxDir}: ${copied.join(", ")}`);
}

main();
