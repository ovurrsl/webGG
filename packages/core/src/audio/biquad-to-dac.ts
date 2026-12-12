import type { GgEqBiquadBand, GgFactoryEqPreset } from "./gg-eq-catalog.js";

export const DAC_10_BAND_FREQS_HZ: readonly [
  31.25,
  62.5,
  125,
  250,
  500,
  1000,
  2000,
  4000,
  8000,
  16000,
] = [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

const DEFAULT_SAMPLE_RATE_HZ = 48000;
const BASS_BOOST_FREQ_HZ = 90;
const TREBLE_BOOST_FREQ_HZ = 4000;
const VOICE_CLARITY_FREQ_HZ = 2000;
const VOICE_CLARITY_Q = 0.85;
const MIN_MAGNITUDE_SQUARED = 1e-24;
const DAC_MIN_DB = -10;
const DAC_MAX_DB = 10;

interface NormalizedBiquadCoeffs {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

/**
 * Computes normalized Robert Bristow-Johnson (RBJ) Audio EQ Cookbook digital biquad coefficients
 * `(b0/a0, b1/a0, b2/a0, a1/a0, a2/a0)` at the given `sampleRate`.
 */
function computeRbjBiquadCoeffs(
  band: GgEqBiquadBand,
  sampleRate: number,
): NormalizedBiquadCoeffs | null {
  if (!Number.isFinite(band.freqHz) || band.freqHz <= 0) {
    return null;
  }
  const nyquistLimit = sampleRate * 0.499;
  const f0 = Math.max(1, Math.min(nyquistLimit, band.freqHz));
  const q = Number.isFinite(band.q) && band.q > 0 ? band.q : Math.SQRT1_2;
  const gainDb = Number.isFinite(band.gainDb) ? band.gainDb : 0;

  const w0 = (2 * Math.PI * f0) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * q);

  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;

  switch (band.type) {
    case "peaking": {
      if (Math.abs(gainDb) < 1e-9) {
        return null;
      }
      const amp = 10 ** (gainDb / 40);
      b0 = 1 + alpha * amp;
      b1 = -2 * cosW0;
      b2 = 1 - alpha * amp;
      a0 = 1 + alpha / amp;
      a1 = -2 * cosW0;
      a2 = 1 - alpha / amp;
      break;
    }
    case "lowshelf": {
      if (Math.abs(gainDb) < 1e-9) {
        return null;
      }
      const amp = 10 ** (gainDb / 40);
      const twoSqrtAmpAlpha = 2 * Math.sqrt(amp) * alpha;
      b0 = amp * (amp + 1 - (amp - 1) * cosW0 + twoSqrtAmpAlpha);
      b1 = 2 * amp * (amp - 1 - (amp + 1) * cosW0);
      b2 = amp * (amp + 1 - (amp - 1) * cosW0 - twoSqrtAmpAlpha);
      a0 = amp + 1 + (amp - 1) * cosW0 + twoSqrtAmpAlpha;
      a1 = -2 * (amp - 1 + (amp + 1) * cosW0);
      a2 = amp + 1 + (amp - 1) * cosW0 - twoSqrtAmpAlpha;
      break;
    }
    case "highshelf": {
      if (Math.abs(gainDb) < 1e-9) {
        return null;
      }
      const amp = 10 ** (gainDb / 40);
      const twoSqrtAmpAlpha = 2 * Math.sqrt(amp) * alpha;
      b0 = amp * (amp + 1 + (amp - 1) * cosW0 + twoSqrtAmpAlpha);
      b1 = -2 * amp * (amp - 1 + (amp + 1) * cosW0);
      b2 = amp * (amp + 1 + (amp - 1) * cosW0 - twoSqrtAmpAlpha);
      a0 = amp + 1 - (amp - 1) * cosW0 + twoSqrtAmpAlpha;
      a1 = 2 * (amp - 1 - (amp + 1) * cosW0);
      a2 = amp + 1 - (amp - 1) * cosW0 - twoSqrtAmpAlpha;
      break;
    }
    case "lowpass": {
      const oneMinusCos = 1 - cosW0;
      b0 = oneMinusCos / 2;
      b1 = oneMinusCos;
      b2 = oneMinusCos / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
      break;
    }
    case "highpass": {
      const onePlusCos = 1 + cosW0;
      b0 = onePlusCos / 2;
      b1 = -onePlusCos;
      b2 = onePlusCos / 2;
      a0 = 1 + alpha;
      a1 = -2 * cosW0;
      a2 = 1 - alpha;
      break;
    }
  }

  if (!Number.isFinite(a0) || Math.abs(a0) < 1e-18) {
    return null;
  }

  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
  };
}

function normalizeZero(val: number): number {
  return val === 0 ? 0 : val;
}

/**
 * Evaluates the digital biquad cascade magnitude response `20 * log10(|H(e^{jw})|)` in dB
 * across `freqsHz` at `sampleRate` (default `48000 Hz`).
 */
