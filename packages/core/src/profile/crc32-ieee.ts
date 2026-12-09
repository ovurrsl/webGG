export const SCHEMA19_PROFILE_SIZE = 12_288;
export const SCHEMA19_BODY_START = 8;
export const SCHEMA19_BODY_END = 12_280;
export const SCHEMA19_EXPECTED_VERSION = 19;
export const SCHEMA19_BLOCK_SIZE = 512;
export const SCHEMA19_BLOCK_COUNT = 24;

const CRC32_TABLE = buildCrc32Table();

function buildCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let bit = 0; bit < 8; bit++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
}

/**
 * Standard CRC-32 IEEE (reflected polynomial 0xEDB88320, init 0xFFFFFFFF, xorout 0xFFFFFFFF).
 */
export function computeCrc32Ieee(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) {
    const byte = bytes[i] ?? 0;
    const idx = (crc ^ byte) & 0xff;
    crc = ((CRC32_TABLE[idx] ?? 0) ^ (crc >>> 8)) >>> 0;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export type Schema19ValidationResult =
  | {
      readonly valid: true;
      readonly schema: 19;
      readonly storedCrc: number;
      readonly computedCrc: number;
      readonly profileIndex: number;
      readonly profileName: string;
    }
  | {
      readonly valid: false;
      readonly reason: string;
    };

export function validateSchema19Profile(blob: Uint8Array): Schema19ValidationResult {
  if (blob.byteLength !== SCHEMA19_PROFILE_SIZE) {
    return {
      valid: false,
      reason: `Expected ${SCHEMA19_PROFILE_SIZE} bytes for Schema 19 profile, received ${blob.byteLength}.`,
    };
  }

  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const storedCrc = view.getUint32(0, true);
  const schema = view.getUint32(4, true);

  if (schema !== SCHEMA19_EXPECTED_VERSION) {
    return {
      valid: false,
      reason: `Unsupported profile schema ${schema}; only Schema ${SCHEMA19_EXPECTED_VERSION} is accepted.`,
    };
  }

  const computedCrc = computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END));
  if (storedCrc !== computedCrc) {
    return {
      valid: false,
      reason: `CRC-32 IEEE mismatch (stored=0x${storedCrc.toString(16)}, computed=0x${computedCrc.toString(16)}).`,
    };
  }

  const nameBytes = blob.subarray(10, 32);
  const nulIndex = nameBytes.indexOf(0x00);
  const trimmed = nulIndex === -1 ? nameBytes : nameBytes.subarray(0, nulIndex);
  const profileName = new TextDecoder("ascii").decode(trimmed);

  return {
    valid: true,
    schema: 19,
    storedCrc,
    computedCrc,
    profileIndex: blob[9] ?? 0,
    profileName,
  };
}

export interface PrimaryKeyMappingEntry {
  readonly physicalIndex: number;
  readonly fnCode: number;
  readonly primaryKey: number;
}

export interface IsoUkMappingInspection {
  readonly nonUsHashIndex0: PrimaryKeyMappingEntry;
  readonly nonUsBackslashIndex43: PrimaryKeyMappingEntry;
  readonly enterIndex41: PrimaryKeyMappingEntry;
}

function readPrimaryMapping(blob: Uint8Array, physicalIndex: number): PrimaryKeyMappingEntry {
  const offset = 48 + physicalIndex * 5;
  return {
    physicalIndex,
    fnCode: blob[offset] ?? 0,
    primaryKey: blob[offset + 1] ?? 0,
  };
}

export function extractIsoUkKeyMappingInspection(blob: Uint8Array): IsoUkMappingInspection {
  if (blob.byteLength < 548) {
    throw new Error("Profile blob too small to inspect primary key mappings.");
  }
  return {
    nonUsHashIndex0: readPrimaryMapping(blob, 0),
    nonUsBackslashIndex43: readPrimaryMapping(blob, 43),
    enterIndex41: readPrimaryMapping(blob, 41),
  };
}
