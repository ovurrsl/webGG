import {
  AEROX5_BUTTON_SLOT_COUNT,
  AEROX5_SLOT_NAMES,
  type AsyncHardwareEvent,
  buildMouseButtonSlotBindings,
  classifyBatteryReply,
  type DeviceShadowStateRecord,
  encodeLittleEndian24,
  encodeMouseButtonMapPayload,
  isWirelessSleepNackFrame,
  type MouseButtonSlotWriteInput,
  parseAsyncHardwareEvent,
} from "@webgg/core";
import {
  type BatteryState,
  DeviceSleepError,
  type DpiStage,
  type DriverContext,
  type MouseDriverCapabilities,
  type PollingReadbackState,
  type RgbColor,
  ShadowConfirmationRequiredError,
} from "../capabilities.js";

const AEROX5_POLLING_MAP = new Map<number, number>([
  [1000, 0x00],
  [500, 0x01],
  [250, 0x02],
  [125, 0x03],
]);

export const DEFAULT_AEROX5_STAGES: readonly DpiStage[] = [
  { x: 400, y: 400, lod: 0 },
  { x: 800, y: 800, lod: 0 },
  { x: 1600, y: 1600, lod: 0 },
  { x: 2400, y: 2400, lod: 0 },
  { x: 3200, y: 3200, lod: 0 },
];

const TRUEMOVE_AIR_CPI_CODES: readonly number[] = [
  0x00,
  0x02,
  0x03,
  0x04,
  0x05,
  0x06,
  0x07,
  0x09,
  0x0a,
  0x0b, // 100..1000
  0x0c,
  0x0d,
  0x0e,
  0x10,
  0x11,
  0x12,
  0x13,
  0x14,
  0x16,
  0x17, // 1100..2000
  0x18,
  0x19,
  0x1a,
  0x1b,
  0x1d,
  0x1e,
  0x1f,
  0x20,
  0x21,
  0x23, // 2100..3000
  0x25,
  0x26,
  0x27,
  0x28,
  0x29,
  0x2a,
  0x2c,
  0x2d,
  0x2e,
  0x2f, // 3100..4000
  0x30,
  0x32,
  0x33,
  0x34,
  0x35,
  0x36,
  0x38,
  0x39,
  0x3a,
  0x3b, // 4100..5000
  0x3c,
  0x3e,
  0x3f,
  0x40,
  0x41,
  0x42,
  0x44,
  0x45,
  0x46,
  0x47, // 5100..6000
  0x48,
  0x4a,
  0x4b,
  0x4c,
  0x4d,
  0x4e,
  0x50,
  0x51,
  0x52,
  0x53, // 6100..7000
  0x54,
  0x56,
  0x57,
  0x58,
  0x59,
  0x5a,
  0x5c,
  0x5d,
  0x5e,
  0x5f, // 7100..8000
  0x60,
  0x62,
  0x63,
  0x64,
  0x65,
  0x66,
  0x68,
  0x69,
  0x6a,
  0x6b, // 8100..9000
  0x6c,
  0x6e,
  0x6f,
  0x70,
  0x71,
  0x72,
  0x74,
  0x75,
  0x76,
  0x77, // 9100..10000
  0x78,
  0x7a,
  0x7b,
  0x7c,
  0x7d,
  0x7e,
  0x80,
  0x81,
  0x82,
  0x83, // 10100..11000
  0x84,
  0x86,
  0x87,
  0x88,
  0x89,
  0x8a,
  0x8c,
  0x8d,
  0x8e,
  0x8f, // 11100..12000
  0x90,
  0x92,
  0x93,
  0x94,
  0x95,
  0x96,
  0x98,
  0x99,
  0x9a,
  0x9b, // 12100..13000
  0x9c,
  0x9e,
  0x9f,
  0xa0,
  0xa1,
  0xa2,
  0xa4,
  0xa5,
  0xa6,
  0xa7, // 13100..14000
  0xa8,
  0xaa,
  0xab,
  0xac,
  0xad,
  0xae,
  0xb0,
  0xb1,
  0xb2,
  0xb3, // 14100..15000
  0xb4,
  0xb5,
  0xb6,
  0xb7,
  0xb8,
  0xb9,
  0xba,
  0xbb,
  0xbc,
  0xbd, // 15100..16000
  0xbf,
  0xc0,
  0xc2,
  0xc3,
  0xc4,
  0xc5,
  0xc6,
  0xc7,
  0xc9,
  0xca, // 16100..17000
  0xcb,
  0xcc,
  0xcd,
  0xcf,
  0xd0,
  0xd1,
  0xd2,
  0xd3,
  0xd5,
  0xd6, // 17100..18000
];

