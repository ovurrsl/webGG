import type { DeviceShadowStateRecord, DualSensePersistedSettings } from "@webgg/core";
import { DUALSENSE_EDGE_PRODUCT_ID, detectDualSenseTransportFromSummary } from "@webgg/transport";
import type { ControllerDriverCapabilities, DriverContext } from "../capabilities.js";
import {
  DUALSENSE_EDGE_SLOTS,
  type DualSenseEdgeProfile,
  type DualSenseEdgeWritableSelector,
  computeDualSenseEdgeProfileCrc,
  encodeDualSenseEdgeClear0x68,
  encodeDualSenseEdgeProfileParts,
  parseDualSenseEdgeSlot,
} from "./dualsense-edge-profiles.js";
import {
  DEFAULT_DUALSENSE_OUTPUT_STATE,
  type DualSenseBluetoothAddress,
  type DualSenseCalibrationData,
  type DualSenseDeviceIdentity,
  type DualSenseExtInfo,
  type DualSenseFirmwareInfo,
  type DualSenseInputTelemetry,
  type DualSenseNvsStatus,
  type DualSenseOutputState,
  type DualSensePairingSlot,
  type DualSenseTransportMode,
  encodeDualSenseBtOutput0x31,
  encodeDualSenseBtPowerOff0x08,
  encodeDualSenseUsbOutput0x02,
  parseDualSenseBatteryMv0x81,
  parseDualSenseCalibration0x05,
  parseDualSenseExtInfo0x22,
  parseDualSenseFirmware0x20,
  parseDualSenseInputReport,
  parseDualSenseMac0x09,
  parseDualSenseNvsStatus0x81,
  parseDualSensePairingSlots0x0B,
  parseDualSenseSerialAndColor0x81,
} from "./dualsense-protocol.js";

const NVS_UNLOCK_MAGIC = new Uint8Array([0x03, 0x02, 101, 50, 64, 12]);
const NVS_LOCK_CMD = new Uint8Array([0x03, 0x01]);

export class DualSenseDriver implements ControllerDriverCapabilities {
  readonly family = "controller-dualsense" as const;
  private readonly ctx: DriverContext;
  private outputState: DualSenseOutputState = DEFAULT_DUALSENSE_OUTPUT_STATE;
  private btSequence = 0;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  getProductId(): number {
    return this.ctx.transport.getSummary().productId;
  }

  isEdgeController(): boolean {
    return this.getProductId() === DUALSENSE_EDGE_PRODUCT_ID;
  }

  getTransportMode(): DualSenseTransportMode {
    return detectDualSenseTransportFromSummary(this.ctx.transport.getSummary());
  }

  getOutputState(): DualSenseOutputState {
    return this.outputState;
  }

  /**
   * Reads Feature 0x05 IMU calibration & hardware identity (0x20 FW, 0x09 MAC,
   * and on USB also read-only 0x80->0x81 NVS status, serial/color, battery mV).
   * Reading Feature 0x05 also transitions Bluetooth DualSense from minimal 9B 0x01 to 77B 0x31 reports.
   */
  async readDeviceIdentity(): Promise<DualSenseDeviceIdentity> {
    return this.ctx.gate.runExclusive(async (session) => {
      const mode = this.getTransportMode();
      let firmware: DualSenseFirmwareInfo | null = null;
      let bluetooth: DualSenseBluetoothAddress | null = null;
      let pairingSlots: readonly DualSensePairingSlot[] = [];
      let extInfo: DualSenseExtInfo | null = null;
      let calibration: DualSenseCalibrationData | null = null;
      let serialNumber: string | null = null;
      let color: DualSenseDeviceIdentity["color"] = null;
      let batteryMillivolts: number | null = null;
      let nvsStatus: DualSenseNvsStatus = "unknown";

      try {
        const calBuf = await session.receiveFeature(0x05);
        calibration = parseDualSenseCalibration0x05(calBuf);
      } catch {
        // Optional fallback on restricted transports
      }

      try {
        const fwBuf = await session.receiveFeature(0x20);
        firmware = parseDualSenseFirmware0x20(fwBuf);
      } catch {
        // Feature 0x20 may not exist on older mocks
      }

      try {
        const extBuf = await session.receiveFeature(0x22);
        extInfo = parseDualSenseExtInfo0x22(extBuf);
      } catch {
        // Optional
      }

      try {
        const macBuf = await session.receiveFeature(0x09);
        bluetooth = parseDualSenseMac0x09(macBuf);
      } catch {
        // Optional
      }

      try {
        const slotBuf = await session.receiveFeature(0x0b);
        pairingSlots = parseDualSensePairingSlots0x0B(slotBuf, bluetooth?.hostMac ?? null);
      } catch {
        // Feature 0x0B available on DualSense firmware 2025/2026+
      }

      if (mode === "usb") {
        try {
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x80,
            payload: new Uint8Array([0x03, 0x03]),
          });
          nvsStatus = parseDualSenseNvsStatus0x81(await session.receiveFeature(0x81));
        } catch {
          // Non-fatal read query
        }

        try {
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x80,
            payload: new Uint8Array([0x01, 0x13]),
          });
          const ser = parseDualSenseSerialAndColor0x81(await session.receiveFeature(0x81));
          serialNumber = ser.serialNumber;
          color = ser.color;
        } catch {
          // Non-fatal
        }

