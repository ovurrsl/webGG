import {
  computeCrc32Ieee,
  decodeActuationPairToTenthsMm,
  decodeGlobalLevelToActuation,
  encodeTenthsMmToActuationPair,
  findPrimaryKeyByHidUsage,
  SCHEMA19_ANALOG_KEY_COUNT,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PRIMARY_KEY_COUNT,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
} from "@webgg/core";
import type {
  DecodedSchema19KeyState,
  DecodedSchema19Profile,
  Schema19KeyBindingEntry,
} from "../capabilities.js";

const PRIMARY_MAP_OFFSET = 48;
const FN_META_MAP_OFFSET = 548;
const SECONDARY_MAP_OFFSET = 1048;
const KEY_ENTRY_BYTES = 5;
const ACTUATION_OFFSET = 10_998;
const SECONDARY_ACTUATION_OFFSET = 11_138;
const GLOBAL_FLAG_OFFSET = 11_278;
const GLOBAL_LEVEL_OFFSET = 11_279;
const DUAL_ENABLE_BITMAP_OFFSET = 11_280;
const DUAL_INDEX_LIST_OFFSET = 11_293;
const DUAL_CONSUME_FIRST_BITMAP_OFFSET = 11_301;
const DUAL_MAX_KEYS = 8;
const POLLING_RATE_OFFSET = 11_414;
const OLED_OFFSET = 11_415;
const OLED_SIZE = 640;
const RT_BITMAP_OFFSET = 12_055;
const RT_SENS_OFFSET = 12_068;
const PROT_BITMAP_OFFSET = 12_138;
const PROT_DURATION_OFFSET = 12_152;
const PROT_SENS_OFFSET = 12_156;
const RAPID_TAP_OFFSET = 12_226;
const RAPID_TAP_ENABLE_OFFSET = 12_276;
const MACRO_FN_CODE = 0x71;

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

function readBindingEntry(
  blob: Uint8Array,
  baseOffset: number,
  physicalIndex: number,
): Schema19KeyBindingEntry {
  const off = baseOffset + physicalIndex * KEY_ENTRY_BYTES;
  return {
    physicalIndex,
    fnCode: blob[off] ?? 0,
    param0: blob[off + 1] ?? 0,
    extraBytes: [blob[off + 2] ?? 0, blob[off + 3] ?? 0, blob[off + 4] ?? 0],
  };
}

function writeBindingEntry(
  blob: Uint8Array,
  baseOffset: number,
  binding: Schema19KeyBindingPatch,
): void {
  const off = baseOffset + binding.physicalIndex * KEY_ENTRY_BYTES;
  if (blob[off] === MACRO_FN_CODE && !binding.overwriteMacro) {
    return;
  }
  blob[off] = binding.fnCode & 0xff;
  blob[off + 1] = binding.param0 & 0xff;
  blob[off + 2] = (binding.extraBytes?.[0] ?? 0) & 0xff;
  blob[off + 3] = (binding.extraBytes?.[1] ?? 0) & 0xff;
  blob[off + 4] = (binding.extraBytes?.[2] ?? 0) & 0xff;
}