export function evaluateBiquadCascadeDb(
  preset: Pick<GgFactoryEqPreset, "bands" | "bassBoostDb" | "trebleBoostDb" | "voiceClarityDb">,
  freqsHz: readonly number[],
  sampleRate = DEFAULT_SAMPLE_RATE_HZ,
): number[] {
  const safeSampleRate =
    Number.isFinite(sampleRate) && sampleRate > 1000 ? sampleRate : DEFAULT_SAMPLE_RATE_HZ;

  const activeCoeffs: NormalizedBiquadCoeffs[] = [];

  for (const band of preset.bands) {
    const coeffs = computeRbjBiquadCoeffs(band, safeSampleRate);
    if (coeffs !== null) {
      activeCoeffs.push(coeffs);
    }
  }

  if (Number.isFinite(preset.bassBoostDb) && Math.abs(preset.bassBoostDb) >= 1e-9) {
    const bassCoeffs = computeRbjBiquadCoeffs(
      {
        freqHz: BASS_BOOST_FREQ_HZ,
        gainDb: preset.bassBoostDb,
        q: Math.SQRT1_2,
        type: "lowshelf",
      },
      safeSampleRate,
    );
    if (bassCoeffs !== null) activeCoeffs.push(bassCoeffs);
  }

  if (Number.isFinite(preset.trebleBoostDb) && Math.abs(preset.trebleBoostDb) >= 1e-9) {
    const trebleCoeffs = computeRbjBiquadCoeffs(
      {
        freqHz: TREBLE_BOOST_FREQ_HZ,
        gainDb: preset.trebleBoostDb,
        q: Math.SQRT1_2,
        type: "highshelf",
      },
      safeSampleRate,
    );
    if (trebleCoeffs !== null) activeCoeffs.push(trebleCoeffs);
  }

  if (Number.isFinite(preset.voiceClarityDb) && Math.abs(preset.voiceClarityDb) >= 1e-9) {
    const clarityCoeffs = computeRbjBiquadCoeffs(
      {
        freqHz: VOICE_CLARITY_FREQ_HZ,
        gainDb: preset.voiceClarityDb,
        q: VOICE_CLARITY_Q,
        type: "peaking",
      },
      safeSampleRate,
    );
    if (clarityCoeffs !== null) activeCoeffs.push(clarityCoeffs);
  }

  if (activeCoeffs.length === 0) {
    return freqsHz.map(() => 0);
  }

  const nyquistLimit = safeSampleRate * 0.499;

  return freqsHz.map((rawFreq) => {
    const f = Number.isFinite(rawFreq) ? Math.max(1, Math.min(nyquistLimit, rawFreq)) : 1000;
    const w = (2 * Math.PI * f) / safeSampleRate;
    const c1 = Math.cos(w);
    const s1 = Math.sin(w);
    const c2 = Math.cos(2 * w);
    const s2 = Math.sin(2 * w);

    let sumDb = 0;
    for (const c of activeCoeffs) {
      const numRe = c.b0 + c.b1 * c1 + c.b2 * c2;
      const numIm = -(c.b1 * s1 + c.b2 * s2);
      const denRe = 1 + c.a1 * c1 + c.a2 * c2;
      const denIm = -(c.a1 * s1 + c.a2 * s2);

      const numSq = numRe * numRe + numIm * numIm;
      const denSq = Math.max(MIN_MAGNITUDE_SQUARED, denRe * denRe + denIm * denIm);
      const magSq = Math.max(MIN_MAGNITUDE_SQUARED, numSq / denSq);
      sumDb += 10 * Math.log10(magSq);
    }

    return Number.isFinite(sumDb) ? normalizeZero(sumDb) : 0;
  });
}

/**
 * Fits an arbitrary parametric biquad EQ preset onto the 10-band hardware DAC centers
 * (`[31.25..16000] Hz`) of Arctis Nova Pro Wireless (`0x12E0`) and Arena 9 (`0x1A05`),
 * clamping cleanly to `[-10, +10] dB` in `0.5 dB` increments.
 */
export function fitBiquadPresetTo10BandDac(
  preset: Pick<GgFactoryEqPreset, "bands" | "bassBoostDb" | "trebleBoostDb" | "voiceClarityDb">,
): number[] {
  const rawBandsDb = evaluateBiquadCascadeDb(preset, DAC_10_BAND_FREQS_HZ, DEFAULT_SAMPLE_RATE_HZ);
  return rawBandsDb.map((rawDb) => {
    if (!Number.isFinite(rawDb)) return 0;
    const clamped = Math.max(DAC_MIN_DB, Math.min(DAC_MAX_DB, rawDb));
    const quantized = Math.round(clamped * 2) / 2;
    return normalizeZero(quantized);
  });
}

/**
 * Encodes 10 hardware EQ band gains (`[-10, +10] dB`) into Nova Pro / Arena 9 `0x06 0x33`
 * payload bytes (`0..40`, where `20 = 0 dB`, `0.5 dB` per step) with zero `NaN`.
 */
export function encodeNovaDacEqBytes(bands10Db: readonly number[]): Uint8Array {
  if (bands10Db.length !== DAC_10_BAND_FREQS_HZ.length) {
    throw new RangeError(
      `encodeNovaDacEqBytes requires ${DAC_10_BAND_FREQS_HZ.length} EQ bands (got ${bands10Db.length}).`,
    );
  }
  const bytes = new Uint8Array(DAC_10_BAND_FREQS_HZ.length);
  for (let i = 0; i < DAC_10_BAND_FREQS_HZ.length; i++) {
    const raw = bands10Db[i] ?? 0;
    const safeDb = Number.isNaN(raw) ? 0 : Math.max(DAC_MIN_DB, Math.min(DAC_MAX_DB, raw));
    const encoded = Math.round(2 * (10 + safeDb));
    bytes[i] = Math.max(0, Math.min(40, encoded));
  }
  return bytes;
}
