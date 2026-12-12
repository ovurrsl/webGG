import {
  buildSenseiRivalButtonSlots,
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  type DeviceShadowStateRecord,
  encodeSenseiRivalButtonMapPayload,
  encodeSenseiRivalClickResponseWrite,
  encodeSenseiRivalDpiPayload,
  encodeSenseiRivalFlagWrite,
  encodeSenseiRivalFlashSave,
  encodeSenseiRivalHighEfficiencyWrite,
  encodeSenseiRivalLedIndicatorWrite,
  encodeSenseiRivalPerfPayload,
  encodeSenseiRivalScrollJumpWrite,
  encodeSenseiRivalSerialRead,
  encodeSenseiRivalSleepTimerWrite,
  isWirelessSleepNackFrame,
  type MouseButtonSlotWriteInput,
  parseSenseiRivalAsyncEvent,
  parseSenseiRivalBatteryReply,
  parseSenseiRivalButtonMapReply,
  parseSenseiRivalClickResponseReply,
  parseSenseiRivalColorReply,
  parseSenseiRivalConnectionReply,
  parseSenseiRivalDpiReply,
  parseSenseiRivalFirmwareReply,
  parseSenseiRivalFlagReply,
  parseSenseiRivalHighEfficiencyReply,
  parseSenseiRivalLedIndicatorReply,
  parseSenseiRivalModelReply,
  parseSenseiRivalPerfReply,
  parseSenseiRivalScrollJumpReply,
  parseSenseiRivalSerialReply,
  parseSenseiRivalSleepTimerReply,
  resolveSenseiRivalIdentity,
  SENSEI_RIVAL_SUPERSYNC_PRESETS,
  type SenseiRivalAsyncEvent,
  type SenseiRivalDpiStage,
  type SenseiRivalDualFirmware,
  type SenseiRivalHighEfficiencyConfig,
  type SenseiRivalLedIndicatorMode,
  type SenseiRivalModelIdentity,
  type SenseiRivalPerfProfile,
  type SenseiRivalProPersistedSettings,
  type SenseiRivalScrollJumpConfig,
  type SenseiRivalSuperSyncPreset,
} from "@webgg/core";
import {
  type BatteryState,
  DeviceSleepError,
  type DriverContext,
  type SenseiRivalProDriverCapabilities,
  type SenseiRivalProSnapshot,
} from "../capabilities.js";

const RATE_CMD_SETTLE_MS = 100;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const DEFAULT_SENSEI_RIVAL_SETTINGS: SenseiRivalProPersistedSettings = {
  modelCode: 0,
  colorCode: 0,
  dpiStages: DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  activeDpiIndex: 1,
  perfProfiles: DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  activePerfIndex: 3,
  motionSyncEnabled: true,
  lanModeEnabled: false,
  maxPerformanceEnabled: false,
  clickResponseMs: 8,
  scrollJumpEnabled: false,
  scrollJumpDelayMs: 500,
  highEfficiencyThresholdPercent: 10,
  highEfficiencyRateCode: 6,
  sleepMinutes: 5,
  ledIndicatorMode: 0,
  smartMenuDpiEnabled: false,
  smartMenuDpiValue: 1200,
};

export class SenseiRivalProDriver implements SenseiRivalProDriverCapabilities {
  readonly family: "mouse-sensei-pro" | "mouse-rival-pro";
  readonly supportsChargerBattery: boolean;

  constructor(
    private readonly ctx: DriverContext,
    familyOverride?: "mouse-sensei-pro" | "mouse-rival-pro",
  ) {
    const summary = ctx.transport.getSummary();
    const isRivalHint = /\brival\b/i.test(summary.productName);
    this.family =
      familyOverride ??
      (ctx.logicalId === "mouse-rival-pro" || isRivalHint ? "mouse-rival-pro" : "mouse-sensei-pro");
    this.supportsChargerBattery = summary.productId === 0x1880;
  }

