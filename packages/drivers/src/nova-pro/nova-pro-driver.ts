import type {
  DriverContext,
  HeadsetDriverCapabilities,
  NovaProLineOutStreamMix,
  NovaProOledPackable,
  NovaProStatus,
} from "../capabilities.js";

export const NOVA_AUTO_OFF_MINUTES = [0, 1, 5, 10, 15, 30, 60] as const;

/** Encodes minutes into Base Station `0xC1` discrete auto-off enum index (`0..6`). */
export function encodeNovaAutoOffEnum(minutes: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < NOVA_AUTO_OFF_MINUTES.length; i++) {
    const candidate = NOVA_AUTO_OFF_MINUTES[i] ?? 0;
    const dist = Math.abs(minutes - candidate);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Decodes `0xB0[11]` auto-off enum index (`0..6`) back to minutes. */
export function decodeNovaAutoOffMinutes(enumIdx: number): number {
  return NOVA_AUTO_OFF_MINUTES[enumIdx] ?? enumIdx;
}

function clampPercent(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function normalizeSidetoneByte(val: number | undefined): 0 | 1 | 2 | 3 {
  if (val === 1 || val === 2 || val === 3) return val;
  return 0;
}

/**
 * Clean-room driver for Arctis Nova Pro Wireless PC/PS Base Station (`0x12E0`).
 * Strictly uses `ReportID 0x06` (`COL01 0xFFC0`) with verified `-1` payload offset and
 * optional `ReportID 0x07` (`COL02 0xFF00`) event stream (`Karar 4/8 Seçenek B`).
 * Sonar hijack commands (`0x8D 0x01` / `0x49 0x01`) are NEVER issued.
 */
export class NovaProDriver implements HeadsetDriverCapabilities {
  readonly family = "headset-nova-pro" as const;
  private readonly ctx: DriverContext;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  async readStatus(): Promise<NovaProStatus> {
    return this.ctx.gate.runExclusive(async (session) => {
      const b0 = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0xb0]),
        expectedOpcode: 0xb0,
        timeoutMs: 2500,
      });

      const bluetoothStartup = (b0.data[1] ?? 0) === 0x01;
      const btCallRaw = b0.data[2] ?? 0;
      const bluetoothCallAutoMode: NonNullable<NovaProStatus["bluetoothCallAutoMode"]> =
        btCallRaw === 0x01 ? "attenuate12db" : btCallRaw === 0x02 ? "mute" : "none";
      const headsetBatteryBars = b0.data[5] ?? 0;
      const dockBatteryBars = b0.data[6] ?? 0;
      const transparencyRaw = b0.data[7] ?? 0;
      const micMuted = (b0.data[8] ?? 0) !== 0;
      const ancRaw = b0.data[9] ?? 0;
      const micLedBrightness = b0.data[10] ?? 0;
      const autoOffMinutes = decodeNovaAutoOffMinutes(b0.data[11] ?? 0);
      const wirelessSpeedRaw = b0.data[12] ?? 0;
      const wirelessSpeedMode: NonNullable<NovaProStatus["wirelessSpeedMode"]> =
        wirelessSpeedRaw === 0x01 ? "range" : wirelessSpeedRaw === 0x00 ? "speed" : "unknown";
      const powerByte = b0.data[14] ?? 0;

      const eqReply = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0x20]),
        expectedOpcode: 0x20,
        timeoutMs: 2500,
      });

      const wheelVolumeByte = eqReply.data[2] ?? null;
      const gainRaw = eqReply.data[3] ?? 0;
      const gainMode: NovaProStatus["gainMode"] = gainRaw === 0x01 ? "low" : "high";
      const eqPreset = eqReply.data[5] ?? 0;
      const eqBandsDb: number[] = [];
      for (let i = 0; i < 10; i++) {
        const raw = eqReply.data[6 + i];
        if (raw === undefined || raw > 40) {
          eqBandsDb.push(0);
        } else {
          eqBandsDb.push(Math.round((raw - 20) / 2));
        }
      }
      const micVolRaw = eqReply.data[16] ?? 0;
      const micVolume = micVolRaw >= 1 && micVolRaw <= 10 ? micVolRaw : 10;
      const sidetoneLevel = normalizeSidetoneByte(eqReply.data[17]);
      const lineOutRaw = eqReply.data[18] ?? 0;
      const lineOutMode: NovaProStatus["lineOutMode"] =
        lineOutRaw === 0x02 ? "stream" : lineOutRaw === 0x01 ? "speakers" : undefined;
      const mainStreamByte = eqReply.data[21];
      const auxStreamByte = eqReply.data[23];
      const micStreamByte = eqReply.data[24];
      const lineOutStreamMix: NovaProLineOutStreamMix | undefined =
        eqReply.data.length >= 25 &&
        (lineOutMode === "stream" ||
          (mainStreamByte ?? 0) > 0 ||
          (auxStreamByte ?? 0) > 0 ||
          (micStreamByte ?? 0) > 0)
          ? {
              mainLeft: clampPercent(mainStreamByte ?? 100),
              mainRight: clampPercent(mainStreamByte ?? 100),
              aux: clampPercent(auxStreamByte ?? 100),
              mic: clampPercent(micStreamByte ?? 100),
            }
          : undefined;

      let oledDimTimer: number | undefined;
      let oledBrightness: number | undefined;
      let homeScreenType: NovaProStatus["homeScreenType"];
      try {
        const uxReply = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([0x80]),
          expectedOpcode: 0x80,
          timeoutMs: 200,
        });
        oledDimTimer = uxReply.data[1];
        const uxBright = uxReply.data[2];
        if (uxBright !== undefined && uxBright >= 1 && uxBright <= 10) {
          oledBrightness = uxBright;
        }
        if (uxReply.data.length >= 5) {
          homeScreenType = uxReply.data[4] === 0x01 ? "simple" : "detailed";
        }
      } catch {
        // Optional UX settings readback (0x80); partial mocks or older responders may omit it
      }

      const ancMode: NovaProStatus["ancMode"] =
        ancRaw !== 0 ? "anc" : transparencyRaw !== 0 ? "transparency" : "off";

      return {
        connectionState:
          powerByte === 0x08 || powerByte === 0x02 ? "connected" : "connected_sleeping",
        headsetBatteryBars,
        headsetBatteryPercent:
          headsetBatteryBars >= 0 && headsetBatteryBars <= 8
            ? Math.round((headsetBatteryBars / 8) * 100)
            : 0,
        dockBatteryBars,
        powerByte,
        micMuted,
        ancMode,
        transparencyLevel: transparencyRaw,
        sidetoneLevel,
        wheelVolumeByte,
        eqPreset,
        eqBandsDb,
        autoOffMinutes,
        micVolume,
        micLedBrightness,
        gainMode,
        wirelessSpeedMode,
        lineOutMode,
        lineOutStreamMix,
        bluetoothStartup,
        bluetoothCallAutoMode,
        homeScreenType,
        oledBrightness,
        oledDimTimer,
      };
    });
  }

  async setSidetone(level: 0 | 1 | 2 | 3): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x39, level]),
      settleDelayMs: 50,
    });
  }

  async setAncMode(mode: "off" | "anc" | "transparency", transparencyLevel = 5): Promise<void> {
    await this.ctx.gate.runExclusive(async (session) => {
      if (mode === "anc") {
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xbd, 0x01]),
          settleDelayMs: 50,
        });
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xb9, 0x00]),
          settleDelayMs: 50,
        });
      } else if (mode === "transparency") {
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xbd, 0x00]),
          settleDelayMs: 50,
        });
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xb9, Math.max(1, Math.min(10, transparencyLevel))]),
          settleDelayMs: 50,
        });
      } else {
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xbd, 0x00]),
          settleDelayMs: 50,
        });
        await session.sendNoReply({
          reportType: "output",
          payload: new Uint8Array([0xb9, 0x00]),
          settleDelayMs: 50,
        });
      }
    });
  }

  async setCustomEq(bandsDb: readonly number[]): Promise<void> {
    if (bandsDb.length !== 10) {
      throw new Error(`Nova Pro requires 10 EQ bands (got ${bandsDb.length}).`);
    }
    const payload = new Uint8Array(11);
    payload[0] = 0x33;
    for (let i = 0; i < 10; i++) {
      const db = Math.max(-10, Math.min(10, bandsDb[i] ?? 0));
      payload[1 + i] = Math.round(2 * (10 + db));
    }
    await this.ctx.gate.runExclusive(async (session) => {
      await session.sendNoReply({
        reportType: "output",
        payload,
        settleDelayMs: 50,
      });
      await session.sendNoReply({
        reportType: "output",
        payload: new Uint8Array([0x2e, 0x04]),
        settleDelayMs: 50,
      });
    });
  }

  async setEqPreset(presetIndex: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x2e, Math.max(0, Math.min(5, presetIndex))]),
      settleDelayMs: 50,
    });
  }

  async setAutoOffMinutes(minutes: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xc1, encodeNovaAutoOffEnum(minutes)]),
      settleDelayMs: 50,
    });
  }

  async setMicVolume(level: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x37, Math.max(1, Math.min(10, Math.round(level)))]),
      settleDelayMs: 50,
    });
  }

  async setMicLedBrightness(level: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xbf, Math.max(0, Math.min(10, level))]),
      settleDelayMs: 50,
    });
  }

  async setGainMode(mode: "low" | "high"): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x27, mode === "low" ? 0x01 : 0x02]),
      settleDelayMs: 50,
    });
  }

  async setWirelessSpeedMode(mode: "speed" | "range"): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xc3, mode === "speed" ? 0x00 : 0x01]),
      settleDelayMs: 50,
    });
  }

  async setLineOutMode(mode: "speakers" | "stream"): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x43, mode === "speakers" ? 0x01 : 0x02]),
      settleDelayMs: 50,
    });
  }

  async setLineOutStreamMix(mix: NovaProLineOutStreamMix): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([
        0x47,
        clampPercent(mix.mainLeft),
        0x00,
        clampPercent(mix.aux),
        clampPercent(mix.mic),
      ]),
      settleDelayMs: 50,
    });
  }

  async setBluetoothStartup(enabled: boolean): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xb2, enabled ? 0x01 : 0x00]),
      settleDelayMs: 50,
    });
  }

  async setBluetoothCallAutoMode(mode: "none" | "attenuate12db" | "mute"): Promise<void> {
    const code = mode === "attenuate12db" ? 0x01 : mode === "mute" ? 0x02 : 0x00;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0xb3, code]),
      settleDelayMs: 50,
    });
  }

  async setHomeScreenType(mode: "detailed" | "simple"): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x89, mode === "simple" ? 0x01 : 0x00]),
      settleDelayMs: 50,
    });
  }

  async setOledBrightness(level: number): Promise<void> {
    const clamped = Math.max(1, Math.min(10, Math.round(level)));
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x85, clamped]),
      settleDelayMs: 50,
    });
  }

  async setOledDimTimeout(level: number): Promise<void> {
    const clamped = Math.max(0, Math.min(10, Math.round(level)));
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x83, clamped]),
      settleDelayMs: 50,
    });
  }

  async saveOnboard(): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x09, 0x00]),
      settleDelayMs: 50,
    });
  }

  async drawBaseStationOled(oled: NovaProOledPackable): Promise<void> {
    const [leftStrip, rightStrip] = oled.packNovaProFeatureStrips();
    await this.ctx.gate.runExclusive(async (session) => {
      await session.sendNoReply({
        reportType: "feature",
        payload: leftStrip,
        settleDelayMs: 50,
      });
      await session.sendNoReply({
        reportType: "feature",
        payload: rightStrip,
        settleDelayMs: 50,
      });
    });
  }

  async restoreBaseStationOled(): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x95]),
      settleDelayMs: 50,
    });
  }

  subscribeSyncEvents(
    listener: (event: { readonly kind: "battery" | "volume"; readonly value: number }) => void,
  ): () => void {
    const syncTransport = this.ctx.asyncTransport;
    if (!syncTransport) return () => undefined;
    return syncTransport.onInputReport((frame) => {
      const b0 = frame.data[0] ?? 0;
      if (b0 === 0xb7) {
        listener({ kind: "battery", value: frame.data[1] ?? 0 });
      } else if (b0 === 0x25) {
        listener({ kind: "volume", value: frame.data[1] ?? 0 });
      }
    });
  }
}
