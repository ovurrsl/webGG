import { computeCrc32Ieee, computeSeededCrc32Ieee } from "@webgg/core";

export type DualSenseEdgeSlotSelector = 0x63 | 0x60 | 0x61 | 0x62;
export type DualSenseEdgeWritableSelector = 0x60 | 0x61 | 0x62;
export type DualSenseEdgeSlotKey = "triangle" | "square" | "cross" | "circle";
export type DualSenseEdgeStickCurveId = 0 | 1 | 2 | 3 | 4 | 5;

export interface DualSenseEdgeSlotMeta {
  readonly selector: DualSenseEdgeSlotSelector;
  readonly key: DualSenseEdgeSlotKey;
  readonly glyph: "△" | "□" | "✕" | "○";
  readonly shortcut: string;
  readonly readBaseReportId: 0x70 | 0x73 | 0x76 | 0x79;
  readonly clearCode: 2 | 3 | 4 | null;
  readonly readOnly: boolean;
}

export const DUALSENSE_EDGE_SLOTS: readonly DualSenseEdgeSlotMeta[] = [
  {
    selector: 0x63,
    key: "triangle",
    glyph: "△",
    shortcut: "FN + △",
    readBaseReportId: 0x70,
    clearCode: null,
    readOnly: true,
  },
  {
    selector: 0x60,
    key: "square",
    glyph: "□",
    shortcut: "FN + □",
    readBaseReportId: 0x73,
    clearCode: 2,
    readOnly: false,
  },
  {
    selector: 0x61,
    key: "cross",
    glyph: "✕",
    shortcut: "FN + ✕",
    readBaseReportId: 0x76,
    clearCode: 3,
    readOnly: false,
  },
  {
    selector: 0x62,
    key: "circle",
    glyph: "○",
    shortcut: "FN + ○",
    readBaseReportId: 0x79,
    clearCode: 4,
    readOnly: false,
  },
] as const;

export const DUALSENSE_EDGE_READ_REPORT_IDS: readonly number[] = [
  0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x7b,
];

export const DUALSENSE_EDGE_BUTTONS: readonly {
  readonly index: number;
  readonly labelEn: string;
  readonly labelTr: string;
}[] = [
  { index: 0, labelEn: "D-Pad Up", labelTr: "D-Pad ↑" },
  { index: 1, labelEn: "D-Pad Right", labelTr: "D-Pad →" },
  { index: 2, labelEn: "D-Pad Down", labelTr: "D-Pad ↓" },
  { index: 3, labelEn: "D-Pad Left", labelTr: "D-Pad ←" },
  { index: 4, labelEn: "Circle (○)", labelTr: "Daire (○)" },
  { index: 5, labelEn: "Cross (✕)", labelTr: "Çarpı (✕)" },
  { index: 6, labelEn: "Square (□)", labelTr: "Kare (□)" },
  { index: 7, labelEn: "Triangle (△)", labelTr: "Üçgen (△)" },
  { index: 8, labelEn: "R1", labelTr: "R1" },
  { index: 9, labelEn: "R2", labelTr: "R2" },
  { index: 10, labelEn: "R3 (Right Stick)", labelTr: "R3 (Sağ Çubuk)" },
  { index: 11, labelEn: "L1", labelTr: "L1" },
  { index: 12, labelEn: "L2", labelTr: "L2" },
  { index: 13, labelEn: "L3 (Left Stick)", labelTr: "L3 (Sol Çubuk)" },
  { index: 14, labelEn: "Left Paddle (LB)", labelTr: "Sol Pedal (LB)" },
  { index: 15, labelEn: "Right Paddle (RB)", labelTr: "Sağ Pedal (RB)" },
];

type CurveAdjSpec =
  | readonly [number]
  | readonly [number, number]
  | readonly [number, readonly [number, number]];

export interface DualSenseEdgeStickPresetMeta {
  readonly id: DualSenseEdgeStickCurveId;
  readonly nameEn: string;
  readonly nameTr: string;
  readonly modifier: number;
  readonly adj: readonly [
    CurveAdjSpec,
    CurveAdjSpec,
    CurveAdjSpec,
    CurveAdjSpec,
    CurveAdjSpec,
    CurveAdjSpec,
  ];
}

