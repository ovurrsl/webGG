/**
 * Exact non-linear Apex Pro TKL Gen 3 actuation/release byte pairs per 0.1 mm step (0.1..4.0 mm)
 * and 20-step Global Actuation table (`offset 11278 != 0`, `offset 11279 = 1..20`).
 */

export interface ActuationPair {
  readonly tenthsMm: number;
  readonly actuationByte: number;
  readonly releaseByte: number;
}

const RAW_40_STEP_PAIRS: readonly [number, number][] = [
  [4, 4], // 0.1 mm
  [3, 4], // 0.2 mm
  [4, 5], // 0.3 mm
  [5, 7], // 0.4 mm
  [7, 8], // 0.5 mm
  [8, 10], // 0.6 mm
  [10, 12], // 0.7 mm
  [12, 14], // 0.8 mm
  [14, 16], // 0.9 mm
  [16, 18], // 1.0 mm
  [18, 20], // 1.1 mm
  [20, 22], // 1.2 mm
  [22, 25], // 1.3 mm
  [25, 28], // 1.4 mm
  [28, 31], // 1.5 mm
  [31, 34], // 1.6 mm
  [34, 38], // 1.7 mm
  [38, 41], // 1.8 mm
  [41, 45], // 1.9 mm
  [45, 49], // 2.0 mm
  [49, 54], // 2.1 mm
  [54, 59], // 2.2 mm
  [59, 65], // 2.3 mm
  [65, 71], // 2.4 mm
  [71, 78], // 2.5 mm
  [78, 85], // 2.6 mm
  [85, 93], // 2.7 mm
  [93, 102], // 2.8 mm
  [102, 112], // 2.9 mm
  [112, 122], // 3.0 mm
  [122, 134], // 3.1 mm
  [134, 147], // 3.2 mm
  [147, 162], // 3.3 mm
  [162, 177], // 3.4 mm
  [177, 186], // 3.5 mm
  [186, 196], // 3.6 mm
  [196, 206], // 3.7 mm
  [206, 216], // 3.8 mm
  [208, 216], // 3.9 mm
  [210, 216], // 4.0 mm
];

export const APEX_GEN3_ACTUATION_LUT: readonly ActuationPair[] = RAW_40_STEP_PAIRS.map(
  ([actuationByte, releaseByte], idx) => ({
    tenthsMm: idx + 1,
    actuationByte,
    releaseByte,
  }),
);

/**
 * 20-step Global Actuation table (`offset 11278 != 0`, `offset 11279 = 1..20`) mapped to 0.1 mm tenths.
 */
const GLOBAL_20_LEVELS: readonly {
  readonly tenthsMm: number;
  readonly pair: readonly [number, number];
}[] = [
  { tenthsMm: 1, pair: [4, 4] }, // 1
  { tenthsMm: 2, pair: [3, 4] }, // 2
  { tenthsMm: 4, pair: [5, 7] }, // 3
  { tenthsMm: 6, pair: [8, 10] }, // 4
  { tenthsMm: 8, pair: [12, 14] }, // 5
  { tenthsMm: 10, pair: [16, 18] }, // 6
  { tenthsMm: 12, pair: [20, 22] }, // 7
  { tenthsMm: 14, pair: [25, 28] }, // 8
  { tenthsMm: 16, pair: [31, 34] }, // 9
  { tenthsMm: 18, pair: [38, 41] }, // 10
  { tenthsMm: 20, pair: [45, 49] }, // 11 (2.0 mm)
  { tenthsMm: 22, pair: [54, 59] }, // 12
  { tenthsMm: 24, pair: [65, 71] }, // 13
  { tenthsMm: 26, pair: [78, 85] }, // 14
  { tenthsMm: 28, pair: [93, 102] }, // 15
  { tenthsMm: 30, pair: [112, 122] }, // 16
  { tenthsMm: 32, pair: [134, 147] }, // 17
  { tenthsMm: 34, pair: [162, 162] }, // 18
  { tenthsMm: 37, pair: [196, 206] }, // 19
  { tenthsMm: 40, pair: [210, 216] }, // 20
];

export function clampTenthsMm(tenthsMm: number): number {
  const rounded = Math.round(tenthsMm);
  return Math.max(1, Math.min(40, rounded));
}

export function encodeTenthsMmToActuationPair(tenthsMm: number): ActuationPair {
  const clamped = clampTenthsMm(tenthsMm);
  const found = APEX_GEN3_ACTUATION_LUT[clamped - 1];
  if (!found) {
    throw new Error(`Missing actuation LUT entry for ${clamped} tenths mm.`);
  }
  return found;
}

export function decodeActuationPairToTenthsMm(actuationByte: number, releaseByte: number): number {
  const exact = APEX_GEN3_ACTUATION_LUT.find(
    (entry) => entry.actuationByte === actuationByte && entry.releaseByte === releaseByte,
  );
  if (exact) return exact.tenthsMm;

  let bestTenths = 20;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const entry of APEX_GEN3_ACTUATION_LUT) {
    const dist =
      Math.abs(entry.actuationByte - actuationByte) * 2 + Math.abs(entry.releaseByte - releaseByte);
    if (dist < bestDist) {
      bestDist = dist;
      bestTenths = entry.tenthsMm;
    }
  }
  return bestTenths;
}

export function decodeGlobalLevelToActuation(globalLevel: number): {
  readonly tenthsMm: number;
  readonly actuationByte: number;
  readonly releaseByte: number;
} {
  const idx = Math.max(0, Math.min(GLOBAL_20_LEVELS.length - 1, Math.round(globalLevel) - 1));
  const entry = GLOBAL_20_LEVELS[idx];
  if (!entry) {
    return { tenthsMm: 20, actuationByte: 45, releaseByte: 49 };
  }
  return {
    tenthsMm: entry.tenthsMm,
    actuationByte: entry.pair[0],
    releaseByte: entry.pair[1],
  };
}
