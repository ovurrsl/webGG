import { DUALSENSE_EDGE_PRODUCT_ID } from "@webgg/transport";
import { computeSeededCrc32Ieee, SCHEMA19_EXPECTED_VERSION } from "../profile/crc32-ieee.js";
import {
  type ConnectionMode,
  isBootloaderPid,
  resolveDeviceByPid,
} from "../registry/device-catalog.js";

export type ReportKind = "output" | "feature";

export interface FirewallCheckContext {
  readonly vendorId?: number;
  readonly productId: number;
  readonly connectionMode?: ConnectionMode;
  readonly reportId: number;
  readonly reportType: ReportKind;
  readonly payload: Uint8Array;
  readonly allowDualSenseNvsWrite?: boolean;
}

export type SafetyViolationCode =
  | "BOOTLOADER_PID_BLOCKED"
  | "UNREGISTERED_DEVICE"
  | "WAVE3_WRITE_LOCKED"
  | "DUALSENSE_NVS_LOCKED"
  | "BLUETOOTH_NVS_FORBIDDEN"
  | "EMPTY_PAYLOAD"
  | "FORBIDDEN_OPCODE"
  | "INVALID_REPORT_ID"
  | "INVALID_REPORT_TYPE"
  | "INVALID_PAYLOAD_BOUNDS"
  | "INVALID_FLASH_TARGET"
  | "INVALID_SLOT_INDEX"
  | "SONAR_HIJACK_BLOCKED"
  | "OPCODE_NOT_ALLOWLISTED";

export class SafetyViolationError extends Error {
  readonly code: SafetyViolationCode;

  constructor(code: SafetyViolationCode, message: string) {
    super(message);
    this.name = "SafetyViolationError";
    this.code = code;
  }
}

const AEROX3_GEN2_DENY = new Set([0x91, 0xd1]); // restore_factory_default
const SENSEI_RIVAL_PRO_DENY = new Set([
  0x01, // fw_reset (DFU)
  0x02, // fw_erase (DFU)
  0x03, // fw_write_block (DFU)
  0x2c, // polling_rate_highest (DFU prep)
  0x3d, // fallback_mode (DFU)
  0x84, // fw_crc (DFU)
  0xfd, // factory_reset
]);
const SENSEI_RIVAL_PRO_READ_OPCODES = new Set([
  0x90, 0xb0, 0xc4, 0xc3, 0xbc, 0x92, 0xb4, 0xad, 0xaa, 0x98, 0x9a, 0x9b, 0xa5, 0x99, 0xa9, 0x96,
  0x9c,
]);
const SENSEI_RIVAL_PRO_ALLOW = new Set([
  ...SENSEI_RIVAL_PRO_READ_OPCODES,
  0x34,
  0x2d,
  0x2a,
  0x18,
  0x1a,
  0x1b,
  0x25,
  0x19,
  0x29,
  0x16,
  0x1c,
  0x09,
]);
const AEROX3_GEN2_WIRED_READ_OPCODES = new Set([0x90, 0x92, 0xad, 0xab, 0xaa, 0xa3, 0xa8, 0x95]);
const AEROX3_GEN2_WIRELESS_READ_OPCODES = new Set([0xd0, 0xd2, 0xed, 0xeb, 0xea, 0xe3, 0xe8, 0xd5]);
const AEROX3_GEN2_WIRED_ALLOW = new Set([
  ...AEROX3_GEN2_WIRED_READ_OPCODES,
  0x2d,
  0x2b,
  0x2a,
  0x11,
  0x21,
  0x23,
  0x24,
  0x25,
  0x28,
  0x15,
]);
const AEROX3_GEN2_WIRELESS_ALLOW = new Set([
  ...AEROX3_GEN2_WIRELESS_READ_OPCODES,
  0x6d,
  0x6b,
  0x6a,
  0x51,
  0x61,
  0x63,
  0x64,
  0x65,
  0x68,
  0x55,
]);

const AEROX5_WIRED_ALLOW = new Set([
  0x2d, 0x2b, 0x21, 0x26, 0x22, 0x27, 0x28, 0x29, 0x23, 0x2a, 0x90, 0x92, 0x11,
]);
const AEROX5_WIRELESS_ALLOW = new Set([
  0x6d, 0x6b, 0x61, 0x66, 0x62, 0x67, 0x68, 0x69, 0x63, 0x6a, 0xd0, 0xd2, 0x51,
]);

const APEX_GEN3_DENY = new Set([0x41, 0x01]); // device reset
const APEX_GEN3_FLASH_OPCODES = new Set([0x83, 0x42, 0x43, 0x02, 0x03]);
const APEX_GEN3_FLASH_DATA_OPCODES = new Set([0x83, 0x43, 0x03]);
const APEX_GEN3_FLASH_WRITE_OPCODES = new Set([0x43, 0x03]);
const APEX_GEN3_SLOT_ZERO_BASED = new Set([0xe6, 0xa6, 0x53, 0x13]);
const APEX_GEN3_WIRED_FEATURE_OPCODES = new Set([0x83, 0x03, 0x2f, 0x36, 0x37, 0x21, 0x0a, 0x0b]);
const APEX_GEN3_WIRED_OUTPUT_OPCODES = new Set([0x02, 0xa6, 0x13, 0x28, 0x22, 0x92]);
const APEX_GEN3_WIRELESS_FEATURE_OPCODES = new Set([
  0x83, 0x43, 0x03, 0x6f, 0x76, 0x77, 0x54, 0x61, 0x4a, 0x4b,
]);
const APEX_GEN3_WIRELESS_OUTPUT_OPCODES = new Set([
  0x42, 0x02, 0xe6, 0x53, 0x68, 0x62, 0x57, 0x58, 0xbc, 0xd2,
]);
const APEX_GEN3_MAX_FEATURE_PAYLOAD_BYTES = 641;

