import {
  type Aerox3ButtonSlotBinding,
  type AuditLogRecord,
  type BatteryHealthSampleRecord,
  BUILTIN_QUICKSET_LOADOUTS,
  ChannelGate,
  type ConnectionMode,
  createWorkspaceSyncSnapshot,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  type DeviceCategory,
  type DeviceFamilyId,
  type DeviceShadowStateRecord,
  diffSchema19Profiles,
  exportSchema19BackupJson,
  exportShadowBackupJson,
  fitBiquadPresetTo10BandDac,
  type GgUniversalPidEntry,
  type GoogleDriveMediaFileRecord,
  type GoogleDriveMediaFolder,
  GoogleDriveSyncProvider,
  type GoogleDriveUploadResult,
  isBuiltInQuickSetLoadoutId,
  isSenseiRivalProFamily,
  LocalDirectorySyncProvider,
  type Locale,
  LogicalDeviceManager,
  loadGgFactoryEqCatalog,
  type MouseButtonSlotWriteInput,
  mergeSelectedSchema19Sections,
  type NovaProPersistedSettings,
  PacketDemuxer,
  type ParsedBackupResult,
  parseAndVerifyBackupJson,
  parseAndVerifyWorkspaceSyncSnapshot,
  parseQuickSetLoadoutsJson,
  type QuickSetLoadoutRecord,
  type RgbColorRecord,
  readStoredGoogleDriveClientId,
  requestPersistentStorage,
  resolveDeviceByPid,
  resolveSenseiRivalIdentity,
  resolveSiblingModePid,
  resolveUniversalSteelSeriesPid,
  SafetyFirewall,
  type Schema19VisualDiff,
  type SenseiRivalColorCode,
  type SenseiRivalDpiStage,
  type SenseiRivalHighEfficiencyConfig,
  type SenseiRivalLedIndicatorMode,
  type SenseiRivalModelCode,
  type SenseiRivalPerfProfile,
  type SenseiRivalRateHz,
  type SenseiRivalScrollJumpConfig,
  type SenseiRivalSuperSyncPreset,
  SleepCommandQueue,
  saveStoredGoogleDriveClientId,
  exportQuickSetLoadoutsJson as serializeQuickSetLoadoutsJson,
  type TimelineUndoEntry,
  TimelineUndoManager,
  validateQuickSetLoadoutRecord,
  WebGGLocalStore,
} from "@webgg/core";
import {
  Aerox3Gen2Driver,
  Aerox5Driver,
  ApexProGen3Driver,
  Arena9Driver,
  type Arena9Status,
  type BatteryState,
  computeDynamicDualSenseLightbar,
  createDeviceDriver,
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  DEFAULT_AEROX5_STAGES,
  DEFAULT_ARENA9_RGB,
  DEFAULT_ARENA9_STATUS,
  DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
  DEFAULT_DUALSENSE_OUTPUT_STATE,
  DEFAULT_QCK_PRISM_RGB,
  DEFAULT_SENSEI_RIVAL_SETTINGS,
  type DecodedSchema19KeyState,
  type DpiStage,
  type DualSenseAdaptiveTriggerConfig,
  DualSenseAudioHapticsEngine,
  type DualSenseAudioHapticsStatus,
  type DualSenseAudioSpectrumBands,
  type DualSenseAudioToHapticsConfig,
  DualSenseButtonMatrixTracker,
  type DualSenseButtonStats,
  type DualSenseDeviceIdentity,
  DualSenseDriver,
  type DualSenseDynamicLightbarMode,
  type DualSenseEdgeProfile,
  type DualSenseEdgeWritableSelector,
  type DualSenseHapticTexture,
  type DualSenseInputTelemetry,
  type DualSenseOutputState,
  type DualSensePollingSnapshot,
  DualSensePollingTracker,
  DualSenseTouchGestureTracker,
  type DualSenseTouchSnapshot,
  decodeSchema19Profile,
  EMPTY_DUALSENSE_POLLING_SNAPSHOT,
  evaluateDualSenseSceneShortcut,
  ISO_UK_TKL_88_KEYS,
  isSleepNackError,
  NovaProDriver,
  type NovaProLineOutStreamMix,
  type NovaProOledPackable,
  type NovaProStatus,
  patchSchema19Profile,
  QckPrismDriver,
  type RgbColor,
  type Schema19KeyBindingEntry,
  SenseiRivalProDriver,
  ShadowConfirmationRequiredError,
} from "@webgg/drivers";
import {
  type DeviceDeskPlacement,
  EffectsScheduler,
  evaluatePerKeyRgb,
  evaluatePrismDeskPlacements,
  evaluateRgbZones,
  loadUnifontGlyphMap,
  Oled128x40Buffer,
  PerKeyEffectsScheduler,
  type PerKeyRgbEffectSpec,
  PRISM_TEMPLATES,
  type PrismTemplateId,
  renderQuickSetBadgeOledWidget128x40,
  renderQuickSetBadgeOledWidget128x64,
  type StreamingPolicyMode,
  shouldPauseLiveStream,
} from "@webgg/effects";
import {
  DUALSENSE_EDGE_PRODUCT_ID,
  DUALSENSE_PRODUCT_ID,
  getGrantedSupportedDevices,
  type HidChannelKind,
  type ITransport,
  isWebHidSupported,
  listDeviceChannels,
  requestSonyDualSenseDevice,
  requestSteelSeriesDevice,
  requestSupportedControlDevices,
  subscribeWebHidHotplug,
  WebHidTransport,
} from "@webgg/transport";
import {
  type AimConnectedMouse,
  type BentoDeviceCardItem,
  buildDefaultDeskPlacements,
  type DualActuationUpdate,
  type RapidTapPair,
  type ScenePresetId,
  type SonarConnectedAudioDevice,
  type WebGGAccent,
  type WebGGThemeMode,
} from "@webgg/ui/shell";
import { create } from "zustand";

export interface WebGGE2EMockRegistry {
  readonly getTransports: () => ITransport[];
}

declare global {
  interface Window {
    __WEBGG_E2E_MOCKS__?: WebGGE2EMockRegistry;
  }
}

export interface PendingSiblingPrompt {
  readonly family: DeviceFamilyId;
  readonly displayName: string;
  readonly siblingMode: ConnectionMode;
  readonly siblingPid: number;
  readonly triggerReason: "disconnected" | "radioSleeping";
}

interface AttachedRuntime {
  readonly transportId: string;
  readonly transport: ITransport;
  readonly demuxer: PacketDemuxer;
  readonly gate: ChannelGate;
}

interface LogicalRuntime {
  readonly logicalId: string;
  readonly sleepQueue: SleepCommandQueue;
  readonly undoManager: TimelineUndoManager<Uint8Array>;
  battery: BatteryState | null;
  firmware: string | null;
  dirtyRam: boolean;
  activeSlot: number;
  profileName: string;
  baselineBlob: Uint8Array | null;
  workingBlob: Uint8Array | null;
  decodedKeys: readonly DecodedSchema19KeyState[];
  pollingByte: number;
  protectionDurationMs: number;
  primaryBindings: readonly Schema19KeyBindingEntry[];
  fnMetaBindings: readonly Schema19KeyBindingEntry[];
  oledBitmap640: Uint8Array;
  rapidTapEnabled: boolean;
  rapidTapPairs: readonly RapidTapPair[];
  perKeyRgb: Readonly<Record<string, RgbColor>>;
  perKeyRgbSpec: PerKeyRgbEffectSpec;
  mouseShadow: DeviceShadowStateRecord | null;
  mouseButtons: readonly Aerox3ButtonSlotBinding[] | null;
  novaStatus: NovaProStatus | null;
  novaWirelessSpeedMode: "speed" | "range";
  novaLineOutMode: "speakers" | "stream";
  novaOledBrightness: number;
  novaOledBitmap128x64: Uint8Array | null;
  qckPrismRgbZones: readonly [RgbColor, RgbColor];
  qckPrismBrightness: number;
  arena9Status: Arena9Status;
  arena9RgbZones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
  dualSenseIdentity: DualSenseDeviceIdentity | null;
  dualSenseTelemetry: DualSenseInputTelemetry | null;
  dualSenseOutput: DualSenseOutputState;
  universalEntry: GgUniversalPidEntry | null;
}

const DEFAULT_KEYS: readonly DecodedSchema19KeyState[] = Array.from({ length: 68 }, (_, idx) => ({
  physicalIndex: idx,
  actuationTenthsMm: 20,
  rtEnabled: false,
  rtTenthsMm: 2,
  protectionEnabled: true,
}));

const DEFAULT_RAPID_TAP_PAIRS: readonly RapidTapPair[] = [{ hidA: 0x04, hidB: 0x07, mode: 0 }];

const DEFAULT_PER_KEY_SPEC: PerKeyRgbEffectSpec = {
  kind: "tacticalWasd",
  baseColor: { r: 255, g: 107, b: 43 },
  accentColor: { r: 34, g: 211, b: 238 },
  periodMs: 2400,
};

const PER_KEY_SPATIAL_DESCRIPTORS = ISO_UK_TKL_88_KEYS.map((k) => ({
  id: k.id,
  xUnits: k.xUnits,
  row: k.row,
  hidUsage: k.hidUsage,
}));

const NOVA_EQ_PRESET_BANDS: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [4, 5, 4, 2, 0, 0, 0, 1, 2, 2],
  [0, 0, 0, 2, 4, 4, 2, 0, 0, 0],
  [3, 2, 0, -2, -2, 0, 1, 3, 4, 4],
];

const DEFAULT_NOVA_STATUS: NovaProStatus = {
  connectionState: "connected",
  headsetBatteryBars: 6,
  headsetBatteryPercent: 75,
  dockBatteryBars: 8,
  powerByte: 0x08,
  micMuted: false,
  ancMode: "anc",
  sidetoneLevel: 1,
  wheelVolumeByte: 40,
  eqPreset: 0,
  eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  autoOffMinutes: 30,
  micVolume: 10,
  micLedBrightness: 5,
  gainMode: "high",
  lineOutMode: "speakers",
  lineOutStreamMix: { mainLeft: 100, mainRight: 100, aux: 100, mic: 100 },
  bluetoothStartup: false,
  bluetoothCallAutoMode: "none",
  homeScreenType: "detailed",
  oledBrightness: 6,
};

let hidChannelRuntimes = new WeakMap<HIDDevice, Map<HidChannelKind, string>>();
const trackedHidDevices = new Set<HIDDevice>();

function resolveHotplugRuntime(
  hidDevice: HIDDevice,
): { readonly device: HIDDevice; readonly channels: Map<HidChannelKind, string> } | null {
  const direct = hidChannelRuntimes.get(hidDevice);
  if (direct) return { device: hidDevice, channels: direct };
  const matches: HIDDevice[] = [];
  for (const candidate of trackedHidDevices) {
    if (
      candidate.vendorId === hidDevice.vendorId &&
      candidate.productId === hidDevice.productId &&
      candidate.productName === hidDevice.productName
    ) {
      matches.push(candidate);
    }
  }
  if (matches.length !== 1) return null;
  const matched = matches[0];
  if (!matched) return null;
  const channels = hidChannelRuntimes.get(matched);
  return channels ? { device: matched, channels } : null;
}
const transportIdToHid = new Map<
  string,
  { readonly hidDevice: HIDDevice; readonly channel: HidChannelKind }
>();
const attachedRuntimes = new Map<string, AttachedRuntime>();
const asyncChannels = new Map<string, ITransport>(); // keyed by family
const asyncTransportsByFamily = new Map<string, Map<string, ITransport>>();
const asyncChannelsByTransportId = new Map<string, ITransport>();
const asyncUnsubscribers = new Map<string, () => void>(); // keyed by family
const asyncSubscribedTransportIds = new Map<string, string>(); // family -> transportId
const logicalRuntimes = new Map<string, LogicalRuntime>();
const logicalManager = new LogicalDeviceManager();
const firewall = new SafetyFirewall();
const dualSenseAudio = new DualSenseAudioHapticsEngine();
const dualSenseTelemetryUnsubs = new Map<string, () => void>();
const dualSensePollingTracker = new DualSensePollingTracker();
const dualSenseButtonTracker = new DualSenseButtonMatrixTracker();
const dualSenseTouchTracker = new DualSenseTouchGestureTracker();
let dualSenseLightbarTimer: ReturnType<typeof setInterval> | null = null;
let lastDualSenseLightbarSyncMs = 0;
let dualSensePrismSyncInFlight = false;
let rumbleStopTimer: ReturnType<typeof setTimeout> | null = null;
let localStore = new WebGGLocalStore();
const byosSyncProvider = new LocalDirectorySyncProvider();
const ENV_GOOGLE_DRIVE_CLIENT_ID =
  (
    import.meta as unknown as {
      readonly env?: Readonly<Record<string, string | undefined>>;
    }
  ).env?.VITE_GOOGLE_DRIVE_CLIENT_ID?.trim() ?? "";
const initialGoogleDriveClientId = readStoredGoogleDriveClientId() || ENV_GOOGLE_DRIVE_CLIENT_ID;
const googleDriveSyncProvider = new GoogleDriveSyncProvider({
  clientId: initialGoogleDriveClientId,
});
let hotplugUnsubscribe: (() => void) | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatInFlight = false;
let lastPointerMoveMs = 0;
let pointerActivityHandler: (() => void) | null = null;
const lastMouseBatteryPollMs = new Map<string, number>();
const MOUSE_IDLE_BEFORE_POLL_MS = 3_000;
const MOUSE_FALLBACK_POLL_INTERVAL_MS = 60_000;
let lastFocusedLogicalId: string | null = null;
const disconnectRetryTimers = new Set<ReturnType<typeof setTimeout>>();
let apexPerKeyScheduler: PerKeyEffectsScheduler | null = null;
let aeroxRainbowScheduler: EffectsScheduler | null = null;
let qckPrismScheduler: EffectsScheduler | null = null;
let apexTempRgbApplied = false;
let apexStreamInFlight = false;
let aeroxStreamInFlight = false;
let qckPrismStreamInFlight = false;
let prismPushInFlight = false;
let visibilityHandler: (() => void) | null = null;

function formatActionError(err: unknown, locale: Locale): string {
  if (err instanceof ShadowConfirmationRequiredError) {
    return locale === "tr"
      ? "Yazma işleminden önce fare için ilk yerel kayıt onayını verin."
      : "Confirm one-time local shadow tracking before writing to this mouse.";
  }
  if (isSleepNackError(err)) {
    return locale === "tr"
      ? "Cihaz uyku modunda; işlem uyku kuyruğuna eklendi."
      : "Device is sleeping; action queued until wake.";
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return locale === "tr" ? "Donanım komutu başarısız oldu." : "Hardware command failed.";
}

function normalizeSidetoneLevel(val: number): 0 | 1 | 2 | 3 {
  if (val <= 0) return 0;
  if (val === 1) return 1;
  if (val === 2) return 2;
  return 3;
}

function mergeNovaStatus(
  hw: NovaProStatus,
  prev: NovaProStatus | null,
  persisted: NovaProPersistedSettings | undefined,
  rt: LogicalRuntime,
): NovaProStatus {
  if (hw.wirelessSpeedMode === "speed" || hw.wirelessSpeedMode === "range") {
    rt.novaWirelessSpeedMode = hw.wirelessSpeedMode;
  }
  if (hw.lineOutMode === "speakers" || hw.lineOutMode === "stream") {
    rt.novaLineOutMode = hw.lineOutMode;
  }
  if (hw.oledBrightness !== undefined) {
    rt.novaOledBrightness = hw.oledBrightness;
  }
  const mergedMicRaw = prev?.micVolume ?? persisted?.micVolume ?? hw.micVolume;
  const normalizedMic = mergedMicRaw >= 1 && mergedMicRaw <= 10 ? mergedMicRaw : hw.micVolume;
  return {
    ...hw,
    sidetoneLevel:
      prev?.sidetoneLevel ?? normalizeSidetoneLevel(persisted?.sidetoneLevel ?? hw.sidetoneLevel),
    micVolume: normalizedMic,
    gainMode: prev?.gainMode ?? persisted?.gainMode ?? hw.gainMode,
    autoOffMinutes: prev?.autoOffMinutes ?? persisted?.autoOffMinutes ?? hw.autoOffMinutes,
    bluetoothStartup: prev?.bluetoothStartup ?? persisted?.bluetoothStartup ?? hw.bluetoothStartup,
    bluetoothCallAutoMode:
      prev?.bluetoothCallAutoMode ?? persisted?.bluetoothCallAutoMode ?? hw.bluetoothCallAutoMode,
    homeScreenType: prev?.homeScreenType ?? persisted?.homeScreenType ?? hw.homeScreenType,
    oledDimTimer: prev?.oledDimTimer ?? persisted?.oledDimTimer ?? hw.oledDimTimer,
    lineOutMode: prev?.lineOutMode ?? rt.novaLineOutMode ?? hw.lineOutMode,
    oledBrightness: prev?.oledBrightness ?? rt.novaOledBrightness ?? hw.oledBrightness,
    lineOutStreamMix: prev?.lineOutStreamMix ?? hw.lineOutStreamMix,
  };
}

async function persistNovaSettings(logicalId: string, rt: LogicalRuntime): Promise<void> {
  const novaSettings: NovaProPersistedSettings = {
    sidetoneLevel: rt.novaStatus?.sidetoneLevel ?? DEFAULT_NOVA_STATUS.sidetoneLevel,
    micVolume: rt.novaStatus?.micVolume ?? DEFAULT_NOVA_STATUS.micVolume,
    gainMode: rt.novaStatus?.gainMode ?? DEFAULT_NOVA_STATUS.gainMode,
    lineOutMode: rt.novaLineOutMode,
    oledBrightness: rt.novaOledBrightness,
    autoOffMinutes: rt.novaStatus?.autoOffMinutes,
    bluetoothStartup: rt.novaStatus?.bluetoothStartup,
    bluetoothCallAutoMode: rt.novaStatus?.bluetoothCallAutoMode,
    homeScreenType: rt.novaStatus?.homeScreenType,
    oledDimTimer: rt.novaStatus?.oledDimTimer,
  };
  await localStore
    .saveDeviceShadow({
      logicalId,
      deviceFamily: "headset-nova-pro",
      firstWriteConfirmed: true,
      dpiStages: [],
      activeDpiIndex: 0,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: [],
      novaSettings,
    })
    .catch(() => undefined);
}

function toApexRgbUpdates(
  rgbMap: Readonly<Record<string, RgbColor>>,
): { readonly hidUsage: number; readonly color: RgbColor }[] {
  const out: { readonly hidUsage: number; readonly color: RgbColor }[] = [];
  for (const k of ISO_UK_TKL_88_KEYS) {
    if (k.hidUsage === null) continue;
    const col = rgbMap[k.id];
    if (col) {
      out.push({ hidUsage: k.hidUsage, color: col });
    }
  }
  return out;
}

function getOrCreateLogicalRuntime(logicalId: string): LogicalRuntime {
  let rt = logicalRuntimes.get(logicalId);
  if (!rt) {
    rt = {
      logicalId,
      sleepQueue: new SleepCommandQueue(isSleepNackError),
      undoManager: new TimelineUndoManager<Uint8Array>(30),
      battery: null,
      firmware: null,
      dirtyRam: false,
      activeSlot: 2,
      profileName: "Default 1",
      baselineBlob: null,
      workingBlob: null,
      decodedKeys: DEFAULT_KEYS,
      pollingByte: 0x01,
      protectionDurationMs: 120,
      primaryBindings: [],
      fnMetaBindings: [],
      oledBitmap640: new Oled128x40Buffer().packVerticalPages640(),
      rapidTapEnabled: false,
      rapidTapPairs: DEFAULT_RAPID_TAP_PAIRS,
      perKeyRgb: {},
      perKeyRgbSpec: DEFAULT_PER_KEY_SPEC,
      mouseShadow: null,
      mouseButtons: null,
      novaStatus: null,
      novaWirelessSpeedMode: "speed",
      novaLineOutMode: "speakers",
      novaOledBrightness: 6,
      novaOledBitmap128x64: null,
      qckPrismRgbZones: DEFAULT_QCK_PRISM_RGB,
      qckPrismBrightness: 0xff,
      arena9Status: DEFAULT_ARENA9_STATUS,
      arena9RgbZones: DEFAULT_ARENA9_RGB,
      dualSenseIdentity: null,
      dualSenseTelemetry: null,
      dualSenseOutput: DEFAULT_DUALSENSE_OUTPUT_STATE,
      universalEntry: null,
    };
    logicalRuntimes.set(logicalId, rt);
  }
  return rt;
}

function mapUniversalCategory(raw: string | null | undefined): DeviceCategory | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes("keyboard")) return "keyboard";
  if (lower.includes("mousemat") || lower.includes("mousepad")) return "mousepad";
  if (lower.includes("mouse") || lower.includes("mice")) return "mouse";
  if (lower.includes("speaker")) return "speaker";
  if (lower.includes("headset") || lower.includes("audio")) return "headset";
  if (lower.includes("controller") || lower.includes("gamepad")) return "controller";
  return null;
}

function isPrismTemplateId(value: string): value is PrismTemplateId {
  return PRISM_TEMPLATES.some((tpl) => tpl.id === value);
}

function runWithViewTransition(update: () => void): void {
  if (
    typeof document !== "undefined" &&
    "startViewTransition" in document &&
    typeof document.startViewTransition === "function" &&
    typeof window !== "undefined" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    try {
      document.startViewTransition(() => {
        update();
      });
      return;
    } catch {
      // Fallback to immediate state update when ViewTransition throws
    }
  }
  update();
}

function buildDeviceCards(): BentoDeviceCardItem[] {
  return logicalManager.listLogicalDevices().map((snap) => {
    const rt = getOrCreateLogicalRuntime(snap.logicalId);
    const family = snap.catalog?.family ?? null;
    const isWired = snap.activeMode === "wired";
    const batteryPercent = rt.novaStatus
      ? rt.novaStatus.headsetBatteryPercent
      : (rt.battery?.percent ?? null);
    const summary = snap.activeTransport.getSummary();
    const pid = summary.productId;
    const sibling = resolveSiblingModePid(pid, summary.productName);
    const ungrantedSiblingMode =
      sibling && !snap.availableModes.includes(sibling.siblingMode) ? sibling.siblingMode : null;
    const isUniversalReadOnly = snap.catalog === null;
    const displayName =
      isUniversalReadOnly && rt.universalEntry
        ? rt.universalEntry.fullName || rt.universalEntry.name || snap.displayName
        : snap.displayName;
    const category = snap.catalog?.category ?? mapUniversalCategory(rt.universalEntry?.category);
    const usbPidHex = isUniversalReadOnly
      ? `0x${pid.toString(16).toUpperCase().padStart(4, "0")}`
      : undefined;
    return {
      logicalId: snap.logicalId,
      displayName,
      family,
      vendor: snap.catalog?.vendor ?? "steelseries",
      category,
      imagePath: snap.imagePath ?? snap.catalog?.imagePath ?? null,
      firmware: rt.firmware,
      activeMode: snap.activeMode,
      availableModes: snap.availableModes,
      ungrantedSiblingMode,
      batteryPercent,
      isCharging: rt.battery?.isCharging ?? false,
      sleeping: isWired
        ? false
        : rt.battery?.connectionState === "connected_sleeping" ||
          rt.novaStatus?.connectionState === "connected_sleeping" ||
          rt.sleepQueue.getPendingCount() > 0,
      queuedCount: isWired ? 0 : rt.sleepQueue.getPendingCount(),
      dirtyRam: rt.dirtyRam,
      firstWriteConfirmed: rt.mouseShadow?.firstWriteConfirmed ?? false,
      requiresFirstWriteConfirm:
        family === "mouse-aerox5-wireless"
          ? true
          : family === "mouse-aerox3-gen2" || isSenseiRivalProFamily(family)
            ? false
            : undefined,
      isWave3ReadOnly:
        snap.catalog?.wave === 3 &&
        snap.catalog.family !== "audio-arena-9" &&
        snap.catalog.family !== "controller-dualsense",
      isUniversalReadOnly,
      usbPidHex,
    };
  });
}

function buildSonarConnectedDevices(): SonarConnectedAudioDevice[] {
  const out: SonarConnectedAudioDevice[] = [];
  for (const snap of logicalManager.listLogicalDevices()) {
    const family = snap.catalog?.family;
    if (family === "headset-nova-pro") {
      const rt = getOrCreateLogicalRuntime(snap.logicalId);
      out.push({
        logicalId: snap.logicalId,
        displayName: snap.displayName,
        family,
        currentBands10Db: [...(rt.novaStatus?.eqBandsDb ?? DEFAULT_NOVA_STATUS.eqBandsDb)],
      });
    } else if (family === "audio-arena-9") {
      const rt = getOrCreateLogicalRuntime(snap.logicalId);
      out.push({
        logicalId: snap.logicalId,
        displayName: snap.displayName,
        family,
        currentBands10Db: [...rt.arena9Status.eqBandsDb],
      });
    }
  }
  return out;
}

function buildAimConnectedMice(): AimConnectedMouse[] {
  const out: AimConnectedMouse[] = [];
  for (const snap of logicalManager.listLogicalDevices()) {
    const family = snap.catalog?.family;
    if (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") {
      const rt = getOrCreateLogicalRuntime(snap.logicalId);
      const shadow = rt.mouseShadow ?? defaultShadowFor(snap.logicalId, family);
      const activeStage = shadow.dpiStages[shadow.activeDpiIndex] ?? shadow.dpiStages[0];
      out.push({
        logicalId: snap.logicalId,
        displayName: snap.displayName,
        maxDpi: family === "mouse-aerox3-gen2" ? 26000 : 18000,
        currentDpi: activeStage?.x ?? 1600,
      });
    }
  }
  return out;
}

