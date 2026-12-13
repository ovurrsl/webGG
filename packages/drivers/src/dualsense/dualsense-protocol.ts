import { computeSeededCrc32Ieee } from "@webgg/core";
import type { RgbColor } from "../capabilities.js";

export type DualSenseTransportMode = "usb" | "bluetooth";

export type DualSenseBdmRevision =
  | "BDM-010"
  | "BDM-020"
  | "BDM-030"
  | "BDM-040"
  | "BDM-050"
  | "BDM-060R"
  | "BDM-060M"
  | "BDM-060X"
  | "unknown";

export type DualSenseChargingState =
  | "discharging"
  | "charging"
  | "full"
  | "not_charging"
  | "temp_error"
  | "voltage_error"
  | "unknown";

export type DualSenseAdaptiveTriggerConfig =
  | { readonly mode: "off" }
  | { readonly mode: "feedback"; readonly startPosition: number; readonly strength: number }
  | {
      readonly mode: "weapon";
      readonly startPosition: number;
      readonly endPosition: number;
      readonly strength: number;
    }
  | {
      readonly mode: "vibration";
      readonly startPosition: number;
      readonly amplitude: number;
      readonly frequencyHz: number;
    }
  | {
      readonly mode: "bow";
      readonly startPosition: number;
      readonly endPosition: number;
      readonly strength: number;
      readonly snapForce: number;
    }
  | {
      readonly mode: "galloping";
      readonly startPosition: number;
      readonly endPosition: number;
      readonly firstFoot: number;
      readonly secondFoot: number;
      readonly frequencyHz: number;
    }
  | {
      readonly mode: "machine";
      readonly startPosition: number;
      readonly endPosition: number;
      readonly strengthA: number;
      readonly strengthB: number;
      readonly frequencyHz: number;
      readonly periodTenths: number;
    }
  | {
      readonly mode: "slope_feedback";
      readonly startPosition: number;
      readonly endPosition: number;
      readonly startStrength: number;
      readonly endStrength: number;
    }
  | {
      readonly mode: "raw";
      readonly rawHex: string;
    };

export type DualSenseMuteLedMode = "off" | "solid" | "pulse";
export type DualSenseAudioRoute = "headphone" | "headphone_mono" | "split_hp_spk" | "speaker_only";
export type DualSenseHapticsMode = "auto" | "rumble" | "audio_voice_coil";

export interface DualSenseOutputState {
  readonly rumbleLeft: number;
  readonly rumbleRight: number;
  readonly hapticsMode: DualSenseHapticsMode;
  readonly rumbleAttenuation: number; // 0..7
  readonly triggerAttenuation: number; // 0..7
  readonly lightbar: RgbColor;
  /** 0 = High, 1 = Medium, 2 = Low */
  readonly lightbarBrightness: 0 | 1 | 2;
  /** 5-bit player indicator bitmask (P1=0x04, P2=0x0A, P3=0x15, P4=0x1B, All=0x1F) */
  readonly playerLeds: number;
  readonly playerLedInstant: boolean;
  readonly muteLed: DualSenseMuteLedMode;
  readonly releaseLeds?: boolean;
  readonly leftTrigger: DualSenseAdaptiveTriggerConfig;
  readonly rightTrigger: DualSenseAdaptiveTriggerConfig;
  readonly headphoneVolume: number; // 0..127
  readonly speakerVolume: number; // 0..100 (scaled to effective DualSense range)
  readonly micVolume: number; // 0..64
  readonly speakerPreampGain: number; // 0..7
  readonly audioRoute: DualSenseAudioRoute;
  readonly muteMicInput: boolean;
  readonly muteSpeaker: boolean;
  readonly muteHeadphone: boolean;
  readonly hapticLowPassFilter: boolean;
}

export const DUALSENSE_PLAYER_LED_PATTERNS = {
  off: 0x00,
  p1: 0x04,
  p2: 0x0a,
  p3: 0x15,
  p4: 0x1b,
  all: 0x1f,
} as const;

export const DEFAULT_DUALSENSE_OUTPUT_STATE: DualSenseOutputState = {
  rumbleLeft: 0,
  rumbleRight: 0,
  hapticsMode: "auto",
  rumbleAttenuation: 0,
  triggerAttenuation: 0,
  lightbar: { r: 0, g: 112, b: 243 },
  lightbarBrightness: 0,
  playerLeds: DUALSENSE_PLAYER_LED_PATTERNS.p1,
  playerLedInstant: true,
  muteLed: "off",
  releaseLeds: false,
  leftTrigger: { mode: "off" },
  rightTrigger: { mode: "off" },
  headphoneVolume: 90,
  speakerVolume: 65,
  micVolume: 48,
  speakerPreampGain: 2,
  audioRoute: "headphone",
  muteMicInput: false,
  muteSpeaker: false,
  muteHeadphone: false,
  hapticLowPassFilter: false,
};

export interface DualSenseTouchPoint {
  readonly active: boolean;
  readonly trackingId: number;
  readonly x: number;
  readonly y: number;
}

export type DualSenseDpadDirection = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw" | "neutral";

export interface DualSenseButtonsState {
  readonly square: boolean;
  readonly cross: boolean;
  readonly circle: boolean;
  readonly triangle: boolean;
  readonly l1: boolean;
  readonly r1: boolean;
  readonly l2: boolean;
  readonly r2: boolean;
  readonly create: boolean;
  readonly options: boolean;
  readonly l3: boolean;
  readonly r3: boolean;
  readonly ps: boolean;
  readonly touchpad: boolean;
  readonly mute: boolean;
  readonly fnLeft?: boolean;
  readonly fnRight?: boolean;
  readonly paddleLeft?: boolean;
  readonly paddleRight?: boolean;
}

export interface DualSenseInputTelemetry {
  readonly transportMode: DualSenseTransportMode;
  readonly minimalReportOnly: boolean;
  readonly leftStick: {
    readonly rawX: number;
    readonly rawY: number;
    readonly x: number;
    readonly y: number;
  };
  readonly rightStick: {
    readonly rawX: number;
    readonly rawY: number;
    readonly x: number;
    readonly y: number;
  };
  readonly l2Analog: number;
  readonly r2Analog: number;
  readonly sequenceNumber: number;
  readonly dpad: DualSenseDpadDirection;
  readonly buttons: DualSenseButtonsState;
  readonly gyro: { readonly x: number; readonly y: number; readonly z: number };
  readonly accel: { readonly x: number; readonly y: number; readonly z: number };
  readonly sensorTimestampRaw: number;
  readonly touchPoints: readonly [DualSenseTouchPoint, DualSenseTouchPoint];
  readonly triggerFeedback: {
    readonly rightState: number;
    readonly rightStop: number;
    readonly leftState: number;
    readonly leftStop: number;
  };
  readonly batteryPercent: number;
  readonly chargingState: DualSenseChargingState;
  readonly isCharging: boolean;
  readonly headphonesConnected: boolean;
  readonly micPlugged: boolean;
  readonly micMutedHw: boolean;
  readonly usbDataConnected: boolean;
  readonly crcValid: boolean | null;
  readonly activeEdgeProfile?: number | null;
}

export interface DualSenseCalibratedImu {
  readonly gyroDegPerSec: { readonly x: number; readonly y: number; readonly z: number };
  readonly accelG: { readonly x: number; readonly y: number; readonly z: number };
  readonly tiltPitchDeg: number;
  readonly tiltRollDeg: number;
}

export interface DualSenseFirmwareInfo {
  readonly buildDate: string;
  readonly buildTime: string;
  readonly fwType: number;
  readonly swSeries: number;
  readonly hardwareInfoHex: string;
  readonly bdmRevision: DualSenseBdmRevision;
  readonly mainFwVersionHex: string;
  readonly updateVersionHex: string;
}

