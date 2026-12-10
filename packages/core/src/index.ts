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
  AEROX3_BUTTON_MAP_MIN_BYTES,
  AEROX3_BUTTON_SLOT_BYTES,
  AEROX3_BUTTON_SLOT_COUNT,
  AEROX3_POLLING_RATES_HZ,
  type Aerox3ButtonMapReply,
  type Aerox3ButtonSlotBinding,
  type Aerox3PollingReply,
  describeAerox3ButtonAction,
  parseAerox3ButtonMapReply,
  parseAerox3PollingReply,
} from "./profile/aerox3-codecs.js";
export {
  computeCrc32Ieee,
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
  BOOTLOADER_PIDS,
  type ConnectionMode,
  DEVICE_CATALOG,
  type DeviceCatalogEntry,
  type DeviceFamilyId,
  type DeviceWave,
  isBootloaderPid,
  type ResolvedPidMatch,
  resolveDeviceByPid,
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
  type AppendAuditInput,
  computeSha256Hex,
  type LocalStoreOptions,
  requestPersistentStorage,
  type SaveProfileBackupInput,
  type StoragePersistenceStatus,
  WebGGLocalStore,
} from "./storage/local-store.js";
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
