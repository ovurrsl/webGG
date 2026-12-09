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
  ChannelGate,
  type ChannelGateOptions,
  type SendAndAwaitRequest,
  type SendCommandRequest,
} from "./transport/channel-gate.js";
export {
  type BatteryClassification,
  classifyBatteryReply,
  PacketDemuxer,
  type PendingMatchOptions,
} from "./transport/packet-demuxer.js";
