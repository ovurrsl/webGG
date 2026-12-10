import {
  computeCrc32Ieee,
  decodeActuationPairToTenthsMm,
  decodeGlobalLevelToActuation,
  encodeTenthsMmToActuationPair,
  findPrimaryKeyByHidUsage,
  SCHEMA19_ANALOG_KEY_COUNT,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
} from "@webgg/core";
import type { DecodedSchema19KeyState, DecodedSchema19Profile } from "../capabilities.js";

const ACTUATION_OFFSET = 10_998;
const GLOBAL_FLAG_OFFSET = 11_278;
const GLOBAL_LEVEL_OFFSET = 11_279;
const POLLING_RATE_OFFSET = 11_414;
const OLED_OFFSET = 11_415;
const OLED_SIZE = 640;
const RT_BITMAP_OFFSET = 12_055;
const RT_SENS_OFFSET = 12_068;
const PROT_BITMAP_OFFSET = 12_138;
const RAPID_TAP_OFFSET = 12_226;
const RAPID_TAP_ENABLE_OFFSET = 12_276;

function readBitmapBit(blob: Uint8Array, baseOffset: number, idx: number): boolean {
  const byteIdx = Math.floor(idx / 8);
  const bitIdx = idx % 8;
  return (((blob[baseOffset + byteIdx] ?? 0) >> bitIdx) & 1) === 1;
}

function writeBitmapBit(blob: Uint8Array, baseOffset: number, idx: number, enabled: boolean): void {
  const byteIdx = Math.floor(idx / 8);
  const bitIdx = idx % 8;
  const cur = blob[baseOffset + byteIdx] ?? 0;
  blob[baseOffset + byteIdx] = enabled ? cur | (1 << bitIdx) : cur & ~(1 << bitIdx);
}

export function resolvePhysicalIndexForUsage(blob: Uint8Array, hidUsage: number): number | null {
  const matches = findPrimaryKeyByHidUsage(blob, hidUsage);
  const analog = matches.find((m) => m.isAnalog);
  return analog ? analog.physicalIndex : null;
}

export function decodeSchema19Profile(blob: Uint8Array): DecodedSchema19Profile {
  const check = validateSchema19Profile(blob);
  if (!check.valid) {
    throw new Error(`Invalid Schema 19 blob: ${check.reason}`);
  }

  const isGlobal = (blob[GLOBAL_FLAG_OFFSET] ?? 0) !== 0;
  const globalDecoded = decodeGlobalLevelToActuation(blob[GLOBAL_LEVEL_OFFSET] ?? 11);

  const keys: DecodedSchema19KeyState[] = [];
  for (let idx = 0; idx < 68; idx++) {
    const off = ACTUATION_OFFSET + idx * 2;
    const actuationTenthsMm = isGlobal
      ? globalDecoded.tenthsMm
      : decodeActuationPairToTenthsMm(blob[off] ?? 45, blob[off + 1] ?? 49);
    const rtEnabled = readBitmapBit(blob, RT_BITMAP_OFFSET, idx);
    const rtTenthsMm = Math.max(1, Math.min(40, blob[RT_SENS_OFFSET + idx] ?? 2));
    const protectionEnabled = readBitmapBit(blob, PROT_BITMAP_OFFSET, idx);
    keys.push({
      physicalIndex: idx,
      actuationTenthsMm,
      rtEnabled,
      rtTenthsMm,
      protectionEnabled,
    });
  }

  const rapidTapPairs: { readonly hidA: number; readonly hidB: number; readonly mode: number }[] =
    [];
  for (let i = 0; i < 10; i++) {
    const off = RAPID_TAP_OFFSET + i * 5;
    const hidA = blob[off + 1] ?? 0;
    const hidB = blob[off + 2] ?? 0;
    const mode = blob[off + 3] ?? 0;
    if (hidA !== 0 && hidB !== 0) {
      rapidTapPairs.push({ hidA, hidB, mode });
    }
  }

  return {
    profileName: check.profileName,
    profileIndex: check.profileIndex,
    wasGlobalActuation: isGlobal,
    pollingByte: blob[POLLING_RATE_OFFSET] ?? 0,
    keys,
    oledBitmap640: blob.slice(OLED_OFFSET, OLED_OFFSET + OLED_SIZE),
    rapidTapEnabled: (blob[RAPID_TAP_ENABLE_OFFSET] ?? 0) !== 0,
    rapidTapPairs,
    rawBlob: blob.slice(),
  };
}

