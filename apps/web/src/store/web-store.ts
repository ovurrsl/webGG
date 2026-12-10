import {
  type Aerox3ButtonSlotBinding,
  type AuditLogRecord,
  ChannelGate,
  type ConnectionMode,
  type DeviceFamilyId,
  type DeviceShadowStateRecord,
  diffSchema19Profiles,
  exportSchema19BackupJson,
  exportShadowBackupJson,
  type Locale,
  LogicalDeviceManager,
  mergeSelectedSchema19Sections,
  PacketDemuxer,
  type ParsedBackupResult,
  parseAndVerifyBackupJson,
  requestPersistentStorage,
  resolveDeviceByPid,
  resolveSiblingModePid,
  SafetyFirewall,
  type Schema19VisualDiff,
  SleepCommandQueue,
  type TimelineUndoEntry,
  TimelineUndoManager,
  WebGGLocalStore,
} from "@webgg/core";
import {
  Aerox3Gen2Driver,
  Aerox5Driver,
  ApexProGen3Driver,
  type BatteryState,
  createDeviceDriver,
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  type DecodedSchema19KeyState,
  type DpiStage,
  ISO_UK_TKL_88_KEYS,
  isSleepNackError,
  NovaProDriver,
  type NovaProStatus,
  patchSchema19Profile,
  type RgbColor,
} from "@webgg/drivers";
import { Oled128x40Buffer } from "@webgg/effects";
import {
  getGrantedSteelSeriesDevices,
  type HidChannelKind,
  type ITransport,
  isWebHidSupported,
  listDeviceChannels,
  requestSteelSeriesDevice,
  subscribeWebHidHotplug,
  WebHidTransport,
} from "@webgg/transport";
import type {
  ApexStudioState,
  BentoDeviceCardItem,
  MouseStudioState,
  NovaProStudioState,
  StudioCameraPreset,
  StudioQualityTier,
  WebGGAccent,
  WebGGThemeMode,
} from "@webgg/ui";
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
  oledBitmap640: Uint8Array;
  rapidTapEnabled: boolean;
  mouseShadow: DeviceShadowStateRecord | null;
  mouseButtons: readonly Aerox3ButtonSlotBinding[] | null;
  novaStatus: NovaProStatus | null;
}

const DEFAULT_KEYS: readonly DecodedSchema19KeyState[] = Array.from({ length: 68 }, (_, idx) => ({
  physicalIndex: idx,
  actuationTenthsMm: 20,
  rtEnabled: false,
  rtTenthsMm: 2,
  protectionEnabled: true,
}));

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
  eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  autoOffMinutes: 30,
  micVolume: 100,
  micLedBrightness: 5,
  gainMode: "high",
};

let hidChannelRuntimes = new WeakMap<HIDDevice, Map<HidChannelKind, string>>();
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
let localStore = new WebGGLocalStore();
let hotplugUnsubscribe: (() => void) | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatInFlight = false;
let lastFocusedLogicalId: string | null = null;
const disconnectRetryTimers = new Set<ReturnType<typeof setTimeout>>();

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
      oledBitmap640: new Oled128x40Buffer().packVerticalPages640(),
      rapidTapEnabled: false,
      mouseShadow: null,
      mouseButtons: null,
      novaStatus: null,
    };
    logicalRuntimes.set(logicalId, rt);
  }
  return rt;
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
    const pid = snap.activeTransport.getSummary().productId;
    const sibling = resolveSiblingModePid(pid);
    const ungrantedSiblingMode =
      sibling && !snap.availableModes.includes(sibling.siblingMode) ? sibling.siblingMode : null;
    return {
      logicalId: snap.logicalId,
      displayName: snap.displayName,
      family,
      firmware: rt.firmware,
      activeMode: snap.activeMode,
      availableModes: snap.availableModes,
      ungrantedSiblingMode,
      batteryPercent,
      isCharging: rt.battery?.isCharging ?? false,
      sleeping: isWired
        ? false
        : rt.battery?.connectionState === "connected_sleeping" ||
          rt.sleepQueue.getPendingCount() > 0,
      queuedCount: isWired ? 0 : rt.sleepQueue.getPendingCount(),
      dirtyRam: rt.dirtyRam,
      firstWriteConfirmed: rt.mouseShadow?.firstWriteConfirmed ?? false,
      requiresFirstWriteConfirm:
        family === "mouse-aerox5-wireless"
          ? true
          : family === "mouse-aerox3-gen2"
            ? false
            : undefined,
      isWave3ReadOnly: snap.catalog?.wave === 3,
    };
  });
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
  readonly overviewMode: "desk" | "bento";
  readonly studioQuality: StudioQualityTier;
  readonly cameraPreset: StudioCameraPreset;
  readonly deskApexState: ApexStudioState | undefined;
  readonly deskMouseState: MouseStudioState | undefined;
  readonly deskNovaProState: NovaProStudioState | undefined;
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
  readonly pendingSiblingPrompt: PendingSiblingPrompt | null;
  readonly statusMessage: string;

  setLocale(locale: Locale): void;
  setTheme(theme: WebGGThemeMode): void;
  setAccent(accent: WebGGAccent): void;
  setOverviewMode(mode: "desk" | "bento"): void;
  setStudioQuality(quality: StudioQualityTier): void;
  setCameraPreset(preset: StudioCameraPreset): void;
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
  commitMouseFlash(): Promise<void>;
  setNovaAncMode(mode: "off" | "anc" | "transparency"): Promise<void>;
  setNovaSidetone(level: 0 | 1 | 2 | 3): Promise<void>;
  setNovaEqBands(bandsDb: readonly number[]): Promise<void>;
  setNovaEqPreset(presetIdx: number): Promise<void>;
  setNovaGainMode(mode: "low" | "high"): Promise<void>;
  flushSleepQueue(logicalId: string): Promise<void>;
  resetForTests(dbName?: string): Promise<void>;
}

