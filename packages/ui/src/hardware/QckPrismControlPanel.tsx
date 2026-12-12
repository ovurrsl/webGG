import type { Locale } from "@webgg/core";
import type { RgbColor } from "@webgg/drivers";
import type { StreamingPolicyMode } from "@webgg/effects";
import {
  DeviceProductImage,
  GlassBandHeader,
  SpatialLeaderOverlay,
  StatusPill,
  StreamingPolicyBar,
} from "../primitives/Primitives.js";
import { Button, Card, Chip, Surface } from "../primitives/ui-kit.js";

export interface QckPrismControlPanelProps {
  readonly locale: Locale;
  readonly displayName?: string | undefined;
  readonly rgbZones: readonly [RgbColor, RgbColor];
  readonly brightness?: number | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly streamingActive?: boolean | undefined;
  readonly streamingPaused?: boolean | undefined;
  readonly onWriteTwoZoneRgb: (zones: readonly [RgbColor, RgbColor]) => void;
  readonly onApplyStaticRgb?: ((color: RgbColor) => void) | undefined;
  readonly onSetBrightness?: ((level: number) => void) | undefined;
  readonly onChangeStreamingPolicy?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onToggleStreaming?: ((active: boolean) => void) | undefined;
}

const QCK_BRIGHTNESS_STEPS = [
  { value: 0x00, label: "0%" },
  { value: 0x55, label: "33%" },
  { value: 0xaa, label: "66%" },
  { value: 0xff, label: "100%" },
] as const;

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
  displayName = "QcK Prism Cloth XL",
  rgbZones,
  brightness = 0xff,
  streamingPolicy = "smartBattery",
  streamingActive = false,
  streamingPaused = false,
  onWriteTwoZoneRgb,
  onApplyStaticRgb,
  onSetBrightness,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: QckPrismControlPanelProps) {
  const zone0 = rgbZones[0];
  const zone1 = rgbZones[1];

  const zoneCards = [
    {
      idx: 0 as const,
      title: locale === "tr" ? "Bölge 1 · Sol & Üst Kenar" : "Zone 1 · Left & Top Edge",
      color: zone0,
    },
    {
      idx: 1 as const,
      title: locale === "tr" ? "Bölge 2 · Sağ & Alt Kenar" : "Zone 2 · Right & Bottom Edge",
      color: zone1,
    },
  ];

  const z1Css = `rgb(${zone0.r}, ${zone0.g}, ${zone0.b})`;
  const z2Css = `rgb(${zone1.r}, ${zone1.g}, ${zone1.b})`;

  return (
    <section
      aria-label={
        locale === "tr" ? "QcK Prism Çift Bölgeli RGB Kontrolü" : "QcK Prism 2-Zone RGB Control"
      }
      className="space-y-4"
    >
      <Card className="card--secondary p-1">
        <Card.Content className="px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <DeviceProductImage
                family="mousemat-qck-prism"
                category="mousepad"
                displayName={displayName}
                sizeClass="h-10 w-16 shrink-0"
                variant="framed"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    {displayName}
                  </h2>
                  <StatusPill tone="ok">Wave 2 · 2-Zone RGB</StatusPill>
                </div>
                <p className="text-xs text-muted truncate">
                  {locale === "tr"
                    ? "Çift bölgeli 360° ışık tüpü canlı RGB kontrolü (0x0E Özellik + 0x0C Parlaklık + 0x0D Uygulama)."
                    : "Live dual-zone 360° light-guide RGB control (0x0E Feature + 0x0C Brightness + 0x0D Output)."}
                </p>
              </div>
            </div>

            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                if (onApplyStaticRgb) {
                  onApplyStaticRgb(zone0);
                } else {
                  onWriteTwoZoneRgb([zone0, zone0]);
                }
              }}
            >
              {locale === "tr" ? "Bölge 1'i İki Tarafa Eşitle" : "Sync Zone 1 to Both"}
            </Button>
          </div>
        </Card.Content>
      </Card>

      <div className="webgg-studio-stage">
        <div className="webgg-stage-left">
          <Card className="p-1">
            <GlassBandHeader
              tone="indigo"
              title={
                locale === "tr"
                  ? "Hazır Sahneler & Parlaklık (0x0C)"
                  : "Presets & Brightness (0x0C)"
              }
              subtitle={`${rgbToHex(zone0)} · ${rgbToHex(zone1)}`}
            />
            <Card.Content className="space-y-4 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {QCK_DUO_SCENES.map((scene) => (
                  <Button
                    key={scene.id}
                    size="sm"
                    variant="secondary"
                    onPress={() => onWriteTwoZoneRgb(scene.zones)}
                  >
                    {locale === "tr" ? scene.labelTr : scene.labelEn}
                  </Button>
                ))}
              </div>
              {onSetBrightness && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-muted block">
                    {locale === "tr" ? "Parlaklık (0x0C):" : "Brightness (0x0C):"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QCK_BRIGHTNESS_STEPS.map((step) => (
                      <Button
                        key={step.value}
                        size="sm"
                        variant={brightness === step.value ? "primary" : "secondary"}
                        onPress={() => onSetBrightness(step.value)}
                      >
                        {step.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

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
            </Card.Content>
          </Card>
        </div>

        <div className="webgg-stage-center py-4 lg:py-8">
          <div className="relative flex flex-col items-center justify-center w-full py-6 sm:py-10">
            <div className="webgg-hero-core" aria-hidden="true" />
            <div className="webgg-hero-ring" aria-hidden="true" />
            <div
              className="relative z-10 w-full rounded-3xl p-5 sm:p-6 flex flex-col items-center justify-center gap-4 overflow-hidden bg-[#101422]/45 backdrop-blur-md"
              style={{
                borderWidth: "3px",
                borderStyle: "solid",
                borderColor: `${z1Css} ${z2Css} ${z2Css} ${z1Css}`,
                boxShadow: `-18px -14px 48px -18px ${z1Css}, 18px 14px 48px -18px ${z2Css}`,
              }}
              role="img"
              aria-label={`QcK Prism live 2-zone glow: ${rgbToHex(zone0)} and ${rgbToHex(zone1)}`}
            >
              <div className="w-full flex items-center justify-between gap-2 z-10">
                <Chip size="sm" variant="soft" color="accent">
                  <Chip.Label>
                    {locale === "tr" ? "BÖLGE 1 · SOL VE ÜST" : "ZONE 1 · LEFT & TOP"}
                  </Chip.Label>
                </Chip>
                <span className="font-mono text-xs text-white/80">{rgbToHex(zone0)}</span>
              </div>

              <DeviceProductImage
                family="mousemat-qck-prism"
                category="mousepad"
                displayName={displayName}
                sizeClass="h-52 w-80 sm:h-60 sm:w-96 webgg-hero-prod relative z-10"
                variant="floating"
              />

              <div className="w-full flex items-center justify-between gap-2 z-10">
                <span className="font-mono text-xs text-white/80">{rgbToHex(zone1)}</span>
                <Chip size="sm" variant="soft" color="default">
                  <Chip.Label>
                    {locale === "tr" ? "BÖLGE 2 · SAĞ VE ALT" : "ZONE 2 · RIGHT & BOTTOM"}
                  </Chip.Label>
                </Chip>
              </div>
            </div>
            <SpatialLeaderOverlay variant="mousepad" />
          </div>
        </div>

        <div className="webgg-stage-right">
          <Card className="p-1">
            <GlassBandHeader
              tone="violet"
              title={
                locale === "tr" ? "Çift Bölgeli Aydınlatma & Önizleme" : "2-Zone Lighting & Preview"
              }
              subtitle={`${rgbToHex(zone0)} · ${rgbToHex(zone1)}`}
            />
            <Card.Content className="space-y-3 pt-3">
              {zoneCards.map((zc) => (
                <Surface
                  key={zc.idx}
                  variant="secondary"
                  className="rounded-2xl border border-border space-y-3 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{zc.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted">{rgbToHex(zc.color)}</span>
                      <input
                        type="color"
                        aria-label={zc.title}
                        className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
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
                        <Button
                          key={swatch.label}
                          size="sm"
                          variant={matched ? "primary" : "tertiary"}
                          onPress={() => {
                            const nextZones: readonly [RgbColor, RgbColor] =
                              zc.idx === 0 ? [swatch.color, zone1] : [zone0, swatch.color];
                            onWriteTwoZoneRgb(nextZones);
                          }}
                        >
                          {swatch.label}
                        </Button>
                      );
                    })}
                  </div>
                </Surface>
              ))}
            </Card.Content>
          </Card>
        </div>
      </div>
    </section>
  );
}
