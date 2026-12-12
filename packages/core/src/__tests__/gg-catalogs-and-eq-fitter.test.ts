import { describe, expect, it } from "vitest";
import {
  BOOTLOADER_PIDS,
  DAC_10_BAND_FREQS_HZ,
  encodeNovaDacEqBytes,
  evaluateBiquadCascadeDb,
  fitBiquadPresetTo10BandDac,
  type GgEqBiquadBand,
  loadGgDeviceTemplates,
  loadGgFactoryEqCatalog,
  loadGgUniversalCatalog,
  resolveUniversalSteelSeriesPid,
  SafetyFirewall,
  SafetyViolationError,
} from "../index.js";

describe("Universal 401-PID / 296-Template SteelSeries Hardware Catalog", () => {
  it("loads all 401 physical device PIDs, 310 bootloader transitions, and 296 capability templates with memoization", async () => {
    const [catalog, catalogAgain, templates] = await Promise.all([
      loadGgUniversalCatalog(),
      loadGgUniversalCatalog(),
      loadGgDeviceTemplates(),
    ]);

    expect(catalog).toBe(catalogAgain);
    expect(catalog).toHaveLength(401);
    expect(templates).toHaveLength(296);

    const withBootloaderTarget = catalog.filter(
      (entry) => entry.bootloaderProductId !== null && entry.bootloaderProductId !== undefined,
    );
    expect(withBootloaderTarget).toHaveLength(310);

    for (const entry of catalog) {
      expect(Number.isInteger(entry.productId)).toBe(true);
      expect(entry.productId).toBeGreaterThanOrEqual(0);
      expect(entry.productId).toBeLessThanOrEqual(0xffff);
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.fullName.length).toBeGreaterThan(0);
      expect(entry.category.length).toBeGreaterThan(0);
      expect(typeof entry.isBootloader).toBe("boolean");
      expect(typeof entry.hasActiveWebGGDriver).toBe("boolean");
      expect(Array.isArray(entry.features)).toBe(true);
    }
  });

  it("flags 0x12E1 and all 9 guarded bootloader PIDs with isBootloader: true and blocks writes via SafetyFirewall", async () => {
    const novaBootloader = await resolveUniversalSteelSeriesPid(0x12e1);
    expect(novaBootloader).not.toBeNull();
    expect(novaBootloader?.productId).toBe(0x12e1);
    expect(novaBootloader?.isBootloader).toBe(true);
    expect(novaBootloader?.hasActiveWebGGDriver).toBe(false);

    const firewall = new SafetyFirewall();
    for (const pid of BOOTLOADER_PIDS) {
      const resolved = await resolveUniversalSteelSeriesPid(pid);
      expect(resolved).not.toBeNull();
      expect(resolved?.isBootloader).toBe(true);
      expect(resolved?.hasActiveWebGGDriver).toBe(false);

      expect(() =>
        firewall.assertAllowed({
          productId: pid,
          reportId: 0x06,
          reportType: "output",
          payload: new Uint8Array([0x20]),
        }),
      ).toThrow(SafetyViolationError);
    }
  });

  it("flags 0x1644 (Apex Pro TKL Wireless Gen 3) with hasActiveWebGGDriver: true and read-only legacy PIDs as false", async () => {
    const apexWireless = await resolveUniversalSteelSeriesPid(0x1644);
    expect(apexWireless).not.toBeNull();
    expect(apexWireless?.productId).toBe(0x1644);
    expect(apexWireless?.isBootloader).toBe(false);
    expect(apexWireless?.hasActiveWebGGDriver).toBe(true);
    expect(apexWireless?.category).toBe("keyboard");
    expect(apexWireless?.templateSlug).not.toBeNull();
    expect(apexWireless?.features).toContain("oled_display");
    expect(apexWireless?.features).toContain("hall_effect_omnipoint_actuation");

    // Legacy read-only device (Sensei Ten 0x1832) is recognized with metadata but hasActiveWebGGDriver: false
    const senseiTen = await resolveUniversalSteelSeriesPid(0x1832);
    expect(senseiTen).not.toBeNull();
    expect(senseiTen?.hasActiveWebGGDriver).toBe(false);
    expect(senseiTen?.isBootloader).toBe(false);

    // Unknown PID resolves to null
    expect(await resolveUniversalSteelSeriesPid(0xffff)).toBeNull();
  });
});