export interface DualSenseCalibrationAxis {
  readonly bias: number;
  readonly plus: number;
  readonly minus: number;
  readonly sensitivity: number;
}

export interface DualSenseCalibrationData {
  readonly valid: boolean;
  readonly gyroSpeedPlus: number;
  readonly gyroSpeedMinus: number;
  readonly gyroPitch: DualSenseCalibrationAxis;
  readonly gyroYaw: DualSenseCalibrationAxis;
  readonly gyroRoll: DualSenseCalibrationAxis;
  readonly accelX: DualSenseCalibrationAxis;
  readonly accelY: DualSenseCalibrationAxis;
  readonly accelZ: DualSenseCalibrationAxis;
}

export interface DualSenseBluetoothAddress {
  readonly controllerMac: string;
  readonly hostMac: string;
}

export interface DualSensePairingSlot {
  readonly slotIndex: number;
  readonly slotId: number;
  readonly hostMac: string;
  readonly isActiveHost: boolean;
}

export type DualSenseNvsStatus = "locked" | "unlocked" | "reboot_required" | "unknown";

export interface DualSenseColorInfo {
  readonly code: string;
  readonly name: string;
}

export interface DualSenseExtInfo {
  readonly mainFwVersionHex: string;
  readonly controllerMac: string;
  readonly rawBytesHex: string;
}

export interface DualSenseDeviceIdentity {
  readonly firmware: DualSenseFirmwareInfo | null;
  readonly bluetooth: DualSenseBluetoothAddress | null;
  readonly pairingSlots: readonly DualSensePairingSlot[];
  readonly extInfo: DualSenseExtInfo | null;
  readonly calibration: DualSenseCalibrationData | null;
  readonly serialNumber: string | null;
  readonly color: DualSenseColorInfo | null;
  readonly batteryMillivolts: number | null;
  readonly nvsStatus: DualSenseNvsStatus;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function readInt16Le(buf: Uint8Array, offset: number): number {
  const lo = buf[offset] ?? 0;
  const hi = buf[offset + 1] ?? 0;
  const val = lo | (hi << 8);
  return val >= 0x8000 ? val - 0x10000 : val;
}

function readUint16Le(buf: Uint8Array, offset: number): number {
  const lo = buf[offset] ?? 0;
  const hi = buf[offset + 1] ?? 0;
  return (lo | (hi << 8)) >>> 0;
}

function readUint32Le(buf: Uint8Array, offset: number): number {
  const b0 = buf[offset] ?? 0;
  const b1 = buf[offset + 1] ?? 0;
  const b2 = buf[offset + 2] ?? 0;
  const b3 = buf[offset + 3] ?? 0;
  return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
}

function normalizeStick(raw: number): number {
  return Number(((clampInt(raw, 0, 255) - 128) / 128).toFixed(3));
}

function decodeAscii(buf: Uint8Array, start: number, end: number): string {
  let s = "";
  for (let i = start; i < end && i < buf.byteLength; i++) {
    const ch = buf[i] ?? 0;
    if (ch === 0) break;
    if (ch >= 0x20 && ch <= 0x7e) {
      s += String.fromCharCode(ch);
    }
  }
  return s.trim();
}

function featureOffset(
  buf: Uint8Array,
  expectedReportId: number,
  expectedWithoutIdLength: number,
): number {
  if (buf.byteLength > expectedWithoutIdLength && buf[0] === expectedReportId) {
    return 1;
  }
  return 0;
}

export function decodeBdmRevision(hardwareInfo: number): DualSenseBdmRevision {
  const boardGen = (hardwareInfo >>> 8) & 0xff;
  switch (boardGen) {
    case 0x03:
      return "BDM-010";
    case 0x04:
      return "BDM-020";
    case 0x05:
      return "BDM-030";
    case 0x06:
      return "BDM-040";
    case 0x07:
    case 0x08:
      return "BDM-050";
    case 0x09:
      return "BDM-060R";
    case 0x11:
      return "BDM-060M";
    case 0x13:
      return "BDM-060X";
    default:
      return "unknown";
  }
}

const DUALSENSE_COLOR_NAMES: Readonly<Record<string, string>> = {
  "00": "Classic White",
  "01": "Midnight Black",
  "02": "Cosmic Red",
  "03": "Nova Pink",
  "04": "Galactic Purple",
  "05": "Starlight Blue",
  "06": "Grey Camouflage",
  "07": "Volcanic Red",
  "08": "Sterling Silver",
  "09": "Cobalt Blue",
  "10": "Chroma Teal",
  "11": "Chroma Indigo",
  "12": "Chroma Pearl",
  "13": "HyperPop Techno Red",
  "14": "HyperPop Remix Green",
  "15": "HyperPop Rhythm Blue",
  "30": "30th Anniversary Limited",
  Z1: "God of War Ragnarok",
  Z2: "Spider-Man 2",
  Z3: "Astro Bot",
  Z4: "Fortnite",
  Z6: "The Last of Us",
  ZA: "God of War 20th Anniversary",
  ZB: "Icon Blue Limited Edition",
  ZC: "Ghost of Yotei Limited Edition",
  ZD: "Marathon Limited Edition",
  ZE: "Genshin Impact Limited Edition",
  ZF: "007 First Light Limited Edition",
};

export function encodeAdaptiveTriggerBlock(config: DualSenseAdaptiveTriggerConfig): Uint8Array {
  const out = new Uint8Array(11);
  if (config.mode === "off") {
    out[0] = 0x05;
    return out;
  }

  if (config.mode === "feedback") {
    const strength = clampInt(config.strength, 0, 8);
    if (strength === 0) {
      out[0] = 0x05;
      return out;
    }
    const startZone = clampInt(config.startPosition, 0, 9);
    const activeZones = (0x03ff << startZone) & 0x03ff;
    let forceZones = 0;
    const forceVal = (strength - 1) & 0x07;
    for (let i = startZone; i <= 9; i++) {
      forceZones = (forceZones | (forceVal << (3 * i))) >>> 0;
    }
    out[0] = 0x21;
    out[1] = activeZones & 0xff;
    out[2] = (activeZones >> 8) & 0x03;
    out[3] = forceZones & 0xff;
    out[4] = (forceZones >>> 8) & 0xff;
    out[5] = (forceZones >>> 16) & 0xff;
    out[6] = (forceZones >>> 24) & 0xff;
    return out;
  }

  if (config.mode === "weapon") {
    const start = clampInt(config.startPosition, 2, 7);
    const end = clampInt(config.endPosition, start + 1, 8);
    const strength = clampInt(config.strength, 0, 8);
    if (strength === 0) {
      out[0] = 0x05;
      return out;
    }
    const zones = ((1 << start) | (1 << end)) & 0x03ff;
    out[0] = 0x25;
    out[1] = zones & 0xff;
    out[2] = (zones >> 8) & 0x03;
    out[3] = (strength - 1) & 0x07;
    return out;
  }

  if (config.mode === "vibration") {
    const amp = clampInt(config.amplitude, 0, 8);
    const freq = clampInt(config.frequencyHz, 0, 255);
    if (amp === 0 || freq === 0) {
      out[0] = 0x05;
      return out;
    }
    const startZone = clampInt(config.startPosition, 0, 9);
    const activeZones = (0x03ff << startZone) & 0x03ff;
    let forceZones = 0;
    const forceVal = (amp - 1) & 0x07;
    for (let i = startZone; i <= 9; i++) {
      forceZones = (forceZones | (forceVal << (3 * i))) >>> 0;
    }
    out[0] = 0x26;
    out[1] = activeZones & 0xff;
    out[2] = (activeZones >> 8) & 0x03;
    out[3] = forceZones & 0xff;
    out[4] = (forceZones >>> 8) & 0xff;
    out[5] = (forceZones >>> 16) & 0xff;
    out[6] = (forceZones >>> 24) & 0xff;
    out[9] = freq;
    return out;
  }

  if (config.mode === "bow") {
    const start = clampInt(config.startPosition, 0, 7);
    const end = clampInt(config.endPosition, start + 1, 8);
    const strength = clampInt(config.strength, 1, 8);
    const snap = clampInt(config.snapForce, 1, 8);
    const zones = ((1 << start) | (1 << end)) & 0x03ff;
    out[0] = 0x22;
    out[1] = zones & 0xff;
    out[2] = (zones >> 8) & 0x03;
    out[3] = ((strength - 1) & 0x07) | (((snap - 1) & 0x07) << 3);
    return out;
  }

  if (config.mode === "galloping") {
    const start = clampInt(config.startPosition, 0, 8);
    const end = clampInt(config.endPosition, start + 1, 9);
    const first = clampInt(config.firstFoot, 0, 6);
    const second = clampInt(config.secondFoot, first + 1, 7);
    const freq = clampInt(config.frequencyHz, 1, 255);
    const zones = ((1 << start) | (1 << end)) & 0x03ff;
    out[0] = 0x23;
    out[1] = zones & 0xff;
    out[2] = (zones >> 8) & 0x03;
    out[3] = (second & 0x07) | ((first & 0x07) << 3);
    out[4] = freq;
    return out;
  }

  if (config.mode === "slope_feedback") {
    const start = clampInt(config.startPosition, 0, 8);
    const end = clampInt(config.endPosition, start + 1, 9);
    const startS = clampInt(config.startStrength, 1, 8);
    const endS = clampInt(config.endStrength, 1, 8);
    const span = Math.max(1, end - start);
    let activeZones = 0;
    let forceZones = 0;
    for (let i = start; i <= end; i++) {
      activeZones |= 1 << i;
      const t = (i - start) / span;
      const strength = Math.round(startS + (endS - startS) * t);
      const val = (clampInt(strength, 1, 8) - 1) & 0x07;
      forceZones = (forceZones | (val << (3 * i))) >>> 0;
    }
    out[0] = 0x21;
    out[1] = activeZones & 0xff;
    out[2] = (activeZones >> 8) & 0x03;
    out[3] = forceZones & 0xff;
    out[4] = (forceZones >>> 8) & 0xff;
    out[5] = (forceZones >>> 16) & 0xff;
    out[6] = (forceZones >>> 24) & 0xff;
    return out;
  }

  if (config.mode === "raw") {
    const tokens = config.rawHex
      .trim()
      .split(/[\s,;:-]+/)
      .filter((tok) => tok.length > 0)
      .slice(0, 11);
    if (tokens.length === 0) {
      out[0] = 0x05;
      return out;
    }
    let anyValid = false;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i] ?? "";
      const parsed = Number.parseInt(token, 16);
      if (
        /^[0-9a-fA-F]{1,2}$/.test(token) &&
        Number.isFinite(parsed) &&
        parsed >= 0 &&
        parsed <= 255
      ) {
        out[i] = parsed & 0xff;
        anyValid = true;
      }
    }
    if (!anyValid) {
      out[0] = 0x05;
    }
    return out;
  }

  // machine (0x27)
  const start = clampInt(config.startPosition, 1, 8);
  const end = clampInt(config.endPosition, start + 1, 9);
  const ampA = clampInt(config.strengthA, 0, 7);
  const ampB = clampInt(config.strengthB, 0, 7);
  const freq = clampInt(config.frequencyHz, 1, 255);
  const period = clampInt(config.periodTenths, 1, 255);
  const zones = ((1 << start) | (1 << end)) & 0x03ff;
  out[0] = 0x27;
  out[1] = zones & 0xff;
  out[2] = (zones >> 8) & 0x03;
  out[3] = (ampA & 0x07) | ((ampB & 0x07) << 3);
  out[4] = freq;
  out[5] = period;
  return out;
}