export const DUALSENSE_EDGE_STICK_PRESETS: readonly DualSenseEdgeStickPresetMeta[] = [
  {
    id: 0,
    nameEn: "Default",
    nameTr: "Varsayılan",
    modifier: 3,
    adj: [[128], [128], [196], [196], [225], [225]],
  },
  {
    id: 1,
    nameEn: "Quick",
    nameTr: "Hızlı",
    modifier: 3,
    adj: [[38], [38], [122, -3], [139, [6, 5]], [255], [255]],
  },
  {
    id: 2,
    nameEn: "Precise",
    nameTr: "Hassas",
    modifier: 4,
    adj: [
      [70, 3],
      [57, [-3, -4]],
      [134, 3],
      [115, [-6, -7]],
      [196, 2],
      [177, [-7, -8]],
    ],
  },
  {
    id: 3,
    nameEn: "Steady",
    nameTr: "Kararlı",
    modifier: 4,
    adj: [
      [62, -1],
      [62, -1],
      [120, -4],
      [129, [0, -1]],
      [197, [3, 2]],
      [179, [-5, -6]],
    ],
  },
  {
    id: 4,
    nameEn: "Digital",
    nameTr: "Dijital",
    modifier: 3,
    adj: [[38], [38], [38], [75, 18], [255], [255]],
  },
  {
    id: 5,
    nameEn: "Dynamic",
    nameTr: "Dinamik",
    modifier: 3,
    adj: [[69, [3, 2]], [57, [-3, -4]], [183, [-4, -5]], [198, 3], [255], [255]],
  },
];

export interface DualSenseEdgeStickConfig {
  readonly profileId: DualSenseEdgeStickCurveId;
  readonly modifier: number;
  readonly curveValues: readonly [number, number, number, number, number, number];
}

export interface DualSenseEdgeTriggerRange {
  readonly min: number; // 0..255
  readonly max: number; // 0..255
}

export interface DualSenseEdgeProfile {
  readonly id: string; // 16 comma-separated bytes (edge-config.com compatible)
  readonly label: string; // up to 40 UTF-16LE code units
  readonly profileButtonSelector: DualSenseEdgeSlotSelector | 0;
  readonly empty: boolean;
  readonly leftJoystick: DualSenseEdgeStickConfig;
  readonly rightJoystick: DualSenseEdgeStickConfig;
  readonly leftTrigger: DualSenseEdgeTriggerRange;
  readonly rightTrigger: DualSenseEdgeTriggerRange;
  readonly buttonMapping: readonly number[]; // 16 entries (0..15)
  readonly vibrationIntensity: number; // 0..3
  readonly triggerEffectIntensity: number; // 0..3
  readonly savedTimestampMs: number | null;
  readonly rawParts?: readonly [Uint8Array, Uint8Array, Uint8Array] | undefined;
}

export interface DualSenseEdgeEncodedReports {
  readonly selector: DualSenseEdgeWritableSelector;
  readonly wireParts: readonly [Uint8Array, Uint8Array, Uint8Array];
  readonly webHidPayloads: readonly [Uint8Array, Uint8Array, Uint8Array];
  readonly profileCrc: number;
  readonly reportCrcs: readonly [number, number, number];
}

const READ_BASE_TO_SELECTOR: Readonly<Record<number, DualSenseEdgeSlotSelector>> = {
  112: 0x63,
  115: 0x60,
  118: 0x61,
  121: 0x62,
};

