export {
  DAC_10_BAND_FREQS_HZ,
  encodeNovaDacEqBytes,
  evaluateBiquadCascadeDb,
  fitBiquadPresetTo10BandDac,
} from "./audio/biquad-to-dac.js";
export {
  type GgEqBiquadBand,
  type GgEqBiquadFilterType,
  type GgEqPresetChannel,
  type GgFactoryEqPreset,
  loadGgFactoryEqCatalog,
} from "./audio/gg-eq-catalog.js";
export {
  type GgDeviceTemplateEntry,
  type GgUniversalPidEntry,
  loadGgDeviceTemplates,
  loadGgUniversalCatalog,
  resolveUniversalSteelSeriesPid,
} from "./catalog/gg-universal-devices.js";
export {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlags,
  isWriteActionEnabled,
  type WriteFeatureFlagKey,
  withFeatureFlag,
} from "./flags/feature-flags.js";
export {
  type Locale,
  MESSAGES,
  type MessageKey,
  translate,
} from "./i18n/messages.js";
export {
  BUILTIN_QUICKSET_LOADOUT_IDS,
  BUILTIN_QUICKSET_LOADOUTS,
  type BuiltInQuickSetLoadoutId,
  exportQuickSetLoadoutsJson,
  isBuiltInQuickSetLoadoutId,
  parseQuickSetLoadoutsJson,
  type QuickSetLoadoutRecord,
  validateQuickSetLoadoutRecord,
  type WebGGQuickSetExportV1,
} from "./loadouts/quickset.js";
export {
  AEROX3_BUTTON_MAP_MIN_BYTES,
  AEROX3_BUTTON_SLOT_BYTES,
  AEROX3_BUTTON_SLOT_COUNT,
  AEROX3_POLLING_RATES_HZ,
  AEROX3_SLOT_NAMES,
  AEROX5_BUTTON_MAP_MIN_BYTES,
  AEROX5_BUTTON_SLOT_COUNT,
  AEROX5_SLOT_NAMES,
  type Aerox3ButtonMapReply,
  type Aerox3ButtonSlotBinding,
  type Aerox3DpiReadback,
  type Aerox3PollingReply,
  type AsyncHardwareEvent,
  buildMouseButtonSlotBindings,
  COMMON_HID_KEY_BINDINGS,
  type CommonHidKeyBinding,
  DEFAULT_AEROX3_BUTTON_SLOTS,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  describeAerox3ButtonAction,
  encodeLittleEndian24,
  encodeMouseButtonMapPayload,
  type MouseButtonSlotWriteInput,
  parseAerox3ButtonMapReply,
  parseAerox3DpiReply,
  parseAerox3PollingReply,
  parseAsyncHardwareEvent,
} from "./profile/aerox3-codecs.js";
export {
  type ActuationPair,
  APEX_GEN3_ACTUATION_LUT,
  clampTenthsMm,
  decodeActuationPairToTenthsMm,
  decodeGlobalLevelToActuation,
  encodeTenthsMmToActuationPair,
} from "./profile/apex-actuation-lut.js";
export {
  computeCrc32Ieee,
  computeSeededCrc32Ieee,
  extractAllPrimaryKeyMappings,
  extractIsoUkKeyMappingInspection,
  findPrimaryKeyByHidUsage,
  type IsoUkMappingInspection,
  type PrimaryKeyMappingEntry,
  SCHEMA19_ANALOG_KEY_COUNT,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_EXPECTED_VERSION,
  SCHEMA19_PRIMARY_KEY_COUNT,
  SCHEMA19_PRIMARY_MAP_OFFSET,
  SCHEMA19_PROFILE_SIZE,
  type Schema19ValidationResult,
  validateSchema19Profile,
} from "./profile/crc32-ieee.js";
export {
  diffSchema19Profiles,
  diffShadowStates,
  exportSchema19BackupJson,
  exportShadowBackupJson,
  type MouseShadowVisualDiff,
  mergeSelectedSchema19Sections,
  type ParsedBackupResult,
  parseAndVerifyBackupJson,
  type Schema19KeyDiffItem,
  type Schema19MergeSelection,
  type Schema19VisualDiff,
  type WebGGJsonBackupV1,
  type WebGGShadowBackupData,
} from "./profile/profile-diff.js";
export {
  BOOTLOADER_PIDS,
  type ConnectionMode,
  DEVICE_CATALOG,
  type DeviceCatalogEntry,
  type DeviceCategory,
  type DeviceFamilyId,
  type DeviceVendorId,
  type DeviceWave,
  getDeviceCatalogEntryByFamily,
  isBootloaderPid,
  PLANNED_MULTI_VENDOR_DEVICES,
  type PlannedMultiVendorDevice,
  type ResolvedPidMatch,
  resolveDeviceByPid,
  resolveSiblingModePid,
  type SiblingPidInfo,
} from "./registry/device-catalog.js";
export {
  LogicalDeviceManager,
  type LogicalDeviceSnapshot,
  type TransportSwitchResult,
} from "./registry/logical-device.js";
export {
  type FirewallCheckContext,
  type ReportKind,
  SafetyFirewall,
  type SafetyViolationCode,
  SafetyViolationError,
} from "./safety/safety-firewall.js";
export {
  isLowBatteryWarning,
  LOW_BATTERY_THRESHOLD_PERCENT,
  type QueuedCommandItem,
  type QueueFlushResult,
  SleepCommandQueue,
  type TimelineUndoEntry,
  TimelineUndoManager,
} from "./state/timeline-and-queue.js";
export type { SaveDeviceShadowInput } from "./storage/local-store.js";
export {
  type AppendAuditInput,
  computeSha256Hex,
  type LocalStoreOptions,
  requestPersistentStorage,
  type SaveProfileBackupInput,
  type StoragePersistenceStatus,
  WebGGLocalStore,
} from "./storage/local-store.js";
export type {
  DeviceShadowStateRecord,
  DpiStageRecord,
  DualSensePersistedSettings,
  NovaProPersistedSettings,
  RgbColorRecord,
} from "./storage/migrations.js";
export {
  type AuditCategory,
  type AuditLogRecord,
  type AuditSeverity,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_LOCAL_DB_NAME,
  type ProfileBackupRecord,
  runLocalDbMigrations,
  type WebGGDbSchema,
} from "./storage/migrations.js";
export {
  ChannelGate,
  type ChannelGateOptions,
  type ExclusiveChannelSession,
  type SendAndAwaitRequest,
  type SendCommandRequest,
} from "./transport/channel-gate.js";
export {
  type BatteryClassification,
  classifyBatteryReply,
  isApexWirelessSleepNackFrame,
  isWirelessSleepNackFrame,
  PacketDemuxer,
  type PendingMatchOptions,
} from "./transport/packet-demuxer.js";