const MUTE_LED_CODE: Record<DualSenseMuteLedMode, number> = {
  off: 0x00,
  solid: 0x01,
  pulse: 0x02,
};

const AUDIO_ROUTE_BITS: Record<DualSenseAudioRoute, number> = {
  headphone: 0x00,
  headphone_mono: 0x01,
  split_hp_spk: 0x02,
  speaker_only: 0x03,
};

export function buildDualSenseCommon47(state: DualSenseOutputState): Uint8Array {
  const out = new Uint8Array(47);
  const rumbleR = clampInt(state.rumbleRight, 0, 255);
  const rumbleL = clampInt(state.rumbleLeft, 0, 255);
  const enableRumbleEmulation =
    state.hapticsMode === "rumble" ||
    (state.hapticsMode === "auto" && (rumbleL > 0 || rumbleR > 0));

  // valid_flag0: enable triggers + audio always; set bits 0..1 (COMPATIBLE_VIBRATION | HAPTICS_SELECT)
  // ONLY while rumble motors are active so USB Ch 2-3 Voice-Coil HD Haptics stay unmuted at rest.
  out[0] = (enableRumbleEmulation ? 0x03 : 0x00) | 0xfc;
  // valid_flag1: MuteLED | PowerSave | LightbarRGB | [ReleaseLEDs] | PlayerLEDs | HapticLPF | Attenuation | AudioCtrl2
  out[1] = 0x01 | 0x02 | 0x04 | (state.releaseLeds ? 0x08 : 0x00) | 0x10 | 0x20 | 0x40 | 0x80;

  out[2] = rumbleR;
  out[3] = rumbleL;

  out[4] = clampInt(state.headphoneVolume, 0, 0x7f);
  out[5] = clampInt(state.speakerVolume, 0, 0x64);
  out[6] = clampInt(state.micVolume, 0, 0x40);

  out[7] = (AUDIO_ROUTE_BITS[state.audioRoute] << 4) | 0x01; // force internal/headset mic auto + output route
  out[8] = MUTE_LED_CODE[state.muteLed];
  out[9] =
    (state.muteMicInput ? 0x10 : 0) |
    (state.muteSpeaker ? 0x20 : 0) |
    (state.muteHeadphone ? 0x40 : 0);

  out.set(encodeAdaptiveTriggerBlock(state.rightTrigger), 10);
  out.set(encodeAdaptiveTriggerBlock(state.leftTrigger), 21);

  out[36] =
    (clampInt(state.rumbleAttenuation, 0, 7) & 0x07) |
    ((clampInt(state.triggerAttenuation, 0, 7) & 0x07) << 4);
  out[37] = clampInt(state.speakerPreampGain, 0, 7) & 0x07;
  out[38] = 0x01 | 0x02 | 0x04; // LED brightness + lightbar setup + compatible vibration v2
  out[39] = state.hapticLowPassFilter ? 0x01 : 0x00;

  out[41] = 0x02; // LIGHTBAR_SETUP_LIGHT_OUT (clears BT startup glow animation)
  out[42] = clampInt(state.lightbarBrightness, 0, 2);
  out[43] = (state.playerLeds & 0x1f) | (state.playerLedInstant ? 0x20 : 0x00);

  out[44] = clampInt(state.lightbar.r, 0, 255);
  out[45] = clampInt(state.lightbar.g, 0, 255);
  out[46] = clampInt(state.lightbar.b, 0, 255);

  return out;
}

export function encodeDualSenseUsbOutput0x02(state: DualSenseOutputState): Uint8Array {
  return buildDualSenseCommon47(state);
}

