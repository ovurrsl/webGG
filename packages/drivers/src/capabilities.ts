import type {
  Aerox3ButtonSlotBinding,
  AsyncHardwareEvent,
  ChannelGate,
  DeviceFamilyId,
  DeviceShadowStateRecord,
  DpiStageRecord,
  MouseButtonSlotWriteInput,
  RgbColorRecord,
  SenseiRivalAsyncEvent,
  SenseiRivalDpiStage,
  SenseiRivalDpiState,
  SenseiRivalDualFirmware,
  SenseiRivalHighEfficiencyConfig,
  SenseiRivalLedIndicatorMode,
  SenseiRivalModelIdentity,
  SenseiRivalPerfProfile,
  SenseiRivalPerfState,
  SenseiRivalScrollJumpConfig,
  SenseiRivalSuperSyncPreset,
  SleepCommandQueue,
  WebGGLocalStore,
} from "@webgg/core";
import type { ITransport } from "@webgg/transport";
import type {
  DualSenseDeviceIdentity,
  DualSenseInputTelemetry,
  DualSenseNvsStatus,
  DualSenseOutputState,
  DualSenseTransportMode,
} from "./dualsense/dualsense-protocol.js";

export class DeviceSleepError extends Error {
  readonly family: DeviceFamilyId;

  constructor(family: DeviceFamilyId, message: string) {
    super(message);
    this.name = "DeviceSleepError";
    this.family = family;
  }
}

export class ShadowConfirmationRequiredError extends Error {
  readonly logicalId: string;

  constructor(logicalId: string) {
    super(`One-time first-write confirmation required for write-only device "${logicalId}".`);
    this.name = "ShadowConfirmationRequiredError";
    this.logicalId = logicalId;
  }
}

export function isSleepNackError(err: unknown): boolean {
  return err instanceof DeviceSleepError;
}

export type DriverConnectionState = "connected" | "connected_sleeping" | "disconnected";

export interface BatteryState {
  readonly connectionState: DriverConnectionState;
  readonly percent: number | null;
  readonly isCharging: boolean;
  readonly rawStatus: number | null;
  readonly dockBatteryBars: number | null;
  readonly chargerBatteryPercent?: number | null | undefined;
}

export type DpiStage = DpiStageRecord;
export type RgbColor = RgbColorRecord;

export interface IsoKeyDescriptor {
  readonly id: string;
  readonly label: string;
  readonly secondaryLabel?: string | undefined;
  readonly row: number;
  readonly xUnits: number;
  readonly widthUnits: number;
  readonly isoEnterTop?: boolean | undefined;
  readonly isoEnterBottom?: boolean | undefined;
  readonly physicalIndex: number;
  readonly hidUsage: number | null;
  readonly isAnalog: boolean;
}

export interface Schema19KeyBindingEntry {
  readonly physicalIndex: number;
  readonly fnCode: number;
  readonly param0: number;
  readonly extraBytes: readonly [number, number, number];
}

export interface DecodedSchema19KeyState {
  readonly physicalIndex: number;
  readonly actuationTenthsMm: number;
  readonly rtEnabled: boolean;
  readonly rtTenthsMm: number;
  readonly protectionEnabled: boolean;
  readonly protectionSensitivity?: number | undefined;
  readonly dualActuationEnabled?: boolean | undefined;
  readonly secondaryActuationTenthsMm?: number | undefined;
  readonly dualConsumeFirst?: boolean | undefined;
  readonly secondaryAction?: Schema19KeyBindingEntry | undefined;
}

export interface DecodedSchema19Profile {
  readonly profileName: string;
  readonly profileIndex: number;
  readonly wasGlobalActuation: boolean;
  readonly pollingByte: number;
  readonly protectionDurationMs?: number | undefined;
  readonly keys: readonly DecodedSchema19KeyState[];
  readonly primaryBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly fnMetaBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly dualActuationIndices?: readonly number[] | undefined;
  readonly oledBitmap640: Uint8Array;
  readonly rapidTapEnabled: boolean;
  readonly rapidTapPairs: readonly {
    readonly hidA: number;
    readonly hidB: number;
    readonly mode: number;
  }[];
  readonly rawBlob: Uint8Array;
}