const NOVA_PRO_OUTPUT_ALLOW = new Set([
  0x09, 0xb0, 0x20, 0x80, 0x83, 0x39, 0xbd, 0xb9, 0x2e, 0x33, 0xc1, 0x37, 0xbf, 0x27, 0xc3, 0x43,
  0x47, 0xb2, 0xb3, 0x89, 0x49, 0x8d, 0x85, 0x95,
]);
const NOVA_PRO_FEATURE_ALLOW = new Set([0x93]);
const ARENA9_OUTPUT_ALLOW = new Set([
  0x09, 0x10, 0x20, 0x2e, 0x33, 0x4b, 0x51, 0x80, 0x83, 0x85, 0x8f, 0xa7,
]);

function checkQckPrismWrite(
  reportId: number,
  reportType: string,
  opcode: number,
  payload: Uint8Array,
): void {
  if (reportId !== 0x00) {
    throw new SafetyViolationError(
      "OPCODE_NOT_ALLOWLISTED",
      `QcK Prism commands require Report ID 0x00 (got 0x${reportId.toString(16)}).`,
    );
  }
  if (reportType === "feature") {
    if (opcode !== 0x0e) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `QcK Prism feature opcode 0x${opcode.toString(16)} is not allowlisted (expected 0x0E).`,
      );
    }
    if (payload.length < 28 || payload.length > 524) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `QcK Prism 0x0E feature payload length ${payload.length} is out of safe bounds (28..524).`,
      );
    }
    return;
  }
  if (reportType === "output") {
    if (opcode === 0x0c) {
      if (payload.length < 3 || payload[1] !== 0x00) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          "QcK Prism 0x0C brightness output requires [0x0C, 0x00, 0..255].",
        );
      }
      return;
    }
    if (opcode !== 0x0d) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `QcK Prism output opcode 0x${opcode.toString(16)} is not allowlisted (expected 0x0C or 0x0D).`,
      );
    }
    if (payload.length < 1 || payload.length > 64) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `QcK Prism 0x0D output payload length ${payload.length} is out of safe bounds (1..64).`,
      );
    }
    return;
  }
  throw new SafetyViolationError(
    "OPCODE_NOT_ALLOWLISTED",
    `QcK Prism report type "${reportType}" is not allowlisted.`,
  );
}

function hex(n: number): string {
  return `0x${n.toString(16).toUpperCase().padStart(2, "0")}`;
}

export class SafetyFirewall {
  private dualSenseNvsWriteUnlocked = false;

  setDualSenseNvsWriteUnlocked(unlocked: boolean): void {
    this.dualSenseNvsWriteUnlocked = unlocked;
  }

  isDualSenseNvsWriteUnlocked(): boolean {
    return this.dualSenseNvsWriteUnlocked;
  }

