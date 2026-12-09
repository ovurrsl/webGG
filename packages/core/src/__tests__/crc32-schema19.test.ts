import { describe, expect, it } from "vitest";
import {
  computeCrc32Ieee,
  extractAllPrimaryKeyMappings,
  extractIsoUkKeyMappingInspection,
  findPrimaryKeyByHidUsage,
  SCHEMA19_BODY_END,
  SCHEMA19_PRIMARY_KEY_COUNT,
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

  // Live verified ISO UK primary mappings at offset 48 + 5 * index:
  // idx0 -> Grave/~ (0x35), idx41 -> Enter (0x28), idx43 -> Non-US \| (0x64),
  // and Non-US #~ (0x32) placed at an analog slot (e.g. idx39) plus a digital test entry at idx72
  blob.set([0x51, 0x35, 0x00, 0x00, 0x00], 48 + 5 * 0);
  blob.set([0x51, 0x32, 0x01, 0x02, 0x03], 48 + 5 * 39);
  blob.set([0x51, 0x28, 0x00, 0x00, 0x00], 48 + 5 * 41);
  blob.set([0x51, 0x64, 0x00, 0x00, 0x00], 48 + 5 * 43);
  blob.set([0x51, 0x4a, 0x04, 0x05, 0x06], 48 + 5 * 72);

  const crc = computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END));
  view.setUint32(0, crc, true);
  return blob;
}

describe("IEEE CRC-32 and Apex Pro Gen 3 Schema 19 profile validation", () => {
  it("computes standard IEEE CRC-32 check vector '123456789' === 0xCBF43926", () => {
    const input = new TextEncoder().encode("123456789");
    expect(computeCrc32Ieee(input)).toBe(0xcbf43926);
  });

  it("validates a genuine 12,288-byte Schema 19 profile and scans all 100 ISO UK primary mappings (A2)", () => {
    const blob = buildValidSchema19Blob("Gen3-UK-Slot2");
    const result = validateSchema19Profile(blob);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.schema).toBe(19);
      expect(result.profileName).toBe("Gen3-UK-Slot2");
      expect(result.storedCrc).toBe(result.computedCrc);
    }

    expect(SCHEMA19_PRIMARY_KEY_COUNT).toBe(100);
    const allMappings = extractAllPrimaryKeyMappings(blob);
    expect(allMappings).toHaveLength(100);
    expect(allMappings[0]).toEqual({
      physicalIndex: 0,
      fnCode: 0x51,
      primaryKey: 0x35,
      extraBytes: [0x00, 0x00, 0x00],
      isAnalog: true,
    });
    expect(allMappings[69]?.isAnalog).toBe(true);
    expect(allMappings[70]?.isAnalog).toBe(false);
    expect(allMappings[72]).toEqual({
      physicalIndex: 72,
      fnCode: 0x51,
      primaryKey: 0x4a,
      extraBytes: [0x04, 0x05, 0x06],
      isAnalog: false,
    });

    const hashMatches = findPrimaryKeyByHidUsage(blob, 0x32);
    expect(hashMatches).toEqual([
      {
        physicalIndex: 39,
        fnCode: 0x51,
        primaryKey: 0x32,
        extraBytes: [0x01, 0x02, 0x03],
        isAnalog: true,
      },
    ]);

    const isoCheck = extractIsoUkKeyMappingInspection(blob);
    expect(isoCheck.index0).toEqual({
      physicalIndex: 0,
      fnCode: 0x51,
      primaryKey: 0x35,
      extraBytes: [0x00, 0x00, 0x00],
      isAnalog: true,
    });
    expect(isoCheck.nonUsBackslashIndex43).toEqual({
      physicalIndex: 43,
      fnCode: 0x51,
      primaryKey: 0x64,
      extraBytes: [0x00, 0x00, 0x00],
      isAnalog: true,
    });
    expect(isoCheck.enterIndex41).toEqual({
      physicalIndex: 41,
      fnCode: 0x51,
      primaryKey: 0x28,
      extraBytes: [0x00, 0x00, 0x00],
      isAnalog: true,
    });
    expect(isoCheck.nonUsHashMatches).toEqual(hashMatches);
    expect(isoCheck.nonUsBackslashMatches).toEqual([isoCheck.nonUsBackslashIndex43]);
    expect(isoCheck.allPrimaryMappings).toHaveLength(100);
  });

  it("rejects truncated buffers in extractAllPrimaryKeyMappings and findPrimaryKeyByHidUsage (A2)", () => {
    expect(() => extractAllPrimaryKeyMappings(new Uint8Array(547))).toThrow(/too small/i);
    expect(() => findPrimaryKeyByHidUsage(new Uint8Array(100), 0x32)).toThrow(/too small/i);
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