const CLEAR_CODE_BY_SELECTOR: Readonly<Record<DualSenseEdgeWritableSelector, 2 | 3 | 4>> = {
  96: 2,
  97: 3,
  98: 4,
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function evalCurveAdj(spec: CurveAdjSpec, idx: number): number {
  const initial = spec[0];
  const mod = spec[1];
  if (mod === undefined) return initial;
  if (typeof mod === "number") return initial + idx * mod;
  let value = initial;
  for (let r = 0; r < idx; r++) {
    value += mod[r % mod.length] ?? 0;
  }
  return value;
}

export function computeDualSenseEdgeStickCurve(
  presetId: DualSenseEdgeStickCurveId,
  adjustmentIndex = 5,
  deadzonePct = 0,
): readonly [number, number, number, number, number, number] {
  const preset = DUALSENSE_EDGE_STICK_PRESETS[presetId] ?? DUALSENSE_EDGE_STICK_PRESETS[0];
  if (!preset) return [128, 128, 196, 196, 225, 225];
  const clampedIdx = Math.max(0, Math.min(10, Math.round(adjustmentIndex)));
  const vals = preset.adj.map((spec) => clampByte(evalCurveAdj(spec, clampedIdx)));
  const out: [number, number, number, number, number, number] = [
    vals[0] ?? 128,
    vals[1] ?? 128,
    vals[2] ?? 196,
    vals[3] ?? 196,
    vals[4] ?? 225,
    vals[5] ?? 225,
  ];
  const dz = Math.max(0, Math.min(30, Math.round(deadzonePct)));
  if (dz > 0) {
    out[0] = clampByte((dz / 100) * 255);
    out[1] = 0;
  }
  return out;
}

export function detectDualSenseEdgeDeadzonePct(curve: readonly number[]): number {
  const x0 = curve[0] ?? 0;
  const y0 = curve[1] ?? 0;
  if (y0 === 0 && x0 > 0) {
    return Math.round((x0 / 255) * 100);
  }
  return 0;
}

export function detectDualSenseEdgeCurveIndex(
  presetId: DualSenseEdgeStickCurveId,
  curve: readonly number[],
): number {
  const tail = curve.slice(2, 6).join(",");
  for (let i = 0; i <= 10; i++) {
    const candidate = computeDualSenseEdgeStickCurve(presetId, i, 0);
    if (candidate.slice(2, 6).join(",") === tail) return i;
  }
  return 5;
}

export function createDefaultDualSenseEdgeStick(
  presetId: DualSenseEdgeStickCurveId = 0,
  adjustmentIndex = 5,
  deadzonePct = 0,
): DualSenseEdgeStickConfig {
  const preset = DUALSENSE_EDGE_STICK_PRESETS[presetId] ?? DUALSENSE_EDGE_STICK_PRESETS[0];
  return {
    profileId: presetId,
    modifier: preset?.modifier ?? 3,
    curveValues: computeDualSenseEdgeStickCurve(presetId, adjustmentIndex, deadzonePct),
  };
}

export function createNewDualSenseEdgeProfile(
  label: string,
  selector: DualSenseEdgeSlotSelector | 0 = 0,
  empty = false,
): DualSenseEdgeProfile {
  const idBytes = Array.from({ length: 16 }, (_, i) => (selector + i * 17 + 7) & 0xff);
  return {
    id: idBytes.join(","),
    label: label.slice(0, 40),
    profileButtonSelector: selector,
    empty,
    leftJoystick: createDefaultDualSenseEdgeStick(0, 5, 0),
    rightJoystick: createDefaultDualSenseEdgeStick(0, 5, 0),
    leftTrigger: { min: 0, max: 255 },
    rightTrigger: { min: 0, max: 255 },
    buttonMapping: Array.from({ length: 16 }, (_, i) => i),
    vibrationIntensity: 3,
    triggerEffectIntensity: 3,
    savedTimestampMs: null,
  };
}

function normalizeWire64(raw: Uint8Array, expectedReportId: number): Uint8Array {
  const out = new Uint8Array(64);
  if (raw.byteLength >= 64 && raw[0] === expectedReportId) {
    out.set(raw.subarray(0, 64), 0);
  } else if (raw.byteLength === 63) {
    out[0] = expectedReportId;
    out.set(raw.subarray(0, 63), 1);
  } else {
    out[0] = expectedReportId;
    out.set(raw.subarray(0, Math.min(63, raw.byteLength)), 1);
  }
  return out;
}

function decodeUtf16LeSegment(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i + 1 < bytes.byteLength; i += 2) {
    const cu = (bytes[i] ?? 0) | ((bytes[i + 1] ?? 0) << 8);
    if (cu === 0) break;
    out += String.fromCharCode(cu);
  }
  return out;
}

