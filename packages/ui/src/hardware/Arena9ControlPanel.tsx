import { Button, Card, Chip, Label, Separator, Slider, Surface } from "@heroui/react";
import type { Locale } from "@webgg/core";
import type { Arena9Status, RgbColor } from "@webgg/drivers";
import { AudioWaveform, Monitor, Palette, Speaker } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";

const EQ_LABELS = ["31", "62", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;
const ARENA9_EQ_PRESETS = ["Flat", "Bass", "Focus", "Smiley", "Warm", "Custom"] as const;

const SURROUND_CHANNEL_LABELS: readonly { readonly tr: string; readonly en: string }[] = [
  { tr: "Ön Sol (FL)", en: "Front Left (FL)" },
  { tr: "Ön Sağ (FR)", en: "Front Right (FR)" },
  { tr: "Merkez (C)", en: "Center (C)" },
  { tr: "Arka Sol (RL)", en: "Rear Left (RL)" },
  { tr: "Arka Sağ (RR)", en: "Rear Right (RR)" },
  { tr: "Subwoofer (Sub)", en: "Subwoofer (Sub)" },
];

const ARENA9_RGB_SCENES: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
  readonly zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
}[] = [
  {
    id: "prism-cyan",
    labelTr: "Prism Camgöbeği",
    labelEn: "Prism Cyan",
    zones: [
      { r: 0, g: 255, b: 255 },
      { r: 0, g: 255, b: 255 },
      { r: 0, g: 255, b: 255 },
      { r: 0, g: 255, b: 255 },
    ],
  },
  {
    id: "orange-violet",
    labelTr: "Turuncu + Mor",
    labelEn: "Orange + Violet",
    zones: [
      { r: 255, g: 82, b: 0 },
      { r: 255, g: 82, b: 0 },
      { r: 167, g: 139, b: 250 },
      { r: 167, g: 139, b: 250 },
    ],
  },
  {
    id: "stealth-off",
    labelTr: "LED Kapalı",
    labelEn: "LEDs Off",
    zones: [
      { r: 0, g: 0, b: 0 },
      { r: 0, g: 0, b: 0 },
      { r: 0, g: 0, b: 0 },
      { r: 0, g: 0, b: 0 },
    ],
  },
];

export type Arena9StudioTabId = "audio" | "rgb" | "oled";

export interface Arena9ControlPanelProps {
  readonly locale: Locale;
  readonly status: Arena9Status;
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
  readonly onChangeEqBands: (bandsDb: readonly number[]) => void;
  readonly onSetEqPreset: (presetIdx: number) => void;
  readonly onSetSurroundUpmix: (enabled: boolean) => void;
  readonly onChangeSurroundChannels: (channels: readonly number[]) => void;
  readonly onWriteFourZoneRgb: (zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor]) => void;
  readonly onSetLightingIdleTimeout: (level: number) => void;
  readonly onSetOledBrightness: (level: number) => void;
  readonly onSetOledDimTimeout: (level: number) => void;
  readonly onSaveOnboard: () => void;
}

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 0, g: 255, b: 255 };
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