export interface PollingReadbackState {
  readonly wirelessHz: number;
  readonly wiredHz: number;
}

export interface DpiReadbackState {
  readonly stages: readonly DpiStage[];
  readonly activeIndex: number;
}

export type NovaEqPreset = "flat" | "bass" | "focus" | "smiley";

export interface NovaProLineOutStreamMix {
  readonly mainLeft: number;
  readonly mainRight: number;
  readonly aux: number;
  readonly mic: number;
}

export interface NovaProStatus {
  readonly connectionState: DriverConnectionState;
  readonly headsetBatteryBars: number;
  readonly headsetBatteryPercent: number;
  readonly dockBatteryBars: number;
  readonly powerByte: number;
  readonly micMuted: boolean;
  readonly ancMode: "off" | "anc" | "transparency";
  readonly transparencyLevel?: number | undefined;
  readonly sidetoneLevel: 0 | 1 | 2 | 3;
  readonly wheelVolumeByte: number | null;
  readonly eqPreset?: number | undefined;
  readonly eqBandsDb: readonly number[];
  readonly autoOffMinutes: number;
  readonly micVolume: number;
  readonly micLedBrightness: number;
  readonly gainMode: "low" | "high";
  readonly wirelessSpeedMode?: "speed" | "range" | "unknown" | undefined;
  readonly lineOutMode?: "speakers" | "stream" | undefined;
  readonly lineOutStreamMix?: NovaProLineOutStreamMix | undefined;
  readonly bluetoothStartup?: boolean | undefined;
  readonly bluetoothCallAutoMode?: "none" | "attenuate12db" | "mute" | undefined;
  readonly homeScreenType?: "detailed" | "simple" | undefined;
  readonly oledBrightness?: number | undefined;
  readonly oledDimTimer?: number | undefined;
}

export interface DriverContext {
  readonly logicalId: string;
  readonly transport: ITransport;
  readonly gate: ChannelGate;
  readonly localStore: WebGGLocalStore;
  readonly sleepQueue: SleepCommandQueue;
  readonly asyncTransport?: ITransport | undefined;
}

