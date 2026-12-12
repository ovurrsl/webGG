import { resolveDeviceByPid } from "@webgg/core";
import { Aerox3Gen2Driver } from "./aerox3-gen2/aerox3-gen2-driver.js";
import { Aerox5Driver } from "./aerox5/aerox5-driver.js";
import { ApexProGen3Driver } from "./apex-pro-gen3/apex-pro-gen3-driver.js";
import { Arena9Driver } from "./arena9/arena9-driver.js";
import type {
  ControllerDriverCapabilities,
  DriverContext,
  HeadsetDriverCapabilities,
  KeyboardDriverCapabilities,
  MouseDriverCapabilities,
  SenseiRivalProDriverCapabilities,
  SpeakerDriverCapabilities,
} from "./capabilities.js";
import { DualSenseDriver } from "./dualsense/dualsense-driver.js";
import { NovaProDriver } from "./nova-pro/nova-pro-driver.js";
import { type MousematDriverCapabilities, QckPrismDriver } from "./qck-prism/qck-prism-driver.js";
import { SenseiRivalProDriver } from "./sensei-rival-pro/sensei-rival-pro-driver.js";

export {
  Aerox3Gen2Driver,
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
} from "./aerox3-gen2/aerox3-gen2-driver.js";
export {
  Aerox5Driver,
  DEFAULT_AEROX5_STAGES,
  encodeTrueMoveAirCpiByte,
} from "./aerox5/aerox5-driver.js";
export { ApexProGen3Driver } from "./apex-pro-gen3/apex-pro-gen3-driver.js";
export {
  APEX_GEN3_ANALOG_USAGES,
  ISO_UK_KEY_PRESETS,
  ISO_UK_TKL_88_KEYS,
} from "./apex-pro-gen3/iso-uk-tkl.js";
export {
  decodeSchema19Profile,
  patchSchema19Profile,
  resolvePhysicalIndexForUsage,
  type Schema19KeyBindingPatch,
  type Schema19PatchInput,
} from "./apex-pro-gen3/schema19-codec.js";
export {
  Arena9Driver,
  DEFAULT_ARENA9_CHANNELS,
  DEFAULT_ARENA9_RGB,
  DEFAULT_ARENA9_STATUS,
} from "./arena9/arena9-driver.js";
export {
  type Arena9Status,
  type BatteryState,
  type ControllerDriverCapabilities,
  type DecodedSchema19KeyState,
  type DecodedSchema19Profile,
  DeviceSleepError,
  type DpiReadbackState,
  type DpiStage,
  type DriverConnectionState,
  type DriverContext,
  type HeadsetDriverCapabilities,
  type IsoKeyDescriptor,
  isSleepNackError,
  type KeyboardDriverCapabilities,
  type MouseDriverCapabilities,
  type NovaEqPreset,
  type NovaProLineOutStreamMix,
  type NovaProOledPackable,
  type NovaProStatus,
  type PollingReadbackState,
  type RgbColor,
  type Schema19KeyBindingEntry,
  type SenseiRivalProDriverCapabilities,
  type SenseiRivalProSnapshot,
  ShadowConfirmationRequiredError,
  type SpeakerDriverCapabilities,
} from "./capabilities.js";
export {
  type AudioOutputSinkCandidate,
  DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
  DualSenseAudioHapticsEngine,
  type DualSenseAudioHapticsStatus,
  type DualSenseAudioSpectrumBands,
  type DualSenseAudioToHapticsConfig,
  type DualSenseHapticTexture,
  detectDualSenseAudioCapabilities,
} from "./dualsense/dualsense-audio-haptics.js";
export {
  applyStickResponseCurve,
  assessDualSenseFirmwareCurrency,
  type DualSense3DOrientationSnapshot,
  type DualSenseAuthenticityResult,
  DualSenseButtonMatrixTracker,
  type DualSenseButtonStats,
  type DualSenseFirmwareCurrencyResult,
  DualSenseImuOrientationTracker,
  type DualSenseOverclockHint,
  type DualSensePollingSnapshot,
  DualSensePollingTracker,
  type DualSenseQuat,
  type DualSenseShortcutPresetTarget,
  DualSenseTouchGestureTracker,
  type DualSenseTouchPointSample,
  type DualSenseTouchSnapshot,
  type DualSenseTrackedButtonKey,
  EMPTY_DUALSENSE_POLLING_SNAPSHOT,
  eulerDegToQuat,
  evaluateDualSenseAuthenticity,
  evaluateDualSenseSceneShortcut,
  type ProjectedCubeEdge,
  projectCubeVertices,
  type StickResponseCurveMode,
} from "./dualsense/dualsense-diagnostics.js";
export { DualSenseDriver } from "./dualsense/dualsense-driver.js";
export {
  computeDualSenseEdgeProfileCrc,
  computeDualSenseEdgeReportCrc,
  computeDualSenseEdgeStickCurve,
  createDefaultDualSenseEdgeStick,
  createNewDualSenseEdgeProfile,
  DUALSENSE_EDGE_BUTTONS,
  DUALSENSE_EDGE_READ_REPORT_IDS,
  DUALSENSE_EDGE_SLOTS,
  DUALSENSE_EDGE_STICK_PRESETS,
  type DualSenseEdgeEncodedReports,
  type DualSenseEdgeProfile,
  type DualSenseEdgeSlotKey,
  type DualSenseEdgeSlotMeta,
  type DualSenseEdgeSlotSelector,
  type DualSenseEdgeStickConfig,
  type DualSenseEdgeStickCurveId,
  type DualSenseEdgeStickPresetMeta,
  type DualSenseEdgeTriggerRange,
  type DualSenseEdgeWritableSelector,
  detectDualSenseEdgeCurveIndex,
  detectDualSenseEdgeDeadzonePct,
  encodeDualSenseEdgeClear0x68,
  encodeDualSenseEdgeProfileParts,
  exportDualSenseEdgeProfileJson,
  parseDualSenseEdgeProfileJson,
  parseDualSenseEdgeSlot,
  verifyDualSenseEdgeReportCrc,
} from "./dualsense/dualsense-edge-profiles.js";
export {
  type AdaptiveTriggerCurvePoint,
  applyDualSenseImuCalibration,
  buildDualSenseCommon47,
  computeDynamicDualSenseLightbar,
  DEFAULT_DUALSENSE_OUTPUT_STATE,
  DUALSENSE_PLAYER_LED_PATTERNS,
  DUALSENSE_TRIGGER_PRESETS,
  type DualSenseAdaptiveTriggerConfig,
  type DualSenseAudioRoute,
  type DualSenseBdmRevision,
  type DualSenseBluetoothAddress,
  type DualSenseButtonsState,
  type DualSenseCalibratedImu,
  type DualSenseCalibrationAxis,
  type DualSenseCalibrationData,
  type DualSenseChargingState,
  type DualSenseColorInfo,
  type DualSenseDeviceIdentity,
  type DualSenseDpadDirection,
  type DualSenseDynamicLightbarMode,
  type DualSenseExtInfo,
  type DualSenseFirmwareInfo,
  type DualSenseHapticsMode,
  type DualSenseInputTelemetry,
  type DualSenseMuteLedMode,
  type DualSenseNvsStatus,
  type DualSenseOutputState,
  type DualSensePairingSlot,
  type DualSenseTouchPoint,
  type DualSenseTransportMode,
  type DualSenseTriggerPreset,
  decodeBdmRevision,
  decodeTriggerFeedbackStatus,
  encodeAdaptiveTriggerBlock,
  encodeDualSenseBtHapticState0x32,
  encodeDualSenseBtOutput0x31,
  encodeDualSenseBtPowerOff0x08,
  encodeDualSenseUsbOutput0x02,
  parseDualSenseBatteryMv0x81,
  parseDualSenseCalibration0x05,
  parseDualSenseExtInfo0x22,
  parseDualSenseFirmware0x20,
  parseDualSenseInputReport,
  parseDualSenseMac0x09,
  parseDualSenseNvsStatus0x81,
  parseDualSensePairingSlots0x0B,
  parseDualSenseSerialAndColor0x81,
  parseTriggerProfileJson,
  sampleAdaptiveTriggerCurve,
  serializeTriggerProfileJson,
} from "./dualsense/dualsense-protocol.js";
export {
  decodeNovaAutoOffMinutes,
  encodeNovaAutoOffEnum,
  NOVA_AUTO_OFF_MINUTES,
  NovaProDriver,
} from "./nova-pro/nova-pro-driver.js";
export {
  DEFAULT_QCK_PRISM_RGB,
  type MousematDriverCapabilities,
  QckPrismDriver,
} from "./qck-prism/qck-prism-driver.js";
export {
  DEFAULT_SENSEI_RIVAL_SETTINGS,
  SenseiRivalProDriver,
} from "./sensei-rival-pro/sensei-rival-pro-driver.js";

