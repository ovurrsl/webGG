import {
  AEROX3_BUTTON_SLOT_COUNT,
  AEROX3_SLOT_NAMES,
  type Aerox3ButtonSlotBinding,
  type AsyncHardwareEvent,
  buildMouseButtonSlotBindings,
  classifyBatteryReply,
  type DeviceShadowStateRecord,
  encodeLittleEndian24,
  encodeMouseButtonMapPayload,
  isWirelessSleepNackFrame,
  type MouseButtonSlotWriteInput,
  parseAerox3ButtonMapReply,
  parseAerox3DpiReply,
  parseAerox3PollingReply,
  parseAsyncHardwareEvent,
} from "@webgg/core";
import {
  type BatteryState,
  DeviceSleepError,
  type DpiReadbackState,
  type DpiStage,
  type DriverContext,
  type MouseDriverCapabilities,
  type PollingReadbackState,
  type RgbColor,
} from "../capabilities.js";

const POLLING_MAP = new Map<number, number>([
  [4000, 0x00],
  [2000, 0x01],
  [1000, 0x02],
  [500, 0x03],
  [250, 0x04],
  [125, 0x05],
]);

export const DEFAULT_AEROX3_STAGES: readonly DpiStage[] = [
  { x: 400, y: 400, lod: 0 },
  { x: 800, y: 800, lod: 0 },
  { x: 1600, y: 1600, lod: 0 },
  { x: 2400, y: 2400, lod: 0 },
  { x: 3200, y: 3200, lod: 0 },
];

export const DEFAULT_AEROX3_RGB: readonly [RgbColor, RgbColor, RgbColor] = [
  { r: 255, g: 107, b: 43 },
  { r: 34, g: 211, b: 238 },
  { r: 255, g: 107, b: 43 },
];

function isRgbHeartbeat(data: Uint8Array): boolean {
  const b0 = data[0] ?? 0;
  return b0 === 0x61 || b0 === 0x21;
}

export class Aerox3Gen2Driver implements MouseDriverCapabilities {
  readonly family = "mouse-aerox3-gen2" as const;
  readonly writeOnlyDpi = false;
  readonly maxWiredPollingHz = 1000;
  readonly supportedWirelessRatesHz = [4000, 2000, 1000, 500, 250, 125] as const;
  readonly supportedWiredRatesHz = [1000, 500, 250, 125] as const;
  readonly minDpi = 100;
  readonly maxDpi = 26000;

  private readonly ctx: DriverContext;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  private isWireless(): boolean {
    return this.ctx.transport.getSummary().productId === 0x1890;
  }

  private async getOrCreateConfirmedShadow(): Promise<DeviceShadowStateRecord> {
    const existing = await this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
    if (existing) {
      if (existing.firstWriteConfirmed) {
        return existing;
      }
      return this.ctx.localStore.saveDeviceShadow({
        ...existing,
        firstWriteConfirmed: true,
      });
    }
    return this.ctx.localStore.saveDeviceShadow({
      logicalId: this.ctx.logicalId,
      deviceFamily: this.family,
      firstWriteConfirmed: true,
      dpiStages: DEFAULT_AEROX3_STAGES,
      activeDpiIndex: 0,
      pollingWirelessHz: 1000,
      pollingWiredHz: 1000,
      rgbZones: DEFAULT_AEROX3_RGB,
    });
  }