export interface MouseDriverCapabilities {
  readonly family: "mouse-aerox3-gen2" | "mouse-aerox5-wireless";
  readonly writeOnlyDpi: boolean;
  readonly maxWiredPollingHz: number;
  readonly supportedWirelessRatesHz: readonly number[];
  readonly supportedWiredRatesHz: readonly number[];
  readonly minDpi: number;
  readonly maxDpi: number;
  readFirmware(): Promise<string | null>;
  readBattery(): Promise<BatteryState>;
  readPollingRate(): Promise<PollingReadbackState | null>;
  readHighEfficiencyMode?(): Promise<boolean | null>;
  writePollingRate(wirelessHz: number, wiredHz: number): Promise<void>;
  readButtonMap(): Promise<readonly Aerox3ButtonSlotBinding[] | null>;
  readDpiStages?(): Promise<DpiReadbackState | null>;
  probeDpiReadback?(): Promise<{ readonly supported: boolean; readonly summary: string }>;
  subscribeAsyncEvents?(listener: (ev: AsyncHardwareEvent) => void): () => void;
  writeDpiStages(
    stages: readonly DpiStage[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord>;
  writeZoneRgb(zones: readonly [RgbColor, RgbColor, RgbColor]): Promise<DeviceShadowStateRecord>;
  writeButtonMap?(slots: readonly MouseButtonSlotWriteInput[]): Promise<DeviceShadowStateRecord>;
  writeDimTimerSeconds?(seconds: number): Promise<DeviceShadowStateRecord>;
  writeHighEfficiencyMode?(enabled: boolean): Promise<DeviceShadowStateRecord>;
  writeSleepTimerMinutes?(minutes: number): Promise<DeviceShadowStateRecord>;
  writeRainbowEffect?(): Promise<DeviceShadowStateRecord>;
  writeReactiveColor?(color: RgbColor | null): Promise<DeviceShadowStateRecord>;
  writeStartupLighting?(mode: number): Promise<DeviceShadowStateRecord>;
  commitFlash(): Promise<void>;
}

export interface KeyboardDriverCapabilities {
  readonly family: "keyboard-apex-pro-gen3";
  readConnectionAndBattery(): Promise<BatteryState>;
  subscribeAsyncEvents?(listener: (ev: AsyncHardwareEvent) => void): () => void;
  readSlotProfile(slot: number): Promise<DecodedSchema19Profile>;
  activateSlot(slot: number): Promise<void>;
  applyLiveActuation(
    updates: readonly { readonly hidUsage: number; readonly tenthsMm: number }[],
  ): Promise<void>;
  applyLiveSecondaryActuation?(
    updates: readonly { readonly hidUsage: number; readonly tenthsMm: number }[],
  ): Promise<void>;
  applyLiveRapidTrigger(
    updates: readonly {
      readonly hidUsage: number;
      readonly enabled: boolean;
      readonly tenthsMm: number;
    }[],
  ): Promise<void>;
  applyLiveProtection(
    updates: readonly { readonly hidUsage: number; readonly enabled: boolean }[],
  ): Promise<void>;
  applyLiveRapidTap(
    enabled: boolean,
    pairs: readonly { readonly hidA: number; readonly hidB: number; readonly mode: number }[],
  ): Promise<void>;
  applyTemporaryRgb(
    updates: readonly { readonly hidUsage: number; readonly color: RgbColor }[],
  ): Promise<void>;
  releaseTemporaryRgb(): Promise<void>;
  drawTemporaryOled(bitmap640: Uint8Array): Promise<void>;
  restoreOled(): Promise<void>;
  commitSlotFlash(
    slot: number,
    nextBlob: Uint8Array,
    backupNote?: string,
  ): Promise<{
    readonly backupId: string;
    readonly sha256Hex: string;
  }>;
}

export interface NovaProOledPackable {
  packNovaProFeatureStrips(): readonly [Uint8Array, Uint8Array];
}

export interface HeadsetDriverCapabilities {
  readonly family: "headset-nova-pro";
  readStatus(): Promise<NovaProStatus>;
  setSidetone(level: 0 | 1 | 2 | 3): Promise<void>;
  setAncMode(mode: "off" | "anc" | "transparency", transparencyLevel?: number): Promise<void>;
  setCustomEq(bandsDb: readonly number[]): Promise<void>;
  setEqPreset(presetIndex: number): Promise<void>;
  setAutoOffMinutes(minutes: number): Promise<void>;
  setMicVolume(level: number): Promise<void>;
  setMicLedBrightness(level: number): Promise<void>;
  setGainMode(mode: "low" | "high"): Promise<void>;
  setWirelessSpeedMode?(mode: "speed" | "range"): Promise<void>;
  setLineOutMode?(mode: "speakers" | "stream"): Promise<void>;
  setLineOutStreamMix?(mix: NovaProLineOutStreamMix): Promise<void>;
  setBluetoothStartup?(enabled: boolean): Promise<void>;
  setBluetoothCallAutoMode?(mode: "none" | "attenuate12db" | "mute"): Promise<void>;
  setHomeScreenType?(mode: "detailed" | "simple"): Promise<void>;
  setOledBrightness?(level: number): Promise<void>;
  setOledDimTimeout?(level: number): Promise<void>;
  saveOnboard?(): Promise<void>;
  drawBaseStationOled?(oled: NovaProOledPackable): Promise<void>;
  restoreBaseStationOled?(): Promise<void>;
  subscribeSyncEvents(
    listener: (event: { readonly kind: "battery" | "volume"; readonly value: number }) => void,
  ): () => void;
}

export interface Arena9Status {
  readonly firmware: string | null;
  readonly eqPreset: number;
  readonly eqBandsDb: readonly number[];
  readonly surroundUpmix: boolean;
  readonly surroundChannels: readonly number[];
  readonly oledBrightness: number;
  readonly oledDimTimeout: number;
  readonly lightingIdleTimeout: number;
}

export interface SpeakerDriverCapabilities {
  readonly family: "audio-arena-9";
  readStatus(): Promise<Arena9Status>;
  setEqPreset(presetIndex: number): Promise<void>;
  setCustomEq(bandsDb: readonly number[]): Promise<void>;
  setSurroundUpmix(enabled: boolean): Promise<void>;
  setSurroundChannels(channels: readonly number[]): Promise<void>;
  setOledBrightness(level: number): Promise<void>;
  setOledDimTimeout(level: number): Promise<void>;
  setLightingIdleTimeout(level: number): Promise<void>;
  writeFourZoneRgb(zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor]): Promise<void>;
  saveOnboard(): Promise<void>;
}

export interface ControllerDriverCapabilities {
  readonly family: "controller-dualsense";
  getTransportMode(): DualSenseTransportMode;
  getOutputState(): DualSenseOutputState;
  readDeviceIdentity(): Promise<DualSenseDeviceIdentity>;
  applyOutputState(patch: Partial<DualSenseOutputState>): Promise<DualSenseOutputState>;
  subscribeTelemetry(
    listener: (telemetry: DualSenseInputTelemetry, timestampMs: number) => void,
  ): () => void;
  releaseLeds(): Promise<void>;
  powerOffBluetooth(): Promise<void>;
  runStickCalibration(options: {
    readonly kind: "center" | "range";
    readonly commitPermanent: boolean;
    readonly onSampleDelayMs?: number;
  }): Promise<{ readonly statusCode: number; readonly nvsStatus: DualSenseNvsStatus }>;
}

export interface SenseiRivalProSnapshot {
  readonly identity: SenseiRivalModelIdentity;
  readonly firmware: SenseiRivalDualFirmware;
  readonly endpointSerial: string;
  readonly mouseSerial: string;
  readonly connected: boolean;
  readonly battery: BatteryState;
  readonly dpi: SenseiRivalDpiState;
  readonly perf: SenseiRivalPerfState;
  readonly buttons: readonly Aerox3ButtonSlotBinding[];
  readonly motionSyncEnabled: boolean;
  readonly lanModeEnabled: boolean;
  readonly maxPerformanceEnabled: boolean;
  readonly clickResponseMs: number;
  readonly scrollJump: SenseiRivalScrollJumpConfig;
  readonly highEfficiency: SenseiRivalHighEfficiencyConfig;
  readonly sleepMinutes: number;
  readonly ledIndicatorMode: SenseiRivalLedIndicatorMode;
}

export interface SenseiRivalProDriverCapabilities {
  readonly family: "mouse-sensei-pro" | "mouse-rival-pro";
  readonly supportsChargerBattery: boolean;
  readIdentity(): Promise<SenseiRivalModelIdentity>;
  readDualFirmware(): Promise<SenseiRivalDualFirmware>;
  readSerialNumbers(): Promise<{ readonly endpointSerial: string; readonly mouseSerial: string }>;
  readConnectionStatus(): Promise<boolean>;
  readBattery(): Promise<BatteryState>;
  readFullSnapshot(): Promise<SenseiRivalProSnapshot>;
  writeDpiAndLodStages(
    stages: readonly SenseiRivalDpiStage[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord>;
  writePerformanceProfiles(
    profiles: readonly SenseiRivalPerfProfile[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord>;
  applySuperSyncPreset(
    presetId: SenseiRivalSuperSyncPreset["id"],
  ): Promise<DeviceShadowStateRecord>;
  writeButtonMap(slots: readonly MouseButtonSlotWriteInput[]): Promise<DeviceShadowStateRecord>;
  writeMotionSync(enabled: boolean): Promise<DeviceShadowStateRecord>;
  writeLanMode(enabled: boolean): Promise<DeviceShadowStateRecord>;
  writeMaxPerformance(enabled: boolean): Promise<DeviceShadowStateRecord>;
  writeClickResponseMs(ms: number): Promise<DeviceShadowStateRecord>;
  writeScrollJump(cfg: SenseiRivalScrollJumpConfig): Promise<DeviceShadowStateRecord>;
  writeHighEfficiency(cfg: SenseiRivalHighEfficiencyConfig): Promise<DeviceShadowStateRecord>;
  writeSleepTimerMinutes(minutes: number): Promise<DeviceShadowStateRecord>;
  writeLedIndicatorMode(mode: SenseiRivalLedIndicatorMode): Promise<DeviceShadowStateRecord>;
  commitFlash(): Promise<void>;
  subscribeAsyncEvents(listener: (ev: SenseiRivalAsyncEvent) => void): () => void;
}