export function encodeDualSenseBtOutput0x31(
  state: DualSenseOutputState,
  seqNum: number,
): Uint8Array {
  const out = new Uint8Array(77);
  out[0] = (seqNum & 0x0f) << 4;
  out[1] = 0x10; // DS_OUTPUT_TAG
  out.set(buildDualSenseCommon47(state), 2);
  const crc = computeSeededCrc32Ieee([0xa2, 0x31], out.subarray(0, 73));
  out[73] = crc & 0xff;
  out[74] = (crc >>> 8) & 0xff;
  out[75] = (crc >>> 16) & 0xff;
  out[76] = (crc >>> 24) & 0xff;
  return out;
}

/**
 * Encodes Bluetooth Power-Off Feature 0x08 (46-byte WebHID payload, CRC-32 seeded with 0x53, 0x08).
 */
export function encodeDualSenseBtPowerOff0x08(): Uint8Array {
  const out = new Uint8Array(46);
  out[0] = 0x02;
  const crc = computeSeededCrc32Ieee([0x53, 0x08], out.subarray(0, 42));
  out[42] = crc & 0xff;
  out[43] = (crc >>> 8) & 0xff;
  out[44] = (crc >>> 16) & 0xff;
  out[45] = (crc >>> 24) & 0xff;
  return out;
}

/**
 * Encodes Bluetooth 141-byte Audio/Haptics state control report 0x32 (CRC-32 seeded with 0xA2, 0x32).
 */
export function encodeDualSenseBtHapticState0x32(
  state: DualSenseOutputState,
  seqNum: number,
): Uint8Array {
  const out = new Uint8Array(141);
  out[0] = (seqNum & 0x0f) << 4;
  out[1] = 0x90;
  out[2] = 0x3f;
  out.set(buildDualSenseCommon47({ ...state, hapticsMode: "audio_voice_coil" }), 3);
  const crc = computeSeededCrc32Ieee([0xa2, 0x32], out.subarray(0, 137));
  out[137] = crc & 0xff;
  out[138] = (crc >>> 8) & 0xff;
  out[139] = (crc >>> 16) & 0xff;
  out[140] = (crc >>> 24) & 0xff;
  return out;
}

const DPAD_MAP: readonly DualSenseDpadDirection[] = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
  "neutral",
];

function decodeTouchPoint(buf: Uint8Array, offset: number): DualSenseTouchPoint {
  const b0 = buf[offset] ?? 0x80;
  const b1 = buf[offset + 1] ?? 0;
  const b2 = buf[offset + 2] ?? 0;
  const b3 = buf[offset + 3] ?? 0;
  return {
    active: (b0 & 0x80) === 0,
    trackingId: b0 & 0x7f,
    x: b1 | ((b2 & 0x0f) << 8),
    y: (b3 << 4) | (b2 >> 4),
  };
}

function decodeChargingState(nibble: number): DualSenseChargingState {
  switch (nibble) {
    case 0x00:
      return "discharging";
    case 0x01:
      return "charging";
    case 0x02:
      return "full";
    case 0x0a:
      return "voltage_error";
    case 0x0b:
      return "temp_error";
    case 0x0f:
      return "not_charging";
    default:
      return "unknown";
  }
}

export function parseDualSenseInputReport(
  reportId: number,
  data: Uint8Array,
): DualSenseInputTelemetry {
  // Bluetooth minimal 9-byte report 0x01 before Feature 0x05 read
  if (reportId === 0x01 && data.byteLength < 40) {
    const lx = data[0] ?? 128;
    const ly = data[1] ?? 128;
    const rx = data[2] ?? 128;
    const ry = data[3] ?? 128;
    const b0 = data[4] ?? 0x08;
    const b1 = data[5] ?? 0x00;
    const b2 = data[6] ?? 0x00;
    return {
      transportMode: "bluetooth",
      minimalReportOnly: true,
      leftStick: { rawX: lx, rawY: ly, x: normalizeStick(lx), y: normalizeStick(ly) },
      rightStick: { rawX: rx, rawY: ry, x: normalizeStick(rx), y: normalizeStick(ry) },
      l2Analog: data[7] ?? 0,
      r2Analog: data[8] ?? 0,
      sequenceNumber: 0,
      dpad: DPAD_MAP[b0 & 0x0f] ?? "neutral",
      buttons: {
        square: (b0 & 0x10) !== 0,
        cross: (b0 & 0x20) !== 0,
        circle: (b0 & 0x40) !== 0,
        triangle: (b0 & 0x80) !== 0,
        l1: (b1 & 0x01) !== 0,
        r1: (b1 & 0x02) !== 0,
        l2: (b1 & 0x04) !== 0,
        r2: (b1 & 0x08) !== 0,
        create: (b1 & 0x10) !== 0,
        options: (b1 & 0x20) !== 0,
        l3: (b1 & 0x40) !== 0,
        r3: (b1 & 0x80) !== 0,
        ps: (b2 & 0x01) !== 0,
        touchpad: (b2 & 0x02) !== 0,
        mute: false,
      },
      gyro: { x: 0, y: 0, z: 0 },
      accel: { x: 0, y: 0, z: 0 },
      sensorTimestampRaw: 0,
      touchPoints: [
        { active: false, trackingId: 0, x: 0, y: 0 },
        { active: false, trackingId: 0, x: 0, y: 0 },
      ],
      triggerFeedback: { rightState: 0, rightStop: 0, leftState: 0, leftStop: 0 },
      batteryPercent: 0,
      chargingState: "unknown",
      isCharging: false,
      headphonesConnected: false,
      micPlugged: false,
      micMutedHw: false,
      usbDataConnected: false,
      crcValid: null,
    };
  }

  const isBt = reportId === 0x31;
  const off = isBt ? 1 : 0;
  let crcValid: boolean | null = null;
  if (isBt && data.byteLength >= 77) {
    const expected = computeSeededCrc32Ieee([0xa1, 0x31], data.subarray(0, 73));
    crcValid = readUint32Le(data, 73) === expected;
  }

  const lx = data[off + 0] ?? 128;
  const ly = data[off + 1] ?? 128;
  const rx = data[off + 2] ?? 128;
  const ry = data[off + 3] ?? 128;
  const l2Analog = data[off + 4] ?? 0;
  const r2Analog = data[off + 5] ?? 0;
  const sequenceNumber = data[off + 6] ?? 0;
  const b0 = data[off + 7] ?? 0x08;
  const b1 = data[off + 8] ?? 0;
  const b2 = data[off + 9] ?? 0;

  const atRight = data[off + 41] ?? 0;
  const atLeft = data[off + 42] ?? 0;
  const status0 = data[off + 52] ?? 0;
  const status1 = data[off + 53] ?? 0;

  const batRaw = status0 & 0x0f;
  const chargeNibble = (status0 >> 4) & 0x0f;
  const chargingState = decodeChargingState(chargeNibble);
  const batteryPercent = chargingState === "full" ? 100 : Math.min(batRaw * 10 + 5, 100);

  return {
    transportMode: isBt ? "bluetooth" : "usb",
    minimalReportOnly: false,
    leftStick: { rawX: lx, rawY: ly, x: normalizeStick(lx), y: normalizeStick(ly) },
    rightStick: { rawX: rx, rawY: ry, x: normalizeStick(rx), y: normalizeStick(ry) },
    l2Analog,
    r2Analog,
    sequenceNumber,
    dpad: DPAD_MAP[b0 & 0x0f] ?? "neutral",
    buttons: {
      square: (b0 & 0x10) !== 0,
      cross: (b0 & 0x20) !== 0,
      circle: (b0 & 0x40) !== 0,
      triangle: (b0 & 0x80) !== 0,
      l1: (b1 & 0x01) !== 0,
      r1: (b1 & 0x02) !== 0,
      l2: (b1 & 0x04) !== 0,
      r2: (b1 & 0x08) !== 0,
      create: (b1 & 0x10) !== 0,
      options: (b1 & 0x20) !== 0,
      l3: (b1 & 0x40) !== 0,
      r3: (b1 & 0x80) !== 0,
      ps: (b2 & 0x01) !== 0,
      touchpad: (b2 & 0x02) !== 0,
      mute: (b2 & 0x04) !== 0,
      fnLeft: (b2 & 0x10) !== 0,
      fnRight: (b2 & 0x20) !== 0,
      paddleLeft: (b2 & 0x40) !== 0,
      paddleRight: (b2 & 0x80) !== 0,
    },
    gyro: {
      x: readInt16Le(data, off + 15),
      y: readInt16Le(data, off + 17),
      z: readInt16Le(data, off + 19),
    },
    accel: {
      x: readInt16Le(data, off + 21),
      y: readInt16Le(data, off + 23),
      z: readInt16Le(data, off + 25),
    },
    sensorTimestampRaw: readUint32Le(data, off + 27),
    touchPoints: [decodeTouchPoint(data, off + 32), decodeTouchPoint(data, off + 36)],
    triggerFeedback: {
      rightState: (atRight >> 4) & 0x0f,
      rightStop: atRight & 0x0f,
      leftState: (atLeft >> 4) & 0x0f,
      leftStop: atLeft & 0x0f,
    },
    batteryPercent,
    chargingState,
    isCharging: chargingState === "charging" || chargingState === "full",
    headphonesConnected: (status1 & 0x01) !== 0,
    micPlugged: (status1 & 0x02) !== 0,
    micMutedHw: (status1 & 0x04) !== 0,
    usbDataConnected: (status1 & 0x08) !== 0,
    crcValid,
    activeEdgeProfile: data.byteLength > off + 47 ? (data[off + 47] ?? 0) & 0x03 : null,
  };
}

