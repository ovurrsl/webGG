import "fake-indexeddb/auto";
import {
  ChannelGate,
  PacketDemuxer,
  SafetyFirewall,
  SleepCommandQueue,
  WebGGLocalStore,
} from "@webgg/core";
import {
  createDualSenseBluetoothMock,
  createDualSenseEdgeUsbMock,
  createDualSenseUsbMock,
  DUALSENSE_EDGE_PRODUCT_ID,
  type ITransport,
  MockTransport,
} from "@webgg/transport";
import { describe, expect, it } from "vitest";
import {
  computeDualSenseEdgeProfileCrc,
  computeDualSenseEdgeReportCrc,
  computeDualSenseEdgeStickCurve,
  createDefaultDualSenseEdgeStick,
  createNewDualSenseEdgeProfile,
  DualSenseDriver,
  detectDualSenseEdgeCurveIndex,
  detectDualSenseEdgeDeadzonePct,
  encodeDualSenseEdgeClear0x68,
  encodeDualSenseEdgeProfileParts,
  exportDualSenseEdgeProfileJson,
  parseDualSenseEdgeProfileJson,
  parseDualSenseEdgeSlot,
  verifyDualSenseEdgeReportCrc,
} from "../index.js";

function createTestContext(transport: ITransport, firewall: SafetyFirewall) {
  const demuxer = new PacketDemuxer(transport);
  const gate = new ChannelGate(transport, demuxer, firewall, { minIntervalMs: 0 });
  const localStore = new WebGGLocalStore({ dbName: `ds-edge-test-${Math.random()}` });
  const sleepQueue = new SleepCommandQueue();
  return {
    demuxer,
    localStore,
    ctx: {
      logicalId: "controller-dualsense",
      transport,
      gate,
      localStore,
      sleepQueue,
    },
  };
}