  async readFirmware(): Promise<string> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xd0 : 0x90;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd, 0x00]),
      expectedOpcode: cmd,
      timeoutMs: 1500,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (isRgbHeartbeat(frame.data)) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        const b0 = frame.data[0] ?? 0;
        const b1 = frame.data[1] ?? 0;
        return b0 === cmd || (b0 >= 0x30 && b0 <= 0x39 && b1 >= 0x20 && b1 <= 0x7e);
      },
    });
    if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(this.family, "Aerox 3 Gen 2 is sleeping while reading firmware.");
    }
    const start = reply.data[0] === cmd ? 1 : 0;
    const slice = reply.data.subarray(start, start + 12);
    const nul = slice.indexOf(0x00);
    return new TextDecoder("ascii").decode(nul === -1 ? slice : slice.subarray(0, nul));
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
        if (isRgbHeartbeat(frame.data)) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        const b0 = frame.data[0] ?? 0;
        const b1 = frame.data[1] ?? 0;
        const unechoedLevel = b1 > 100 && (b1 & 0x7f) <= 100 ? b1 & 0x7f : b1;
        return b0 === cmd || (b0 <= 0x0f && (unechoedLevel <= 100 || b1 === 0xff));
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
      throw new Error(`Invalid Aerox 3 Gen 2 battery frame: ${parsed.reason}`);
    }
    return {
      connectionState: "connected",
      percent: parsed.percent,
      isCharging: Boolean(parsed.isCharging) || (!wireless && parsed.percent < 100),
      rawStatus: parsed.rawStatus,
      dockBatteryBars: null,
    };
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

  subscribeBatteryUpdates(listener: (bat: BatteryState) => void): () => void {
    const target = this.ctx.asyncTransport;
    if (!target) return () => undefined;
    return target.onInputReport((frame) => {
      const b0 = frame.data[0] ?? 0;
      if (b0 !== 0x92 && b0 !== 0xd2) return;
      const parsed = classifyBatteryReply(this.family, frame.data);
      if (parsed.kind === "ok") {
        listener({
          connectionState: "connected",
          percent: parsed.percent,
          isCharging: Boolean(parsed.isCharging),
          rawStatus: parsed.rawStatus,
          dockBatteryBars: null,
        });
      }
    });
  }

  async readPollingRate(): Promise<PollingReadbackState> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xeb : 0xab;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1200,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (isRgbHeartbeat(frame.data)) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        return frame.data[0] === cmd;
      },
    });
    if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(
        this.family,
        "Aerox 3 Gen 2 is sleeping while reading polling rate.",
      );
    }
    const parsed = parseAerox3PollingReply(reply.data);
    return { wirelessHz: parsed.wirelessHz, wiredHz: parsed.wiredHz };
  }

  async readHighEfficiencyMode(): Promise<boolean | null> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xe8 : 0xa8;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    try {
      const reply = await this.ctx.gate.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([cmd]),
        expectedOpcode: cmd,
        timeoutMs: 250,
        matcher: (frame) => {
          if (expectedId !== undefined && frame.reportId !== expectedId) return false;
          if (isRgbHeartbeat(frame.data)) return false;
          if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
          return frame.data[0] === cmd;
        },
      });
      if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
        return null;
      }
      return (reply.data[1] ?? 0) !== 0;
    } catch {
      return null;
    }
  }

  async writePollingRate(wirelessHz: number, wiredHz: number): Promise<void> {
    const shadow = await this.getOrCreateConfirmedShadow();
    const wByte = POLLING_MAP.get(wirelessHz);
    const cappedWired = Math.min(this.maxWiredPollingHz, wiredHz);
    const uByte = POLLING_MAP.get(cappedWired);
    if (wByte === undefined || uByte === undefined) {
      throw new Error(`Unsupported polling rate (${wirelessHz}/${wiredHz} Hz).`);
    }
    const cmd = this.isWireless() ? 0x6b : 0x2b;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, wByte, uByte]),
      settleDelayMs: 300,
    });
    await this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      firstWriteConfirmed: true,
      pollingWirelessHz: wirelessHz,
      pollingWiredHz: cappedWired,
    });
  }

  async readButtonMap(): Promise<readonly Aerox3ButtonSlotBinding[]> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xea : 0xaa;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1200,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (isRgbHeartbeat(frame.data)) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        return frame.data[0] === cmd;
      },
    });
    if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(this.family, "Aerox 3 Gen 2 is sleeping while reading buttons.");
    }
    return parseAerox3ButtonMapReply(reply.data).slots;
  }

  async readDpiStages(): Promise<DpiReadbackState> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xed : 0xad;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1200,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (isRgbHeartbeat(frame.data)) return false;
        if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
        return frame.data[0] === cmd;
      },
    });
    if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(
        this.family,
        "Aerox 3 Gen 2 is sleeping while reading DPI stages.",
      );
    }
    const parsed = parseAerox3DpiReply(reply.data);
    return { stages: parsed.stages, activeIndex: parsed.activeIndex };
  }

  async probeDpiReadback(): Promise<{ readonly supported: boolean; readonly summary: string }> {
    const wireless = this.isWireless();
    const cmd = wireless ? 0xed : 0xad;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    try {
      const reply = await this.ctx.gate.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([cmd]),
        expectedOpcode: cmd,
        timeoutMs: 250,
        matcher: (frame) => {
          if (expectedId !== undefined && frame.reportId !== expectedId) return false;
          if (isRgbHeartbeat(frame.data)) return false;
          if (wireless && isWirelessSleepNackFrame(frame, expectedId)) return true;
          return frame.data[0] === cmd;
        },
      });
      if (wireless && isWirelessSleepNackFrame(reply, expectedId)) {
        throw new DeviceSleepError(this.family, "Aerox 3 Gen 2 sleeping during A3-04b probe.");
      }
      return {
        supported: true,
        summary: `0x${cmd.toString(16)} replied (${reply.data.byteLength} B)`,
      };
    } catch (err: unknown) {
      if (err instanceof Error && /timeout/i.test(err.message)) {
        return { supported: false, summary: "No reply (write-only DPI confirmed)" };
      }
      throw err;
    }
  }

  async writeDpiStages(
    stages: readonly DpiStage[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord> {
    if (stages.length < 1 || stages.length > 5) {
      throw new Error(`Aerox 3 Gen 2 requires 1..5 DPI stages (got ${stages.length}).`);
    }
    if (activeIndex < 0 || activeIndex >= stages.length) {
      throw new Error(`Invalid active DPI index ${activeIndex} for ${stages.length} stages.`);
    }
    const shadow = await this.getOrCreateConfirmedShadow();
    const cmd = this.isWireless() ? 0x6d : 0x2d;
    const bytes = new Uint8Array(28);
    const view = new DataView(bytes.buffer);
    bytes[0] = cmd;
    bytes[1] = stages.length;
    bytes[2] = activeIndex;
    for (let i = 0; i < stages.length; i++) {
      const s = stages[i];
      if (!s) continue;
      const off = 3 + i * 5;
      view.setUint16(off, s.x, true);
      view.setUint16(off + 2, s.y, true);
      bytes[off + 4] = s.lod & 0xff;
    }

    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: bytes,
      settleDelayMs: 50,
    });

    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      firstWriteConfirmed: true,
      dpiStages: stages,
      activeDpiIndex: activeIndex,
    });
  }

  async writeZoneRgb(
    zones: readonly [RgbColor, RgbColor, RgbColor],
  ): Promise<DeviceShadowStateRecord> {
    const shadow = await this.getOrCreateConfirmedShadow();
    const cmd = this.isWireless() ? 0x61 : 0x21;
    await this.ctx.gate.runExclusive(async (session) => {
      for (let z = 0; z < 3; z++) {
        const col = zones[z];
        if (!col) continue;
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([cmd, 0x01, z, col.r & 0xff, col.g & 0xff, col.b & 0xff]),
          settleDelayMs: 30,
        });
      }
    });

    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      firstWriteConfirmed: true,
      rgbZones: zones,
    });
  }

  async writeButtonMap(
    slots: readonly MouseButtonSlotWriteInput[],
  ): Promise<DeviceShadowStateRecord> {
    if (slots.length !== AEROX3_BUTTON_SLOT_COUNT) {
      throw new Error(
        `Aerox 3 Gen 2 requires ${AEROX3_BUTTON_SLOT_COUNT} button slots (got ${slots.length}).`,
      );
    }
    const shadow = await this.getOrCreateConfirmedShadow();
    const cmd = this.isWireless() ? 0x6a : 0x2a;
    const payload = encodeMouseButtonMapPayload(cmd, slots);
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 50,
    });
    const buttonSlots = buildMouseButtonSlotBindings(AEROX3_SLOT_NAMES, slots);
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      firstWriteConfirmed: true,
      buttonSlots,
    });
  }

  async writeDimTimerSeconds(seconds: number): Promise<DeviceShadowStateRecord> {
    const shadow = await this.getOrCreateConfirmedShadow();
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
      firstWriteConfirmed: true,
      dimSeconds: clampedSec,
    });
  }

  async writeHighEfficiencyMode(enabled: boolean): Promise<DeviceShadowStateRecord> {
    const shadow = await this.getOrCreateConfirmedShadow();
    const cmd = this.isWireless() ? 0x68 : 0x28;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, enabled ? 0x01 : 0x00]),
      settleDelayMs: 50,
    });
    return this.ctx.localStore.saveDeviceShadow({
      ...shadow,
      firstWriteConfirmed: true,
      highEfficiencyMode: enabled,
    });
  }

  async commitFlash(): Promise<void> {
    await this.getOrCreateConfirmedShadow();
    const cmd = this.isWireless() ? 0x51 : 0x11;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([cmd, 0x00]),
      settleDelayMs: 50,
    });
    await this.ctx.localStore.appendAuditEntry({
      category: "hid_tx",
      severity: "info",
      deviceFamily: this.family,
      productId: this.ctx.transport.getSummary().productId,
      summary: `Aerox 3 Gen 2 Flash Save committed (0x${cmd.toString(16)} 0x00)`,
    });
  }
}
