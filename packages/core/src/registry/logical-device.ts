import type { ITransport } from "@webgg/transport";
import {
  type ConnectionMode,
  type DeviceCatalogEntry,
  resolveDeviceByPid,
} from "./device-catalog.js";

export interface LogicalDeviceSnapshot {
  readonly logicalId: string;
  readonly displayName: string;
  readonly imagePath?: string | undefined;
  readonly catalog: DeviceCatalogEntry | null;
  readonly activeMode: ConnectionMode;
  readonly availableModes: readonly ConnectionMode[];
  readonly activeTransport: ITransport;
  readonly transportsByMode: Readonly<Partial<Record<ConnectionMode, ITransport>>>;
  readonly manuallySelected: boolean;
}

export interface TransportSwitchResult {
  readonly logicalId: string;
  readonly previousMode: ConnectionMode;
  readonly activeMode: ConnectionMode;
  readonly cacheSyncWarning: boolean;
}

interface InternalLogicalRecord {
  readonly logicalId: string;
  displayName: string;
  imagePath: string | undefined;
  readonly catalog: DeviceCatalogEntry | null;
  readonly transports: Map<ConnectionMode, ITransport>;
  activeMode: ConnectionMode;
  manuallySelected: boolean;
}

const MODE_PRIORITY: readonly ConnectionMode[] = ["wired", "baseStation", "wireless"];

function pickDefaultMode(transports: ReadonlyMap<ConnectionMode, ITransport>): ConnectionMode {
  for (const mode of MODE_PRIORITY) {
    if (transports.has(mode)) return mode;
  }
  const first = transports.keys().next().value;
  if (!first) {
    throw new Error("LogicalDevice has no attached transports.");
  }
  return first;
}

export class LogicalDeviceManager {
  private readonly records = new Map<string, InternalLogicalRecord>();
  private readonly transportToLogical = new Map<
    string,
    { logicalId: string; mode: ConnectionMode }
  >();

  attachTransport(transport: ITransport): LogicalDeviceSnapshot {
    const summary = transport.getSummary();
    const match = resolveDeviceByPid(summary.productId, summary.productName);
    const logicalId = match ? match.entry.family : `unknown:0x${summary.productId.toString(16)}`;
    const mode: ConnectionMode = match ? match.mode : "wired";

    let record = this.records.get(logicalId);
    if (!record) {
      record = {
        logicalId,
        displayName: match ? match.entry.displayName : summary.productName,
        imagePath: match ? match.entry.imagePath : undefined,
        catalog: match ? match.entry : null,
        transports: new Map(),
        activeMode: mode,
        manuallySelected: false,
      };
      this.records.set(logicalId, record);
    }

    const previousForMode = record.transports.get(mode);
    if (previousForMode && previousForMode.id !== transport.id) {
      this.transportToLogical.delete(previousForMode.id);
    }

    record.transports.set(mode, transport);
    this.transportToLogical.set(transport.id, { logicalId, mode });

    // Default to wired when cable is attached unless user manually pinned wireless
    if (!record.manuallySelected) {
      record.activeMode = pickDefaultMode(record.transports);
    }

    return this.toSnapshot(record);
  }

  detachTransport(transportId: string): void {
    const mapping = this.transportToLogical.get(transportId);
    if (!mapping) return;

    this.transportToLogical.delete(transportId);
    const record = this.records.get(mapping.logicalId);
    if (!record) return;

    record.transports.delete(mapping.mode);
    if (record.transports.size === 0) {
      this.records.delete(mapping.logicalId);
      return;
    }

    if (record.activeMode === mapping.mode) {
      record.manuallySelected = false;
      record.activeMode = pickDefaultMode(record.transports);
    }
  }

  selectTransportMode(logicalId: string, targetMode: ConnectionMode): TransportSwitchResult {
    const record = this.records.get(logicalId);
    if (!record) {
      throw new Error(`Unknown logical device "${logicalId}".`);
    }
    if (!record.transports.has(targetMode)) {
      throw new Error(
        `Transport mode "${targetMode}" is not currently connected for "${logicalId}".`,
      );
    }
    const previousMode = record.activeMode;
    record.activeMode = targetMode;
    record.manuallySelected = true;

    const cacheSyncWarning =
      Boolean(record.catalog?.hasReceiverCacheWarning) &&
      previousMode === "wired" &&
      targetMode === "wireless";

    return {
      logicalId,
      previousMode,
      activeMode: targetMode,
      cacheSyncWarning,
    };
  }

  updateResolvedIdentity(
    logicalId: string,
    patch: { readonly displayName?: string; readonly imagePath?: string },
  ): LogicalDeviceSnapshot | null {
    const record = this.records.get(logicalId);
    if (!record) return null;
    if (patch.displayName !== undefined && patch.displayName.trim().length > 0) {
      record.displayName = patch.displayName.trim();
    }
    if (patch.imagePath !== undefined && patch.imagePath.trim().length > 0) {
      record.imagePath = patch.imagePath.trim();
    }
    return this.toSnapshot(record);
  }

  getLogicalDevice(logicalId: string): LogicalDeviceSnapshot | null {
    const record = this.records.get(logicalId);
    return record ? this.toSnapshot(record) : null;
  }

  listLogicalDevices(): LogicalDeviceSnapshot[] {
    return [...this.records.values()].map((record) => this.toSnapshot(record));
  }

  private toSnapshot(record: InternalLogicalRecord): LogicalDeviceSnapshot {
    const activeTransport = record.transports.get(record.activeMode);
    if (!activeTransport) {
      throw new Error(`Active transport missing for "${record.logicalId}".`);
    }
    const availableModes = MODE_PRIORITY.filter((m) => record.transports.has(m));
    const transportsByMode: Partial<Record<ConnectionMode, ITransport>> = {};
    for (const [m, t] of record.transports.entries()) {
      transportsByMode[m] = t;
    }

    return {
      logicalId: record.logicalId,
      displayName: record.displayName,
      imagePath: record.imagePath,
      catalog: record.catalog,
      activeMode: record.activeMode,
      availableModes,
      activeTransport,
      transportsByMode,
      manuallySelected: record.manuallySelected,
    };
  }
}
