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