export type AnyWebGGDriver =
  | MouseDriverCapabilities
  | SenseiRivalProDriverCapabilities
  | KeyboardDriverCapabilities
  | HeadsetDriverCapabilities
  | MousematDriverCapabilities
  | SpeakerDriverCapabilities
  | ControllerDriverCapabilities;

export function createDeviceDriver(ctx: DriverContext): AnyWebGGDriver | null {
  const summary = ctx.transport.getSummary();
  const match = resolveDeviceByPid(summary.productId, summary);
  if (!match) return null;
  switch (match.entry.family) {
    case "mouse-aerox3-gen2":
      return new Aerox3Gen2Driver(ctx);
    case "keyboard-apex-pro-gen3":
      return new ApexProGen3Driver(ctx);
    case "mouse-aerox5-wireless":
      return new Aerox5Driver(ctx);
    case "mouse-sensei-pro":
    case "mouse-rival-pro":
      return new SenseiRivalProDriver(ctx, match.entry.family);
    case "headset-nova-pro":
      return new NovaProDriver(ctx);
    case "mousemat-qck-prism":
      return new QckPrismDriver(ctx);
    case "audio-arena-9":
      return new Arena9Driver(ctx);
    case "controller-dualsense":
      return new DualSenseDriver(ctx);
  }
}
