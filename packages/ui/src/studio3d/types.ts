import type { ConnectionMode, DeviceFamilyId, Locale } from "@webgg/core";
import type { DecodedSchema19KeyState, DpiStage, NovaProStatus, RgbColor } from "@webgg/drivers";
import type { WebGGAccent, WebGGThemeMode } from "../primitives/Primitives.js";

export type StudioQualityTier = "ultra" | "balanced" | "eco";

export type StudioCameraPreset = "overview" | "xray" | "oled" | "underside";

export type StudioViewMode = "desk" | "focus";

export interface StudioDeskDeviceItem {
  readonly logicalId: string;
  readonly displayName: string;
  readonly family: DeviceFamilyId | null;
  readonly activeMode?: ConnectionMode | undefined;
  readonly batteryPercent?: number | null | undefined;
  readonly isCharging?: boolean | undefined;
  readonly sleeping?: boolean | undefined;
  readonly isWave3ReadOnly?: boolean | undefined;
}

export interface ApexStudioState {
  readonly selectedKeyIds?: readonly string[] | undefined;
  readonly keyStates?: readonly DecodedSchema19KeyState[] | undefined;
  readonly currentActuationTenthsMm?: number | undefined;
  readonly currentRtEnabled?: boolean | undefined;
  readonly currentRtTenthsMm?: number | undefined;
  readonly currentProtectionEnabled?: boolean | undefined;
  readonly oledBitmap640?: Uint8Array | undefined;
  readonly onSelectKeys?: ((nextIds: readonly string[]) => void) | undefined;
}

export interface MouseStudioState {
  readonly dpiStages?: readonly DpiStage[] | undefined;
  readonly activeDpiIndex?: number | undefined;
  readonly rgbZones?: readonly [RgbColor, RgbColor, RgbColor] | undefined;
  readonly batteryPercent?: number | null | undefined;
  readonly isCharging?: boolean | undefined;
}

export interface NovaProStudioState {
  readonly status?: NovaProStatus | null | undefined;
}

export interface HardwareStudio3DCanvasProps {
  readonly locale: Locale;
  readonly theme?: WebGGThemeMode | undefined;
  readonly accent?: WebGGAccent | undefined;
  readonly mode: StudioViewMode;
  readonly quality?: StudioQualityTier | undefined;
  readonly cameraPreset?: StudioCameraPreset | undefined;
  readonly focusedDevice?: StudioDeskDeviceItem | null | undefined;
  readonly deskDevices?: readonly StudioDeskDeviceItem[] | undefined;
  readonly apexState?: ApexStudioState | undefined;
  readonly mouseState?: MouseStudioState | undefined;
  readonly novaProState?: NovaProStudioState | undefined;
  readonly glbOverrideUrls?: Readonly<Partial<Record<DeviceFamilyId, string>>> | undefined;
  readonly onFocusDevice?: ((logicalId: string) => void) | undefined;
  readonly onCameraPresetChange?: ((preset: StudioCameraPreset) => void) | undefined;
  readonly className?: string | undefined;
  readonly ariaLabel?: string | undefined;
}

export interface HardwareStudioSummary {
  readonly mode: StudioViewMode;
  readonly quality: StudioQualityTier;
  readonly cameraPreset: StudioCameraPreset;
  readonly presetLabel: string;
  readonly qualityLabel: string;
  readonly deviceCount: number;
  readonly focusedTitle: string;
  readonly focusedFamily: DeviceFamilyId | null;
  readonly isWave3ReadOnly: boolean;
  readonly wave3BadgeLabel: string | null;
  readonly telemetryLines: readonly string[];
  readonly ariaLabel: string;
}