  private isWired(): boolean {
    return this.ctx.transport.getSummary().productId === 0x1884;
  }

  private async queryOpcode(opcode: number, extraPayload?: readonly number[]): Promise<Uint8Array> {
    const expectedId = this.ctx.transport.getSummary().input?.reportId ?? 0x00;
    const payload = new Uint8Array([opcode, ...(extraPayload ?? [])]);
    const frame = await this.ctx.gate.sendAndAwait({
      reportType: "output",
      payload,
      expectedOpcode: opcode,
      timeoutMs: 2000,
      matcher: (incoming) =>
        incoming.reportId === expectedId &&
        ((incoming.data[0] ?? 0) === opcode ||
          (!this.isWired() && isWirelessSleepNackFrame(incoming, expectedId))),
    });
    if (!this.isWired() && isWirelessSleepNackFrame(frame, expectedId)) {
      throw new DeviceSleepError(this.family, "Sensei/Rival Pro is sleeping.");
    }
    return frame.data;
  }

  private async writeOpcode(
    payload: Uint8Array,
    options?: { readonly settleMs?: number },
  ): Promise<void> {
    const opcode = payload[0] ?? 0;
    const expectedId = this.ctx.transport.getSummary().input?.reportId ?? 0x00;
    await this.ctx.gate
      .sendAndAwait({
        reportType: "output",
        payload,
        expectedOpcode: opcode,
        timeoutMs: 2000,
        matcher: (incoming) =>
          incoming.reportId === expectedId &&
          ((incoming.data[0] ?? 0) === opcode ||
            (!this.isWired() && isWirelessSleepNackFrame(incoming, expectedId))),
      })
      .then((frame) => {
        if (!this.isWired() && isWirelessSleepNackFrame(frame, expectedId)) {
          throw new DeviceSleepError(this.family, "Sensei/Rival Pro is sleeping.");
        }
      });
    if (options?.settleMs && options.settleMs > 0) {
      await sleep(options.settleMs);
    }
  }

  private async updatePersistedSettings(
    patch: Partial<SenseiRivalProPersistedSettings>,
    buttonSlotsOverride?: readonly import("@webgg/core").Aerox3ButtonSlotBinding[],
  ): Promise<DeviceShadowStateRecord> {
    const existing = await this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
    const prev: SenseiRivalProPersistedSettings = {
      ...DEFAULT_SENSEI_RIVAL_SETTINGS,
      modelCode: this.family === "mouse-rival-pro" ? 2 : 0,
      ...(existing?.senseiRivalSettings ?? {}),
    };
    const nextSettings: SenseiRivalProPersistedSettings = {
      ...prev,
      ...patch,
    };
    const activePerf = nextSettings.perfProfiles[nextSettings.activePerfIndex] ??
      nextSettings.perfProfiles[0] ?? { pollingHz: 1000, reportHz: 1000 };

    return this.ctx.localStore.saveDeviceShadow({
      logicalId: this.ctx.logicalId,
      deviceFamily: this.family,
      firstWriteConfirmed: true,
      dpiStages: nextSettings.dpiStages.map((s) => ({
        x: s.x,
        y: s.y,
        lod: s.lodTenthsMm,
      })),
      activeDpiIndex: nextSettings.activeDpiIndex,
      pollingWirelessHz: activePerf.pollingHz,
      pollingWiredHz: activePerf.pollingHz,
      rgbZones: existing?.rgbZones ?? [],
      buttonSlots:
        buttonSlotsOverride ?? existing?.buttonSlots ?? DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
      sleepMinutes: nextSettings.sleepMinutes,
      highEfficiencyMode: nextSettings.highEfficiencyRateCode !== 7,
      senseiRivalSettings: nextSettings,
    });
  }