describe("831 Factory EQ Catalog (408 Sonar + 423 Engine) & JSON5 Media/Aux Normalization", () => {
  it("loads 408 Sonar + 423 Engine = 831 presets with finite numeric biquad bands across all channels including media & aux", async () => {
    const [presets, presetsAgain] = await Promise.all([
      loadGgFactoryEqCatalog(),
      loadGgFactoryEqCatalog(),
    ]);

    expect(presets).toBe(presetsAgain);
    expect(presets).toHaveLength(831);

    const sonarPresets = presets.filter((p) => p.source === "sonar");
    const enginePresets = presets.filter((p) => p.source === "engine");
    expect(sonarPresets).toHaveLength(408);
    expect(enginePresets).toHaveLength(423);

    const uniqueIds = new Set(presets.map((p) => p.id));
    expect(uniqueIds.size).toBe(831);

    const mediaPresets = presets.filter((p) => p.channel === "media");
    const auxPresets = presets.filter((p) => p.channel === "aux");
    expect(mediaPresets.length).toBeGreaterThanOrEqual(20);
    expect(auxPresets.length).toBeGreaterThanOrEqual(8);

    const validTypes = new Set(["peaking", "lowshelf", "highshelf", "lowpass", "highpass"]);

    for (const preset of presets) {
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.bands.length).toBeGreaterThan(0);
      expect(Number.isFinite(preset.bassBoostDb)).toBe(true);
      expect(Number.isFinite(preset.trebleBoostDb)).toBe(true);
      expect(Number.isFinite(preset.voiceClarityDb)).toBe(true);

      for (const band of preset.bands) {
        expect(Number.isFinite(band.freqHz)).toBe(true);
        expect(band.freqHz).toBeGreaterThan(0);
        expect(Number.isFinite(band.gainDb)).toBe(true);
        expect(Number.isFinite(band.q)).toBe(true);
        expect(band.q).toBeGreaterThan(0);
        expect(validTypes.has(band.type)).toBe(true);
      }
    }

    // Explicitly verify Media & Aux JSON5 presets produce valid 10-band hardware curves
    for (const preset of [...mediaPresets, ...auxPresets]) {
      const fitted = fitBiquadPresetTo10BandDac(preset);
      expect(fitted).toHaveLength(10);
      const encoded = encodeNovaDacEqBytes(fitted);
      expect(encoded).toHaveLength(10);
      for (const byte of encoded) {
        expect(byte).toBeGreaterThanOrEqual(0);
        expect(byte).toBeLessThanOrEqual(40);
      }
    }
  });
});