function encodeUtf16LeUnits(label: string): number[] {
  const units: number[] = [];
  for (const ch of label) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0 || cp > 0xffff) continue;
    units.push(cp);
    if (units.length >= 40) break;
  }
  return units;
}

/**
 * Computes the 170-byte whole-profile IEEE CRC-32 stored in Part 2 bytes 56..59.
 */
export function computeDualSenseEdgeProfileCrc(
  wireParts: readonly [Uint8Array, Uint8Array, Uint8Array],
): number {
  const payload170 = new Uint8Array(170);
  payload170.set(wireParts[0].subarray(2, 60), 0);
  payload170.set(wireParts[1].subarray(2, 60), 58);
  payload170.set(wireParts[2].subarray(2, 56), 116);
  return computeCrc32Ieee(payload170);
}

/**
 * Computes the per-report IEEE CRC-32 (seed 0xA3 over 64B wire with trailing 4 CRC bytes zeroed).
 */
export function computeDualSenseEdgeReportCrc(wire64: Uint8Array): number {
  const zeroed = new Uint8Array(64);
  zeroed.set(wire64.subarray(0, 60), 0);
  return computeSeededCrc32Ieee([0xa3], zeroed);
}

export function verifyDualSenseEdgeReportCrc(wire64: Uint8Array): boolean {
  if (wire64.byteLength < 64) return false;
  const view = new DataView(wire64.buffer, wire64.byteOffset, wire64.byteLength);
  const actual = view.getUint32(60, true);
  return actual === computeDualSenseEdgeReportCrc(wire64);
}

export function parseDualSenseEdgeSlot(
  rawParts: readonly [Uint8Array, Uint8Array, Uint8Array],
  readBaseReportId: 0x70 | 0x73 | 0x76 | 0x79,
): DualSenseEdgeProfile {
  const p0 = normalizeWire64(rawParts[0], readBaseReportId);
  const p1 = normalizeWire64(rawParts[1], readBaseReportId + 1);
  const p2 = normalizeWire64(rawParts[2], readBaseReportId + 2);
  const selector = READ_BASE_TO_SELECTOR[readBaseReportId] ?? 0x63;
  if (
    !verifyDualSenseEdgeReportCrc(p0) ||
    !verifyDualSenseEdgeReportCrc(p1) ||
    !verifyDualSenseEdgeReportCrc(p2)
  ) {
    throw new Error("DualSense Edge profile report CRC-32 mismatch.");
  }
  const empty = p0[1] === 16;
  if (!empty) {
    const storedCrc = new DataView(p2.buffer, p2.byteOffset, p2.byteLength).getUint32(56, true);
    if (storedCrc !== computeDualSenseEdgeProfileCrc([p0, p1, p2])) {
      throw new Error("DualSense Edge profile CRC-32 mismatch.");
    }
  }
  if (empty) {
    return {
      ...createNewDualSenseEdgeProfile("", selector, true),
      rawParts: [p0, p1, p2],
    };
  }

  const label = decodeUtf16LeSegment(p0.subarray(6, 60)) + decodeUtf16LeSegment(p1.subarray(2, 28));
  const id = Array.from(p1.subarray(28, 44)).join(",");
  const rawLId = p2[30] ?? 0;
  const rawRId = p2[32] ?? 0;
  const leftId = (rawLId <= 5 ? rawLId : 0) as DualSenseEdgeStickCurveId;
  const rightId = (rawRId <= 5 ? rawRId : 0) as DualSenseEdgeStickCurveId;

  const rawLCurve: [number, number, number, number, number, number] = [
    p1[47] ?? 0,
    p1[48] ?? 0,
    p1[49] ?? 0,
    p1[50] ?? 0,
    p1[51] ?? 0,
    p1[52] ?? 0,
  ];
  const rawRCurve: [number, number, number, number, number, number] = [
    p1[56] ?? 0,
    p1[57] ?? 0,
    p1[58] ?? 0,
    p1[59] ?? 0,
    p2[2] ?? 0,
    p2[3] ?? 0,
  ];
  const leftCurve = rawLCurve.every((v) => v === 0)
    ? computeDualSenseEdgeStickCurve(leftId, 5, 0)
    : rawLCurve;
  const rightCurve = rawRCurve.every((v) => v === 0)
    ? computeDualSenseEdgeStickCurve(rightId, 5, 0)
    : rawRCurve;

  const buttonMapping = Array.from(p2.subarray(10, 26), (b, idx) => (b <= 15 ? b : idx));

  let tsMs = 0;
  let mult = 1;
  for (let i = 0; i < 6; i++) {
    tsMs += (p2[34 + i] ?? 0) * mult;
    mult *= 256;
  }

  return {
    id,
    label,
    profileButtonSelector: selector,
    empty: false,
    leftJoystick: {
      profileId: leftId,
      modifier: p1[44] || (DUALSENSE_EDGE_STICK_PRESETS[leftId]?.modifier ?? 3),
      curveValues: leftCurve,
    },
    rightJoystick: {
      profileId: rightId,
      modifier: p1[53] || (DUALSENSE_EDGE_STICK_PRESETS[rightId]?.modifier ?? 3),
      curveValues: rightCurve,
    },
    leftTrigger: { min: p2[4] ?? 0, max: p2[5] ?? 255 },
    rightTrigger: { min: p2[6] ?? 0, max: p2[7] ?? 255 },
    buttonMapping,
    vibrationIntensity: 3,
    triggerEffectIntensity: 3,
    savedTimestampMs: tsMs > 0 ? tsMs : null,
    rawParts: [p0, p1, p2],
  };
}

