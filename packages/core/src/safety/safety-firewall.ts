import { isBootloaderPid, resolveDeviceByPid } from "../registry/device-catalog.js";

export type ReportKind = "output" | "feature";

export interface FirewallCheckContext {
  readonly productId: number;
  readonly reportId: number;
  readonly reportType: ReportKind;
  readonly payload: Uint8Array;
}

export type SafetyViolationCode =
  | "BOOTLOADER_PID_BLOCKED"
  | "UNREGISTERED_DEVICE"
  | "WAVE3_WRITE_LOCKED"
  | "EMPTY_PAYLOAD"
  | "FORBIDDEN_OPCODE"
  | "INVALID_REPORT_ID"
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

const AEROX3_GEN2_DENY = new Set([0x91, 0xd1]); // restore_factory_default (wired / dongle)
const AEROX3_GEN2_ALLOW = new Set([
  0x90,
  0xd0, // firmware
  0x92,
  0xd2, // battery
  0x2d,
  0x6d, // dpi presets
  0x2b,
  0x6b, // polling write
  0xab,
  0xeb, // polling read probe
  0x2a,
  0x6a, // buttons write
  0xaa,
  0xea, // buttons read probe
  0x11,
  0x51, // save flash
  0x21,
  0x61,
  0x23,
  0x63,
  0xa3,
  0xe3,
  0x24,
  0x64,
  0x25,
  0x65, // RGB
  0x28,
  0x68,
  0xa8,
  0xe8,
  0x15,
  0x55,
  0x95,
  0xd5, // power / stability
]);

const AEROX5_ALLOW = new Set([
  0x2d, 0x6d, 0x2b, 0x6b, 0x21, 0x61, 0x26, 0x66, 0x22, 0x62, 0x27, 0x67, 0x29, 0x69, 0x23, 0x63,
  0x2a, 0x6a, 0x92, 0xd2, 0x11, 0x51,
]);

const APEX_GEN3_DENY = new Set([0x41, 0x01]); // device reset
const APEX_GEN3_FLASH_OPCODES = new Set([0x83, 0x42, 0x43, 0x02, 0x03]);
const APEX_GEN3_SLOT_ZERO_BASED = new Set([0xe6, 0xa6, 0x53, 0x13]);
const APEX_GEN3_ALLOW = new Set([
  0xbc,
  0xd2,
  0x92,
  0x6f,
  0x2f,
  0x76,
  0x36,
  0x77,
  0x37,
  0x54,
  0x57,
  0x58,
  0x61,
  0x21,
  0x62,
  0x22,
  0x4a,
  0x0a,
  0x4b,
  0x0b,
  0x68,
  0x28,
  ...APEX_GEN3_FLASH_OPCODES,
  ...APEX_GEN3_SLOT_ZERO_BASED,
]);

const NOVA_PRO_ALLOW = new Set([
  0xb0, 0x20, 0x39, 0xbd, 0xb9, 0x2e, 0x33, 0xc1, 0x37, 0xbf, 0x27, 0xc3, 0x43, 0x49, 0x8d,
]);

function hex(n: number): string {
  return `0x${n.toString(16).toUpperCase().padStart(2, "0")}`;
}

export class SafetyFirewall {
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

    const opcode = ctx.payload[0] ?? 0;

    switch (match.entry.family) {
      case "mouse-aerox3-gen2":
        this.checkAerox3Gen2(opcode);
        return;
      case "mouse-aerox5-wireless":
        this.checkAerox5(opcode);
        return;
      case "keyboard-apex-pro-gen3":
        this.checkApexProGen3(opcode, ctx.payload);
        return;
      case "headset-nova-pro":
        this.checkNovaPro(ctx.reportId, opcode, ctx.payload);
        return;
      case "audio-arena-9":
      case "mousemat-qck-prism":
        throw new SafetyViolationError(
          "WAVE3_WRITE_LOCKED",
          `Device family "${match.entry.family}" is Wave 3+ read-only discovery only; commands are locked.`,
        );
    }
  }

  private checkAerox3Gen2(opcode: number): void {
    if (AEROX3_GEN2_DENY.has(opcode)) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `Blocked factory reset opcode ${hex(opcode)} on mouse-aerox3-gen2.`,
      );
    }
    if (!AEROX3_GEN2_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in mouse-aerox3-gen2 allowlist.`,
      );
    }
  }

  private checkAerox5(opcode: number): void {
    if (!AEROX5_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in mouse-aerox5-wireless allowlist.`,
      );
    }
  }

  private checkApexProGen3(opcode: number, payload: Uint8Array): void {
    if (APEX_GEN3_DENY.has(opcode)) {
      throw new SafetyViolationError(
        "FORBIDDEN_OPCODE",
        `Blocked device reset opcode ${hex(opcode)} on keyboard-apex-pro-gen3.`,
      );
    }
    if (!APEX_GEN3_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in keyboard-apex-pro-gen3 allowlist.`,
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

      if (!validDirectKeyboard && !validReceiverCache) {
        throw new SafetyViolationError(
          "INVALID_FLASH_TARGET",
          `Blocked flash target (ns=${hex(namespace)}, fileId=${hex(fileId)}) on keyboard-apex-pro-gen3. Allowed: (0x03, 0x01..0x05) or (0x01, 0x0B..0x0F decimal 10+slot).`,
        );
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
  }

  private checkNovaPro(reportId: number, opcode: number, payload: Uint8Array): void {
    if (reportId !== 0x06) {
      throw new SafetyViolationError(
        "INVALID_REPORT_ID",
        `Arctis Nova Pro commands must use ReportID 0x06, received ${hex(reportId)}.`,
      );
    }
    if (!NOVA_PRO_ALLOW.has(opcode)) {
      throw new SafetyViolationError(
        "OPCODE_NOT_ALLOWLISTED",
        `Opcode ${hex(opcode)} is not in headset-nova-pro allowlist.`,
      );
    }
    // Block Sonar/ChatMix mode hijack (0x8D 0x01 or 0x49 0x01); allow safe shutdown (0x00)
    if ((opcode === 0x8d || opcode === 0x49) && payload[1] !== 0x00) {
      throw new SafetyViolationError(
        "SONAR_HIJACK_BLOCKED",
        `Blocked Sonar/ChatMix mode hijack (${hex(opcode)} ${hex(payload[1] ?? 0)}) on headset-nova-pro.`,
      );
    }
  }
}
