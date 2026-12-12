import { resolveDeviceByPid } from "@webgg/core";
import { Aerox3Gen2Driver } from "./aerox3-gen2/aerox3-gen2-driver.js";
import { Aerox5Driver } from "./aerox5/aerox5-driver.js";
import { ApexProGen3Driver } from "./apex-pro-gen3/apex-pro-gen3-driver.js";
import { Arena9Driver } from "./arena9/arena9-driver.js";
import type {
  DriverContext,
  HeadsetDriverCapabilities,
  KeyboardDriverCapabilities,
  MouseDriverCapabilities,
  SenseiRivalProDriverCapabilities,
  SpeakerDriverCapabilities,
} from "./capabilities.js";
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
  | SpeakerDriverCapabilities;

export function createDeviceDriver(ctx: DriverContext): AnyWebGGDriver | null {
  const summary = ctx.transport.getSummary();
  const match = resolveDeviceByPid(summary.productId, summary.productName);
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
  }
}