function defaultShadowFor(
  logicalId: string,
  snapFamily: BentoDeviceCardItem["family"],
): DeviceShadowStateRecord {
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

export const useWebStore = create<WebAppState>((set, get) => {
  const syncViewState = (statusMessage?: string) => {
    const focusedId = get().focusedLogicalId;
    const rt = focusedId ? getOrCreateLogicalRuntime(focusedId) : null;
    const snap = focusedId ? logicalManager.getLogicalDevice(focusedId) : null;

    const apexSnap = logicalManager.getLogicalDevice("keyboard-apex-pro-gen3");
    const apexRt = apexSnap ? getOrCreateLogicalRuntime(apexSnap.logicalId) : null;
    const apexKey = apexRt ? (apexRt.decodedKeys[16] ?? apexRt.decodedKeys[0]) : undefined;
    const deskApexState: ApexStudioState | undefined = apexRt
      ? {
          selectedKeyIds: get().selectedKeyIds,
          keyStates: apexRt.decodedKeys,
          currentActuationTenthsMm: apexKey?.actuationTenthsMm ?? 20,
          currentRtEnabled: apexKey?.rtEnabled ?? false,
          currentRtTenthsMm: apexKey?.rtTenthsMm ?? 2,
          currentProtectionEnabled: apexKey?.protectionEnabled ?? true,
          oledBitmap640: apexRt.oledBitmap640,
          onSelectKeys: (ids) => get().setSelectedKeys(ids),
        }
      : undefined;

    const mouseTargetId =
      focusedId === "mouse-aerox3-gen2" || focusedId === "mouse-aerox5-wireless"
        ? focusedId
        : (logicalManager.getLogicalDevice("mouse-aerox3-gen2")?.logicalId ??
          logicalManager.getLogicalDevice("mouse-aerox5-wireless")?.logicalId ??
          null);
    const mouseRt = mouseTargetId ? getOrCreateLogicalRuntime(mouseTargetId) : null;
    const rawZones = mouseRt?.mouseShadow?.rgbZones;
    const deskMouseState: MouseStudioState | undefined = mouseRt
      ? {
          dpiStages: mouseRt.mouseShadow?.dpiStages,
          activeDpiIndex: mouseRt.mouseShadow?.activeDpiIndex,
          rgbZones: [
            rawZones?.[0] ?? DEFAULT_AEROX3_RGB[0],
            rawZones?.[1] ?? DEFAULT_AEROX3_RGB[1],
            rawZones?.[2] ?? DEFAULT_AEROX3_RGB[2],
          ],
          batteryPercent: mouseRt.battery?.percent ?? null,
          isCharging: mouseRt.battery?.isCharging ?? false,
        }
      : undefined;

    const novaSnap = logicalManager.getLogicalDevice("headset-nova-pro");
    const novaRt = novaSnap ? getOrCreateLogicalRuntime(novaSnap.logicalId) : null;
    const deskNovaProState: NovaProStudioState | undefined = novaRt
      ? { status: novaRt.novaStatus ?? DEFAULT_NOVA_STATUS }
      : undefined;

    set({
      devices: buildDeviceCards(),
      deskApexState,
      deskMouseState,
      deskNovaProState,
      ...(rt
        ? {
            activeSlot: rt.activeSlot,
            profileName: rt.profileName,
            decodedKeys: rt.decodedKeys,
            oledBitmap640: rt.oledBitmap640,
            rapidTapEnabled: rt.rapidTapEnabled,
            dirtyRam: rt.dirtyRam,
            canUndo: rt.undoManager.canUndo(),
            timeline: [...rt.undoManager.getHistory()].reverse(),
            activeFirmware: rt.firmware,
            activeBattery: rt.battery,
            activeShadow:
              rt.mouseShadow ??
              (snap ? defaultShadowFor(snap.logicalId, snap.catalog?.family ?? null) : null),
            activeButtons: rt.mouseButtons,
            activeNovaStatus: rt.novaStatus ?? DEFAULT_NOVA_STATUS,
          }
        : {}),
      ...(statusMessage !== undefined ? { statusMessage } : {}),
    });
  };

  const checkAndSurfaceSiblingPrompt = async (
    productId: number,
    triggerReason: PendingSiblingPrompt["triggerReason"],
  ): Promise<void> => {
    const sibling = resolveSiblingModePid(productId);
    if (!sibling) return;
    const existingSnap = logicalManager.getLogicalDevice(sibling.entry.family);
    if (existingSnap?.availableModes.includes(sibling.siblingMode)) {
      return;
    }
    const granted = await getGrantedSteelSeriesDevices().catch(() => []);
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
      rt.battery = await driver.readConnectionAndBattery().catch(() => null);
    } else if (
      (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") &&
      (driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)
    ) {
      rt.battery = await driver.readBattery().catch(() => null);
    } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
      rt.novaStatus = await driver.readStatus().catch(() => rt.novaStatus ?? DEFAULT_NOVA_STATUS);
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
      rt.battery = await driver.readConnectionAndBattery().catch(() => null);
      if (rt.battery?.connectionState !== "connected_sleeping") {
        const profile = await driver.readSlotProfile(rt.activeSlot).catch(() => null);
        if (profile) {
          rt.profileName = profile.profileName;
          rt.baselineBlob = profile.rawBlob.slice();
          rt.workingBlob = profile.rawBlob.slice();
          rt.decodedKeys = profile.keys;
          rt.oledBitmap640 = profile.oledBitmap640.slice();
          rt.rapidTapEnabled = profile.rapidTapEnabled;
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
        rt.mouseShadow = existingShadow ?? defaultShadowFor(logicalId, family);
      }
      rt.battery = await driver.readBattery().catch(() => null);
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
        }
      }
    } else if (family === "headset-nova-pro" && driver instanceof NovaProDriver) {
      rt.novaStatus = await driver.readStatus().catch(() => DEFAULT_NOVA_STATUS);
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

    if (driver instanceof Aerox3Gen2Driver || driver instanceof ApexProGen3Driver) {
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
    const match = resolveDeviceByPid(summary.productId);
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
    const channelMap = hidChannelRuntimes.get(hidDevice);
    const match = resolveDeviceByPid(hidDevice.productId);
    const affectedLogicalIds = new Set<string>();

    if (channelMap) {
      for (const [channel, transportId] of channelMap.entries()) {
        transportIdToHid.delete(transportId);
        if (channel === "control") {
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
      hidChannelRuntimes.delete(hidDevice);
    }

    for (const logicalId of affectedLogicalIds) {
      const remaining = logicalManager.getLogicalDevice(logicalId);
      if (!remaining) {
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
  };

  return {
    locale: "tr",
    theme: "dark",
    accent: "amber",
    overviewMode: "desk",
    studioQuality: "balanced",
    cameraPreset: "overview",
    deskApexState: undefined,
    deskMouseState: undefined,
    deskNovaProState: undefined,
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
    pendingSiblingPrompt: null,
    statusMessage: "",

    setLocale: (locale) => set({ locale }),
    setTheme: (theme) => set({ theme }),
    setAccent: (accent) => set({ accent }),
    setOverviewMode: (overviewMode) => {
      runWithViewTransition(() => {
        set({ overviewMode });
      });
    },
    setStudioQuality: (studioQuality) => set({ studioQuality }),
    setCameraPreset: (cameraPreset) => set({ cameraPreset }),

    initStorageAndReconnect: async () => {
      await requestPersistentStorage();
      if (isWebHidSupported() && !hotplugUnsubscribe) {
        hotplugUnsubscribe = subscribeWebHidHotplug({
          onConnect: (hidDevice) => {
            void handleHotplugConnect(hidDevice);
          },
          onDisconnect: (hidDevice) => {
            void handleHotplugDisconnect(hidDevice);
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
              for (const snap of logicalManager.listLogicalDevices()) {
                if (snap.activeMode === "wireless" || snap.activeMode === "baseStation") {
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
      const hidDevices = await requestSteelSeriesDevice("control");
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
      }
    },

    connectAsyncChannel: async () => {
      const hidDevices = await requestSteelSeriesDevice("asyncEvent");
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
      }
      syncViewState("0xFFC1 Olay Akışı bağlandı");
    },

    connectNovaSyncChannel: async () => {
      const hidDevices = await requestSteelSeriesDevice("novaSync");
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
      }
      syncViewState("Nova Pro 0xFF00 Sync bağlandı");
    },

    scanGrantedDevices: async () => {
      const mocks =
        typeof window !== "undefined" ? window.__WEBGG_E2E_MOCKS__?.getTransports() : undefined;
      if (mocks && mocks.length > 0) {
        for (const t of mocks) {
          await ingestTransport(t);
        }
        return;
      }
      const hidDevices = await getGrantedSteelSeriesDevices();
      for (const hid of hidDevices) {
        await ingestHidDevice(hid);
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
      const sibling = resolveSiblingModePid(snap.activeTransport.getSummary().productId);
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
      lastFocusedLogicalId = logicalId;
      runWithViewTransition(() => {
        set({ focusedLogicalId: logicalId, cameraPreset: "overview" });
        syncViewState();
      });
      await refreshDeviceState(logicalId);
    },

    closeFocus: () => {
      lastFocusedLogicalId = null;
      runWithViewTransition(() => {
        set({ focusedLogicalId: null, drawerOpen: false, cameraPreset: "overview" });
      });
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

      try {
        await driver.applyLiveActuation(liveUpdates);
      } catch (err: unknown) {
        if (isSleepNackError(err)) {
          rt.sleepQueue.enqueue(
            "apex-act",
            `Actuation ${(tenthsMm / 10).toFixed(1)}mm`,
            false,
            () => driver.applyLiveActuation(liveUpdates),
          );
          rt.battery = {
            connectionState: "connected_sleeping",
            percent: rt.battery?.percent ?? null,
            isCharging: false,
            rawStatus: 0x0f,
            dockBatteryBars: null,
          };
        } else {
          throw err;
        }
      }

      if (rt.workingBlob) {
        const nextBlob = patchSchema19Profile(rt.workingBlob, {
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
      await driver.applyLiveRapidTrigger(
        descriptors.map((d) => ({
          hidUsage: d.hidUsage ?? 0,
          enabled,
          tenthsMm,
        })),
      );
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, {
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
      await driver.applyLiveProtection(
        descriptors.map((d) => ({ hidUsage: d.hidUsage ?? 0, enabled })),
      );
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
      const pairs = [{ hidA: 0x04, hidB: 0x07, mode: 0x01 }]; // A + D
      await driver.applyLiveRapidTap(enabled, pairs);
      rt.rapidTapEnabled = enabled;
      if (rt.workingBlob) {
        rt.workingBlob = patchSchema19Profile(rt.workingBlob, { rapidTap: { enabled, pairs } });
      }
      rt.dirtyRam = true;
      syncViewState();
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
      await driver.drawTemporaryOled(bitmap640);
      syncViewState("OLED önizleme gönderildi");
    },

    restoreApexOled: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      await driver.restoreOled();
      syncViewState("OLED varsayılana döndü");
    },

    revertApexRam: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.activateSlot(rt.activeSlot);
      await refreshDeviceState(id);
    },

    commitApexFlash: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof ApexProGen3Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      if (!rt.workingBlob) return;
      await driver.commitSlotFlash(rt.activeSlot, rt.workingBlob);
      rt.baselineBlob = rt.workingBlob.slice();
      rt.dirtyRam = false;
      syncViewState(`Slot ${rt.activeSlot} Flash kaydedildi`);
    },

    undoTimeline: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const prev = rt.undoManager.undo();
      if (!prev) return;
      rt.workingBlob = prev.snapshot.slice();
      const driver = createDriverForSnapshot(id);
      if (driver instanceof ApexProGen3Driver) {
        // Re-apply changed analog keys to RAM
        const descriptors = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && k.hidUsage !== null);
        const curDiff = rt.baselineBlob
          ? diffSchema19Profiles(rt.baselineBlob, rt.workingBlob)
          : null;
        rt.dirtyRam = Boolean(curDiff?.hasAnyChange);
        await driver
          .applyLiveActuation(
            descriptors.slice(0, 68).map((d) => ({
              hidUsage: d.hidUsage ?? 0,
              tenthsMm: 20,
            })),
          )
          .catch(() => undefined);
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
      } else if (rt.mouseShadow && snap?.catalog) {
        const json = await exportShadowBackupJson(snap.catalog.family, rt.mouseShadow);
        set({ exportedJson: json });
      }
    },

    previewIncomingJsonDiff: async (jsonText) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const rt = getOrCreateLogicalRuntime(id);
      const parsed = await parseAndVerifyBackupJson(jsonText);
      if (parsed.kind === "schema19" && rt.workingBlob) {
        const diff = diffSchema19Profiles(rt.workingBlob, parsed.blob);
        set({ parsedIncoming: parsed, schemaDiff: diff });
      }
    },

    applyDiffToRam: async () => {
      const id = get().focusedLogicalId;
      const parsed = get().parsedIncoming;
      if (!id || !parsed || parsed.kind !== "schema19") return;
      const rt = getOrCreateLogicalRuntime(id);
      if (!rt.workingBlob) return;
      const merged = mergeSelectedSchema19Sections(rt.workingBlob, parsed.blob, {
        applyActuationAndRt: true,
        applyRapidTap: true,
        applyProtection: true,
      });
      rt.workingBlob = merged;
      rt.dirtyRam = true;
      rt.undoManager.recordChange(`JSON Diff Uygulandı (${parsed.profileName})`, merged.slice());
      set({ parsedIncoming: null, schemaDiff: null });
      syncViewState("Diff RAM'e uygulandı");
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
      try {
        rt.mouseShadow = await driver.writeDpiStages(stages, activeIndex);
      } catch (err: unknown) {
        if (isSleepNackError(err)) {
          rt.sleepQueue.enqueue("mouse-dpi", `CPI Stage #${activeIndex + 1}`, false, async () => {
            rt.mouseShadow = await driver.writeDpiStages(stages, activeIndex);
          });
        } else {
          throw err;
        }
      }
      syncViewState();
    },

    writeMousePollingRate: async (wirelessHz, wiredHz) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      try {
        await driver.writePollingRate(wirelessHz, wiredHz);
        rt.mouseShadow = await localStore.getDeviceShadow(id);
      } catch (err: unknown) {
        if (isSleepNackError(err)) {
          rt.sleepQueue.enqueue("mouse-poll", `Polling ${wirelessHz} Hz`, false, () =>
            driver.writePollingRate(wirelessHz, wiredHz),
          );
        } else {
          throw err;
        }
      }
      syncViewState();
    },

    writeMouseRgbZones: async (zones) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      rt.mouseShadow = await driver.writeZoneRgb(zones);
      syncViewState();
    },

    commitMouseFlash: async () => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof Aerox3Gen2Driver || driver instanceof Aerox5Driver)) return;
      await driver.commitFlash();
      syncViewState("Fare Flash kaydedildi");
    },

    setNovaAncMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.setAncMode(mode);
      rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), ancMode: mode };
      syncViewState();
    },

    setNovaSidetone: async (level) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.setSidetone(level);
      rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), sidetoneLevel: level };
      syncViewState();
    },

    setNovaEqBands: async (bandsDb) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.setCustomEq(bandsDb);
      rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), eqBandsDb: bandsDb };
      syncViewState();
    },

    setNovaEqPreset: async (presetIdx) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      await driver.setEqPreset(presetIdx);
      syncViewState();
    },

    setNovaGainMode: async (mode) => {
      const id = get().focusedLogicalId;
      if (!id) return;
      const driver = createDriverForSnapshot(id);
      if (!(driver instanceof NovaProDriver)) return;
      const rt = getOrCreateLogicalRuntime(id);
      await driver.setGainMode(mode);
      rt.novaStatus = { ...(rt.novaStatus ?? DEFAULT_NOVA_STATUS), gainMode: mode };
      syncViewState();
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

    resetForTests: async (dbName) => {
      hotplugUnsubscribe?.();
      hotplugUnsubscribe = null;
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      heartbeatInFlight = false;
      for (const timer of disconnectRetryTimers) {
        clearTimeout(timer);
      }
      disconnectRetryTimers.clear();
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
        overviewMode: "desk",
        studioQuality: "balanced",
        cameraPreset: "overview",
        deskApexState: undefined,
        deskMouseState: undefined,
        deskNovaProState: undefined,
        focusedLogicalId: null,
        drawerOpen: false,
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