function readDualActuationIndices(blob: Uint8Array): number[] {
  const seen = new Set<number>();
  const ordered: number[] = [];
  const hasListData = blob
    .subarray(DUAL_INDEX_LIST_OFFSET, DUAL_INDEX_LIST_OFFSET + DUAL_MAX_KEYS)
    .some((b) => b !== 0);

  if (hasListData) {
    for (let i = 0; i < DUAL_MAX_KEYS; i++) {
      const idx = blob[DUAL_INDEX_LIST_OFFSET + i] ?? 0xff;
      if (
        idx !== 0xff &&
        idx < 68 &&
        (idx !== 0 || readBitmapBit(blob, DUAL_ENABLE_BITMAP_OFFSET, 0)) &&
        !seen.has(idx)
      ) {
        seen.add(idx);
        ordered.push(idx);
      }
    }
  }

  for (let idx = 0; idx < 68; idx++) {
    if (readBitmapBit(blob, DUAL_ENABLE_BITMAP_OFFSET, idx) && !seen.has(idx)) {
      seen.add(idx);
      ordered.push(idx);
    }
  }
  return ordered;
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

  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const isGlobal = (blob[GLOBAL_FLAG_OFFSET] ?? 0) !== 0;
  const globalDecoded = decodeGlobalLevelToActuation(blob[GLOBAL_LEVEL_OFFSET] ?? 11);
  const dualActuationIndices = readDualActuationIndices(blob);
  const dualSet = new Set(dualActuationIndices);

  const keys: DecodedSchema19KeyState[] = [];
  for (let idx = 0; idx < 68; idx++) {
    const off = ACTUATION_OFFSET + idx * 2;
    const actuationTenthsMm = isGlobal
      ? globalDecoded.tenthsMm
      : decodeActuationPairToTenthsMm(blob[off] ?? 45, blob[off + 1] ?? 49);
    const rtEnabled = readBitmapBit(blob, RT_BITMAP_OFFSET, idx);
    const rtTenthsMm = Math.max(1, Math.min(40, blob[RT_SENS_OFFSET + idx] ?? 2));
    const protectionEnabled = readBitmapBit(blob, PROT_BITMAP_OFFSET, idx);
    const protectionSensitivity = blob[PROT_SENS_OFFSET + idx] ?? 20;

    const secOff = SECONDARY_ACTUATION_OFFSET + idx * 2;
    const secAct = blob[secOff] ?? 0;
    const secRel = blob[secOff + 1] ?? 0;
    const secondaryActuationTenthsMm =
      secAct === 0 && secRel === 0 ? 36 : decodeActuationPairToTenthsMm(secAct, secRel);

    keys.push({
      physicalIndex: idx,
      actuationTenthsMm,
      rtEnabled,
      rtTenthsMm,
      protectionEnabled,
      protectionSensitivity,
      dualActuationEnabled: dualSet.has(idx),
      secondaryActuationTenthsMm,
      dualConsumeFirst: readBitmapBit(blob, DUAL_CONSUME_FIRST_BITMAP_OFFSET, idx),
      secondaryAction: readBindingEntry(blob, SECONDARY_MAP_OFFSET, idx),
    });
  }

  const primaryBindings: Schema19KeyBindingEntry[] = [];
  const fnMetaBindings: Schema19KeyBindingEntry[] = [];
  for (let idx = 0; idx < SCHEMA19_PRIMARY_KEY_COUNT; idx++) {
    primaryBindings.push(readBindingEntry(blob, PRIMARY_MAP_OFFSET, idx));
    fnMetaBindings.push(readBindingEntry(blob, FN_META_MAP_OFFSET, idx));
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
    protectionDurationMs: view.getUint32(PROT_DURATION_OFFSET, true),
    keys,
    primaryBindings,
    fnMetaBindings,
    dualActuationIndices,
    oledBitmap640: blob.slice(OLED_OFFSET, OLED_OFFSET + OLED_SIZE),
    rapidTapEnabled: (blob[RAPID_TAP_ENABLE_OFFSET] ?? 0) !== 0,
    rapidTapPairs,
    rawBlob: blob.slice(),
  };
}

export interface Schema19KeyBindingPatch {
  readonly physicalIndex: number;
  readonly fnCode: number;
  readonly param0: number;
  readonly extraBytes?: readonly [number, number, number] | undefined;
  readonly overwriteMacro?: boolean | undefined;
}

export interface Schema19PatchInput {
  readonly pollingByte?: number | undefined;
  readonly protectionDurationMs?: number | undefined;
  readonly primaryBindings?: readonly Schema19KeyBindingPatch[] | undefined;
  readonly fnMetaBindings?: readonly Schema19KeyBindingPatch[] | undefined;
  readonly keyUpdates?: readonly {
    readonly physicalIndex: number;
    readonly actuationTenthsMm?: number | undefined;
    readonly rtEnabled?: boolean | undefined;
    readonly rtTenthsMm?: number | undefined;
    readonly protectionEnabled?: boolean | undefined;
    readonly protectionSensitivity?: number | undefined;
    readonly dualActuationEnabled?: boolean | undefined;
    readonly secondaryActuationTenthsMm?: number | undefined;
    readonly dualConsumeFirst?: boolean | undefined;
    readonly secondaryAction?: Omit<Schema19KeyBindingPatch, "physicalIndex"> | undefined;
  }[];
  readonly oledBitmap640?: Uint8Array | undefined;
  readonly rapidTap?:
    | {
        readonly enabled: boolean;
        readonly pairs: readonly {
          readonly hidA: number;
          readonly hidB: number;
          readonly mode: number;
        }[];
      }
    | undefined;
}