  assertAllowed(ctx: FirewallCheckContext): void {
    if (isBootloaderPid(ctx.productId)) {
      throw new SafetyViolationError(
        "BOOTLOADER_PID_BLOCKED",
        `Blocked command to SteelSeries bootloader PID 0x${ctx.productId.toString(16)}.`,
      );
    }

    if (ctx.payload.byteLength === 0) {
      throw new SafetyViolationError("EMPTY_PAYLOAD", "HID command payload cannot be empty.");
    }

    const match = resolveDeviceByPid(ctx.productId);
    if (!match) {
      throw new SafetyViolationError(
        "UNREGISTERED_DEVICE",
        `Refusing command to unregistered PID 0x${ctx.productId.toString(16)}.`,
      );
    }

    if (ctx.vendorId !== undefined && ctx.vendorId !== match.entry.vendorId) {
      throw new SafetyViolationError(
        "UNREGISTERED_DEVICE",
        `Vendor ID mismatch 0x${ctx.vendorId.toString(16)} for PID 0x${ctx.productId.toString(16)}.`,
      );
    }

    const opcode = ctx.payload[0] ?? 0;

    switch (match.entry.family) {
      case "mouse-aerox3-gen2":
        this.checkAerox3Gen2(match.mode, ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "mouse-aerox5-wireless":
        this.checkAerox5(match.mode, ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "mouse-sensei-pro":
      case "mouse-rival-pro":
        this.checkSenseiRivalPro(
          match.entry.family,
          ctx.reportId,
          ctx.reportType,
          opcode,
          ctx.payload,
        );
        return;
      case "keyboard-apex-pro-gen3":
        this.checkApexProGen3(match.mode, ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "headset-nova-pro":
        this.checkNovaPro(ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "mousemat-qck-prism":
        checkQckPrismWrite(ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "audio-arena-9":
        this.checkArena9(ctx.reportId, ctx.reportType, opcode, ctx.payload);
        return;
      case "controller-dualsense":
        this.checkDualSense(ctx);
        return;
      default:
        throw new SafetyViolationError(
          "OPCODE_NOT_ALLOWLISTED",
          `No SafetyFirewall allowlist is registered for family "${match.entry.family}".`,
        );
    }
  }

  private checkAerox3Gen2(
    mode: ConnectionMode,
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x00) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Aerox 3 Gen 2 requires ReportID 0x00, received ${hex(reportId)}.`,
      );
    }
    if (reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Aerox 3 Gen 2 commands must use output reports, received "${reportType}".`,
      );
    }
    if (AEROX3_GEN2_DENY.has(opcode)) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `Blocked factory reset opcode ${hex(opcode)} on mouse-aerox3-gen2.`,
      );
    }
    const modeAllow = mode === "wireless" ? AEROX3_GEN2_WIRELESS_ALLOW : AEROX3_GEN2_WIRED_ALLOW;
    if (!modeAllow.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in mouse-aerox3-gen2 (${mode}) allowlist.`,
      );
    }

    if (opcode === 0x2d || opcode === 0x6d) {
      if (payload.byteLength < 28) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Aerox 3 Gen 2 DPI command requires at least 28 bytes, received ${payload.byteLength}.`,
        );
      }
      const count = payload[1] ?? 0;
      const activeIdx = payload[2] ?? -1;
      if (count < 1 || count > 5 || activeIdx < 0 || activeIdx >= count) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Aerox 3 Gen 2 DPI requires count in 1..5 and activeIdx in 0..count-1 (got count=${count}, activeIdx=${activeIdx}).`,
        );
      }
      const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      for (let i = 0; i < count; i++) {
        const base = 3 + i * 5;
        const x = view.getUint16(base, true);
        const y = view.getUint16(base + 2, true);
        if (x < 100 || x > 26000 || x % 100 !== 0 || y < 100 || y > 26000 || y % 100 !== 0) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `Aerox 3 Gen 2 DPI preset ${i} out of bounds (x=${x}, y=${y}; allowed 100..26000 step 100).`,
          );
        }
      }
    }

    if (opcode === 0x2b || opcode === 0x6b) {
      if (payload.byteLength < 3) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Aerox 3 Gen 2 polling command requires at least 3 bytes.`,
        );
      }
      const wirelessRate = payload[1] ?? -1;
      const wiredRate = payload[2] ?? -1;
      if (wirelessRate < 0x00 || wirelessRate > 0x05 || wiredRate < 0x02 || wiredRate > 0x05) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Aerox 3 Gen 2 polling out of bounds (wireless=${hex(wirelessRate)}, wired=${hex(wiredRate)}; wired max is 1000 Hz [0x02..0x05]).`,
        );
      }
    }

    if (opcode === 0x2a || opcode === 0x6a) {
      this.assertValidMouseButtonMapPayload("mouse-aerox3-gen2", payload, 8);
    }
  }

  private assertValidMouseButtonMapPayload(
    family: "mouse-aerox3-gen2" | "mouse-aerox5-wireless" | "mouse-sensei-pro" | "mouse-rival-pro",
    payload: Uint8Array,
    slotCount: number,
  ): void {
    const minBytes = 1 + slotCount * 5;
    if (payload.byteLength < minBytes) {
      throw new SafetyViolationError(
        "INVALID_PAYLOAD_BOUNDS",
        `${family} button map write requires at least ${minBytes} bytes (${slotCount}x5B), received ${payload.byteLength}.`,
      );
    }
    let hasLeftClick = false;
    for (let i = 0; i < slotCount; i++) {
      if (payload[1 + i * 5] === 0x01) {
        hasLeftClick = true;
        break;
      }
    }
    if (!hasLeftClick) {
      throw new SafetyViolationError(
        "INVALID_PAYLOAD_BOUNDS",
        `Refusing ${family} button map write without at least one Left Click (0x01) binding.`,
      );
    }
  }

  private checkAerox5(
    mode: ConnectionMode,
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x00) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Aerox 5 Wireless requires ReportID 0x00, received ${hex(reportId)}.`,
      );
    }
    if (reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Aerox 5 Wireless commands must use output reports, received "${reportType}".`,
      );
    }
    const modeAllow = mode === "wireless" ? AEROX5_WIRELESS_ALLOW : AEROX5_WIRED_ALLOW;
    if (!modeAllow.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in mouse-aerox5-wireless (${mode}) allowlist.`,
      );
    }
    if (opcode === 0x2a || opcode === 0x6a) {
      this.assertValidMouseButtonMapPayload("mouse-aerox5-wireless", payload, 11);
    }
  }

  private checkSenseiRivalPro(
    family: "mouse-sensei-pro" | "mouse-rival-pro",
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x00) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `${family} requires ReportID 0x00, received ${hex(reportId)}.`,
      );
    }
    if (reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `${family} commands must use output reports, received "${reportType}".`,
      );
    }
    if (SENSEI_RIVAL_PRO_DENY.has(opcode)) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `Blocked firmware/DFU or factory reset opcode ${hex(opcode)} on ${family}.`,
      );
    }
    if (!SENSEI_RIVAL_PRO_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in ${family} allowlist.`,
      );
    }

    if (opcode === 0xb0 && payload.byteLength >= 2) {
      const target = payload[1] ?? 0;
      if (target !== 0x00 && target !== 0x01) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} serial read 0xB0 requires fsId 0 (endpoint) or 1 (mouse), received ${target}.`,
        );
      }
    }

    if (opcode === 0x34) {
      if (payload.byteLength < 33) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} DPI write 0x34 requires at least 33 bytes, received ${payload.byteLength}.`,
        );
      }
      const count = payload[1] ?? 0;
      const activeIdx = payload[2] ?? -1;
      if (count < 1 || count > 5 || activeIdx < 0 || activeIdx >= count) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} DPI write 0x34 requires count 1..5 and activeIdx 0..count-1 (got count=${count}, activeIdx=${activeIdx}).`,
        );
      }
      const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      for (let i = 0; i < count; i++) {
        const base = 3 + i * 6;
        const x = view.getUint16(base, true);
        const y = view.getUint16(base + 2, true);
        const lodRaw = payload[base + 4] ?? 255;
        const ladRaw = payload[base + 5] ?? 255;
        if (x < 1 || x > 65000 || y < 1 || y > 65000 || lodRaw > 10 || ladRaw > 10) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `${family} DPI stage ${i} out of bounds (x=${x}, y=${y}, lodRaw=${lodRaw}, ladRaw=${ladRaw}; allowed 1..65000 DPI, 0..10 LOD/LAD).`,
          );
        }
      }
    }

    if (opcode === 0x2d) {
      if (payload.byteLength < 13) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} performance write 0x2D requires at least 13 bytes, received ${payload.byteLength}.`,
        );
      }
      const count = payload[1] ?? 0;
      const activeIdx = payload[2] ?? -1;
      if (count < 1 || count > 5 || activeIdx < 0 || activeIdx >= count) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} performance write 0x2D requires count 1..5 and activeIdx 0..count-1 (got count=${count}, activeIdx=${activeIdx}).`,
        );
      }
      for (let i = 0; i < count; i++) {
        const base = 3 + i * 2;
        const reportCode = payload[base] ?? 255;
        const pollingCode = payload[base + 1] ?? 255;
        if (reportCode > 6 || pollingCode > 6 || reportCode < pollingCode) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `${family} performance slot ${i} violates bounds or reportHz <= pollingHz (reportCode=${reportCode}, pollingCode=${pollingCode}).`,
          );
        }
      }
    }

    if (opcode === 0x2a) {
      this.assertValidMouseButtonMapPayload(family, payload, 8);
    }

    if (opcode === 0x18 || opcode === 0x1a || opcode === 0x1b) {
      const flag = payload[1] ?? 255;
      if (payload.byteLength < 2 || flag > 1) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} boolean opcode ${hex(opcode)} requires 0..1, received ${flag}.`,
        );
      }
    }

    if (opcode === 0x25) {
      const mode = payload[1] ?? 255;
      if (payload.byteLength < 2 || mode > 2) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Base Station LED 0x25 requires mode 0..2, received ${mode}.`,
        );
      }
    }

    if (opcode === 0x19) {
      const reserved = payload[1] ?? 255;
      const battLimit = payload[2] ?? 0;
      const rateCode = payload[3] ?? 0;
      if (
        payload.byteLength < 4 ||
        reserved !== 0 ||
        battLimit < 5 ||
        battLimit > 20 ||
        rateCode < 3 ||
        rateCode > 7
      ) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} High Efficiency 0x19 out of bounds or DFU-prep zero rejected (reserved=${reserved}, batt=${battLimit} [5..20], rate=${rateCode} [3..7]).`,
        );
      }
    }

    if (opcode === 0x29) {
      if (payload.byteLength < 5) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Sleep Timer 0x29 requires 5 bytes, received ${payload.byteLength}.`,
        );
      }
      const ms = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(
        1,
        true,
      );
      if (ms < 60_000 || ms > 1_200_000) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Sleep Timer 0x29 requires 60000..1200000 ms, received ${ms}.`,
        );
      }
    }

    if (opcode === 0x16) {
      if (payload.byteLength < 4) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Scroll Jump 0x16 requires 4 bytes, received ${payload.byteLength}.`,
        );
      }
      const en = payload[1] ?? 255;
      const ms = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint16(
        2,
        true,
      );
      if (en > 1 || ms < 100 || ms > 1500) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Scroll Jump 0x16 requires enabled 0..1 and timeout 100..1500 ms (got en=${en}, ms=${ms}).`,
        );
      }
    }

    if (opcode === 0x1c) {
      if (payload.byteLength < 5) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Click Response 0x1C requires 5 bytes, received ${payload.byteLength}.`,
        );
      }
      const ms = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(
        1,
        true,
      );
      if (ms > 20) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `${family} Click Response 0x1C requires 0..20 ms, received ${ms}.`,
        );
      }
    }
  }

  private checkApexProGen3(
    mode: ConnectionMode,
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x00) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Apex Pro Gen 3 requires ReportID 0x00, received ${hex(reportId)}.`,
      );
    }
    if (APEX_GEN3_DENY.has(opcode)) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `Blocked device reset opcode ${hex(opcode)} on keyboard-apex-pro-gen3.`,
      );
    }

    const featureAllow =
      mode === "wireless" ? APEX_GEN3_WIRELESS_FEATURE_OPCODES : APEX_GEN3_WIRED_FEATURE_OPCODES;
    const outputAllow =
      mode === "wireless" ? APEX_GEN3_WIRELESS_OUTPUT_OPCODES : APEX_GEN3_WIRED_OUTPUT_OPCODES;

    const isFeatureOp = featureAllow.has(opcode);
    const isOutputOp = outputAllow.has(opcode);
    if (!isFeatureOp && !isOutputOp) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in keyboard-apex-pro-gen3 (${mode}) allowlist.`,
      );
    }
    if (isFeatureOp && reportType !== "feature") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Apex Pro Gen 3 opcode ${hex(opcode)} MUST use feature report, received "${reportType}".`,
      );
    }
    if (isOutputOp && reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Apex Pro Gen 3 opcode ${hex(opcode)} MUST use output report, received "${reportType}".`,
      );
    }

    if (APEX_GEN3_FLASH_OPCODES.has(opcode)) {
      if (payload.byteLength < 3) {
        throw new SafetyViolationError(
          "INVALID_FLASH_TARGET",
          `Flash opcode ${hex(opcode)} requires namespace and fileId bytes.`,
        );
      }
      const namespace = payload[1] ?? -1;
      const fileId = payload[2] ?? -1;
      const validDirectKeyboard = namespace === 0x03 && fileId >= 1 && fileId <= 5;
      // Decimal 10 + slot (1..5) => 11..15 (0x0B..0x0F). Hex 0x12 (18) is strictly rejected!
      const validReceiverCache = namespace === 0x01 && fileId >= 11 && fileId <= 15;

      let targetAllowed = false;
      if (mode === "wired") {
        // Wired 0x1646 strictly targets direct keyboard flash (ns=0x03, file 1..5)
        targetAllowed = validDirectKeyboard;
      } else if (opcode === 0x42 || opcode === 0x43) {
        // Wireless 0x1644 remote keyboard erase/write targets (ns=0x03, file 1..5)
        targetAllowed = validDirectKeyboard;
      } else {
        // Wireless 0x1644 receiver cache ops (0x02, 0x03, 0x83) target (ns=0x01, file 11..15)
        targetAllowed = validReceiverCache;
      }

      if (!targetAllowed) {
        throw new SafetyViolationError(
          "INVALID_FLASH_TARGET",
          `Blocked flash target (mode=${mode}, op=${hex(opcode)}, ns=${hex(namespace)}, fileId=${hex(fileId)}) on keyboard-apex-pro-gen3.`,
        );
      }

      if (APEX_GEN3_FLASH_DATA_OPCODES.has(opcode)) {
        const isWrite = APEX_GEN3_FLASH_WRITE_OPCODES.has(opcode);
        const minLen = isWrite ? 521 : 9;
        if (
          payload.byteLength < minLen ||
          payload.byteLength > APEX_GEN3_MAX_FEATURE_PAYLOAD_BYTES
        ) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `Flash data opcode ${hex(opcode)} requires ${minLen}..${APEX_GEN3_MAX_FEATURE_PAYLOAD_BYTES} bytes, received ${payload.byteLength}.`,
          );
        }
        const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
        const blockLength = view.getUint16(3, true);
        const offset = view.getUint32(5, true);
        if (blockLength !== 512 || offset % 512 !== 0 || offset > 11_776) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `Invalid flash block geometry (blockLength=${blockLength}, offset=${offset}).`,
          );
        }
        if (isWrite && offset === 0) {
          const schema = view.getUint32(13, true);
          if (schema !== SCHEMA19_EXPECTED_VERSION) {
            throw new SafetyViolationError(
              "INVALID_PAYLOAD_BOUNDS",
              `Refusing Gen 3 block-0 flash write with schema=${schema}; only Schema ${SCHEMA19_EXPECTED_VERSION} is allowed.`,
            );
          }
        }
      }
    }

    if (APEX_GEN3_SLOT_ZERO_BASED.has(opcode)) {
      const slotIdx = payload[1] ?? -1;
      if (payload.byteLength < 2 || slotIdx < 0 || slotIdx > 4) {
        throw new SafetyViolationError(
          "INVALID_SLOT_INDEX",
          `Opcode ${hex(opcode)} requires zero-based slot index 0..4, received ${slotIdx}.`,
        );
      }
    }

    if (opcode === 0x6f || opcode === 0x2f) {
      if (payload.byteLength < 6 || payload.byteLength > APEX_GEN3_MAX_FEATURE_PAYLOAD_BYTES) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Live actuation opcode ${hex(opcode)} requires 6..${APEX_GEN3_MAX_FEATURE_PAYLOAD_BYTES} bytes, received ${payload.byteLength}.`,
        );
      }
      const layer = payload[1] ?? -1;
      const count = payload[2] ?? 0;
      if (layer !== 0 && layer !== 1) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Live actuation opcode ${hex(opcode)} only allows layer 0 (primary) or 1 (secondary), received ${layer}.`,
        );
      }
      if (count < 1 || count > 68 || payload.byteLength < 3 + count * 3) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Live actuation opcode ${hex(opcode)} invalid key count ${count} for ${payload.byteLength} B payload.`,
        );
      }
    }
  }

  private checkNovaPro(
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x06) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Arctis Nova Pro commands must use ReportID 0x06, received ${hex(reportId)}.`,
      );
    }
    const isFeatureOp = NOVA_PRO_FEATURE_ALLOW.has(opcode);
    const isOutputOp = NOVA_PRO_OUTPUT_ALLOW.has(opcode);
    if (!isFeatureOp && !isOutputOp) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in headset-nova-pro allowlist.`,
      );
    }
    if (isFeatureOp && reportType !== "feature") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Arctis Nova Pro opcode ${hex(opcode)} MUST use feature reports, received "${reportType}".`,
      );
    }
    if (isOutputOp && reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Arctis Nova Pro opcode ${hex(opcode)} MUST use output reports, received "${reportType}".`,
      );
    }
    if (opcode === 0x93) {
      if (payload.byteLength < 6) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro OLED feature command 0x93 requires at least 6 bytes, received ${payload.byteLength}.`,
        );
      }
      const dstX = payload[1] ?? 255;
      const dstY = payload[2] ?? 255;
      const w = payload[3] ?? 0;
      const paddedH = payload[4] ?? 0;
      const minBytes = 5 + Math.ceil((w * paddedH) / 8);
      if (
        w < 1 ||
        w > 64 ||
        paddedH < 8 ||
        paddedH > 64 ||
        paddedH % 8 !== 0 ||
        dstX + w > 128 ||
        dstY + paddedH > 64 ||
        payload.byteLength < minBytes
      ) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro OLED 0x93 geometry out of bounds (dstX=${dstX}, dstY=${dstY}, w=${w}, paddedH=${paddedH}, len=${payload.byteLength}, need=${minBytes}).`,
        );
      }
    }
    if (opcode === 0x85) {
      const brightness = payload[1] ?? 0;
      if (payload.byteLength < 2 || brightness < 1 || brightness > 10) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro OLED brightness 0x85 requires level in 1..10, received ${brightness}.`,
        );
      }
    }
    if (opcode === 0x83) {
      const dimLevel = payload[1] ?? 255;
      if (payload.byteLength < 2 || dimLevel > 10) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro OLED idle dim 0x83 requires level in 0..10, received ${dimLevel}.`,
        );
      }
    }
    if (opcode === 0xb2 || opcode === 0x89) {
      const flag = payload[1] ?? 255;
      if (payload.byteLength < 2 || flag > 1) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro opcode ${hex(opcode)} requires value in 0..1, received ${flag}.`,
        );
      }
    }
    if (opcode === 0xb3) {
      const mode = payload[1] ?? 255;
      if (payload.byteLength < 2 || mode > 2) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro Bluetooth call mode 0xB3 requires value in 0..2, received ${mode}.`,
        );
      }
    }
    if (opcode === 0x47) {
      if (payload.byteLength < 5) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro line-out stream mix 0x47 requires 5 bytes, received ${payload.byteLength}.`,
        );
      }
      for (let i = 1; i <= 4; i++) {
        const vol = payload[i] ?? 255;
        if (vol > 100) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `Nova Pro stream mix 0x47 channel ${i} volume must be 0..100, received ${vol}.`,
          );
        }
      }
    }
    if (opcode === 0x43) {
      const mode = payload[1] ?? 0;
      if (payload.byteLength < 2 || (mode !== 0x01 && mode !== 0x02)) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro line-out mode 0x43 requires 0x01 (speakers) or 0x02 (stream), received ${hex(mode)}.`,
        );
      }
    }
    if (opcode === 0xc1) {
      const enumIdx = payload[1] ?? 255;
      if (payload.byteLength < 2 || enumIdx > 6) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro auto-off 0xC1 requires enum index 0..6, received ${enumIdx}.`,
        );
      }
    }
    if (opcode === 0x37) {
      const vol = payload[1] ?? 0;
      if (payload.byteLength < 2 || vol < 1 || vol > 10) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro mic volume 0x37 requires level in 1..10, received ${vol}.`,
        );
      }
    }
    if (opcode === 0x2e) {
      const preset = payload[1] ?? 255;
      if (payload.byteLength < 2 || preset > 5) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Nova Pro EQ preset 0x2E requires index 0..5, received ${preset}.`,
        );
      }
    }
    if ((opcode === 0x8d || opcode === 0x49) && payload[1] !== 0x00) {
      throw new SafetyViolationError(
        "SONAR_HIJACK_BLOCKED",
        `Blocked Sonar/ChatMix mode hijack (${hex(opcode)} ${hex(payload[1] ?? 0)}) on headset-nova-pro.`,
      );
    }
  }

  private checkArena9(
    reportId: number,
    reportType: ReportKind,
    opcode: number,
    payload: Uint8Array,
  ): void {
    if (reportId !== 0x06) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Arena 9 commands require ReportID 0x06, received ${hex(reportId)}.`,
      );
    }
    if (reportType !== "output") {
      throw new SafetyViolationError(
        "INVALID_REPORT_TYPE",
        `Arena 9 commands must use output reports, received "${reportType}".`,
      );
    }
    if (!ARENA9_OUTPUT_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in audio-arena-9 allowlist.`,
      );
    }
    if (opcode === 0x2e) {
      const preset = payload[1] ?? 255;
      if (payload.byteLength < 2 || preset > 5) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Arena 9 EQ preset 0x2E requires index 0..5, received ${preset}.`,
        );
      }
    }
    if (opcode === 0x33 && payload.byteLength < 11) {
      throw new SafetyViolationError(
        "INVALID_PAYLOAD_BOUNDS",
        `Arena 9 custom EQ 0x33 requires 11 bytes, received ${payload.byteLength}.`,
      );
    }
    if (opcode === 0x4b) {
      if (payload.byteLength < 7) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Arena 9 surround channels 0x4B requires 7 bytes, received ${payload.byteLength}.`,
        );
      }
      for (let i = 1; i <= 6; i++) {
        const vol = payload[i] ?? 255;
        if (vol > 100) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `Arena 9 surround channel ${i} volume must be 0..100, received ${vol}.`,
          );
        }
      }
    }
    if (opcode === 0x51) {
      const upmix = payload[1] ?? 255;
      if (payload.byteLength < 2 || upmix > 1) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Arena 9 surround upmix 0x51 requires 0..1, received ${upmix}.`,
        );
      }
    }
    if (opcode === 0x85) {
      const brightness = payload[1] ?? 0;
      if (payload.byteLength < 2 || brightness < 1 || brightness > 10) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Arena 9 OLED brightness 0x85 requires 1..10, received ${brightness}.`,
        );
      }
    }
    if (opcode === 0x83 || opcode === 0x8f) {
      const val = payload[1] ?? 255;
      if (payload.byteLength < 2 || val > 10) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `Arena 9 timer opcode ${hex(opcode)} requires value in 0..10, received ${val}.`,
        );
      }
    }
    if (opcode === 0xa7 && payload.byteLength < 14) {
      throw new SafetyViolationError(
        "INVALID_PAYLOAD_BOUNDS",
        `Arena 9 4-zone RGB 0xA7 requires at least 14 bytes, received ${payload.byteLength}.`,
      );
    }
  }

  private checkDualSense(ctx: FirewallCheckContext): void {
    const { reportId, reportType, payload } = ctx;
    const nvsAllowed = ctx.allowDualSenseNvsWrite ?? this.dualSenseNvsWriteUnlocked;
    const isBluetooth = ctx.connectionMode === "wireless";

    if (reportType === "output") {
      if (reportId !== 0x02 && reportId !== 0x31 && reportId !== 0x32) {
        throw new SafetyViolationError(
          "INVALID_REPORT_ID",
          `DualSense output requires ReportID 0x02 (USB), 0x31 (BT), or 0x32 (BT Haptics), received ${hex(reportId)}.`,
        );
      }
      if (reportId === 0x02 && payload.byteLength > 47) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense USB output 0x02 max payload is 47 bytes, received ${payload.byteLength}.`,
        );
      }
      if (reportId === 0x31 && payload.byteLength !== 77) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense Bluetooth output 0x31 requires 77 bytes, received ${payload.byteLength}.`,
        );
      }
      if (reportId === 0x32) {
        if (!isBluetooth) {
          throw new SafetyViolationError(
            "INVALID_REPORT_ID",
            "DualSense BT haptic report 0x32 is only permitted over Bluetooth.",
          );
        }
        if (payload.byteLength !== 141) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            `DualSense BT haptic output 0x32 requires 141 bytes, received ${payload.byteLength}.`,
          );
        }
        return;
      }

      const commonOff = reportId === 0x31 ? 2 : 0;
      const validFlag0 = payload[commonOff] ?? 0;
      if ((validFlag0 & 0x04) !== 0) {
        const r2Mode = payload[commonOff + 10] ?? 0;
        if (r2Mode === 0xfc || r2Mode === 0xfd || r2Mode === 0xfe) {
          throw new SafetyViolationError(
            "FORBIDDEN_OPCODE",
            `Blocked forbidden DualSense R2 debug trigger mode ${hex(r2Mode)}.`,
          );
        }
      }
      if ((validFlag0 & 0x08) !== 0) {
        const l2Mode = payload[commonOff + 21] ?? 0;
        if (l2Mode === 0xfc || l2Mode === 0xfd || l2Mode === 0xfe) {
          throw new SafetyViolationError(
            "FORBIDDEN_OPCODE",
            `Blocked forbidden DualSense L2 debug trigger mode ${hex(l2Mode)}.`,
          );
        }
      }
      return;
    }

    // Feature reports (write path)
    if ((reportId >= 0xf0 && reportId <= 0xff) || reportId === 0xe0 || reportId === 0xa0) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `DualSense firmware/DFU feature report ${hex(reportId)} is permanently blocked.`,
      );
    }

    if (reportId === 0x80) {
      if (payload.byteLength < 2 || payload.byteLength > 63) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense 0x80 test control requires 2..63 bytes, received ${payload.byteLength}.`,
        );
      }
      const devId = payload[0] ?? 0;
      const actId = payload[1] ?? 0;

      // Factory reset [1, 1] is permanently forbidden
      if (devId === 0x01 && actId === 0x01) {
        throw new SafetyViolationError(
          "FORBIDDEN_OPCODE",
          "DualSense factory reset command (0x80 [0x01, 0x01]) is permanently blocked.",
        );
      }

      // Safe read-only diagnostic queries
      const isReadQuery =
        (devId === 0x03 && actId === 0x03) || // NVS lock status
        (devId === 0x01 && actId === 0x13) || // Serial / color / BDM query
        (devId === 0x01 && actId === 0x12) || // PCBA ID query
        (devId === 0x04 && actId === 0x03) || // Battery millivolts
        (devId === 0x09 && actId === 0x02) || // Hardware info query
        (devId === 0x0c && actId === 0x02); // Extended hardware query

      if (isReadQuery) {
        return;
      }

      // NVS Lock [3, 1] — always allowed over USB (safe re-lock even if state just toggled)
      if (devId === 0x03 && actId === 0x01) {
        if (isBluetooth) {
          throw new SafetyViolationError(
            "BLUETOOTH_NVS_FORBIDDEN",
            "DualSense NVS commands (0x80) are only permitted over USB.",
          );
        }
        return;
      }

      // NVS Unlock [3, 2, 101, 50, 64, 12]
      if (devId === 0x03 && actId === 0x02) {
        if (isBluetooth) {
          throw new SafetyViolationError(
            "BLUETOOTH_NVS_FORBIDDEN",
            "DualSense NVS unlock is strictly forbidden over Bluetooth; connect USB.",
          );
        }
        if (!nvsAllowed) {
          throw new SafetyViolationError(
            "DUALSENSE_NVS_LOCKED",
            "DualSense NVS calibration writes are locked behind explicit user opt-in.",
          );
        }
        if (
          payload.byteLength < 6 ||
          payload[2] !== 101 ||
          payload[3] !== 50 ||
          payload[4] !== 64 ||
          payload[5] !== 12
        ) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            "DualSense NVS unlock 0x80 [3,2,...] requires exact unlock magic [101,50,64,12].",
          );
        }
        return;
      }

      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `DualSense 0x80 subcommand [${hex(devId)}, ${hex(actId)}] is not allowlisted.`,
      );
    }

    if (reportId === 0x82) {
      if (isBluetooth) {
        throw new SafetyViolationError(
          "BLUETOOTH_NVS_FORBIDDEN",
          "DualSense stick calibration 0x82 is only permitted over USB.",
        );
      }
      if (!nvsAllowed) {
        throw new SafetyViolationError(
          "DUALSENSE_NVS_LOCKED",
          "DualSense NVS calibration 0x82 is locked behind explicit user opt-in.",
        );
      }
      if (payload.byteLength < 3 || payload.byteLength > 9) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense 0x82 requires 3..9 bytes, received ${payload.byteLength}.`,
        );
      }
      const action = payload[0] ?? 0;
      const target = payload[1] ?? 0;
      const mode = payload[2] ?? 0;
      const isStickCenter =
        target === 1 && mode === 1 && (action === 1 || action === 2 || action === 3);
      const isStickRange = target === 1 && mode === 2 && (action === 1 || action === 2);
      if (!isStickCenter && !isStickRange) {
        throw new SafetyViolationError(
          "OPCODE_NOT_ALLOWLISTED",
          `DualSense 0x82 calibration tuple [${action}, ${target}, ${mode}] is not allowlisted.`,
        );
      }
      return;
    }

    // DualSense Edge (0x0DF2) Onboard Profile Slots (USB-only, CRC-32 verified)
    // 0x63 = Factory Default (Triangle) — permanently protected as read-only
    if (reportId === 0x63) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        "DualSense Edge default profile slot 0x63 (Triangle) is read-only and cannot be overwritten.",
      );
    }

    // 0x60 (Square), 0x61 (Cross), 0x62 (Circle) — 3-part 63B WebHID payloads with 0xA3 per-report CRC-32
    if (reportId === 0x60 || reportId === 0x61 || reportId === 0x62) {
      if (ctx.productId !== DUALSENSE_EDGE_PRODUCT_ID) {
        throw new SafetyViolationError(
          "OPCODE_NOT_ALLOWLISTED",
          `DualSense Edge profile report ${hex(reportId)} is only allowed on PID 0x0DF2.`,
        );
      }
      if (isBluetooth) {
        throw new SafetyViolationError(
          "BLUETOOTH_NVS_FORBIDDEN",
          `DualSense Edge onboard profile write (${hex(reportId)}) is strictly USB-only.`,
        );
      }
      if (payload.byteLength !== 63) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense Edge profile write ${hex(reportId)} requires 63 bytes (64B wire), received ${payload.byteLength}.`,
        );
      }
      const partIdx = payload[0] ?? 255;
      if (partIdx > 2) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense Edge profile part index must be 0..2, received ${partIdx}.`,
        );
      }
      const wireZeroed = new Uint8Array(64);
      wireZeroed[0] = reportId;
      wireZeroed.set(payload.subarray(0, 59), 1);
      const expectedCrc = computeSeededCrc32Ieee([0xa3], wireZeroed);
      const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      const actualCrc = view.getUint32(59, true);
      if (actualCrc !== expectedCrc) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense Edge profile ${hex(reportId)} part ${partIdx} CRC-32 mismatch (got 0x${actualCrc.toString(16)}, expected 0x${expectedCrc.toString(16)}).`,
        );
      }
      return;
    }

    // 0x68 Clear custom Edge profile slot (payload[0] in {2=Square, 3=Cross, 4=Circle}, bytes 1..62 zero)
    if (reportId === 0x68) {
      if (ctx.productId !== DUALSENSE_EDGE_PRODUCT_ID) {
        throw new SafetyViolationError(
          "OPCODE_NOT_ALLOWLISTED",
          "DualSense Edge profile clear (0x68) is only allowed on PID 0x0DF2.",
        );
      }
      if (isBluetooth) {
        throw new SafetyViolationError(
          "BLUETOOTH_NVS_FORBIDDEN",
          "DualSense Edge profile clear (0x68) is strictly USB-only.",
        );
      }
      if (payload.byteLength !== 63) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense Edge profile clear 0x68 requires 63 bytes, received ${payload.byteLength}.`,
        );
      }
      const clearCode = payload[0] ?? 0;
      if (clearCode !== 2 && clearCode !== 3 && clearCode !== 4) {
        throw new SafetyViolationError(
          "INVALID_SLOT_INDEX",
          `DualSense Edge profile clear 0x68 only permits custom slots 2 (Square), 3 (Cross), or 4 (Circle); got ${clearCode}.`,
        );
      }
      for (let i = 1; i < 63; i++) {
        if ((payload[i] ?? 0) !== 0) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            "DualSense Edge profile clear 0x68 payload bytes 1..62 must be zero.",
          );
        }
      }
      return;
    }

    // Bluetooth Power-Off Feature 0x08 (46-byte WebHID payload: [0x02, 0..0, crc32_LE])
    if (reportId === 0x08) {
      if (!isBluetooth) {
        throw new SafetyViolationError(
          "INVALID_REPORT_ID",
          "DualSense BT Power-Off (0x08) is only permitted over Bluetooth.",
        );
      }
      if (payload.byteLength !== 46) {
        throw new SafetyViolationError(
          "INVALID_PAYLOAD_BOUNDS",
          `DualSense BT control 0x08 requires 46 bytes, received ${payload.byteLength}.`,
        );
      }
      if (payload[0] !== 0x02) {
        throw new SafetyViolationError(
          "FORBIDDEN_OPCODE",
          `DualSense BT control 0x08 only permits power-off opcode 0x02, blocked ${hex(payload[0] ?? 0)}.`,
        );
      }
      for (let i = 1; i < 42; i++) {
        if ((payload[i] ?? 0) !== 0) {
          throw new SafetyViolationError(
            "INVALID_PAYLOAD_BOUNDS",
            "DualSense BT Power-Off 0x08 payload bytes 1..41 must be zero.",
          );
        }
      }
      return;
    }

    throw new SafetyViolationError(
      "OPCODE_NOT_ALLOWLISTED",
      `DualSense feature write ReportID ${hex(reportId)} is not allowlisted.`,
    );
  }
}
