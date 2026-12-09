import {
  type AuditLogRecord,
  ChannelGate,
  type ConnectionMode,
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlags,
  type Locale,
  LogicalDeviceManager,
  type LogicalDeviceSnapshot,
  PacketDemuxer,
  type ProfileBackupRecord,
  requestPersistentStorage,
  resolveDeviceByPid,
  SafetyFirewall,
  type StoragePersistenceStatus,
  WebGGLocalStore,
  withFeatureFlag,
} from "@webgg/core";
import {
  getGrantedSteelSeriesDevices,
  type HidChannelKind,
  type ITransport,
  isWebHidSupported,
  listAvailableChannels,
  requestSteelSeriesDevice,
  WebHidTransport,
} from "@webgg/transport";
import { create } from "zustand";
import { toHex } from "../lab/phase0-runners.js";

export interface LivePacketLogEntry {
  readonly id: string;
  readonly timestampUtc: string;
  readonly transportId: string;
  readonly channel: HidChannelKind;
  readonly direction: "IN" | "INFO" | "ERROR";
  readonly reportId: number;
  readonly text: string;
}

interface SharedChannelBundle {
  readonly gate: ChannelGate;
  readonly demuxer: PacketDemuxer;
}

interface LabRuntimeHandles {
  readonly manager: LogicalDeviceManager;
  readonly firewall: SafetyFirewall;
  readonly rawTransports: Map<string, ITransport>;
  readonly channelBundles: Map<string, SharedChannelBundle>;
  readonly unsubscribers: Map<string, () => void>;
  readonly localStore: WebGGLocalStore;
  disconnectListener: ((event: HIDConnectionEvent) => void) | null;
}

function createHandles(): LabRuntimeHandles {
  return {
    manager: new LogicalDeviceManager(),
    firewall: new SafetyFirewall(),
    rawTransports: new Map(),
    channelBundles: new Map(),
    unsubscribers: new Map(),
    localStore: new WebGGLocalStore(),
    disconnectListener: null,
  };
}

let handles = createHandles();

export interface LabState {
  locale: Locale;
  flags: FeatureFlags;
  logicalDevices: LogicalDeviceSnapshot[];
  rawTransportIds: string[];
  livePackets: LivePacketLogEntry[];
  backups: ProfileBackupRecord[];
  auditLogs: AuditLogRecord[];
  storageStatus: StoragePersistenceStatus | null;
  statusAnnouncement: string;
  cacheWarningLogicalIds: string[];

  setLocale: (locale: Locale) => void;
  setFlag: (key: FeatureFlagKey, value: boolean) => void;
  initStorage: () => Promise<void>;
  connectChannel: (channel: HidChannelKind) => Promise<void>;
  refreshGrantedDevices: () => Promise<void>;
  switchTransportMode: (logicalId: string, mode: ConnectionMode) => void;
  recordPacket: (entry: Omit<LivePacketLogEntry, "id" | "timestampUtc">) => void;
  clearLivePackets: () => void;
  verifyBackupById: (backupId: string) => Promise<void>;
  reloadStoreViews: () => Promise<void>;
  getRawTransport: (transportId: string) => ITransport | undefined;
  getChannelGate: (transportId: string) => ChannelGate | undefined;
  getLocalStore: () => WebGGLocalStore;
  resetForTest: () => void;
}

function isDeviceChannelAlreadyAttached(device: HIDDevice, channel: HidChannelKind): boolean {
  for (const transport of handles.rawTransports.values()) {
    if (
      transport instanceof WebHidTransport &&
      transport.rawDevice === device &&
      transport.getSummary().channel === channel
    ) {
      return true;
    }
  }
  return false;
}

function createSharedGateForTransport(transport: ITransport): SharedChannelBundle {
  const summary = transport.getSummary();
  const match = resolveDeviceByPid(summary.productId);
  const minIntervalMs = match?.entry.minCommandIntervalMs ?? 50;
  const rgbReleaseOpcode =
    match?.entry.family === "keyboard-apex-pro-gen3"
      ? summary.productId === 0x1644
        ? 0x62
        : 0x22
      : undefined;

  const demuxer = new PacketDemuxer(transport);
  const gate = new ChannelGate(
    transport,
    demuxer,
    handles.firewall,
    rgbReleaseOpcode !== undefined ? { minIntervalMs, rgbReleaseOpcode } : { minIntervalMs },
  );
  return { gate, demuxer };
}