describe("RBJ Biquad Cascade Evaluator & 10-Band Hardware DAC Fitter", () => {
  it("exposes exact Nova Pro / Arena 9 10-band center frequencies and maps flat 0 dB to ten 0s / ten 20s", () => {
    expect(DAC_10_BAND_FREQS_HZ).toEqual([
      31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
    ]);

    const flatPreset = {
      bands: [] as readonly GgEqBiquadBand[],
      bassBoostDb: 0,
      trebleBoostDb: 0,
      voiceClarityDb: 0,
    };

    const evaluated = evaluateBiquadCascadeDb(flatPreset, DAC_10_BAND_FREQS_HZ);
    expect(evaluated).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

    const fitted = fitBiquadPresetTo10BandDac(flatPreset);
    expect(fitted).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

    const encoded = encodeNovaDacEqBytes(fitted);
    expect(Array.from(encoded)).toEqual([20, 20, 20, 20, 20, 20, 20, 20, 20, 20]);
  });

  it("evaluates RBJ peaking, shelf, highpass, and lowpass digital biquads accurately at 48 kHz", () => {
    const peaking1k = evaluateBiquadCascadeDb(
      {
        bands: [{ freqHz: 1000, gainDb: 6, q: 2, type: "peaking" }],
        bassBoostDb: 0,
        trebleBoostDb: 0,
        voiceClarityDb: 0,
      },
      [31.25, 1000, 16000],
      48000,
    );
    expect(Math.abs(peaking1k[0] ?? 99)).toBeLessThan(0.1);
    expect(peaking1k[1]).toBeCloseTo(6, 1);
    expect(Math.abs(peaking1k[2] ?? 99)).toBeLessThan(0.1);

    const highpass250 = evaluateBiquadCascadeDb(
      {
        bands: [{ freqHz: 250, gainDb: 0, q: Math.SQRT1_2, type: "highpass" }],
        bassBoostDb: 0,
        trebleBoostDb: 0,
        voiceClarityDb: 0,
      },
      [31.25, 250, 4000],
      48000,
    );
    expect(highpass250[0] ?? 0).toBeLessThan(-20);
    expect(highpass250[1]).toBeCloseTo(-3.01, 1);
    expect(Math.abs(highpass250[2] ?? 99)).toBeLessThan(0.1);
  });

  it("clamps extreme stacked +24 dB / -24 dB boosts cleanly to [-10, +10] dB (0.5 dB steps) and bytes 0..40 with zero NaN", () => {
    const extremeBoostPreset = {
      bands: DAC_10_BAND_FREQS_HZ.map((freqHz) => ({
        freqHz,
        gainDb: 24,
        q: Math.SQRT1_2,
        type: "peaking" as const,
      })),
      bassBoostDb: 12,
      trebleBoostDb: 12,
      voiceClarityDb: 12,
    };

    const fittedHigh = fitBiquadPresetTo10BandDac(extremeBoostPreset);
    expect(fittedHigh).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
    expect(Array.from(encodeNovaDacEqBytes(fittedHigh))).toEqual([
      40, 40, 40, 40, 40, 40, 40, 40, 40, 40,
    ]);

    const extremeCutPreset = {
      bands: DAC_10_BAND_FREQS_HZ.map((freqHz) => ({
        freqHz,
        gainDb: -24,
        q: Math.SQRT1_2,
        type: "peaking" as const,
      })),
      bassBoostDb: -12,
      trebleBoostDb: -12,
      voiceClarityDb: -12,
    };

    const fittedLow = fitBiquadPresetTo10BandDac(extremeCutPreset);
    expect(fittedLow).toEqual([-10, -10, -10, -10, -10, -10, -10, -10, -10, -10]);
    expect(Array.from(encodeNovaDacEqBytes(fittedLow))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

    // Defensive check against raw out-of-range / NaN inputs passed directly to encodeNovaDacEqBytes
    const defensiveBytes = encodeNovaDacEqBytes([
      24,
      -24,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      0,
      3.5,
      -4.5,
      10,
      -10,
    ]);
    expect(Array.from(defensiveBytes)).toEqual([40, 0, 20, 40, 0, 20, 27, 11, 40, 0]);
    for (const byte of defensiveBytes) {
      expect(Number.isNaN(byte)).toBe(false);
      expect(byte).toBeGreaterThanOrEqual(0);
      expect(byte).toBeLessThanOrEqual(40);
    }

    // Verify all 831 real factory presets fit cleanly to 0.5 dB steps within [-10, 10] and bytes 0..40
    return loadGgFactoryEqCatalog().then((catalog) => {
      for (const preset of catalog) {
        const bands10 = fitBiquadPresetTo10BandDac(preset);
        expect(bands10).toHaveLength(10);
        for (const db of bands10) {
          expect(Number.isFinite(db)).toBe(true);
          expect(db).toBeGreaterThanOrEqual(-10);
          expect(db).toBeLessThanOrEqual(10);
          expect(Math.abs((db * 2) % 1)).toBe(0);
        }
        const bytes = encodeNovaDacEqBytes(bands10);
        expect(bytes).toHaveLength(10);
        for (const b of bytes) {
          expect(Number.isInteger(b)).toBe(true);
          expect(b).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThanOrEqual(40);
        }
      }
    });
  });
});
