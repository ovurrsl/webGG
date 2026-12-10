import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEATURE_FLAGS,
  isWriteActionEnabled,
  withFeatureFlag,
} from "../flags/feature-flags.js";
import { MESSAGES, translate } from "../i18n/messages.js";

describe("TR/EN lightweight i18n and Feature Flags", () => {
  it("keeps Turkish and English dictionary keys 100% in sync with non-empty values", () => {
    const trKeys = Object.keys(MESSAGES.tr).sort();
    const enKeys = Object.keys(MESSAGES.en).sort();
    expect(trKeys).toEqual(enKeys);
    for (const key of trKeys) {
      expect(MESSAGES.tr[key as keyof typeof MESSAGES.tr].trim().length).toBeGreaterThan(0);
      expect(MESSAGES.en[key as keyof typeof MESSAGES.en].trim().length).toBeGreaterThan(0);
    }
  });

  it("interpolates named parameters safely in both Turkish and English", () => {
    expect(translate("tr", "device.connectedCount", { count: 3 })).toContain("3");
    expect(translate("en", "device.connectedCount", { count: 3 })).toContain("3");
  });

  it("exposes updated Phase 0 hardware-verified labels, write sub-flags, and offline backup inspection keys (A3)", () => {
    expect(translate("tr", "connect.novaSyncButton")).toMatch(/Arena 9/i);
    expect(translate("en", "connect.novaSyncButton")).toMatch(/Arena 9/i);
    expect(translate("tr", "bench.aerox3PollRead")).toContain("Oku");
    expect(translate("en", "bench.aerox3PollRead")).toContain("Read");
    expect(translate("tr", "bench.aerox3ButtonsRead")).toContain("Oku");
    expect(translate("en", "bench.aerox3ButtonsRead")).toContain("Read");
    expect(translate("tr", "bench.aerox3DpiRead")).toBe("A3-04b: DPI Okuma Yokla (AD/ED)");
    expect(translate("en", "bench.aerox3DpiRead")).toBe("A3-04b: Probe DPI Readback (AD/ED)");

    // 3 write sub-flag labels
    expect(translate("tr", "bench.flagAerox3Writes").length).toBeGreaterThan(0);
    expect(translate("en", "bench.flagAerox3Writes").length).toBeGreaterThan(0);
    expect(translate("tr", "bench.flagApexRamWrites").length).toBeGreaterThan(0);
    expect(translate("en", "bench.flagApexRamWrites").length).toBeGreaterThan(0);
    expect(translate("tr", "bench.flagApexFlashNoOp").length).toBeGreaterThan(0);
    expect(translate("en", "bench.flagApexFlashNoOp").length).toBeGreaterThan(0);

    // Offline backup inspector keys
    expect(translate("tr", "storage.inspectBackup")).toMatch(/Offline/i);
    expect(translate("en", "storage.inspectBackup")).toMatch(/Inspect Offline/i);
    expect(translate("tr", "storage.inspectorTitle").length).toBeGreaterThan(0);
    expect(translate("en", "storage.inspectorTitle").length).toBeGreaterThan(0);

    // Web studio hardware readback, cable prompt, DPI stages & charging keys
    for (const key of [
      "web.hardwareReadBadge",
      "web.cablePromptTitle",
      "web.cablePromptBody",
      "web.cablePromptAction",
      "web.cablePromptDismiss",
      "web.addDpiStage",
      "web.removeDpiStage",
      "web.chargingLabel",
    ] as const) {
      expect(translate("tr", key).trim().length).toBeGreaterThan(0);
      expect(translate("en", key).trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps all unverified hardware write flags disabled by default and requires explicit unlock", () => {
    expect(DEFAULT_FEATURE_FLAGS.labWriteUnlock).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.aerox3ExperimentalWrites).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.apexGen3FlashNoOpWrite).toBe(false);

    expect(isWriteActionEnabled(DEFAULT_FEATURE_FLAGS, "aerox3ExperimentalWrites")).toBe(false);

    // Enabling a specific write flag without master labWriteUnlock MUST still stay blocked!
    const onlySpecific = withFeatureFlag(DEFAULT_FEATURE_FLAGS, "aerox3ExperimentalWrites", true);
    expect(isWriteActionEnabled(onlySpecific, "aerox3ExperimentalWrites")).toBe(false);

    const unlocked = withFeatureFlag(onlySpecific, "labWriteUnlock", true);
    expect(isWriteActionEnabled(unlocked, "aerox3ExperimentalWrites")).toBe(true);
  });
});