export function applyDualSenseImuCalibration(
  telemetry: DualSenseInputTelemetry,
  calibration: DualSenseCalibrationData | null,
): DualSenseCalibratedImu {
  const gxRaw = telemetry.gyro.x;
  const gyRaw = telemetry.gyro.y;
  const gzRaw = telemetry.gyro.z;
  const axRaw = telemetry.accel.x;
  const ayRaw = telemetry.accel.y;
  const azRaw = telemetry.accel.z;

  let gx: number;
  let gy: number;
  let gz: number;
  let ax: number;
  let ay: number;
  let az: number;

  if (calibration?.valid) {
    gx = ((gxRaw - calibration.gyroPitch.bias) * calibration.gyroPitch.sensitivity) / 1024;
    gy = ((gyRaw - calibration.gyroYaw.bias) * calibration.gyroYaw.sensitivity) / 1024;
    gz = ((gzRaw - calibration.gyroRoll.bias) * calibration.gyroRoll.sensitivity) / 1024;
    ax = ((axRaw - calibration.accelX.bias) * calibration.accelX.sensitivity) / 8192;
    ay = ((ayRaw - calibration.accelY.bias) * calibration.accelY.sensitivity) / 8192;
    az = ((azRaw - calibration.accelZ.bias) * calibration.accelZ.sensitivity) / 8192;
  } else {
    gx = gxRaw / 1024;
    gy = gyRaw / 1024;
    gz = gzRaw / 1024;
    ax = axRaw / 8192;
    ay = ayRaw / 8192;
    az = azRaw / 8192;
  }

  const tiltPitchDeg = (Math.atan2(-az, Math.hypot(ax, ay)) * 180) / Math.PI;
  const tiltRollDeg = (Math.atan2(ax, Math.hypot(ay, az)) * 180) / Math.PI;
  return {
    gyroDegPerSec: {
      x: Number(gx.toFixed(2)),
      y: Number(gy.toFixed(2)),
      z: Number(gz.toFixed(2)),
    },
    accelG: {
      x: Number(ax.toFixed(3)),
      y: Number(ay.toFixed(3)),
      z: Number(az.toFixed(3)),
    },
    tiltPitchDeg: Number(tiltPitchDeg.toFixed(1)),
    tiltRollDeg: Number(tiltRollDeg.toFixed(1)),
  };
}

export function parseDualSenseFirmware0x20(buf: Uint8Array): DualSenseFirmwareInfo {
  const off = featureOffset(buf, 0x20, 63);
  const buildDate = decodeAscii(buf, off + 0, off + 11);
  const buildTime = decodeAscii(buf, off + 11, off + 19);
  const fwType = readUint16Le(buf, off + 19);
  const swSeries = readUint16Le(buf, off + 21);
  const hardwareInfo = readUint32Le(buf, off + 23);
  const mainFw = readUint32Le(buf, off + 27);
  const updateVersion = readUint16Le(buf, off + 43);

  return {
    buildDate,
    buildTime,
    fwType,
    swSeries,
    hardwareInfoHex: `0x${hardwareInfo.toString(16).toUpperCase().padStart(8, "0")}`,
    bdmRevision: decodeBdmRevision(hardwareInfo),
    mainFwVersionHex: `0x${mainFw.toString(16).toUpperCase().padStart(8, "0")}`,
    updateVersionHex: `0x${updateVersion.toString(16).toUpperCase().padStart(4, "0")}`,
  };
}

export function parseDualSenseCalibration0x05(buf: Uint8Array): DualSenseCalibrationData {
  const off = featureOffset(buf, 0x05, 40);
  const pitchBias = readInt16Le(buf, off + 0);
  const yawBias = readInt16Le(buf, off + 2);
  const rollBias = readInt16Le(buf, off + 4);
  const pitchPlus = readInt16Le(buf, off + 6);
  const pitchMinus = readInt16Le(buf, off + 8);
  const yawPlus = readInt16Le(buf, off + 10);
  const yawMinus = readInt16Le(buf, off + 12);
  const rollPlus = readInt16Le(buf, off + 14);
  const rollMinus = readInt16Le(buf, off + 16);
  const gyroSpeedPlus = readInt16Le(buf, off + 18);
  const gyroSpeedMinus = readInt16Le(buf, off + 20);

  const axPlus = readInt16Le(buf, off + 22);
  const axMinus = readInt16Le(buf, off + 24);
  const ayPlus = readInt16Le(buf, off + 26);
  const ayMinus = readInt16Le(buf, off + 28);
  const azPlus = readInt16Le(buf, off + 30);
  const azMinus = readInt16Le(buf, off + 32);

  const speed2x = (gyroSpeedPlus + gyroSpeedMinus) * 1024;
  const gyroSens = (bias: number, plus: number, minus: number): number => {
    const denom = Math.abs(plus - bias) + Math.abs(minus - bias);
    return denom > 0 && speed2x > 0 ? speed2x / denom : 1;
  };
  const accelAxis = (plus: number, minus: number): DualSenseCalibrationAxis => {
    const range2g = plus - minus;
    const bias = Math.round(plus - range2g / 2);
    const sensitivity = range2g !== 0 ? (2 * 8192) / range2g : 1;
    return { bias, plus, minus, sensitivity };
  };

  const valid =
    speed2x > 0 && axPlus - axMinus !== 0 && ayPlus - ayMinus !== 0 && azPlus - azMinus !== 0;

  return {
    valid,
    gyroSpeedPlus,
    gyroSpeedMinus,
    gyroPitch: {
      bias: pitchBias,
      plus: pitchPlus,
      minus: pitchMinus,
      sensitivity: gyroSens(pitchBias, pitchPlus, pitchMinus),
    },
    gyroYaw: {
      bias: yawBias,
      plus: yawPlus,
      minus: yawMinus,
      sensitivity: gyroSens(yawBias, yawPlus, yawMinus),
    },
    gyroRoll: {
      bias: rollBias,
      plus: rollPlus,
      minus: rollMinus,
      sensitivity: gyroSens(rollBias, rollPlus, rollMinus),
    },
    accelX: accelAxis(axPlus, axMinus),
    accelY: accelAxis(ayPlus, ayMinus),
    accelZ: accelAxis(azPlus, azMinus),
  };
}

