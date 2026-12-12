import {
  type Aerox3ButtonSlotBinding,
  COMMON_HID_KEY_BINDINGS,
  type MouseButtonSlotWriteInput,
} from "./aerox3-codecs.js";

export const SENSEI_RIVAL_RATES_HZ = [8000, 4000, 2000, 1000, 500, 250, 125] as const;
export type SenseiRivalRateHz = (typeof SENSEI_RIVAL_RATES_HZ)[number];

export const SENSEI_RIVAL_MIN_DPI = 1;
export const SENSEI_RIVAL_NATIVE_MAX_DPI = 42_000;
export const SENSEI_RIVAL_OVERDRIVE_MAX_DPI = 65_000;

export const SENSEI_RIVAL_MIN_LOD_TENTHS_MM = 7; // 0.7 mm (raw 0)
export const SENSEI_RIVAL_MAX_LOD_TENTHS_MM = 17; // 1.7 mm (raw 10)

export const SENSEI_RIVAL_SLOT_COUNT = 8;
export const SENSEI_RIVAL_SLOT_NAMES: readonly string[] = [
  "Button 1 (Left Click)",
  "Button 2 (Right Click)",
  "Button 3 (Middle Click)",
  "Button 4 (Back)",
  "Button 5 (Forward)",
  "Button 6 (DPI Toggle)",
  "Scroll Up",
  "Scroll Down",
];

export type SenseiRivalModelCode = 0 | 1 | 2 | 3;
export type SenseiRivalColorCode = 0 | 1;
export type SenseiRivalLedIndicatorMode = 0 | 1 | 2;
export type SenseiRivalHighEfficiencyRateCode = 3 | 4 | 5 | 6 | 7;

export interface SenseiRivalModelIdentity {
  readonly modelCode: SenseiRivalModelCode;
  readonly colorCode: SenseiRivalColorCode;
  readonly modelName: "Sensei Pro" | "Sensei Pro Mini" | "Rival Pro" | "Rival Pro Mini";
  readonly colorName: "Black" | "White";
  readonly isMini: boolean;
  readonly isRival: boolean;
  readonly imagePath: string;
}

export interface SenseiRivalDpiStage {
  readonly x: number;
  readonly y: number;
  readonly lodTenthsMm: number; // 7..17 (0.7..1.7 mm)
  readonly ladTenthsMm: number; // 7..17 (0.7..1.7 mm)
}

export interface SenseiRivalDpiState {
  readonly activeIndex: number;
  readonly stages: readonly SenseiRivalDpiStage[];
}

export interface SenseiRivalPerfProfile {
  readonly pollingHz: SenseiRivalRateHz;
  readonly reportHz: SenseiRivalRateHz;
}

export interface SenseiRivalPerfState {
  readonly activeIndex: number;
  readonly profiles: readonly SenseiRivalPerfProfile[];
}

export interface SenseiRivalHighEfficiencyConfig {
  readonly batteryThresholdPercent: number; // 5..20
  readonly rateCode: SenseiRivalHighEfficiencyRateCode; // 3=1000, 4=500, 5=250, 6=125, 7=LED warning only
}

export interface SenseiRivalScrollJumpConfig {
  readonly enabled: boolean;
  readonly delayMs: number; // 100..1500
}

export interface SenseiRivalDualBattery {
  readonly mousePercent: number | null;
  readonly chargerPercent: number | null;
  readonly isCharging: boolean;
  readonly sleeping: boolean;
  readonly rawMouse: number;
  readonly rawCharger: number;
}

export interface SenseiRivalDualFirmware {
  readonly endpointFirmware: string;
  readonly mouseFirmware: string;
}

export interface SenseiRivalSuperSyncPreset {
  readonly id: "esports-8k" | "harmonic-4k" | "tournament-2k" | "endurance-1k";
  readonly pollingHz: SenseiRivalRateHz;
  readonly reportHz: SenseiRivalRateHz;
  readonly clickResponseMs: number;
  readonly motionSync: boolean;
  readonly maxPerformance: boolean;
  readonly lanMode: boolean;
}