describe("DualSense Edge (0x0DF2) 4-slot onboard profile codec & driver", () => {
  it("computes stick curves, detects curve index/deadzone, and round-trips binary + CRC-32 faithfully", () => {
    // Curve + deadzone math
    const quickCurve = computeDualSenseEdgeStickCurve(1, 8, 10);
    expect(detectDualSenseEdgeDeadzonePct(quickCurve)).toBe(10);
    expect(detectDualSenseEdgeCurveIndex(1, quickCurve)).toBe(8);

    const preciseZeroDz = computeDualSenseEdgeStickCurve(2, 3, 0);
    expect(detectDualSenseEdgeDeadzonePct(preciseZeroDz)).toBe(0);
    expect(detectDualSenseEdgeCurveIndex(2, preciseZeroDz)).toBe(3);

    // Build a rich profile with >27 UTF-16LE chars (Turkish + ASCII) spanning Part 0 and Part 1
    const base = createNewDualSenseEdgeProfile("Çevik FPS Rekabetçi Şablonu — 40 Karakter", 0x60);
    const customMapping = Array.from({ length: 16 }, (_, i) => i);
    customMapping[14] = 5; // Left Paddle -> Cross
    customMapping[15] = 4; // Right Paddle -> Circle

    // Include sentinel unknown bytes inside rawParts to verify preservation
    const sentinelP0 = new Uint8Array(64);
    const sentinelP1 = new Uint8Array(64);
    const sentinelP2 = new Uint8Array(64);
    sentinelP0[4] = 0xab;
    sentinelP2[45] = 0xcd;

    const richProfile = {
      ...base,
      leftJoystick: createDefaultDualSenseEdgeStick(1, 7, 8),
      rightJoystick: createDefaultDualSenseEdgeStick(2, 2, 0),
      leftTrigger: { min: 5, max: 90 },
      rightTrigger: { min: 10, max: 110 },
      buttonMapping: customMapping,
      rawParts: [sentinelP0, sentinelP1, sentinelP2] as const,
    };

    const tsMs = 1_765_432_109_876;
    const encoded = encodeDualSenseEdgeProfileParts(richProfile, 0x60, tsMs);

    expect(encoded.selector).toBe(0x60);
    expect(encoded.wireParts).toHaveLength(3);
    expect(encoded.webHidPayloads).toHaveLength(3);
    for (let i = 0; i < 3; i++) {
      const part = encoded.wireParts[i];
      const payload = encoded.webHidPayloads[i];
      expect(part?.byteLength).toBe(64);
      expect(payload?.byteLength).toBe(63);
      expect(part?.[0]).toBe(0x60);
      expect(part?.[1]).toBe(i);
      if (part) {
        expect(verifyDualSenseEdgeReportCrc(part)).toBe(true);
        expect(computeDualSenseEdgeReportCrc(part)).toBe(encoded.reportCrcs[i]);
      }
    }

    // Whole-profile 170B CRC-32 matches Part 2 bytes 56..59
    const p2View = new DataView(encoded.wireParts[2].buffer);
    expect(p2View.getUint32(56, true)).toBe(computeDualSenseEdgeProfileCrc(encoded.wireParts));
    expect(encoded.profileCrc).toBe(p2View.getUint32(56, true));

    // Unknown raw bytes preserved across encode
    expect(encoded.wireParts[0][4]).toBe(0xab);
    expect(encoded.wireParts[2][45]).toBe(0xcd);

    // Round-trip parse as if read back from 0x73..0x75 (Square slot)
    const readBackParts: [Uint8Array, Uint8Array, Uint8Array] = [
      encoded.wireParts[0].slice(),
      encoded.wireParts[1].slice(),
      encoded.wireParts[2].slice(),
    ];
    readBackParts[0][0] = 0x73;
    readBackParts[1][0] = 0x74;
    readBackParts[2][0] = 0x75;
    for (const part of readBackParts) {
      part.fill(0, 60, 64);
      new DataView(part.buffer).setUint32(60, computeDualSenseEdgeReportCrc(part), true);
    }

    const decoded = parseDualSenseEdgeSlot(readBackParts, 0x73);
    expect(decoded.empty).toBe(false);
    expect(decoded.profileButtonSelector).toBe(0x60);
    expect(decoded.label).toBe("Çevik FPS Rekabetçi Şablonu — 40 Karakte"); // max 40 UTF-16LE chars
    expect(decoded.id).toBe(richProfile.id);
    expect(decoded.leftJoystick.profileId).toBe(1);
    expect(decoded.leftJoystick.curveValues).toEqual(richProfile.leftJoystick.curveValues);
    expect(decoded.rightJoystick.profileId).toBe(2);
    expect(decoded.rightJoystick.curveValues).toEqual(richProfile.rightJoystick.curveValues);
    expect(decoded.leftTrigger).toEqual({ min: 5, max: 90 });
    expect(decoded.rightTrigger).toEqual({ min: 10, max: 110 });
    expect(decoded.buttonMapping[14]).toBe(5);
    expect(decoded.buttonMapping[15]).toBe(4);
    expect(decoded.savedTimestampMs).toBe(tsMs);

    // Clear payload format
    const clearSquare = encodeDualSenseEdgeClear0x68(0x60);
    const clearCross = encodeDualSenseEdgeClear0x68(0x61);
    const clearCircle = encodeDualSenseEdgeClear0x68(0x62);
    expect(clearSquare.byteLength).toBe(63);
    expect(clearSquare[0]).toBe(2);
    expect(clearCross[0]).toBe(3);
    expect(clearCircle[0]).toBe(4);
    expect(clearSquare.slice(1).every((b) => b === 0)).toBe(true);
  });

  it("round-trips edge-config.com interchangeable JSON format", () => {
    const original = createNewDualSenseEdgeProfile("Valorant Entry", 0x61);
    const json = exportDualSenseEdgeProfileJson({
      ...original,
      leftJoystick: createDefaultDualSenseEdgeStick(4, 9, 5),
      leftTrigger: { min: 12, max: 100 },
      buttonMapping: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 6, 7],
    });
    const parsed = parseDualSenseEdgeProfileJson(json);
    expect(parsed.label).toBe("Valorant Entry");
    expect(parsed.leftJoystick.profileId).toBe(4);
    expect(parsed.leftTrigger).toEqual({ min: 12, max: 100 });
    expect(parsed.buttonMapping[14]).toBe(6);
    expect(parsed.buttonMapping[15]).toBe(7);
  });

  it("reads, writes (with backup + CRC-32 + readback + audit), and clears Edge slots via DualSenseDriver", async () => {
    const transport = createDualSenseEdgeUsbMock();
    await transport.open();
    const firewall = new SafetyFirewall();
    const { demuxer, localStore, ctx } = createTestContext(transport, firewall);
    const driver = new DualSenseDriver(ctx);

    // Initial read of 4 slots (0x70..0x7B)
    const initial = await driver.readEdgeProfiles();
    expect(initial).toHaveLength(4);
    expect(initial[0]?.profileButtonSelector).toBe(0x63);
    expect(initial[0]?.label).toBe("Default");
    expect(initial[1]?.profileButtonSelector).toBe(0x60);
    expect(initial[1]?.label).toBe("FPS Competitive");
    expect(initial[2]?.profileButtonSelector).toBe(0x61);
    expect(initial[2]?.label).toBe("Precision Aim");
    expect(initial[3]?.profileButtonSelector).toBe(0x62);
    expect(initial[3]?.empty).toBe(true);

    // Write custom profile to previously empty FN + Circle (0x62) slot
    const customCircle = {
      ...createNewDualSenseEdgeProfile("CS2 Flick", 0x62),
      leftJoystick: createDefaultDualSenseEdgeStick(1, 9, 6),
      rightJoystick: createDefaultDualSenseEdgeStick(2, 2, 0),
      leftTrigger: { min: 4, max: 80 },
      rightTrigger: { min: 4, max: 80 },
      buttonMapping: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 5, 4],
    };
    const written = await driver.writeEdgeProfile(0x62, customCircle);
    expect(written.verifiedProfile.empty).toBe(false);
    expect(written.verifiedProfile.label).toBe("CS2 Flick");
    expect(written.verifiedProfile.leftJoystick.profileId).toBe(1);
    expect(written.verifiedProfile.buttonMapping[14]).toBe(5);
    expect(written.verifiedProfile.buttonMapping[15]).toBe(4);
    expect(written.profileCrcHex).toMatch(/^0x[0-9A-F]{8}$/);
    expect(written.backupBlobSize).toBe(192);

    // Verify 3 parts sent via feature 0x62, IndexedDB backup saved, and audit log recorded
    const sent0x62 = transport.sentFeatures.filter((f) => f.reportId === 0x62);
    expect(sent0x62).toHaveLength(3);
    const backups = await localStore.listProfileBackups();
    expect(backups.length).toBeGreaterThanOrEqual(1);
    const logs = await localStore.listAuditEntries();
    expect(
      logs.some((entry) => entry.category === "hid_tx" && entry.summary.includes("0x62")),
    ).toBe(true);

    // Clear FN + Cross (0x61) slot via 0x68 and verify readback marks it empty
    await driver.clearEdgeProfile(0x61);
    const sent0x68 = transport.sentFeatures.filter((f) => f.reportId === 0x68);
    expect(sent0x68).toHaveLength(1);
    expect(sent0x68[0]?.payload[0]).toBe(3);

    const afterClear = await driver.readEdgeProfiles();
    expect(afterClear[2]?.profileButtonSelector).toBe(0x61);
    expect(afterClear[2]?.empty).toBe(true);
    expect(afterClear[3]?.label).toBe("CS2 Flick");

    demuxer.dispose();
    await transport.close();
  });

  it("refuses Edge onboard profile operations on standard DualSense (0x0CE6) or Bluetooth", async () => {
    const stdUsb = createDualSenseUsbMock();
    await stdUsb.open();
    const stdFw = new SafetyFirewall();
    const stdEnv = createTestContext(stdUsb, stdFw);
    const stdDriver = new DualSenseDriver(stdEnv.ctx);

    await expect(stdDriver.readEdgeProfiles()).rejects.toThrow(/0x0DF2/i);
    await expect(
      stdDriver.writeEdgeProfile(0x60, createNewDualSenseEdgeProfile("Blocked", 0x60)),
    ).rejects.toThrow(/0x0DF2/i);
    await expect(stdDriver.clearEdgeProfile(0x60)).rejects.toThrow(/0x0DF2/i);

    stdEnv.demuxer.dispose();
    await stdUsb.close();

    const btBase = createDualSenseBluetoothMock();
    const btSummary = btBase.getSummary();
    const btEdge = new MockTransport({
      ...btSummary,
      id: "mock-dualsense-edge-bt",
      productId: DUALSENSE_EDGE_PRODUCT_ID,
      productName: "DualSense Edge Wireless Controller",
    });
    await btEdge.open();
    const btFw = new SafetyFirewall();
    const btEnv = createTestContext(btEdge, btFw);
    const btDriver = new DualSenseDriver(btEnv.ctx);
    await expect(btDriver.readEdgeProfiles()).rejects.toThrow(/USB/i);
    await expect(
      btDriver.writeEdgeProfile(0x60, createNewDualSenseEdgeProfile("BT Blocked", 0x60)),
    ).rejects.toThrow(/USB/i);
    await expect(btDriver.clearEdgeProfile(0x60)).rejects.toThrow(/USB/i);

    btEnv.demuxer.dispose();
    await btEdge.close();
  });
});