/**
 * Encodes a DualSense Edge profile into 3 × 64B wire reports (and 3 × 63B WebHID payloads)
 * for slot selector 0x60 (Square), 0x61 (Cross), or 0x62 (Circle), preserving unknown raw bytes
 * and computing both the 170B whole-profile CRC-32 and the 0xA3 per-report CRC-32s.
 */
export function encodeDualSenseEdgeProfileParts(
  profile: DualSenseEdgeProfile,
  selector: DualSenseEdgeWritableSelector,
  timestampMs = Date.now(),
): DualSenseEdgeEncodedReports {
  const base = profile.rawParts && !profile.empty ? profile.rawParts : null;
  const p0 = new Uint8Array(64);
  const p1 = new Uint8Array(64);
  const p2 = new Uint8Array(64);
  if (base) {
    p0.set(base[0].subarray(0, 64));
    p1.set(base[1].subarray(0, 64));
    p2.set(base[2].subarray(0, 64));
  }
  const parts: [Uint8Array, Uint8Array, Uint8Array] = [p0, p1, p2];
  for (const part of parts) {
    part.fill(0, 60, 64);
    part[0] = selector;
  }
  p0[1] = 0;
  p0[2] = 1;
  p1[1] = 1;
  p2[1] = 2;

  // UTF-16LE profile label: 27 code units in part0[6..59], 13 in part1[2..27]
  p0.fill(0, 6, 60);
  p1.fill(0, 2, 28);
  const units = encodeUtf16LeUnits(profile.label.trim() || "Profile");
  for (let i = 0; i < units.length; i++) {
    const u = units[i] ?? 0;
    if (i < 27) {
      p0[6 + i * 2] = u & 0xff;
      p0[7 + i * 2] = (u >>> 8) & 0xff;
    } else {
      const j = i - 27;
      p1[2 + j * 2] = u & 0xff;
      p1[3 + j * 2] = (u >>> 8) & 0xff;
    }
  }

  // 16-byte profile ID
  const idParts = profile.id.split(",").map((s) => Number(s) & 0xff);
  for (let i = 0; i < 16; i++) {
    p1[28 + i] = idParts[i] ?? 0;
  }

  // Stick curves & modifiers
  const leftPreset =
    DUALSENSE_EDGE_STICK_PRESETS[profile.leftJoystick.profileId] ?? DUALSENSE_EDGE_STICK_PRESETS[0];
  const rightPreset =
    DUALSENSE_EDGE_STICK_PRESETS[profile.rightJoystick.profileId] ??
    DUALSENSE_EDGE_STICK_PRESETS[0];
  p2[30] = profile.leftJoystick.profileId;
  p2[32] = profile.rightJoystick.profileId;
  p1[44] = profile.leftJoystick.modifier || (leftPreset?.modifier ?? 3);
  p1[53] = profile.rightJoystick.modifier || (rightPreset?.modifier ?? 3);

  const lc = profile.leftJoystick.curveValues.map(clampByte);
  const rc = profile.rightJoystick.curveValues.map(clampByte);
  for (let i = 0; i < 6; i++) p1[47 + i] = lc[i] ?? 0;
  for (let i = 0; i < 4; i++) p1[56 + i] = rc[i] ?? 0;
  p2[2] = rc[4] ?? 0;
  p2[3] = rc[5] ?? 0;

  // Trigger deadzone travel bounds (min <= max)
  const lMin = clampByte(profile.leftTrigger.min);
  const lMax = Math.max(lMin, clampByte(profile.leftTrigger.max));
  const rMin = clampByte(profile.rightTrigger.min);
  const rMax = Math.max(rMin, clampByte(profile.rightTrigger.max));
  p2[4] = lMin;
  p2[5] = lMax;
  p2[6] = rMin;
  p2[7] = rMax;

  // 16-button hardware mapping table
  for (let i = 0; i < 16; i++) {
    const mapped = profile.buttonMapping[i] ?? i;
    p2[10 + i] = mapped >= 0 && mapped <= 15 ? mapped : i;
  }

  // 48-bit little-endian save timestamp (ms)
  let ts = Math.max(0, Math.floor(timestampMs));
  for (let i = 0; i < 6; i++) {
    p2[34 + i] = ts % 256;
    ts = Math.floor(ts / 256);
  }

  // Whole-profile 170B CRC-32 in Part 2 bytes 56..59
  const profileCrc = computeDualSenseEdgeProfileCrc(parts);
  new DataView(p2.buffer).setUint32(56, profileCrc, true);

  // Per-report 0xA3 CRC-32 in bytes 60..63 of each part
  const reportCrcs: [number, number, number] = [0, 0, 0];
  for (let idx = 0; idx < 3; idx++) {
    const part = parts[idx];
    if (!part) continue;
    const rcrc = computeDualSenseEdgeReportCrc(part);
    reportCrcs[idx] = rcrc;
    new DataView(part.buffer).setUint32(60, rcrc, true);
  }

  return {
    selector,
    wireParts: parts,
    webHidPayloads: [p0.slice(1), p1.slice(1), p2.slice(1)],
    profileCrc,
    reportCrcs,
  };
}

