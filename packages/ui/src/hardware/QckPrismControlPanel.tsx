import type { Locale } from "@webgg/core";
import type { RgbColor } from "@webgg/drivers";
import type { StreamingPolicyMode } from "@webgg/effects";
import { useId } from "react";
import { GlassCard, StatusPill, StreamingPolicyBar } from "../primitives/Primitives.js";

export interface QckPrismControlPanelProps {
  readonly locale: Locale;
  readonly displayName?: string | undefined;
  readonly rgbZones: readonly [RgbColor, RgbColor];
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly streamingActive?: boolean | undefined;
  readonly streamingPaused?: boolean | undefined;
  readonly onWriteTwoZoneRgb: (zones: readonly [RgbColor, RgbColor]) => void;
  readonly onApplyStaticRgb?: ((color: RgbColor) => void) | undefined;
  readonly onChangeStreamingPolicy?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onToggleStreaming?: ((active: boolean) => void) | undefined;
}

const QCK_SWATCHES: readonly {
  readonly label: string;
  readonly color: RgbColor;
}[] = [
  { label: "SS Orange", color: { r: 255, g: 82, b: 0 } },
  { label: "Prism Cyan", color: { r: 0, g: 168, b: 255 } },
  { label: "Aurora Violet", color: { r: 167, g: 139, b: 250 } },
  { label: "Emerald", color: { r: 52, g: 211, b: 153 } },
  { label: "Crimson", color: { r: 244, g: 63, b: 94 } },
  { label: "Off", color: { r: 0, g: 0, b: 0 } },
];

const QCK_DUO_SCENES: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
  readonly zones: readonly [RgbColor, RgbColor];
}[] = [
  {
    id: "brand-duo",
    labelTr: "Turuncu + Buz",
    labelEn: "Orange + Ice",
    zones: [
      { r: 255, g: 82, b: 0 },
      { r: 0, g: 168, b: 255 },
    ],
  },
  {
    id: "cyber-prism",
    labelTr: "Camgöbeği + Mor",
    labelEn: "Cyan + Violet",
    zones: [
      { r: 34, g: 211, b: 238 },
      { r: 167, g: 139, b: 250 },
    ],
  },
  {
    id: "stealth-off",
    labelTr: "Tüm LED'ler Kapalı",
    labelEn: "Stealth Off",
    zones: [
      { r: 0, g: 0, b: 0 },
      { r: 0, g: 0, b: 0 },
    ],
  },
];

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 255, g: 82, b: 0 };
  return {
    r: Number.parseInt(clean.slice(0, 2), 16) || 0,
    g: Number.parseInt(clean.slice(2, 4), 16) || 0,
    b: Number.parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function rgbToHex(c: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

export function QckPrismControlPanel({
  locale,
  displayName = "SteelSeries QcK Prism Cloth XL",
  rgbZones,
  streamingPolicy = "smartBattery",
  streamingActive = false,
  streamingPaused = false,
  onWriteTwoZoneRgb,
  onApplyStaticRgb,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: QckPrismControlPanelProps) {
  const zone0InputId = useId();
  const zone1InputId = useId();
  const zone0 = rgbZones[0];
  const zone1 = rgbZones[1];

  const zoneCards = [
    {
      idx: 0 as const,
      inputId: zone0InputId,
      title: locale === "tr" ? "Bölge 1 · Sol & Üst Kenar" : "Zone 1 · Left & Top Edge",
      color: zone0,
    },
    {
      idx: 1 as const,
      inputId: zone1InputId,
      title: locale === "tr" ? "Bölge 2 · Sağ & Alt Kenar" : "Zone 2 · Right & Bottom Edge",
      color: zone1,
    },
  ];

  return (
    <section
      className="space-y-4"
      aria-label={
        locale === "tr" ? "QcK Prism Çift Bölgeli RGB Kontrolü" : "QcK Prism 2-Zone RGB Control"
      }
    >
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">{displayName}</h2>
            <p className="text-xs webgg-muted">
              {locale === "tr"
                ? "Çift bölgeli 360° ışık tüpü canlı RGB kontrolü (0x0E Özellik + 0x0D Uygulama)."
                : "Live dual-zone 360° light-guide RGB control (0x0E Feature + 0x0D Output)."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="ok">Wave 2 · 2-Zone RGB</StatusPill>
            <button
              type="button"
              className="webgg-btn px-2.5 py-1 text-xs"
              onClick={() => {
                if (onApplyStaticRgb) {
                  onApplyStaticRgb(zone0);
                } else {
                  onWriteTwoZoneRgb([zone0, zone0]);
                }
              }}
            >
              {locale === "tr" ? "Bölge 1'i İki Tarafa Eşitle" : "Sync Zone 1 to Both"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {QCK_DUO_SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              className="webgg-btn px-3 py-1.5 text-xs"
              onClick={() => onWriteTwoZoneRgb(scene.zones)}
            >
              {locale === "tr" ? scene.labelTr : scene.labelEn}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {zoneCards.map((zc) => (
            <div key={zc.idx} className="webgg-key-item space-y-2.5 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={zc.inputId} className="text-xs font-semibold">
                  {zc.title}
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs webgg-muted">{rgbToHex(zc.color)}</span>
                  <input
                    id={zc.inputId}
                    type="color"
                    className="webgg-color-input"
                    aria-label={zc.title}
                    value={rgbToHex(zc.color)}
                    onChange={(e) => {
                      const nextCol = hexToRgb(e.target.value);
                      const nextZones: readonly [RgbColor, RgbColor] =
                        zc.idx === 0 ? [nextCol, zone1] : [zone0, nextCol];
                      onWriteTwoZoneRgb(nextZones);
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QCK_SWATCHES.map((swatch) => {
                  const matched =
                    zc.color.r === swatch.color.r &&
                    zc.color.g === swatch.color.g &&
                    zc.color.b === swatch.color.b;
                  return (
                    <button
                      key={swatch.label}
                      type="button"
                      className="webgg-btn px-2 py-1 text-xs"
                      data-active={matched ? "true" : "false"}
                      onClick={() => {
                        const nextZones: readonly [RgbColor, RgbColor] =
                          zc.idx === 0 ? [swatch.color, zone1] : [zone0, swatch.color];
                        onWriteTwoZoneRgb(nextZones);
                      }}
                    >
                      {swatch.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <StreamingPolicyBar
          locale={locale}
          policy={streamingPolicy}
          streamingActive={streamingActive}
          paused={streamingPaused}
          onChangePolicy={onChangeStreamingPolicy ?? (() => undefined)}
          onToggleStreaming={onToggleStreaming ?? (() => undefined)}
          releaseLabel={
            locale === "tr" ? "Sabit 2-Bölge RGB'ye Dön" : "Release to Static 2-Zone RGB"
          }
          onReleaseToHardware={() => onWriteTwoZoneRgb([zone0, zone1])}
        />
      </GlassCard>
    </section>
  );
}