export function Arena9ControlPanel({
  locale,
  status,
  rgbZones,
  onChangeEqBands,
  onSetEqPreset,
  onSetSurroundUpmix,
  onChangeSurroundChannels,
  onWriteFourZoneRgb,
  onSetLightingIdleTimeout,
  onSetOledBrightness,
  onSetOledDimTimeout,
  onSaveOnboard,
}: Arena9ControlPanelProps) {
  const [activeTab, setActiveTab] = useState<Arena9StudioTabId>("audio");
  const [focusZone, setFocusZone] = useState<"surround" | "eq">("surround");
  const [localOledBright, setLocalOledBright] = useState(status.oledBrightness);
  const [localOledDim, setLocalOledDim] = useState(status.oledDimTimeout);
  const [localLightingIdle, setLocalLightingIdle] = useState(status.lightingIdleTimeout);

  useEffect(() => {
    setLocalOledBright(status.oledBrightness);
  }, [status.oledBrightness]);

  useEffect(() => {
    setLocalOledDim(status.oledDimTimeout);
  }, [status.oledDimTimeout]);

  useEffect(() => {
    setLocalLightingIdle(status.lightingIdleTimeout);
  }, [status.lightingIdleTimeout]);

  const tabs: readonly StudioTabItem<Arena9StudioTabId>[] = [
    { id: "audio", label: locale === "tr" ? "EQ & Surround 5.1" : "EQ & Surround 5.1" },
    { id: "rgb", label: locale === "tr" ? "4-Bölge Prism RGB" : "4-Zone Prism RGB" },
    { id: "oled", label: locale === "tr" ? "OLED & Kayıt" : "OLED & Save" },
  ];

  const zoneTitles =
    locale === "tr"
      ? ["Bölge 1 · Ön Sol", "Bölge 2 · Ön Sağ", "Bölge 3 · Arka Sol", "Bölge 4 · Arka Sağ"]
      : ["Zone 1 · Front L", "Zone 2 · Front R", "Zone 3 · Rear L", "Zone 4 · Rear R"];

  return (
    <section
      aria-label={locale === "tr" ? "Arena 9 Ses & RGB Stüdyosu" : "Arena 9 Audio & RGB Studio"}
      className="space-y-4"
    >
      <Card className="card--secondary p-1">
        <Card.Content className="px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <DeviceProductImage
                family="audio-arena-9"
                category="speaker"
                displayName="Arena 9"
                sizeClass="h-10 w-10 shrink-0"
                variant="framed"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    Arena 9
                  </h2>
                  <Chip size="sm" variant="secondary" color="default">
                    <Speaker className="h-3 w-3" aria-hidden="true" />
                    <Chip.Label>{locale === "tr" ? "Hoparlör 5.1" : "5.1 Speaker"}</Chip.Label>
                  </Chip>
                  <StatusPill tone="ok">Stage 3 · Live HID (0x1A05)</StatusPill>
                </div>
                <p className="text-xs text-muted truncate">
                  {`${locale === "tr" ? "Sürüm" : "FW"}: ${status.firmware ?? "2.7.11"} · Surround: ${
                    status.surroundUpmix ? "5.1 Upmix" : "2.0"
                  }`}
                </p>
              </div>
            </div>

            <Button size="sm" variant="primary" onPress={onSaveOnboard}>
              {locale === "tr" ? "Donanıma Kaydet (0x09)" : "Save Onboard (0x09)"}
            </Button>
          </div>
        </Card.Content>
        <Separator />
        <Card.Content className="px-3 py-1.5">
          <StudioTabBar
            ariaLabel={locale === "tr" ? "Arena 9 Stüdyo Sekmeleri" : "Arena 9 Studio Tabs"}
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </Card.Content>
      </Card>

      {activeTab === "audio" && (
        <div className="webgg-studio-stage">
          <div className="webgg-stage-left">
            <Card
              className={focusZone === "surround" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}
            >
              <GlassBandHeader
                tone="indigo"
                icon={<Speaker className="h-4 w-4 text-white" aria-hidden="true" />}
                title={
                  locale === "tr"
                    ? "Surround 5.1 & Kanal Seviyeleri"
                    : "Surround 5.1 & Channel Trim"
                }
              />
              <Card.Content className="space-y-3 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant={!status.surroundUpmix ? "primary" : "secondary"}
                    onPress={() => onSetSurroundUpmix(false)}
                  >
                    2.0 Stereo (0x51 0x00)
                  </Button>
                  <Button
                    size="sm"
                    variant={status.surroundUpmix ? "primary" : "secondary"}
                    onPress={() => onSetSurroundUpmix(true)}
                  >
                    5.1 Upmix (0x51 0x01)
                  </Button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SURROUND_CHANNEL_LABELS.map((ch, idx) => {
                    const val = status.surroundChannels[idx] ?? 100;
                    return (
                      <Surface
                        key={ch.en}
                        variant="secondary"
                        className="p-2.5 rounded-2xl border border-border"
                      >
                        <HeroSlider
                          label={locale === "tr" ? ch.tr : ch.en}
                          min={0}
                          max={100}
                          step={5}
                          value={val}
                          displayValue={`${val}%`}
                          onChange={(nextVal) => {
                            const next = [...status.surroundChannels];
                            next[idx] = nextVal;
                            onChangeSurroundChannels(next);
                          }}
                        />
                      </Surface>
                    );
                  })}
                </div>
              </Card.Content>
            </Card>
          </div>

          <div className="webgg-stage-center py-4 lg:py-8">
            <div className="relative flex flex-col items-center justify-center w-full py-6 sm:py-10">
              <div className="webgg-hero-core" aria-hidden="true" />
              <div className="webgg-hero-ring" aria-hidden="true" />
              <svg
                className="webgg-stage-contour"
                viewBox="0 0 420 260"
                fill="none"
                aria-hidden="true"
              >
                <ellipse
                  cx="210"
                  cy="148"
                  rx="178"
                  ry="68"
                  stroke="rgba(125,211,252,0.18)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <ellipse
                  cx="210"
                  cy="148"
                  rx="126"
                  ry="44"
                  stroke="rgba(124,140,255,0.22)"
                  strokeWidth="1"
                />
              </svg>

              <DeviceProductImage
                family="audio-arena-9"
                category="speaker"
                displayName="Arena 9"
                sizeClass="h-64 w-64 sm:h-80 sm:w-80 webgg-hero-prod relative z-10"
                variant="floating"
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mt-2">
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "surround" ? "true" : "false"}
                onClick={() => setFocusZone("surround")}
              >
                {status.surroundUpmix ? "5.1 SURROUND" : "2.0 STEREO"}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "eq" ? "true" : "false"}
                onClick={() => setFocusZone("eq")}
              >
                EQ · {ARENA9_EQ_PRESETS[status.eqPreset] ?? "Flat"}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active="false"
                onClick={() => setActiveTab("rgb")}
              >
                4-BÖLGE PRISM RGB
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active="false"
                onClick={() => setActiveTab("oled")}
              >
                OLED & KAYIT
              </button>
            </div>
          </div>

          <div className="webgg-stage-right">
            <Card className={focusZone === "eq" ? "p-1 webgg-glass-hl" : "p-1"}>
              <GlassBandHeader
                tone="cyan"
                icon={<AudioWaveform className="h-4 w-4 text-white" aria-hidden="true" />}
                title={
                  locale === "tr"
                    ? "10-Bant Arena 9 EQ (-10..+10 dB)"
                    : "10-Band Arena 9 EQ (-10..+10 dB)"
                }
                actions={
                  <div className="flex flex-wrap gap-1">
                    {ARENA9_EQ_PRESETS.map((name, idx) => (
                      <Button
                        key={name}
                        size="sm"
                        variant={status.eqPreset === idx ? "primary" : "secondary"}
                        onPress={() => onSetEqPreset(idx)}
                      >
                        {name}
                      </Button>
                    ))}
                  </div>
                }
              />

              <Card.Content className="pt-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                  {EQ_LABELS.map((freq, idx) => {
                    const db = status.eqBandsDb[idx] ?? 0;
                    return (
                      <Surface
                        key={freq}
                        variant="secondary"
                        className="p-2 rounded-2xl border border-border space-y-1.5"
                      >
                        <Slider
                          value={db}
                          minValue={-10}
                          maxValue={10}
                          step={1}
                          aria-label={`Arena EQ ${freq} Hz`}
                          onChange={(nextVal) => {
                            const numeric =
                              typeof nextVal === "number" ? nextVal : (nextVal[0] ?? 0);
                            const next = [...status.eqBandsDb];
                            next[idx] = numeric;
                            onChangeEqBands(next);
                          }}
                        >
                          <Label className="font-mono text-[11px] font-bold tabular-nums">
                            {db > 0 ? `+${db}` : db}
                          </Label>
                          <Slider.Track>
                            <Slider.Fill />
                            <Slider.Thumb />
                          </Slider.Track>
                        </Slider>
                        <div className="font-mono text-[10px] text-muted">{freq}</div>
                      </Surface>
                    );
                  })}
                </div>
              </Card.Content>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "rgb" && (
        <Card className="p-1 text-xs">
          <Card.Header className="flex flex-wrap items-center justify-between gap-2">
            <Card.Title className="inline-flex items-center gap-2 text-sm">
              <Palette className="h-4 w-4 text-accent" aria-hidden="true" />
              {locale === "tr" ? "4-Bölge RGB Aydınlatma (0xA7)" : "4-Zone RGB Lighting (0xA7)"}
            </Card.Title>
            <div className="flex flex-wrap gap-1.5">
              {ARENA9_RGB_SCENES.map((scene) => (
                <Button
                  key={scene.id}
                  size="sm"
                  variant="secondary"
                  onPress={() => onWriteFourZoneRgb(scene.zones)}
                >
                  {locale === "tr" ? scene.labelTr : scene.labelEn}
                </Button>
              ))}
            </div>
          </Card.Header>
          <Card.Content className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {zoneTitles.map((title, idx) => {
                const col = rgbZones[idx] ?? { r: 0, g: 255, b: 255 };
                return (
                  <Surface
                    key={title}
                    variant="secondary"
                    className="p-3 rounded-2xl border border-border flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold">{title}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-muted">{rgbToHex(col)}</span>
                      <input
                        type="color"
                        aria-label={title}
                        className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
                        value={rgbToHex(col)}
                        onChange={(e) => {
                          const picked = hexToRgb(e.target.value);
                          const next: [RgbColor, RgbColor, RgbColor, RgbColor] = [
                            rgbZones[0],
                            rgbZones[1],
                            rgbZones[2],
                            rgbZones[3],
                          ];
                          next[idx] = picked;
                          onWriteFourZoneRgb(next);
                        }}
                      />
                    </div>
                  </Surface>
                );
              })}
            </div>
            <HeroSlider
              label={
                locale === "tr"
                  ? "Aydınlatma Boşta Zaman Aşımı (0x8F)"
                  : "Lighting Inactivity Timeout (0x8F)"
              }
              min={0}
              max={10}
              step={1}
              value={localLightingIdle}
              displayValue={
                localLightingIdle === 0
                  ? locale === "tr"
                    ? "Kapalı"
                    : "Off"
                  : String(localLightingIdle)
              }
              onChange={(next) => {
                setLocalLightingIdle(next);
                onSetLightingIdleTimeout(next);
              }}
            />
          </Card.Content>
        </Card>
      )}

      {activeTab === "oled" && (
        <Card className="p-1 text-xs">
          <Card.Header>
            <Card.Title className="inline-flex items-center gap-2 text-sm">
              <Monitor className="h-4 w-4 text-accent" aria-hidden="true" />
              {locale === "tr" ? "Arena 9 Kontrol Podu OLED & Kayıt" : "Arena 9 Control Pod OLED"}
            </Card.Title>
          </Card.Header>
          <Card.Content className="space-y-4">
            <HeroSlider
              label={
                locale === "tr" ? "OLED Aktif Parlaklık (0x85)" : "OLED Active Brightness (0x85)"
              }
              min={1}
              max={10}
              step={1}
              value={localOledBright}
              displayValue={`${localOledBright}/10`}
              onChange={(next) => {
                setLocalOledBright(next);
                onSetOledBrightness(next);
              }}
            />
            <HeroSlider
              label={
                locale === "tr"
                  ? "OLED Boşta Karartma Süresi (0x83)"
                  : "OLED Idle Dim Timeout (0x83)"
              }
              min={0}
              max={10}
              step={1}
              value={localOledDim}
              displayValue={
                localOledDim === 0 ? (locale === "tr" ? "Kapalı" : "Off") : String(localOledDim)
              }
              onChange={(next) => {
                setLocalOledDim(next);
                onSetOledDimTimeout(next);
              }}
            />
          </Card.Content>
        </Card>
      )}
    </section>
  );
}