        try {
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x80,
            payload: new Uint8Array([0x04, 0x03]),
          });
          batteryMillivolts = parseDualSenseBatteryMv0x81(await session.receiveFeature(0x81));
        } catch {
          // Non-fatal
        }
      }

      return {
        firmware,
        bluetooth,
        pairingSlots,
        extInfo,
        calibration,
        serialNumber,
        color,
        batteryMillivolts,
        nvsStatus,
      };
    });
  }

  async readShadow(): Promise<DeviceShadowStateRecord | null> {
    return this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
  }

  async saveShadow(
    state: DualSenseOutputState,
    extra?: {
      readonly dynamicLightbarMode?: DualSensePersistedSettings["dynamicLightbarMode"];
      readonly prismSyncEnabled?: boolean;
      readonly sceneShortcutsEnabled?: boolean;
      readonly btSlotAliases?: Readonly<Record<string, string>>;
    },
  ): Promise<DeviceShadowStateRecord> {
    const dualSenseSettings: DualSensePersistedSettings = {
      lightbar: state.lightbar,
      lightbarBrightness: state.lightbarBrightness,
      playerLeds: state.playerLeds,
      muteLed: state.muteLed,
      headphoneVolume: state.headphoneVolume,
      speakerVolume: state.speakerVolume,
      micVolume: state.micVolume,
      speakerPreampGain: state.speakerPreampGain,
      rumbleAttenuation: state.rumbleAttenuation,
      triggerAttenuation: state.triggerAttenuation,
      audioRoute: state.audioRoute,
      hapticLowPassFilter: state.hapticLowPassFilter,
      leftTrigger: state.leftTrigger as unknown as Record<string, unknown>,
      rightTrigger: state.rightTrigger as unknown as Record<string, unknown>,
      ...(extra?.dynamicLightbarMode !== undefined
        ? { dynamicLightbarMode: extra.dynamicLightbarMode }
        : {}),
      ...(extra?.prismSyncEnabled !== undefined
        ? { prismSyncEnabled: extra.prismSyncEnabled }
        : {}),
      ...(extra?.sceneShortcutsEnabled !== undefined
        ? { sceneShortcutsEnabled: extra.sceneShortcutsEnabled }
        : {}),
      ...(extra?.btSlotAliases !== undefined ? { btSlotAliases: { ...extra.btSlotAliases } } : {}),
    };
    return this.ctx.localStore.saveDeviceShadow({
      logicalId: this.ctx.logicalId,
      deviceFamily: this.family,
      firstWriteConfirmed: true,
      dpiStages: [],
      activeDpiIndex: 0,
      pollingWirelessHz: 250,
      pollingWiredHz: 1000,
      rgbZones: [state.lightbar],
      dualSenseSettings,
    });
  }

  async releaseLeds(): Promise<void> {
    await this.applyOutputState({ releaseLeds: true });
    this.outputState = { ...this.outputState, releaseLeds: false };
  }

  async powerOffBluetooth(): Promise<void> {
    if (this.getTransportMode() !== "bluetooth") {
      throw new Error("Bluetooth power-off (0x08) is only supported in Bluetooth mode.");
    }
    await this.ctx.gate.sendNoReply({
      reportType: "feature",
      reportId: 0x08,
      payload: encodeDualSenseBtPowerOff0x08(),
    });
  }

  async applyOutputState(patch: Partial<DualSenseOutputState>): Promise<DualSenseOutputState> {
    const nextState: DualSenseOutputState = {
      ...this.outputState,
      ...patch,
    };
    this.outputState = nextState;

    const mode = this.getTransportMode();
    if (mode === "bluetooth") {
      const seq = this.btSequence;
      this.btSequence = (this.btSequence + 1) & 0x0f;
      await this.ctx.gate.sendNoReply({
        reportType: "output",
        reportId: 0x31,
        payload: encodeDualSenseBtOutput0x31(nextState, seq),
      });
    } else {
      await this.ctx.gate.sendNoReply({
        reportType: "output",
        reportId: 0x02,
        payload: encodeDualSenseUsbOutput0x02(nextState),
      });
    }

    return nextState;
  }

  subscribeTelemetry(
    listener: (telemetry: DualSenseInputTelemetry, timestampMs: number) => void,
  ): () => void {
    return this.ctx.transport.onInputReport((frame) => {
      if (frame.reportId !== 0x01 && frame.reportId !== 0x31) return;
      listener(parseDualSenseInputReport(frame.reportId, frame.data), frame.timestampMs);
    });
  }

  /**
   * Step-by-step DualSense analog stick calibration (USB-only).
   * Permanent NVS commit requires `commitPermanent: true` AND `firewall.isDualSenseNvsWriteUnlocked()` === true.
   * When unlocking NVS, `try/finally` ALWAYS re-locks `[3, 1]` before exiting.
   */
  async runStickCalibration(options: {
    readonly kind: "center" | "range";
    readonly commitPermanent: boolean;
    readonly onSampleDelayMs?: number;
  }): Promise<{ readonly statusCode: number; readonly nvsStatus: DualSenseNvsStatus }> {
    if (this.getTransportMode() !== "usb") {
      throw new Error("DualSense NVS calibration requires a wired USB connection.");
    }

    const modeByte = options.kind === "center" ? 0x01 : 0x02;

    return this.ctx.gate.runExclusive(async (session) => {
      let nvsUnlockSent = false;
      try {
        if (options.commitPermanent) {
          // Requires SafetyFirewall.isDualSenseNvsWriteUnlocked() === true (set by double-confirmed opt-in)
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x80,
            payload: NVS_UNLOCK_MAGIC,
          });
          nvsUnlockSent = true;
        }

        // Start [1, 1, mode] — ChannelGate + SafetyFirewall enforces DUALSENSE_NVS_LOCKED if opt-in is false
        await session.sendNoReply({
          reportType: "feature",
          reportId: 0x82,
          payload: new Uint8Array([0x01, 0x01, modeByte]),
        });

        if (options.kind === "center") {
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x82,
            payload: new Uint8Array([0x03, 0x01, 0x01]),
          });
        } else if ((options.onSampleDelayMs ?? 0) > 0) {
          await new Promise((r) => setTimeout(r, options.onSampleDelayMs));
        }

        // Finish [2, 1, mode]
        await session.sendNoReply({
          reportType: "feature",
          reportId: 0x82,
          payload: new Uint8Array([0x02, 0x01, modeByte]),
        });

        const calReply = await session.receiveFeature(0x83);
        const statusCode = calReply[0] === 0x83 ? (calReply[3] ?? 0) : (calReply[2] ?? 0);

        if (nvsUnlockSent) {
          await session.sendNoReply({
            reportType: "feature",
            reportId: 0x80,
            payload: NVS_LOCK_CMD,
          });
          nvsUnlockSent = false;
        }

        await session.sendNoReply({
          reportType: "feature",
          reportId: 0x80,
          payload: new Uint8Array([0x03, 0x03]),
        });
        const nvsStatus = parseDualSenseNvsStatus0x81(await session.receiveFeature(0x81));
        return { statusCode, nvsStatus };
      } finally {
        if (nvsUnlockSent) {
          await session
            .sendNoReply({
              reportType: "feature",
              reportId: 0x80,
              payload: NVS_LOCK_CMD,
            })
            .catch(() => undefined);
        }
      }
    });
  }

  /**
   * Reads all 4 DualSense Edge (0x0DF2) onboard profile slots (0x70..0x7B, USB-only).
   */
  async readEdgeProfiles(): Promise<readonly DualSenseEdgeProfile[]> {
    if (!this.isEdgeController()) {
      throw new Error("Onboard 0x70..0x7B profile slots require DualSense Edge (PID 0x0DF2).");
    }
    if (this.getTransportMode() !== "usb") {
      throw new Error("DualSense Edge onboard profile reads require a wired USB connection.");
    }
    return this.ctx.gate.runExclusive(async (session) => {
      const profiles: DualSenseEdgeProfile[] = [];
      for (const slot of DUALSENSE_EDGE_SLOTS) {
        const p0 = await session.receiveFeature(slot.readBaseReportId);
        const p1 = await session.receiveFeature(slot.readBaseReportId + 1);
        const p2 = await session.receiveFeature(slot.readBaseReportId + 2);
        profiles.push(parseDualSenseEdgeSlot([p0, p1, p2], slot.readBaseReportId));
      }
      return profiles;
    });
  }

  /**
   * Writes a custom DualSense Edge onboard profile to slot 0x60 (Square), 0x61 (Cross),
   * or 0x62 (Circle) over USB. Automatically reads & backs up existing slot bytes to
   * audit log, validates per-report 0xA3 CRC-32 via SafetyFirewall, and reads back to verify.
   */
  async writeEdgeProfile(
    selector: DualSenseEdgeWritableSelector,
    profile: DualSenseEdgeProfile,
  ): Promise<{
    readonly verifiedProfile: DualSenseEdgeProfile;
    readonly profileCrcHex: string;
    readonly backupBlobSize: number;
  }> {
    if (!this.isEdgeController()) {
      throw new Error("DualSense Edge profile writes require PID 0x0DF2.");
    }
    if (this.getTransportMode() !== "usb") {
      throw new Error("DualSense Edge profile writes are strictly USB-only.");
    }
    const slotMeta = DUALSENSE_EDGE_SLOTS.find((s) => s.selector === selector);
    if (!slotMeta || slotMeta.readOnly) {
      throw new Error(`Invalid or read-only DualSense Edge slot 0x${selector.toString(16)}.`);
    }

    return this.ctx.gate.runExclusive(async (session) => {
      // 1. Read & backup current slot bytes before mutating onboard memory
      const prev0 = await session.receiveFeature(slotMeta.readBaseReportId);
      const prev1 = await session.receiveFeature(slotMeta.readBaseReportId + 1);
      const prev2 = await session.receiveFeature(slotMeta.readBaseReportId + 2);
      const backupBlob = new Uint8Array(prev0.byteLength + prev1.byteLength + prev2.byteLength);
      backupBlob.set(prev0, 0);
      backupBlob.set(prev1, prev0.byteLength);
      backupBlob.set(prev2, prev0.byteLength + prev1.byteLength);

      await this.ctx.localStore
        .saveProfileBackup({
          deviceFamily: this.family,
          productId: this.getProductId(),
          slot: slotMeta.clearCode ?? 0,
          blob: backupBlob,
          note: `Pre-write backup for DualSense Edge ${slotMeta.shortcut} (0x${selector.toString(16)})`,
        })
        .catch(() => undefined);

      const prevParsed = parseDualSenseEdgeSlot([prev0, prev1, prev2], slotMeta.readBaseReportId);
      const encoded = encodeDualSenseEdgeProfileParts(
        {
          ...profile,
          empty: false,
          profileButtonSelector: selector,
          rawParts: profile.rawParts ?? prevParsed.rawParts,
        },
        selector,
      );

      // 2. Write 3 CRC-32 validated feature reports via ChannelGate + SafetyFirewall
      for (const payload63 of encoded.webHidPayloads) {
        await session.sendNoReply({
          reportType: "feature",
          reportId: selector,
          payload: payload63,
        });
      }

      // 3. Read back to verify onboard persistence
      const rb0 = await session.receiveFeature(slotMeta.readBaseReportId);
      const rb1 = await session.receiveFeature(slotMeta.readBaseReportId + 1);
      const rb2 = await session.receiveFeature(slotMeta.readBaseReportId + 2);
      const verifiedProfile = parseDualSenseEdgeSlot([rb0, rb1, rb2], slotMeta.readBaseReportId);
      if (
        verifiedProfile.rawParts &&
        computeDualSenseEdgeProfileCrc(verifiedProfile.rawParts) !== encoded.profileCrc
      ) {
        throw new Error("DualSense Edge profile readback CRC did not match the written profile.");
      }
      const profileCrcHex = `0x${encoded.profileCrc.toString(16).toUpperCase().padStart(8, "0")}`;

      await this.ctx.localStore
        .appendAuditEntry({
          category: "hid_tx",
          severity: "info",
          deviceFamily: this.family,
          productId: this.getProductId(),
          summary: `DualSense Edge slot ${slotMeta.shortcut} (0x${selector.toString(16)}) written: "${verifiedProfile.label}" CRC=${profileCrcHex} (backup=${backupBlob.byteLength}B)`,
        })
        .catch(() => undefined);

      return {
        verifiedProfile,
        profileCrcHex,
        backupBlobSize: backupBlob.byteLength,
      };
    });
  }

  /**
   * Clears a custom DualSense Edge profile slot via Feature 0x68 (USB-only, backed up).
   */
  async clearEdgeProfile(selector: DualSenseEdgeWritableSelector): Promise<DualSenseEdgeProfile> {
    if (!this.isEdgeController()) {
      throw new Error("DualSense Edge profile clear requires PID 0x0DF2.");
    }
    if (this.getTransportMode() !== "usb") {
      throw new Error("DualSense Edge profile clear is strictly USB-only.");
    }
    const slotMeta = DUALSENSE_EDGE_SLOTS.find((s) => s.selector === selector);
    if (!slotMeta || slotMeta.readOnly) {
      throw new Error(`Cannot clear read-only DualSense Edge slot 0x${selector.toString(16)}.`);
    }

    return this.ctx.gate.runExclusive(async (session) => {
      const prev0 = await session.receiveFeature(slotMeta.readBaseReportId);
      const prev1 = await session.receiveFeature(slotMeta.readBaseReportId + 1);
      const prev2 = await session.receiveFeature(slotMeta.readBaseReportId + 2);
      const backupBlob = new Uint8Array(prev0.byteLength + prev1.byteLength + prev2.byteLength);
      backupBlob.set(prev0, 0);
      backupBlob.set(prev1, prev0.byteLength);
      backupBlob.set(prev2, prev0.byteLength + prev1.byteLength);
      await this.ctx.localStore
        .saveProfileBackup({
          deviceFamily: this.family,
          productId: this.getProductId(),
          slot: slotMeta.clearCode ?? 0,
          blob: backupBlob,
          note: `Pre-clear backup for DualSense Edge ${slotMeta.shortcut} (0x${selector.toString(16)})`,
        })
        .catch(() => undefined);

      const payload63 = encodeDualSenseEdgeClear0x68(selector);
      await session.sendNoReply({
        reportType: "feature",
        reportId: 0x68,
        payload: payload63,
      });

      const rb0 = await session.receiveFeature(slotMeta.readBaseReportId);
      const rb1 = await session.receiveFeature(slotMeta.readBaseReportId + 1);
      const rb2 = await session.receiveFeature(slotMeta.readBaseReportId + 2);
      const cleared = parseDualSenseEdgeSlot([rb0, rb1, rb2], slotMeta.readBaseReportId);

      await this.ctx.localStore
        .appendAuditEntry({
          category: "hid_tx",
          severity: "info",
          deviceFamily: this.family,
          productId: this.getProductId(),
          summary: `DualSense Edge slot ${slotMeta.shortcut} cleared via 0x68 (empty=${String(cleared.empty)})`,
        })
        .catch(() => undefined);

      return cleared;
    });
  }
}
