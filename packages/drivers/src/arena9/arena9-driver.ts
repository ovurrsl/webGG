import type {
  Arena9Status,
  DriverContext,
  RgbColor,
  SpeakerDriverCapabilities,
} from "../capabilities.js";

export const DEFAULT_ARENA9_CHANNELS: readonly [number, number, number, number, number, number] = [
  100, 100, 100, 80, 80, 100,
];

export const DEFAULT_ARENA9_RGB: readonly [RgbColor, RgbColor, RgbColor, RgbColor] = [
  { r: 0, g: 255, b: 255 },
  { r: 0, g: 255, b: 255 },
  { r: 0, g: 255, b: 255 },
  { r: 0, g: 255, b: 255 },
];

export const DEFAULT_ARENA9_STATUS: Arena9Status = {
  firmware: null,
  eqPreset: 0,
  eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  surroundUpmix: false,
  surroundChannels: [...DEFAULT_ARENA9_CHANNELS],
  oledBrightness: 5,
  oledDimTimeout: 1,
  lightingIdleTimeout: 0,
};

function clampByteRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function parseArena9Firmware(data: Uint8Array): string | null {
  const parts: string[] = [];
  let cur = "";
  for (let i = 1; i < data.length; i++) {
    const b = data[i] ?? 0;
    if (b === 0x00) {
      if (cur.trim().length > 0) {
        parts.push(cur.trim());
        cur = "";
      }
      continue;
    }
    if (b >= 0x20 && b <= 0x7e) {
      cur += String.fromCharCode(b);
    }
  }
  if (cur.trim().length > 0) {
    parts.push(cur.trim());
  }
  return parts.length > 0 ? parts.slice(0, 4).join("/") : null;
}

/**
 * Live-captured USB HID driver for SteelSeries Arena 9 (`0x1A05`, `ReportID 0x06`, 64-byte Output/Input).
 * Bootloader `0x1A06` and any firmware-flash opcodes remain permanently blocked by `SafetyFirewall`.
 */
export class Arena9Driver implements SpeakerDriverCapabilities {
  readonly family = "audio-arena-9" as const;
  private readonly ctx: DriverContext;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  async readStatus(): Promise<Arena9Status> {
    return this.ctx.gate.runExclusive(async (session) => {
      let firmware: string | null = null;
      let eqBandsDb: number[] = [...DEFAULT_ARENA9_STATUS.eqBandsDb];
      let surroundChannels: number[] = [...DEFAULT_ARENA9_CHANNELS];
      let surroundUpmix = false;
      let oledBrightness = DEFAULT_ARENA9_STATUS.oledBrightness;
      let oledDimTimeout = DEFAULT_ARENA9_STATUS.oledDimTimeout;
      let successfulReads = 0;

      try {
        const fwReply = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([0x10]),
          expectedOpcode: 0x10,
          timeoutMs: 250,
        });
        firmware = parseArena9Firmware(fwReply.data);
        successfulReads++;
      } catch {
        // Optional readback fallback for partial mocks
      }

      try {
        const eqReply = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([0x20]),
          expectedOpcode: 0x20,
          timeoutMs: 250,
        });
        const decodedBands: number[] = [];
        for (let i = 0; i < 10; i++) {
          const raw = eqReply.data[4 + i];
          if (raw === undefined || raw > 40) {
            decodedBands.push(0);
          } else {
            decodedBands.push(Math.round((raw - 20) / 2));
          }
        }
        eqBandsDb = decodedBands;

        if (eqReply.data.length >= 23) {
          surroundChannels = [
            clampByteRange(eqReply.data[17] ?? 100, 0, 100),
            clampByteRange(eqReply.data[18] ?? 100, 0, 100),
            clampByteRange(eqReply.data[19] ?? 100, 0, 100),
            clampByteRange(eqReply.data[20] ?? 80, 0, 100),
            clampByteRange(eqReply.data[21] ?? 80, 0, 100),
            clampByteRange(eqReply.data[22] ?? 100, 0, 100),
          ];
        }
        if (eqReply.data.length >= 25) {
          surroundUpmix = (eqReply.data[24] ?? 0) !== 0;
        }
        successfulReads++;
      } catch {
        // Optional readback fallback for partial mocks
      }

      try {
        const uxReply = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([0x80]),
          expectedOpcode: 0x80,
          timeoutMs: 250,
        });
        if (uxReply.data.length >= 3) {
          oledDimTimeout = clampByteRange(uxReply.data[1] ?? 1, 0, 10);
          oledBrightness = clampByteRange(uxReply.data[2] ?? 5, 1, 10);
        }
        successfulReads++;
      } catch {
        // Optional readback fallback for partial mocks
      }

      if (successfulReads === 0) {
        throw new Error("Arena 9 status read failed.");
      }

      return {
        firmware,
        eqPreset: 0,
        eqBandsDb,
        surroundUpmix,
        surroundChannels,
        oledBrightness,
        oledDimTimeout,
        lightingIdleTimeout: 0,
      };
    });
  }

  async setEqPreset(presetIndex: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x2e, clampByteRange(presetIndex, 0, 5)]),
      settleDelayMs: 40,
    });
  }

  async setCustomEq(bandsDb: readonly number[]): Promise<void> {
    if (bandsDb.length !== 10) {
      throw new Error(`Arena 9 requires 10 EQ bands (got ${bandsDb.length}).`);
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
        settleDelayMs: 40,
      });
      await session.sendNoReply({
        reportType: "output",
        payload: new Uint8Array([0x2e, 0x05]),
        settleDelayMs: 40,
      });
    });
  }

  async setSurroundUpmix(enabled: boolean): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x51, enabled ? 0x01 : 0x00]),
      settleDelayMs: 40,
    });
  }

  async setSurroundChannels(channels: readonly number[]): Promise<void> {
    if (channels.length !== 6) {
      throw new Error(`Arena 9 requires 6 surround channel volumes (got ${channels.length}).`);
    }
    const payload = new Uint8Array(7);
    payload[0] = 0x4b;
    for (let i = 0; i < 6; i++) {
      payload[1 + i] = clampByteRange(channels[i] ?? 100, 0, 100);
    }
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 40,
    });
  }

  async setOledBrightness(level: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x85, clampByteRange(level, 1, 10)]),
      settleDelayMs: 40,
    });
  }

  async setOledDimTimeout(level: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x83, clampByteRange(level, 0, 10)]),
      settleDelayMs: 40,
    });
  }

  async setLightingIdleTimeout(level: number): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x8f, clampByteRange(level, 0, 10)]),
      settleDelayMs: 40,
    });
  }

  async writeFourZoneRgb(zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor]): Promise<void> {
    const payload = new Uint8Array(14);
    payload[0] = 0xa7;
    payload[1] = 0x0f;
    for (let i = 0; i < 4; i++) {
      const c = zones[i] ?? { r: 0, g: 0, b: 0 };
      const off = 2 + i * 3;
      payload[off] = clampByteRange(c.r, 0, 255);
      payload[off + 1] = clampByteRange(c.g, 0, 255);
      payload[off + 2] = clampByteRange(c.b, 0, 255);
    }
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 25,
    });
  }

  async saveOnboard(): Promise<void> {
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([0x09, 0x00]),
      settleDelayMs: 50,
    });
  }
}