function attachSingleTransport(
  transport: ITransport,
  set: (partial: Partial<LabState> | ((state: LabState) => Partial<LabState>)) => void,
  get: () => LabState,
): void {
  if (handles.rawTransports.has(transport.id)) return;
  handles.rawTransports.set(transport.id, transport);
  const summary = transport.getSummary();

  if (summary.channel === "control") {
    handles.manager.attachTransport(transport);
    handles.channelBundles.set(transport.id, createSharedGateForTransport(transport));
  }

  const unsub = transport.onInputReport((frame) => {
    get().recordPacket({
      transportId: transport.id,
      channel: summary.channel,
      direction: "IN",
      reportId: frame.reportId,
      text: toHex(frame.data, 32),
    });
  });
  handles.unsubscribers.set(transport.id, unsub);

  set({
    logicalDevices: handles.manager.listLogicalDevices(),
    rawTransportIds: [...handles.rawTransports.keys()],
  });
}

function detachByHidDevice(
  device: HIDDevice,
  set: (partial: Partial<LabState> | ((state: LabState) => Partial<LabState>)) => void,
  get: () => LabState,
): void {
  const toRemove: WebHidTransport[] = [];
  for (const t of handles.rawTransports.values()) {
    if (t instanceof WebHidTransport && t.rawDevice === device) {
      toRemove.push(t);
    }
  }
  if (toRemove.length === 0) return;

  for (const transport of toRemove) {
    const bundle = handles.channelBundles.get(transport.id);
    if (bundle) {
      bundle.demuxer.dispose();
      handles.channelBundles.delete(transport.id);
    }
    handles.unsubscribers.get(transport.id)?.();
    handles.unsubscribers.delete(transport.id);
    handles.rawTransports.delete(transport.id);
    handles.manager.detachTransport(transport.id);
    void transport.close().catch(() => undefined);
  }

  set({
    logicalDevices: handles.manager.listLogicalDevices(),
    rawTransportIds: [...handles.rawTransports.keys()],
    statusAnnouncement: `Disconnected ${device.productName || `0x${device.productId.toString(16)}`}.`,
  });

  void handles.localStore
    .appendAuditEntry({
      category: "device_disconnect",
      severity: "info",
      productId: device.productId,
      summary: `Disconnected ${device.productName || "SteelSeries"} (0x${device.productId.toString(16)})`,
    })
    .then(() => get().reloadStoreViews())
    .catch(() => undefined);
}

function ensureDisconnectListener(
  set: (partial: Partial<LabState> | ((state: LabState) => Partial<LabState>)) => void,
  get: () => LabState,
): void {
  if (!isWebHidSupported() || handles.disconnectListener) return;
  const listener = (event: HIDConnectionEvent) => {
    detachByHidDevice(event.device, set, get);
  };
  navigator.hid.addEventListener("disconnect", listener);
  handles.disconnectListener = listener;
}

