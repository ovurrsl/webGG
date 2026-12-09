import { describe, expect, it } from "vitest";
import {
  computeCrc32Ieee,
  extractIsoUkKeyMappingInspection,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
} from "../profile/crc32-ieee.js";

function buildValidSchema19Blob(name = "Slot2-Test"): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  // Schema 19 at offset 4..7
  view.setUint32(4, 19, true);
  // Profile index at offset 9
  blob[9] = 1;
  // ASCII name at offset 10..31
  const encoded = new TextEncoder().encode(name);
  blob.set(encoded.slice(0, 21), 10);
  // Trailing 0xFF padding at 12280..12287 (excluded from CRC)
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);

  // Sample ISO UK primary mappings at offset 48 + 5 * index:
  // index 0 -> Non-US #~ (0x32), index 43 -> Non-US \| (0x64), index 41 -> Enter (0x28)
  blob.set([0x51, 0x32, 0, 0, 0], 48 + 5 * 0);
  blob.set([0x51, 0x64, 0, 0, 0], 48 + 5 * 43);
  blob.set([0x51, 0x28, 0, 0, 0], 48 + 5 * 41);

  const crc = computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END));
  view.setUint32(0, crc, true);
  return blob;
}

describe("IEEE CRC-32 and Apex Pro Gen 3 Schema 19 profile validation", () => {
  it("computes standard IEEE CRC-32 check vector '123456789' === 0xCBF43926", () => {
    const input = new TextEncoder().encode("123456789");
    expect(computeCrc32Ieee(input)).toBe(0xcbf43926);
  });

  it("validates a genuine 12,288-byte Schema 19 profile and inspects ISO UK physical indices", () => {
    const blob = buildValidSchema19Blob("Gen3-UK-Slot2");
    const result = validateSchema19Profile(blob);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.schema).toBe(19);
      expect(result.profileName).toBe("Gen3-UK-Slot2");
      expect(result.storedCrc).toBe(result.computedCrc);
    }

    const isoCheck = extractIsoUkKeyMappingInspection(blob);
    expect(isoCheck.nonUsHashIndex0).toEqual({
      physicalIndex: 0,
      fnCode: 0x51,
      primaryKey: 0x32,
    });
    expect(isoCheck.nonUsBackslashIndex43).toEqual({
      physicalIndex: 43,
      fnCode: 0x51,
      primaryKey: 0x64,
    });
    expect(isoCheck.enterIndex41).toEqual({
      physicalIndex: 41,
      fnCode: 0x51,
      primaryKey: 0x28,
    });
  });

  it("rejects wrong length, non-19 schema, and single-bit CRC corruption", () => {
    expect(validateSchema19Profile(new Uint8Array(12500)).valid).toBe(false);

    const wrongSchema = buildValidSchema19Blob("OldSchema");
    new DataView(wrongSchema.buffer).setUint32(4, 8, true);
    expect(validateSchema19Profile(wrongSchema).valid).toBe(false);

    const corrupted = buildValidSchema19Blob("CorruptBit");
    corrupted[500] = (corrupted[500] ?? 0) ^ 0x01;
    const corruptResult = validateSchema19Profile(corrupted);
    expect(corruptResult.valid).toBe(false);
    if (!corruptResult.valid) {
      expect(corruptResult.reason).toMatch(/CRC/i);
    }
  });
});