/**
 * Encodes Feature Report 0x68 (63B WebHID payload) to clear a custom Edge profile slot.
 */
export function encodeDualSenseEdgeClear0x68(selector: DualSenseEdgeWritableSelector): Uint8Array {
  const payload = new Uint8Array(63);
  payload[0] = CLEAR_CODE_BY_SELECTOR[selector];
  return payload;
}

/**
 * Exports an Edge profile in `edge-config.com` interchangeable JSON format.
 */
export function exportDualSenseEdgeProfileJson(profile: DualSenseEdgeProfile): string {
  return JSON.stringify(
    {
      id: profile.id,
      label: profile.label,
      leftJoystick: {
        profileId: profile.leftJoystick.profileId,
        modifier: profile.leftJoystick.modifier,
        curveValues: [...profile.leftJoystick.curveValues],
      },
      rightJoystick: {
        profileId: profile.rightJoystick.profileId,
        modifier: profile.rightJoystick.modifier,
        curveValues: [...profile.rightJoystick.curveValues],
      },
      leftTrigger: { min: profile.leftTrigger.min, max: profile.leftTrigger.max },
      rightTrigger: { min: profile.rightTrigger.min, max: profile.rightTrigger.max },
      buttonMapping: { buttons: [...profile.buttonMapping] },
      profileButtonSelector: profile.profileButtonSelector,
      vibrationIntensity: profile.vibrationIntensity,
      triggerEffectIntensity: profile.triggerEffectIntensity,
    },
    null,
    2,
  );
}