function formatMacReversed(buf: Uint8Array, start: number): string {
  const bytes: string[] = [];
  for (let i = 5; i >= 0; i--) {
    bytes.push((buf[start + i] ?? 0).toString(16).toUpperCase().padStart(2, "0"));
  }
  return bytes.join(":");
}

export function parseDualSenseMac0x09(buf: Uint8Array): DualSenseBluetoothAddress {
  const off = featureOffset(buf, 0x09, 19);
  return {
    controllerMac: formatMacReversed(buf, off + 0),
    hostMac: formatMacReversed(buf, off + 9),
  };
}

/**
 * Parses 2025/2026 Feature 0x0B (4-slot multi-host Bluetooth pairing table).
 * Wire layout: [0x0B, controllerMac[6], fwTag[3], slots[4 * 7B]].
 */
export function parseDualSensePairingSlots0x0B(
  buf: Uint8Array,
  activeHostMac?: string | null,
): readonly DualSensePairingSlot[] {
  const off = featureOffset(buf, 0x0b, 41);
  const firstEntryOffset = off + 9;
  const entryLength = 7;
  const slots: DualSensePairingSlot[] = [];
  for (let i = 0; i < 4; i++) {
    const pos = firstEntryOffset + i * entryLength;
    if (pos + entryLength > buf.byteLength) break;
    const slotId = buf[pos] ?? i;
    const hostMac = formatMacReversed(buf, pos + 1);
    const isEmpty = hostMac === "00:00:00:00:00:00";
    slots.push({
      slotIndex: i,
      slotId,
      hostMac: isEmpty ? "—" : hostMac,
      isActiveHost: !isEmpty && Boolean(activeHostMac && hostMac === activeHostMac),
    });
  }
  return slots;
}

