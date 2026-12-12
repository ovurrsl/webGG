import type { DeviceFamilyId } from "../registry/device-catalog.js";
import { computeSha256Hex } from "../storage/local-store.js";
import type { DeviceShadowStateRecord } from "../storage/migrations.js";
import {
  decodeActuationPairToTenthsMm,
  decodeGlobalLevelToActuation,
} from "./apex-actuation-lut.js";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
} from "./crc32-ieee.js";

const SCHEMA19_ACTUATION_OFFSET = 10_998;
const SCHEMA19_GLOBAL_FLAG_OFFSET = 11_278;
const SCHEMA19_GLOBAL_LEVEL_OFFSET = 11_279;
const SCHEMA19_OLED_OFFSET = 11_415;
const SCHEMA19_OLED_SIZE = 640;
const SCHEMA19_RT_BITMAP_OFFSET = 12_055;
const SCHEMA19_RT_SENS_OFFSET = 12_068;
const SCHEMA19_PROTECTION_BITMAP_OFFSET = 12_138;
const SCHEMA19_PROTECTION_SENS_OFFSET = 12_156;
const SCHEMA19_RAPID_TAP_OFFSET = 12_226;
const SCHEMA19_RAPID_TAP_SIZE = 51; // 10*5 + 1 enable flag at 12276
const SCHEMA19_ANALOG_KEYS = 68;

const ALLOWED_FAMILIES = new Set<DeviceFamilyId>([
  "mouse-aerox3-gen2",
  "keyboard-apex-pro-gen3",
  "mouse-aerox5-wireless",
  "mouse-sensei-pro",
  "mouse-rival-pro",
  "headset-nova-pro",
  "audio-arena-9",
  "mousemat-qck-prism",
]);

export interface WebGGShadowBackupData {
  readonly logicalId: string;
  readonly activeDpiIndex: number;
  readonly dpiStages: readonly { readonly x: number; readonly y: number; readonly lod: number }[];
  readonly pollingWirelessHz: number;
  readonly pollingWiredHz: number;
  readonly rgbZones: readonly { readonly r: number; readonly g: number; readonly b: number }[];
}