/**
 * Maps TrueMove Air CPI (`100..18,000` in 100 CPI increments) to its exact 1-byte sensor LUT code (`0x00..0xD6`).
 */
export function encodeTrueMoveAirCpiByte(cpi: number): number {
  const clamped = Math.max(100, Math.min(18_000, Math.round(cpi / 100) * 100));
  const index = Math.round(clamped / 100) - 1;
  return TRUEMOVE_AIR_CPI_CODES[index] ?? 0x09;
}

export class Aerox5Driver implements MouseDriverCapabilities {
  readonly family = "mouse-aerox5-wireless" as const;
  readonly writeOnlyDpi = true;
  readonly maxWiredPollingHz = 1000;
  readonly supportedWirelessRatesHz = [1000, 500, 250, 125] as const;
  readonly supportedWiredRatesHz = [1000, 500, 250, 125] as const;
  readonly minDpi = 100;
  readonly maxDpi = 18000;

  private readonly ctx: DriverContext;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  private isWireless(): boolean {
    return this.ctx.transport.getSummary().productId === 0x1852;
  }

  subscribeAsyncEvents(listener: (ev: AsyncHardwareEvent) => void): () => void {
    const target = this.ctx.asyncTransport;
    if (!target) return () => undefined;
    return target.onInputReport((frame) => {
      const ev = parseAsyncHardwareEvent(frame.data);
      if (ev) {
        listener(ev);
      }
    });
  }

  private async ensureConfirmedShadow(): Promise<DeviceShadowStateRecord> {
    const existing = await this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
    if (!existing?.firstWriteConfirmed) {
      throw new ShadowConfirmationRequiredError(this.ctx.logicalId);
    }
    return existing;
  }