export const SENSEI_RIVAL_SUPERSYNC_PRESETS: readonly SenseiRivalSuperSyncPreset[] = [
  {
    id: "esports-8k",
    pollingHz: 8000,
    reportHz: 8000,
    clickResponseMs: 0,
    motionSync: false,
    maxPerformance: true,
    lanMode: false,
  },
  {
    id: "harmonic-4k",
    pollingHz: 4000,
    reportHz: 4000,
    clickResponseMs: 1,
    motionSync: true,
    maxPerformance: true,
    lanMode: false,
  },
  {
    id: "tournament-2k",
    pollingHz: 2000,
    reportHz: 2000,
    clickResponseMs: 2,
    motionSync: true,
    maxPerformance: false,
    lanMode: true,
  },
  {
    id: "endurance-1k",
    pollingHz: 1000,
    reportHz: 1000,
    clickResponseMs: 4,
    motionSync: true,
    maxPerformance: false,
    lanMode: false,
  },
] as const;

export const DEFAULT_SENSEI_RIVAL_DPI_STAGES: readonly SenseiRivalDpiStage[] = [
  { x: 400, y: 400, lodTenthsMm: 10, ladTenthsMm: 10 },
  { x: 800, y: 800, lodTenthsMm: 10, ladTenthsMm: 10 },
  { x: 1600, y: 1600, lodTenthsMm: 10, ladTenthsMm: 10 },
  { x: 3200, y: 3200, lodTenthsMm: 10, ladTenthsMm: 10 },
  { x: 6400, y: 6400, lodTenthsMm: 10, ladTenthsMm: 10 },
];

export const DEFAULT_SENSEI_RIVAL_PERF_PROFILES: readonly SenseiRivalPerfProfile[] = [
  { pollingHz: 1000, reportHz: 1000 },
  { pollingHz: 2000, reportHz: 1000 },
  { pollingHz: 4000, reportHz: 2000 },
  { pollingHz: 8000, reportHz: 8000 },
];

export type SenseiRivalAsyncEvent =
  | {
      readonly kind: "battery";
      readonly mousePercent: number | null;
      readonly chargerPercent: number | null;
      readonly isCharging: boolean;
      readonly sleeping: boolean;
    }
  | { readonly kind: "dpiStageChanged"; readonly activeIndex: number }
  | { readonly kind: "perfProfileChanged"; readonly activeIndex: number }
  | { readonly kind: "wirelessConnection"; readonly connected: boolean };

function hexByte(value: number): string {
  return `0x${(value & 0xff).toString(16).toUpperCase().padStart(2, "0")}`;
}

function clampInt(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function decodeNullTerminatedAscii(bytes: Uint8Array): string {
  let end = bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    if ((bytes[i] ?? 0) === 0x00) {
      end = i;
      break;
    }
  }
  return new TextDecoder("ascii").decode(bytes.subarray(0, end)).trim();
}

export function isSenseiRivalOverdriveDpi(dpi: number): boolean {
  return dpi > SENSEI_RIVAL_NATIVE_MAX_DPI;
}

export function encodeSenseiRivalRateCode(hz: number): number {
  const idx = SENSEI_RIVAL_RATES_HZ.indexOf(hz as SenseiRivalRateHz);
  return idx >= 0 ? idx : 3; // fallback 1000 Hz
}

export function decodeSenseiRivalRateCode(code: number): SenseiRivalRateHz {
  return SENSEI_RIVAL_RATES_HZ[code] ?? 1000;
}

export function encodeLodTenthsMmToRaw(tenthsMm: number): number {
  return clampInt(tenthsMm, SENSEI_RIVAL_MIN_LOD_TENTHS_MM, SENSEI_RIVAL_MAX_LOD_TENTHS_MM) - 7;
}

export function decodeLodRawToTenthsMm(raw: number): number {
  return 7 + clampInt(raw, 0, 10);
}