export function parseDualSenseExtInfo0x22(buf: Uint8Array): DualSenseExtInfo {
  const off = featureOffset(buf, 0x22, 63);
  const mainFw = readUint32Le(buf, off + 6);
  const controllerMac = formatMacReversed(buf, off + 16);
  const rawBytesHex = [...buf.subarray(off, Math.min(buf.byteLength, off + 24))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
  return {
    mainFwVersionHex: `0x${mainFw.toString(16).toUpperCase().padStart(8, "0")}`,
    controllerMac,
    rawBytesHex,
  };
}

export function parseDualSenseNvsStatus0x81(buf: Uint8Array): DualSenseNvsStatus {
  const off = featureOffset(buf, 0x81, 63);
  const devId = buf[off + 0] ?? 0;
  const actId = buf[off + 1] ?? 0;
  const status = buf[off + 2] ?? 0;
  const val = buf[off + 3] ?? 0;
  if (devId === 0x03 && actId === 0x03 && status === 0x02) {
    if (val === 0x01) return "locked";
    if (val === 0x00) return "unlocked";
  }
  if (devId === 0x15 && actId === 0x01 && status === 0x01 && val === 0x00) {
    return "reboot_required";
  }
  return "unknown";
}

export function parseDualSenseSerialAndColor0x81(buf: Uint8Array): {
  readonly serialNumber: string | null;
  readonly color: DualSenseColorInfo | null;
} {
  const off = featureOffset(buf, 0x81, 63);
  const devId = buf[off + 0] ?? 0;
  const actId = buf[off + 1] ?? 0;
  if (devId !== 0x01 || actId !== 0x13) {
    return { serialNumber: null, color: null };
  }
  const serial = decodeAscii(buf, off + 3, off + 35);
  if (serial.length < 6) {
    return { serialNumber: serial || null, color: null };
  }
  const code = serial.slice(4, 6);
  return {
    serialNumber: serial,
    color: {
      code,
      name: DUALSENSE_COLOR_NAMES[code] ?? `Revision ${code}`,
    },
  };
}

export function parseDualSenseBatteryMv0x81(buf: Uint8Array): number | null {
  const off = featureOffset(buf, 0x81, 63);
  const devId = buf[off + 0] ?? 0;
  const actId = buf[off + 1] ?? 0;
  if (devId !== 0x04 || actId !== 0x03) {
    return null;
  }
  return readUint16Le(buf, off + 3);
}

export interface AdaptiveTriggerCurvePoint {
  readonly pos: number; // 0..9
  readonly force: number; // 0..8
}

function sampleRawTriggerZoneForce(encoded: Uint8Array, pos: number): number {
  const opcode = encoded[0] ?? 0x05;
  if (opcode === 0x05 || opcode === 0x00) return 0;
  const zoneMask = ((encoded[1] ?? 0) | (((encoded[2] ?? 0) & 0x03) << 8)) & 0x03ff;

  if (opcode === 0x21 || opcode === 0x26) {
    if ((zoneMask & (1 << pos)) === 0) return 0;
    const packedForces =
      ((encoded[3] ?? 0) |
        ((encoded[4] ?? 0) << 8) |
        ((encoded[5] ?? 0) << 16) |
        ((encoded[6] ?? 0) << 24)) >>>
      0;
    const zoneForce = ((packedForces >>> (3 * pos)) & 0x07) + 1;
    return opcode === 0x26 && pos % 2 === 1 ? Math.max(1, Math.round(zoneForce * 0.65)) : zoneForce;
  }

  // Find [start..end] span from 2-bit zoneMask (used by 0x22 bow, 0x23 galloping, 0x25 weapon, 0x27 machine)
  let start = -1;
  let end = -1;
  for (let i = 0; i < 10; i++) {
    if ((zoneMask & (1 << i)) !== 0) {
      if (start === -1) start = i;
      end = i;
    }
  }

  if (opcode === 0x25) {
    const s = start >= 0 ? start : 2;
    const e = end > s ? end : Math.min(9, s + 3);
    const strength = ((encoded[3] ?? 0) & 0x07) + 1;
    if (pos === s || pos === s + 1) return strength;
    if (pos > s + 1 && pos < e) return Math.max(1, strength - 2);
    return 0;
  }

  if (opcode === 0x22) {
    const s = start >= 0 ? start : 1;
    const e = end > s ? end : Math.min(9, s + 5);
    if (pos < s || pos > e) return 0;
    const strength = ((encoded[3] ?? 0) & 0x07) + 1;
    const snap = (((encoded[3] ?? 0) >>> 3) & 0x07) + 1;
    const t = (pos - s) / Math.max(1, e - s);
    return clampInt(Math.round(strength * (0.5 + 0.5 * t) + snap * 0.25), 1, 8);
  }

  if (opcode === 0x27) {
    const s = start >= 0 ? start : 1;
    const e = end > s ? end : Math.min(9, s + 6);
    if (pos < s || pos > e) return 0;
    const ampA = clampInt(((encoded[3] ?? 0) & 0x07) + 1, 1, 8);
    const ampB = clampInt((((encoded[3] ?? 0) >>> 3) & 0x07) + 1, 1, 8);
    return pos % 2 === 0 ? ampA : ampB;
  }

  if (opcode === 0x23) {
    const s = start >= 0 ? start : 1;
    const e = end > s ? end : Math.min(9, s + 6);
    if (pos < s || pos > e) return 0;
    const secondFoot = (encoded[3] ?? 0) & 0x07;
    const firstFoot = ((encoded[3] ?? 0) >>> 3) & 0x07;
    return pos === firstFoot || pos === secondFoot ? 7 : 3;
  }

  // Legacy 0x01 / 0x02 / 0x06 or custom vendor opcode
  const legacyStart = clampInt(encoded[1] ?? 0, 0, 9);
  if (pos < legacyStart) return 0;
  return clampInt(((encoded[2] ?? encoded[3] ?? 3) & 0x07) + 1, 1, 8);
}

export function sampleAdaptiveTriggerCurve(
  config: DualSenseAdaptiveTriggerConfig,
): readonly AdaptiveTriggerCurvePoint[] {
  const rawEncoded = config.mode === "raw" ? encodeAdaptiveTriggerBlock(config) : null;
  const points: AdaptiveTriggerCurvePoint[] = [];
  for (let pos = 0; pos < 10; pos++) {
    let force = 0;
    if (config.mode === "feedback") {
      if (pos >= config.startPosition) force = clampInt(config.strength, 0, 8);
    } else if (config.mode === "slope_feedback") {
      if (pos >= config.startPosition && pos <= config.endPosition) {
        const span = Math.max(1, config.endPosition - config.startPosition);
        const t = (pos - config.startPosition) / span;
        force = clampInt(
          Math.round(config.startStrength + (config.endStrength - config.startStrength) * t),
          1,
          8,
        );
      } else if (pos > config.endPosition) {
        force = clampInt(config.endStrength, 1, 8);
      }
    } else if (config.mode === "weapon") {
      if (pos === config.startPosition || pos === config.startPosition + 1) {
        force = clampInt(config.strength, 0, 8);
      } else if (pos > config.startPosition + 1 && pos < config.endPosition) {
        force = Math.max(1, clampInt(config.strength, 0, 8) - 2);
      }
    } else if (config.mode === "vibration") {
      if (pos >= config.startPosition) {
        const osc = pos % 2 === 0 ? 1 : 0.65;
        force = clampInt(Math.round(config.amplitude * osc), 0, 8);
      }
    } else if (config.mode === "bow") {
      if (pos >= config.startPosition && pos <= config.endPosition) {
        const span = Math.max(1, config.endPosition - config.startPosition);
        const t = (pos - config.startPosition) / span;
        force = clampInt(
          Math.round(config.strength * (0.5 + 0.5 * t) + config.snapForce * 0.25),
          1,
          8,
        );
      }
    } else if (config.mode === "galloping") {
      if (pos >= config.startPosition && pos <= config.endPosition) {
        force = pos === config.firstFoot || pos === config.secondFoot ? 7 : 3;
      }
    } else if (config.mode === "machine") {
      if (pos >= config.startPosition && pos <= config.endPosition) {
        force = pos % 2 === 0 ? clampInt(config.strengthA, 1, 8) : clampInt(config.strengthB, 1, 8);
      }
    } else if (config.mode === "raw" && rawEncoded) {
      force = sampleRawTriggerZoneForce(rawEncoded, pos);
    }
    points.push({ pos, force });
  }
  return points;
}

export function decodeTriggerFeedbackStatus(
  stateNibble: number,
  stopNibble: number,
): {
  readonly phase: "idle" | "active" | "engaged" | "vibration";
  readonly stopZone: number;
} {
  const stopZone = clampInt(stopNibble, 0, 15);
  if (stateNibble === 0) return { phase: "idle", stopZone };
  if (stateNibble === 1) return { phase: "active", stopZone };
  if (stateNibble === 2) return { phase: "engaged", stopZone };
  return { phase: "vibration", stopZone };
}

export interface DualSenseTriggerPreset {
  readonly id: string;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly category: "shooter" | "racing" | "action" | "utility";
  readonly left: DualSenseAdaptiveTriggerConfig;
  readonly right: DualSenseAdaptiveTriggerConfig;
}

export const DUALSENSE_TRIGGER_PRESETS: readonly DualSenseTriggerPreset[] = [
  {
    id: "off",
    nameTr: "Sıfırla (0x05 Off)",
    nameEn: "Reset Off (0x05)",
    category: "utility",
    left: { mode: "off" },
    right: { mode: "off" },
  },
  {
    id: "fps_sniper",
    nameTr: "FPS Keskin Nişancı",
    nameEn: "FPS Sniper Wall",
    category: "shooter",
    left: { mode: "feedback", startPosition: 2, strength: 5 },
    right: { mode: "weapon", startPosition: 3, endPosition: 6, strength: 8 },
  },
  {
    id: "fps_shotgun",
    nameTr: "Pompalı Tetik Çift Kademe",
    nameEn: "Heavy Shotgun Breakpoint",
    category: "shooter",
    left: {
      mode: "slope_feedback",
      startPosition: 1,
      endPosition: 6,
      startStrength: 2,
      endStrength: 7,
    },
    right: { mode: "weapon", startPosition: 2, endPosition: 5, strength: 8 },
  },
  {
    id: "machine_gun",
    nameTr: "Otomatik Makine (Geri Tepme)",
    nameEn: "LMG Machine Vibration",
    category: "shooter",
    left: { mode: "feedback", startPosition: 2, strength: 4 },
    right: {
      mode: "machine",
      startPosition: 2,
      endPosition: 8,
      strengthA: 4,
      strengthB: 7,
      frequencyHz: 42,
      periodTenths: 5,
    },
  },
  {
    id: "archery_bow",
    nameTr: "Yay Germe (Bow Snapback)",
    nameEn: "Archery Bow Snapback",
    category: "action",
    left: { mode: "bow", startPosition: 1, endPosition: 7, strength: 6, snapForce: 7 },
    right: { mode: "bow", startPosition: 1, endPosition: 7, strength: 6, snapForce: 7 },
  },
  {
    id: "racing_abs_throttle",
    nameTr: "Yarış ABS Fren + Gaz Pedalı",
    nameEn: "Racing ABS Brake + Progressive Gas",
    category: "racing",
    left: { mode: "vibration", startPosition: 3, amplitude: 7, frequencyHz: 35 },
    right: {
      mode: "slope_feedback",
      startPosition: 1,
      endPosition: 8,
      startStrength: 2,
      endStrength: 6,
    },
  },
  {
    id: "racing_gear_gallop",
    nameTr: "Çift Debriyaj / Dörtnal Vites",
    nameEn: "Dual-Stage Gear Gallop",
    category: "racing",
    left: {
      mode: "galloping",
      startPosition: 1,
      endPosition: 8,
      firstFoot: 2,
      secondFoot: 6,
      frequencyHz: 24,
    },
    right: { mode: "feedback", startPosition: 2, strength: 5 },
  },
  {
    id: "soft_click",
    nameTr: "Hızlı Hair-Trigger Klik",
    nameEn: "Competitive Hair-Trigger",
    category: "shooter",
    left: { mode: "weapon", startPosition: 2, endPosition: 3, strength: 6 },
    right: { mode: "weapon", startPosition: 2, endPosition: 3, strength: 6 },
  },
];

export function serializeTriggerProfileJson(
  name: string,
  left: DualSenseAdaptiveTriggerConfig,
  right: DualSenseAdaptiveTriggerConfig,
): string {
  return JSON.stringify(
    {
      schema: "webgg.dualsense.triggers.v1",
      name: name.trim() || "Custom Trigger Profile",
      leftTrigger: left,
      rightTrigger: right,
    },
    null,
    2,
  );
}

const VALID_TRIGGER_MODES = new Set<DualSenseAdaptiveTriggerConfig["mode"]>([
  "off",
  "feedback",
  "weapon",
  "vibration",
  "bow",
  "galloping",
  "machine",
  "slope_feedback",
  "raw",
]);

function sanitizeTriggerConfig(raw: unknown): DualSenseAdaptiveTriggerConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode;
  if (
    typeof mode !== "string" ||
    !VALID_TRIGGER_MODES.has(mode as DualSenseAdaptiveTriggerConfig["mode"])
  ) {
    return null;
  }
  const num = (k: string, min: number, max: number, def: number): number =>
    clampInt(typeof obj[k] === "number" ? obj[k] : def, min, max);
  switch (mode) {
    case "off":
      return { mode: "off" };
    case "feedback":
      return {
        mode: "feedback",
        startPosition: num("startPosition", 0, 9, 2),
        strength: num("strength", 0, 8, 6),
      };
    case "weapon": {
      const start = num("startPosition", 2, 7, 2);
      return {
        mode: "weapon",
        startPosition: start,
        endPosition: num("endPosition", start + 1, 8, Math.max(start + 1, 6)),
        strength: num("strength", 0, 8, 7),
      };
    }
    case "vibration":
      return {
        mode: "vibration",
        startPosition: num("startPosition", 0, 9, 2),
        amplitude: num("amplitude", 0, 8, 6),
        frequencyHz: num("frequencyHz", 0, 255, 40),
      };
    case "bow": {
      const start = num("startPosition", 0, 7, 1);
      return {
        mode: "bow",
        startPosition: start,
        endPosition: num("endPosition", start + 1, 8, Math.max(start + 1, 7)),
        strength: num("strength", 1, 8, 5),
        snapForce: num("snapForce", 1, 8, 6),
      };
    }
    case "galloping": {
      const start = num("startPosition", 0, 8, 1);
      const first = num("firstFoot", 0, 6, 2);
      return {
        mode: "galloping",
        startPosition: start,
        endPosition: num("endPosition", start + 1, 9, Math.max(start + 1, 8)),
        firstFoot: first,
        secondFoot: num("secondFoot", first + 1, 7, Math.max(first + 1, 5)),
        frequencyHz: num("frequencyHz", 1, 255, 25),
      };
    }
    case "machine": {
      const start = num("startPosition", 1, 8, 1);
      return {
        mode: "machine",
        startPosition: start,
        endPosition: num("endPosition", start + 1, 9, Math.max(start + 1, 8)),
        strengthA: num("strengthA", 0, 7, 4),
        strengthB: num("strengthB", 0, 7, 7),
        frequencyHz: num("frequencyHz", 1, 255, 38),
        periodTenths: num("periodTenths", 1, 255, 5),
      };
    }
    case "slope_feedback": {
      const start = num("startPosition", 0, 8, 1);
      return {
        mode: "slope_feedback",
        startPosition: start,
        endPosition: num("endPosition", start + 1, 9, Math.max(start + 1, 8)),
        startStrength: num("startStrength", 1, 8, 2),
        endStrength: num("endStrength", 1, 8, 7),
      };
    }
    case "raw":
      return {
        mode: "raw",
        rawHex: typeof obj.rawHex === "string" ? obj.rawHex.slice(0, 80) : "21 0F 00 00 00",
      };
    default:
      return null;
  }
}

