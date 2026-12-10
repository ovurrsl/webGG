import type { IsoKeyDescriptor, NovaProStatus } from "@webgg/drivers";
import {
  NOVA_OLED_BYTE_SIZE,
  NOVA_OLED_FEATURE_PAYLOAD_BYTES,
  NOVA_OLED_HEIGHT,
  NOVA_OLED_STRIP_BYTES,
  NOVA_OLED_WIDTH,
  OLED_BYTE_SIZE,
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
  Oled128x64Buffer,
} from "@webgg/effects";
import * as THREE from "three";

export const DEFAULT_OLED_FG_RGBA: readonly [number, number, number, number] = [56, 189, 248, 255];
export const DEFAULT_OLED_BG_RGBA: readonly [number, number, number, number] = [3, 7, 18, 255];

/**
 * Pure RGBA pixel unpacker for 128x40 SteelSeries vertical-page LSB OLED bitmaps (640 bytes).
 * Separated from Canvas2D so it can be unit-tested deterministically in jsdom/Node.
 */
export function unpackOledBitmapToRgba(
  bitmap640: Uint8Array | undefined,
  outRgba: Uint8ClampedArray,
  fgRgba: readonly [number, number, number, number] = DEFAULT_OLED_FG_RGBA,
  bgRgba: readonly [number, number, number, number] = DEFAULT_OLED_BG_RGBA,
): void {
  const expectedBytes = OLED_WIDTH * OLED_HEIGHT * 4;
  if (outRgba.length < expectedBytes) {
    throw new Error(`Expected RGBA buffer of >= ${expectedBytes} bytes.`);
  }

  let buf: Oled128x40Buffer;
  if (bitmap640 && bitmap640.byteLength === OLED_BYTE_SIZE) {
    buf = Oled128x40Buffer.unpackVerticalPages640(bitmap640);
  } else {
    buf = new Oled128x40Buffer();
    buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
    buf.drawBitmapText5x7("STEELSERIES", 30, 8, true);
    buf.drawBitmapText5x7("WEBGG STUDIO", 27, 22, true);
  }

  for (let y = 0; y < OLED_HEIGHT; y++) {
    for (let x = 0; x < OLED_WIDTH; x++) {
      const offset = (y * OLED_WIDTH + x) * 4;
      const rgba = buf.getPixel(x, y) ? fgRgba : bgRgba;
      outRgba[offset] = rgba[0];
      outRgba[offset + 1] = rgba[1];
      outRgba[offset + 2] = rgba[2];
      outRgba[offset + 3] = rgba[3];
    }
  }
}

/**
 * Pure RGBA unpacker for 128x64 Nova Pro Base Station OLED bitmaps.
 * Accepts row-major `Uint8Array(8192)` pixel flags, `1024 B` packed strip bytes (`512 + 512`),
 * or `1034 B` paired `0x93` feature payloads.
 */