export function parseDualSenseEdgeProfileJson(jsonText: string): DualSenseEdgeProfile {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid DualSense Edge profile JSON.");
  }
  const label = typeof raw.label === "string" ? raw.label.slice(0, 40) : "Imported Profile";
  const base = createNewDualSenseEdgeProfile(label, 0, false);

  const parseStick = (
    node: unknown,
    fallback: DualSenseEdgeStickConfig,
  ): DualSenseEdgeStickConfig => {
    if (!node || typeof node !== "object") return fallback;
    const obj = node as Record<string, unknown>;
    const pidRaw = Number(obj.profileId ?? fallback.profileId);
    const profileId = (
      pidRaw >= 0 && pidRaw <= 5 ? Math.round(pidRaw) : 0
    ) as DualSenseEdgeStickCurveId;
    const arr = Array.isArray(obj.curveValues) ? obj.curveValues : fallback.curveValues;
    const curveValues: [number, number, number, number, number, number] = [
      clampByte(Number(arr[0] ?? fallback.curveValues[0])),
      clampByte(Number(arr[1] ?? fallback.curveValues[1])),
      clampByte(Number(arr[2] ?? fallback.curveValues[2])),
      clampByte(Number(arr[3] ?? fallback.curveValues[3])),
      clampByte(Number(arr[4] ?? fallback.curveValues[4])),
      clampByte(Number(arr[5] ?? fallback.curveValues[5])),
    ];
    return {
      profileId,
      modifier: Number(obj.modifier) || (DUALSENSE_EDGE_STICK_PRESETS[profileId]?.modifier ?? 3),
      curveValues,
    };
  };

  const parseTrigger = (node: unknown): DualSenseEdgeTriggerRange => {
    if (!node || typeof node !== "object") return { min: 0, max: 255 };
    const obj = node as Record<string, unknown>;
    const min = clampByte(Number(obj.min ?? 0));
    const max = Math.max(min, clampByte(Number(obj.max ?? 255)));
    return { min, max };
  };

  const btnObj = raw.buttonMapping as Record<string, unknown> | undefined;
  const rawButtons = Array.isArray(btnObj?.buttons) ? btnObj.buttons : base.buttonMapping;
  const buttonMapping = Array.from({ length: 16 }, (_, i) => {
    const val = Number(rawButtons[i] ?? i);
    return Number.isInteger(val) && val >= 0 && val <= 15 ? val : i;
  });

  const selRaw = Number(raw.profileButtonSelector ?? 0);
  const selector: DualSenseEdgeSlotSelector | 0 =
    selRaw === 0x60 || selRaw === 0x61 || selRaw === 0x62 || selRaw === 0x63 ? selRaw : 0;

  return {
    id: typeof raw.id === "string" && raw.id.length > 0 ? raw.id : base.id,
    label,
    profileButtonSelector: selector,
    empty: false,
    leftJoystick: parseStick(raw.leftJoystick, base.leftJoystick),
    rightJoystick: parseStick(raw.rightJoystick, base.rightJoystick),
    leftTrigger: parseTrigger(raw.leftTrigger),
    rightTrigger: parseTrigger(raw.rightTrigger),
    buttonMapping,
    vibrationIntensity: Math.max(0, Math.min(3, Math.round(Number(raw.vibrationIntensity ?? 3)))),
    triggerEffectIntensity: Math.max(
      0,
      Math.min(3, Math.round(Number(raw.triggerEffectIntensity ?? 3))),
    ),
    savedTimestampMs: null,
  };
}
