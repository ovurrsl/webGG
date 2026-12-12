import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  BYOS_SYNC_FILENAME,
  BYOS_SYNC_SCHEMA,
  CURRENT_SCHEMA_VERSION,
  computeCrc32Ieee,
  createWorkspaceSyncSnapshot,
  type DirectoryHandleLike,
  LocalDirectorySyncProvider,
  parseAndVerifyWorkspaceSyncSnapshot,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  summarizeBatteryHealth,
  WebGGLocalStore,
} from "../index.js";

function makeValidSchema19Blob(tag: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(tag).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

function createMockDirectoryHandle(name: string): {
  handle: DirectoryHandleLike;
  files: Map<string, string>;
} {
  const files = new Map<string, string>();
  const handle: DirectoryHandleLike = {
    name,
    async getFileHandle(fileName, options) {
      if (!options?.create && !files.has(fileName)) {
        throw new DOMException("File not found", "NotFoundError");
      }
      return {
        async getFile() {
          return {
            async text() {
              return files.get(fileName) ?? "";
            },
          };
        },
        async createWritable() {
          let buf = "";
          return {
            async write(chunk: string) {
              buf += chunk;
            },
            async close() {
              files.set(fileName, buf);
            },
          };
        },
      };
    },
  };
  return { handle, files };
}

describe("Wave 3: IndexedDB v4 Battery Health History & BYOS Local Directory Sync", () => {
  it("upgrades v3 -> v4 non-destructively, caps batteryHistory ring buffer, and summarizes drain & charge cycles", async () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(4);
    const dbName = `webgg-v3-to-v4-${crypto.randomUUID()}`;

    const v3Store = new WebGGLocalStore({ dbName, targetSchemaVersion: 3 });
    await v3Store.putQuickSetLoadout({
      id: "custom-v3-keep",
      name: "V3 Preserved",
      gameTitle: "CS2",
      builtIn: false,
      mouseDpi: 1600,
      mousePollingHz: 4000,
      apexSlot: 2,
      apexActuationTenthsMm: 4,
      apexRapidTap: true,
      dacEqPresetId: null,
      prismTemplateId: null,
      oledBadgeText: null,
      updatedAtUtc: "2026-12-12T10:00:00.000Z",
    });
    await v3Store.close();

    const v4Store = new WebGGLocalStore({ dbName, maxBatterySamples: 4 });
    const loadouts = await v4Store.listQuickSetLoadouts();
    expect(loadouts.some((l) => l.id === "custom-v3-keep")).toBe(true);

    // Record 5 samples (ring buffer max=4 drops oldest)
    await v4Store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 100,
      isCharging: false,
      mode: "wireless",
      timestampUtc: "2026-12-12T08:00:00.000Z",
    });
    await v4Store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 90,
      isCharging: false,
      mode: "wireless",
      timestampUtc: "2026-12-12T09:00:00.000Z",
    });
    await v4Store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 80,
      isCharging: false,
      mode: "wireless",
      timestampUtc: "2026-12-12T10:00:00.000Z",
    });
    await v4Store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 75,
      isCharging: true,
      mode: "wired",
      timestampUtc: "2026-12-12T10:30:00.000Z",
    });
    await v4Store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 95,
      isCharging: true,
      mode: "wired",
      timestampUtc: "2026-12-12T11:00:00.000Z",
    });

    const samples = await v4Store.listBatterySamples("mouse-aerox3-gen2");
    expect(samples).toHaveLength(4);
    expect(samples[0]?.batteryPercent).toBe(90);
    expect(samples[3]?.batteryPercent).toBe(95);

    const summary = summarizeBatteryHealth(samples);
    expect(summary.sampleCount).toBe(4);
    expect(summary.minPercent).toBe(75);
    expect(summary.maxPercent).toBe(95);
    expect(summary.chargeTransitions).toBe(1);
    expect(summary.estimatedDrainPerHour).toBe(10);

    await v4Store.clearBatteryHistory();
    expect(await v4Store.listBatterySamples()).toHaveLength(0);
    await v4Store.close();
  });

  it("pushes and pulls SHA-256 verified BYOS workspace snapshots via LocalDirectorySyncProvider and rejects tampered JSON", async () => {
    const dbName = `webgg-byos-${crypto.randomUUID()}`;
    const store = new WebGGLocalStore({ dbName });

    await store.saveDeviceShadow({
      logicalId: "mouse-aerox3-gen2",
      deviceFamily: "mouse-aerox3-gen2",
      firstWriteConfirmed: true,
      dpiStages: [{ x: 1600, y: 1600, lod: 1 }],
      activeDpiIndex: 0,
      pollingWirelessHz: 4000,
      pollingWiredHz: 1000,
      rgbZones: [
        { r: 255, g: 82, b: 0 },
        { r: 255, g: 82, b: 0 },
        { r: 255, g: 82, b: 0 },
      ],
    });
    const backup = await store.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob: makeValidSchema19Blob("BYOS-Slot2"),
      note: "BYOS test backup",
    });
    await store.appendBatterySample({
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      batteryPercent: 84,
      isCharging: false,
      mode: "wireless",
    });

    const snapshot = await createWorkspaceSyncSnapshot({
      deviceShadows: await store.listDeviceShadows(),
      quicksetLoadouts: await store.listQuickSetLoadouts(),
      batteryHistory: await store.listBatterySamples(),
      profileBackups: await store.listProfileBackups(),
    });
    expect(snapshot.schema).toBe(BYOS_SYNC_SCHEMA);

    const { handle, files } = createMockDirectoryHandle("OneDrive-webGG");
    const provider = new LocalDirectorySyncProvider(handle);
    expect(provider.isConnected()).toBe(true);
    expect(await provider.pullSnapshot()).toBeNull();

    const syncedAt = await provider.pushSnapshot(snapshot);
    expect(syncedAt).toBe(snapshot.exportedAtUtc);
    expect(files.has(BYOS_SYNC_FILENAME)).toBe(true);

    const pulled = await provider.pullSnapshot();
    expect(pulled).not.toBeNull();
    const verified = await parseAndVerifyWorkspaceSyncSnapshot(JSON.stringify(pulled));
    expect(verified.deviceShadows).toHaveLength(1);
    expect(verified.batteryHistory).toHaveLength(1);
    expect(verified.profileBackups[0]?.id).toBe(backup.id);
    expect(verified.profileBackups[0]?.blob.byteLength).toBe(SCHEMA19_PROFILE_SIZE);

    // Tamper test: mutating a single field MUST fail SHA-256 verification
    const tampered = JSON.stringify({
      ...snapshot,
      payload: { ...snapshot.payload, batteryHistory: [] },
    });
    await expect(parseAndVerifyWorkspaceSyncSnapshot(tampered)).rejects.toThrow(
      /SHA-256 integrity verification/i,
    );

    const malformedPayload = {
      ...snapshot.payload,
      deviceShadows: [{ logicalId: "mouse-aerox3-gen2" }],
    };
    const malformedHash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(malformedPayload)),
    );
    const malformedHex = Array.from(new Uint8Array(malformedHash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    await expect(
      parseAndVerifyWorkspaceSyncSnapshot(
        JSON.stringify({ ...snapshot, sha256Hex: malformedHex, payload: malformedPayload }),
      ),
    ).rejects.toThrow(/device shadow/i);

    await store.close();
  });
});
