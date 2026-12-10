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

/**
 * Converts TrueMove Air CPI (100..18,000 in 100 CPI increments) to 1-byte sensor LUT code (`floor(cpi / 50) - 1` clamped `0x01..0xFF` for safe 100..12,800 linear / capped 255).
 */
export function encodeTrueMoveAirCpiByte(cpi: number): number {
  const clamped = Math.max(100, Math.min(18_000, Math.round(cpi / 100) * 100));
  return Math.max(0x01, Math.min(0xff, Math.round(clamped / 50) - 1));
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
    return null;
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
    if (stages.length !== 5) {
      throw new Error(`Aerox 5 requires 5 CPI stages (got ${stages.length}).`);
    }
    if (activeIndex < 0 || activeIndex > 4) {
      throw new Error(`Invalid active stage index ${activeIndex}.`);
    }
    const shadow = await this.ensureConfirmedShadow();
    const cmd = this.isWireless() ? 0x6d : 0x2d;
    const payload = new Uint8Array([
      cmd,
      stages.length,
      activeIndex + 1,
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
