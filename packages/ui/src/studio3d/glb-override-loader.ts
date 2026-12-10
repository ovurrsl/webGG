import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const SAFE_RELATIVE_GLB_RE = /^\/models\/[a-zA-Z0-9._/-]+\.glb(?:\?[a-zA-Z0-9._=&-]*)?$/i;

/**
 * Validates that a `.glb` override URL is strictly local/same-origin (`connect-src 'self'` CSP safe):
 * - Accepts relative `/models/*.glb` without parent traversal (`..`)
 * - Accepts `blob:` object URLs
 * - Accepts same-origin `http(s):` URLs pointing to `/models/*.glb`
 * - Rejects any cross-origin, remote `https://`, `javascript:`, `data:`, or `file:` URL.
 */
export function isSafeLocalGlbUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:") ||
    trimmed.startsWith("//")
  ) {
    return false;
  }

  if (trimmed.startsWith("blob:")) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "blob:";
    } catch {
      return false;
    }
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.includes("..") || trimmed.includes("\\")) return false;
    return SAFE_RELATIVE_GLB_RE.test(trimmed);
  }

  if (typeof window !== "undefined" && window.location && window.location.origin !== "null") {
    try {
      const parsed = new URL(trimmed);
      if (parsed.origin !== window.location.origin) {
        return false;
      }
      if (parsed.pathname.includes("..")) {
        return false;
      }
      return SAFE_RELATIVE_GLB_RE.test(`${parsed.pathname}${parsed.search}`);
    } catch {
      return false;
    }
  }

  return false;
}

export async function loadLocalGlbOverride(
  url: string,
  targetMaxExtent = 3.2,
  signal?: AbortSignal,
): Promise<THREE.Group> {
  if (!isSafeLocalGlbUrl(url)) {
    throw new Error(`Blocked unsafe or cross-origin GLB override URL: "${url}"`);
  }
  if (signal?.aborted) {
    throw new DOMException("GLB override load aborted.", "AbortError");
  }

  const loader = new GLTFLoader();
  loader.setCrossOrigin("same-origin");

  const gltf: GLTF = await new Promise<GLTF>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException("GLB override load aborted.", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    loader.load(
      url,
      (loaded) => {
        signal?.removeEventListener("abort", onAbort);
        resolve(loaded);
      },
      undefined,
      (err) => {
        signal?.removeEventListener("abort", onAbort);
        reject(err instanceof Error ? err : new Error("Failed to load local GLB override."));
      },
    );
  });

  const root = new THREE.Group();
  root.name = "local-glb-override";
  root.add(gltf.scene);

  const box = new THREE.Box3().setFromObject(gltf.scene);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetMaxExtent / maxDim;
    gltf.scene.scale.multiplyScalar(scale);
    gltf.scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  }

  gltf.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return root;
}