/**
 * Patches a validated 12,288 B Schema 19 blob cleanly while preserving `0x71` macro bindings and the
 * 9,600 B macro container (`1398..10997`). Expands Global Actuation (`11278`) before per-key edits and
 * enforces the `<= 8` active Dual Actuation key limit (`11293..11300`).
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
  const view = new DataView(next.buffer);

  if (patch.pollingByte !== undefined) {
    next[POLLING_RATE_OFFSET] = patch.pollingByte & 0xff;
  }

  if (patch.protectionDurationMs !== undefined) {
    const clampedMs = Math.max(0, Math.min(0xffffffff, Math.round(patch.protectionDurationMs)));
    view.setUint32(PROT_DURATION_OFFSET, clampedMs, true);
  }

  for (const binding of patch.primaryBindings ?? []) {
    if (binding.physicalIndex < 0 || binding.physicalIndex >= SCHEMA19_PRIMARY_KEY_COUNT) continue;
    writeBindingEntry(next, PRIMARY_MAP_OFFSET, binding);
  }

  for (const binding of patch.fnMetaBindings ?? []) {
    if (binding.physicalIndex < 0 || binding.physicalIndex >= SCHEMA19_PRIMARY_KEY_COUNT) continue;
    writeBindingEntry(next, FN_META_MAP_OFFSET, binding);
  }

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

  const activeDualList = readDualActuationIndices(next);
  let dualTouched = false;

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
    if (update.protectionSensitivity !== undefined) {
      next[PROT_SENS_OFFSET + update.physicalIndex] = Math.max(
        0,
        Math.min(255, Math.round(update.protectionSensitivity)),
      );
    }
    if (update.secondaryActuationTenthsMm !== undefined) {
      const pair = encodeTenthsMmToActuationPair(update.secondaryActuationTenthsMm);
      next[SECONDARY_ACTUATION_OFFSET + update.physicalIndex * 2] = pair.actuationByte;
      next[SECONDARY_ACTUATION_OFFSET + update.physicalIndex * 2 + 1] = pair.releaseByte;
    }
    if (update.dualConsumeFirst !== undefined) {
      writeBitmapBit(
        next,
        DUAL_CONSUME_FIRST_BITMAP_OFFSET,
        update.physicalIndex,
        update.dualConsumeFirst,
      );
    }
    if (update.secondaryAction !== undefined) {
      writeBindingEntry(next, SECONDARY_MAP_OFFSET, {
        physicalIndex: update.physicalIndex,
        ...update.secondaryAction,
      });
    }
    if (update.dualActuationEnabled !== undefined) {
      dualTouched = true;
      writeBitmapBit(
        next,
        DUAL_ENABLE_BITMAP_OFFSET,
        update.physicalIndex,
        update.dualActuationEnabled,
      );
      const existingPos = activeDualList.indexOf(update.physicalIndex);
      if (update.dualActuationEnabled) {
        if (existingPos === -1) {
          activeDualList.push(update.physicalIndex);
        }
      } else if (existingPos !== -1) {
        activeDualList.splice(existingPos, 1);
      }
    }
  }

  if (dualTouched) {
    if (activeDualList.length > DUAL_MAX_KEYS) {
      throw new Error(
        `Apex Pro Gen 3 supports at most ${DUAL_MAX_KEYS} Dual Actuation keys (attempted ${activeDualList.length}).`,
      );
    }
    next.fill(0xff, DUAL_INDEX_LIST_OFFSET, DUAL_INDEX_LIST_OFFSET + DUAL_MAX_KEYS);
    for (let i = 0; i < activeDualList.length; i++) {
      const idx = activeDualList[i];
      if (idx !== undefined) {
        next[DUAL_INDEX_LIST_OFFSET + i] = idx & 0xff;
      }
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
      next[off + 3] = Math.max(0, Math.min(3, Math.round(p.mode))) & 0xff;
      next[off + 4] = 0;
    }
  }

  const crc = computeCrc32Ieee(next.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END));
  view.setUint32(0, crc, true);
  return next;
}