function createDriverForSnapshot(logicalId: string) {
  const snap = logicalManager.getLogicalDevice(logicalId);
  if (!snap) return null;
  const attached = attachedRuntimes.get(snap.activeTransport.id);
  const rt = getOrCreateLogicalRuntime(logicalId);
  if (!attached) return null;
  const family = snap.catalog?.family;
  const asyncTransport = family ? asyncChannels.get(family) : undefined;
  return createDeviceDriver({
    logicalId,
    transport: attached.transport,
    gate: attached.gate,
    localStore,
    sleepQueue: rt.sleepQueue,
    asyncTransport,
  });
}

export interface WebAppState {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly focusedLogicalId: string | null;
  readonly drawerOpen: boolean;
  readonly selectedKeyIds: readonly string[];
  readonly activeSlot: number;
  readonly profileName: string;
  readonly decodedKeys: readonly DecodedSchema19KeyState[];
  readonly oledBitmap640: Uint8Array;
  readonly rapidTapEnabled: boolean;
  readonly dirtyRam: boolean;
  readonly canUndo: boolean;
  readonly timeline: readonly TimelineUndoEntry<Uint8Array>[];
  readonly auditLogs: readonly AuditLogRecord[];
  readonly exportedJson: string | null;
  readonly parsedIncoming: ParsedBackupResult | null;
  readonly schemaDiff: Schema19VisualDiff | null;
  readonly activeFirmware: string | null;
  readonly activeBattery: BatteryState | null;
  readonly activeShadow: DeviceShadowStateRecord | null;
  readonly activeButtons: readonly Aerox3ButtonSlotBinding[] | null;
  readonly activeNovaStatus: NovaProStatus;
  readonly novaWirelessSpeedMode: "speed" | "range";
  readonly novaLineOutMode: "speakers" | "stream";
  readonly novaOledBrightness: number;
  readonly novaOledBitmap128x64: Uint8Array | null;
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly streamingPaused: boolean;
  readonly activeScenePreset: ScenePresetId | null;
  readonly customLoadouts: readonly QuickSetLoadoutRecord[];
  readonly activeLoadoutId: string | null;
  readonly prismTemplateId: PrismTemplateId;
  readonly prismPlacements: readonly DeviceDeskPlacement[];
  readonly prismStreamingActive: boolean;
  readonly sonarConnectedDevices: readonly SonarConnectedAudioDevice[];
  readonly aimConnectedMice: readonly AimConnectedMouse[];
  readonly pollingByte: number;
  readonly protectionDurationMs: number;
  readonly primaryBindings: readonly Schema19KeyBindingEntry[];
  readonly fnMetaBindings: readonly Schema19KeyBindingEntry[];
  readonly rapidTapPairs: readonly RapidTapPair[];
  readonly perKeyRgb: Readonly<Record<string, RgbColor>>;
  readonly qckPrismRgbZones: readonly [RgbColor, RgbColor];
  readonly qckPrismBrightness: number;
  readonly activeArena9Status: Arena9Status;
  readonly arena9RgbZones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
  readonly activeDualSenseIdentity: DualSenseDeviceIdentity | null;
  readonly activeDualSenseTelemetry: DualSenseInputTelemetry | null;
  readonly activeDualSenseOutput: DualSenseOutputState;
  readonly activeDualSenseAudioStatus: DualSenseAudioHapticsStatus;
  readonly dualSenseProductId: number;
  readonly dualSensePolling: DualSensePollingSnapshot;
  readonly dualSenseButtonStats: readonly DualSenseButtonStats[];
  readonly dualSenseTouchSnapshot: DualSenseTouchSnapshot;
  readonly dualSenseDynamicLightbarMode: DualSenseDynamicLightbarMode;
  readonly dualSensePrismSync: boolean;
  readonly dualSenseSceneShortcuts: boolean;
  readonly dualSenseBtSlotAliases: Readonly<Record<string, string>>;
  readonly dualSenseAudioToHapticsConfig: DualSenseAudioToHapticsConfig;
  readonly dualSenseAudioBands: DualSenseAudioSpectrumBands;
  readonly dualSenseNvsUnlocked: boolean;
  readonly dualSenseEdgeProfiles: readonly DualSenseEdgeProfile[];
  readonly dualSenseMicActive: boolean;
  readonly dualSenseMicLevel: number;
  readonly batteryHistory: readonly BatteryHealthSampleRecord[];
  readonly byosDirectoryName: string | null;
  readonly byosLastSyncedAt: string | null;
  readonly googleDriveClientId: string;
  readonly googleDriveConnected: boolean;
  readonly googleDriveLastSyncedAt: string | null;
  readonly googleDriveMediaFiles: readonly GoogleDriveMediaFileRecord[];
  readonly pendingSiblingPrompt: PendingSiblingPrompt | null;
  readonly statusMessage: string;
  clearStatusMessage(): void;
  recordBatterySnapshotNow(): Promise<void>;
  clearBatteryHistory(): Promise<void>;
  connectByosDirectory(): Promise<void>;
  pushByosSnapshot(): Promise<void>;
  pullByosSnapshot(): Promise<void>;
  setGoogleDriveClientId(clientId: string): void;
  connectGoogleDrive(): Promise<void>;
  disconnectGoogleDrive(): void;
  pushGoogleDriveSnapshot(): Promise<void>;
  pullGoogleDriveSnapshot(): Promise<void>;
  uploadMediaToGoogleDrive(
    blob: Blob,
    fileName: string,
    folder: GoogleDriveMediaFolder,
  ): Promise<GoogleDriveUploadResult | null>;
  refreshGoogleDriveMedia(folder?: GoogleDriveMediaFolder): Promise<void>;

  setLocale(locale: Locale): void;
  setTheme(theme: WebGGThemeMode): void;
  setAccent(accent: WebGGAccent): void;
  setStreamingPolicy(policy: StreamingPolicyMode): void;
  toggleStreaming(active: boolean): Promise<void>;
  applyScenePreset(presetId: ScenePresetId): Promise<void>;
  setPrismTemplateId(templateId: PrismTemplateId): void;
  setPrismPlacements(placements: readonly DeviceDeskPlacement[]): void;
  setPrismStreamingActive(active: boolean): void;
  applySonarEqToDac(
    logicalId: string,
    bands10Db: readonly number[],
    presetName?: string,
  ): Promise<void>;
  applyAimDpiToMouse(logicalId: string, dpi: number): Promise<void>;
  pushPrismSpatialFrame(
    colors: ReadonlyMap<string, RgbColorRecord> | Readonly<Record<string, RgbColorRecord>>,
  ): Promise<void>;
  saveCustomQuickSetLoadout(loadout: QuickSetLoadoutRecord): Promise<QuickSetLoadoutRecord>;
  applyQuickSetLoadout(loadoutOrId: QuickSetLoadoutRecord | string): Promise<void>;
  deleteCustomQuickSetLoadout(loadoutId: string): Promise<void>;
  importQuickSetLoadoutsJson(
    rawJsonOrLoadouts: string | readonly QuickSetLoadoutRecord[],
  ): Promise<QuickSetLoadoutRecord[]>;
  exportQuickSetLoadoutsJson(): string;
  initStorageAndReconnect(): Promise<void>;
  connectControlDevices(): Promise<void>;
  connectAsyncChannel(): Promise<void>;
  connectNovaSyncChannel(): Promise<void>;
  scanGrantedDevices(): Promise<void>;
  attachCustomTransport(transport: ITransport): Promise<void>;
  authorizeSiblingPid(): Promise<void>;
  authorizeSiblingForLogicalDevice(logicalId: string): Promise<void>;
  dismissSiblingPrompt(): void;
  selectTransportMode(logicalId: string, mode: ConnectionMode): Promise<void>;
  openFocus(logicalId: string): Promise<void>;
  closeFocus(): void;
  openDrawer(open: boolean): Promise<void>;
  setSelectedKeys(ids: readonly string[]): void;
  changeApexSlot(slot: number): Promise<void>;
  updateApexActuation(tenthsMm: number): Promise<void>;
  updateApexRapidTrigger(enabled: boolean, tenthsMm: number): Promise<void>;
  updateApexProtection(enabled: boolean): Promise<void>;
  toggleApexRapidTap(enabled: boolean): Promise<void>;
  updateApexDualActuation(patch: DualActuationUpdate): Promise<void>;
  updateApexRapidTapPairs(enabled: boolean, pairs: readonly RapidTapPair[]): Promise<void>;
  updateApexProtectionDetails(sensitivity: number, durationMs: number): Promise<void>;
  updateApexKeyBinding(layer: "primary" | "fnMeta", fnCode: number, param0: number): Promise<void>;
  updateApexPollingByte(pollingByte: number): Promise<void>;
  updateApexPerKeyRgb(
    rgbMap: Readonly<Record<string, RgbColor>>,
    spec: PerKeyRgbEffectSpec,
  ): Promise<void>;
  releaseApexTemporaryRgb(): Promise<void>;
  updateApexOled(bitmap640: Uint8Array): void;
  sendTemporaryOled(bitmap640: Uint8Array): Promise<void>;
  restoreApexOled(): Promise<void>;
  revertApexRam(): Promise<void>;
  commitApexFlash(): Promise<void>;
  undoTimeline(): Promise<void>;
  exportFocusedJson(): Promise<void>;
  previewIncomingJsonDiff(jsonText: string): Promise<void>;
  applyDiffToRam(): Promise<void>;
  confirmMouseFirstWrite(): Promise<void>;
  writeMouseDpiStages(stages: readonly DpiStage[], activeIndex: number): Promise<void>;
  writeMousePollingRate(wirelessHz: number, wiredHz: number): Promise<void>;
  writeMouseRgbZones(zones: readonly [RgbColor, RgbColor, RgbColor]): Promise<void>;
  writeMouseButtonMap(slots: readonly MouseButtonSlotWriteInput[]): Promise<void>;
  writeMouseDimTimerSeconds(seconds: number): Promise<void>;
  writeMouseHighEfficiencyMode(enabled: boolean): Promise<void>;
  writeMouseSleepTimerMinutes(minutes: number): Promise<void>;
  writeMouseRainbowEffect(): Promise<void>;
  writeMouseReactiveColor(color: RgbColor | null): Promise<void>;
  writeMouseStartupLighting(mode: number): Promise<void>;
  commitMouseFlash(): Promise<void>;
  setNovaAncMode(mode: "off" | "anc" | "transparency", transparencyLevel?: number): Promise<void>;
  setNovaSidetone(level: 0 | 1 | 2 | 3): Promise<void>;
  setNovaEqBands(bandsDb: readonly number[]): Promise<void>;
  setNovaEqPreset(presetIdx: number): Promise<void>;
  setNovaGainMode(mode: "low" | "high"): Promise<void>;
  setNovaMicVolume(level: number): Promise<void>;
  setNovaMicLedBrightness(level: number): Promise<void>;
  setNovaAutoOffMinutes(minutes: number): Promise<void>;
  setNovaWirelessSpeedMode(mode: "speed" | "range"): Promise<void>;
  setNovaLineOutMode(mode: "speakers" | "stream"): Promise<void>;
  setNovaLineOutStreamMix(mix: NovaProLineOutStreamMix): Promise<void>;
  setNovaBluetoothStartup(enabled: boolean): Promise<void>;
  setNovaBluetoothCallAutoMode(mode: "none" | "attenuate12db" | "mute"): Promise<void>;
  setNovaHomeScreenType(mode: "detailed" | "simple"): Promise<void>;
  setNovaOledBrightness(level: number): Promise<void>;
  setNovaOledDimTimeout(level: number): Promise<void>;
  updateNovaOledBitmap(bitmap128x64: Uint8Array): void;
  sendNovaBaseStationOled(oled: NovaProOledPackable): Promise<void>;
  restoreNovaBaseStationOled(): Promise<void>;
  saveNovaProOnboard(): Promise<void>;
  writeQckPrismZones(zones: readonly [RgbColor, RgbColor]): Promise<void>;
  applyQckPrismStaticRgb(color: RgbColor): Promise<void>;
  setQckPrismBrightness(level: number): Promise<void>;
  setArena9EqBands(bandsDb: readonly number[]): Promise<void>;
  setArena9EqPreset(presetIdx: number): Promise<void>;
  setArena9SurroundUpmix(enabled: boolean): Promise<void>;
  setArena9SurroundChannels(channels: readonly number[]): Promise<void>;
  setArena9OledBrightness(level: number): Promise<void>;
  setArena9OledDimTimeout(level: number): Promise<void>;
  setArena9LightingIdleTimeout(level: number): Promise<void>;
  writeArena9RgbZones(zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor]): Promise<void>;
  saveArena9Onboard(): Promise<void>;
  connectDualSense(): Promise<void>;
  updateDualSenseOutput(patch: Partial<DualSenseOutputState>): Promise<void>;
  pulseDualSenseRumble(left: number, right: number): Promise<void>;
  releaseDualSenseLeds(): Promise<void>;
  powerOffDualSenseBt(): Promise<void>;
  selectDualSenseAudioSink(): Promise<void>;
  pulseDualSenseVoiceCoil(side: "left" | "right" | "both", frequencyHz?: number): Promise<void>;
  playDualSenseHapticTexture(texture: DualSenseHapticTexture, frequencyHz?: number): Promise<void>;
  playDualSenseSpeakerChime(): Promise<void>;
  startDualSenseMicTest(loopback: boolean): Promise<void>;
  stopDualSenseMicTest(): void;
  recordAndPlayDualSenseMic(): Promise<void>;
  startDualSenseAudioToHaptics(): Promise<void>;
  updateDualSenseAudioToHapticsConfig(patch: Partial<DualSenseAudioToHapticsConfig>): void;
  stopDualSenseAudioToHaptics(): void;
  setDualSenseDynamicLightbarMode(mode: DualSenseDynamicLightbarMode): Promise<void>;
  setDualSensePrismSync(enabled: boolean): Promise<void>;
  setDualSenseSceneShortcuts(enabled: boolean): Promise<void>;
  setDualSenseBtSlotAlias(slotIndex: number, alias: string): Promise<void>;
  resetDualSensePollingStats(): void;
  resetDualSenseButtonStats(): void;
  resetDualSenseTouchpad(): void;
  refreshDualSenseIdentity(): Promise<void>;
  setDualSenseNvsUnlocked(unlocked: boolean): void;
  runDualSenseCalibration(kind: "center" | "range", commitPermanent: boolean): Promise<void>;
  refreshDualSenseEdgeProfiles(): Promise<void>;
  writeDualSenseEdgeProfile(
    selector: DualSenseEdgeWritableSelector,
    profile: DualSenseEdgeProfile,
  ): Promise<void>;
  clearDualSenseEdgeProfile(selector: DualSenseEdgeWritableSelector): Promise<void>;
  writeSenseiRivalDpiStages(
    stages: readonly SenseiRivalDpiStage[],
    activeIndex: number,
  ): Promise<void>;
  writeSenseiRivalPerfProfiles(
    profiles: readonly SenseiRivalPerfProfile[],
    activeIndex: number,
  ): Promise<void>;
  applySenseiRivalSuperSync(presetId: SenseiRivalSuperSyncPreset["id"]): Promise<void>;
  writeSenseiRivalButtonMap(slots: readonly MouseButtonSlotWriteInput[]): Promise<void>;
  writeSenseiRivalMotionSync(enabled: boolean): Promise<void>;
  writeSenseiRivalLanMode(enabled: boolean): Promise<void>;
  writeSenseiRivalMaxPerformance(enabled: boolean): Promise<void>;
  writeSenseiRivalClickResponse(ms: number): Promise<void>;
  writeSenseiRivalScrollJump(cfg: SenseiRivalScrollJumpConfig): Promise<void>;
  writeSenseiRivalHighEfficiency(cfg: SenseiRivalHighEfficiencyConfig): Promise<void>;
  writeSenseiRivalSleepMinutes(minutes: number): Promise<void>;
  writeSenseiRivalLedMode(mode: SenseiRivalLedIndicatorMode): Promise<void>;
  setSenseiRivalSmartMenuDpi(enabled: boolean, menuDpi: number): Promise<void>;
  setSenseiRivalPreviewVariant(
    modelCode: SenseiRivalModelCode,
    colorCode: SenseiRivalColorCode,
  ): Promise<void>;
  commitSenseiRivalFlash(): Promise<void>;
  flushSleepQueue(logicalId: string): Promise<void>;
  resetForTests(dbName?: string): Promise<void>;
}

function defaultShadowFor(
  logicalId: string,
  snapFamily: BentoDeviceCardItem["family"],
): DeviceShadowStateRecord {
  if (isSenseiRivalProFamily(snapFamily)) {
    const modelCode: SenseiRivalModelCode = snapFamily === "mouse-rival-pro" ? 2 : 0;
    return {
      logicalId,
      deviceFamily: snapFamily,
      firstWriteConfirmed: true,
      confirmedAtUtc: null,
      dpiStages: DEFAULT_SENSEI_RIVAL_DPI_STAGES.map((s) => ({
        x: s.x,
        y: s.y,
        lod: s.lodTenthsMm,
      })),
      activeDpiIndex: 1,
      pollingWirelessHz: 8000,
      pollingWiredHz: 8000,
      rgbZones: [],
      buttonSlots: DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
      senseiRivalSettings: {
        ...DEFAULT_SENSEI_RIVAL_SETTINGS,
        modelCode,
      },
      updatedAtUtc: new Date().toISOString(),
    };
  }
  if (snapFamily === "mousemat-qck-prism") {
    return {
      logicalId,
      deviceFamily: snapFamily,
      firstWriteConfirmed: true,
      confirmedAtUtc: null,
      dpiStages: [],
      activeDpiIndex: 0,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: DEFAULT_QCK_PRISM_RGB,
      updatedAtUtc: new Date().toISOString(),
    };
  }
  if (snapFamily === "mouse-aerox5-wireless") {
    return {
      logicalId,
      deviceFamily: snapFamily,
      firstWriteConfirmed: false,
      confirmedAtUtc: null,
      dpiStages: [
        { x: 400, y: 400, lod: 0 },
        { x: 800, y: 800, lod: 0 },
        { x: 1200, y: 1200, lod: 0 },
        { x: 2400, y: 2400, lod: 0 },
        { x: 3200, y: 3200, lod: 0 },
      ],
      activeDpiIndex: 2,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: DEFAULT_AEROX3_RGB,
      buttonSlots: DEFAULT_AEROX5_BUTTON_SLOTS,
      updatedAtUtc: new Date().toISOString(),
    };
  }
  return {
    logicalId,
    deviceFamily: snapFamily ?? "mouse-aerox3-gen2",
    firstWriteConfirmed: false,
    confirmedAtUtc: null,
    dpiStages: DEFAULT_AEROX3_STAGES,
    activeDpiIndex: 1,
    pollingWirelessHz: 4000,
    pollingWiredHz: 1000,
    rgbZones: DEFAULT_AEROX3_RGB,
    updatedAtUtc: new Date().toISOString(),
  };
}

async function appendRestoredBatterySamples(
  samples: readonly BatteryHealthSampleRecord[],
): Promise<void> {
  const existing = await localStore.listBatterySamples(undefined, 10_000);
  const seen = new Set(existing.map((sample) => `${sample.logicalId}\0${sample.timestampUtc}`));
  for (const sample of samples) {
    const key = `${sample.logicalId}\0${sample.timestampUtc}`;
    if (seen.has(key)) continue;
    seen.add(key);
    await localStore.appendBatterySample({
      logicalId: sample.logicalId,
      displayName: sample.displayName,
      batteryPercent: sample.batteryPercent,
      isCharging: sample.isCharging,
      dockBatteryPercent: sample.dockBatteryPercent,
      mode: sample.mode,
      timestampUtc: sample.timestampUtc,
    });
  }
}

