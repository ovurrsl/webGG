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
  computeCrc32Ieee,
  extractIsoUkKeyMappingInspection,
  type IsoUkMappingInspection,
  type PrimaryKeyMappingEntry,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_EXPECTED_VERSION,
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
  PacketDemuxer,
  type PendingMatchOptions,
} from "./transport/packet-demuxer.js";
