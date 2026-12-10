import type { DeviceFamilyId } from "@webgg/core";
import * as THREE from "three";
import type { StudioCameraPreset, StudioViewMode } from "./types.js";

export interface StudioOrbitState {
  readonly theta: number;
  readonly phi: number;
  readonly radius: number;
  readonly target: { readonly x: number; readonly y: number; readonly z: number };
}

export interface StudioOrbitOptions {
  readonly minPhi?: number | undefined;
  readonly maxPhi?: number | undefined;
  readonly minRadius?: number | undefined;
  readonly maxRadius?: number | undefined;
  readonly damping?: number | undefined;
  readonly onInvalidate?: (() => void) | undefined;
  readonly onClickCanvas?:
    | ((ndc: { readonly x: number; readonly y: number }, shiftKey: boolean) => void)
    | undefined;
}

export interface CameraPresetPose {
  readonly theta: number;
  readonly phi: number;
  readonly radius: number;
  readonly target: readonly [number, number, number];
}

const DEFAULT_MIN_PHI = 0.08;
const DEFAULT_MAX_PHI = Math.PI - 0.08;
const DEFAULT_MIN_RADIUS = 0.45;
const DEFAULT_MAX_RADIUS = 16;
const SETTLE_EPSILON = 0.0005;

export function getCameraPresetPose(
  preset: StudioCameraPreset,
  mode: StudioViewMode,
  family: DeviceFamilyId | null,
): CameraPresetPose {
  if (mode === "desk") {
    switch (preset) {
      case "overview":
        return { theta: 0.35, phi: 0.92, radius: 6.8, target: [0, 0.15, 0] };
      case "xray":
        return { theta: -0.25, phi: 0.78, radius: 4.2, target: [-0.4, 0.3, 0.15] };
      case "oled":
        return { theta: 0.42, phi: 0.68, radius: 3.1, target: [1.15, 0.28, -0.35] };
      case "underside":
        return { theta: 0.85, phi: 2.08, radius: 5.4, target: [1.35, 0.05, 0.2] };
    }
  }

  if (family === "keyboard-apex-pro-gen3") {
    switch (preset) {
      case "overview":
        return { theta: 0.22, phi: 0.88, radius: 4.3, target: [0, 0.15, 0] };
      case "xray":
        // Macro OmniPoint 3.0 Hall-Effect switch cutaway positioned right of board
        return { theta: 0.55, phi: 1.18, radius: 1.45, target: [2.15, 0.48, -0.1] };
      case "oled":
        // Top-right 128x40 OLED & knurled roller macro
        return { theta: 0.12, phi: 0.72, radius: 1.25, target: [1.35, 0.32, -0.45] };
      case "underside":
        return { theta: 0.35, phi: 2.25, radius: 4.1, target: [0, 0.1, 0] };
    }
  }

  if (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") {
    switch (preset) {
      case "overview":
        return { theta: 0.68, phi: 0.95, radius: 2.6, target: [0, 0.2, 0] };
      case "xray":
        return { theta: -0.82, phi: 1.02, radius: 2.1, target: [0, 0.22, 0] };
      case "oled":
        return { theta: 0.05, phi: 0.85, radius: 2.0, target: [0, 0.24, -0.1] };
      case "underside":
        return { theta: 0.45, phi: 2.48, radius: 2.35, target: [0, 0.12, 0] };
    }
  }

  if (family === "headset-nova-pro") {
    switch (preset) {
      case "overview":
        return { theta: 0.48, phi: 1.05, radius: 3.8, target: [0.2, 0.55, 0] };
      case "xray":
        return { theta: -1.12, phi: 1.26, radius: 2.25, target: [-0.55, 0.72, 0] };
      case "oled":
        return { theta: 0.18, phi: 0.96, radius: 1.65, target: [1.15, 0.26, 0.25] };
      case "underside":
        return { theta: 0.65, phi: 2.15, radius: 3.5, target: [0.2, 0.45, 0] };
    }
  }

  if (family === "audio-arena-9") {
    switch (preset) {
      case "overview":
        return { theta: 0.32, phi: 0.98, radius: 5.5, target: [0, 0.35, 0] };
      case "xray":
        return { theta: -0.45, phi: 1.05, radius: 3.9, target: [-1.1, 0.45, -0.3] };
      case "oled":
        return { theta: 0.15, phi: 0.82, radius: 1.9, target: [0.85, 0.22, 0.75] };
      case "underside":
        return { theta: 0.65, phi: 2.15, radius: 4.9, target: [0, 0.25, 0] };
    }
  }

  if (family === "mousemat-qck-prism") {
    switch (preset) {
      case "overview":
        return { theta: 0.3, phi: 0.82, radius: 5.4, target: [0, 0.05, 0] };
      case "xray":
        return { theta: -0.55, phi: 0.62, radius: 3.6, target: [-1.5, 0.08, -0.9] };
      case "oled":
        return { theta: -0.45, phi: 0.7, radius: 2.4, target: [-1.8, 0.1, -1.0] };
      case "underside":
        return { theta: 0.4, phi: 2.22, radius: 5.0, target: [0, 0.04, 0] };
    }
  }

  return { theta: 0.35, phi: 0.95, radius: 4.2, target: [0, 0.2, 0] };
}