export function unpackNovaProOled128x64ToRgba(
  bitmap128x64: Uint8Array | null | undefined,
  outRgba: Uint8ClampedArray,
  fgRgba: readonly [number, number, number, number] = DEFAULT_OLED_FG_RGBA,
  bgRgba: readonly [number, number, number, number] = DEFAULT_OLED_BG_RGBA,
): void {
  const expectedBytes = NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4;
  if (outRgba.length < expectedBytes) {
    throw new Error(`Expected RGBA buffer of >= ${expectedBytes} bytes.`);
  }

  let buf: Oled128x64Buffer;
  const pixelCount = NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT;
  if (bitmap128x64 && bitmap128x64.byteLength === pixelCount) {
    buf = new Oled128x64Buffer();
    for (let y = 0; y < NOVA_OLED_HEIGHT; y++) {
      for (let x = 0; x < NOVA_OLED_WIDTH; x++) {
        if ((bitmap128x64[y * NOVA_OLED_WIDTH + x] ?? 0) !== 0) {
          buf.setPixel(x, y, true);
        }
      }
    }
  } else if (bitmap128x64 && bitmap128x64.byteLength === NOVA_OLED_BYTE_SIZE) {
    const left = new Uint8Array(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
    left.set([0x93, 0, 0, 64, 64], 0);
    left.set(bitmap128x64.subarray(0, NOVA_OLED_STRIP_BYTES), 5);
    const right = new Uint8Array(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
    right.set([0x93, 64, 0, 64, 64], 0);
    right.set(bitmap128x64.subarray(NOVA_OLED_STRIP_BYTES, NOVA_OLED_BYTE_SIZE), 5);
    buf = Oled128x64Buffer.unpackNovaProFeatureStrips([left, right]);
  } else if (bitmap128x64 && bitmap128x64.byteLength === NOVA_OLED_FEATURE_PAYLOAD_BYTES * 2) {
    buf = Oled128x64Buffer.unpackNovaProFeatureStrips([
      bitmap128x64.subarray(0, NOVA_OLED_FEATURE_PAYLOAD_BYTES),
      bitmap128x64.subarray(NOVA_OLED_FEATURE_PAYLOAD_BYTES, NOVA_OLED_FEATURE_PAYLOAD_BYTES * 2),
    ]);
  } else {
    buf = new Oled128x64Buffer();
    buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
    buf.drawBitmapText5x7("NOVA PRO DAC", 26, 20, true);
    buf.drawBitmapText5x7("STANDBY", 42, 36, true);
  }

  outRgba.set(buf.toRgba(fgRgba, bgRgba));
}

export interface NovaOledTextureSurface {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  updateFromBitmap128x64(bitmap128x64: Uint8Array | null | undefined): void;
  updateNovaProStatus(status: NovaProStatus | null | undefined): void;
  dispose(): void;
}

export function createNovaOledTextureSurface(): NovaOledTextureSurface {
  const canvas = document.createElement("canvas");
  canvas.width = NOVA_OLED_WIDTH;
  canvas.height = NOVA_OLED_HEIGHT;
  const ctx = canvas.getContext("2d");
  const rgbaBuffer = new Uint8ClampedArray(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  const paintRgba = (): void => {
    if (ctx) {
      const imgData = ctx.createImageData(NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT);
      imgData.data.set(rgbaBuffer);
      ctx.putImageData(imgData, 0, 0);
    }
    texture.needsUpdate = true;
  };

  const updateFromBitmap128x64 = (bitmap128x64: Uint8Array | null | undefined): void => {
    unpackNovaProOled128x64ToRgba(bitmap128x64, rgbaBuffer);
    paintRgba();
  };

  const updateNovaProStatus = (status: NovaProStatus | null | undefined): void => {
    const buf = new Oled128x64Buffer();
    buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
    if (!status) {
      buf.drawBitmapText5x7("NOVA PRO DAC", 26, 20, true);
      buf.drawBitmapText5x7("STANDBY", 42, 36, true);
    } else {
      const hs = `HS:${status.headsetBatteryBars}/8`;
      const dk = `DK:${status.dockBatteryBars}/8`;
      buf.drawBitmapText5x7(`${hs} ${dk}`, 6, 8, true);
      buf.drawLine(4, 20, NOVA_OLED_WIDTH - 5, 20, true);
      const anc =
        status.ancMode === "anc" ? "ANC" : status.ancMode === "transparency" ? "TRN" : "OFF";
      const vol = status.wheelVolumeByte ?? 0;
      buf.drawBitmapText5x7(`${anc} VOL:${vol}`, 6, 28, true);
      const gain = status.gainMode === "high" ? "HI" : "LO";
      const mute = status.micMuted ? "MUTE" : "LIVE";
      buf.drawBitmapText5x7(`GAIN:${gain} ${mute}`, 6, 44, true);
    }
    rgbaBuffer.set(buf.toRgba(DEFAULT_OLED_FG_RGBA, DEFAULT_OLED_BG_RGBA));
    paintRgba();
  };

  updateNovaProStatus(null);

  return {
    canvas,
    texture,
    updateFromBitmap128x64,
    updateNovaProStatus,
    dispose() {
      texture.dispose();
    },
  };
}

export interface OledTextureSurface {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  updateFromBitmap(bitmap640: Uint8Array | undefined): void;
  updateNovaProStatus(status: NovaProStatus | null | undefined): void;
  updateTextLines(line1: string, line2: string): void;
  dispose(): void;
}

export function createOledTextureSurface(): OledTextureSurface {
  const canvas = document.createElement("canvas");
  canvas.width = OLED_WIDTH;
  canvas.height = OLED_HEIGHT;
  const ctx = canvas.getContext("2d");
  const rgbaBuffer = new Uint8ClampedArray(OLED_WIDTH * OLED_HEIGHT * 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  const paintBuffer = (bitmap640: Uint8Array | undefined): void => {
    unpackOledBitmapToRgba(bitmap640, rgbaBuffer);
    if (ctx) {
      const imgData = ctx.createImageData(OLED_WIDTH, OLED_HEIGHT);
      imgData.data.set(rgbaBuffer);
      ctx.putImageData(imgData, 0, 0);
    }
    texture.needsUpdate = true;
  };

  paintBuffer(undefined);

  return {
    canvas,
    texture,
    updateFromBitmap: paintBuffer,
    updateNovaProStatus(status: NovaProStatus | null | undefined) {
      const buf = new Oled128x40Buffer();
      buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
      if (!status) {
        buf.drawBitmapText5x7("NOVA PRO DAC", 26, 8, true);
        buf.drawBitmapText5x7("STANDBY", 42, 22, true);
      } else {
        const hs = `HS:${status.headsetBatteryBars}/8`;
        const dk = `DK:${status.dockBatteryBars}/8`;
        buf.drawBitmapText5x7(`${hs} ${dk}`, 6, 6, true);
        const anc =
          status.ancMode === "anc" ? "ANC" : status.ancMode === "transparency" ? "TRN" : "OFF";
        const vol = status.wheelVolumeByte ?? 0;
        buf.drawBitmapText5x7(`${anc} VOL:${vol}`, 6, 17, true);
        const gain = status.gainMode === "high" ? "HI" : "LO";
        const mute = status.micMuted ? "MUTE" : "LIVE";
        buf.drawBitmapText5x7(`GAIN:${gain} ${mute}`, 6, 28, true);
      }
      paintBuffer(buf.packVerticalPages640());
    },
    updateTextLines(line1: string, line2: string) {
      const buf = new Oled128x40Buffer();
      buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
      buf.drawBitmapText5x7(line1.slice(0, 18), 8, 8, true);
      buf.drawBitmapText5x7(line2.slice(0, 18), 8, 22, true);
      paintBuffer(buf.packVerticalPages640());
    },
    dispose() {
      texture.dispose();
    },
  };
}

export function createBrushedMetalRoughnessTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#525252";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const shade = 64 + ((y * 19 + (y % 7) * 11) % 36);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function createClothWeaveTextures(): {
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  if (bCtx && rCtx) {
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const checker = ((x + y) / 4) % 2 === 0;
        bCtx.fillStyle = checker ? "#b4b4b4" : "#565656";
        bCtx.fillRect(x, y, 3, 2);
        rCtx.fillStyle = checker ? "#e8e8e8" : "#c4c4c4";
        rCtx.fillRect(x, y, 3, 3);
      }
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(28, 16);
  bumpMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(28, 16);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { bumpMap, roughnessMap };
}

export function createHoneycombMaskTextures(): {
  readonly alphaMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const alphaCanvas = document.createElement("canvas");
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (aCtx && bCtx) {
    aCtx.fillStyle = "#ffffff";
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#c8c8c8";
    bCtx.fillRect(0, 0, size, size);

    const stepX = 28;
    const stepY = 24;
    // Leave front/button palm margin solid, perforate center/rear shell UV zone
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) {
        const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
        const cy = row * stepY;
        const normX = cx / size;
        const normY = cy / size;
        const inCutoutZone = normY > 0.24 && normY < 0.88 && normX > 0.18 && normX < 0.82;
        if (!inCutoutZone) continue;

        const r = 8.5;
        aCtx.fillStyle = "#000000";
        aCtx.beginPath();
        aCtx.moveTo(cx, cy - r);
        aCtx.lineTo(cx + r * 0.86, cy);
        aCtx.lineTo(cx, cy + r);
        aCtx.lineTo(cx - r * 0.86, cy);
        aCtx.closePath();
        aCtx.fill();

        bCtx.fillStyle = "#202020";
        bCtx.beginPath();
        bCtx.moveTo(cx, cy - r * 1.05);
        bCtx.lineTo(cx + r * 0.9, cy);
        bCtx.lineTo(cx, cy + r * 1.05);
        bCtx.lineTo(cx - r * 0.9, cy);
        bCtx.closePath();
        bCtx.fill();
      }
    }
  }

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.colorSpace = THREE.NoColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;

  return { alphaMap, bumpMap };
}

export function createUndersideSensorDecalTexture(modelName: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#11151d";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#2a3444";
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 232, 232);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 18px monospace";
    ctx.textAlign = "center";
    ctx.fillText("STEELSERIES", 128, 52);
    ctx.fillStyle = "#ff6b2b";
    ctx.font = "bold 15px monospace";
    ctx.fillText(modelName, 128, 78);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "13px monospace";
    ctx.fillText("TRUEMOVE AIR", 128, 178);
    ctx.fillText("18000 CPI OPTICAL", 128, 200);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStudioFloorGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#090c12";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a single 10x9 texture atlas for all 88 ISO-UK TKL keycap legends.
 */
export function createKeycapAtlasTexture(keys: readonly IsoKeyDescriptor[]): {
  readonly texture: THREE.CanvasTexture;
  readonly cols: number;
  readonly rows: number;
} {
  const cols = 10;
  const rows = 9;
  const cell = 128;
  const canvas = document.createElement("canvas");
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#171b24";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    keys.forEach((k, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x0 = col * cell;
      const y0 = row * cell;

      ctx.fillStyle = "#191e28";
      ctx.fillRect(x0 + 4, y0 + 4, cell - 8, cell - 8);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = k.label.length > 3 ? "bold 22px sans-serif" : "bold 32px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(k.label, x0 + cell * 0.5, y0 + (k.secondaryLabel ? cell * 0.58 : cell * 0.5));

      if (k.secondaryLabel) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 20px sans-serif";
        ctx.fillText(k.secondaryLabel, x0 + cell * 0.5, y0 + cell * 0.3);
      }
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, cols, rows };
}