  async readIdentity(): Promise<SenseiRivalModelIdentity> {
    const modelReply = await this.queryOpcode(0xc4);
    const colorReply = await this.queryOpcode(0xc3);
    const modelCode = parseSenseiRivalModelReply(modelReply);
    const colorCode = parseSenseiRivalColorReply(colorReply);
    return resolveSenseiRivalIdentity(modelCode, colorCode);
  }

  async readDualFirmware(): Promise<SenseiRivalDualFirmware> {
    const reply = await this.queryOpcode(0x90);
    return parseSenseiRivalFirmwareReply(reply);
  }

  async readSerialNumbers(): Promise<{
    readonly endpointSerial: string;
    readonly mouseSerial: string;
  }> {
    const epReq = encodeSenseiRivalSerialRead("endpoint");
    const msReq = encodeSenseiRivalSerialRead("mouse");
    const epReply = await this.queryOpcode(epReq[0] ?? 0xb0, [epReq[1] ?? 0x00]);
    const msReply = await this.queryOpcode(msReq[0] ?? 0xb0, [msReq[1] ?? 0x01]);
    return {
      endpointSerial: parseSenseiRivalSerialReply(epReply),
      mouseSerial: parseSenseiRivalSerialReply(msReply),
    };
  }

  async readConnectionStatus(): Promise<boolean> {
    if (this.isWired()) return true;
    const reply = await this.queryOpcode(0xbc);
    return parseSenseiRivalConnectionReply(reply);
  }

  async readBattery(): Promise<BatteryState> {
    const connected = await this.readConnectionStatus();
    const batReply = await this.queryOpcode(0x92);
    const parsed = parseSenseiRivalBatteryReply(batReply);
    const sleeping = !this.isWired() && (!connected || parsed.sleeping);
    const chargerPercent = this.supportsChargerBattery ? parsed.chargerPercent : null;
    const dockBatteryBars =
      chargerPercent !== null
        ? Math.max(0, Math.min(3, Math.round((chargerPercent / 100) * 3)))
        : null;

    return {
      connectionState: sleeping ? "connected_sleeping" : "connected",
      percent: sleeping ? null : parsed.mousePercent,
      isCharging: parsed.isCharging,
      rawStatus: parsed.rawMouse,
      dockBatteryBars,
      chargerBatteryPercent: chargerPercent,
    };
  }

  async readFullSnapshot(): Promise<SenseiRivalProSnapshot> {
    const identity = await this.readIdentity();
    const firmware = await this.readDualFirmware();
    const serials = await this.readSerialNumbers();
    const connected = await this.readConnectionStatus();
    const battery = await this.readBattery();

    if (!connected && !this.isWired()) {
      throw new DeviceSleepError(
        this.family,
        `${identity.modelName} is sleeping or offline on wireless receiver.`,
      );
    }

    const dpi = parseSenseiRivalDpiReply(await this.queryOpcode(0xb4));
    const perf = parseSenseiRivalPerfReply(await this.queryOpcode(0xad));
    const buttons = parseSenseiRivalButtonMapReply(await this.queryOpcode(0xaa));
    const motionSyncEnabled = parseSenseiRivalFlagReply(await this.queryOpcode(0x98), 0x98);
    const lanModeEnabled = parseSenseiRivalFlagReply(await this.queryOpcode(0x9a), 0x9a);
    const maxPerformanceEnabled = parseSenseiRivalFlagReply(await this.queryOpcode(0x9b), 0x9b);
    const clickResponseMs = parseSenseiRivalClickResponseReply(await this.queryOpcode(0x9c));
    const scrollJump = parseSenseiRivalScrollJumpReply(await this.queryOpcode(0x96));
    const highEfficiency = parseSenseiRivalHighEfficiencyReply(await this.queryOpcode(0x99));
    const sleepMinutes = parseSenseiRivalSleepTimerReply(await this.queryOpcode(0xa9));
    const ledIndicatorMode = parseSenseiRivalLedIndicatorReply(await this.queryOpcode(0xa5));

    await this.updatePersistedSettings(
      {
        modelCode: identity.modelCode,
        colorCode: identity.colorCode,
        endpointFirmware: firmware.endpointFirmware,
        mouseFirmware: firmware.mouseFirmware,
        endpointSerial: serials.endpointSerial,
        mouseSerial: serials.mouseSerial,
        dpiStages: dpi.stages,
        activeDpiIndex: dpi.activeIndex,
        perfProfiles: perf.profiles,
        activePerfIndex: perf.activeIndex,
        motionSyncEnabled,
        lanModeEnabled,
        maxPerformanceEnabled,
        clickResponseMs,
        scrollJumpEnabled: scrollJump.enabled,
        scrollJumpDelayMs: scrollJump.delayMs,
        highEfficiencyThresholdPercent: highEfficiency.batteryThresholdPercent,
        highEfficiencyRateCode: highEfficiency.rateCode,
        sleepMinutes,
        ledIndicatorMode,
      },
      buttons,
    );

    return {
      identity,
      firmware,
      endpointSerial: serials.endpointSerial,
      mouseSerial: serials.mouseSerial,
      connected,
      battery,
      dpi,
      perf,
      buttons,
      motionSyncEnabled,
      lanModeEnabled,
      maxPerformanceEnabled,
      clickResponseMs,
      scrollJump,
      highEfficiency,
      sleepMinutes,
      ledIndicatorMode,
    };
  }