export function resolveSenseiRivalIdentity(
  modelCodeInput: number,
  colorCodeInput: number,
): SenseiRivalModelIdentity {
  const modelCode = (
    modelCodeInput >= 0 && modelCodeInput <= 3 ? modelCodeInput : 0
  ) as SenseiRivalModelCode;
  const colorCode = (colorCodeInput === 1 ? 1 : 0) as SenseiRivalColorCode;
  const modelNames = ["Sensei Pro", "Sensei Pro Mini", "Rival Pro", "Rival Pro Mini"] as const;
  const modelName = modelNames[modelCode];
  const colorName = colorCode === 1 ? "White" : "Black";
  const isRival = modelCode === 2 || modelCode === 3;
  const isMini = modelCode === 1 || modelCode === 3;
  const baseSlug = isRival ? "rival-pro" : "sensei-pro";
  const colorSlug = colorCode === 1 ? "white" : "black";

  return {
    modelCode,
    colorCode,
    modelName,
    colorName,
    isMini,
    isRival,
    imagePath: `/assets/devices/${baseSlug}-${colorSlug}.webp`,
  };
}

export function parseSenseiRivalModelReply(data: Uint8Array): SenseiRivalModelCode {
  if (data[0] !== 0xc4) {
    throw new Error(`Unexpected Sensei/Rival model reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const code = data[2] ?? 0;
  return (code >= 0 && code <= 3 ? code : 0) as SenseiRivalModelCode;
}

export function parseSenseiRivalColorReply(data: Uint8Array): SenseiRivalColorCode {
  if (data[0] !== 0xc3) {
    throw new Error(`Unexpected Sensei/Rival color reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  return (data[2] ?? 0) === 1 ? 1 : 0;
}

export function parseSenseiRivalConnectionReply(data: Uint8Array): boolean {
  if (data[0] !== 0xbc) {
    throw new Error(`Unexpected Sensei/Rival connection reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  return (data[2] ?? 0) === 1;
}

export function parseSenseiRivalFirmwareReply(data: Uint8Array): SenseiRivalDualFirmware {
  if (data[0] !== 0x90) {
    throw new Error(`Unexpected Sensei/Rival firmware reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const endpointFirmware = decodeNullTerminatedAscii(data.subarray(2, 32));
  const mouseFirmware = decodeNullTerminatedAscii(data.subarray(32, 62));
  return {
    endpointFirmware,
    mouseFirmware,
  };
}

export function encodeSenseiRivalSerialRead(target: "endpoint" | "mouse"): Uint8Array {
  return new Uint8Array([0xb0, target === "endpoint" ? 0x00 : 0x01]);
}

export function parseSenseiRivalSerialReply(data: Uint8Array): string {
  if (data[0] !== 0xb0) {
    throw new Error(`Unexpected Sensei/Rival serial reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  return decodeNullTerminatedAscii(data.subarray(2, 21));
}

export function parseSenseiRivalBatteryReply(data: Uint8Array): SenseiRivalDualBattery {
  if (data[0] !== 0x92) {
    throw new Error(`Unexpected Sensei/Rival battery reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const rawMouse = data[2] ?? 255;
  const isCharging = (data[3] ?? 0) === 1;
  const rawCharger = data[4] ?? 255;
  return {
    mousePercent: rawMouse <= 100 ? rawMouse : null,
    chargerPercent: rawCharger <= 100 ? rawCharger : null,
    isCharging,
    sleeping: rawMouse === 255,
    rawMouse,
    rawCharger,
  };
}

export function encodeSenseiRivalDpiPayload(
  stages: readonly SenseiRivalDpiStage[],
  activeIndex: number,
): Uint8Array {
  if (stages.length < 1 || stages.length > 5) {
    throw new RangeError(`Sensei/Rival Pro supports 1..5 DPI stages (received ${stages.length}).`);
  }
  const out = new Uint8Array(33);
  const view = new DataView(out.buffer);
  const numLevels = stages.length;
  const clampedActive = clampInt(activeIndex, 0, numLevels - 1);
  out[0] = 0x34;
  out[1] = numLevels;
  out[2] = clampedActive;

  const fallback: SenseiRivalDpiStage = stages[stages.length - 1] ?? {
    x: 800,
    y: 800,
    lodTenthsMm: 10,
    ladTenthsMm: 10,
  };
  for (let i = 0; i < 5; i++) {
    const stage = stages[i] ?? fallback;
    const x = clampInt(stage.x, SENSEI_RIVAL_MIN_DPI, SENSEI_RIVAL_OVERDRIVE_MAX_DPI);
    const y = clampInt(stage.y, SENSEI_RIVAL_MIN_DPI, SENSEI_RIVAL_OVERDRIVE_MAX_DPI);
    const base = 3 + i * 6;
    view.setUint16(base, x, true);
    view.setUint16(base + 2, y, true);
    out[base + 4] = encodeLodTenthsMmToRaw(stage.lodTenthsMm);
    out[base + 5] = encodeLodTenthsMmToRaw(stage.ladTenthsMm);
  }
  return out;
}

export function parseSenseiRivalDpiReply(data: Uint8Array): SenseiRivalDpiState {
  if (data[0] !== 0xb4) {
    throw new Error(`Unexpected Sensei/Rival DPI reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const numLevels = clampInt(data[2] ?? 5, 1, 5);
  const activeIndex = clampInt(data[3] ?? 0, 0, numLevels - 1);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const stages: SenseiRivalDpiStage[] = [];

  for (let i = 0; i < numLevels; i++) {
    const base = 4 + i * 6;
    if (base + 5 >= data.byteLength) break;
    const rawX = view.getUint16(base, true);
    const rawY = view.getUint16(base + 2, true);
    const x = clampInt(rawX === 0 ? 1 : rawX, 1, SENSEI_RIVAL_OVERDRIVE_MAX_DPI);
    const y = clampInt(rawY === 0 ? x : rawY, 1, SENSEI_RIVAL_OVERDRIVE_MAX_DPI);
    const lodTenthsMm = decodeLodRawToTenthsMm(data[base + 4] ?? 3);
    const ladTenthsMm = decodeLodRawToTenthsMm(data[base + 5] ?? 3);
    stages.push({ x, y, lodTenthsMm, ladTenthsMm });
  }

  return {
    activeIndex: stages.length > 0 ? Math.min(activeIndex, stages.length - 1) : 0,
    stages: stages.length > 0 ? stages : DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  };
}

export function encodeSenseiRivalPerfPayload(
  profiles: readonly SenseiRivalPerfProfile[],
  activeIndex: number,
): Uint8Array {
  if (profiles.length < 1 || profiles.length > 5) {
    throw new RangeError(
      `Sensei/Rival Pro supports 1..5 performance profiles (received ${profiles.length}).`,
    );
  }
  const out = new Uint8Array(13);
  const numLevels = profiles.length;
  out[0] = 0x2d;
  out[1] = numLevels;
  out[2] = clampInt(activeIndex, 0, numLevels - 1);

  const fallback = profiles[profiles.length - 1] ?? { pollingHz: 1000, reportHz: 1000 };
  for (let i = 0; i < 5; i++) {
    const p = profiles[i] ?? fallback;
    const pollingCode = encodeSenseiRivalRateCode(p.pollingHz);
    const rawReportCode = encodeSenseiRivalRateCode(p.reportHz);
    // Constraint: reportHz <= pollingHz <=> reportCode >= pollingCode
    const reportCode = Math.max(pollingCode, rawReportCode);
    const base = 3 + i * 2;
    out[base] = reportCode;
    out[base + 1] = pollingCode;
  }
  return out;
}

export function parseSenseiRivalPerfReply(data: Uint8Array): SenseiRivalPerfState {
  if (data[0] !== 0xad) {
    throw new Error(`Unexpected Sensei/Rival performance reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const numLevels = clampInt(data[2] ?? 4, 1, 5);
  const activeIndex = clampInt(data[3] ?? 0, 0, numLevels - 1);
  const profiles: SenseiRivalPerfProfile[] = [];

  for (let i = 0; i < numLevels; i++) {
    const base = 4 + i * 2;
    if (base + 1 >= data.byteLength) break;
    const reportCode = clampInt(data[base] ?? 3, 0, 6);
    const pollingCode = clampInt(data[base + 1] ?? 3, 0, 6);
    const pollingHz = decodeSenseiRivalRateCode(pollingCode);
    const reportHz = decodeSenseiRivalRateCode(Math.max(pollingCode, reportCode));
    profiles.push({ pollingHz, reportHz });
  }

  return {
    activeIndex: profiles.length > 0 ? Math.min(activeIndex, profiles.length - 1) : 0,
    profiles: profiles.length > 0 ? profiles : DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  };
}

export function describeSenseiRivalButtonAction(
  actionCode: number,
  paramBytes: readonly [number, number, number, number] = [0, 0, 0, 0],
): string {
  switch (actionCode) {
    case 0x00:
      return "Disabled";
    case 0x01:
      return "Left Click";
    case 0x02:
      return "Right Click";
    case 0x03:
      return "Middle Click";
    case 0x04:
      return "Button 4 (Back)";
    case 0x05:
      return "Button 5 (Forward)";
    case 0x06:
      return "Button 6";
    case 0x07:
      return "Mouse Button 7";
    case 0x08:
      return "Mouse Button 8";
    case 0x30:
      return "DPI Toggle";
    case 0x31:
      return "Scroll Up";
    case 0x32:
      return "Scroll Down";
    case 0x33:
      return "Pan Left";
    case 0x34:
      return "Pan Right";
    case 0x51: {
      const nonZero = paramBytes.filter((b) => b > 0);
      if (nonZero.length > 1) {
        const labels = nonZero.map((hid) => {
          const known = COMMON_HID_KEY_BINDINGS.find(
            (b) => b.actionCode === 0x51 && b.hidCode === hid,
          );
          return known ? known.label : hexByte(hid);
        });
        return `Chord (${labels.join(" + ")})`;
      }
      const p0 = paramBytes[0] ?? 0;
      const known = COMMON_HID_KEY_BINDINGS.find((b) => b.actionCode === 0x51 && b.hidCode === p0);
      return known ? `Keyboard (${known.label} · ${hexByte(p0)})` : `Keyboard (${hexByte(p0)})`;
    }
    case 0x61: {
      const p0 = paramBytes[0] ?? 0;
      const known = COMMON_HID_KEY_BINDINGS.find((b) => b.actionCode === 0x61 && b.hidCode === p0);
      return known ? `Media (${known.label} · ${hexByte(p0)})` : `Media (${hexByte(p0)})`;
    }
    default:
      return `Custom (${hexByte(actionCode)})`;
  }
}

export const DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS: readonly Aerox3ButtonSlotBinding[] = [
  0x01, 0x02, 0x03, 0x04, 0x05, 0x30, 0x31, 0x32,
].map((actionCode, slotIndex) => ({
  slotIndex,
  slotName: SENSEI_RIVAL_SLOT_NAMES[slotIndex] ?? `Slot ${slotIndex}`,
  actionCode,
  actionName: describeSenseiRivalButtonAction(actionCode),
  paramBytes: [0, 0, 0, 0] as const,
  rawBytes: [actionCode, 0, 0, 0, 0] as const,
}));

export function buildSenseiRivalButtonSlots(
  slots: readonly MouseButtonSlotWriteInput[],
): Aerox3ButtonSlotBinding[] {
  return slots.slice(0, SENSEI_RIVAL_SLOT_COUNT).map((s, slotIndex) => {
    const code = s.actionCode & 0xff;
    const p0 = (s.paramBytes[0] ?? 0) & 0xff;
    const p1 = (s.paramBytes[1] ?? 0) & 0xff;
    const p2 = (s.paramBytes[2] ?? 0) & 0xff;
    const p3 = (s.paramBytes[3] ?? 0) & 0xff;
    const paramBytes: readonly [number, number, number, number] = [p0, p1, p2, p3];
    return {
      slotIndex,
      slotName: SENSEI_RIVAL_SLOT_NAMES[slotIndex] ?? `Slot ${slotIndex}`,
      actionCode: code,
      actionName: describeSenseiRivalButtonAction(code, paramBytes),
      paramBytes,
      rawBytes: [code, p0, p1, p2, p3],
    };
  });
}

export function encodeSenseiRivalButtonMapPayload(
  slots: readonly MouseButtonSlotWriteInput[],
): Uint8Array {
  if (slots.length !== SENSEI_RIVAL_SLOT_COUNT) {
    throw new RangeError(
      `Sensei/Rival Pro requires ${SENSEI_RIVAL_SLOT_COUNT} button slots (received ${slots.length}).`,
    );
  }
  const hasLeftClick = slots.some((s) => (s.actionCode & 0xff) === 0x01);
  if (!hasLeftClick) {
    throw new Error("At least one button slot must remain bound to Left Click (0x01).");
  }
  const out = new Uint8Array(1 + SENSEI_RIVAL_SLOT_COUNT * 5);
  out[0] = 0x2a;
  for (let i = 0; i < SENSEI_RIVAL_SLOT_COUNT; i++) {
    const s = slots[i];
    if (!s) continue;
    const base = 1 + i * 5;
    out[base] = s.actionCode & 0xff;
    out[base + 1] = (s.paramBytes[0] ?? 0) & 0xff;
    out[base + 2] = (s.paramBytes[1] ?? 0) & 0xff;
    out[base + 3] = (s.paramBytes[2] ?? 0) & 0xff;
    out[base + 4] = (s.paramBytes[3] ?? 0) & 0xff;
  }
  return out;
}

export function parseSenseiRivalButtonMapReply(data: Uint8Array): Aerox3ButtonSlotBinding[] {
  if (data[0] !== 0xaa) {
    throw new Error(`Unexpected Sensei/Rival button map reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  if (data.byteLength < 2 + SENSEI_RIVAL_SLOT_COUNT * 5) {
    throw new RangeError(
      `Sensei/Rival button map reply too short (${data.byteLength} bytes, expected >= 42).`,
    );
  }
  const slots: Aerox3ButtonSlotBinding[] = [];
  for (let i = 0; i < SENSEI_RIVAL_SLOT_COUNT; i++) {
    const base = 2 + i * 5;
    const code = data[base] ?? 0;
    const p0 = data[base + 1] ?? 0;
    const p1 = data[base + 2] ?? 0;
    const p2 = data[base + 3] ?? 0;
    const p3 = data[base + 4] ?? 0;
    const paramBytes: readonly [number, number, number, number] = [p0, p1, p2, p3];
    slots.push({
      slotIndex: i,
      slotName: SENSEI_RIVAL_SLOT_NAMES[i] ?? `Slot ${i}`,
      actionCode: code,
      actionName: describeSenseiRivalButtonAction(code, paramBytes),
      paramBytes,
      rawBytes: [code, p0, p1, p2, p3],
    });
  }
  return slots;
}

export function encodeSenseiRivalFlagWrite(
  opcode: 0x18 | 0x1a | 0x1b,
  enabled: boolean,
): Uint8Array {
  return new Uint8Array([opcode, enabled ? 0x01 : 0x00]);
}

export function parseSenseiRivalFlagReply(
  data: Uint8Array,
  expectedOpcode: 0x98 | 0x9a | 0x9b,
): boolean {
  if (data[0] !== expectedOpcode) {
    throw new Error(
      `Unexpected Sensei/Rival flag reply opcode ${hexByte(data[0] ?? 0)} (expected ${hexByte(expectedOpcode)}).`,
    );
  }
  return (data[2] ?? 0) !== 0;
}

export function encodeSenseiRivalLedIndicatorWrite(mode: SenseiRivalLedIndicatorMode): Uint8Array {
  return new Uint8Array([0x25, clampInt(mode, 0, 2)]);
}

export function parseSenseiRivalLedIndicatorReply(data: Uint8Array): SenseiRivalLedIndicatorMode {
  if (data[0] !== 0xa5) {
    throw new Error(`Unexpected Sensei/Rival LED indicator reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const raw = data[2] ?? 0;
  return (raw >= 0 && raw <= 2 ? raw : 0) as SenseiRivalLedIndicatorMode;
}

export function encodeSenseiRivalHighEfficiencyWrite(
  cfg: SenseiRivalHighEfficiencyConfig,
): Uint8Array {
  const threshold = clampInt(cfg.batteryThresholdPercent, 5, 20);
  const rate = clampInt(cfg.rateCode, 3, 7);
  return new Uint8Array([0x19, 0x00, threshold, rate]);
}

export function parseSenseiRivalHighEfficiencyReply(
  data: Uint8Array,
): SenseiRivalHighEfficiencyConfig {
  if (data[0] !== 0x99) {
    throw new Error(
      `Unexpected Sensei/Rival High Efficiency reply opcode ${hexByte(data[0] ?? 0)}.`,
    );
  }
  const batteryThresholdPercent = clampInt(data[3] ?? 10, 5, 20);
  const rateRaw = clampInt(data[4] ?? 6, 3, 7) as SenseiRivalHighEfficiencyRateCode;
  return {
    batteryThresholdPercent,
    rateCode: rateRaw,
  };
}

export function encodeSenseiRivalSleepTimerWrite(minutes: number): Uint8Array {
  const ms = clampInt(minutes, 1, 20) * 60_000;
  const out = new Uint8Array(5);
  out[0] = 0x29;
  new DataView(out.buffer).setUint32(1, ms, true);
  return out;
}

export function parseSenseiRivalSleepTimerReply(data: Uint8Array): number {
  if (data[0] !== 0xa9) {
    throw new Error(`Unexpected Sensei/Rival sleep timer reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  if (data.byteLength < 6) return 5;
  const ms = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(2, true);
  return clampInt(Math.round(ms / 60_000), 1, 20);
}

export function encodeSenseiRivalScrollJumpWrite(cfg: SenseiRivalScrollJumpConfig): Uint8Array {
  const delayMs = clampInt(Math.round(cfg.delayMs / 100) * 100, 100, 1500);
  const out = new Uint8Array(4);
  out[0] = 0x16;
  out[1] = cfg.enabled ? 0x01 : 0x00;
  new DataView(out.buffer).setUint16(2, delayMs, true);
  return out;
}

export function parseSenseiRivalScrollJumpReply(data: Uint8Array): SenseiRivalScrollJumpConfig {
  if (data[0] !== 0x96) {
    throw new Error(`Unexpected Sensei/Rival scroll jump reply opcode ${hexByte(data[0] ?? 0)}.`);
  }
  const enabled = (data[3] ?? 0) !== 0;
  const rawMs =
    data.byteLength >= 6
      ? new DataView(data.buffer, data.byteOffset, data.byteLength).getUint16(4, true)
      : 500;
  return {
    enabled,
    delayMs: clampInt(rawMs || 500, 100, 1500),
  };
}

export function encodeSenseiRivalClickResponseWrite(ms: number): Uint8Array {
  const clamped = clampInt(ms, 0, 20);
  const out = new Uint8Array(5);
  out[0] = 0x1c;
  new DataView(out.buffer).setUint32(1, clamped, true);
  return out;
}

export function parseSenseiRivalClickResponseReply(data: Uint8Array): number {
  if (data[0] !== 0x9c) {
    throw new Error(
      `Unexpected Sensei/Rival click response reply opcode ${hexByte(data[0] ?? 0)}.`,
    );
  }
  if (data.byteLength < 6) return 8;
  const ms = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(2, true);
  return clampInt(ms, 0, 20);
}

export function encodeSenseiRivalFlashSave(): Uint8Array {
  return new Uint8Array([0x09]);
}

export function parseSenseiRivalAsyncEvent(data: Uint8Array): SenseiRivalAsyncEvent | null {
  if (data.byteLength < 2) return null;
  const code = data[0] ?? 0;
  if (code === 0x12) {
    const rawMouse = data[1] ?? 255;
    const isCharging = (data[2] ?? 0) === 1;
    const rawCharger = data[3] ?? 255;
    return {
      kind: "battery",
      mousePercent: rawMouse <= 100 ? rawMouse : null,
      chargerPercent: rawCharger <= 100 ? rawCharger : null,
      isCharging,
      sleeping: rawMouse === 255,
    };
  }
  if (code === 0x2e) {
    return {
      kind: "dpiStageChanged",
      activeIndex: clampInt(data[1] ?? 0, 0, 4),
    };
  }
  if (code === 0x2f) {
    return {
      kind: "perfProfileChanged",
      activeIndex: clampInt(data[1] ?? 0, 0, 4),
    };
  }
  if (code === 0x3c) {
    return {
      kind: "wirelessConnection",
      connected: (data[1] ?? 0) === 1,
    };
  }
  return null;
}
