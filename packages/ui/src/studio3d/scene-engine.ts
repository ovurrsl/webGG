import type { DeviceFamilyId } from "@webgg/core";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { Pass } from "three/addons/postprocessing/Pass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SAOPass } from "three/addons/postprocessing/SAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { WebGGAccent, WebGGThemeMode } from "../primitives/Primitives.js";
import { StudioOrbitController } from "./camera-controller.js";
import { isSafeLocalGlbUrl, loadLocalGlbOverride } from "./glb-override-loader.js";
import { createAeroxMouseModel } from "./models/aerox-mice-model.js";
import { createApexProGen3Model } from "./models/apex-pro-gen3-model.js";
import {
  createArena9Model,
  createNovaProModel,
  createQckPrismModel,
} from "./models/nova-pro-and-wave3-models.js";
import {
  type DeviceModelHandle,
  type ModelUpdateContext,
  tagSubtreeLogicalId,
} from "./models/shared.js";
import { createStudioFloorGridTexture, disposeObject3DResources } from "./textures.js";
import type {
  ApexStudioState,
  MouseStudioState,
  NovaProStudioState,
  QckPrismStudioState,
  StudioCameraPreset,
  StudioDeskDeviceItem,
  StudioQualityTier,
  StudioViewMode,
} from "./types.js";

export interface HardwareStudioEngineConfig {
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly mode: StudioViewMode;
  readonly quality: StudioQualityTier;
  readonly cameraPreset: StudioCameraPreset;
  readonly focusedDevice: StudioDeskDeviceItem | null;
  readonly deskDevices: readonly StudioDeskDeviceItem[];
  readonly apexState?: ApexStudioState | undefined;
  readonly mouseState?: MouseStudioState | undefined;
  readonly novaProState?: NovaProStudioState | undefined;
  readonly qckPrismState?: QckPrismStudioState | undefined;
  readonly glbOverrideUrls?: Readonly<Partial<Record<DeviceFamilyId, string>>> | undefined;
  readonly onFocusDevice?: ((logicalId: string) => void) | undefined;
}

export function probeWebGL2Support(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (typeof WebGL2RenderingContext === "undefined") {
    return false;
  }
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false });
    if (!gl) return false;
    const loseExt = gl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();
    return true;
  } catch {
    return false;
  }
}

interface ContentVisibilityAutoStateEvent extends Event {
  readonly skipped: boolean;
}

function buildModelForFamily(
  family: DeviceFamilyId | null,
  includeXrayCutaway: boolean,
  layout: "focus" | "desk" = "focus",
): DeviceModelHandle {
  switch (family) {
    case "keyboard-apex-pro-gen3":
      return createApexProGen3Model({ includeXrayCutaway });
    case "mouse-aerox3-gen2":
      return createAeroxMouseModel("mouse-aerox3-gen2");
    case "mouse-aerox5-wireless":
      return createAeroxMouseModel("mouse-aerox5-wireless");
    case "headset-nova-pro":
      return createNovaProModel({ layout });
    case "audio-arena-9":
      return createArena9Model({ layout });
    case "mousemat-qck-prism":
      return createQckPrismModel();
    default:
      return createApexProGen3Model({ includeXrayCutaway });
  }
}