const MATERIAL_TEXTURE_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "emissiveMap",
  "aoMap",
  "alphaMap",
  "bumpMap",
  "envMap",
  "lightMap",
  "clearcoatMap",
  "clearcoatRoughnessMap",
] as const;

function disposeMaterialAndTextures(
  material: THREE.Material,
  disposedTextures: Set<THREE.Texture>,
): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const candidate = record[key];
    if (candidate instanceof THREE.Texture && !disposedTextures.has(candidate)) {
      disposedTextures.add(candidate);
      candidate.dispose();
    }
  }
  material.dispose();
}

/**
 * Recursively disposes every BufferGeometry, Material, Texture map, and InstancedMesh buffer
 * under `root` to guarantee zero GPU memory leaks on unmount or device switch.
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
    const meshLike = obj as THREE.Mesh;
    if (meshLike.geometry instanceof THREE.BufferGeometry) {
      if (!disposedGeometries.has(meshLike.geometry)) {
        disposedGeometries.add(meshLike.geometry);
        meshLike.geometry.dispose();
      }
    }
    const mat = meshLike.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !disposedMaterials.has(m)) {
          disposedMaterials.add(m);
          disposeMaterialAndTextures(m, disposedTextures);
        }
      }
    } else if (mat && !disposedMaterials.has(mat)) {
      disposedMaterials.add(mat);
      disposeMaterialAndTextures(mat, disposedTextures);
    }
  });
}
