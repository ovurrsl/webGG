import type { Locale } from "@webgg/core";
import type { Arena9Status, RgbColor } from "@webgg/drivers";
import {
  ArrowRight,
  Minus,
  MousePointerClick,
  Palette,
  Plus,
  Settings,
  Speaker,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  BottomActionCapsule,
  DeviceProductImage,
  HeroSlider,
  HeroSwitch,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
} from "../primitives/Primitives.js";
import { Button, Label, ListBox, Select, Slider } from "../primitives/ui-kit.js";

const EQ_LABELS = ["32", "64", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;

const ARENA9_EQ_PRESETS = [
  { idx: 0, labelTr: "Düz", labelEn: "Flat" },
  { idx: 1, labelTr: "Sinema", labelEn: "Cinema" },
  { idx: 2, labelTr: "Oyun", labelEn: "Gaming" },
  { idx: 3, labelTr: "Müzik", labelEn: "Music" },
] as const;

const SURROUND_CHANNEL_LABELS: readonly {
  readonly tr: string;
  readonly shortTr: string;
  readonly en: string;
  readonly shortEn: string;
}[] = [
  { tr: "Sol Ön (FL)", shortTr: "Sol Ön", en: "Front Left (FL)", shortEn: "FL" },
  { tr: "Sağ Ön (FR)", shortTr: "Sağ Ön", en: "Front Right (FR)", shortEn: "FR" },
  { tr: "Orta (C)", shortTr: "Orta", en: "Center (C)", shortEn: "C" },
  { tr: "Sol Arka (RL)", shortTr: "Sol Arka", en: "Rear Left (RL)", shortEn: "RL" },
  { tr: "Sağ Arka (RR)", shortTr: "Sağ Arka", en: "Rear Right (RR)", shortEn: "RR" },
  { tr: "Subwoofer", shortTr: "Subwoofer", en: "Subwoofer", shortEn: "Sub" },
];

const ARENA9_LIGHTING_TIMEOUTS = [
  { level: 0, labelTr: "Kapalı", labelEn: "Off" },
  { level: 1, labelTr: "10 saniye", labelEn: "10 seconds" },
  { level: 3, labelTr: "30 saniye", labelEn: "30 seconds" },
  { level: 6, labelTr: "1 dakika", labelEn: "1 minute" },
  { level: 10, labelTr: "5 dakika", labelEn: "5 minutes" },
] as const;

const ARENA9_OLED_DIM_TIMEOUTS = [
  { level: 0, labelTr: "Kapalı", labelEn: "Off" },
  { level: 1, labelTr: "30 saniye", labelEn: "30 seconds" },
  { level: 2, labelTr: "1 Dakika", labelEn: "1 Minute" },
  { level: 5, labelTr: "5 Dakika", labelEn: "5 Minutes" },
] as const;

function nearestArena9LightingTimeout(level: number): number {
  let best: number = ARENA9_LIGHTING_TIMEOUTS[0].level;
  let bestDist = Math.abs(level - best);
  for (const opt of ARENA9_LIGHTING_TIMEOUTS) {
    const d = Math.abs(level - opt.level);
    if (d < bestDist) {
      bestDist = d;
      best = opt.level;
    }
  }
  return best;
}

function nearestArena9OledDimTimeout(level: number): number {
  let best: number = ARENA9_OLED_DIM_TIMEOUTS[0].level;
  let bestDist = Math.abs(level - best);
  for (const opt of ARENA9_OLED_DIM_TIMEOUTS) {
    const d = Math.abs(level - opt.level);
    if (d < bestDist) {
      bestDist = d;
      best = opt.level;
    }
  }
  return best;
}

const ARENA9_RGB_SCENES: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
  readonly zones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
}[] = [
  {
    id: "solid-cyan",
    labelTr: "Tek Renk",
    labelEn: "Solid Color",
    zones: [
      { r: 0, g: 229, b: 255 },
      { r: 0, g: 229, b: 255 },
      { r: 0, g: 229, b: 255 },
      { r: 0, g: 229, b: 255 },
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

export type Arena9StudioTabId = "settings" | "lighting";

export interface Arena9ControlPanelProps {
  readonly locale: Locale;
  readonly status: Arena9Status;
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
  readonly hideBottomDock?: boolean | undefined;
  readonly onOpenPrism?: (() => void) | undefined;
  readonly onUndo?: (() => void) | undefined;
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

function rgbToHex(c: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`.toLocaleUpperCase("en-US");
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): RgbColor {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function Arena9DualSpeakerStage({
  rgbZones,
  selectedZones,
  onToggleZone,
  locale,
}: {
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor, RgbColor];
  readonly selectedZones: readonly [boolean, boolean, boolean, boolean];
  readonly onToggleZone: (idx: 0 | 1 | 2 | 3) => void;
  readonly locale: Locale;
}) {
  const z0 = rgbZones[0];
  const z1 = rgbZones[1];
  const z2 = rgbZones[2];
  const z3 = rgbZones[3];

  const renderSpeaker = (
    side: "left" | "right",
    haloColor: RgbColor,
    baseColor: RgbColor,
    haloIdx: 0 | 1,
    baseIdx: 2 | 3,
  ) => {
    const haloCss = `rgb(${haloColor.r}, ${haloColor.g}, ${haloColor.b})`;
    const baseCss = `rgb(${baseColor.r}, ${baseColor.g}, ${baseColor.b})`;
    const haloSelected = selectedZones[haloIdx];
    const baseSelected = selectedZones[baseIdx];

    return (
      <div className="relative flex flex-col items-center">
        {/* Top Rear Ambient Halo + Cyan Dashed Selection Box */}
        <button
          type="button"
          onClick={() => onToggleZone(haloIdx)}
          aria-pressed={haloSelected}
          aria-label={
            side === "left"
              ? locale === "tr"
                ? "Sol Üst Halo (Zone 1)"
                : "Left Top Halo (Zone 1)"
              : locale === "tr"
                ? "Sağ Üst Halo (Zone 2)"
                : "Right Top Halo (Zone 2)"
          }
          className={`relative z-20 -mb-28 h-32 w-52 rounded-t-[96px] border border-dashed transition-colors cursor-pointer bg-transparent ${
            haloSelected ? "border-[#22D3EE]" : "border-white/25 hover:border-[#22D3EE]/60"
          }`}
          style={{
            boxShadow: haloSelected ? `0 -16px 40px -6px ${haloCss}` : undefined,
          }}
        >
          <span
            className="absolute inset-x-4 top-2 h-16 rounded-t-[80px] opacity-60 blur-md pointer-events-none"
            style={{ background: haloCss }}
          />
        </button>

        {/* Speaker Enclosure */}
        <div className="relative z-10 h-64 w-44 rounded-[78px] border border-white/15 bg-gradient-to-b from-[#232934] via-[#131720] to-[#0a0c12] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.2)] flex flex-col items-center justify-between py-7 px-5">
          {/* Tweeter */}
          <div className="h-11 w-11 rounded-full border border-white/10 bg-gradient-to-b from-[#0b0e14] to-[#1a1f29] shadow-inner flex items-center justify-center">
            <div className="h-5 w-5 rounded-full bg-[#2a3140]" />
          </div>
          {/* Woofer */}
          <div className="h-28 w-28 rounded-full border-4 border-[#1b202b] bg-gradient-to-b from-[#0c0f15] to-[#181d27] shadow-[inset_0_4px_12px_rgba(0,0,0,0.9)] flex items-center justify-center">
            <div className="h-14 w-14 rounded-full border border-white/10 bg-[#141923] flex items-center justify-center">
              <div className="h-3.5 w-3.5 rounded-full border border-white/20 opacity-40" />
            </div>
          </div>
        </div>

        {/* Stand Stem */}
        <div className="h-5 w-7 bg-[#131720] border-x border-white/10 z-10" />

        {/* Base Ring + Cyan Dashed Selection Box */}
        <button
          type="button"
          onClick={() => onToggleZone(baseIdx)}
          aria-pressed={baseSelected}
          aria-label={
            side === "left"
              ? locale === "tr"
                ? "Sol Taban Halka (Zone 3)"
                : "Left Base Ring (Zone 3)"
              : locale === "tr"
                ? "Sağ Taban Halka (Zone 4)"
                : "Right Base Ring (Zone 4)"
          }
          className={`relative z-20 px-4 py-1.5 rounded-lg border border-dashed transition-colors cursor-pointer bg-transparent ${
            baseSelected ? "border-[#22D3EE]" : "border-white/25 hover:border-[#22D3EE]/60"
          }`}
        >
          <div
            className="h-3.5 w-36 rounded-full border border-white/20 bg-[#141821]"
            style={{
              boxShadow: `0 0 18px 2px ${baseCss}, inset 0 -2px 6px ${baseCss}`,
            }}
          />
        </button>
      </div>
    );
  };

  return (
    <div className="relative flex flex-col items-center justify-center gap-4 w-full py-3 scale-105">
      <div className="flex items-end justify-center gap-10 lg:gap-16">
        {renderSpeaker("left", z0, z2, 0, 2)}
        {renderSpeaker("right", z1, z3, 1, 3)}
      </div>

      <div className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#0E121A]/80 px-3.5 py-1.5 text-[11px] text-muted">
        <MousePointerClick className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
        <span>
          {locale === "tr"
            ? "Bölgeleri seçmek için tıklayın veya sürükleyin"
            : "Click or drag to select lighting zones"}
        </span>
      </div>
    </div>
  );
}

export function Arena9ControlPanel({
  locale,
  status,
  rgbZones,
  hideBottomDock = false,
  onOpenPrism,
  onUndo,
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
  const [activeTab, setActiveTab] = useState<Arena9StudioTabId>("settings");
  const [livePreview, setLivePreview] = useState(true);
  const [surroundTestPlaying, setSurroundTestPlaying] = useState(false);

  const [localOledBright, setLocalOledBright] = useState(status.oledBrightness);
  const [localOledDim, setLocalOledDim] = useState(status.oledDimTimeout);
  const [localLightingIdle, setLocalLightingIdle] = useState(status.lightingIdleTimeout);

  // 7.2 4-Zone Lighting controls
  const [selectedZones, setSelectedZones] = useState<readonly [boolean, boolean, boolean, boolean]>(
    [true, true, true, true],
  );
  const [lightingSceneId, setLightingSceneId] = useState<string>("solid-cyan");
  const [lightingModeTab, setLightingModeTab] = useState<"animation" | "color">("color");
  const [hueDeg, setHueDeg] = useState(186);
  const [lightnessPct, setLightnessPct] = useState(50);
  const [brightnessStep, setBrightnessStep] = useState(10);

  useEffect(() => {
    setLocalOledBright(status.oledBrightness);
  }, [status.oledBrightness]);

  useEffect(() => {
    setLocalOledDim(status.oledDimTimeout);
  }, [status.oledDimTimeout]);

  useEffect(() => {
    setLocalLightingIdle(status.lightingIdleTimeout);
  }, [status.lightingIdleTimeout]);

  const applyColorToSelectedZones = (nextColor: RgbColor) => {
    const next: [RgbColor, RgbColor, RgbColor, RgbColor] = [
      selectedZones[0] ? nextColor : rgbZones[0],
      selectedZones[1] ? nextColor : rgbZones[1],
      selectedZones[2] ? nextColor : rgbZones[2],
      selectedZones[3] ? nextColor : rgbZones[3],
    ];
    onWriteFourZoneRgb(next);
  };

  const toggleZoneAt = (idx: 0 | 1 | 2 | 3) => {
    const copy: [boolean, boolean, boolean, boolean] = [...selectedZones] as [
      boolean,
      boolean,
      boolean,
      boolean,
    ];
    copy[idx] = !copy[idx];
    setSelectedZones(copy);
  };

  const activeColorPreview = hslToRgb(hueDeg, 100, lightnessPct);
  const activeHex = rgbToHex(rgbZones[0] ?? activeColorPreview);

  const subTabs: readonly {
    readonly id: Arena9StudioTabId;
    readonly label: string;
    readonly icon: React.ReactNode;
  }[] = [
    {
      id: "settings",
      label: locale === "tr" ? "Ayarlar" : "Settings",
      icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "lighting",
      label: locale === "tr" ? "Aydınlatma" : "Lighting",
      icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const zoneRows = [
    {
      idx: 0 as const,
      title: locale === "tr" ? "Sol Üst Halo" : "Left Top Halo",
      sub: "Zone 1",
    },
    {
      idx: 1 as const,
      title: locale === "tr" ? "Sağ Üst Halo" : "Right Top Halo",
      sub: "Zone 2",
    },
    {
      idx: 2 as const,
      title: locale === "tr" ? "Sol Taban Halka" : "Left Base Ring",
      sub: "Zone 3",
    },
    {
      idx: 3 as const,
      title: locale === "tr" ? "Sağ Taban Halka" : "Right Base Ring",
      sub: "Zone 4",
    },
  ];

  return (
    <section
      aria-label={locale === "tr" ? "Arena 9 Ses & RGB Stüdyosu" : "Arena 9 Audio & RGB Studio"}
      className="space-y-3 pb-4"
    >
      {/* Centered 2-tab bar (Ayarlar / Aydınlatma) matching 7.1 & 7.2 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div
          role="tablist"
          aria-label={locale === "tr" ? "Arena 9 Stüdyo Sekmeleri" : "Arena 9 Studio Tabs"}
          className="flex items-center gap-1 border-b border-white/10"
        >
          {subTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`arena9-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? "true" : "false"}
                onClick={() => setActiveTab(t.id)}
                className="webgg-top-tab"
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
            <span>WebHID Connected • 5.1 USB</span>
          </span>
          <span className="inline-flex items-center rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-muted">
            HID 0x1A05
          </span>
        </div>
      </div>

      {/* 7.1 AYARLAR */}
      {activeTab === "settings" && (
        <div role="tabpanel" aria-labelledby="arena9-tab-settings" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Speaker className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                <span className="text-muted">{locale === "tr" ? "ÇIKIŞ:" : "OUTPUT:"}</span>
                <span className="text-foreground">5.1 Surround USB</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {ARENA9_EQ_PRESETS.map((preset) => {
                  const active = status.eqPreset === preset.idx;
                  return (
                    <button
                      key={preset.idx}
                      type="button"
                      onClick={() => onSetEqPreset(preset.idx)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[#FF5200]/75 bg-[#FF5200]/15 text-foreground"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? preset.labelTr : preset.labelEn}
                    </button>
                  );
                })}
              </div>
            }
            rightAction={
              <Button
                size="sm"
                variant={surroundTestPlaying ? "primary" : "secondary"}
                className="h-7 px-3 text-[11px]"
                onPress={() => setSurroundTestPlaying((p) => !p)}
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {surroundTestPlaying
                    ? locale === "tr"
                      ? "5.1 Test Çalıyor..."
                      : "5.1 Test Playing..."
                    : locale === "tr"
                      ? "5.1 Kanal Ses Testi"
                      : "5.1 Channel Audio Test"}
                </span>
              </Button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="speaker" />}
            centerStage={
              <div className="relative flex items-center justify-center w-full h-full pointer-events-none">
                <DeviceProductImage
                  family="audio-arena-9"
                  category="speaker"
                  displayName="Arena 9"
                  sizeClass="h-[340px] w-[340px] sm:h-[460px] sm:w-[460px] lg:h-[520px] lg:w-[520px] scale-110"
                  variant="floating"
                />
              </div>
            }
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "EKOLAYZIR (10-BANT)" : "EQUALIZER (10-BAND)"}
                  </h3>
                </div>

                <div className="grid grid-cols-10 gap-1 text-center pt-1">
                  {EQ_LABELS.map((freq, idx) => {
                    const db = status.eqBandsDb[idx] ?? 0;
                    return (
                      <div key={freq} className="flex flex-col items-center gap-1 min-w-0">
                        <span className="text-[9px] font-mono text-muted leading-none">{freq}</span>
                        <Slider
                          orientation="vertical"
                          value={db}
                          minValue={-10}
                          maxValue={10}
                          step={1}
                          aria-label={`Arena EQ ${freq} Hz`}
                          className="items-center gap-1"
                          onChange={(nextVal) => {
                            const numeric =
                              typeof nextVal === "number" ? nextVal : (nextVal[0] ?? 0);
                            const next = [...status.eqBandsDb];
                            next[idx] = numeric;
                            onChangeEqBands(next);
                          }}
                        >
                          <Slider.Track>
                            <Slider.Fill />
                            <Slider.Thumb />
                          </Slider.Track>
                        </Slider>
                        <span className="font-mono text-[9px] font-bold tabular-nums text-foreground leading-none">
                          {db > 0 ? `+${db}` : db}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1 pt-1 border-t border-white/[0.08]">
                  <span className="text-[10px] font-bold tracking-wider text-muted uppercase">
                    {locale === "tr" ? "ÖN AYARLAR" : "PRESETS"}
                  </span>
                  <Select
                    fullWidth
                    variant="secondary"
                    aria-label={locale === "tr" ? "Arena 9 EQ Ön Ayarları" : "Arena 9 EQ Presets"}
                    value={String(
                      status.eqPreset !== undefined && [0, 1, 2, 3, 4, 5].includes(status.eqPreset)
                        ? status.eqPreset
                        : 0,
                    )}
                    onChange={(k) => {
                      if (k !== null) onSetEqPreset(Number(k));
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr" ? "Arena 9 EQ Ön Ayarları" : "Arena 9 EQ Presets"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {[
                          { id: "0", label: locale === "tr" ? "Düz" : "Flat" },
                          { id: "1", label: locale === "tr" ? "Sinema" : "Cinema" },
                          { id: "2", label: locale === "tr" ? "Oyun" : "Gaming" },
                          { id: "3", label: locale === "tr" ? "Müzik" : "Music" },
                          { id: "4", label: locale === "tr" ? "Sıcak" : "Warm" },
                          { id: "5", label: locale === "tr" ? "Özel" : "Custom" },
                        ].map((opt) => (
                          <ListBox.Item key={opt.id} id={opt.id} textValue={opt.label}>
                            {opt.label}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </div>
              </div>
            }
            rightColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "OLED POD & SURROUND" : "OLED POD & SURROUND"}
                    </h3>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr" ? "AYDINLATMA ZAMAN AŞIMI" : "LIGHTING TIMEOUT"}
                    </span>
                    <Select
                      fullWidth
                      variant="secondary"
                      aria-label={
                        locale === "tr"
                          ? "Aydınlatma Boşta Zaman Aşımı (0x8F)"
                          : "Lighting Inactivity Timeout (0x8F)"
                      }
                      value={String(nearestArena9LightingTimeout(localLightingIdle))}
                      onChange={(k) => {
                        if (k !== null) {
                          const lvl = Number(k);
                          setLocalLightingIdle(lvl);
                          onSetLightingIdleTimeout(lvl);
                        }
                      }}
                    >
                      <Label className="sr-only">
                        {locale === "tr" ? "Aydınlatma Zaman Aşımı" : "Lighting Timeout"}
                      </Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {ARENA9_LIGHTING_TIMEOUTS.map((opt) => (
                            <ListBox.Item
                              key={opt.level}
                              id={String(opt.level)}
                              textValue={locale === "tr" ? opt.labelTr : opt.labelEn}
                            >
                              {locale === "tr" ? opt.labelTr : opt.labelEn}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr"
                        ? "OLED EKRAN KARARTMA ZAMAN AŞIMI"
                        : "OLED SCREEN DIM TIMEOUT"}
                    </span>
                    <Select
                      fullWidth
                      variant="secondary"
                      aria-label={
                        locale === "tr"
                          ? "OLED Boşta Karartma Süresi (0x83)"
                          : "OLED Idle Dim Timeout (0x83)"
                      }
                      value={String(nearestArena9OledDimTimeout(localOledDim))}
                      onChange={(k) => {
                        if (k !== null) {
                          const lvl = Number(k);
                          setLocalOledDim(lvl);
                          onSetOledDimTimeout(lvl);
                        }
                      }}
                    >
                      <Label className="sr-only">
                        {locale === "tr"
                          ? "OLED Ekran Karartma Zaman Aşımı"
                          : "OLED Screen Dim Timeout"}
                      </Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {ARENA9_OLED_DIM_TIMEOUTS.map((opt) => (
                            <ListBox.Item
                              key={opt.level}
                              id={String(opt.level)}
                              textValue={locale === "tr" ? opt.labelTr : opt.labelEn}
                            >
                              {locale === "tr" ? opt.labelTr : opt.labelEn}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "OLED EKRAN PARLAKLIĞI" : "OLED SCREEN BRIGHTNESS"}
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

                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.08]">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold tracking-wider text-muted block">
                        SURROUND UPMIX
                      </span>
                      <span className="text-xs font-medium text-foreground">
                        {status.surroundUpmix
                          ? locale === "tr"
                            ? "Etkin"
                            : "Enabled"
                          : locale === "tr"
                            ? "2.0 Stereo"
                            : "2.0 Stereo"}
                      </span>
                    </div>
                    <HeroSwitch
                      label=""
                      ariaLabel="Surround Upmix"
                      tone="accent"
                      checked={status.surroundUpmix}
                      onChange={onSetSurroundUpmix}
                    />
                  </div>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "5.1 KANAL ÇIKIŞ MİKSERİ" : "5.1 CHANNEL OUTPUT MIXER"}
                    </h3>
                  </div>

                  <div className="grid grid-cols-6 gap-1 text-center pt-1">
                    {SURROUND_CHANNEL_LABELS.map((ch, idx) => {
                      const val = status.surroundChannels[idx] ?? 100;
                      return (
                        <div key={ch.en} className="flex flex-col items-center gap-1 min-w-0">
                          <span className="text-[9px] font-medium text-muted truncate max-w-full">
                            {locale === "tr" ? ch.shortTr : ch.shortEn}
                          </span>
                          <Slider
                            orientation="vertical"
                            value={val}
                            minValue={0}
                            maxValue={100}
                            step={5}
                            aria-label={locale === "tr" ? ch.tr : ch.en}
                            className="items-center gap-1"
                            onChange={(nextVal) => {
                              const numeric =
                                typeof nextVal === "number" ? nextVal : (nextVal[0] ?? 0);
                              const next = [...status.surroundChannels];
                              next[idx] = numeric;
                              onChangeSurroundChannels(next);
                            }}
                          >
                            <Slider.Track>
                              <Slider.Fill style={{ backgroundColor: "#FF5200" }} />
                              <Slider.Thumb />
                            </Slider.Track>
                          </Slider>
                          <span className="font-mono text-[9px] font-bold tabular-nums text-foreground leading-none">
                            %{val}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            }
          />
        </div>
      )}

      {/* 7.2 AYDINLATMA (4-Zone Cyan Bounding Boxes) */}
      {activeTab === "lighting" && (
        <div role="tabpanel" aria-labelledby="arena9-tab-lighting" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Palette className="h-3.5 w-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                <span className="text-muted">{locale === "tr" ? "AYDINLATMA:" : "LIGHTING:"}</span>
                <span className="text-foreground">
                  {locale === "tr" ? "4 Bölgeli Ambient RGB" : "4-Zone Ambient RGB"}
                </span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedZones([true, true, true, true])}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectedZones.every(Boolean)
                      ? "border-[#22D3EE]/70 bg-[#22D3EE]/15 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                  }`}
                >
                  {locale === "tr" ? "Tümü" : "All"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedZones([true, true, false, false])}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectedZones[0] && selectedZones[1] && !selectedZones[2] && !selectedZones[3]
                      ? "border-[#22D3EE]/70 bg-[#22D3EE]/15 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                  }`}
                >
                  {locale === "tr" ? "Üst Halolar" : "Top Halos"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedZones([false, false, true, true])}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    !selectedZones[0] && !selectedZones[1] && selectedZones[2] && selectedZones[3]
                      ? "border-[#22D3EE]/70 bg-[#22D3EE]/15 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                  }`}
                >
                  {locale === "tr" ? "Taban Halkaları" : "Base Rings"}
                </button>
              </div>
            }
            rightAction={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-3 text-[11px] border-[#6C63FF]/45 bg-[#6C63FF]/15 text-foreground"
                onPress={() => onOpenPrism?.()}
              >
                <span>{locale === "tr" ? "Prism Stüdyosuna Git" : "Go to Prism Studio"}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="arena9Lighting" />}
            centerStage={
              <Arena9DualSpeakerStage
                rgbZones={rgbZones}
                selectedZones={selectedZones}
                onToggleZone={toggleZoneAt}
                locale={locale}
              />
            }
            leftColumn={
              <div className="card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "4 BÖLGELİ HOPARLÖR RGB SEÇİMİ"
                      : "4-ZONE SPEAKER RGB SELECTION"}
                  </h3>
                </div>

                <div className="space-y-2">
                  {zoneRows.map((row) => (
                    <div
                      key={row.sub}
                      className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Speaker className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
                        <div className="leading-tight">
                          <div className="text-xs font-semibold text-foreground">{row.title}</div>
                          <div className="text-[10px] text-muted">{row.sub}</div>
                        </div>
                      </div>
                      <HeroSwitch
                        label=""
                        ariaLabel={`${row.title} (${row.sub})`}
                        checked={selectedZones[row.idx]}
                        onChange={() => toggleZoneAt(row.idx)}
                      />
                    </div>
                  ))}
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() => setSelectedZones([true, true, true, true])}
                >
                  {locale === "tr" ? "Tümünü Seç" : "Select All"}
                </Button>
              </div>
            }
            rightColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "AYDINLATMA EFEKTİ & RENK" : "LIGHTING EFFECT & COLOR"}
                  </h3>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold tracking-wider text-muted block">
                    {locale === "tr" ? "Efekt" : "Effect"}
                  </span>
                  <Select
                    fullWidth
                    variant="secondary"
                    aria-label={locale === "tr" ? "Aydınlatma Efekti" : "Lighting Effect"}
                    value={lightingSceneId}
                    onChange={(k) => {
                      if (!k) return;
                      const id = String(k);
                      setLightingSceneId(id);
                      const scene = ARENA9_RGB_SCENES.find((s) => s.id === id);
                      if (scene) onWriteFourZoneRgb(scene.zones);
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr" ? "Aydınlatma Efekti" : "Lighting Effect"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {ARENA9_RGB_SCENES.map((scene) => (
                          <ListBox.Item
                            key={scene.id}
                            id={scene.id}
                            textValue={locale === "tr" ? scene.labelTr : scene.labelEn}
                          >
                            {locale === "tr" ? scene.labelTr : scene.labelEn}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-white/10 bg-white/[0.03]">
                  <button
                    type="button"
                    onClick={() => setLightingModeTab("animation")}
                    className={`h-7 rounded-md text-[11px] font-medium cursor-pointer ${
                      lightingModeTab === "animation"
                        ? "bg-white/[0.12] text-foreground"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {locale === "tr" ? "Animasyon" : "Animation"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightingModeTab("color")}
                    className={`h-7 rounded-md text-[11px] font-medium cursor-pointer ${
                      lightingModeTab === "color"
                        ? "bg-white/[0.12] text-foreground"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {locale === "tr" ? "Renk" : "Color"}
                  </button>
                </div>

                {/* Rainbow Hue Slider */}
                <div className="space-y-2">
                  <div className="space-y-1">
                    <div
                      className="h-2.5 w-full rounded-full"
                      style={{
                        background:
                          "linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
                      }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={hueDeg}
                      aria-label={locale === "tr" ? "RGB Renk Spektrumu" : "RGB Color Spectrum"}
                      onChange={(e) => {
                        const nextHue = Number(e.target.value);
                        setHueDeg(nextHue);
                        applyColorToSelectedZones(hslToRgb(nextHue, 100, lightnessPct));
                      }}
                      className="w-full accent-[#22D3EE] cursor-pointer"
                    />
                  </div>

                  {/* Lightness Slider */}
                  <div className="space-y-1">
                    <div
                      className="h-2.5 w-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, #000000 0%, ${activeHex} 50%, #ffffff 100%)`,
                      }}
                    />
                    <input
                      type="range"
                      min={15}
                      max={85}
                      value={lightnessPct}
                      aria-label={locale === "tr" ? "Renk Açıklığı" : "Color Lightness"}
                      onChange={(e) => {
                        const nextL = Number(e.target.value);
                        setLightnessPct(nextL);
                        applyColorToSelectedZones(hslToRgb(hueDeg, 100, nextL));
                      }}
                      className="w-full accent-white cursor-pointer"
                    />
                  </div>
                </div>

                {/* Color Preview Swatch + Hex */}
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-7 w-7 rounded-md border border-white/25 shrink-0"
                    style={{ backgroundColor: activeHex }}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {activeHex}
                  </span>
                </div>

                {/* Stepped - 10 + Brightness */}
                <div className="space-y-1">
                  <span className="text-[10px] font-bold tracking-wider text-muted block">
                    {locale === "tr" ? "Parlaklık" : "Brightness"}
                  </span>
                  <div className="inline-flex items-center rounded-lg border border-white/12 bg-white/[0.04]">
                    <button
                      type="button"
                      aria-label={locale === "tr" ? "Parlaklığı Azalt" : "Decrease Brightness"}
                      onClick={() => {
                        const next = Math.max(0, brightnessStep - 1);
                        setBrightnessStep(next);
                        onSetOledBrightness(Math.max(1, next));
                      }}
                      className="h-8 w-8 inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="w-10 text-center font-mono text-xs font-semibold tabular-nums text-foreground">
                      {brightnessStep}
                    </span>
                    <button
                      type="button"
                      aria-label={locale === "tr" ? "Parlaklığı Artır" : "Increase Brightness"}
                      onClick={() => {
                        const next = Math.min(10, brightnessStep + 1);
                        setBrightnessStep(next);
                        onSetOledBrightness(Math.max(1, next));
                      }}
                      className="h-8 w-8 inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            }
          />
        </div>
      )}

      {!hideBottomDock && (
        <BottomActionCapsule
          leftContent={
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-[11px]"
              onPress={() => onSetEqPreset(0)}
            >
              + {locale === "tr" ? "Yeni Yapılandırma" : "New Config"}
            </Button>
          }
          livePreviewLabel={
            locale === "tr"
              ? `Canlı Önizleme: ${livePreview ? "Açık" : "Kapalı"}`
              : `Live Preview: ${livePreview ? "On" : "Off"}`
          }
          livePreviewActive={livePreview}
          onToggleLivePreview={setLivePreview}
          onUndo={() => (onUndo ? onUndo() : onSetEqPreset(0))}
          undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
          primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
          onPrimaryAction={onSaveOnboard}
        />
      )}
    </section>
  );
}
