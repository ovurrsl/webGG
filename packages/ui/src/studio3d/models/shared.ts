import type { RgbColor } from "@webgg/drivers";
import * as THREE from "three";
import type { WebGGAccent } from "../../primitives/Primitives.js";
import type {
  ApexStudioState,
  MouseStudioState,
  NovaProStudioState,
  QckPrismStudioState,
  StudioCameraPreset,
  StudioDeskDeviceItem,
} from "../types.js";

export interface ModelUpdateContext {
  readonly elapsedSeconds: number;
  readonly reducedMotion: boolean;
  readonly cameraPreset: StudioCameraPreset;
  readonly accent: WebGGAccent;
  readonly device?: StudioDeskDeviceItem | undefined;
  readonly apexState?: ApexStudioState | undefined;
  readonly mouseState?: MouseStudioState | undefined;
  readonly novaProState?: NovaProStudioState | undefined;
  readonly qckPrismState?: QckPrismStudioState | undefined;
}

export interface DeviceModelHandle {
  readonly group: THREE.Group;
  readonly interactiveTargets: readonly THREE.Object3D[];
  update(ctx: ModelUpdateContext): void;
  handleRaycastHit?(
    hit: THREE.Intersection<THREE.Object3D>,
    multiSelect: boolean,
    ctx: ModelUpdateContext,
  ): boolean;
  dispose(): void;
}

export function accentToHex(accent: WebGGAccent): number {
  switch (accent) {
    case "amber":
      return 0xff6b2b;
    case "cyan":
      return 0x22d3ee;
    case "emerald":
      return 0x34d399;
    case "crimson":
      return 0xfb7185;
    case "violet":
      return 0xa78bfa;
    case "ice":
      return 0x60a5fa;
  }
}

export function rgbColorToThree(rgb: RgbColor, target = new THREE.Color()): THREE.Color {
  return target.setRGB(rgb.r / 255, rgb.g / 255, rgb.b / 255, THREE.SRGBColorSpace);
}

export function tagSubtreeLogicalId(root: THREE.Object3D, logicalId: string): void {
  root.userData.logicalId = logicalId;
  root.traverse((node) => {
    node.userData.logicalId = logicalId;
  });
}

export function enableShadowSubtree(root: THREE.Object3D, cast = true, receive = true): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = cast;
      node.receiveShadow = receive;
    }
  });
}