  async readFirmware(): Promise<string | null> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xd0 : 0x90;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    try {
      const reply = await this.ctx.gate.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([cmd]),
        expectedOpcode: cmd,
        timeoutMs: 1200,
        matcher: (frame) => {
          if (expectedId !== undefined && frame.reportId !== expectedId) return false;
          if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
          return frame.data[0] === cmd;
        },
      });
      if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
        return null;
      }
      let out = "";
      for (let i = 1; i < reply.data.length; i++) {
        const b = reply.data[i] ?? 0;
        if (b === 0x00) break;
        if (b >= 0x20 && b <= 0x7e) {
          out += String.fromCharCode(b);
        }
      }
      const trimmed = out.trim();
      return trimmed.length > 0 ? trimmed : null;
    } catch {
      return null;
    }
  }

  async readBattery(): Promise<BatteryState> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xd2 : 0x92;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1500,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        return frame.data[0] === cmd;
      },
    });

    if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
      return {
        connectionState: "connected_sleeping",
        percent: null,
        isCharging: false,
        rawStatus: 0xff,
        dockBatteryBars: null,
      };
    }

    const parsed = classifyBatteryReply(this.family, reply.data);
    if (parsed.kind === "sleeping") {
      return {
        connectionState: "connected_sleeping",
        percent: null,
        isCharging: false,
        rawStatus: 0xff,
        dockBatteryBars: null,
      };
    }
    if (parsed.kind === "invalid") {
      throw new DeviceSleepError(this.family, `Aerox 5 battery invalid: ${parsed.reason}`);
    }
    return {
      connectionState: "connected",
      percent: parsed.percent,
      isCharging: Boolean(parsed.isCharging),
      rawStatus: parsed.rawStatus,
      dockBatteryBars: null,
    };
  }

  async readPollingRate(): Promise<PollingReadbackState | null> {
    return null;
  }

  async writePollingRate(wirelessHz: number, wiredHz: number): Promise<void> {
    const shadow = await this.ensureConfirmedShadow();
    const chosenHz = this.isWireless() ? wirelessHz : wiredHz;
    const rateByte = AEROX5_POLLING_MAP.get(chosenHz);
    if (rateByte === undefined) {
      throw new Error(`Unsupported Aerox 5 polling rate ${chosenHz} Hz.`);
    }
    const cmd = this.isWireless() ? 0x6b : 0x2b;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, rateByte]),
      settleDelayMs: 50,
    });
    await this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      pollingWirelessHz: wirelessHz,
      pollingWiredHz: wiredHz,
    });
  }

  async readButtonMap(): Promise<null> {
    return null;
  }

  async writeDpiStages(
    stages: readonly DpiStage[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord> {
    if (stages.length < 1 || stages.length > 5) {
      throw new Error(`Aerox 5 supports 1..5 CPI stages (got ${stages.length}).`);
    }
    if (activeIndex < 0 || activeIndex >= stages.length) {
      throw new Error(`Invalid active stage index ${activeIndex}.`);
    }
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x6d : 0x2d;
    const payload = new Uint8Array([
      cmd,
      stages.length,
      activeIndex,
      ...stages.map((s) => encodeTrueMoveAirCpiByte(s.x)),
    ]);
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      dpiStages: stages,
      activeDpiIndex: activeIndex,
    });
  }

  async writeZoneRgb(
    zones: readonly [RgbColor, RgbColor, RgbColor],
  ): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x61 : 0x21;
    await this.ctx.gate.runExclusive(async (session) => {
      for (let z = 0; z < 3; z++) {
        const c = zones[z];
        if (!c) continue;
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([cmd, 0x01, z, c.r & 0xff, c.g & 0xff, c.b & 0xff]),
          settleDelayMs: 30,
        });
      }
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      rgbZones: zones,
      rainbowEnabled: false,
    });
  }

  async writeButtonMap(
    slots: readonly MouseButtonSlotWriteInput[],
  ): Promise<DeviceShadowStateRecord> {
    if (slots.length !== AEROX5_BUTTON_SLOT_COUNT) {
      throw new Error(
        `Aerox 5 Wireless requires ${AEROX5_BUTTON_SLOT_COUNT} button slots (got ${slots.length}).`,
      );
    }
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x6a : 0x2a;
    const payload = encodeMouseButtonMapPayload(cmd, slots);
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 50,
    });
    const buttonSlots = buildMouseButtonSlotBindings(AEROX5_SLOT_NAMES, slots);
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      buttonSlots,
    });
  }

  async writeDimTimerSeconds(seconds: number): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const clampedSec = Math.max(0, Math.min(1200, Math.round(seconds)));
    const [b0, b1, b2] = encodeLittleEndian24(clampedSec * 1000);
    const cmd = this.isWireless() ? 0x63 : 0x23;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, 0x0f, 0x01, 0x00, 0x00, b0, b1, b2]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      dimSeconds: clampedSec,
    });
  }

  async writeSleepTimerMinutes(minutes: number): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const clampedMin = Math.max(0, Math.min(20, Math.round(minutes)));
    const [b0, b1, b2] = encodeLittleEndian24(clampedMin * 60_000);
    const cmd = this.isWireless() ? 0x69 : 0x29;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, b0, b1, b2]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      sleepMinutes: clampedMin,
    });
  }

  async writeHighEfficiencyMode(enabled: boolean): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x68 : 0x28;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, enabled ? 0x01 : 0x00]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      highEfficiencyMode: enabled,
    });
  }

  async writeRainbowEffect(): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x62 : 0x22;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, 0xff]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      rainbowEnabled: true,
    });
  }

  async writeReactiveColor(color: RgbColor | null): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x66 : 0x26;
    const payload = color
      ? new Uint8Array([cmd, 0x01, 0x00, color.r & 0xff, color.g & 0xff, color.b & 0xff])
      : new Uint8Array([cmd, 0x00, 0x00, 0x00, 0x00, 0x00]);
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      reactiveColor: color,
    });
  }

  async writeStartupLighting(mode: number): Promise<DeviceShadowStateRecord> {
    const shadow = await this.ensureConfirmedShadow();
    const clamped = Math.max(0, Math.min(3, Math.round(mode)));
    const rainbowByte = (clamped & 0x02) !== 0 ? 0x01 : 0x00;
    const reactiveByte = (clamped & 0x01) !== 0 ? 0x01 : 0x00;
    const cmd = this.isWireless() ? 0x67 : 0x27;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, rainbowByte, reactiveByte]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      startupLighting: clamped,
    });
  }

  async commitFlash(): Promise<void> {
    await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x51 : 0x11;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, 0x00]),
      settleDelayMs: 50,
    });
  }
}
