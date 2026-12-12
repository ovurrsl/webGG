export interface FeatureFlags {
  readonly labWriteUnlock: boolean;
  readonly aerox3ExperimentalWrites: boolean;
  readonly senseiRivalProWrites: boolean;
  readonly apexGen3RamWrites: boolean;
  readonly apexGen3FlashNoOpWrite: boolean;
  readonly dualsenseNvsCalibration: boolean;
}

export type FeatureFlagKey = keyof FeatureFlags;
export type WriteFeatureFlagKey = Exclude<FeatureFlagKey, "labWriteUnlock">;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  labWriteUnlock: false,
  aerox3ExperimentalWrites: false,
  senseiRivalProWrites: false,
  apexGen3RamWrites: false,
  apexGen3FlashNoOpWrite: false,
  dualsenseNvsCalibration: false,
};

export function withFeatureFlag(
  flags: FeatureFlags,
  key: FeatureFlagKey,
  value: boolean,
): FeatureFlags {
  return { ...flags, [key]: value };
}

/**
 * Any hardware write action requires BOTH the master `labWriteUnlock` switch
 * AND the specific write feature flag to be explicitly enabled.
 */
export function isWriteActionEnabled(flags: FeatureFlags, key: WriteFeatureFlagKey): boolean {
  return flags.labWriteUnlock && flags[key];
}
