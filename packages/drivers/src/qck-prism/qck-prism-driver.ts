import type { DeviceShadowStateRecord, RgbColorRecord } from "@webgg/core";
import type { DriverContext } from "../capabilities.js";

export const DEFAULT_QCK_PRISM_RGB: readonly [RgbColorRecord, RgbColorRecord] = [
  { r: 255, g: 82, b: 0 },
  { r: 0, g: 168, b: 255 },
];

export interface MousematDriverCapabilities {
  readonly kind: "mousemat";
  readonly rgbZonesCount: 2;
  readShadow(): Promise<DeviceShadowStateRecord | null>;
  writeTwoZoneRgb(
    zones: readonly [RgbColorRecord, RgbColorRecord],
  ): Promise<DeviceShadowStateRecord>;
  applyStaticRgb(color: RgbColorRecord): Promise<DeviceShadowStateRecord>;
  setGlobalBrightness(level: number): Promise<void>;
}

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

function normalizeZones(
  zones: readonly [RgbColorRecord, RgbColorRecord],
): readonly [RgbColorRecord, RgbColorRecord] {
  return [
    { r: clampByte(zones[0].r), g: clampByte(zones[0].g), b: clampByte(zones[0].b) },
    { r: clampByte(zones[1].r), g: clampByte(zones[1].g), b: clampByte(zones[1].b) },
  ];
}

export class QckPrismDriver implements MousematDriverCapabilities {
  readonly kind = "mousemat" as const;
  readonly rgbZonesCount = 2 as const;

  constructor(private readonly ctx: DriverContext) {}

  async readShadow(): Promise<DeviceShadowStateRecord | null> {
    return this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
  }

  async writeTwoZoneRgb(
    zones: readonly [RgbColorRecord, RgbColorRecord],
  ): Promise<DeviceShadowStateRecord> {
    const normalized = normalizeZones(zones);
    const [z0, z1] = normalized;

    // OpenRGB QCK Mat protocol uses 525-byte wire Feature (ReportID 0x00 + 524B payload)
    // and 65-byte wire Output (ReportID 0x00 + 64B payload). WebHID strips ReportID 0x00,
    // shifting payload offsets by -1.
    const featurePayload = new Uint8Array(524);
    featurePayload[0x00] = 0x0e;
    featurePayload[0x01] = 0x00;
    featurePayload[0x02] = 0x02;
    featurePayload[0x03] = 0x00;

    // Zone 0 (top/left perimeter LEDs)
    featurePayload[0x04] = z0.r;
    featurePayload[0x05] = z0.g;
    featurePayload[0x06] = z0.b;
    featurePayload[0x07] = 0xff;
    featurePayload[0x08] = 0x32;
    featurePayload[0x09] = 0xc8;
    featurePayload[0x0d] = 0x01;

    // Zone 1 (bottom/right perimeter LEDs)
    featurePayload[0x10] = z1.r;
    featurePayload[0x11] = z1.g;
    featurePayload[0x12] = z1.b;
    featurePayload[0x13] = 0xff;
    featurePayload[0x14] = 0x32;
    featurePayload[0x15] = 0xc8;
    featurePayload[0x18] = 0x01;

    featurePayload[0x19] = 0x01;
    featurePayload[0x1b] = 0x01;

    await this.ctx.gate.runExclusive(async (session) => {
      await session.sendNoReply({
        reportType: "feature",
        payload: featurePayload,
        settleDelayMs: 12,
      });

      const outputPayload = new Uint8Array(64);
      outputPayload[0x00] = 0x0d;

      await session.sendNoReply({
        reportType: "output",
        payload: outputPayload,
        settleDelayMs: 8,
      });
    });

    const existing = await this.ctx.localStore.getDeviceShadow(this.ctx.logicalId);
    return this.ctx.localStore.saveDeviceShadow({
      logicalId: this.ctx.logicalId,
      deviceFamily: "mousemat-qck-prism",
      firstWriteConfirmed: existing?.firstWriteConfirmed ?? true,
      dpiStages: existing?.dpiStages ?? [],
      activeDpiIndex: existing?.activeDpiIndex ?? 0,
      pollingWirelessHz: existing?.pollingWirelessHz ?? 1000,
      pollingWiredHz: existing?.pollingWiredHz ?? 1000,
      rgbZones: normalized,
    });
  }

  async applyStaticRgb(color: RgbColorRecord): Promise<DeviceShadowStateRecord> {
    return this.writeTwoZoneRgb([color, color]);
  }

  async setGlobalBrightness(level: number): Promise<void> {
    const clamped = clampByte(level);
    await this.ctx.gate.runExclusive(async (session) => {
      const brightPayload = new Uint8Array(64);
      brightPayload[0] = 0x0c;
      brightPayload[1] = 0x00;
      brightPayload[2] = clamped;
      await session.sendNoReply({
        reportType: "output",
        payload: brightPayload,
        settleDelayMs: 12,
      });

      const commitPayload = new Uint8Array(64);
      commitPayload[0] = 0x0d;
      await session.sendNoReply({
        reportType: "output",
        payload: commitPayload,
        settleDelayMs: 8,
      });
    });
  }
}