  async writeDpiAndLodStages(
    stages: readonly SenseiRivalDpiStage[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord> {
    const payload = encodeSenseiRivalDpiPayload(stages, activeIndex);
    await this.writeOpcode(payload);
    return this.updatePersistedSettings({
      dpiStages: stages,
      activeDpiIndex: Math.max(0, Math.min(stages.length - 1, activeIndex)),
    });
  }

  async writePerformanceProfiles(
    profiles: readonly SenseiRivalPerfProfile[],
    activeIndex: number,
  ): Promise<DeviceShadowStateRecord> {
    const payload = encodeSenseiRivalPerfPayload(profiles, activeIndex);
    await this.writeOpcode(payload, { settleMs: RATE_CMD_SETTLE_MS });
    return this.updatePersistedSettings({
      perfProfiles: profiles,
      activePerfIndex: Math.max(0, Math.min(profiles.length - 1, activeIndex)),
    });
  }

  async applySuperSyncPreset(
    presetId: SenseiRivalSuperSyncPreset["id"],
  ): Promise<DeviceShadowStateRecord> {
    const preset = SENSEI_RIVAL_SUPERSYNC_PRESETS.find((p) => p.id === presetId) ?? {
      id: "esports-8k" as const,
      pollingHz: 8000 as const,
      reportHz: 8000 as const,
      clickResponseMs: 0,
      motionSync: false,
      maxPerformance: true,
      lanMode: false,
    };
    const existing = await this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
    const currentProfiles =
      existing?.senseiRivalSettings?.perfProfiles ?? DEFAULT_SENSEI_RIVAL_PERF_PROFILES;
    const activeIdx = Math.min(
      currentProfiles.length - 1,
      Math.max(0, existing?.senseiRivalSettings?.activePerfIndex ?? 0),
    );
    const nextProfiles = currentProfiles.map((p, idx) =>
      idx === activeIdx ? { pollingHz: preset.pollingHz, reportHz: preset.reportHz } : p,
    );

    await this.writeOpcode(encodeSenseiRivalPerfPayload(nextProfiles, activeIdx), {
      settleMs: RATE_CMD_SETTLE_MS,
    });
    await this.writeOpcode(encodeSenseiRivalClickResponseWrite(preset.clickResponseMs));
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x18, preset.motionSync));
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x1b, preset.maxPerformance));
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x1a, preset.lanMode), {
      settleMs: RATE_CMD_SETTLE_MS,
    });

    return this.updatePersistedSettings({
      perfProfiles: nextProfiles,
      activePerfIndex: activeIdx,
      clickResponseMs: preset.clickResponseMs,
      motionSyncEnabled: preset.motionSync,
      maxPerformanceEnabled: preset.maxPerformance,
      lanModeEnabled: preset.lanMode,
    });
  }

  async writeButtonMap(
    slots: readonly MouseButtonSlotWriteInput[],
  ): Promise<DeviceShadowStateRecord> {
    const payload = encodeSenseiRivalButtonMapPayload(slots);
    await this.writeOpcode(payload);
    const built = buildSenseiRivalButtonSlots(slots);
    return this.updatePersistedSettings({}, built);
  }

  async writeMotionSync(enabled: boolean): Promise<DeviceShadowStateRecord> {
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x18, enabled));
    return this.updatePersistedSettings({ motionSyncEnabled: enabled });
  }

  async writeLanMode(enabled: boolean): Promise<DeviceShadowStateRecord> {
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x1a, enabled), {
      settleMs: RATE_CMD_SETTLE_MS,
    });
    return this.updatePersistedSettings({ lanModeEnabled: enabled });
  }

  async writeMaxPerformance(enabled: boolean): Promise<DeviceShadowStateRecord> {
    await this.writeOpcode(encodeSenseiRivalFlagWrite(0x1b, enabled));
    return this.updatePersistedSettings({ maxPerformanceEnabled: enabled });
  }

  async writeClickResponseMs(ms: number): Promise<DeviceShadowStateRecord> {
    const clamped = Math.max(0, Math.min(20, Math.round(ms)));
    await this.writeOpcode(encodeSenseiRivalClickResponseWrite(clamped));
    return this.updatePersistedSettings({ clickResponseMs: clamped });
  }

  async writeScrollJump(cfg: SenseiRivalScrollJumpConfig): Promise<DeviceShadowStateRecord> {
    const clampedDelay = Math.max(100, Math.min(1500, Math.round(cfg.delayMs / 100) * 100));
    await this.writeOpcode(
      encodeSenseiRivalScrollJumpWrite({ enabled: cfg.enabled, delayMs: clampedDelay }),
    );
    return this.updatePersistedSettings({
      scrollJumpEnabled: cfg.enabled,
      scrollJumpDelayMs: clampedDelay,
    });
  }

  async writeHighEfficiency(
    cfg: SenseiRivalHighEfficiencyConfig,
  ): Promise<DeviceShadowStateRecord> {
    await this.writeOpcode(encodeSenseiRivalHighEfficiencyWrite(cfg), {
      settleMs: RATE_CMD_SETTLE_MS,
    });
    return this.updatePersistedSettings({
      highEfficiencyThresholdPercent: cfg.batteryThresholdPercent,
      highEfficiencyRateCode: cfg.rateCode,
    });
  }

  async writeSleepTimerMinutes(minutes: number): Promise<DeviceShadowStateRecord> {
    const clamped = Math.max(1, Math.min(20, Math.round(minutes)));
    await this.writeOpcode(encodeSenseiRivalSleepTimerWrite(clamped));
    return this.updatePersistedSettings({ sleepMinutes: clamped });
  }

  async writeLedIndicatorMode(mode: SenseiRivalLedIndicatorMode): Promise<DeviceShadowStateRecord> {
    await this.writeOpcode(encodeSenseiRivalLedIndicatorWrite(mode));
    return this.updatePersistedSettings({ ledIndicatorMode: mode });
  }

  async commitFlash(): Promise<void> {
    await this.writeOpcode(encodeSenseiRivalFlashSave());
  }

  subscribeAsyncEvents(listener: (ev: SenseiRivalAsyncEvent) => void): () => void {
    const asyncTransport = this.ctx.asyncTransport;
    if (!asyncTransport) return () => undefined;
    return asyncTransport.onInputReport((frame) => {
      const parsed = parseSenseiRivalAsyncEvent(frame.data);
      if (parsed) listener(parsed);
    });
  }
}