export const useWebStore = create<WebAppState>((set, get) => {
  const computePauseForBattery = (
    policy: StreamingPolicyMode,
    battery: BatteryState | null,
  ): boolean =>
    shouldPauseLiveStream({
      policy,
      documentHidden: typeof document !== "undefined" ? document.hidden : false,
      batteryPercent: battery?.percent ?? null,
      isCharging: battery?.isCharging ?? false,
    });

  const evaluateUiStreamingPaused = (): boolean => {
    const state = get();
    const focusedId = state.focusedLogicalId;
    const batteryTargetId =
      focusedId === "keyboard-apex-pro-gen3" ||
      focusedId === "mouse-aerox3-gen2" ||
      focusedId === "mouse-aerox5-wireless"
        ? focusedId
        : (logicalManager.getLogicalDevice("keyboard-apex-pro-gen3")?.logicalId ??
          logicalManager.getLogicalDevice("mouse-aerox3-gen2")?.logicalId ??
          null);
    const battery = batteryTargetId ? getOrCreateLogicalRuntime(batteryTargetId).battery : null;
    return computePauseForBattery(state.streamingPolicy, battery);
  };

  const stopAllStreamSchedulers = () => {
    apexPerKeyScheduler?.stop();
    apexPerKeyScheduler = null;
    aeroxRainbowScheduler?.stop();
    aeroxRainbowScheduler = null;
    qckPrismScheduler?.stop();
    qckPrismScheduler = null;
    apexStreamInFlight = false;
    aeroxStreamInFlight = false;
    qckPrismStreamInFlight = false;
  };

  const syncViewState = (statusMessage?: string) => {
    const focusedId = get().focusedLogicalId;
    const rt = focusedId ? getOrCreateLogicalRuntime(focusedId) : null;
    const snap = focusedId ? logicalManager.getLogicalDevice(focusedId) : null;
    const dsLogicalId =
      snap?.catalog?.family === "controller-dualsense"
        ? snap.logicalId
        : (logicalManager.getLogicalDevice("controller-dualsense")?.logicalId ?? null);
    const dsRt = dsLogicalId ? getOrCreateLogicalRuntime(dsLogicalId) : null;

    const streamingPaused = evaluateUiStreamingPaused();
    const cards = buildDeviceCards();
    const currentPlacements = get().prismPlacements;
    const syncedPlacements =
      cards.length === 0
        ? currentPlacements
        : (() => {
            const existingById = new Map(currentPlacements.map((p) => [p.logicalId, p]));
            return buildDefaultDeskPlacements(cards).map(
              (def) => existingById.get(def.logicalId) ?? def,
            );
          })();

    set({
      devices: cards,
      streamingPaused,
      prismPlacements: syncedPlacements,
      sonarConnectedDevices: buildSonarConnectedDevices(),
      aimConnectedMice: buildAimConnectedMice(),
      ...(dsRt
        ? {
            activeDualSenseIdentity: dsRt.dualSenseIdentity,
            activeDualSenseTelemetry: dsRt.dualSenseTelemetry,
            activeDualSenseOutput: dsRt.dualSenseOutput,
            activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
          }
        : {}),
      ...(rt
        ? {
            activeSlot: rt.activeSlot,
            profileName: rt.profileName,
            decodedKeys: rt.decodedKeys,
            pollingByte: rt.pollingByte,
            protectionDurationMs: rt.protectionDurationMs,
            primaryBindings: rt.primaryBindings,
            fnMetaBindings: rt.fnMetaBindings,
            oledBitmap640: rt.oledBitmap640,
            rapidTapEnabled: rt.rapidTapEnabled,
            rapidTapPairs: rt.rapidTapPairs,
            perKeyRgb: rt.perKeyRgb,
            qckPrismRgbZones: rt.qckPrismRgbZones,
            qckPrismBrightness: rt.qckPrismBrightness,
            activeArena9Status: rt.arena9Status,
            arena9RgbZones: rt.arena9RgbZones,
            dirtyRam: rt.dirtyRam,
            canUndo: rt.undoManager.canUndo(),
            timeline: [...rt.undoManager.getHistory()].reverse(),
            activeFirmware: rt.firmware,
            activeBattery: rt.battery,
            activeShadow:
              rt.mouseShadow ??
              (snap ? defaultShadowFor(snap.logicalId, snap.catalog?.family ?? null) : null),
            activeButtons: rt.mouseButtons ?? rt.mouseShadow?.buttonSlots ?? null,
            activeNovaStatus: rt.novaStatus ?? DEFAULT_NOVA_STATUS,
            novaWirelessSpeedMode: rt.novaWirelessSpeedMode,
            novaLineOutMode: rt.novaLineOutMode,
            novaOledBrightness: rt.novaOledBrightness,
            novaOledBitmap128x64: rt.novaOledBitmap128x64,
          }
        : {}),
      ...(statusMessage !== undefined ? { statusMessage } : {}),
    });
  };

  const pushDynamicDualSenseColor = async (
    logicalId: string,
    telemetry: DualSenseInputTelemetry | null,
    bands?: DualSenseAudioSpectrumBands,
  ): Promise<void> => {
    const state = get();
    if (state.dualSenseDynamicLightbarMode === "static") return;
    const now = Date.now();
    if (now - lastDualSenseLightbarSyncMs < 95) return;
    lastDualSenseLightbarSyncMs = now;

    const rt = getOrCreateLogicalRuntime(logicalId);
    const rumblePeak = Math.max(rt.dualSenseOutput.rumbleLeft, rt.dualSenseOutput.rumbleRight);
    const nextColor = computeDynamicDualSenseLightbar(state.dualSenseDynamicLightbarMode, {
      baseColor: rt.dualSenseOutput.lightbar,
      telemetry,
      audioBands: bands ?? state.dualSenseAudioBands,
      rumblePeak,
      phaseMs: now,
    });

    const driver = createDriverForSnapshot(logicalId);
    if (driver instanceof DualSenseDriver) {
      await driver
        .applyOutputState({ ...rt.dualSenseOutput, lightbar: nextColor })
        .catch(() => undefined);
    }

    if (state.dualSensePrismSync && !dualSensePrismSyncInFlight) {
      dualSensePrismSyncInFlight = true;
      try {
        for (const snap of logicalManager.listLogicalDevices()) {
          const devFamily = snap.catalog?.family;
          if (!devFamily || devFamily === "controller-dualsense") continue;
          const d = createDriverForSnapshot(snap.logicalId);
          if (d instanceof QckPrismDriver) {
            await d.writeTwoZoneRgb([nextColor, nextColor]).catch(() => undefined);
          } else if (d instanceof Aerox3Gen2Driver || d instanceof Aerox5Driver) {
            await d.writeZoneRgb([nextColor, nextColor, nextColor]).catch(() => undefined);
          } else if (d instanceof Arena9Driver) {
            await d
              .writeFourZoneRgb([nextColor, nextColor, nextColor, nextColor])
              .catch(() => undefined);
          }
        }
      } finally {
        dualSensePrismSyncInFlight = false;
      }
    }
  };

  const stopDualSenseLightbarTimer = () => {
    if (dualSenseLightbarTimer !== null) {
      clearInterval(dualSenseLightbarTimer);
      dualSenseLightbarTimer = null;
    }
  };

  const syncDualSenseLightbarTimer = () => {
    const mode = get().dualSenseDynamicLightbarMode;
    const dsSnap = logicalManager.getLogicalDevice("controller-dualsense");
    if (!dsSnap || (mode !== "rainbow_prism" && mode !== "battery")) {
      stopDualSenseLightbarTimer();
      return;
    }
    if (dualSenseLightbarTimer !== null) return;
    dualSenseLightbarTimer = setInterval(() => {
      const curSnap = logicalManager.getLogicalDevice("controller-dualsense");
      const curMode = get().dualSenseDynamicLightbarMode;
      if (!curSnap || (curMode !== "rainbow_prism" && curMode !== "battery")) {
        stopDualSenseLightbarTimer();
        return;
      }
      const rt = getOrCreateLogicalRuntime(curSnap.logicalId);
      void pushDynamicDualSenseColor(curSnap.logicalId, rt.dualSenseTelemetry);
    }, 150);
  };

  const syncStreamingState = async (): Promise<void> => {
    const state = get();
    const policy = state.streamingPolicy;
    const active = state.streamingActive;
    const uiPaused = evaluateUiStreamingPaused();
    if (uiPaused !== state.streamingPaused) {
      set({ streamingPaused: uiPaused });
    }

    const apexSnap = logicalManager.getLogicalDevice("keyboard-apex-pro-gen3");
    const apexDriver = apexSnap ? createDriverForSnapshot(apexSnap.logicalId) : null;
    const apexRt = apexSnap ? getOrCreateLogicalRuntime(apexSnap.logicalId) : null;
    const apexPaused = apexRt ? computePauseForBattery(policy, apexRt.battery) : uiPaused;

    const shouldRunApexStream =
      active &&
      policy !== "singleFrame" &&
      !apexPaused &&
      Boolean(apexSnap && apexRt && apexDriver instanceof ApexProGen3Driver) &&
      state.focusedLogicalId !== "mouse-aerox3-gen2";

    if (!shouldRunApexStream) {
      apexPerKeyScheduler?.stop();
      apexPerKeyScheduler = null;
      apexStreamInFlight = false;
      const shouldReleaseOnPauseOrStop =
        apexDriver instanceof ApexProGen3Driver &&
        apexTempRgbApplied &&
        (!active || (policy === "smartBattery" && apexPaused));
      if (shouldReleaseOnPauseOrStop) {
        apexTempRgbApplied = false;
        await apexDriver.releaseTemporaryRgb().catch(() => undefined);
      }
    } else if (apexDriver instanceof ApexProGen3Driver && apexRt) {
      if (!apexPerKeyScheduler) {
        apexPerKeyScheduler = new PerKeyEffectsScheduler({
          maxFps: 10,
          keys: PER_KEY_SPATIAL_DESCRIPTORS,
          shouldPause: () => {
            const cur = get();
            return computePauseForBattery(cur.streamingPolicy, apexRt.battery);
          },
          onFrame: (colors) => {
            apexRt.perKeyRgb = colors;
            if (get().focusedLogicalId === "keyboard-apex-pro-gen3") {
              set({ perKeyRgb: colors });
            }
            if (apexStreamInFlight) return;
            apexStreamInFlight = true;
            apexTempRgbApplied = true;
            void apexDriver
              .applyTemporaryRgb(toApexRgbUpdates(colors))
              .catch(() => undefined)
              .finally(() => {
                apexStreamInFlight = false;
              });
          },
        });
      }
      if (!apexPerKeyScheduler.isRunning()) {
        apexPerKeyScheduler.start(apexRt.perKeyRgbSpec);
      }
    }

    const mouseFocused =
      state.focusedLogicalId === "mouse-aerox3-gen2" ||
      state.focusedLogicalId === "mouse-aerox5-wireless";
    const aeroxSnap =
      state.focusedLogicalId === "mouse-aerox5-wireless"
        ? logicalManager.getLogicalDevice("mouse-aerox5-wireless")
        : (logicalManager.getLogicalDevice("mouse-aerox3-gen2") ??
          logicalManager.getLogicalDevice("mouse-aerox5-wireless"));
    const aeroxDriver = aeroxSnap ? createDriverForSnapshot(aeroxSnap.logicalId) : null;
    const aeroxRt = aeroxSnap ? getOrCreateLogicalRuntime(aeroxSnap.logicalId) : null;
    const aeroxPaused = aeroxRt ? computePauseForBattery(policy, aeroxRt.battery) : uiPaused;
    const isSupportedMouseDriver =
      aeroxDriver instanceof Aerox3Gen2Driver || aeroxDriver instanceof Aerox5Driver;
    const mouseConfirmed =
      !(aeroxDriver instanceof Aerox5Driver) || Boolean(aeroxRt?.mouseShadow?.firstWriteConfirmed);

    const shouldRunAeroxStream =
      active &&
      policy !== "singleFrame" &&
      !aeroxPaused &&
      aeroxRt?.battery?.connectionState !== "connected_sleeping" &&
      mouseConfirmed &&
      Boolean(aeroxSnap && aeroxRt && isSupportedMouseDriver) &&
      (mouseFocused || !apexSnap);

    if (!shouldRunAeroxStream) {
      aeroxRainbowScheduler?.stop();
      aeroxRainbowScheduler = null;
      aeroxStreamInFlight = false;
    } else if (isSupportedMouseDriver && aeroxRt && aeroxSnap) {
      if (!aeroxRainbowScheduler) {
        aeroxRainbowScheduler = new EffectsScheduler({
          maxFps: 8,
          zoneCount: 3,
          onFrame: (zones) => {
            const triplet: readonly [RgbColor, RgbColor, RgbColor] = [
              zones[0] ?? DEFAULT_AEROX3_RGB[0],
              zones[1] ?? DEFAULT_AEROX3_RGB[1],
              zones[2] ?? DEFAULT_AEROX3_RGB[2],
            ];
            if (aeroxStreamInFlight) return;
            aeroxStreamInFlight = true;
            void aeroxDriver
              .writeZoneRgb(triplet)
              .then((nextShadow) => {
                aeroxRt.mouseShadow = nextShadow;
                syncViewState();
              })
              .catch(() => undefined)
              .finally(() => {
                aeroxStreamInFlight = false;
              });
          },
        });
      }
      if (!aeroxRainbowScheduler.isRunning()) {
        aeroxRainbowScheduler.start({
          kind: "spectrum",
          baseColor: DEFAULT_AEROX3_RGB[0],
          periodMs: 2400,
        });
      }
    }

    const qckSnap = logicalManager.getLogicalDevice("mousemat-qck-prism");
    const qckDriver = qckSnap ? createDriverForSnapshot(qckSnap.logicalId) : null;
    const qckRt = qckSnap ? getOrCreateLogicalRuntime(qckSnap.logicalId) : null;
    const qckPaused = computePauseForBattery(policy, null);
    const shouldRunQckStream =
      active &&
      policy !== "singleFrame" &&
      !qckPaused &&
      Boolean(qckSnap && qckRt && qckDriver instanceof QckPrismDriver);

    if (!shouldRunQckStream) {
      qckPrismScheduler?.stop();
      qckPrismScheduler = null;
      qckPrismStreamInFlight = false;
    } else if (qckDriver instanceof QckPrismDriver && qckRt) {
      if (!qckPrismScheduler) {
        qckPrismScheduler = new EffectsScheduler({
          maxFps: 8,
          zoneCount: 2,
          onFrame: (zones) => {
            const pair: readonly [RgbColor, RgbColor] = [
              zones[0] ?? DEFAULT_QCK_PRISM_RGB[0],
              zones[1] ?? DEFAULT_QCK_PRISM_RGB[1],
            ];
            qckRt.qckPrismRgbZones = pair;
            if (qckPrismStreamInFlight) return;
            qckPrismStreamInFlight = true;
            void qckDriver
              .writeTwoZoneRgb(pair)
              .then((nextShadow) => {
                qckRt.mouseShadow = nextShadow;
                syncViewState();
              })
              .catch(() => undefined)
              .finally(() => {
                qckPrismStreamInFlight = false;
              });
          },
        });
      }
      if (!qckPrismScheduler.isRunning()) {
        qckPrismScheduler.start({
          kind: "spectrum",
          baseColor: DEFAULT_QCK_PRISM_RGB[0],
          periodMs: 2400,
        });
      }
    }
  };

  const sendSingleFrameStream = async (): Promise<void> => {
    const state = get();
    const mouseFocused =
      state.focusedLogicalId === "mouse-aerox3-gen2" ||
      state.focusedLogicalId === "mouse-aerox5-wireless";
    const apexSnap = logicalManager.getLogicalDevice("keyboard-apex-pro-gen3");
    const apexDriver = apexSnap ? createDriverForSnapshot(apexSnap.logicalId) : null;
    const apexRt = apexSnap ? getOrCreateLogicalRuntime(apexSnap.logicalId) : null;
    if (apexDriver instanceof ApexProGen3Driver && apexRt && !mouseFocused) {
      const colors = evaluatePerKeyRgb(PER_KEY_SPATIAL_DESCRIPTORS, apexRt.perKeyRgbSpec, 0);
      apexRt.perKeyRgb = colors;
      apexTempRgbApplied = true;
      await apexDriver.applyTemporaryRgb(toApexRgbUpdates(colors)).catch(() => undefined);
      syncViewState();
    }

    const aeroxSnap =
      state.focusedLogicalId === "mouse-aerox5-wireless"
        ? logicalManager.getLogicalDevice("mouse-aerox5-wireless")
        : (logicalManager.getLogicalDevice("mouse-aerox3-gen2") ??
          logicalManager.getLogicalDevice("mouse-aerox5-wireless"));
    const aeroxDriver = aeroxSnap ? createDriverForSnapshot(aeroxSnap.logicalId) : null;
    const aeroxRt = aeroxSnap ? getOrCreateLogicalRuntime(aeroxSnap.logicalId) : null;
    const isSupportedMouseDriver =
      aeroxDriver instanceof Aerox3Gen2Driver || aeroxDriver instanceof Aerox5Driver;
    const mouseConfirmed =
      !(aeroxDriver instanceof Aerox5Driver) || Boolean(aeroxRt?.mouseShadow?.firstWriteConfirmed);
    if (isSupportedMouseDriver && aeroxRt && mouseConfirmed && (mouseFocused || !apexSnap)) {
      const zones = evaluateRgbZones(
        {
          kind: "spectrum",
          baseColor: DEFAULT_AEROX3_RGB[0],
          periodMs: 2400,
        },
        0,
        3,
      );
      const triplet: readonly [RgbColor, RgbColor, RgbColor] = [
        zones[0] ?? DEFAULT_AEROX3_RGB[0],
        zones[1] ?? DEFAULT_AEROX3_RGB[1],
        zones[2] ?? DEFAULT_AEROX3_RGB[2],
      ];
      const nextShadow = await aeroxDriver.writeZoneRgb(triplet).catch(() => null);
      if (nextShadow) {
        aeroxRt.mouseShadow = nextShadow;
      }
      syncViewState();
    }

    const qckSnap = logicalManager.getLogicalDevice("mousemat-qck-prism");
    const qckDriver = qckSnap ? createDriverForSnapshot(qckSnap.logicalId) : null;
    const qckRt = qckSnap ? getOrCreateLogicalRuntime(qckSnap.logicalId) : null;
    if (qckDriver instanceof QckPrismDriver && qckRt) {
      const zones = evaluateRgbZones(
        {
          kind: "spectrum",
          baseColor: DEFAULT_QCK_PRISM_RGB[0],
          periodMs: 2400,
        },
        0,
        2,
      );
      const pair: readonly [RgbColor, RgbColor] = [
        zones[0] ?? DEFAULT_QCK_PRISM_RGB[0],
        zones[1] ?? DEFAULT_QCK_PRISM_RGB[1],
      ];
      const nextShadow = await qckDriver.writeTwoZoneRgb(pair).catch(() => null);
      qckRt.qckPrismRgbZones = pair;
      if (nextShadow) {
        qckRt.mouseShadow = nextShadow;
      }
      syncViewState();
    }
  };

  const checkAndSurfaceSiblingPrompt = async (
    productId: number,
    triggerReason: PendingSiblingPrompt["triggerReason"],
  ): Promise<void> => {
    const attached = logicalManager
      .listLogicalDevices()
      .find((item) => item.activeTransport.getSummary().productId === productId);
    const sibling = resolveSiblingModePid(
      productId,
      attached?.activeTransport.getSummary().productName,
    );
    if (!sibling) return;
    const existingSnap = logicalManager.getLogicalDevice(sibling.entry.family);
    if (existingSnap?.availableModes.includes(sibling.siblingMode)) {
      return;
    }
    const granted = await getGrantedSupportedDevices().catch(() => []);
    const alreadyGranted = granted.some((d) => d.productId === sibling.siblingPid);
    if (!alreadyGranted) {
      set({
        pendingSiblingPrompt: {
          family: sibling.entry.family,
          displayName: sibling.entry.displayName,
          siblingMode: sibling.siblingMode,
          siblingPid: sibling.siblingPid,
          triggerReason,
        },
      });
    }
  };

  const refreshBatteryAndConnection = async (logicalId: string): Promise<void> => {
    const snap = logicalManager.getLogicalDevice(logicalId);
    const driver = createDriverForSnapshot(logicalId);
    if (!snap || !driver) return;
    const rt = getOrCreateLogicalRuntime(logicalId);
    const family = snap.catalog?.family;
    const prevConnectionState = rt.battery?.connectionState;
    if (snap.activeMode === "wired" && rt.battery?.connectionState === "connected_sleeping") {
      rt.battery = null;
    }

    if (family === "keyboard-apex-pro-gen3" && driver instanceof ApexProGen3Driver) {
      rt.battery = await driver.readConnectionAndBattery().catch(() => rt.battery);
    } else if (
      (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") &&
      (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)
    ) {
      rt.battery = await driver.readBattery().catch(() => rt.battery);
    } else if (isSenseiRivalProFamily(family) && driver instanceof SenseiRivalProDriver) {
      rt.battery = await driver.readBattery().catch(() => rt.battery);
    } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
      const hw = await driver.readStatus().catch(() => null);
      if (hw) {
        rt.novaStatus = mergeNovaStatus(hw, rt.novaStatus, undefined, rt);
      } else if (!rt.novaStatus) {
        rt.novaStatus = DEFAULT_NOVA_STATUS;
      }
    }

    if (
      snap.activeMode === "wireless" &&
      prevConnectionState === "connected" &&
      rt.battery?.connectionState === "connected_sleeping"
    ) {
      await checkAndSurfaceSiblingPrompt(
        snap.activeTransport.getSummary().productId,
        "radioSleeping",
      );
    }

    syncViewState();
    await syncStreamingState();
  };
  const refreshDeviceState = async (logicalId: string): Promise<void> => {
    const snap = logicalManager.getLogicalDevice(logicalId);
    if (!snap) return;
    const driver = createDriverForSnapshot(logicalId);
    if (!driver) {
      syncViewState();
      return;
    }
    const rt = getOrCreateLogicalRuntime(logicalId);
    const family = snap.catalog?.family;
    const prevConnectionState = rt.battery?.connectionState;
    if (snap.activeMode === "wired" && rt.battery?.connectionState === "connected_sleeping") {
      rt.battery = null;
    }

    if (family === "keyboard-apex-pro-gen3" && driver instanceof ApexProGen3Driver) {
      rt.battery = await driver.readConnectionAndBattery().catch(() => rt.battery);
      if (
        rt.battery?.connectionState !== "connected_sleeping" &&
        (!rt.dirtyRam || !rt.workingBlob)
      ) {
        const profile = await driver.readSlotProfile(rt.activeSlot).catch(() => null);
        if (profile && (!rt.dirtyRam || !rt.workingBlob)) {
          rt.profileName = profile.profileName;
          rt.baselineBlob = profile.rawBlob.slice();
          rt.workingBlob = profile.rawBlob.slice();
          rt.decodedKeys = profile.keys;
          rt.pollingByte = profile.pollingByte;
          rt.protectionDurationMs = profile.protectionDurationMs ?? 120;
          rt.primaryBindings = profile.primaryBindings ?? [];
          rt.fnMetaBindings = profile.fnMetaBindings ?? [];
          rt.oledBitmap640 = profile.oledBitmap640.slice();
          rt.rapidTapEnabled = profile.rapidTapEnabled;
          rt.rapidTapPairs =
            profile.rapidTapPairs.length > 0 ? profile.rapidTapPairs : DEFAULT_RAPID_TAP_PAIRS;
          rt.dirtyRam = false;
          if (rt.undoManager.getHistory().length === 0) {
            rt.undoManager.recordChange(`Slot ${rt.activeSlot} Baseline`, profile.rawBlob.slice());
          }
        }
      }
    } else if (
      (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") &&
      (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)
    ) {
      const existingShadow = await localStore.getDeviceShadow(logicalId);
      if (!rt.mouseShadow) {
        const seeded = existingShadow ?? defaultShadowFor(logicalId, family);
        if (family === "mouse-aerox5-wireless") {
          const validRates = new Set([1000, 500, 250, 125]);
          rt.mouseShadow = {
            ...seeded,
            pollingWirelessHz: validRates.has(seeded.pollingWirelessHz)
              ? seeded.pollingWirelessHz
              : 1000,
            pollingWiredHz: validRates.has(seeded.pollingWiredHz) ? seeded.pollingWiredHz : 1000,
            buttonSlots:
              seeded.buttonSlots && seeded.buttonSlots.length === 11
                ? seeded.buttonSlots
                : DEFAULT_AEROX5_BUTTON_SLOTS,
          };
        } else {
          rt.mouseShadow = seeded;
        }
      }
      rt.battery = await driver.readBattery().catch(() => rt.battery);
      const isSleeping = rt.battery?.connectionState === "connected_sleeping";

      if (!isSleeping) {
        rt.firmware = await driver.readFirmware().catch(() => rt.firmware ?? null);
        if (driver instanceof Aerox3Gen2Driver) {
          rt.mouseShadow = {
            ...(rt.mouseShadow ?? defaultShadowFor(logicalId, family)),
            firstWriteConfirmed: true,
          };
          const dpiInfo =
            typeof driver.readDpiStages === "function"
              ? await driver.readDpiStages().catch(() => null)
              : null;
          if (dpiInfo) {
            rt.mouseShadow = {
              ...(rt.mouseShadow ?? defaultShadowFor(logicalId, family)),
              firstWriteConfirmed: true,
              dpiStages: dpiInfo.stages,
              activeDpiIndex: dpiInfo.activeIndex,
            };
          }
          const polling = await driver.readPollingRate().catch(() => null);
          if (polling) {
            rt.mouseShadow = {
              ...rt.mouseShadow,
              pollingWirelessHz: polling.wirelessHz,
              pollingWiredHz: polling.wiredHz,
            };
          }
          rt.mouseButtons = await driver.readButtonMap().catch(() => rt.mouseButtons ?? null);
          if (typeof driver.readHighEfficiencyMode === "function") {
            const highEff = await driver.readHighEfficiencyMode().catch(() => null);
            if (highEff !== null) {
              rt.mouseShadow = {
                ...rt.mouseShadow,
                highEfficiencyMode: highEff,
              };
            }
          }
        }
      }
    } else if (isSenseiRivalProFamily(family) && driver instanceof SenseiRivalProDriver) {
      const existingShadow = await localStore.getDeviceShadow(logicalId).catch(() => null);
      if (!rt.mouseShadow) {
        rt.mouseShadow = existingShadow ?? defaultShadowFor(logicalId, family);
      }
      rt.battery = await driver.readBattery().catch(() => rt.battery);
      if (rt.battery?.connectionState !== "connected_sleeping") {
        const hw = await driver.readFullSnapshot().catch(() => null);
        if (hw) {
          logicalManager.updateResolvedIdentity(logicalId, {
            displayName: hw.identity.modelName,
            imagePath: hw.identity.imagePath,
          });
          rt.firmware = hw.firmware.mouseFirmware || hw.firmware.endpointFirmware || rt.firmware;
          rt.battery = hw.battery;
          rt.mouseButtons = hw.buttons;
          rt.mouseShadow =
            (await localStore.getDeviceShadow(logicalId).catch(() => null)) ?? rt.mouseShadow;
        }
      }
    } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
      const existingShadow = await localStore.getDeviceShadow(logicalId).catch(() => null);
      const persisted = existingShadow?.novaSettings;
      const initialHydrate = rt.novaStatus === null;
      if (initialHydrate && persisted) {
        rt.novaLineOutMode = persisted.lineOutMode;
        rt.novaOledBrightness = persisted.oledBrightness;
      }
      const hw = await driver.readStatus().catch(() => null);
      if (hw) {
        rt.novaStatus = mergeNovaStatus(hw, initialHydrate ? null : rt.novaStatus, persisted, rt);
      } else if (!rt.novaStatus) {
        rt.novaStatus = persisted
          ? {
              ...DEFAULT_NOVA_STATUS,
              sidetoneLevel: normalizeSidetoneLevel(persisted.sidetoneLevel),
              micVolume:
                persisted.micVolume >= 1 && persisted.micVolume <= 10 ? persisted.micVolume : 10,
              gainMode: persisted.gainMode,
              autoOffMinutes: persisted.autoOffMinutes ?? DEFAULT_NOVA_STATUS.autoOffMinutes,
              bluetoothStartup: persisted.bluetoothStartup ?? DEFAULT_NOVA_STATUS.bluetoothStartup,
              bluetoothCallAutoMode:
                persisted.bluetoothCallAutoMode ?? DEFAULT_NOVA_STATUS.bluetoothCallAutoMode,
              homeScreenType: persisted.homeScreenType ?? DEFAULT_NOVA_STATUS.homeScreenType,
              oledDimTimer: persisted.oledDimTimer ?? DEFAULT_NOVA_STATUS.oledDimTimer,
            }
          : DEFAULT_NOVA_STATUS;
      }
    } else if (family === "mousemat-qck-prism" && driver instanceof QckPrismDriver) {
      const existingShadow = await driver.readShadow().catch(() => null);
      if (existingShadow) {
        rt.mouseShadow = existingShadow;
        if (
          existingShadow.rgbZones.length >= 2 &&
          existingShadow.rgbZones[0] &&
          existingShadow.rgbZones[1]
        ) {
          rt.qckPrismRgbZones = [existingShadow.rgbZones[0], existingShadow.rgbZones[1]];
        }
      }
    } else if (family === "audio-arena-9" && driver instanceof Arena9Driver) {
      const hw = await driver.readStatus().catch(() => null);
      if (hw) {
        rt.arena9Status = hw;
        if (hw.firmware) {
          rt.firmware = hw.firmware;
        }
      }
    } else if (family === "controller-dualsense" && driver instanceof DualSenseDriver) {
      const activePid = snap.activeTransport.getSummary().productId;
      const isEdge = activePid === DUALSENSE_EDGE_PRODUCT_ID;
      set({
        dualSenseProductId: activePid,
        dualSenseButtonStats: dualSenseButtonTracker.getSnapshot(isEdge),
        dualSenseTouchSnapshot: dualSenseTouchTracker.getSnapshot(),
      });
      const identity = await driver.readDeviceIdentity().catch(() => null);
      if (identity) {
        rt.dualSenseIdentity = identity;
        if (identity.firmware) {
          rt.firmware = `${identity.firmware.bdmRevision} · ${identity.firmware.updateVersionHex}`;
        }
      }
      if (isEdge && driver.getTransportMode() === "usb") {
        const edgeSlots = await driver.readEdgeProfiles().catch(() => []);
        set({ dualSenseEdgeProfiles: edgeSlots });
      } else {
        set({ dualSenseEdgeProfiles: [] });
      }
      const existingShadow = await driver.readShadow().catch(() => null);
      if (existingShadow?.dualSenseSettings) {
        const saved = existingShadow.dualSenseSettings;
        rt.dualSenseOutput = {
          ...rt.dualSenseOutput,
          lightbar: saved.lightbar,
          lightbarBrightness: saved.lightbarBrightness,
          playerLeds: saved.playerLeds,
          muteLed: saved.muteLed,
          headphoneVolume: saved.headphoneVolume,
          speakerVolume: saved.speakerVolume,
          micVolume: saved.micVolume,
          speakerPreampGain: saved.speakerPreampGain,
          rumbleAttenuation: saved.rumbleAttenuation,
          triggerAttenuation: saved.triggerAttenuation,
          audioRoute: saved.audioRoute,
          hapticLowPassFilter: saved.hapticLowPassFilter,
          leftTrigger: saved.leftTrigger as unknown as DualSenseAdaptiveTriggerConfig,
          rightTrigger: saved.rightTrigger as unknown as DualSenseAdaptiveTriggerConfig,
        };
        set({
          ...(saved.dynamicLightbarMode !== undefined
            ? { dualSenseDynamicLightbarMode: saved.dynamicLightbarMode }
            : {}),
          ...(saved.prismSyncEnabled !== undefined
            ? { dualSensePrismSync: saved.prismSyncEnabled }
            : {}),
          ...(saved.sceneShortcutsEnabled !== undefined
            ? { dualSenseSceneShortcuts: saved.sceneShortcutsEnabled }
            : {}),
          ...(saved.btSlotAliases !== undefined
            ? { dualSenseBtSlotAliases: saved.btSlotAliases }
            : {}),
        });
        await driver.applyOutputState(rt.dualSenseOutput).catch(() => undefined);
      }
      syncDualSenseLightbarTimer();
      if (!dualSenseTelemetryUnsubs.has(snap.activeTransport.id)) {
        let lastUiSyncMs = 0;
        let prevShortcutTel: DualSenseInputTelemetry | null = null;
        const unsub = driver.subscribeTelemetry((telemetry, frameTimestampMs) => {
          const prevTel = prevShortcutTel;
          prevShortcutTel = telemetry;
          rt.dualSenseTelemetry = telemetry;
          rt.battery = {
            connectionState: "connected",
            percent: telemetry.batteryPercent,
            isCharging: telemetry.isCharging,
            rawStatus: null,
            dockBatteryBars: null,
          };
          const now = Date.now();
          const sampleTs =
            typeof frameTimestampMs === "number" &&
            Number.isFinite(frameTimestampMs) &&
            frameTimestampMs > 0
              ? frameTimestampMs
              : now;
          const curEdge =
            (logicalManager.getLogicalDevice(logicalId)?.activeTransport.getSummary().productId ??
              activePid) === DUALSENSE_EDGE_PRODUCT_ID;
          dualSensePollingTracker.ingest(sampleTs, telemetry.crcValid, telemetry.transportMode);
          if (telemetry.crcValid === false) {
            return;
          }
          const nextButtonStats = dualSenseButtonTracker.ingest(telemetry, sampleTs, curEdge);
          const nextTouchSnapshot = dualSenseTouchTracker.ingest(telemetry, sampleTs);

          if (get().dualSenseSceneShortcuts) {
            const shortcut = evaluateDualSenseSceneShortcut(prevTel, telemetry);
            if (shortcut) {
              const targetPreset: ScenePresetId =
                shortcut === "competitive"
                  ? "fps"
                  : shortcut === "stealth"
                    ? "silent"
                    : "productivity";
              void get().applyScenePreset(targetPreset);
            }
          }

          if (get().dualSenseDynamicLightbarMode !== "static") {
            void pushDynamicDualSenseColor(logicalId, telemetry);
          }

          if (now - lastUiSyncMs >= 40) {
            lastUiSyncMs = now;
            const focusedIsDs = get().focusedLogicalId === logicalId;
            set({
              activeDualSenseTelemetry: telemetry,
              ...(focusedIsDs ? { activeBattery: rt.battery } : {}),
              dualSensePolling: dualSensePollingTracker.getSnapshot(),
              dualSenseButtonStats: nextButtonStats,
              dualSenseTouchSnapshot: nextTouchSnapshot,
              devices: buildDeviceCards(),
            });
          }
        });
        dualSenseTelemetryUnsubs.set(snap.activeTransport.id, unsub);
      }
    }

    if (
      snap.activeMode === "wireless" &&
      (!prevConnectionState || prevConnectionState === "connected") &&
      rt.battery?.connectionState === "connected_sleeping"
    ) {
      await checkAndSurfaceSiblingPrompt(
        snap.activeTransport.getSummary().productId,
        "radioSleeping",
      );
    } else if (
      rt.battery?.connectionState === "connected" &&
      get().pendingSiblingPrompt?.family === logicalId &&
      get().pendingSiblingPrompt?.triggerReason === "radioSleeping"
    ) {
      set({ pendingSiblingPrompt: null });
    }

    syncViewState();
    await syncStreamingState();
  };
  const ensureFamilyAsyncSubscription = (family: DeviceFamilyId): void => {
    const asyncTransport = asyncChannels.get(family);
    if (!asyncTransport) return;
    if (asyncSubscribedTransportIds.get(family) === asyncTransport.id) return;

    const driver = createDriverForSnapshot(family);
    if (!driver) return;

    asyncUnsubscribers.get(family)?.();
    asyncUnsubscribers.delete(family);
    asyncSubscribedTransportIds.delete(family);

    if (
      driver instanceof Aerox3Gen2Driver ||
      driver instanceof Aerox5Driver ||
      driver instanceof ApexProGen3Driver
    ) {
      const unsub = driver.subscribeAsyncEvents((ev) => {
        const rt = getOrCreateLogicalRuntime(family);
        const snap = logicalManager.getLogicalDevice(family);
        if (ev.kind === "dpiStageChanged") {
          if (rt.mouseShadow && rt.mouseShadow.dpiStages.length > 0) {
            const clamped = Math.max(
              0,
              Math.min(rt.mouseShadow.dpiStages.length - 1, ev.activeIndex),
            );
            rt.mouseShadow = {
              ...rt.mouseShadow,
              activeDpiIndex: clamped,
            };
            syncViewState();
          }
        } else if (ev.kind === "battery") {
          rt.battery = {
            connectionState: "connected",
            percent: ev.percent,
            isCharging: ev.isCharging,
            rawStatus: ev.rawStatus,
            dockBatteryBars: rt.battery?.dockBatteryBars ?? null,
          };
          syncViewState();
          void syncStreamingState();
        } else if (ev.kind === "pollingChanged") {
          void refreshDeviceState(family);
        } else if (ev.kind === "wirelessConnection") {
          if (ev.connected) {
            void (async () => {
              await rt.sleepQueue.flush().catch(() => undefined);
              await refreshDeviceState(family);
            })();
          } else if (snap?.activeMode === "wireless") {
            rt.battery = {
              connectionState: "connected_sleeping",
              percent: rt.battery?.percent ?? null,
              isCharging: false,
              rawStatus: 0xff,
              dockBatteryBars: rt.battery?.dockBatteryBars ?? null,
            };
            syncViewState();
            void checkAndSurfaceSiblingPrompt(
              snap.activeTransport.getSummary().productId,
              "radioSleeping",
            );
          }
        }
      });
      asyncUnsubscribers.set(family, unsub);
      asyncSubscribedTransportIds.set(family, asyncTransport.id);
    } else if (driver instanceof SenseiRivalProDriver) {
      const unsub = driver.subscribeAsyncEvents((ev) => {
        const rt = getOrCreateLogicalRuntime(family);
        const snap = logicalManager.getLogicalDevice(family);
        if (ev.kind === "battery") {
          const charger = driver.supportsChargerBattery ? ev.chargerPercent : null;
          rt.battery = {
            connectionState: ev.sleeping ? "connected_sleeping" : "connected",
            percent: ev.sleeping ? null : ev.mousePercent,
            isCharging: ev.isCharging,
            rawStatus: ev.mousePercent ?? 255,
            dockBatteryBars:
              charger !== null ? Math.max(0, Math.min(3, Math.round((charger / 100) * 3))) : null,
            chargerBatteryPercent: charger,
          };
          syncViewState();
        } else if (ev.kind === "dpiStageChanged") {
          const baseShadow = rt.mouseShadow ?? defaultShadowFor(family, family);
          const sr = baseShadow.senseiRivalSettings ?? DEFAULT_SENSEI_RIVAL_SETTINGS;
          const clamped = Math.max(0, Math.min(sr.dpiStages.length - 1, ev.activeIndex));
          rt.mouseShadow = {
            ...baseShadow,
            activeDpiIndex: clamped,
            senseiRivalSettings: { ...sr, activeDpiIndex: clamped },
          };
          syncViewState();
        } else if (ev.kind === "perfProfileChanged") {
          const baseShadow = rt.mouseShadow ?? defaultShadowFor(family, family);
          const sr = baseShadow.senseiRivalSettings ?? DEFAULT_SENSEI_RIVAL_SETTINGS;
          const clamped = Math.max(0, Math.min(sr.perfProfiles.length - 1, ev.activeIndex));
          const activePerf = sr.perfProfiles[clamped] ?? { pollingHz: 1000, reportHz: 1000 };
          rt.mouseShadow = {
            ...baseShadow,
            pollingWirelessHz: activePerf.pollingHz,
            pollingWiredHz: activePerf.pollingHz,
            senseiRivalSettings: { ...sr, activePerfIndex: clamped },
          };
          syncViewState();
        } else if (ev.kind === "wirelessConnection") {
          if (ev.connected) {
            void (async () => {
              await rt.sleepQueue.flush().catch(() => undefined);
              await refreshDeviceState(family);
            })();
          } else if (snap?.activeMode !== "wired") {
            rt.battery = {
              connectionState: "connected_sleeping",
              percent: null,
              isCharging: false,
              rawStatus: 0xff,
              dockBatteryBars: rt.battery?.dockBatteryBars ?? null,
              chargerBatteryPercent: rt.battery?.chargerBatteryPercent ?? null,
            };
            syncViewState();
          }
        }
      });
      asyncUnsubscribers.set(family, unsub);
      asyncSubscribedTransportIds.set(family, asyncTransport.id);
    } else if (driver instanceof NovaProDriver) {
      const unsub = driver.subscribeSyncEvents((event) => {
        const rt = getOrCreateLogicalRuntime(family);
        const current = rt.novaStatus ?? DEFAULT_NOVA_STATUS;
        if (event.kind === "battery") {
          const bars = event.value;
          const percent =
            bars <= 8
              ? Math.min(100, Math.max(0, Math.round((bars / 8) * 100)))
              : Math.min(100, Math.max(0, bars));
          rt.novaStatus = {
            ...current,
            headsetBatteryBars: bars,
            headsetBatteryPercent: percent,
          };
        } else if (event.kind === "volume") {
          rt.novaStatus = {
            ...current,
            wheelVolumeByte: event.value,
          };
        }
        syncViewState();
      });
      asyncUnsubscribers.set(family, unsub);
      asyncSubscribedTransportIds.set(family, asyncTransport.id);
    }
  };

  const ingestTransport = async (transport: ITransport): Promise<void> => {
    const summary = transport.getSummary();
    const match = resolveDeviceByPid(summary.productId, summary);
    if ((summary.channel === "asyncEvent" || summary.channel === "novaSync") && match) {
      if (!transport.isOpen()) await transport.open();
      const family = match.entry.family;
      let familyMap = asyncTransportsByFamily.get(family);
      if (!familyMap) {
        familyMap = new Map<string, ITransport>();
        asyncTransportsByFamily.set(family, familyMap);
      }
      familyMap.set(transport.id, transport);
      asyncChannels.set(family, transport);
      asyncChannelsByTransportId.set(transport.id, transport);
      ensureFamilyAsyncSubscription(family);
      return;
    }
    if (!transport.isOpen()) {
      await transport.open();
    }
    if (!attachedRuntimes.has(transport.id)) {
      const demuxer = new PacketDemuxer(transport);
      const minIntervalMs = match?.entry.minCommandIntervalMs ?? 50;
      const gate = new ChannelGate(
        transport,
        demuxer,
        firewall,
        match?.entry.family === "keyboard-apex-pro-gen3"
          ? { minIntervalMs, rgbReleaseOpcode: summary.productId === 0x1644 ? 0x62 : 0x22 }
          : { minIntervalMs },
      );
      attachedRuntimes.set(transport.id, { transportId: transport.id, transport, demuxer, gate });
    }
    const prevSnap = match ? logicalManager.getLogicalDevice(match.entry.family) : null;
    const snap = logicalManager.attachTransport(transport);
    const rt = getOrCreateLogicalRuntime(snap.logicalId);
    if (!match && summary.vendorId === 0x1038) {
      rt.universalEntry = await resolveUniversalSteelSeriesPid(summary.productId).catch(() => null);
    }

    if (snap.activeMode === "wired" && prevSnap?.activeMode !== "wired") {
      if (rt.battery?.connectionState === "connected_sleeping") {
        rt.battery = null;
      }
    }

    const currentPrompt = get().pendingSiblingPrompt;
    if (
      currentPrompt &&
      currentPrompt.family === snap.logicalId &&
      (match?.mode === currentPrompt.siblingMode ||
        snap.availableModes.includes(currentPrompt.siblingMode))
    ) {
      set({ pendingSiblingPrompt: null });
    }

    if (match) {
      ensureFamilyAsyncSubscription(match.entry.family);
    }

    await localStore.appendAuditEntry({
      category: "device_connect",
      severity: "info",
      deviceFamily: snap.catalog?.family ?? null,
      productId: summary.productId,
      summary: `Connected ${snap.displayName} (${snap.activeMode})`,
    });
    await refreshDeviceState(snap.logicalId);
  };

  const ingestHidDevice = async (hidDevice: HIDDevice): Promise<void> => {
    const channels = listDeviceChannels(hidDevice);
    if (channels.length === 0) return;

    let channelMap = hidChannelRuntimes.get(hidDevice);
    if (!channelMap) {
      channelMap = new Map<HidChannelKind, string>();
      hidChannelRuntimes.set(hidDevice, channelMap);
      trackedHidDevices.add(hidDevice);
    }

    for (const channel of channels) {
      if (channelMap.has(channel)) {
        continue;
      }
      const transport = new WebHidTransport(hidDevice, channel);
      channelMap.set(channel, transport.id);
      transportIdToHid.set(transport.id, { hidDevice, channel });
      try {
        await ingestTransport(transport);
      } catch (err) {
        channelMap.delete(channel);
        transportIdToHid.delete(transport.id);
        throw err;
      }
    }
  };

  const handleHotplugConnect = async (hidDevice: HIDDevice): Promise<void> => {
    const match = resolveDeviceByPid(hidDevice.productId);
    const logicalId = match?.entry.family ?? null;
    const promptBefore = get().pendingSiblingPrompt;
    const focusedBefore = get().focusedLogicalId;

    await ingestHidDevice(hidDevice);

    if (logicalId) {
      const shouldRestoreFocus =
        focusedBefore === null &&
        (promptBefore?.family === logicalId || lastFocusedLogicalId === logicalId);
      if (promptBefore?.family === logicalId) {
        set({ pendingSiblingPrompt: null });
      }
      if (shouldRestoreFocus) {
        set({ focusedLogicalId: logicalId });
      }
      syncViewState();
    }
  };

  const handleHotplugDisconnect = async (hidDevice: HIDDevice): Promise<void> => {
    const runtime = resolveHotplugRuntime(hidDevice);
    const trackedDevice = runtime?.device ?? hidDevice;
    const channelMap = runtime?.channels;
    const match = resolveDeviceByPid(hidDevice.productId, hidDevice.productName);
    const affectedLogicalIds = new Set<string>();

    if (channelMap) {
      for (const [channel, transportId] of channelMap.entries()) {
        transportIdToHid.delete(transportId);
        dualSenseTelemetryUnsubs.get(transportId)?.();
        dualSenseTelemetryUnsubs.delete(transportId);
        if (channel === "gamepad" || match?.entry.family === "controller-dualsense") {
          dualSenseAudio.stopAudioToHaptics();
          dualSenseAudio.stopMicTest();
          set({
            dualSenseMicActive: false,
            dualSenseMicLevel: 0,
            activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
          });
        }
        if (channel === "control" || channel === "gamepad") {
          for (const dev of logicalManager.listLogicalDevices()) {
            if (Object.values(dev.transportsByMode).some((t) => t?.id === transportId)) {
              affectedLogicalIds.add(dev.logicalId);
            }
          }
          const att = attachedRuntimes.get(transportId);
          if (att) {
            att.demuxer.dispose();
            attachedRuntimes.delete(transportId);
            await att.transport.close().catch(() => undefined);
          }
          logicalManager.detachTransport(transportId);
        } else {
          const asyncT = asyncChannelsByTransportId.get(transportId);
          asyncChannelsByTransportId.delete(transportId);
          if (match) {
            const family = match.entry.family;
            const familyMap = asyncTransportsByFamily.get(family);
            familyMap?.delete(transportId);
            if (asyncChannels.get(family)?.id === transportId) {
              asyncUnsubscribers.get(family)?.();
              asyncUnsubscribers.delete(family);
              asyncSubscribedTransportIds.delete(family);
              const nextAsync = familyMap ? familyMap.values().next().value : undefined;
              if (nextAsync) {
                asyncChannels.set(family, nextAsync);
                ensureFamilyAsyncSubscription(family);
              } else {
                asyncChannels.delete(family);
              }
            }
          }
          if (asyncT) {
            await asyncT.close().catch(() => undefined);
          }
        }
      }
      hidChannelRuntimes.delete(trackedDevice);
      trackedHidDevices.delete(trackedDevice);
    }

    for (const logicalId of affectedLogicalIds) {
      const remaining = logicalManager.getLogicalDevice(logicalId);
      if (!remaining) {
        if (logicalId === "keyboard-apex-pro-gen3") {
          apexPerKeyScheduler?.stop();
          apexPerKeyScheduler = null;
          apexTempRgbApplied = false;
          apexStreamInFlight = false;
        } else if (logicalId === "mouse-aerox3-gen2") {
          aeroxRainbowScheduler?.stop();
          aeroxRainbowScheduler = null;
          aeroxStreamInFlight = false;
        } else if (logicalId === "controller-dualsense") {
          stopDualSenseLightbarTimer();
        }
        if (get().focusedLogicalId === logicalId) {
          lastFocusedLogicalId = logicalId;
          set({ focusedLogicalId: null, drawerOpen: false });
        }
        asyncUnsubscribers.get(logicalId)?.();
        asyncUnsubscribers.delete(logicalId);
        asyncSubscribedTransportIds.delete(logicalId);
        await checkAndSurfaceSiblingPrompt(hidDevice.productId, "disconnected");
      } else {
        const currentPrompt = get().pendingSiblingPrompt;
        if (
          currentPrompt &&
          currentPrompt.family === logicalId &&
          match &&
          currentPrompt.siblingMode === match.mode
        ) {
          set({ pendingSiblingPrompt: null });
        }
        await refreshDeviceState(logicalId);
        if (remaining.activeMode === "wireless") {
          const rt = getOrCreateLogicalRuntime(logicalId);
          if (!rt.battery || rt.battery.connectionState === "connected_sleeping") {
            const timer = setTimeout(() => {
              disconnectRetryTimers.delete(timer);
              if (logicalManager.getLogicalDevice(logicalId)) {
                void refreshDeviceState(logicalId);
              }
            }, 350);
            disconnectRetryTimers.add(timer);
          }
        }
      }
    }

    syncViewState();
    await syncStreamingState();
  };

  const ensureApexWorkingBlob = async (
    driver: ApexProGen3Driver,
    rt: LogicalRuntime,
  ): Promise<Uint8Array | null> => {
    if (rt.workingBlob) return rt.workingBlob;
    const profile = await driver.readSlotProfile(rt.activeSlot).catch(() => null);
    if (!profile) return null;
    rt.profileName = profile.profileName;
    rt.baselineBlob = profile.rawBlob.slice();
    rt.workingBlob = profile.rawBlob.slice();
    rt.decodedKeys = profile.keys;
    rt.pollingByte = profile.pollingByte;
    rt.protectionDurationMs = profile.protectionDurationMs ?? 120;
    rt.primaryBindings = profile.primaryBindings ?? [];
    rt.fnMetaBindings = profile.fnMetaBindings ?? [];
    rt.oledBitmap640 = profile.oledBitmap640.slice();
    rt.rapidTapEnabled = profile.rapidTapEnabled;
    rt.rapidTapPairs =
      profile.rapidTapPairs.length > 0 ? profile.rapidTapPairs : DEFAULT_RAPID_TAP_PAIRS;
    return rt.workingBlob;
  };

  const markSleepingFromError = (
    rt: LogicalRuntime,
    queueKey: string,
    label: string,
    retryAction: () => Promise<void>,
  ): void => {
    rt.sleepQueue.enqueue(queueKey, label, false, retryAction);
    rt.battery = {
      connectionState: "connected_sleeping",
      percent: rt.battery?.percent ?? null,
      isCharging: false,
      rawStatus: 0x0f,
      dockBatteryBars: rt.battery?.dockBatteryBars ?? null,
    };
  };

  const pushDecodedApexStateToRam = async (
    driver: ApexProGen3Driver,
    rt: LogicalRuntime,
    descriptors: readonly (typeof ISO_UK_TKL_88_KEYS)[number][],
  ): Promise<void> => {
    const capped = descriptors.slice(0, 68);
    await driver.applyLiveActuation(
      capped.map((d) => ({
        hidUsage: d.hidUsage ?? 0,
        tenthsMm: rt.decodedKeys[d.physicalIndex]?.actuationTenthsMm ?? 20,
      })),
    );
    await driver.applyLiveRapidTrigger(
      capped.map((d) => {
        const k = rt.decodedKeys[d.physicalIndex];
        return {
          hidUsage: d.hidUsage ?? 0,
          enabled: Boolean(k?.rtEnabled),
          tenthsMm: k?.rtTenthsMm ?? 2,
        };
      }),
    );
    await driver.applyLiveProtection(
      capped.map((d) => ({
        hidUsage: d.hidUsage ?? 0,
        enabled: Boolean(rt.decodedKeys[d.physicalIndex]?.protectionEnabled ?? true),
      })),
    );
    await driver.applyLiveRapidTap(rt.rapidTapEnabled, rt.rapidTapPairs);
  };

  const runSafeAction = async (
    action: () => Promise<void>,
    successMessage?: string,
  ): Promise<boolean> => {
    try {
      await action();
      syncViewState(successMessage);
      return true;
    } catch (err: unknown) {
      syncViewState(formatActionError(err, get().locale));
      return false;
    }
  };

  const runQueueableAction = async (
    rt: LogicalRuntime,
    queueKey: string,
    label: string,
    action: () => Promise<void>,
    retryAction: () => Promise<void> = action,
  ): Promise<"ok" | "queued" | "error"> => {
    try {
      await action();
      return "ok";
    } catch (err: unknown) {
      if (isSleepNackError(err)) {
        markSleepingFromError(rt, queueKey, label, retryAction);
        syncViewState(formatActionError(err, get().locale));
        return "queued";
      }
      syncViewState(formatActionError(err, get().locale));
      return "error";
    }
  };

  return {
    locale: "tr",
    theme: "dark",
    accent: "violet",
    devices: [],
    focusedLogicalId: null,
    drawerOpen: false,
    selectedKeyIds: ["W", "A", "S", "D"],
    activeSlot: 2,
    profileName: "Default 1",
    decodedKeys: DEFAULT_KEYS,
    oledBitmap640: new Oled128x40Buffer().packVerticalPages640(),
    rapidTapEnabled: false,
    dirtyRam: false,
    canUndo: false,
    timeline: [],
    auditLogs: [],
    exportedJson: null,
    parsedIncoming: null,
    schemaDiff: null,
    activeFirmware: null,
    activeBattery: null,
    activeShadow: null,
    activeButtons: null,
    activeNovaStatus: DEFAULT_NOVA_STATUS,
    novaWirelessSpeedMode: "speed",
    novaLineOutMode: "speakers",
    novaOledBrightness: 6,
    novaOledBitmap128x64: null,
    streamingPolicy: "smartBattery",
    streamingActive: false,
    streamingPaused: false,
    activeScenePreset: null,
    customLoadouts: [],
    activeLoadoutId: null,
    prismTemplateId: "rainbow_wave",
    prismPlacements: [],
    prismStreamingActive: false,
    sonarConnectedDevices: [],
    aimConnectedMice: [],
    pollingByte: 0x01,
    protectionDurationMs: 120,
    primaryBindings: [],
    fnMetaBindings: [],
    rapidTapPairs: DEFAULT_RAPID_TAP_PAIRS,
    perKeyRgb: {},
    qckPrismRgbZones: DEFAULT_QCK_PRISM_RGB,
    qckPrismBrightness: 0xff,
    activeArena9Status: DEFAULT_ARENA9_STATUS,
    arena9RgbZones: DEFAULT_ARENA9_RGB,
    activeDualSenseIdentity: null,
    activeDualSenseTelemetry: null,
    activeDualSenseOutput: DEFAULT_DUALSENSE_OUTPUT_STATE,
    activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
    dualSenseProductId: DUALSENSE_PRODUCT_ID,
    dualSensePolling: EMPTY_DUALSENSE_POLLING_SNAPSHOT,
    dualSenseButtonStats: dualSenseButtonTracker.getSnapshot(false),
    dualSenseTouchSnapshot: dualSenseTouchTracker.getSnapshot(),
    dualSenseDynamicLightbarMode: "static",
    dualSensePrismSync: false,
    dualSenseSceneShortcuts: true,
    dualSenseBtSlotAliases: {},
    dualSenseAudioToHapticsConfig: DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
    dualSenseAudioBands: { bass: 0, mid: 0, treble: 0, rms: 0 },
    dualSenseNvsUnlocked: false,
    dualSenseEdgeProfiles: [],
    dualSenseMicActive: false,
    dualSenseMicLevel: 0,
    batteryHistory: [],
    byosDirectoryName: byosSyncProvider.getDirectoryName(),
    byosLastSyncedAt: byosSyncProvider.getLastSyncedAt(),
    googleDriveClientId: initialGoogleDriveClientId,
    googleDriveConnected: googleDriveSyncProvider.isConnected(),
    googleDriveLastSyncedAt: googleDriveSyncProvider.getLastSyncedAt(),
    googleDriveMediaFiles: [],
    pendingSiblingPrompt: null,
    statusMessage: "",
    clearStatusMessage: () => set({ statusMessage: "" }),

    setLocale: (locale) => set({ locale }),
    setTheme: (theme) => set({ theme }),
    setAccent: (accent) => set({ accent }),

    setStreamingPolicy: (policy) => {
      set({ streamingPolicy: policy });
      if (get().streamingActive && policy === "singleFrame") {
        stopAllStreamSchedulers();
        set({ streamingPaused: true });
        void sendSingleFrameStream();
        return;
      }
      void syncStreamingState();
    },

    toggleStreaming: async (active) => {
      if (typeof document !== "undefined" && !visibilityHandler) {
        visibilityHandler = () => {
          void syncStreamingState();
        };
        document.addEventListener("visibilitychange", visibilityHandler);
      }
      if (typeof window !== "undefined" && !pointerActivityHandler) {
        pointerActivityHandler = () => {
          lastPointerMoveMs = Date.now();
        };
        window.addEventListener("pointermove", pointerActivityHandler, { passive: true });
      }
      set({ streamingActive: active });
      if (active && get().streamingPolicy === "singleFrame") {
        stopAllStreamSchedulers();
        set({ streamingPaused: true });
        await sendSingleFrameStream();
        return;
      }
      await syncStreamingState();
    },

    applyScenePreset: async (presetId) => {
      set({ activeLoadoutId: presetId });
      const runPresetDeviceStep = async (
        snap: NonNullable<ReturnType<typeof logicalManager.getLogicalDevice>>,
        rt: LogicalRuntime,
        queueKey: string,
        label: string,
        action: () => Promise<void>,
      ) => {
        if (
          snap.activeMode === "wireless" &&
          rt.battery?.connectionState === "connected_sleeping"
        ) {
          rt.sleepQueue.enqueue(queueKey, label, false, action);
          return;
        }
        try {
          await action();
        } catch (err: unknown) {
          if (isSleepNackError(err)) {
            rt.sleepQueue.enqueue(queueKey, label, false, action);
            rt.battery = {
              connectionState: "connected_sleeping",
              percent: rt.battery?.percent ?? null,
              isCharging: false,
              rawStatus: 0x0f,
              dockBatteryBars: rt.battery?.dockBatteryBars ?? null,
            };
          } else if (!(err instanceof ShadowConfirmationRequiredError)) {
            throw err;
          }
        }
      };

      for (const snap of logicalManager.listLogicalDevices()) {
        const driver = createDriverForSnapshot(snap.logicalId);
        const rt = getOrCreateLogicalRuntime(snap.logicalId);
        const family = snap.catalog?.family;
        if (!driver || !family) continue;

        if (family === "keyboard-apex-pro-gen3" && driver instanceof ApexProGen3Driver) {
          const wasd = ISO_UK_TKL_88_KEYS.filter(
            (k) => k.isAnalog && k.hidUsage !== null && ["W", "A", "S", "D"].includes(k.id),
          );
          const allAnalog = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && k.hidUsage !== null);
          if (presetId === "fps") {
            const fpsSpec: PerKeyRgbEffectSpec = {
              kind: "tacticalWasd",
              baseColor: { r: 255, g: 107, b: 43 },
              accentColor: { r: 34, g: 211, b: 238 },
              periodMs: 2400,
            };
            const fpsRgb = evaluatePerKeyRgb(PER_KEY_SPATIAL_DESCRIPTORS, fpsSpec, 0);
            rt.perKeyRgb = fpsRgb;
            rt.perKeyRgbSpec = fpsSpec;
            const wasdIndices = new Set(wasd.map((k) => k.physicalIndex));
            await runPresetDeviceStep(snap, rt, "preset-apex-fps", "FPS Sahnesi", async () => {
              await driver.applyLiveActuation(
                wasd.map((k) => ({ hidUsage: k.hidUsage ?? 0, tenthsMm: 4 })),
              );
              await driver.applyLiveRapidTrigger(
                wasd.map((k) => ({ hidUsage: k.hidUsage ?? 0, enabled: true, tenthsMm: 2 })),
              );
              apexTempRgbApplied = true;
              await driver.applyTemporaryRgb(toApexRgbUpdates(fpsRgb));
            });
            if (rt.workingBlob) {
              rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
                keyUpdates: wasd.map((k) => ({
                  physicalIndex: k.physicalIndex,
                  actuationTenthsMm: 4,
                  rtEnabled: true,
                  rtTenthsMm: 2,
                })),
              });
              rt.undoManager.recordChange("Sahne: FPS Rekabetçi", rt.workingBlob.slice());
            }
            rt.decodedKeys = rt.decodedKeys.map((k) =>
              wasdIndices.has(k.physicalIndex)
                ? { ...k, actuationTenthsMm: 4, rtEnabled: true, rtTenthsMm: 2 }
                : k,
            );
            rt.dirtyRam = true;
          } else if (presetId === "productivity") {
            const allIndices = new Set(allAnalog.map((k) => k.physicalIndex));
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-apex-prod",
              "Üretkenlik Sahnesi",
              async () => {
                await driver.applyLiveActuation(
                  allAnalog.slice(0, 68).map((k) => ({ hidUsage: k.hidUsage ?? 0, tenthsMm: 20 })),
                );
                await driver.applyLiveProtection(
                  allAnalog.slice(0, 68).map((k) => ({ hidUsage: k.hidUsage ?? 0, enabled: true })),
                );
              },
            );
            if (rt.workingBlob) {
              rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
                keyUpdates: allAnalog.slice(0, 68).map((k) => ({
                  physicalIndex: k.physicalIndex,
                  actuationTenthsMm: 20,
                  protectionEnabled: true,
                })),
              });
              rt.undoManager.recordChange("Sahne: Üretkenlik & Yazım", rt.workingBlob.slice());
            }
            rt.decodedKeys = rt.decodedKeys.map((k) =>
              allIndices.has(k.physicalIndex)
                ? { ...k, actuationTenthsMm: 20, protectionEnabled: true }
                : k,
            );
            rt.dirtyRam = true;
          } else {
            const silentSpec: PerKeyRgbEffectSpec = {
              kind: "static",
              baseColor: { r: 20, g: 30, b: 45 },
              periodMs: 2400,
            };
            const silentRgb = evaluatePerKeyRgb(PER_KEY_SPATIAL_DESCRIPTORS, silentSpec, 0);
            rt.perKeyRgb = silentRgb;
            rt.perKeyRgbSpec = silentSpec;
            const allIndices = new Set(allAnalog.map((k) => k.physicalIndex));
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-apex-silent",
              "Sessiz Gece Sahnesi",
              async () => {
                await driver.applyLiveActuation(
                  allAnalog.slice(0, 68).map((k) => ({ hidUsage: k.hidUsage ?? 0, tenthsMm: 20 })),
                );
                apexTempRgbApplied = true;
                await driver.applyTemporaryRgb(toApexRgbUpdates(silentRgb));
              },
            );
            if (rt.workingBlob) {
              rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
                keyUpdates: allAnalog.slice(0, 68).map((k) => ({
                  physicalIndex: k.physicalIndex,
                  actuationTenthsMm: 20,
                })),
              });
              rt.undoManager.recordChange("Sahne: Sessiz Gece", rt.workingBlob.slice());
            }
            rt.decodedKeys = rt.decodedKeys.map((k) =>
              allIndices.has(k.physicalIndex) ? { ...k, actuationTenthsMm: 20 } : k,
            );
            rt.dirtyRam = true;
          }
        } else if (
          (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") &&
          (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)
        ) {
          const shadow = rt.mouseShadow ?? defaultShadowFor(snap.logicalId, family);
          if (presetId === "fps") {
            const stages = shadow.dpiStages.length > 0 ? shadow.dpiStages : DEFAULT_AEROX3_STAGES;
            let highIdx = 0;
            let bestDpi = -1;
            for (let i = 0; i < stages.length; i++) {
              const s = stages[i];
              if (s && s.x >= bestDpi) {
                bestDpi = s.x;
                highIdx = i;
              }
            }
            const maxWl = driver.supportedWirelessRatesHz[0] ?? 1000;
            const maxWd = driver.supportedWiredRatesHz[0] ?? 1000;
            await runPresetDeviceStep(snap, rt, "preset-mouse-fps", "FPS Sahnesi", async () => {
              rt.mouseShadow = await driver.writeDpiStages(stages, highIdx);
              await driver.writePollingRate(maxWl, maxWd);
              rt.mouseShadow = {
                ...(rt.mouseShadow ?? shadow),
                pollingWirelessHz: maxWl,
                pollingWiredHz: maxWd,
              };
            });
          } else if (presetId === "productivity") {
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-mouse-prod",
              "Üretkenlik Sahnesi",
              async () => {
                await driver.writePollingRate(1000, 1000);
                rt.mouseShadow = {
                  ...shadow,
                  pollingWirelessHz: 1000,
                  pollingWiredHz: 1000,
                };
              },
            );
          } else {
            const dimZones: readonly [RgbColor, RgbColor, RgbColor] = [
              { r: 16, g: 24, b: 36 },
              { r: 16, g: 24, b: 36 },
              { r: 16, g: 24, b: 36 },
            ];
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-mouse-silent",
              "Sessiz Gece Sahnesi",
              async () => {
                if (driver.writeDimTimerSeconds) {
                  rt.mouseShadow = await driver.writeDimTimerSeconds(30);
                }
                rt.mouseShadow = await driver.writeZoneRgb(dimZones);
              },
            );
          }
        } else if (isSenseiRivalProFamily(family) && driver instanceof SenseiRivalProDriver) {
          if (presetId === "fps") {
            await runPresetDeviceStep(snap, rt, "preset-sr-fps", "8K FPS Sahnesi", async () => {
              rt.mouseShadow = await driver.applySuperSyncPreset("esports-8k");
            });
          } else if (presetId === "productivity") {
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-sr-prod",
              "Üretkenlik Sahnesi",
              async () => {
                await driver.applySuperSyncPreset("endurance-1k");
                rt.mouseShadow = await driver.writeScrollJump({ enabled: true, delayMs: 500 });
              },
            );
          } else {
            await runPresetDeviceStep(
              snap,
              rt,
              "preset-sr-silent",
              "Sessiz Gece Sahnesi",
              async () => {
                await driver.applySuperSyncPreset("endurance-1k");
                rt.mouseShadow = await driver.writeLedIndicatorMode(2);
              },
            );
          }
        } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
          const cur = rt.novaStatus ?? DEFAULT_NOVA_STATUS;
          if (presetId === "fps") {
            await driver.setEqPreset(2);
            await driver.setAncMode("anc");
            await driver.setWirelessSpeedMode("speed");
            rt.novaStatus = {
              ...cur,
              ancMode: "anc",
              eqBandsDb: [...(NOVA_EQ_PRESET_BANDS[2] ?? cur.eqBandsDb)],
            };
            rt.novaWirelessSpeedMode = "speed";
          } else if (presetId === "productivity") {
            const lvl = cur.transparencyLevel ?? 7;
            await driver.setEqPreset(0);
            await driver.setAncMode("transparency", lvl);
            await driver.setWirelessSpeedMode("range");
            rt.novaStatus = {
              ...cur,
              ancMode: "transparency",
              transparencyLevel: lvl,
              eqBandsDb: [...(NOVA_EQ_PRESET_BANDS[0] ?? cur.eqBandsDb)],
            };
            rt.novaWirelessSpeedMode = "range";
          } else {
            await driver.setAncMode("anc");
            await driver.setMicLedBrightness(0);
            rt.novaStatus = {
              ...cur,
              ancMode: "anc",
              micLedBrightness: 0,
            };
          }
        } else if (family === "mousemat-qck-prism" && driver instanceof QckPrismDriver) {
          const targetZones: readonly [RgbColor, RgbColor] =
            presetId === "fps"
              ? [
                  { r: 255, g: 82, b: 0 },
                  { r: 34, g: 211, b: 238 },
                ]
              : presetId === "productivity"
                ? [
                    { r: 245, g: 158, b: 11 },
                    { r: 100, g: 116, b: 139 },
                  ]
                : [
                    { r: 14, g: 26, b: 48 },
                    { r: 10, g: 18, b: 36 },
                  ];
          await runPresetDeviceStep(snap, rt, "preset-qck-rgb", "QcK Prism Sahnesi", async () => {
            rt.mouseShadow = await driver.writeTwoZoneRgb(targetZones);
            rt.qckPrismRgbZones = targetZones;
          });
        } else if (family === "controller-dualsense" && driver instanceof DualSenseDriver) {
          const patch: Partial<DualSenseOutputState> =
            presetId === "fps"
              ? {
                  leftTrigger: {
                    mode: "bow",
                    startPosition: 1,
                    endPosition: 7,
                    strength: 5,
                    snapForce: 7,
                  },
                  rightTrigger: {
                    mode: "weapon",
                    startPosition: 2,
                    endPosition: 6,
                    strength: 8,
                  },
                  lightbar: { r: 255, g: 81, b: 0 },
                  lightbarBrightness: 0,
                }
              : presetId === "productivity"
                ? {
                    leftTrigger: { mode: "off" },
                    rightTrigger: { mode: "off" },
                    lightbar: { r: 0, g: 229, b: 255 },
                    lightbarBrightness: 1,
                  }
                : {
                    leftTrigger: { mode: "off" },
                    rightTrigger: { mode: "off" },
                    lightbar: { r: 16, g: 24, b: 36 },
                    lightbarBrightness: 2,
                  };
          const merged = { ...rt.dualSenseOutput, ...patch };
          await driver.applyOutputState(merged).catch(() => undefined);
          rt.dualSenseOutput = merged;
          await driver.saveShadow(merged).catch(() => undefined);
        }
      }

      set({ activeScenePreset: presetId, activeLoadoutId: presetId });
      syncViewState(`Sahne ön ayarı RAM'e uygulandı: ${presetId}`);
    },

    setPrismTemplateId: (templateId) => set({ prismTemplateId: templateId }),

    setPrismPlacements: (placements) => set({ prismPlacements: [...placements] }),

    setPrismStreamingActive: (active) => set({ prismStreamingActive: active }),

    applySonarEqToDac: async (logicalId, bands10Db, presetName = "Sonar EQ") => {
      const driver = createDriverForSnapshot(logicalId);
      if (!(driver instanceof NovaProDriver || driver instanceof Arena9Driver)) {
        syncViewState(
          get().locale === "tr"
            ? "Bağlı Nova Pro veya Arena 9 DAC bulunamadı."
            : "No connected Nova Pro or Arena 9 DAC found.",
        );
        return;
      }
      const rt = getOrCreateLogicalRuntime(logicalId);
      const clamped = bands10Db.slice(0, 10).map((db) => {
        if (!Number.isFinite(db)) return 0;
        const c = Math.max(-10, Math.min(10, db));
        const q = Math.round(c * 2) / 2;
        return q === 0 ? 0 : q;
      });
      while (clamped.length < 10) clamped.push(0);
      await runSafeAction(
        async () => {
          await driver.setCustomEq(clamped);
          if (driver instanceof NovaProDriver) {
            rt.novaStatus = {
              ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS),
              eqPreset: 4,
              eqBandsDb: clamped,
            };
          } else {
            rt.arena9Status = {
              ...rt.arena9Status,
              eqPreset: 5,
              eqBandsDb: clamped,
            };
          }
        },
        get().locale === "tr"
          ? `${presetName} → DAC RAM'e uygulandı (0x33)`
          : `Applied ${presetName} → DAC RAM (0x33)`,
      );
    },

    applyAimDpiToMouse: async (logicalId, dpi) => {
      const driver = createDriverForSnapshot(logicalId);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) {
        syncViewState(
          get().locale === "tr"
            ? "Bağlı Aerox 3 veya Aerox 5 fare bulunamadı."
            : "No connected Aerox 3 or Aerox 5 mouse found.",
        );
        return;
      }
      const snap = logicalManager.getLogicalDevice(logicalId);
      const family = snap?.catalog?.family ?? "mouse-aerox3-gen2";
      const rt = getOrCreateLogicalRuntime(logicalId);
      const maxDpi = driver instanceof Aerox3Gen2Driver ? 26000 : 18000;
      const quantized = Math.max(100, Math.min(maxDpi, Math.round(dpi / 100) * 100));
      const baseShadow = rt.mouseShadow ?? defaultShadowFor(logicalId, family);
      const existingStages =
        baseShadow.dpiStages.length > 0
          ? baseShadow.dpiStages
          : driver instanceof Aerox3Gen2Driver
            ? DEFAULT_AEROX3_STAGES
            : DEFAULT_AEROX5_STAGES;
      const activeIdx = Math.max(0, Math.min(existingStages.length - 1, baseShadow.activeDpiIndex));
      const nextStages = existingStages.map((s, idx) =>
        idx === activeIdx ? { x: quantized, y: quantized, lod: s.lod } : s,
      );
      const res = await runQueueableAction(rt, "mouse-dpi", `Aim CPI ${quantized}`, async () => {
        rt.mouseShadow = await driver.writeDpiStages(nextStages, activeIdx);
      });
      if (res === "ok") {
        syncViewState(
          get().locale === "tr"
            ? `${snap?.displayName ?? "Fare"} → ${quantized} CPI (RAM) uygulandı`
            : `Applied ${quantized} CPI (RAM) to ${snap?.displayName ?? "Mouse"}`,
        );
      }
    },

    pushPrismSpatialFrame: async (colors) => {
      if (prismPushInFlight) return;
      prismPushInFlight = true;
      try {
        const policy = get().streamingPolicy;
        const entries: [string, RgbColorRecord][] =
          colors instanceof Map
            ? Array.from(colors.entries())
            : Object.entries(colors as Readonly<Record<string, RgbColorRecord>>);
        for (const [logicalId, rawColor] of entries) {
          if (!rawColor) continue;
          const color: RgbColor = {
            r: Math.max(0, Math.min(255, Math.round(rawColor.r))),
            g: Math.max(0, Math.min(255, Math.round(rawColor.g))),
            b: Math.max(0, Math.min(255, Math.round(rawColor.b))),
          };
          const snap = logicalManager.getLogicalDevice(logicalId);
          const driver = createDriverForSnapshot(logicalId);
          const rt = getOrCreateLogicalRuntime(logicalId);
          if (!snap || !driver) continue;
          if (
            policy !== "singleFrame" &&
            (computePauseForBattery(policy, rt.battery) ||
              rt.battery?.connectionState === "connected_sleeping")
          ) {
            continue;
          }
          if (driver instanceof ApexProGen3Driver) {
            const perKeyMap: Record<string, RgbColor> = {};
            for (const k of ISO_UK_TKL_88_KEYS) {
              if (k.hidUsage !== null) {
                perKeyMap[k.id] = color;
              }
            }
            rt.perKeyRgb = perKeyMap;
            apexTempRgbApplied = true;
            await driver.applyTemporaryRgb(toApexRgbUpdates(perKeyMap)).catch(() => undefined);
          } else if (driver instanceof Aerox3Gen2Driver) {
            const nextShadow = await driver.writeZoneRgb([color, color, color]).catch(() => null);
            if (nextShadow) rt.mouseShadow = nextShadow;
          } else if (driver instanceof Aerox5Driver && rt.mouseShadow?.firstWriteConfirmed) {
            const nextShadow = await driver.writeZoneRgb([color, color, color]).catch(() => null);
            if (nextShadow) rt.mouseShadow = nextShadow;
          } else if (driver instanceof QckPrismDriver) {
            const nextShadow = await driver.writeTwoZoneRgb([color, color]).catch(() => null);
            rt.qckPrismRgbZones = [color, color];
            if (nextShadow) rt.mouseShadow = nextShadow;
          } else if (driver instanceof Arena9Driver) {
            await driver.writeFourZoneRgb([color, color, color, color]).catch(() => undefined);
            rt.arena9RgbZones = [color, color, color, color];
          } else if (driver instanceof DualSenseDriver) {
            const merged = { ...rt.dualSenseOutput, lightbar: color };
            await driver.applyOutputState(merged).catch(() => undefined);
            rt.dualSenseOutput = merged;
          }
        }
        syncViewState();
      } finally {
        prismPushInFlight = false;
      }
    },

    saveCustomQuickSetLoadout: async (loadout) => {
      const validated = validateQuickSetLoadoutRecord({
        ...loadout,
        builtIn: false,
        updatedAtUtc: new Date().toISOString(),
      });
      await localStore.putQuickSetLoadout(validated);
      await localStore
        .appendAuditEntry({
          category: "quickset_loadout",
          severity: "info",
          summary: `Saved QuickSet loadout "${validated.name}" (${validated.id})`,
        })
        .catch(() => undefined);
      const all = await localStore.listQuickSetLoadouts();
      set({ customLoadouts: all.filter((item) => !item.builtIn) });
      syncViewState(
        get().locale === "tr"
          ? `QuickSet profili kaydedildi: ${validated.name}`
          : `Saved QuickSet loadout: ${validated.name}`,
      );
      return validated;
    },

    deleteCustomQuickSetLoadout: async (loadoutId) => {
      await localStore.deleteQuickSetLoadout(loadoutId);
      const all = await localStore.listQuickSetLoadouts();
      set((prev) => ({
        customLoadouts: all.filter((item) => !item.builtIn),
        activeLoadoutId: prev.activeLoadoutId === loadoutId ? null : prev.activeLoadoutId,
      }));
      syncViewState(
        get().locale === "tr" ? "QuickSet profili silindi." : "QuickSet loadout deleted.",
      );
    },

    importQuickSetLoadoutsJson: async (rawJsonOrLoadouts) => {
      const parsed =
        typeof rawJsonOrLoadouts === "string"
          ? parseQuickSetLoadoutsJson(rawJsonOrLoadouts)
          : rawJsonOrLoadouts.map((item, idx) =>
              validateQuickSetLoadoutRecord(item, `loadouts[${idx}]`),
            );
      const saved: QuickSetLoadoutRecord[] = [];
      for (const item of parsed) {
        if (item.builtIn || isBuiltInQuickSetLoadoutId(item.id)) continue;
        const put = await localStore.putQuickSetLoadout({ ...item, builtIn: false });
        saved.push(put);
      }
      const all = await localStore.listQuickSetLoadouts();
      set({ customLoadouts: all.filter((item) => !item.builtIn) });
      syncViewState(
        get().locale === "tr"
          ? `${saved.length} QuickSet profili içe aktarıldı.`
          : `Imported ${saved.length} QuickSet loadout(s).`,
      );
      return saved;
    },

    exportQuickSetLoadoutsJson: () => serializeQuickSetLoadoutsJson(get().customLoadouts),

    applyQuickSetLoadout: async (loadoutOrId) => {
      const loadout =
        typeof loadoutOrId === "string"
          ? ([...BUILTIN_QUICKSET_LOADOUTS, ...get().customLoadouts].find(
              (l) => l.id === loadoutOrId,
            ) ?? null)
          : loadoutOrId;
      if (!loadout) return;

      if (isBuiltInQuickSetLoadoutId(loadout.id)) {
        await get().applyScenePreset(loadout.id);
        return;
      }

      const eqCatalog =
        loadout.dacEqPresetId !== null ? await loadGgFactoryEqCatalog().catch(() => []) : [];
      const matchedEq =
        loadout.dacEqPresetId !== null
          ? (eqCatalog.find(
              (p) =>
                p.id === loadout.dacEqPresetId ||
                p.name.toLowerCase() === loadout.dacEqPresetId?.toLowerCase(),
            ) ?? null)
          : null;
      const fittedEqBands = matchedEq ? fitBiquadPresetTo10BandDac(matchedEq) : null;

      const oledGlyphMap =
        loadout.oledBadgeText !== null
          ? await loadUnifontGlyphMap().catch(() => undefined)
          : undefined;
      const renderBadge128x40 =
        loadout.oledBadgeText !== null ? renderQuickSetBadgeOledWidget128x40 : null;
      const renderBadge128x64 =
        loadout.oledBadgeText !== null ? renderQuickSetBadgeOledWidget128x64 : null;

      const connectedCount = logicalManager.listLogicalDevices().length;

      for (const snap of logicalManager.listLogicalDevices()) {
        const driver = createDriverForSnapshot(snap.logicalId);
        const rt = getOrCreateLogicalRuntime(snap.logicalId);
        const family = snap.catalog?.family;
        if (!driver || !family) continue;

        if (family === "keyboard-apex-pro-gen3" && driver instanceof ApexProGen3Driver) {
          if (loadout.apexSlot !== null) {
            await driver.activateSlot(loadout.apexSlot).catch(() => undefined);
            rt.activeSlot = loadout.apexSlot;
          }
          if (loadout.apexActuationTenthsMm !== null) {
            const wasd = ISO_UK_TKL_88_KEYS.filter(
              (k) => k.isAnalog && k.hidUsage !== null && ["W", "A", "S", "D"].includes(k.id),
            );
            const wasdIndices = new Set(wasd.map((k) => k.physicalIndex));
            await driver
              .applyLiveActuation(
                wasd.map((k) => ({
                  hidUsage: k.hidUsage ?? 0,
                  tenthsMm: loadout.apexActuationTenthsMm ?? 20,
                })),
              )
              .catch(() => undefined);
            if (rt.workingBlob) {
              rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
                keyUpdates: wasd.map((k) => ({
                  physicalIndex: k.physicalIndex,
                  actuationTenthsMm: loadout.apexActuationTenthsMm ?? 20,
                })),
              });
              rt.undoManager.recordChange(`QuickSet: ${loadout.name}`, rt.workingBlob.slice());
            }
            rt.decodedKeys = rt.decodedKeys.map((k) =>
              wasdIndices.has(k.physicalIndex)
                ? { ...k, actuationTenthsMm: loadout.apexActuationTenthsMm ?? 20 }
                : k,
            );
            rt.dirtyRam = true;
          }
          if (loadout.apexRapidTap !== null) {
            await driver
              .applyLiveRapidTap(loadout.apexRapidTap, rt.rapidTapPairs)
              .catch(() => undefined);
            rt.rapidTapEnabled = loadout.apexRapidTap;
          }
          if (loadout.oledBadgeText !== null && renderBadge128x40) {
            const buf = renderBadge128x40({
              loadoutName: loadout.oledBadgeText,
              deviceCount: connectedCount,
              active: true,
              ...(oledGlyphMap ? { glyphMap: oledGlyphMap } : {}),
            });
            const packed = buf.packVerticalPages640();
            rt.oledBitmap640 = packed;
            await driver.drawTemporaryOled(packed).catch(() => undefined);
          }
        } else if (
          (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") &&
          (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)
        ) {
          if (loadout.mouseDpi !== null) {
            await get().applyAimDpiToMouse(snap.logicalId, loadout.mouseDpi);
          }
          const pollingHz = loadout.mousePollingHz;
          if (
            pollingHz !== null &&
            (driver.supportedWirelessRatesHz as readonly number[]).includes(pollingHz)
          ) {
            await driver.writePollingRate(pollingHz, 1000).catch(() => undefined);
          }
        } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
          if (fittedEqBands) {
            await driver.setCustomEq(fittedEqBands).catch(() => undefined);
            rt.novaStatus = {
              ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS),
              eqPreset: 4,
              eqBandsDb: fittedEqBands,
            };
          }
          if (loadout.oledBadgeText !== null && renderBadge128x64) {
            const oled = renderBadge128x64({
              loadoutName: loadout.oledBadgeText,
              deviceCount: connectedCount,
              active: true,
              ...(oledGlyphMap ? { glyphMap: oledGlyphMap } : {}),
            });
            await driver.drawBaseStationOled(oled).catch(() => undefined);
          }
        } else if (family === "audio-arena-9" && driver instanceof Arena9Driver) {
          if (fittedEqBands) {
            await driver.setCustomEq(fittedEqBands).catch(() => undefined);
            rt.arena9Status = {
              ...rt.arena9Status,
              eqPreset: 5,
              eqBandsDb: fittedEqBands,
            };
          }
        }
      }

      if (loadout.prismTemplateId !== null && isPrismTemplateId(loadout.prismTemplateId)) {
        set({ prismTemplateId: loadout.prismTemplateId });
        const cards = buildDeviceCards();
        const placements =
          get().prismPlacements.length > 0
            ? get().prismPlacements
            : buildDefaultDeskPlacements(cards);
        const frame = evaluatePrismDeskPlacements(loadout.prismTemplateId, placements, 0, {
          r: 255,
          g: 81,
          b: 0,
        });
        await get().pushPrismSpatialFrame(frame);
      }

      set({
        activeScenePreset: null,
        activeLoadoutId: loadout.id,
      });
      syncViewState(
        get().locale === "tr"
          ? `QuickSet profili RAM'e uygulandı: ${loadout.name}`
          : `Applied QuickSet loadout to RAM: ${loadout.name}`,
      );
    },

    initStorageAndReconnect: async () => {
      await requestPersistentStorage();
      const loadedLoadouts = await localStore.listQuickSetLoadouts().catch(() => []);
      const loadedBattery = await localStore.listBatterySamples(undefined, 180).catch(() => []);
      set({
        customLoadouts: loadedLoadouts.filter((item) => !item.builtIn),
        batteryHistory: loadedBattery,
      });
      if (typeof document !== "undefined" && !visibilityHandler) {
        visibilityHandler = () => {
          void syncStreamingState();
        };
        document.addEventListener("visibilitychange", visibilityHandler);
      }
      if (typeof window !== "undefined" && !pointerActivityHandler) {
        pointerActivityHandler = () => {
          lastPointerMoveMs = Date.now();
        };
        window.addEventListener("pointermove", pointerActivityHandler, { passive: true });
      }
      if (isWebHidSupported() && !hotplugUnsubscribe) {
        hotplugUnsubscribe = subscribeWebHidHotplug({
          onConnect: (hidDevice) => {
            void handleHotplugConnect(hidDevice).catch((err: unknown) => {
              syncViewState(formatActionError(err, get().locale));
            });
          },
          onDisconnect: (hidDevice) => {
            void handleHotplugDisconnect(hidDevice).catch((err: unknown) => {
              syncViewState(formatActionError(err, get().locale));
            });
          },
        });
      }
      const mocks =
        typeof window !== "undefined" ? window.__WEBGG_E2E_MOCKS__?.getTransports() : undefined;
      if (mocks && mocks.length > 0) {
        for (const t of mocks) {
          await ingestTransport(t);
        }
        return;
      }
      await get().scanGrantedDevices();
      if (heartbeatTimer === null) {
        heartbeatTimer = setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState !== "visible") {
            return;
          }
          if (heartbeatInFlight) {
            return;
          }
          heartbeatInFlight = true;
          void (async () => {
            try {
              const nowMs = Date.now();
              for (const snap of logicalManager.listLogicalDevices()) {
                if (snap.activeMode === "wireless" || snap.activeMode === "baseStation") {
                  // Protect 1000–4000 Hz wireless gaming mice from periodic 0xFFC0 radio interrupts:
                  // skip 0xD2 polling if 0xFFC1 async push is active, while mouse is moving (<3s idle),
                  // or more frequently than once per 60s.
                  if (snap.catalog?.category === "mouse") {
                    if (asyncChannels.has(snap.catalog.family)) {
                      continue;
                    }
                    if (nowMs - lastPointerMoveMs < MOUSE_IDLE_BEFORE_POLL_MS) {
                      continue;
                    }
                    const prevPoll = lastMouseBatteryPollMs.get(snap.logicalId) ?? 0;
                    if (nowMs - prevPoll < MOUSE_FALLBACK_POLL_INTERVAL_MS) {
                      continue;
                    }
                    lastMouseBatteryPollMs.set(snap.logicalId, nowMs);
                  }
                  await refreshBatteryAndConnection(snap.logicalId);
                }
              }
            } finally {
              heartbeatInFlight = false;
            }
          })();
        }, 10_000);
      }
    },

    connectControlDevices: async () => {
      try {
        const hidDevices = await requestSupportedControlDevices();
        for (const hid of hidDevices) {
          await ingestHidDevice(hid);
        }
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    connectDualSense: async () => {
      try {
        const hidDevices = await requestSonyDualSenseDevice();
        for (const hid of hidDevices) {
          await ingestHidDevice(hid);
        }
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    connectAsyncChannel: async () => {
      try {
        const hidDevices = await requestSteelSeriesDevice("asyncEvent");
        for (const hid of hidDevices) {
          await ingestHidDevice(hid);
        }
        syncViewState("0xFFC1 Olay Akışı bağlandı");
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    connectNovaSyncChannel: async () => {
      try {
        const hidDevices = await requestSteelSeriesDevice("novaSync");
        for (const hid of hidDevices) {
          await ingestHidDevice(hid);
        }
        syncViewState("Nova Pro 0xFF00 Sync bağlandı");
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    scanGrantedDevices: async () => {
      try {
        const mocks =
          typeof window !== "undefined" ? window.__WEBGG_E2E_MOCKS__?.getTransports() : undefined;
        if (mocks && mocks.length > 0) {
          for (const t of mocks) {
            await ingestTransport(t);
          }
          return;
        }
        const hidDevices = await getGrantedSupportedDevices();
        for (const hid of hidDevices) {
          await ingestHidDevice(hid);
        }
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    attachCustomTransport: async (transport) => {
      if (transport instanceof WebHidTransport) {
        await ingestHidDevice(transport.rawDevice);
        return;
      }
      await ingestTransport(transport);
    },

    authorizeSiblingPid: async () => {
      const prompt = get().pendingSiblingPrompt;
      if (!prompt) return;
      const hidDevices = await requestSteelSeriesDevice("control", prompt.siblingPid);
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
      }
      const snap = logicalManager.getLogicalDevice(prompt.family);
      if (snap) {
        set({ pendingSiblingPrompt: null, focusedLogicalId: prompt.family });
        syncViewState();
      } else if (hidDevices.length > 0) {
        set({ pendingSiblingPrompt: null });
      }
    },

    authorizeSiblingForLogicalDevice: async (logicalId) => {
      const snap = logicalManager.getLogicalDevice(logicalId);
      if (!snap) return;
      const siblingSummary = snap.activeTransport.getSummary();
      const sibling = resolveSiblingModePid(siblingSummary.productId, siblingSummary.productName);
      if (!sibling) return;
      const hidDevices = await requestSteelSeriesDevice("control", sibling.siblingPid);
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
      }
      const updated = logicalManager.getLogicalDevice(logicalId);
      if (updated?.availableModes.includes(sibling.siblingMode)) {
        if (updated.activeMode !== sibling.siblingMode) {
          logicalManager.selectTransportMode(logicalId, sibling.siblingMode);
          await refreshDeviceState(logicalId);
        } else {
          syncViewState();
        }
      }
    },

    dismissSiblingPrompt: () => set({ pendingSiblingPrompt: null }),

    selectTransportMode: async (logicalId, mode) => {
      logicalManager.selectTransportMode(logicalId, mode);
      await refreshDeviceState(logicalId);
    },

    openFocus: async (logicalId) => {
      if (lastFocusedLogicalId && lastFocusedLogicalId !== logicalId) {
        stopAllStreamSchedulers();
        set({ streamingActive: false });
      }
      lastFocusedLogicalId = logicalId;
      runWithViewTransition(() => {
        set({ focusedLogicalId: logicalId });
        syncViewState();
      });
      await refreshDeviceState(logicalId);
    },

    closeFocus: () => {
      lastFocusedLogicalId = null;
      runWithViewTransition(() => {
        set({ focusedLogicalId: null, drawerOpen: false });
      });
      void syncStreamingState();
    },

    openDrawer: async (open) => {
      const logs = open ? await localStore.listAuditEntries(200) : get().auditLogs;
      set({ drawerOpen: open, auditLogs: logs });
    },

    setSelectedKeys: (ids) => {
      set({ selectedKeyIds: ids });
      syncViewState();
    },

    changeApexSlot: async (slot) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.activateSlot(slot);
      rt.activeSlot = slot;
      await refreshDeviceState(id);
    },

    updateApexActuation: async (tenthsMm) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const descriptors = ISO_UK_TKL_88_KEYS.filter(
        (k) => k.isAnalog && selected.includes(k.id) && k.hidUsage !== null,
      );
      const liveUpdates = descriptors.map((d) => ({
        hidUsage: d.hidUsage ?? 0,
        tenthsMm,
      }));

      const res = await runQueueableAction(
        rt,
        "apex-act",
        `Actuation ${(tenthsMm / 10).toFixed(1)}mm`,
        () => driver.applyLiveActuation(liveUpdates),
      );
      if (res === "error") return;

      const blob = await ensureApexWorkingBlob(driver, rt);
      if (blob) {
        const nextBlob = patchSchema19Profile(blob, {
          keyUpdates: descriptors.map((d) => ({
            physicalIndex: d.physicalIndex,
            actuationTenthsMm: tenthsMm,
          })),
        });
        rt.workingBlob = nextBlob;
        rt.undoManager.recordChange(
          `Actuation ${(tenthsMm / 10).toFixed(1)} mm (${descriptors.length} tuş)`,
          nextBlob.slice(),
        );
      }
      rt.decodedKeys = rt.decodedKeys.map((k) =>
        descriptors.some((d) => d.physicalIndex === k.physicalIndex)
          ? { ...k, actuationTenthsMm: tenthsMm }
          : k,
      );
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexRapidTrigger: async (enabled, tenthsMm) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const descriptors = ISO_UK_TKL_88_KEYS.filter(
        (k) => k.isAnalog && selected.includes(k.id) && k.hidUsage !== null,
      );
      const updates = descriptors.map((d) => ({
        hidUsage: d.hidUsage ?? 0,
        enabled,
        tenthsMm,
      }));
      const res = await runQueueableAction(
        rt,
        "apex-rt",
        `Rapid Trigger ${enabled ? "ON" : "OFF"}`,
        () => driver.applyLiveRapidTrigger(updates),
      );
      if (res === "error") return;
      const blob = await ensureApexWorkingBlob(driver, rt);
      if (blob) {
        rt.workingBlob = patchSchema19Profile(blob, {
          keyUpdates: descriptors.map((d) => ({
            physicalIndex: d.physicalIndex,
            rtEnabled: enabled,
            rtTenthsMm: tenthsMm,
          })),
        });
        rt.undoManager.recordChange(
          `Rapid Trigger ${enabled ? "ON" : "OFF"}`,
          rt.workingBlob.slice(),
        );
      }
      rt.decodedKeys = rt.decodedKeys.map((k) =>
        descriptors.some((d) => d.physicalIndex === k.physicalIndex)
          ? { ...k, rtEnabled: enabled, rtTenthsMm: tenthsMm }
          : k,
      );
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexProtection: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const descriptors = ISO_UK_TKL_88_KEYS.filter(
        (k) => k.isAnalog && selected.includes(k.id) && k.hidUsage !== null,
      );
      const updates = descriptors.map((d) => ({ hidUsage: d.hidUsage ?? 0, enabled }));
      const res = await runQueueableAction(
        rt,
        "apex-prot",
        `Protection ${enabled ? "ON" : "OFF"}`,
        () => driver.applyLiveProtection(updates),
      );
      if (res === "error") return;
      const blob = await ensureApexWorkingBlob(driver, rt);
      if (blob) {
        rt.workingBlob = patchSchema19Profile(blob, {
          keyUpdates: descriptors.map((d) => ({
            physicalIndex: d.physicalIndex,
            protectionEnabled: enabled,
          })),
        });
        rt.undoManager.recordChange(`Protection ${enabled ? "ON" : "OFF"}`, rt.workingBlob.slice());
      }
      rt.decodedKeys = rt.decodedKeys.map((k) =>
        descriptors.some((d) => d.physicalIndex === k.physicalIndex)
          ? { ...k, protectionEnabled: enabled }
          : k,
      );
      rt.dirtyRam = true;
      syncViewState();
    },

    toggleApexRapidTap: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const pairs = rt.rapidTapPairs.length > 0 ? rt.rapidTapPairs : DEFAULT_RAPID_TAP_PAIRS;
      const res = await runQueueableAction(
        rt,
        "apex-socd",
        `Rapid Tap ${enabled ? "ON" : "OFF"}`,
        () => driver.applyLiveRapidTap(enabled, pairs),
      );
      if (res === "error") return;
      rt.rapidTapEnabled = enabled;
      const blob = await ensureApexWorkingBlob(driver, rt);
      if (blob) {
        rt.workingBlob = patchSchema19Profile(blob, { rapidTap: { enabled, pairs } });
        rt.undoManager.recordChange(`Rapid Tap ${enabled ? "ON" : "OFF"}`, rt.workingBlob.slice());
      }
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexDualActuation: async (patch) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const descriptors = ISO_UK_TKL_88_KEYS.filter(
        (k) => k.isAnalog && selected.includes(k.id) && k.hidUsage !== null,
      );
      const allowedIndices = new Set<number>();
      let currentCount = rt.decodedKeys.filter((k) => Boolean(k.dualActuationEnabled)).length;
      for (const d of descriptors) {
        const wasOn = Boolean(rt.decodedKeys[d.physicalIndex]?.dualActuationEnabled);
        if (patch.enabled && !wasOn) {
          if (currentCount >= 8) continue;
          currentCount += 1;
        } else if (!patch.enabled && wasOn) {
          currentCount -= 1;
        }
        allowedIndices.add(d.physicalIndex);
      }
      const effectiveDescriptors = descriptors.filter((d) => allowedIndices.has(d.physicalIndex));
      const res = await runQueueableAction(
        rt,
        "apex-dual",
        `2-in-1 ${(patch.secondaryTenthsMm / 10).toFixed(1)}mm`,
        async () => {
          if (
            effectiveDescriptors.length > 0 &&
            patch.enabled &&
            driver.applyLiveSecondaryActuation
          ) {
            const secUpdates = effectiveDescriptors.map((d) => ({
              hidUsage: d.hidUsage ?? 0,
              tenthsMm: patch.secondaryTenthsMm,
            }));
            await driver.applyLiveSecondaryActuation(secUpdates);
          }
        },
      );
      if (res === "error") return;
      if (rt.workingBlob && effectiveDescriptors.length > 0) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
          keyUpdates: effectiveDescriptors.map((d) => ({
            physicalIndex: d.physicalIndex,
            dualActuationEnabled: patch.enabled,
            secondaryActuationTenthsMm: patch.secondaryTenthsMm,
            dualConsumeFirst: patch.consumeFirst,
            secondaryAction: patch.secondaryAction,
          })),
        });
        rt.undoManager.recordChange(
          `2-in-1 Dual Actuation ${patch.enabled ? "ON" : "OFF"}`,
          rt.workingBlob.slice(),
        );
      }
      rt.decodedKeys = rt.decodedKeys.map((k) =>
        allowedIndices.has(k.physicalIndex)
          ? {
              ...k,
              dualActuationEnabled: patch.enabled,
              secondaryActuationTenthsMm: patch.secondaryTenthsMm,
              dualConsumeFirst: patch.consumeFirst,
              secondaryAction: { physicalIndex: k.physicalIndex, ...patch.secondaryAction },
            }
          : k,
      );
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexRapidTapPairs: async (enabled, pairs) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const res = await runQueueableAction(rt, "apex-socd", `SOCD (${pairs.length} pairs)`, () =>
        driver.applyLiveRapidTap(enabled, pairs),
      );
      if (res === "error") return;
      rt.rapidTapEnabled = enabled;
      rt.rapidTapPairs = [...pairs];
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
          rapidTap: { enabled, pairs },
        });
        rt.undoManager.recordChange(`Rapid Tap (${pairs.length} çift)`, rt.workingBlob.slice());
      }
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexProtectionDetails: async (sensitivity, durationMs) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const descriptors = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && selected.includes(k.id));
      const indices = new Set(descriptors.map((d) => d.physicalIndex));
      rt.protectionDurationMs = durationMs;
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
          protectionDurationMs: durationMs,
          keyUpdates: descriptors.map((d) => ({
            physicalIndex: d.physicalIndex,
            protectionSensitivity: sensitivity,
          })),
        });
        rt.undoManager.recordChange(
          `Protection (${sensitivity}, ${durationMs}ms)`,
          rt.workingBlob.slice(),
        );
      }
      rt.decodedKeys = rt.decodedKeys.map((k) =>
        indices.has(k.physicalIndex) ? { ...k, protectionSensitivity: sensitivity } : k,
      );
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexKeyBinding: async (layer, fnCode, param0) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const selected = get().selectedKeyIds;
      const targetKeys =
        selected.length > 0
          ? ISO_UK_TKL_88_KEYS.filter((k) => selected.includes(k.id))
          : ISO_UK_TKL_88_KEYS[0]
            ? [ISO_UK_TKL_88_KEYS[0]]
            : [];
      if (targetKeys.length === 0) return;

      const existingList = layer === "primary" ? rt.primaryBindings : rt.fnMetaBindings;
      const updatedEntries: Schema19KeyBindingEntry[] = [];
      let protectedCount = 0;

      for (const k of targetKeys) {
        if (existingList.find((b) => b.physicalIndex === k.physicalIndex)?.fnCode === 0x71) {
          protectedCount += 1;
          continue;
        }
        updatedEntries.push({
          physicalIndex: k.physicalIndex,
          fnCode,
          param0,
          extraBytes: [0, 0, 0],
        });
      }

      if (updatedEntries.length === 0) {
        syncViewState("0x71 makro bölgesi korundu");
        return;
      }

      const updatedIndices = new Set(updatedEntries.map((e) => e.physicalIndex));
      if (layer === "primary") {
        rt.primaryBindings = [
          ...rt.primaryBindings.filter((b) => !updatedIndices.has(b.physicalIndex)),
          ...updatedEntries,
        ];
      } else {
        rt.fnMetaBindings = [
          ...rt.fnMetaBindings.filter((b) => !updatedIndices.has(b.physicalIndex)),
          ...updatedEntries,
        ];
      }

      const driver = createDriverForSnapshot(id);
      const blob =
        rt.workingBlob ??
        (driver instanceof ApexProGen3Driver ? await ensureApexWorkingBlob(driver, rt) : null);
      if (blob) {
        rt.workingBlob = patchSchema19Profile(
          blob,
          layer === "primary"
            ? { primaryBindings: updatedEntries }
            : { fnMetaBindings: updatedEntries },
        );
        rt.undoManager.recordChange(
          `Keybind ${updatedEntries.length} tuş (${layer})`,
          rt.workingBlob.slice(),
        );
      }
      rt.dirtyRam = true;
      syncViewState(
        protectedCount > 0
          ? `${updatedEntries.length} tuş atandı (${protectedCount} adet 0x71 makro bölgesi korundu)`
          : undefined,
      );
    },

    updateApexPollingByte: async (pollingByte) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      rt.pollingByte = pollingByte;
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, { pollingByte });
        rt.undoManager.recordChange(
          `Polling byte 0x${pollingByte.toString(16)}`,
          rt.workingBlob.slice(),
        );
      }
      rt.dirtyRam = true;
      syncViewState();
    },

    updateApexPerKeyRgb: async (rgbMap, spec) => {
      const id = get().focusedLogicalId ?? "keyboard-apex-pro-gen3";
      const rt = getOrCreateLogicalRuntime(id);
      rt.perKeyRgb = { ...rgbMap };
      rt.perKeyRgbSpec = spec;
      const driver = createDriverForSnapshot(id);
      const state = get();
      if (driver instanceof ApexProGen3Driver) {
        apexTempRgbApplied = true;
        await driver.applyTemporaryRgb(toApexRgbUpdates(rgbMap)).catch((err: unknown) => {
          syncViewState(formatActionError(err, get().locale));
        });
      }
      syncViewState();
      if (state.streamingActive && state.streamingPolicy !== "singleFrame") {
        stopAllStreamSchedulers();
        await syncStreamingState();
      }
    },

    releaseApexTemporaryRgb: async () => {
      const id = get().focusedLogicalId ?? "keyboard-apex-pro-gen3";
      stopAllStreamSchedulers();
      prismPushInFlight = false;
      apexTempRgbApplied = false;
      set({ streamingActive: false });
      const driver = createDriverForSnapshot(id);
      if (driver instanceof ApexProGen3Driver) {
        await driver.releaseTemporaryRgb().catch(() => undefined);
      }
      syncViewState("Per-Key RGB donanıma bırakıldı (0x62 / 0x22)");
    },

    updateApexOled: (bitmap640) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      rt.oledBitmap640 = bitmap640.slice();
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, { oledBitmap640: bitmap640 });
      }
      rt.dirtyRam = true;
      syncViewState();
    },

    sendTemporaryOled: async (bitmap640) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      await runSafeAction(() => driver.drawTemporaryOled(bitmap640), "OLED önizleme gönderildi");
    },

    restoreApexOled: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      await runSafeAction(() => driver.restoreOled(), "OLED varsayılana döndü");
    },

    revertApexRam: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.activateSlot(rt.activeSlot);
        await refreshDeviceState(id);
      });
    },

    commitApexFlash: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const blob = await ensureApexWorkingBlob(driver, rt);
      if (!blob) {
        syncViewState(
          get().locale === "tr"
            ? "Slot profili okunamadı; Flash yazılamadı."
            : "Failed to read slot profile; Flash write aborted.",
        );
        return;
      }
      await runSafeAction(async () => {
        await driver.commitSlotFlash(rt.activeSlot, blob);
        rt.baselineBlob = blob.slice();
        rt.dirtyRam = false;
      }, `Slot ${rt.activeSlot} Flash kaydedildi`);
    },

    undoTimeline: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const prev = rt.undoManager.undo();
      if (!prev) return;
      rt.workingBlob = prev.snapshot.slice();
      try {
        const decoded = decodeSchema19Profile(rt.workingBlob);
        rt.decodedKeys = decoded.keys;
        rt.pollingByte = decoded.pollingByte;
        rt.protectionDurationMs = decoded.protectionDurationMs ?? 120;
        rt.primaryBindings = decoded.primaryBindings ?? [];
        rt.fnMetaBindings = decoded.fnMetaBindings ?? [];
        rt.oledBitmap640 = decoded.oledBitmap640.slice();
        rt.rapidTapEnabled = decoded.rapidTapEnabled;
        rt.rapidTapPairs =
          decoded.rapidTapPairs.length > 0 ? decoded.rapidTapPairs : DEFAULT_RAPID_TAP_PAIRS;
      } catch {
        // Ignore if snapshot is partial
      }
      const driver = createDriverForSnapshot(id);
      if (driver instanceof ApexProGen3Driver) {
        const descriptors = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && k.hidUsage !== null);
        const curDiff = rt.baselineBlob
          ? diffSchema19Profiles(rt.baselineBlob, rt.workingBlob)
          : null;
        rt.dirtyRam = Boolean(curDiff?.hasAnyChange);
        await runQueueableAction(rt, "apex-undo", `Geri Al: ${prev.label}`, () =>
          pushDecodedApexStateToRam(driver, rt, descriptors),
        );
      }
      syncViewState(`Geri alındı: ${prev.label}`);
    },

    exportFocusedJson: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const snap = logicalManager.getLogicalDevice(id);
      const rt = getOrCreateLogicalRuntime(id);
      if (rt.workingBlob) {
        const json = await exportSchema19BackupJson(rt.activeSlot, rt.workingBlob);
        set({ exportedJson: json });
      } else if (
        (rt.mouseShadow || snap?.catalog?.family === "mousemat-qck-prism") &&
        snap?.catalog
      ) {
        const shadow = rt.mouseShadow ?? defaultShadowFor(id, snap.catalog.family);
        const json = await exportShadowBackupJson(snap.catalog.family, shadow);
        set({ exportedJson: json });
      } else if (snap?.catalog?.family === "controller-dualsense") {
        const driver = createDriverForSnapshot(id);
        const shadow =
          (driver instanceof DualSenseDriver
            ? ((await driver.readShadow().catch(() => null)) ??
              (await driver.saveShadow(rt.dualSenseOutput)))
            : null) ?? defaultShadowFor(id, "controller-dualsense");
        const json = await exportShadowBackupJson("controller-dualsense", shadow);
        set({ exportedJson: json });
      }
    },

    previewIncomingJsonDiff: async (jsonText) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      try {
        const parsed = await parseAndVerifyBackupJson(jsonText);
        if (parsed.kind === "schema19") {
          const driver = createDriverForSnapshot(id);
          const blob =
            rt.workingBlob ??
            (driver instanceof ApexProGen3Driver ? await ensureApexWorkingBlob(driver, rt) : null);
          if (blob) {
            const diff = diffSchema19Profiles(blob, parsed.blob);
            set({ parsedIncoming: parsed, schemaDiff: diff });
            return;
          }
        }
        set({ parsedIncoming: parsed, schemaDiff: null });
      } catch (err: unknown) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    applyDiffToRam: async () => {
      const id = get().focusedLogicalId;
      const parsed = get().parsedIncoming;
      if (!id || !parsed) return;
      const rt = getOrCreateLogicalRuntime(id);
      const driver = createDriverForSnapshot(id);

      if (parsed.kind === "schema19") {
        const blob =
          rt.workingBlob ??
          (driver instanceof ApexProGen3Driver ? await ensureApexWorkingBlob(driver, rt) : null);
        if (!blob) return;
        const merged = mergeSelectedSchema19Sections(blob, parsed.blob, {
          applyActuationAndRt: true,
          applyRapidTap: true,
          applyProtection: true,
        });
        rt.workingBlob = merged;
        try {
          const decoded = decodeSchema19Profile(merged);
          rt.decodedKeys = decoded.keys;
          rt.pollingByte = decoded.pollingByte;
          rt.protectionDurationMs = decoded.protectionDurationMs ?? 120;
          rt.primaryBindings = decoded.primaryBindings ?? [];
          rt.fnMetaBindings = decoded.fnMetaBindings ?? [];
          rt.oledBitmap640 = decoded.oledBitmap640.slice();
          rt.rapidTapEnabled = decoded.rapidTapEnabled;
          rt.rapidTapPairs =
            decoded.rapidTapPairs.length > 0 ? decoded.rapidTapPairs : DEFAULT_RAPID_TAP_PAIRS;
        } catch {
          // Keep existing decoded fields if partial
        }
        if (driver instanceof ApexProGen3Driver) {
          const descriptors = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && k.hidUsage !== null);
          await runQueueableAction(rt, "apex-diff", `Diff: ${parsed.profileName}`, () =>
            pushDecodedApexStateToRam(driver, rt, descriptors),
          );
        }
        rt.dirtyRam = true;
        rt.undoManager.recordChange(`JSON Diff Uygulandı (${parsed.profileName})`, merged.slice());
        set({ parsedIncoming: null, schemaDiff: null });
        syncViewState("Diff RAM'e uygulandı");
        return;
      }

      // Shadow JSON restore for mice and QcK Prism
      const restoredShadow = parsed.shadow;
      if (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver) {
        await runSafeAction(async () => {
          if (restoredShadow.dpiStages.length > 0) {
            rt.mouseShadow = await driver.writeDpiStages(
              restoredShadow.dpiStages,
              restoredShadow.activeDpiIndex,
            );
          }
          await driver.writePollingRate(
            restoredShadow.pollingWirelessHz,
            restoredShadow.pollingWiredHz,
          );
          if (restoredShadow.rgbZones.length >= 3) {
            const zones: readonly [RgbColor, RgbColor, RgbColor] = [
              restoredShadow.rgbZones[0] ?? DEFAULT_AEROX3_RGB[0],
              restoredShadow.rgbZones[1] ?? DEFAULT_AEROX3_RGB[1],
              restoredShadow.rgbZones[2] ?? DEFAULT_AEROX3_RGB[2],
            ];
            rt.mouseShadow = await driver.writeZoneRgb(zones);
          }
        }, "Shadow yedeği fareye uygulandı");
        set({ parsedIncoming: null, schemaDiff: null });
      } else if (driver instanceof SenseiRivalProDriver) {
        await runSafeAction(async () => {
          if (restoredShadow.dpiStages.length > 0) {
            rt.mouseShadow = await driver.writeDpiAndLodStages(
              restoredShadow.dpiStages.map((s) => ({
                x: s.x,
                y: s.y,
                lodTenthsMm: Math.max(7, Math.min(17, s.lod || 10)),
                ladTenthsMm: Math.max(7, Math.min(17, s.lod || 10)),
              })),
              restoredShadow.activeDpiIndex,
            );
          }
          const hz = restoredShadow.pollingWirelessHz as SenseiRivalRateHz;
          rt.mouseShadow = await driver.writePerformanceProfiles(
            [{ pollingHz: hz, reportHz: hz }],
            0,
          );
        }, "Sensei/Rival Pro 8K profil yedeği RAM'e uygulandı");
        set({ parsedIncoming: null, schemaDiff: null });
      } else if (driver instanceof QckPrismDriver && restoredShadow.rgbZones.length >= 2) {
        const pair: readonly [RgbColor, RgbColor] = [
          restoredShadow.rgbZones[0] ?? DEFAULT_QCK_PRISM_RGB[0],
          restoredShadow.rgbZones[1] ?? DEFAULT_QCK_PRISM_RGB[1],
        ];
        await runSafeAction(async () => {
          rt.mouseShadow = await driver.writeTwoZoneRgb(pair);
          rt.qckPrismRgbZones = pair;
        }, "Shadow yedeği QcK Prism'e uygulandı");
        set({ parsedIncoming: null, schemaDiff: null });
      }
    },

    confirmMouseFirstWrite: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const snap = logicalManager.getLogicalDevice(id);
      const rt = getOrCreateLogicalRuntime(id);
      const family = snap?.catalog?.family ?? "mouse-aerox3-gen2";
      const cur = rt.mouseShadow ?? defaultShadowFor(id, family);
      rt.mouseShadow = await localStore.confirmDeviceFirstWrite(id, family, cur);
      syncViewState("Yerel kayıt onaylandı");
    },

    writeMouseDpiStages: async (stages, activeIndex) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-dpi", `CPI Stage #${activeIndex + 1}`, async () => {
        rt.mouseShadow = await driver.writeDpiStages(stages, activeIndex);
      });
      syncViewState();
    },

    writeMousePollingRate: async (wirelessHz, wiredHz) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(
        rt,
        "mouse-poll",
        `Polling ${wirelessHz} Hz`,
        async () => {
          await driver.writePollingRate(wirelessHz, wiredHz);
          rt.mouseShadow = await localStore.getDeviceShadow(id);
        },
        () => driver.writePollingRate(wirelessHz, wiredHz),
      );
      syncViewState();
    },

    writeMouseRgbZones: async (zones) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-rgb", "Fare RGB", async () => {
        rt.mouseShadow = await driver.writeZoneRgb(zones);
      });
      syncViewState();
    },

    writeMouseButtonMap: async (slots) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      if (!driver.writeButtonMap) return;
      const writeButtonMap = driver.writeButtonMap.bind(driver);
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-btn", "Button Map", async () => {
        rt.mouseShadow = await writeButtonMap(slots);
        rt.mouseButtons = rt.mouseShadow.buttonSlots ?? null;
      });
      syncViewState();
    },

    writeMouseDimTimerSeconds: async (seconds) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const writeDim = driver.writeDimTimerSeconds?.bind(driver);
      if (!writeDim) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-dim", `Dim ${seconds}s`, async () => {
        rt.mouseShadow = await writeDim(seconds);
      });
      syncViewState();
    },

    writeMouseHighEfficiencyMode: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-he", `HighEff ${enabled ? "ON" : "OFF"}`, async () => {
        rt.mouseShadow = await driver.writeHighEfficiencyMode(enabled);
      });
      syncViewState();
    },

    writeMouseSleepTimerMinutes: async (minutes) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-sleep", `Sleep ${minutes}m`, async () => {
        rt.mouseShadow = await driver.writeSleepTimerMinutes(minutes);
      });
      syncViewState();
    },

    writeMouseRainbowEffect: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-rainbow", "Rainbow Effect", async () => {
        rt.mouseShadow = await driver.writeRainbowEffect();
      });
      syncViewState();
    },

    writeMouseReactiveColor: async (color) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-reactive", "Reactive Color", async () => {
        rt.mouseShadow = await driver.writeReactiveColor(color);
      });
      syncViewState();
    },

    writeMouseStartupLighting: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "mouse-startup", `Startup ${mode}`, async () => {
        rt.mouseShadow = await driver.writeStartupLighting(mode);
      });
      syncViewState();
    },

    commitMouseFlash: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      await runSafeAction(() => driver.commitFlash(), "Fare Flash kaydedildi");
    },

    setNovaAncMode: async (mode, transparencyLevel) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setAncMode(mode, transparencyLevel);
        rt.novaStatus = {
          ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS),
          ancMode: mode,
          ...(transparencyLevel !== undefined ? { transparencyLevel } : {}),
        };
      });
    },

    setNovaSidetone: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setSidetone(level);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), sidetoneLevel: level };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaEqBands: async (bandsDb) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setCustomEq(bandsDb);
        rt.novaStatus = {
          ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS),
          eqPreset: 4,
          eqBandsDb: bandsDb,
        };
      });
    },

    setNovaEqPreset: async (presetIdx) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setEqPreset(presetIdx);
        const presetBands = NOVA_EQ_PRESET_BANDS[presetIdx];
        rt.novaStatus = {
          ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS),
          eqPreset: presetIdx,
          ...(presetBands ? { eqBandsDb: [...presetBands] } : {}),
        };
      });
    },

    setNovaGainMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setGainMode(mode);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), gainMode: mode };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaMicVolume: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const clamped = Math.max(1, Math.min(10, Math.round(level)));
      await runSafeAction(async () => {
        await driver.setMicVolume(clamped);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), micVolume: clamped };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaMicLedBrightness: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setMicLedBrightness(level);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), micLedBrightness: level };
      });
    },

    setNovaAutoOffMinutes: async (minutes) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setAutoOffMinutes(minutes);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), autoOffMinutes: minutes };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaWirelessSpeedMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setWirelessSpeedMode(mode);
        rt.novaWirelessSpeedMode = mode;
      });
    },

    setNovaLineOutMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setLineOutMode(mode);
        rt.novaLineOutMode = mode;
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), lineOutMode: mode };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaLineOutStreamMix: async (mix) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setLineOutStreamMix(mix);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), lineOutStreamMix: mix };
      });
    },

    setNovaBluetoothStartup: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setBluetoothStartup(enabled);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), bluetoothStartup: enabled };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaBluetoothCallAutoMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setBluetoothCallAutoMode(mode);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), bluetoothCallAutoMode: mode };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaHomeScreenType: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setHomeScreenType(mode);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), homeScreenType: mode };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaOledBrightness: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setOledBrightness(level);
        rt.novaOledBrightness = level;
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), oledBrightness: level };
        await persistNovaSettings(id, rt);
      });
    },

    setNovaOledDimTimeout: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const clamped = Math.max(0, Math.min(10, Math.round(level)));
      await runSafeAction(async () => {
        await driver.setOledDimTimeout(clamped);
        rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), oledDimTimer: clamped };
        await persistNovaSettings(id, rt);
      });
    },

    updateNovaOledBitmap: (bitmap128x64) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      rt.novaOledBitmap128x64 = bitmap128x64.slice();
      syncViewState();
    },

    sendNovaBaseStationOled: async (oled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      await runSafeAction(
        () => driver.drawBaseStationOled(oled),
        "Baz istasyonu OLED gönderildi (0x93)",
      );
    },

    restoreNovaBaseStationOled: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.restoreBaseStationOled();
        rt.novaOledBitmap128x64 = null;
      }, "Baz istasyonu OLED varsayılana döndü (0x95)");
    },

    saveNovaProOnboard: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      await runSafeAction(
        () => driver.saveOnboard(),
        "Arctis Nova Pro Wireless ayarları donanıma kaydedildi (0x09)",
      );
    },

    writeQckPrismZones: async (zones) => {
      const id = get().focusedLogicalId ?? "mousemat-qck-prism";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof QckPrismDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        rt.mouseShadow = await driver.writeTwoZoneRgb(zones);
        rt.qckPrismRgbZones = zones;
      });
    },

    applyQckPrismStaticRgb: async (color) => {
      const id = get().focusedLogicalId ?? "mousemat-qck-prism";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof QckPrismDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        rt.mouseShadow = await driver.applyStaticRgb(color);
        rt.qckPrismRgbZones = [color, color];
      });
    },

    setQckPrismBrightness: async (level) => {
      const id = get().focusedLogicalId ?? "mousemat-qck-prism";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof QckPrismDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const clamped = Math.max(0, Math.min(255, Math.round(level)));
      await runSafeAction(async () => {
        await driver.setGlobalBrightness(clamped);
        rt.qckPrismBrightness = clamped;
      });
    },

    setArena9EqBands: async (bandsDb) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setCustomEq(bandsDb);
        rt.arena9Status = { ...rt.arena9Status, eqPreset: 5, eqBandsDb: [...bandsDb] };
      });
    },

    setArena9EqPreset: async (presetIdx) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setEqPreset(presetIdx);
        const presetBands = NOVA_EQ_PRESET_BANDS[presetIdx];
        rt.arena9Status = {
          ...rt.arena9Status,
          eqPreset: presetIdx,
          ...(presetBands ? { eqBandsDb: [...presetBands] } : {}),
        };
      });
    },

    setArena9SurroundUpmix: async (enabled) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setSurroundUpmix(enabled);
        rt.arena9Status = { ...rt.arena9Status, surroundUpmix: enabled };
      });
    },

    setArena9SurroundChannels: async (channels) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setSurroundChannels(channels);
        rt.arena9Status = { ...rt.arena9Status, surroundChannels: [...channels] };
      });
    },

    setArena9OledBrightness: async (level) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setOledBrightness(level);
        rt.arena9Status = { ...rt.arena9Status, oledBrightness: level };
      });
    },

    setArena9OledDimTimeout: async (level) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setOledDimTimeout(level);
        rt.arena9Status = { ...rt.arena9Status, oledDimTimeout: level };
      });
    },

    setArena9LightingIdleTimeout: async (level) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.setLightingIdleTimeout(level);
        rt.arena9Status = { ...rt.arena9Status, lightingIdleTimeout: level };
      });
    },

    writeArena9RgbZones: async (zones) => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        await driver.writeFourZoneRgb(zones);
        rt.arena9RgbZones = zones;
      });
    },

    saveArena9Onboard: async () => {
      const id = get().focusedLogicalId ?? "audio-arena-9";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Arena9Driver)) return;
      await runSafeAction(
        () => driver.saveOnboard(),
        "Arena 9 ayarları donanıma kaydedildi (0x09)",
      );
    },

    updateDualSenseOutput: async (patch) => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const st = get();
      await runSafeAction(async () => {
        const merged: DualSenseOutputState = { ...rt.dualSenseOutput, ...patch };
        await driver.applyOutputState(merged);
        rt.dualSenseOutput = merged;
        await driver
          .saveShadow(merged, {
            dynamicLightbarMode: st.dualSenseDynamicLightbarMode,
            prismSyncEnabled: st.dualSensePrismSync,
            sceneShortcutsEnabled: st.dualSenseSceneShortcuts,
            btSlotAliases: st.dualSenseBtSlotAliases,
          })
          .catch(() => undefined);
      });
    },

    pulseDualSenseRumble: async (left, right) => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runSafeAction(async () => {
        const activeOut: DualSenseOutputState = {
          ...rt.dualSenseOutput,
          rumbleLeft: left,
          rumbleRight: right,
        };
        await driver.applyOutputState(activeOut);
        rt.dualSenseOutput = activeOut;
        if (rumbleStopTimer !== null) clearTimeout(rumbleStopTimer);
        rumbleStopTimer = setTimeout(() => {
          rumbleStopTimer = null;
          const stopOut: DualSenseOutputState = {
            ...rt.dualSenseOutput,
            rumbleLeft: 0,
            rumbleRight: 0,
          };
          rt.dualSenseOutput = stopOut;
          void driver
            .applyOutputState(stopOut)
            .catch(() => undefined)
            .finally(() => syncViewState());
        }, 1000);
      });
    },

    releaseDualSenseLeds: async () => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) return;
      await runSafeAction(
        () => driver.releaseLeds(),
        get().locale === "tr"
          ? "DualSense LED kontrolü serbest bırakıldı"
          : "DualSense LEDs released",
      );
    },

    powerOffDualSenseBt: async () => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) return;
      await runSafeAction(
        () => driver.powerOffBluetooth(),
        get().locale === "tr"
          ? "Bluetooth güç kapatma komutu gönderildi (0x08)"
          : "Bluetooth power-off sent (0x08)",
      );
    },

    selectDualSenseAudioSink: async () => {
      await dualSenseAudio.selectDualSenseAudioSink().catch((err) => {
        syncViewState(formatActionError(err, get().locale));
      });
      set({ activeDualSenseAudioStatus: dualSenseAudio.getStatus() });
    },

    pulseDualSenseVoiceCoil: async (side, frequencyHz = 140) => {
      await dualSenseAudio
        .pulseVoiceCoils({
          leftGain: side === "right" ? 0 : 0.65,
          rightGain: side === "left" ? 0 : 0.65,
          frequencyHz,
          durationMs: 260,
        })
        .catch((err) => {
          syncViewState(formatActionError(err, get().locale));
        });
    },

    playDualSenseHapticTexture: async (texture, frequencyHz = 120) => {
      await dualSenseAudio
        .playHapticTexture(texture, { intensity: 0.72, frequencyHz })
        .catch((err) => {
          syncViewState(formatActionError(err, get().locale));
        });
    },

    playDualSenseSpeakerChime: async () => {
      await dualSenseAudio.playSpeakerTestChime().catch((err) => {
        syncViewState(formatActionError(err, get().locale));
      });
    },

    startDualSenseMicTest: async (loopback) => {
      try {
        await dualSenseAudio.startMicTest((lvl) => set({ dualSenseMicLevel: lvl }), loopback);
        set({
          dualSenseMicActive: true,
          activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
        });
      } catch (err) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    stopDualSenseMicTest: () => {
      dualSenseAudio.stopMicTest();
      set({
        dualSenseMicActive: false,
        dualSenseMicLevel: 0,
        activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
      });
    },

    recordAndPlayDualSenseMic: async () => {
      try {
        set({ dualSenseMicActive: false, dualSenseMicLevel: 0 });
        await dualSenseAudio.recordAndPlayMicSample(3000, (status) => {
          set({ activeDualSenseAudioStatus: status });
        });
        set({ activeDualSenseAudioStatus: dualSenseAudio.getStatus() });
      } catch (err) {
        set({ activeDualSenseAudioStatus: dualSenseAudio.getStatus() });
        syncViewState(formatActionError(err, get().locale));
      }
    },

    startDualSenseAudioToHaptics: async () => {
      try {
        const id = get().focusedLogicalId ?? "controller-dualsense";
        const driver = createDriverForSnapshot(id);
        if (driver instanceof DualSenseDriver) {
          const rt = getOrCreateLogicalRuntime(id);
          if (
            rt.dualSenseOutput.hapticsMode === "rumble" ||
            rt.dualSenseOutput.rumbleLeft > 0 ||
            rt.dualSenseOutput.rumbleRight > 0
          ) {
            const unmuted: DualSenseOutputState = {
              ...rt.dualSenseOutput,
              hapticsMode: "audio_voice_coil",
              rumbleLeft: 0,
              rumbleRight: 0,
            };
            rt.dualSenseOutput = unmuted;
            await driver.applyOutputState(unmuted).catch(() => undefined);
            set({ activeDualSenseOutput: unmuted });
          }
        }
        const cfg = get().dualSenseAudioToHapticsConfig;
        await dualSenseAudio.startAudioToHaptics(
          cfg,
          (bands) => {
            set({ dualSenseAudioBands: bands });
            if (get().dualSenseDynamicLightbarMode === "audio_reactive") {
              const dsId = get().focusedLogicalId ?? "controller-dualsense";
              const rt = getOrCreateLogicalRuntime(dsId);
              void pushDynamicDualSenseColor(dsId, rt.dualSenseTelemetry, bands);
            }
          },
          () => {
            set({
              dualSenseAudioBands: { bass: 0, mid: 0, treble: 0, rms: 0 },
              activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
            });
          },
        );
        set({ activeDualSenseAudioStatus: dualSenseAudio.getStatus() });
      } catch (err) {
        syncViewState(formatActionError(err, get().locale));
      }
    },

    updateDualSenseAudioToHapticsConfig: (patch) => {
      const next = { ...get().dualSenseAudioToHapticsConfig, ...patch };
      dualSenseAudio.updateAudioToHapticsConfig(patch);
      set({ dualSenseAudioToHapticsConfig: next });
    },

    stopDualSenseAudioToHaptics: () => {
      dualSenseAudio.stopAudioToHaptics();
      set({
        dualSenseAudioBands: { bass: 0, mid: 0, treble: 0, rms: 0 },
        activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
      });
    },

    setDualSenseDynamicLightbarMode: async (mode) => {
      set({ dualSenseDynamicLightbarMode: mode });
      syncDualSenseLightbarTimer();
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (driver instanceof DualSenseDriver) {
        const rt = getOrCreateLogicalRuntime(id);
        const st = get();
        await driver
          .saveShadow(rt.dualSenseOutput, {
            dynamicLightbarMode: mode,
            prismSyncEnabled: st.dualSensePrismSync,
            sceneShortcutsEnabled: st.dualSenseSceneShortcuts,
            btSlotAliases: st.dualSenseBtSlotAliases,
          })
          .catch(() => undefined);
        if (mode === "static") {
          await driver.applyOutputState(rt.dualSenseOutput).catch(() => undefined);
        } else {
          lastDualSenseLightbarSyncMs = 0;
          await pushDynamicDualSenseColor(id, rt.dualSenseTelemetry);
        }
      }
    },

    setDualSensePrismSync: async (enabled) => {
      set({ dualSensePrismSync: enabled });
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (driver instanceof DualSenseDriver) {
        const rt = getOrCreateLogicalRuntime(id);
        const st = get();
        await driver
          .saveShadow(rt.dualSenseOutput, {
            dynamicLightbarMode: st.dualSenseDynamicLightbarMode,
            prismSyncEnabled: enabled,
            sceneShortcutsEnabled: st.dualSenseSceneShortcuts,
            btSlotAliases: st.dualSenseBtSlotAliases,
          })
          .catch(() => undefined);
      }
    },

    setDualSenseSceneShortcuts: async (enabled) => {
      set({ dualSenseSceneShortcuts: enabled });
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (driver instanceof DualSenseDriver) {
        const rt = getOrCreateLogicalRuntime(id);
        const st = get();
        await driver
          .saveShadow(rt.dualSenseOutput, {
            dynamicLightbarMode: st.dualSenseDynamicLightbarMode,
            prismSyncEnabled: st.dualSensePrismSync,
            sceneShortcutsEnabled: enabled,
            btSlotAliases: st.dualSenseBtSlotAliases,
          })
          .catch(() => undefined);
      }
    },

    setDualSenseBtSlotAlias: async (slotIndex, alias) => {
      const nextAliases = { ...get().dualSenseBtSlotAliases, [String(slotIndex)]: alias };
      set({ dualSenseBtSlotAliases: nextAliases });
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (driver instanceof DualSenseDriver) {
        const rt = getOrCreateLogicalRuntime(id);
        const st = get();
        await driver
          .saveShadow(rt.dualSenseOutput, {
            dynamicLightbarMode: st.dualSenseDynamicLightbarMode,
            prismSyncEnabled: st.dualSensePrismSync,
            sceneShortcutsEnabled: st.dualSenseSceneShortcuts,
            btSlotAliases: nextAliases,
          })
          .catch(() => undefined);
      }
    },

    resetDualSensePollingStats: () => {
      dualSensePollingTracker.reset();
      set({ dualSensePolling: EMPTY_DUALSENSE_POLLING_SNAPSHOT });
    },

    resetDualSenseButtonStats: () => {
      dualSenseButtonTracker.reset();
      set({
        dualSenseButtonStats: dualSenseButtonTracker.getSnapshot(
          get().dualSenseProductId === DUALSENSE_EDGE_PRODUCT_ID,
        ),
      });
    },

    resetDualSenseTouchpad: () => {
      dualSenseTouchTracker.reset();
      set({ dualSenseTouchSnapshot: dualSenseTouchTracker.getSnapshot() });
    },

    refreshDualSenseIdentity: async () => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      await refreshDeviceState(id);
    },

    setDualSenseNvsUnlocked: (unlocked) => {
      firewall.setDualSenseNvsWriteUnlocked(unlocked);
      set({ dualSenseNvsUnlocked: unlocked });
    },

    runDualSenseCalibration: async (kind, commitPermanent) => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) {
        throw new Error("DualSense controller is not connected.");
      }
      const rt = getOrCreateLogicalRuntime(id);
      const res = await driver.runStickCalibration({ kind, commitPermanent });
      const identity = await driver.readDeviceIdentity().catch(() => rt.dualSenseIdentity);
      rt.dualSenseIdentity = identity;
      syncViewState(
        get().locale === "tr"
          ? `DualSense kalibrasyon tamamlandı (durum=${res.statusCode}, nvs=${res.nvsStatus})`
          : `DualSense calibration done (status=${res.statusCode}, nvs=${res.nvsStatus})`,
      );
    },

    refreshDualSenseEdgeProfiles: async () => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) return;
      await runSafeAction(async () => {
        const slots = await driver.readEdgeProfiles();
        set({ dualSenseEdgeProfiles: slots });
      });
    },

    writeDualSenseEdgeProfile: async (selector, profile) => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) {
        throw new Error("DualSense Edge controller is not connected.");
      }
      await runSafeAction(
        async () => {
          await driver.writeEdgeProfile(selector, profile);
          const refreshed = await driver.readEdgeProfiles();
          set({ dualSenseEdgeProfiles: refreshed });
        },
        get().locale === "tr"
          ? `DualSense Edge slotu (0x${selector.toString(16)}) CRC-32 ile doğrulandı ve kaydedildi`
          : `DualSense Edge slot (0x${selector.toString(16)}) verified with CRC-32 and saved`,
      );
    },

    clearDualSenseEdgeProfile: async (selector) => {
      const id = get().focusedLogicalId ?? "controller-dualsense";
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof DualSenseDriver)) {
        throw new Error("DualSense Edge controller is not connected.");
      }
      await runSafeAction(
        async () => {
          await driver.clearEdgeProfile(selector);
          const refreshed = await driver.readEdgeProfiles();
          set({ dualSenseEdgeProfiles: refreshed });
        },
        get().locale === "tr"
          ? `DualSense Edge slotu (0x${selector.toString(16)}) 0x68 ile temizlendi`
          : `DualSense Edge slot (0x${selector.toString(16)}) cleared via 0x68`,
      );
    },

    writeSenseiRivalDpiStages: async (stages, activeIndex) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-dpi", `65K CPI Stage #${activeIndex + 1}`, async () => {
        rt.mouseShadow = await driver.writeDpiAndLodStages(stages, activeIndex);
      });
      syncViewState();
    },

    writeSenseiRivalPerfProfiles: async (profiles, activeIndex) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      const active = profiles[activeIndex] ?? profiles[0] ?? { pollingHz: 8000, reportHz: 8000 };
      await runQueueableAction(
        rt,
        "sr-perf",
        `UWB ${active.pollingHz}/${active.reportHz} Hz`,
        async () => {
          rt.mouseShadow = await driver.writePerformanceProfiles(profiles, activeIndex);
        },
      );
      syncViewState();
    },

    applySenseiRivalSuperSync: async (presetId) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-supersync", `SuperSync ${presetId}`, async () => {
        rt.mouseShadow = await driver.applySuperSyncPreset(presetId);
      });
      syncViewState(`SuperSync (${presetId}) RAM'e uygulandı`);
    },

    writeSenseiRivalButtonMap: async (slots) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-buttons", "Sensei/Rival Button Map (0x2A)", async () => {
        rt.mouseShadow = await driver.writeButtonMap(slots);
        rt.mouseButtons = rt.mouseShadow.buttonSlots ?? null;
      });
      syncViewState();
    },

    writeSenseiRivalMotionSync: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(
        rt,
        "sr-msync",
        `Motion Sync ${enabled ? "ON" : "OFF"}`,
        async () => {
          rt.mouseShadow = await driver.writeMotionSync(enabled);
        },
      );
      syncViewState();
    },

    writeSenseiRivalLanMode: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-lan", `LAN Mode ${enabled ? "ON" : "OFF"}`, async () => {
        rt.mouseShadow = await driver.writeLanMode(enabled);
      });
      syncViewState();
    },

    writeSenseiRivalMaxPerformance: async (enabled) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(
        rt,
        "sr-maxperf",
        `Max Performance ${enabled ? "ON" : "OFF"}`,
        async () => {
          rt.mouseShadow = await driver.writeMaxPerformance(enabled);
        },
      );
      syncViewState();
    },

    writeSenseiRivalClickResponse: async (ms) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-click", `Click Response ${ms}ms`, async () => {
        rt.mouseShadow = await driver.writeClickResponseMs(ms);
      });
      syncViewState();
    },

    writeSenseiRivalScrollJump: async (cfg) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-scrolljump", "Scroll Jump (0x16)", async () => {
        rt.mouseShadow = await driver.writeScrollJump(cfg);
      });
      syncViewState();
    },

    writeSenseiRivalHighEfficiency: async (cfg) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-he", "Low Power Guard (0x19)", async () => {
        rt.mouseShadow = await driver.writeHighEfficiency(cfg);
      });
      syncViewState();
    },

    writeSenseiRivalSleepMinutes: async (minutes) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-sleep", `Sleep ${minutes}m`, async () => {
        rt.mouseShadow = await driver.writeSleepTimerMinutes(minutes);
      });
      syncViewState();
    },

    writeSenseiRivalLedMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await runQueueableAction(rt, "sr-led", `Base LED Mode ${mode}`, async () => {
        rt.mouseShadow = await driver.writeLedIndicatorMode(mode);
      });
      syncViewState();
    },

    setSenseiRivalSmartMenuDpi: async (enabled, menuDpi) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const snap = logicalManager.getLogicalDevice(id);
      const family = snap?.catalog?.family ?? "mouse-sensei-pro";
      const base = rt.mouseShadow ?? defaultShadowFor(id, family);
      const sr = base.senseiRivalSettings ?? DEFAULT_SENSEI_RIVAL_SETTINGS;
      rt.mouseShadow = await localStore.saveDeviceShadow({
        ...base,
        senseiRivalSettings: {
          ...sr,
          smartMenuDpiEnabled: enabled,
          smartMenuDpiValue: menuDpi,
        },
      });
      syncViewState();
    },

    setSenseiRivalPreviewVariant: async (modelCode, colorCode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const snap = logicalManager.getLogicalDevice(id);
      const family = snap?.catalog?.family ?? "mouse-sensei-pro";
      const identity = resolveSenseiRivalIdentity(modelCode, colorCode);
      logicalManager.updateResolvedIdentity(id, {
        displayName: identity.modelName,
        imagePath: identity.imagePath,
      });
      const base = rt.mouseShadow ?? defaultShadowFor(id, family);
      const sr = base.senseiRivalSettings ?? DEFAULT_SENSEI_RIVAL_SETTINGS;
      rt.mouseShadow = await localStore.saveDeviceShadow({
        ...base,
        senseiRivalSettings: {
          ...sr,
          modelCode,
          colorCode,
        },
      });
      syncViewState();
    },

    commitSenseiRivalFlash: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof SenseiRivalProDriver)) return;
      await runSafeAction(
        () => driver.commitFlash(),
        "Sensei/Rival Pro ayarları yerleşik belleğe kaydedildi (0x09)",
      );
    },

    flushSleepQueue: async (logicalId) => {
      const rt = getOrCreateLogicalRuntime(logicalId);
      const res = await rt.sleepQueue.flush();
      if (!res.stillSleeping && res.remainingCount === 0 && rt.battery) {
        rt.battery = { ...rt.battery, connectionState: "connected" };
      }
      syncViewState(
        res.stillSleeping ? "Cihaz hâlâ uykuda" : `Bekleyen ${res.flushedCount} işlem gönderildi`,
      );
    },

    recordBatterySnapshotNow: async () => {
      const devices = get().devices;
      const nowIso = new Date().toISOString();
      let recorded = 0;
      for (const dev of devices) {
        if (dev.batteryPercent === null) continue;
        await localStore.appendBatterySample({
          logicalId: dev.logicalId,
          displayName: dev.displayName,
          batteryPercent: dev.batteryPercent,
          isCharging: dev.isCharging,
          dockBatteryPercent: null,
          mode: dev.activeMode === "wired" ? "wired" : "wireless",
          timestampUtc: nowIso,
        });
        recorded++;
      }
      const nextHistory = await localStore.listBatterySamples(undefined, 180).catch(() => []);
      set({
        batteryHistory: nextHistory,
        statusMessage:
          get().locale === "tr"
            ? `${recorded} cihaz için pil sağlık örneği kaydedildi.`
            : `Recorded battery health snapshot for ${recorded} device(s).`,
      });
    },

    clearBatteryHistory: async () => {
      await localStore.clearBatteryHistory();
      set({
        batteryHistory: [],
        statusMessage:
          get().locale === "tr"
            ? "Yerel pil sağlığı geçmişi temizlendi."
            : "Local battery health history cleared.",
      });
    },

    connectByosDirectory: async () => {
      try {
        const dirName = await byosSyncProvider.connect();
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Connected BYOS local sync folder: ${dirName}`,
        });
        set({
          byosDirectoryName: dirName,
          statusMessage:
            get().locale === "tr"
              ? `BYOS yerel senkron klasörü bağlandı: ${dirName}`
              : `Linked BYOS local sync folder: ${dirName}`,
        });
      } catch (err) {
        set({ statusMessage: formatActionError(err, get().locale) });
      }
    },

    pushByosSnapshot: async () => {
      try {
        const [deviceShadows, quicksetLoadouts, batteryHistory, profileBackups] = await Promise.all(
          [
            localStore.listDeviceShadows(),
            localStore.listQuickSetLoadouts(),
            localStore.listBatterySamples(undefined, 500),
            localStore.listProfileBackups(),
          ],
        );
        const snapshot = await createWorkspaceSyncSnapshot({
          deviceShadows,
          quicksetLoadouts,
          batteryHistory,
          profileBackups,
        });
        const syncedAt = await byosSyncProvider.pushSnapshot(snapshot);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Pushed BYOS snapshot (${snapshot.sha256Hex.slice(0, 12)}...) to ${byosSyncProvider.getDirectoryName() ?? "local"}`,
        });
        set({
          byosLastSyncedAt: syncedAt,
          statusMessage:
            get().locale === "tr"
              ? "BYOS klasörüne SHA-256 doğrulamalı yedek yazıldı."
              : "Pushed SHA-256 verified workspace snapshot to local sync folder.",
        });
      } catch (err) {
        set({ statusMessage: formatActionError(err, get().locale) });
      }
    },

    pullByosSnapshot: async () => {
      try {
        const rawSnapshot = await byosSyncProvider.pullSnapshot();
        if (!rawSnapshot) {
          set({
            statusMessage:
              get().locale === "tr"
                ? "Seçili klasörde henüz webgg-workspace-sync.json dosyası bulunamadı."
                : "No webgg-workspace-sync.json snapshot found in selected folder yet.",
          });
          return;
        }
        const verified = await parseAndVerifyWorkspaceSyncSnapshot(JSON.stringify(rawSnapshot));
        for (const shadow of verified.deviceShadows) {
          await localStore.saveDeviceShadow(shadow);
        }
        for (const loadout of verified.quicksetLoadouts) {
          if (!isBuiltInQuickSetLoadoutId(loadout.id)) {
            await localStore.putQuickSetLoadout(loadout);
          }
        }
        for (const backup of verified.profileBackups) {
          await localStore.importVerifiedProfileBackup(backup);
        }
        await appendRestoredBatterySamples(verified.batteryHistory);
        const [loadedLoadouts, loadedBattery] = await Promise.all([
          localStore.listQuickSetLoadouts(),
          localStore.listBatterySamples(undefined, 180),
        ]);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Pulled BYOS snapshot (${verified.sha256Hex.slice(0, 12)}...)`,
        });
        set({
          customLoadouts: loadedLoadouts.filter((item) => !item.builtIn),
          batteryHistory: loadedBattery,
          byosLastSyncedAt: verified.exportedAtUtc,
          statusMessage:
            get().locale === "tr"
              ? `BYOS klasöründen ${verified.deviceShadows.length} gölge profil ve ${verified.quicksetLoadouts.length} QuickSet yüklendi.`
              : `Pulled ${verified.deviceShadows.length} shadows and ${verified.quicksetLoadouts.length} QuickSets from local folder.`,
        });
      } catch (err) {
        set({ statusMessage: formatActionError(err, get().locale) });
      }
    },

    setGoogleDriveClientId: (clientId) => {
      const trimmed = clientId.trim();
      saveStoredGoogleDriveClientId(trimmed);
      googleDriveSyncProvider.setClientId(trimmed || ENV_GOOGLE_DRIVE_CLIENT_ID);
      set({
        googleDriveClientId: trimmed,
        googleDriveConnected: googleDriveSyncProvider.isConnected(),
      });
    },

    connectGoogleDrive: async () => {
      try {
        const effectiveClientId = get().googleDriveClientId.trim() || ENV_GOOGLE_DRIVE_CLIENT_ID;
        googleDriveSyncProvider.setClientId(effectiveClientId);
        await googleDriveSyncProvider.connect("consent");
        const moments = await googleDriveSyncProvider.listMediaFiles("Moments").catch(() => []);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: "Connected Google Drive Hybrid BYOS (drive.appdata + drive.file)",
        });
        set({
          googleDriveConnected: true,
          googleDriveMediaFiles: moments,
          statusMessage:
            get().locale === "tr"
              ? "Google Drive bağlandı: Profiller gizli drive.appdata, Moments/görseller webGG/ klasöründe senkronize edilir."
              : "Connected to Google Drive: Profiles sync in hidden drive.appdata; Moments/media sync in webGG/.",
        });
      } catch (err) {
        set({
          googleDriveConnected: googleDriveSyncProvider.isConnected(),
          statusMessage: formatActionError(err, get().locale),
        });
      }
    },

    disconnectGoogleDrive: () => {
      googleDriveSyncProvider.disconnect();
      set({
        googleDriveConnected: false,
        googleDriveMediaFiles: [],
        statusMessage:
          get().locale === "tr"
            ? "Google Drive oturumu kapatıldı."
            : "Disconnected from Google Drive.",
      });
    },

    pushGoogleDriveSnapshot: async () => {
      try {
        const [deviceShadows, quicksetLoadouts, batteryHistory, profileBackups] = await Promise.all(
          [
            localStore.listDeviceShadows(),
            localStore.listQuickSetLoadouts(),
            localStore.listBatterySamples(undefined, 500),
            localStore.listProfileBackups(),
          ],
        );
        const snapshot = await createWorkspaceSyncSnapshot({
          deviceShadows,
          quicksetLoadouts,
          batteryHistory,
          profileBackups,
        });
        const syncedAt = await googleDriveSyncProvider.pushSnapshot(snapshot);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Pushed profile snapshot (${snapshot.sha256Hex.slice(0, 12)}...) to Google Drive appDataFolder`,
        });
        set({
          googleDriveLastSyncedAt: syncedAt,
          statusMessage:
            get().locale === "tr"
              ? "Profiller ve donanım yedekleri Google Drive gizli appDataFolder alanına (SHA-256) kaydedildi."
              : "Pushed SHA-256 verified profiles and backups to Google Drive hidden appDataFolder.",
        });
      } catch (err) {
        set({
          googleDriveConnected: googleDriveSyncProvider.isConnected(),
          statusMessage: formatActionError(err, get().locale),
        });
      }
    },

    pullGoogleDriveSnapshot: async () => {
      try {
        const rawSnapshot = await googleDriveSyncProvider.pullSnapshot();
        if (!rawSnapshot) {
          set({
            statusMessage:
              get().locale === "tr"
                ? "Google Drive appDataFolder içinde henüz webgg-workspace-sync.json yedeği bulunamadı."
                : "No webgg-workspace-sync.json backup found in Google Drive appDataFolder yet.",
          });
          return;
        }
        const verified = await parseAndVerifyWorkspaceSyncSnapshot(JSON.stringify(rawSnapshot));
        for (const shadow of verified.deviceShadows) {
          await localStore.saveDeviceShadow(shadow);
        }
        for (const loadout of verified.quicksetLoadouts) {
          if (!isBuiltInQuickSetLoadoutId(loadout.id)) {
            await localStore.putQuickSetLoadout(loadout);
          }
        }
        for (const backup of verified.profileBackups) {
          await localStore.importVerifiedProfileBackup(backup);
        }
        await appendRestoredBatterySamples(verified.batteryHistory);
        const [loadedLoadouts, loadedBattery] = await Promise.all([
          localStore.listQuickSetLoadouts(),
          localStore.listBatterySamples(undefined, 180),
        ]);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Pulled profile snapshot (${verified.sha256Hex.slice(0, 12)}...) from Google Drive appDataFolder`,
        });
        set({
          customLoadouts: loadedLoadouts.filter((item) => !item.builtIn),
          batteryHistory: loadedBattery,
          googleDriveLastSyncedAt: verified.exportedAtUtc,
          statusMessage:
            get().locale === "tr"
              ? `Google Drive appDataFolder'dan ${verified.deviceShadows.length} profil ve ${verified.quicksetLoadouts.length} QuickSet geri yüklendi.`
              : `Restored ${verified.deviceShadows.length} profiles and ${verified.quicksetLoadouts.length} QuickSets from Google Drive appDataFolder.`,
        });
      } catch (err) {
        set({
          googleDriveConnected: googleDriveSyncProvider.isConnected(),
          statusMessage: formatActionError(err, get().locale),
        });
      }
    },

    uploadMediaToGoogleDrive: async (blob, fileName, folder) => {
      try {
        const res = await googleDriveSyncProvider.uploadMediaBlob({
          blob,
          fileName,
          folder,
        });
        const files = await googleDriveSyncProvider.listMediaFiles(folder).catch(() => []);
        await localStore.appendAuditEntry({
          category: "byos_sync",
          severity: "info",
          summary: `Uploaded ${res.name} to Google Drive webGG/${folder} (drive.file)`,
        });
        set({
          googleDriveLastSyncedAt: res.uploadedAtUtc,
          googleDriveMediaFiles: files,
          statusMessage:
            get().locale === "tr"
              ? `Google Drive (webGG/${folder}) içine yüklendi: ${res.name}`
              : `Uploaded to Google Drive (webGG/${folder}): ${res.name}`,
        });
        return res;
      } catch (err) {
        set({
          googleDriveConnected: googleDriveSyncProvider.isConnected(),
          statusMessage: formatActionError(err, get().locale),
        });
        return null;
      }
    },

    refreshGoogleDriveMedia: async (folder = "Moments") => {
      try {
        const files = await googleDriveSyncProvider.listMediaFiles(folder);
        set({ googleDriveMediaFiles: files });
      } catch (err) {
        set({ statusMessage: formatActionError(err, get().locale) });
      }
    },

    resetForTests: async (dbName) => {
      stopAllStreamSchedulers();
      prismPushInFlight = false;
      apexTempRgbApplied = false;
      if (visibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", visibilityHandler);
        visibilityHandler = null;
      }
      hotplugUnsubscribe?.();
      hotplugUnsubscribe = null;
      if (typeof window !== "undefined" && pointerActivityHandler) {
        window.removeEventListener("pointermove", pointerActivityHandler);
        pointerActivityHandler = null;
      }
      lastPointerMoveMs = 0;
      lastMouseBatteryPollMs.clear();
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      heartbeatInFlight = false;
      for (const timer of disconnectRetryTimers) {
        clearTimeout(timer);
      }
      disconnectRetryTimers.clear();
      for (const unsub of dualSenseTelemetryUnsubs.values()) {
        unsub();
      }
      dualSenseTelemetryUnsubs.clear();
      if (rumbleStopTimer !== null) {
        clearTimeout(rumbleStopTimer);
        rumbleStopTimer = null;
      }
      stopDualSenseLightbarTimer();
      firewall.setDualSenseNvsWriteUnlocked(false);
      dualSenseAudio.stopMicTest();
      dualSenseAudio.stopAudioToHaptics();
      dualSensePollingTracker.reset();
      dualSenseButtonTracker.reset();
      dualSenseTouchTracker.reset();
      lastDualSenseLightbarSyncMs = 0;
      dualSensePrismSyncInFlight = false;
      for (const unsub of asyncUnsubscribers.values()) {
        unsub();
      }
      asyncUnsubscribers.clear();
      asyncSubscribedTransportIds.clear();
      for (const att of attachedRuntimes.values()) {
        att.demuxer.dispose();
      }
      attachedRuntimes.clear();
      asyncChannels.clear();
      asyncTransportsByFamily.clear();
      asyncChannelsByTransportId.clear();
      transportIdToHid.clear();
      hidChannelRuntimes = new WeakMap<HIDDevice, Map<HidChannelKind, string>>();
      trackedHidDevices.clear();
      logicalRuntimes.clear();
      lastFocusedLogicalId = null;
      for (const dev of logicalManager.listLogicalDevices()) {
        for (const t of Object.values(dev.transportsByMode)) {
          if (t) logicalManager.detachTransport(t.id);
        }
      }
      await localStore.close();
      localStore = new WebGGLocalStore(dbName ? { dbName } : {});
      set({
        devices: [],
        focusedLogicalId: null,
        drawerOpen: false,
        selectedKeyIds: ["W", "A", "S", "D"],
        activeSlot: 2,
        profileName: "Default 1",
        decodedKeys: DEFAULT_KEYS,
        pollingByte: 0x01,
        protectionDurationMs: 120,
        primaryBindings: [],
        fnMetaBindings: [],
        rapidTapEnabled: false,
        rapidTapPairs: DEFAULT_RAPID_TAP_PAIRS,
        perKeyRgb: {},
        qckPrismRgbZones: DEFAULT_QCK_PRISM_RGB,
        qckPrismBrightness: 0xff,
        activeArena9Status: DEFAULT_ARENA9_STATUS,
        arena9RgbZones: DEFAULT_ARENA9_RGB,
        activeDualSenseIdentity: null,
        activeDualSenseTelemetry: null,
        activeDualSenseOutput: DEFAULT_DUALSENSE_OUTPUT_STATE,
        activeDualSenseAudioStatus: dualSenseAudio.getStatus(),
        dualSenseProductId: DUALSENSE_PRODUCT_ID,
        dualSensePolling: EMPTY_DUALSENSE_POLLING_SNAPSHOT,
        dualSenseButtonStats: dualSenseButtonTracker.getSnapshot(false),
        dualSenseTouchSnapshot: dualSenseTouchTracker.getSnapshot(),
        dualSenseDynamicLightbarMode: "static",
        dualSensePrismSync: false,
        dualSenseSceneShortcuts: true,
        dualSenseBtSlotAliases: {},
        dualSenseAudioToHapticsConfig: DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
        dualSenseAudioBands: { bass: 0, mid: 0, treble: 0, rms: 0 },
        dualSenseNvsUnlocked: false,
        dualSenseEdgeProfiles: [],
        dualSenseMicActive: false,
        dualSenseMicLevel: 0,
        batteryHistory: [],
        byosDirectoryName: null,
        byosLastSyncedAt: null,
        googleDriveConnected: false,
        googleDriveLastSyncedAt: null,
        googleDriveMediaFiles: [],
        streamingPolicy: "smartBattery",
        streamingActive: false,
        streamingPaused: false,
        activeScenePreset: null,
        customLoadouts: [],
        activeLoadoutId: null,
        prismTemplateId: "rainbow_wave",
        prismPlacements: [],
        prismStreamingActive: false,
        sonarConnectedDevices: [],
        aimConnectedMice: [],
        activeShadow: null,
        activeButtons: null,
        activeNovaStatus: DEFAULT_NOVA_STATUS,
        novaWirelessSpeedMode: "speed",
        novaLineOutMode: "speakers",
        novaOledBrightness: 6,
        novaOledBitmap128x64: null,
        exportedJson: null,
        parsedIncoming: null,
        schemaDiff: null,
        dirtyRam: false,
        canUndo: false,
        timeline: [],
        auditLogs: [],
        pendingSiblingPrompt: null,
        statusMessage: "",
      });
    },
  };
});