export interface Schema19PatchInput {
  readonly keyUpdates?: readonly {
    readonly physicalIndex: number;
    readonly actuationTenthsMm?: number;
    readonly rtEnabled?: boolean;
    readonly rtTenthsMm?: number;
    readonly protectionEnabled?: boolean;
  }[];
  readonly oledBitmap640?: Uint8Array;
  readonly rapidTap?: {
    readonly enabled: boolean;
    readonly pairs: readonly {
      readonly hidA: number;
      readonly hidB: number;
      readonly mode: number;
    }[];
  };
}

/**
 * Patches a validated 12,288 B Schema 19 blob cleanly while preserving the 9,600 B macro container (`1398..10997`).
 * If global actuation flag (`11278`) is non-zero before per-key edits, expands the effective global pair across all
 * 70 analog slots before applying individual updates and resetting `11278 = 0`.
 */
export function patchSchema19Profile(
  sourceBlob: Uint8Array,
  patch: Schema19PatchInput,
): Uint8Array {
  const check = validateSchema19Profile(sourceBlob);
  if (!check.valid) {
    throw new Error(`Cannot patch invalid Schema 19 blob: ${check.reason}`);
  }

  const next = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  next.set(sourceBlob);

  const hasPerKeyActuation = Boolean(
    patch.keyUpdates?.some((u) => u.actuationTenthsMm !== undefined),
  );
  if (hasPerKeyActuation && (next[GLOBAL_FLAG_OFFSET] ?? 0) !== 0) {
    const globalPair = decodeGlobalLevelToActuation(next[GLOBAL_LEVEL_OFFSET] ?? 11);
    for (let idx = 0; idx < SCHEMA19_ANALOG_KEY_COUNT; idx++) {
      next[ACTUATION_OFFSET + idx * 2] = globalPair.actuationByte;
      next[ACTUATION_OFFSET + idx * 2 + 1] = globalPair.releaseByte;
    }
    next[GLOBAL_FLAG_OFFSET] = 0;
  }

  for (const update of patch.keyUpdates ?? []) {
    if (update.physicalIndex < 0 || update.physicalIndex >= 68) continue;
    if (update.actuationTenthsMm !== undefined) {
      const pair = encodeTenthsMmToActuationPair(update.actuationTenthsMm);
      next[ACTUATION_OFFSET + update.physicalIndex * 2] = pair.actuationByte;
      next[ACTUATION_OFFSET + update.physicalIndex * 2 + 1] = pair.releaseByte;
    }
    if (update.rtEnabled !== undefined) {
      writeBitmapBit(next, RT_BITMAP_OFFSET, update.physicalIndex, update.rtEnabled);
    }
    if (update.rtTenthsMm !== undefined) {
      next[RT_SENS_OFFSET + update.physicalIndex] = Math.max(
        1,
        Math.min(40, Math.round(update.rtTenthsMm)),
      );
    }
    if (update.protectionEnabled !== undefined) {
      writeBitmapBit(next, PROT_BITMAP_OFFSET, update.physicalIndex, update.protectionEnabled);
    }
  }

  if (patch.oledBitmap640) {
    if (patch.oledBitmap640.byteLength !== OLED_SIZE) {
      throw new Error(`OLED bitmap must be exactly ${OLED_SIZE} bytes.`);
    }
    next.set(patch.oledBitmap640, OLED_OFFSET);
  }

  if (patch.rapidTap) {
    next[RAPID_TAP_ENABLE_OFFSET] = patch.rapidTap.enabled ? 1 : 0;
    next.fill(0, RAPID_TAP_OFFSET, RAPID_TAP_OFFSET + 50);
    const capped = patch.rapidTap.pairs.slice(0, 10);
    for (let i = 0; i < capped.length; i++) {
      const p = capped[i];
      if (!p) continue;
      const off = RAPID_TAP_OFFSET + i * 5;
      next[off] = i;
      next[off + 1] = p.hidA & 0xff;
      next[off + 2] = p.hidB & 0xff;
      next[off + 3] = p.mode & 0xff;
      next[off + 4] = 0;
    }
  }

  const crc = computeCrc32Ieee(next.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END));
  new DataView(next.buffer).setUint32(0, crc, true);
  return next;
}