export class HardwareStudioEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;
  private readonly orbit: StudioOrbitController;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly rootModelsGroup = new THREE.Group();
  private readonly floorMesh: THREE.Mesh;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;

  private composer: EffectComposer | null = null;
  private composerPasses: Pass[] = [];
  private composerTarget: THREE.WebGLRenderTarget | null = null;

  private activeModels: {
    readonly logicalId: string;
    readonly family: DeviceFamilyId | null;
    readonly handle: DeviceModelHandle;
  }[] = [];
  private glbOverrideGroup: THREE.Group | null = null;
  private glbAbortController: AbortController | null = null;

  private config: HardwareStudioEngineConfig;
  private sceneSignature = "";
  private activeGlbSignature = "";
  private lastQuality: StudioQualityTier | null = null;
  private lastCameraSignature = "";
  private width = 800;
  private height = 450;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private needsRender = true;
  private documentHidden = typeof document !== "undefined" ? document.hidden : false;
  private containerSkipped = false;
  private reducedMotion = false;
  private contextLost = false;
  private disposed = false;

  private readonly motionMql: MediaQueryList | null;
  private readonly resizeObserver: ResizeObserver | null = null;

  private readonly onVisibilityChange = (): void => {
    this.documentHidden = document.hidden;
    if (this.documentHidden) {
      this.cancelPendingRaf();
    } else {
      this.lastFrameMs = performance.now();
      this.invalidate();
    }
  };

  private readonly onContentVisibilityChange = (event: Event): void => {
    const cvEvent = event as ContentVisibilityAutoStateEvent;
    this.containerSkipped = Boolean(cvEvent.skipped);
    if (this.containerSkipped) {
      this.cancelPendingRaf();
    } else {
      this.lastFrameMs = performance.now();
      this.invalidate();
    }
  };

  private readonly onReducedMotionChange = (): void => {
    this.reducedMotion = Boolean(this.motionMql?.matches);
    if (this.reducedMotion) {
      this.cancelPendingRaf();
    }
    this.invalidate();
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.cancelPendingRaf();
  };

  private readonly onContextRestored = (): void => {
    this.contextLost = false;
    this.rebuildComposer();
    this.invalidate();
  };

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    initialConfig: HardwareStudioEngineConfig,
  ) {
    this.canvas = canvas;
    this.container = container;
    this.config = initialConfig;

    this.motionMql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    this.reducedMotion = Boolean(this.motionMql?.matches);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: initialConfig.quality !== "ultra",
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.08, 45);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    disposeObject3DResources(roomEnv);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.85;

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.position.set(3.2, 5.4, 3.6);
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 18;
    this.keyLight.shadow.camera.left = -4.2;
    this.keyLight.shadow.camera.right = 4.2;
    this.keyLight.shadow.camera.top = 4.2;
    this.keyLight.shadow.camera.bottom = -4.2;

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    this.rimLight.position.set(-4.0, 2.6, -3.5);

    this.fillLight = new THREE.DirectionalLight(0xff9e6d, 0.55);
    this.fillLight.position.set(2.5, 1.8, -3.8);

    this.scene.add(this.keyLight, this.rimLight, this.fillLight, this.rootModelsGroup);

    const floorTex = createStudioFloorGridTexture();
    const floorGeom = new THREE.PlaneGeometry(24, 24);
    floorGeom.rotateX(-Math.PI / 2);
    this.floorMesh = new THREE.Mesh(
      floorGeom,
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.85,
        metalness: 0.12,
      }),
    );
    this.floorMesh.position.y = -0.004;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    this.orbit = new StudioOrbitController(this.camera, this.canvas, {
      onInvalidate: () => this.invalidate(),
      onClickCanvas: (ndc, multiSelect) => this.handleCanvasClick(ndc, multiSelect),
    });

    this.measureAndResize();
    this.applyConfig(initialConfig, true);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibilityChange);
    }
    this.container.addEventListener(
      "contentvisibilityautostatechange",
      this.onContentVisibilityChange,
    );
    this.motionMql?.addEventListener("change", this.onReducedMotionChange);
    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        this.measureAndResize();
      });
      this.resizeObserver.observe(this.container);
    }

    this.lastFrameMs = performance.now();
    this.invalidate();
  }

  invalidate(): void {
    if (this.disposed || this.documentHidden || this.containerSkipped || this.contextLost) {
      return;
    }
    this.needsRender = true;
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  applyConfig(nextConfig: HardwareStudioEngineConfig, immediateCamera = false): void {
    if (this.disposed) return;
    this.config = nextConfig;

    // Theme background (no inline CSS on DOM)
    this.scene.background = new THREE.Color(nextConfig.theme === "light" ? 0xe9ecf2 : 0x0b0e14);

    if (this.lastQuality !== nextConfig.quality) {
      this.lastQuality = nextConfig.quality;
      this.applyQualityTier(nextConfig.quality);
    }

    const nextSceneSig =
      nextConfig.mode === "desk"
        ? `desk:${nextConfig.deskDevices.map((d) => `${d.logicalId}:${d.family ?? "none"}`).join(",")}`
        : `focus:${nextConfig.focusedDevice?.logicalId ?? "default"}:${nextConfig.focusedDevice?.family ?? "keyboard-apex-pro-gen3"}`;

    if (nextSceneSig !== this.sceneSignature) {
      this.sceneSignature = nextSceneSig;
      this.rebuildModels();
    }

    const activeFamily =
      nextConfig.mode === "focus"
        ? (nextConfig.focusedDevice?.family ?? "keyboard-apex-pro-gen3")
        : null;
    const glbUrl = activeFamily ? nextConfig.glbOverrideUrls?.[activeFamily] : undefined;
    const glbSig = `${activeFamily ?? "none"}|${glbUrl ?? ""}`;
    if (glbSig !== this.activeGlbSignature) {
      this.activeGlbSignature = glbSig;
      this.syncGlbOverride(glbUrl);
    }

    const camSig = `${nextConfig.mode}|${activeFamily ?? "desk"}|${nextConfig.cameraPreset}`;
    if (camSig !== this.lastCameraSignature) {
      this.lastCameraSignature = camSig;
      this.orbit.setPreset(
        nextConfig.cameraPreset,
        nextConfig.mode,
        activeFamily,
        immediateCamera || this.reducedMotion,
      );
    }

    this.updateModels(0);
    this.invalidate();
  }

  getOrbitController(): StudioOrbitController {
    return this.orbit;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.cancelPendingRaf();
    this.resizeObserver?.disconnect();

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
    }
    this.container.removeEventListener(
      "contentvisibilityautostatechange",
      this.onContentVisibilityChange,
    );
    this.motionMql?.removeEventListener("change", this.onReducedMotionChange);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);

    this.glbAbortController?.abort();
    this.orbit.dispose();
    this.disposeActiveModels();
    this.disposeGlbOverride();
    this.disposeComposer();

    disposeObject3DResources(this.floorMesh);
    this.scene.environment = null;
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.disposed || this.documentHidden || this.containerSkipped || this.contextLost) {
      return;
    }

    const dt = Math.min(Math.max((nowMs - this.lastFrameMs) / 1000, 0), 0.1);
    this.lastFrameMs = nowMs;

    const isContinuous = !this.reducedMotion && this.config.quality !== "eco";
    if (isContinuous) {
      this.elapsedSeconds += dt;
    }

    const cameraMoving = this.orbit.step(this.reducedMotion ? 1 : dt);
    if (isContinuous || cameraMoving || this.needsRender) {
      this.updateModels(this.elapsedSeconds);
      this.renderFrame();
      this.needsRender = false;
    }

    if (isContinuous || cameraMoving) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private renderFrame(): void {
    if (this.composer && this.config.quality !== "eco") {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private applyQualityTier(quality: StudioQualityTier): void {
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr =
      quality === "ultra"
        ? Math.min(rawDpr, 2)
        : quality === "balanced"
          ? Math.min(rawDpr, 1.5)
          : 1;
    this.renderer.setPixelRatio(dpr);
    // Strict CSP: NEVER allow Three.js to write canvas.style.*
    this.renderer.setSize(this.width, this.height, false);

    const shadowsOn = quality !== "eco";
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    const mapSize = quality === "ultra" ? 2048 : 1024;
    if (this.keyLight.shadow.mapSize.width !== mapSize) {
      this.keyLight.shadow.mapSize.set(mapSize, mapSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }

    this.rebuildComposer();
  }

  private rebuildComposer(): void {
    this.disposeComposer();
    if (this.config.quality === "eco") {
      return;
    }

    const rt = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      samples: this.renderer.capabilities.isWebGL2 ? 4 : 0,
    });
    this.composerTarget = rt;
    const composer = new EffectComposer(this.renderer, rt);
    const dpr = this.renderer.getPixelRatio();
    composer.setPixelRatio(dpr);
    composer.setSize(this.width, this.height);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);
    this.composerPasses.push(renderPass);

    if (this.config.quality === "ultra") {
      const supportsDepth =
        this.renderer.capabilities.isWebGL2 || this.renderer.extensions.has("WEBGL_depth_texture");
      if (supportsDepth) {
        try {
          const saoPass = new SAOPass(
            this.scene,
            this.camera,
            new THREE.Vector2(this.width, this.height),
          );
          saoPass.params.saoBias = 0.5;
          saoPass.params.saoIntensity = 0.015;
          saoPass.params.saoScale = 2.5;
          saoPass.params.saoKernelRadius = 24;
          saoPass.params.saoBlur = true;
          composer.addPass(saoPass);
          this.composerPasses.push(saoPass);
        } catch {
          // Graceful fallback to RenderPass -> UnrealBloomPass -> OutputPass
        }
      }
    }

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      this.config.quality === "ultra" ? 0.34 : 0.28,
      0.45,
      0.88,
    );
    composer.addPass(bloomPass);
    this.composerPasses.push(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
    this.composerPasses.push(outputPass);

    this.composer = composer;
  }

  private disposeComposer(): void {
    for (const pass of this.composerPasses) {
      const disposable = pass as Pass & { dispose?: () => void };
      disposable.dispose?.();
    }
    this.composerPasses = [];
    this.composer?.dispose();
    this.composer = null;
    this.composerTarget?.dispose();
    this.composerTarget = null;
  }

  private measureAndResize(): void {
    const rect = this.container.getBoundingClientRect();
    const nextW = Math.max(1, Math.floor(rect.width || this.canvas.clientWidth || 800));
    const nextH = Math.max(1, Math.floor(rect.height || this.canvas.clientHeight || 450));
    if (nextW === this.width && nextH === this.height) return;

    this.width = nextW;
    this.height = nextH;
    this.camera.aspect = nextW / nextH;
    this.camera.updateProjectionMatrix();
    // Strict CSP: updateStyle = false
    this.renderer.setSize(nextW, nextH, false);
    this.composer?.setSize(nextW, nextH);
    this.invalidate();
  }

  private rebuildModels(): void {
    this.disposeActiveModels();

    if (this.config.mode === "desk") {
      // Shared QcK Prism Cloth XL studio desk surface
      const deskMat = createQckPrismModel({ width: 6.4, depth: 3.1 });
      const matDevice = this.config.deskDevices.find((d) => d.family === "mousemat-qck-prism");
      if (matDevice) {
        tagSubtreeLogicalId(deskMat.group, matDevice.logicalId);
      }
      this.rootModelsGroup.add(deskMat.group);
      this.activeModels.push({
        logicalId: matDevice?.logicalId ?? "mousemat-qck-prism",
        family: "mousemat-qck-prism",
        handle: deskMat,
      });

      let mouseIndex = 0;
      for (const dev of this.config.deskDevices) {
        if (dev.family === "mousemat-qck-prism") continue;
        const handle = buildModelForFamily(dev.family, false, "desk");
        tagSubtreeLogicalId(handle.group, dev.logicalId);

        switch (dev.family) {
          case "keyboard-apex-pro-gen3":
            handle.group.position.set(-0.2, 0.034, 0.42);
            break;
          case "mouse-aerox3-gen2":
          case "mouse-aerox5-wireless":
            if (mouseIndex === 0) {
              handle.group.position.set(1.9, 0.034, 0.45);
            } else {
              handle.group.position.set(2.55 + (mouseIndex - 1) * 0.65, 0.034, 0.38);
            }
            handle.group.scale.setScalar(0.78);
            mouseIndex += 1;
            break;
          case "headset-nova-pro":
            handle.group.position.set(-2.25, 0.034, -0.05);
            handle.group.scale.setScalar(0.66);
            break;
          case "audio-arena-9":
            handle.group.position.set(0, 0, 0);
            break;
          default:
            handle.group.position.set(0, 0.034, 0);
            break;
        }

        this.rootModelsGroup.add(handle.group);
        this.activeModels.push({
          logicalId: dev.logicalId,
          family: dev.family,
          handle,
        });
      }
      return;
    }

    // Focus mode
    const focused = this.config.focusedDevice;
    const family = focused?.family ?? "keyboard-apex-pro-gen3";
    const handle = buildModelForFamily(family, true);
    if (focused) {
      tagSubtreeLogicalId(handle.group, focused.logicalId);
    }
    this.rootModelsGroup.add(handle.group);
    this.activeModels.push({
      logicalId: focused?.logicalId ?? family,
      family,
      handle,
    });
  }

  private syncGlbOverride(url: string | undefined): void {
    this.glbAbortController?.abort();
    this.glbAbortController = null;
    this.disposeGlbOverride();

    if (!url || !isSafeLocalGlbUrl(url)) {
      return;
    }

    const abortController = new AbortController();
    this.glbAbortController = abortController;

    void loadLocalGlbOverride(url, 3.2, abortController.signal)
      .then((loadedGroup) => {
        if (this.disposed || abortController.signal.aborted) {
          disposeObject3DResources(loadedGroup);
          return;
        }
        this.disposeGlbOverride();
        for (const item of this.activeModels) {
          item.handle.group.visible = false;
        }
        this.glbOverrideGroup = loadedGroup;
        this.rootModelsGroup.add(loadedGroup);
        this.invalidate();
      })
      .catch(() => {
        // Keep clean-room procedural mesh if local .glb is absent or aborted
      });
  }

  private disposeGlbOverride(): void {
    if (!this.glbOverrideGroup) return;
    this.rootModelsGroup.remove(this.glbOverrideGroup);
    disposeObject3DResources(this.glbOverrideGroup);
    this.glbOverrideGroup = null;
    for (const item of this.activeModels) {
      item.handle.group.visible = true;
    }
  }

  private disposeActiveModels(): void {
    for (const item of this.activeModels) {
      this.rootModelsGroup.remove(item.handle.group);
      item.handle.dispose();
    }
    this.activeModels = [];
  }

  private updateModels(elapsedSeconds: number): void {
    const baseCtx: ModelUpdateContext = {
      elapsedSeconds,
      reducedMotion: this.reducedMotion,
      cameraPreset: this.config.cameraPreset,
      accent: this.config.accent,
      device: this.config.focusedDevice ?? undefined,
      apexState: this.config.apexState,
      mouseState: this.config.mouseState,
      novaProState: this.config.novaProState,
      qckPrismState: this.config.qckPrismState,
    };

    for (const item of this.activeModels) {
      const devMatch =
        this.config.mode === "desk"
          ? this.config.deskDevices.find((d) => d.logicalId === item.logicalId)
          : (this.config.focusedDevice ?? undefined);
      item.handle.update({
        ...baseCtx,
        device: devMatch,
      });
    }
  }

  private handleCanvasClick(
    ndc: { readonly x: number; readonly y: number },
    multiSelect: boolean,
  ): void {
    if (this.disposed) return;
    this.pointerNdc.set(ndc.x, ndc.y);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets: THREE.Object3D[] = [];
    for (const item of this.activeModels) {
      targets.push(...item.handle.interactiveTargets);
    }
    if (targets.length === 0) return;

    const hits = this.raycaster.intersectObjects(targets, true);
    const firstHit = hits[0];
    if (!firstHit) return;

    if (this.config.mode === "desk") {
      const logicalId = firstHit.object.userData.logicalId as string | undefined;
      if (logicalId && this.config.onFocusDevice) {
        this.config.onFocusDevice(logicalId);
      }
      return;
    }

    const ctx: ModelUpdateContext = {
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion: this.reducedMotion,
      cameraPreset: this.config.cameraPreset,
      accent: this.config.accent,
      device: this.config.focusedDevice ?? undefined,
      apexState: this.config.apexState,
      mouseState: this.config.mouseState,
      novaProState: this.config.novaProState,
      qckPrismState: this.config.qckPrismState,
    };

    for (const item of this.activeModels) {
      if (item.handle.handleRaycastHit?.(firstHit, multiSelect, ctx)) {
        this.invalidate();
        break;
      }
    }
  }

  private cancelPendingRaf(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
