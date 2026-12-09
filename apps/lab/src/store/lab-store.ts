import {
  type AuditLogRecord,
  type ConnectionMode,
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlags,
  type Locale,
  LogicalDeviceManager,
  type LogicalDeviceSnapshot,
  type ProfileBackupRecord,
  requestPersistentStorage,
  type StoragePersistenceStatus,
  WebGGLocalStore,
  withFeatureFlag,
} from "@webgg/core";
import {
  getGrantedSteelSeriesDevices,
  type HidChannelKind,
  type ITransport,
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

interface LabRuntimeHandles {
  readonly manager: LogicalDeviceManager;
  readonly rawTransports: Map<string, ITransport>;
  readonly unsubscribers: Map<string, () => void>;
  readonly localStore: WebGGLocalStore;
}

function createHandles(): LabRuntimeHandles {
  return {
    manager: new LogicalDeviceManager(),
    rawTransports: new Map(),
    unsubscribers: new Map(),
    localStore: new WebGGLocalStore(),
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
  getLocalStore: () => WebGGLocalStore;
  resetForTest: () => void;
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
    try {
      const devices = await requestSteelSeriesDevice(channel);
      for (const dev of devices) {
        const transport = new WebHidTransport(dev, channel);
        await transport.open();
        attachSingleTransport(transport, set, get);
        const s = transport.getSummary();
        await handles.localStore.appendAuditEntry({
          category: "device_connect",
          severity: "info",
          productId: s.productId,
          summary: `Connected ${s.productName} (0x${s.productId.toString(16)}) channel=${channel} UP=0x${s.usagePage.toString(16)}`,
        });
      }
      set({
        statusAnnouncement: `Connected ${devices.length} device(s) on channel ${channel}.`,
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
    const granted = await getGrantedSteelSeriesDevices();
    let attachedCount = 0;
    for (const dev of granted) {
      try {
        const transport = new WebHidTransport(dev);
        await transport.open();
        attachSingleTransport(transport, set, get);
        attachedCount++;
      } catch {
        // Skip collections that are not SteelSeries vendor channels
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
  getLocalStore: () => handles.localStore,

  resetForTest: () => {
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