export function parseTriggerProfileJson(jsonText: string): {
  readonly name: string;
  readonly leftTrigger: DualSenseAdaptiveTriggerConfig;
  readonly rightTrigger: DualSenseAdaptiveTriggerConfig;
} {
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid trigger JSON object.");
  }
  const obj = parsed as Record<string, unknown>;
  const left = sanitizeTriggerConfig(obj.leftTrigger);
  const right = sanitizeTriggerConfig(obj.rightTrigger);
  if (!left || !right) {
    throw new Error("Missing or invalid leftTrigger / rightTrigger block.");
  }
  return {
    name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : "Imported Profile",
    leftTrigger: left,
    rightTrigger: right,
  };
}

export type DualSenseDynamicLightbarMode =
  | "static"
  | "battery"
  | "audio_reactive"
  | "trigger_reactive"
  | "rainbow_prism";

function hslToRgbColor(hDeg: number, s: number, l: number): RgbColor {
  const h = ((hDeg % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: clampInt((r1 + m) * 255, 0, 255),
    g: clampInt((g1 + m) * 255, 0, 255),
    b: clampInt((b1 + m) * 255, 0, 255),
  };
}

export function computeDynamicDualSenseLightbar(
  mode: DualSenseDynamicLightbarMode,
  ctx: {
    readonly baseColor: RgbColor;
    readonly telemetry: DualSenseInputTelemetry | null;
    readonly audioBands?: { readonly bass: number; readonly mid: number; readonly treble: number };
    readonly rumblePeak?: number;
    readonly phaseMs?: number;
  },
): RgbColor {
  if (mode === "static") {
    return ctx.baseColor;
  }

  const nowMs = ctx.phaseMs ?? 0;

  if (mode === "battery") {
    const pct = ctx.telemetry?.batteryPercent ?? 80;
    if (ctx.telemetry?.isCharging && ctx.telemetry.chargingState !== "full") {
      const pulse = 0.55 + 0.45 * Math.sin(nowMs / 350);
      return {
        r: clampInt(255 * pulse, 20, 255),
        g: clampInt(140 * pulse, 10, 180),
        b: 0,
      };
    }
    if (pct >= 70) return { r: 16, g: 220, b: 120 };
    if (pct >= 30) return { r: 245, g: 185, b: 20 };
    const lowPulse = pct <= 15 ? 0.45 + 0.55 * Math.sin(nowMs / 180) : 1;
    return {
      r: clampInt(245 * lowPulse, 30, 255),
      g: clampInt(35 * lowPulse, 0, 60),
      b: 25,
    };
  }

  if (mode === "audio_reactive") {
    const bass = Math.max(0, Math.min(1, ctx.audioBands?.bass ?? 0));
    const mid = Math.max(0, Math.min(1, ctx.audioBands?.mid ?? 0));
    const treble = Math.max(0, Math.min(1, ctx.audioBands?.treble ?? 0));
    if (bass + mid + treble < 0.03) {
      return {
        r: clampInt(ctx.baseColor.r * 0.25, 4, 255),
        g: clampInt(ctx.baseColor.g * 0.25, 8, 255),
        b: clampInt(ctx.baseColor.b * 0.35, 16, 255),
      };
    }
    return {
      r: clampInt(30 + bass * 225, 0, 255),
      g: clampInt(20 + mid * 210, 0, 255),
      b: clampInt(45 + treble * 210, 0, 255),
    };
  }

  if (mode === "trigger_reactive") {
    const l2 = (ctx.telemetry?.l2Analog ?? 0) / 255;
    const r2 = (ctx.telemetry?.r2Analog ?? 0) / 255;
    const rumble = Math.max(0, Math.min(1, (ctx.rumblePeak ?? 0) / 255));
    const peak = Math.max(l2, r2, rumble);
    return {
      r: clampInt(ctx.baseColor.r * 0.25 + Math.max(r2, rumble) * 235, 0, 255),
      g: clampInt(ctx.baseColor.g * 0.35 + Math.max(l2, rumble * 0.55) * 165, 0, 255),
      b: clampInt(ctx.baseColor.b * 0.4 + Math.max(0, 1 - peak) * 90, 0, 255),
    };
  }

  // rainbow_prism
  const hue = (nowMs / 22) % 360;
  return hslToRgbColor(hue, 0.92, 0.52);
}