/**
 * Strict CSP-safe camera orbit/pan/zoom controller.
 * NEVER imports `OrbitControls` and NEVER touches `element.style.*`.
 */
export class StudioOrbitController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly element: HTMLElement | null;
  private readonly minPhi: number;
  private readonly maxPhi: number;
  private readonly minRadius: number;
  private readonly maxRadius: number;
  private readonly damping: number;
  private readonly onInvalidate: (() => void) | undefined;
  private readonly onClickCanvas:
    | ((ndc: { readonly x: number; readonly y: number }, shiftKey: boolean) => void)
    | undefined;

  private currentTheta = 0.35;
  private currentPhi = 0.95;
  private currentRadius = 4.2;
  private readonly currentTarget = new THREE.Vector3(0, 0.2, 0);

  private desiredTheta = 0.35;
  private desiredPhi = 0.95;
  private desiredRadius = 4.2;
  private readonly desiredTarget = new THREE.Vector3(0, 0.2, 0);

  private activePointerId: number | null = null;
  private pointerMode: "orbit" | "pan" = "orbit";
  private lastPointerX = 0;
  private lastPointerY = 0;
  private downPointerX = 0;
  private downPointerY = 0;
  private pointerTravelPx = 0;
  private disposed = false;

  private readonly tmpOffset = new THREE.Vector3();
  private readonly tmpPanX = new THREE.Vector3();
  private readonly tmpPanY = new THREE.Vector3();

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (this.disposed) return;
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

    this.activePointerId = e.pointerId;
    this.pointerMode = e.button === 2 || e.button === 1 || e.shiftKey ? "pan" : "orbit";
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.downPointerX = e.clientX;
    this.downPointerY = e.clientY;
    this.pointerTravelPx = 0;

    if (this.element && typeof this.element.setPointerCapture === "function") {
      try {
        this.element.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event environments without active pointer registration
      }
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (this.disposed || this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.pointerTravelPx = Math.max(
      this.pointerTravelPx,
      Math.hypot(e.clientX - this.downPointerX, e.clientY - this.downPointerY),
    );

    if (this.pointerMode === "orbit") {
      this.orbitBy(-dx * 0.0065, -dy * 0.0055);
    } else {
      this.panBy(dx, dy);
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.disposed || this.activePointerId !== e.pointerId) return;
    const wasClick = this.pointerTravelPx < 5 && e.button === 0;
    this.activePointerId = null;

    if (this.element && typeof this.element.releasePointerCapture === "function") {
      try {
        if (this.element.hasPointerCapture?.(e.pointerId)) {
          this.element.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic event cleanup errors
      }
    }

    if (wasClick && this.element && this.onClickCanvas) {
      const rect = this.element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.onClickCanvas({ x: ndcX, y: ndcY }, e.shiftKey || e.ctrlKey || e.metaKey);
      }
    }
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (this.disposed) return;
    e.preventDefault();
    const zoomFactor = Math.exp(e.deltaY * 0.0011);
    this.setRadius(this.desiredRadius * zoomFactor);
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disposed) return;
    const stepRad = 0.14;
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        this.orbitBy(stepRad, 0);
        break;
      case "ArrowRight":
        e.preventDefault();
        this.orbitBy(-stepRad, 0);
        break;
      case "ArrowUp":
        e.preventDefault();
        this.orbitBy(0, -stepRad);
        break;
      case "ArrowDown":
        e.preventDefault();
        this.orbitBy(0, stepRad);
        break;
      case "+":
      case "=":
        e.preventDefault();
        this.setRadius(this.desiredRadius * 0.88);
        break;
      case "-":
      case "_":
        e.preventDefault();
        this.setRadius(this.desiredRadius * 1.14);
        break;
      case "0":
        e.preventDefault();
        this.resetToPose(getCameraPresetPose("overview", "focus", null));
        break;
    }
  };

  constructor(
    camera: THREE.PerspectiveCamera,
    element: HTMLElement | null,
    options: StudioOrbitOptions = {},
  ) {
    this.camera = camera;
    this.element = element;
    this.minPhi = options.minPhi ?? DEFAULT_MIN_PHI;
    this.maxPhi = options.maxPhi ?? DEFAULT_MAX_PHI;
    this.minRadius = options.minRadius ?? DEFAULT_MIN_RADIUS;
    this.maxRadius = options.maxRadius ?? DEFAULT_MAX_RADIUS;
    this.damping = options.damping ?? 10;
    this.onInvalidate = options.onInvalidate;
    this.onClickCanvas = options.onClickCanvas;

    this.applyCameraTransform();

    if (this.element) {
      this.element.addEventListener("pointerdown", this.handlePointerDown);
      this.element.addEventListener("pointermove", this.handlePointerMove);
      this.element.addEventListener("pointerup", this.handlePointerUp);
      this.element.addEventListener("pointercancel", this.handlePointerUp);
      this.element.addEventListener("wheel", this.handleWheel, { passive: false });
      this.element.addEventListener("contextmenu", this.handleContextMenu);
      this.element.addEventListener("keydown", this.handleKeyDown);
    }
  }

  orbitBy(deltaTheta: number, deltaPhi: number): void {
    this.desiredTheta += deltaTheta;
    this.desiredPhi = THREE.MathUtils.clamp(this.desiredPhi + deltaPhi, this.minPhi, this.maxPhi);
    this.onInvalidate?.();
  }

  panBy(deltaScreenX: number, deltaScreenY: number): void {
    const panScale = this.desiredRadius * 0.0018;
    this.camera.updateMatrixWorld();
    this.tmpPanX
      .setFromMatrixColumn(this.camera.matrixWorld, 0)
      .multiplyScalar(-deltaScreenX * panScale);
    this.tmpPanY
      .setFromMatrixColumn(this.camera.matrixWorld, 1)
      .multiplyScalar(deltaScreenY * panScale);
    this.desiredTarget.add(this.tmpPanX).add(this.tmpPanY);
    this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -4, 4);
    this.desiredTarget.y = THREE.MathUtils.clamp(this.desiredTarget.y, -1, 3);
    this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -4, 4);
    this.onInvalidate?.();
  }

  setRadius(nextRadius: number): void {
    this.desiredRadius = THREE.MathUtils.clamp(nextRadius, this.minRadius, this.maxRadius);
    this.onInvalidate?.();
  }

  setSphericalTarget(
    theta: number,
    phi: number,
    radius: number,
    target: readonly [number, number, number] = [0, 0.2, 0],
    immediate = false,
  ): void {
    this.desiredTheta = theta;
    this.desiredPhi = THREE.MathUtils.clamp(phi, this.minPhi, this.maxPhi);
    this.desiredRadius = THREE.MathUtils.clamp(radius, this.minRadius, this.maxRadius);
    this.desiredTarget.set(target[0], target[1], target[2]);

    if (immediate) {
      this.currentTheta = this.desiredTheta;
      this.currentPhi = this.desiredPhi;
      this.currentRadius = this.desiredRadius;
      this.currentTarget.copy(this.desiredTarget);
      this.applyCameraTransform();
    }
    this.onInvalidate?.();
  }

  resetToPose(pose: CameraPresetPose, immediate = false): void {
    this.setSphericalTarget(pose.theta, pose.phi, pose.radius, pose.target, immediate);
  }

  setPreset(
    preset: StudioCameraPreset,
    mode: StudioViewMode,
    family: DeviceFamilyId | null,
    immediate = false,
  ): void {
    this.resetToPose(getCameraPresetPose(preset, mode, family), immediate);
  }

  /**
   * Advances damped spherical interpolation.
   * Returns `true` while camera motion is still settling (so on-demand loops can keep ticking).
   */
  step(dtSeconds: number): boolean {
    const safeDt = Math.min(Math.max(dtSeconds, 0), 0.1);
    const alpha = 1 - Math.exp(-this.damping * safeDt);

    this.currentTheta = THREE.MathUtils.lerp(this.currentTheta, this.desiredTheta, alpha);
    this.currentPhi = THREE.MathUtils.lerp(this.currentPhi, this.desiredPhi, alpha);
    this.currentRadius = THREE.MathUtils.lerp(this.currentRadius, this.desiredRadius, alpha);
    this.currentTarget.lerp(this.desiredTarget, alpha);

    const dist =
      Math.abs(this.desiredTheta - this.currentTheta) +
      Math.abs(this.desiredPhi - this.currentPhi) +
      Math.abs(this.desiredRadius - this.currentRadius) +
      this.currentTarget.distanceTo(this.desiredTarget);

    if (dist <= SETTLE_EPSILON) {
      this.currentTheta = this.desiredTheta;
      this.currentPhi = this.desiredPhi;
      this.currentRadius = this.desiredRadius;
      this.currentTarget.copy(this.desiredTarget);
      this.applyCameraTransform();
      return false;
    }

    this.applyCameraTransform();
    return true;
  }

  getState(): StudioOrbitState {
    return {
      theta: this.currentTheta,
      phi: this.currentPhi,
      radius: this.currentRadius,
      target: {
        x: this.currentTarget.x,
        y: this.currentTarget.y,
        z: this.currentTarget.z,
      },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.element) {
      this.element.removeEventListener("pointerdown", this.handlePointerDown);
      this.element.removeEventListener("pointermove", this.handlePointerMove);
      this.element.removeEventListener("pointerup", this.handlePointerUp);
      this.element.removeEventListener("pointercancel", this.handlePointerUp);
      this.element.removeEventListener("wheel", this.handleWheel);
      this.element.removeEventListener("contextmenu", this.handleContextMenu);
      this.element.removeEventListener("keydown", this.handleKeyDown);
    }
  }

  private applyCameraTransform(): void {
    const sinPhi = Math.sin(this.currentPhi);
    const cosPhi = Math.cos(this.currentPhi);
    const sinTheta = Math.sin(this.currentTheta);
    const cosTheta = Math.cos(this.currentTheta);

    this.tmpOffset.set(
      this.currentRadius * sinPhi * sinTheta,
      this.currentRadius * cosPhi,
      this.currentRadius * sinPhi * cosTheta,
    );

    this.camera.position.copy(this.currentTarget).add(this.tmpOffset);
    this.camera.lookAt(this.currentTarget);
    this.camera.updateMatrixWorld();
  }
}