export const useLabStore = create<LabState>((set, get) => ({
  locale: "tr",
  flags: DEFAULT_FEATURE_FLAGS,
  logicalDevices: [],
  rawTransportIds: [],
  livePackets: [],
  backups: [],
  auditLogs: [],
  storageStatus: null,
  statusAnnouncement: "",
  cacheWarningLogicalIds: [],

  setLocale: (locale) => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
    set({ locale });
  },

  setFlag: (key, value) => {
    set((state) => ({ flags: withFeatureFlag(state.flags, key, value) }));
  },

  initStorage: async () => {
    ensureDisconnectListener(set, get);
    const status = await requestPersistentStorage();
    set({ storageStatus: status });
    await handles.localStore.appendAuditEntry({
      category: "storage_persist",
      severity: "info",
      summary: `storage.persist supported=${String(status.supported)} persisted=${String(status.persisted)}`,
    });
    await get().reloadStoreViews();
  },

  connectChannel: async (channel) => {
    ensureDisconnectListener(set, get);
    try {
      const devices = await requestSteelSeriesDevice(channel);
      let newlyOpened = 0;
      for (const dev of devices) {
        // Check BEFORE calling open() so repeat connect never leaks duplicate inputreport listeners
        if (isDeviceChannelAlreadyAttached(dev, channel)) continue;
        const transport = new WebHidTransport(dev, channel);
        await transport.open();
        attachSingleTransport(transport, set, get);
        newlyOpened++;
        const s = transport.getSummary();
        await handles.localStore.appendAuditEntry({
          category: "device_connect",
          severity: "info",
          productId: s.productId,
          summary: `Connected ${s.productName} (0x${s.productId.toString(16)}) channel=${channel} UP=0x${s.usagePage.toString(16)}`,
        });
      }
      set({
        statusAnnouncement: `Connected ${newlyOpened} new device(s) on channel ${channel}.`,
      });
      await get().reloadStoreViews();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      get().recordPacket({
        transportId: "system",
        channel,
        direction: "ERROR",
        reportId: 0,
        text: message,
      });
      set({ statusAnnouncement: message });
    }
  },

  refreshGrantedDevices: async () => {
    ensureDisconnectListener(set, get);
    const granted = await getGrantedSteelSeriesDevices();
    let attachedCount = 0;
    for (const dev of granted) {
      // Attach ALL available SteelSeries channels (handles multi-collection Linux hidraw cleanly)
      for (const channel of listAvailableChannels(dev.collections)) {
        if (isDeviceChannelAlreadyAttached(dev, channel)) continue;
        try {
          const transport = new WebHidTransport(dev, channel);
          await transport.open();
          attachSingleTransport(transport, set, get);
          attachedCount++;
        } catch {
          // Skip collections that fail to open (e.g., Windows write-blocked 0xFF00)
        }
      }
    }
    set({ statusAnnouncement: `Scanned granted devices (${attachedCount} opened).` });
  },

  switchTransportMode: (logicalId, mode) => {
    const res = handles.manager.selectTransportMode(logicalId, mode);
    set((state) => {
      const nextWarnings = res.cacheSyncWarning
        ? [...new Set([...state.cacheWarningLogicalIds, logicalId])]
        : state.cacheWarningLogicalIds.filter((id) => id !== logicalId);
      return {
        logicalDevices: handles.manager.listLogicalDevices(),
        cacheWarningLogicalIds: nextWarnings,
        statusAnnouncement: `Switched ${logicalId} transport to ${mode}.`,
      };
    });
  },

  recordPacket: (entry) => {
    const item: LivePacketLogEntry = {
      ...entry,
      id: crypto.randomUUID(),
      timestampUtc: new Date().toISOString(),
    };
    set((state) => ({
      livePackets: [item, ...state.livePackets].slice(0, 200),
    }));
  },

  clearLivePackets: () => set({ livePackets: [] }),

  verifyBackupById: async (backupId) => {
    try {
      const verified = await handles.localStore.verifyAndRestoreBackup(backupId);
      set({
        statusAnnouncement: `Backup ${verified.id.slice(0, 8)} OK (SHA-256 & Schema 19 verified).`,
      });
      await get().reloadStoreViews();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ statusAnnouncement: message });
    }
  },

  reloadStoreViews: async () => {
    const [backups, auditLogs] = await Promise.all([
      handles.localStore.listProfileBackups(),
      handles.localStore.listAuditEntries(100),
    ]);
    set({ backups, auditLogs });
  },

  getRawTransport: (transportId) => handles.rawTransports.get(transportId),
  getChannelGate: (transportId) => handles.channelBundles.get(transportId)?.gate,
  getLocalStore: () => handles.localStore,

  resetForTest: () => {
    if (handles.disconnectListener && isWebHidSupported()) {
      navigator.hid.removeEventListener("disconnect", handles.disconnectListener);
    }
    for (const bundle of handles.channelBundles.values()) {
      bundle.demuxer.dispose();
    }
    for (const unsub of handles.unsubscribers.values()) unsub();
    void handles.localStore.close();
    handles = createHandles();
    if (typeof document !== "undefined") {
      document.documentElement.lang = "tr";
    }
    set({
      locale: "tr",
      flags: DEFAULT_FEATURE_FLAGS,
      logicalDevices: [],
      rawTransportIds: [],
      livePackets: [],
      backups: [],
      auditLogs: [],
      storageStatus: null,
      statusAnnouncement: "",
      cacheWarningLogicalIds: [],
    });
  },
}));
