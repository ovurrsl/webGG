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
      "web.viewDesk3d",
      "web.viewBento",
      "web.qualityUltra",
      "web.qualityBalanced",
      "web.qualityEco",
      "web.presetOverview",
      "web.presetXray",
      "web.presetOled",
      "web.presetUnderside",
      "web.wave3PreviewBadge",
      "web.pairSiblingWired",
      "web.pairSiblingWireless",
      "web.troubleshootUsbHubCode10",
    ] as const) {
      expect(translate("tr", key).trim().length).toBeGreaterThan(0);
      expect(translate("en", key).trim().length).toBeGreaterThan(0);
    }

    expect(translate("tr", "web.presetOverview")).toBe("Genel Stüdyo");
    expect(translate("en", "web.presetOverview")).toBe("Studio Overview");
    expect(translate("tr", "web.presetXray")).toBe("X-Ray Switch Kesiti");
    expect(translate("en", "web.presetXray")).toBe("X-Ray Switch Cutaway");
    expect(translate("tr", "web.presetOled")).toBe("OLED Makro");
    expect(translate("en", "web.presetOled")).toBe("OLED Macro");
    expect(translate("tr", "web.presetUnderside")).toBe("RGB & Alt Sensör");
    expect(translate("en", "web.presetUnderside")).toBe("RGB & Underside Sensor");
    expect(translate("tr", "web.wave3PreviewBadge")).toBe("Wave 3 Salt Okunur 3B Önizleme");
    expect(translate("en", "web.wave3PreviewBadge")).toBe("Wave 3 Read-Only 3D Preview");
    expect(translate("tr", "web.pairSiblingWiredAria", { device: "Aerox 3" })).toContain("Aerox 3");
    expect(translate("en", "web.pairSiblingWirelessAria", { device: "Apex Pro" })).toContain(
      "Apex Pro",
    );
    expect(translate("tr", "web.troubleshootUsbHubCode10")).toContain("0xC000009A");
    expect(translate("en", "web.troubleshootUsbHubCode10")).toContain("0xC000009A");

    // Wave 2.5 tabs, dual actuation, rapid tap, streaming policy, scenes, OLED, mouse & Nova Pro keys
    for (const key of [
      "web.tabApexActuation",
      "web.tabApexDual",
      "web.tabApexBindings",
      "web.tabApexRgb",
      "web.tabApexOled",
      "web.tabMouseDpi",
      "web.tabMouseButtons",
      "web.tabMouseRgbPower",
      "web.tabNovaAudio",
      "web.tabNovaMicPower",
      "web.tabNovaOled",
      "web.streamPolicySmartBattery",
      "web.streamPolicyContinuous",
      "web.streamPolicySingleFrame",
      "web.sceneFpsCompetitive",
      "web.sceneProductivity",
      "web.sceneSilentNight",
      "web.mouseLeftClickGuard",
      "web.novaOledBrightness",
      "web.novaLineOutMode",
    ] as const) {
      expect(translate("tr", key).trim().length).toBeGreaterThan(0);
      expect(translate("en", key).trim().length).toBeGreaterThan(0);
    }
    expect(translate("tr", "web.dualActuationLimit", { count: 3 })).toContain("3/8");
    expect(translate("en", "web.dualActuationLimit", { count: 3 })).toContain("3/8");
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