export interface WebGGJsonBackupV1 {
  readonly format: "webgg-backup-v1";
  readonly exportedAtUtc: string;
  readonly deviceFamily: DeviceFamilyId;
  readonly kind: "schema19" | "mouse-shadow";
  readonly slot?: number;
  readonly sha256Hex: string;
  readonly blobBase64?: string;
  readonly shadow?: WebGGShadowBackupData;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertIntInRange(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${label}: expected integer in ${min}..${max}.`);
  }
  return value;
}

function validateShadowPayload(
  rawShadow: unknown,
  deviceFamily: DeviceFamilyId,
): WebGGShadowBackupData {
  if (!isRecord(rawShadow)) {
    throw new Error("Invalid shadow payload: expected object.");
  }
  if (typeof rawShadow.logicalId !== "string" || rawShadow.logicalId.length === 0) {
    throw new Error("Invalid shadow.logicalId.");
  }
  const isSenseiRival = deviceFamily === "mouse-sensei-pro" || deviceFamily === "mouse-rival-pro";
  if (
    !Array.isArray(rawShadow.dpiStages) ||
    (isSenseiRival
      ? rawShadow.dpiStages.length < 1 || rawShadow.dpiStages.length > 5
      : rawShadow.dpiStages.length !== 5)
  ) {
    throw new Error("Invalid shadow.dpiStages: expected 5 stages.");
  }
  const minDpi = isSenseiRival ? 1 : 100;
  const maxDpi = isSenseiRival ? 65000 : 26000;
  const maxLod = isSenseiRival ? 17 : 2;
  const maxWiredHz = isSenseiRival ? 8000 : 1000;
  const dpiStages = rawShadow.dpiStages.map((s, idx) => {
    if (!isRecord(s)) throw new Error(`Invalid shadow.dpiStages[${idx}].`);
    return {
      x: assertIntInRange(s.x, minDpi, maxDpi, `dpiStages[${idx}].x`),
      y: assertIntInRange(s.y, minDpi, maxDpi, `dpiStages[${idx}].y`),
      lod: assertIntInRange(s.lod, 0, maxLod, `dpiStages[${idx}].lod`),
    };
  });
  if (!Array.isArray(rawShadow.rgbZones)) {
    throw new Error("Invalid shadow.rgbZones.");
  }
  const rgbZones = rawShadow.rgbZones.map((z, idx) => {
    if (!isRecord(z)) throw new Error(`Invalid shadow.rgbZones[${idx}].`);
    return {
      r: assertIntInRange(z.r, 0, 255, `rgbZones[${idx}].r`),
      g: assertIntInRange(z.g, 0, 255, `rgbZones[${idx}].g`),
      b: assertIntInRange(z.b, 0, 255, `rgbZones[${idx}].b`),
    };
  });

  return {
    logicalId: rawShadow.logicalId,
    activeDpiIndex: assertIntInRange(
      rawShadow.activeDpiIndex,
      0,
      Math.max(0, dpiStages.length - 1),
      "activeDpiIndex",
    ),
    dpiStages,
    pollingWirelessHz: assertIntInRange(
      rawShadow.pollingWirelessHz,
      125,
      8000,
      "pollingWirelessHz",
    ),
    pollingWiredHz: assertIntInRange(rawShadow.pollingWiredHz, 125, maxWiredHz, "pollingWiredHz"),
    rgbZones,
  };
}

function validateWebGGJsonBackupV1(raw: unknown): WebGGJsonBackupV1 {
  if (!isRecord(raw)) {
    throw new Error("Backup JSON root must be an object.");
  }
  if (raw.format !== "webgg-backup-v1") {
    throw new Error("Unsupported backup format; expected webgg-backup-v1.");
  }
  if (typeof raw.exportedAtUtc !== "string" || raw.exportedAtUtc.length < 10) {
    throw new Error("Invalid exportedAtUtc timestamp.");
  }
  if (
    typeof raw.deviceFamily !== "string" ||
    !ALLOWED_FAMILIES.has(raw.deviceFamily as DeviceFamilyId)
  ) {
    throw new Error("Unsupported deviceFamily in backup JSON.");
  }
  if (raw.kind !== "schema19" && raw.kind !== "mouse-shadow") {
    throw new Error("Unsupported backup kind.");
  }
  if (typeof raw.sha256Hex !== "string" || !/^[0-9a-f]{64}$/i.test(raw.sha256Hex)) {
    throw new Error("Invalid sha256Hex checksum in backup JSON.");
  }

  const slot = raw.slot !== undefined ? assertIntInRange(raw.slot, 1, 5, "slot") : undefined;
  const blobBase64 =
    raw.blobBase64 !== undefined
      ? typeof raw.blobBase64 === "string" && raw.blobBase64.length > 0
        ? raw.blobBase64
        : (() => {
            throw new Error("Invalid blobBase64 payload.");
          })()
      : undefined;
  const shadow =
    raw.shadow !== undefined
      ? validateShadowPayload(raw.shadow, raw.deviceFamily as DeviceFamilyId)
      : undefined;

  return {
    format: "webgg-backup-v1",
    exportedAtUtc: raw.exportedAtUtc,
    deviceFamily: raw.deviceFamily as DeviceFamilyId,
    kind: raw.kind,
    ...(slot !== undefined ? { slot } : {}),
    sha256Hex: raw.sha256Hex,
    ...(blobBase64 !== undefined ? { blobBase64 } : {}),
    ...(shadow !== undefined ? { shadow } : {}),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function exportSchema19BackupJson(slot: number, blob: Uint8Array): Promise<string> {
  const check = validateSchema19Profile(blob);
  if (!check.valid) {
    throw new Error(`Cannot export invalid Schema 19 blob: ${check.reason}`);
  }
  const sha256Hex = await computeSha256Hex(blob);
  const payload: WebGGJsonBackupV1 = {
    format: "webgg-backup-v1",
    exportedAtUtc: new Date().toISOString(),
    deviceFamily: "keyboard-apex-pro-gen3",
    kind: "schema19",
    slot,
    sha256Hex,
    blobBase64: bytesToBase64(blob),
  };
  return JSON.stringify(payload, null, 2);
}

export async function exportShadowBackupJson(
  deviceFamily: DeviceFamilyId,
  shadow: DeviceShadowStateRecord,
): Promise<string> {
  const canonicalShadow: WebGGShadowBackupData = {
    logicalId: shadow.logicalId,
    activeDpiIndex: shadow.activeDpiIndex,
    dpiStages: shadow.dpiStages.map((s) => ({ x: s.x, y: s.y, lod: s.lod })),
    pollingWirelessHz: shadow.pollingWirelessHz,
    pollingWiredHz: shadow.pollingWiredHz,
    rgbZones: shadow.rgbZones.map((z) => ({ r: z.r, g: z.g, b: z.b })),
  };
  const sha256Hex = await computeSha256Hex(
    new TextEncoder().encode(JSON.stringify(canonicalShadow)),
  );
  const payload: WebGGJsonBackupV1 = {
    format: "webgg-backup-v1",
    exportedAtUtc: new Date().toISOString(),
    deviceFamily,
    kind: "mouse-shadow",
    sha256Hex,
    shadow: canonicalShadow,
  };
  return JSON.stringify(payload, null, 2);
}

export type ParsedBackupResult =
  | {
      readonly kind: "schema19";
      readonly slot: number;
      readonly blob: Uint8Array;
      readonly profileName: string;
      readonly sha256Hex: string;
    }
  | {
      readonly kind: "mouse-shadow";
      readonly deviceFamily: DeviceFamilyId;
      readonly shadow: WebGGShadowBackupData;
      readonly sha256Hex: string;
    };

export async function parseAndVerifyBackupJson(jsonText: string): Promise<ParsedBackupResult> {
  const raw = JSON.parse(jsonText) as unknown;
  const parsed = validateWebGGJsonBackupV1(raw);

  if (parsed.kind === "schema19") {
    if (!parsed.blobBase64) {
      throw new Error("Schema 19 backup JSON is missing blobBase64.");
    }
    const blob = base64ToBytes(parsed.blobBase64);
    const actualSha = await computeSha256Hex(blob);
    if (actualSha.toLowerCase() !== parsed.sha256Hex.toLowerCase()) {
      throw new Error("JSON backup SHA-256 verification failed.");
    }
    const check = validateSchema19Profile(blob);
    if (!check.valid) {
      throw new Error(`Invalid Schema 19 profile inside JSON backup: ${check.reason}`);
    }
    if (parsed.slot === undefined || parsed.slot < 1 || parsed.slot > 5) {
      throw new Error("Schema 19 backup JSON must include a slot from 1 to 5.");
    }
    return {
      kind: "schema19",
      slot: parsed.slot,
      blob,
      profileName: check.profileName,
      sha256Hex: actualSha,
    };
  }

  if (!parsed.shadow) {
    throw new Error("Mouse shadow backup JSON is missing shadow payload.");
  }
  const actualSha = await computeSha256Hex(new TextEncoder().encode(JSON.stringify(parsed.shadow)));
  if (actualSha.toLowerCase() !== parsed.sha256Hex.toLowerCase()) {
    throw new Error("Mouse shadow backup SHA-256 verification failed.");
  }
  return {
    kind: "mouse-shadow",
    deviceFamily: parsed.deviceFamily,
    shadow: parsed.shadow,
    sha256Hex: actualSha,
  };
}

function getEffectiveKeyActuationTenths(blob: Uint8Array, physicalIdx: number): number {
  const isGlobal = (blob[SCHEMA19_GLOBAL_FLAG_OFFSET] ?? 0) !== 0;
  if (isGlobal) {
    return decodeGlobalLevelToActuation(blob[SCHEMA19_GLOBAL_LEVEL_OFFSET] ?? 11).tenthsMm;
  }
  const off = SCHEMA19_ACTUATION_OFFSET + physicalIdx * 2;
  return decodeActuationPairToTenthsMm(blob[off] ?? 45, blob[off + 1] ?? 49);
}

function isBitmapBitSet(blob: Uint8Array, baseOffset: number, physicalIdx: number): boolean {
  const byteIdx = Math.floor(physicalIdx / 8);
  const bitIdx = physicalIdx % 8;
  return (((blob[baseOffset + byteIdx] ?? 0) >> bitIdx) & 1) === 1;
}

export interface Schema19KeyDiffItem {
  readonly physicalIndex: number;
  readonly currentTenthsMm: number;
  readonly incomingTenthsMm: number;
  readonly currentRtEnabled: boolean;
  readonly incomingRtEnabled: boolean;
  readonly currentRtTenthsMm: number;
  readonly incomingRtTenthsMm: number;
}

export interface Schema19VisualDiff {
  readonly profileNameChanged: boolean;
  readonly currentProfileName: string;
  readonly incomingProfileName: string;
  readonly keyChanges: readonly Schema19KeyDiffItem[];
  readonly rapidTapChanged: boolean;
  readonly protectionChanged: boolean;
  readonly oledChangedBytes: number;
  readonly hasAnyChange: boolean;
}

export function diffSchema19Profiles(
  currentBlob: Uint8Array,
  incomingBlob: Uint8Array,
): Schema19VisualDiff {
  const curCheck = validateSchema19Profile(currentBlob);
  const incCheck = validateSchema19Profile(incomingBlob);
  if (!curCheck.valid) {
    throw new Error(`Current Schema 19 blob invalid: ${curCheck.reason}`);
  }
  if (!incCheck.valid) {
    throw new Error(`Incoming Schema 19 blob invalid: ${incCheck.reason}`);
  }

  const keyChanges: Schema19KeyDiffItem[] = [];
  for (let idx = 0; idx < SCHEMA19_ANALOG_KEYS; idx++) {
    const curMm = getEffectiveKeyActuationTenths(currentBlob, idx);
    const incMm = getEffectiveKeyActuationTenths(incomingBlob, idx);
    const curRt = isBitmapBitSet(currentBlob, SCHEMA19_RT_BITMAP_OFFSET, idx);
    const incRt = isBitmapBitSet(incomingBlob, SCHEMA19_RT_BITMAP_OFFSET, idx);
    const curRtSens = currentBlob[SCHEMA19_RT_SENS_OFFSET + idx] ?? 2;
    const incRtSens = incomingBlob[SCHEMA19_RT_SENS_OFFSET + idx] ?? 2;

    if (curMm !== incMm || curRt !== incRt || curRtSens !== incRtSens) {
      keyChanges.push({
        physicalIndex: idx,
        currentTenthsMm: curMm,
        incomingTenthsMm: incMm,
        currentRtEnabled: curRt,
        incomingRtEnabled: incRt,
        currentRtTenthsMm: curRtSens,
        incomingRtTenthsMm: incRtSens,
      });
    }
  }

  let rapidTapChanged = false;
  for (let i = 0; i < SCHEMA19_RAPID_TAP_SIZE; i++) {
    if (
      currentBlob[SCHEMA19_RAPID_TAP_OFFSET + i] !== incomingBlob[SCHEMA19_RAPID_TAP_OFFSET + i]
    ) {
      rapidTapChanged = true;
      break;
    }
  }

  let protectionChanged = false;
  for (let i = 0; i < 88; i++) {
    if (
      currentBlob[SCHEMA19_PROTECTION_BITMAP_OFFSET + i] !==
      incomingBlob[SCHEMA19_PROTECTION_BITMAP_OFFSET + i]
    ) {
      protectionChanged = true;
      break;
    }
  }

  let oledChangedBytes = 0;
  for (let i = 0; i < SCHEMA19_OLED_SIZE; i++) {
    if (currentBlob[SCHEMA19_OLED_OFFSET + i] !== incomingBlob[SCHEMA19_OLED_OFFSET + i]) {
      oledChangedBytes++;
    }
  }

  const profileNameChanged = curCheck.profileName !== incCheck.profileName;
  const hasAnyChange =
    profileNameChanged ||
    keyChanges.length > 0 ||
    rapidTapChanged ||
    protectionChanged ||
    oledChangedBytes > 0;

  return {
    profileNameChanged,
    currentProfileName: curCheck.profileName,
    incomingProfileName: incCheck.profileName,
    keyChanges,
    rapidTapChanged,
    protectionChanged,
    oledChangedBytes,
    hasAnyChange,
  };
}

export interface Schema19MergeSelection {
  readonly applyActuationAndRt?: boolean;
  readonly applyRapidTap?: boolean;
  readonly applyProtection?: boolean;
  readonly applyOled?: boolean;
}

/**
 * Merges only selected sections from `incomingBlob` onto `currentBlob` while keeping
 * existing keybindings & 9,600 B macro container (`1398..10997`) completely intact.
 */
export function mergeSelectedSchema19Sections(
  currentBlob: Uint8Array,
  incomingBlob: Uint8Array,
  selection: Schema19MergeSelection = {},
): Uint8Array {
  const curCheck = validateSchema19Profile(currentBlob);
  const incCheck = validateSchema19Profile(incomingBlob);
  if (!curCheck.valid || !incCheck.valid) {
    throw new Error("Both current and incoming profiles must be valid Schema 19 blobs.");
  }

  const out = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  out.set(currentBlob);

  if (selection.applyActuationAndRt ?? true) {
    out.set(
      incomingBlob.subarray(SCHEMA19_ACTUATION_OFFSET, SCHEMA19_GLOBAL_LEVEL_OFFSET + 1),
      SCHEMA19_ACTUATION_OFFSET,
    );
    out.set(
      incomingBlob.subarray(SCHEMA19_RT_BITMAP_OFFSET, SCHEMA19_RT_SENS_OFFSET + 70),
      SCHEMA19_RT_BITMAP_OFFSET,
    );
  }
  if (selection.applyRapidTap ?? true) {
    out.set(
      incomingBlob.subarray(
        SCHEMA19_RAPID_TAP_OFFSET,
        SCHEMA19_RAPID_TAP_OFFSET + SCHEMA19_RAPID_TAP_SIZE,
      ),
      SCHEMA19_RAPID_TAP_OFFSET,
    );
  }
  if (selection.applyProtection ?? true) {
    out.set(
      incomingBlob.subarray(
        SCHEMA19_PROTECTION_BITMAP_OFFSET,
        SCHEMA19_PROTECTION_SENS_OFFSET + 70,
      ),
      SCHEMA19_PROTECTION_BITMAP_OFFSET,
    );
  }
  if (selection.applyOled ?? false) {
    out.set(
      incomingBlob.subarray(SCHEMA19_OLED_OFFSET, SCHEMA19_OLED_OFFSET + SCHEMA19_OLED_SIZE),
      SCHEMA19_OLED_OFFSET,
    );
  }

  const view = new DataView(out.buffer);
  const nextCrc = computeCrc32Ieee(out.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END));
  view.setUint32(0, nextCrc, true);
  return out;
}

export interface MouseShadowVisualDiff {
  readonly activeDpiChanged: boolean;
  readonly dpiStagesChanged: boolean;
  readonly pollingChanged: boolean;
  readonly rgbChanged: boolean;
  readonly hasAnyChange: boolean;
}

export function diffShadowStates(
  current: Pick<
    DeviceShadowStateRecord,
    "activeDpiIndex" | "dpiStages" | "pollingWirelessHz" | "pollingWiredHz" | "rgbZones"
  >,
  incoming: WebGGShadowBackupData,
): MouseShadowVisualDiff {
  const activeDpiChanged = current.activeDpiIndex !== incoming.activeDpiIndex;
  const dpiStagesChanged = JSON.stringify(current.dpiStages) !== JSON.stringify(incoming.dpiStages);
  const pollingChanged =
    current.pollingWirelessHz !== incoming.pollingWirelessHz ||
    current.pollingWiredHz !== incoming.pollingWiredHz;
  const rgbChanged = JSON.stringify(current.rgbZones) !== JSON.stringify(incoming.rgbZones);
  return {
    activeDpiChanged,
    dpiStagesChanged,
    pollingChanged,
    rgbChanged,
    hasAnyChange: activeDpiChanged || dpiStagesChanged || pollingChanged || rgbChanged,
  };
}
