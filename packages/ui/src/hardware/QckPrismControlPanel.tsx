import type { Locale } from "@webgg/core";
import type { RgbColor } from "@webgg/drivers";
import type { StreamingPolicyMode } from "@webgg/effects";
import { ArrowRight, Link2, Palette, Settings, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  BottomActionCapsule,
  DeviceProductImage,
  HeroSlider,
  HeroSwitch,
  RotaryBrightnessDial,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
  StreamingPolicyBar,
} from "../primitives/Primitives.js";
import { Button, Label, ListBox, Select } from "../primitives/ui-kit.js";

export interface QckPrismControlPanelProps {
  readonly locale: Locale;
  readonly displayName?: string | undefined;
  readonly rgbZones: readonly [RgbColor, RgbColor];
  readonly brightness?: number | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly streamingActive?: boolean | undefined;
  readonly streamingPaused?: boolean | undefined;
  readonly hideBottomDock?: boolean | undefined;
  readonly onOpenPrism?: (() => void) | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly onSaveOnboard?: (() => void) | undefined;
  readonly onWriteTwoZoneRgb: (zones: readonly [RgbColor, RgbColor]) => void;
  readonly onApplyStaticRgb?: ((color: RgbColor) => void) | undefined;
  readonly onSetBrightness?: ((level: number) => void) | undefined;
  readonly onChangeStreamingPolicy?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onToggleStreaming?: ((active: boolean) => void) | undefined;
}

type QckTabId = "rgb" | "settings";
type QckEffectId = "colorshift" | "solid" | "wave" | "breathe";

const QCK_EFFECT_PILLS: readonly {
  readonly id: QckEffectId;
  readonly shortTr: string;
  readonly longTr: string;
  readonly shortEn: string;
  readonly longEn: string;
}[] = [
  {
    id: "colorshift",
    shortTr: "ColorShift",
    longTr: "Renk Geçişi (ColorShift)",
    shortEn: "ColorShift",
    longEn: "ColorShift",
  },
  { id: "solid", shortTr: "Sabit", longTr: "Sabit", shortEn: "Solid", longEn: "Solid" },
  { id: "wave", shortTr: "Dalga", longTr: "Dalga", shortEn: "Wave", longEn: "Wave" },
  {
    id: "breathe",
    shortTr: "Nefes Alma",
    longTr: "Nefes Alma",
    shortEn: "Breathing",
    longEn: "Breathing",
  },
];

const DEFAULT_QCK_ZONES: readonly [RgbColor, RgbColor] = [
  { r: 236, g: 72, b: 153 },
  { r: 34, g: 211, b: 238 },
];

const QCK_DUO_SCENES: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
  readonly zones: readonly [RgbColor, RgbColor];
}[] = [
  {
    id: "magenta-cyan",
    labelTr: "Magenta + Camgöbeği",
    labelEn: "Magenta + Cyan",
    zones: DEFAULT_QCK_ZONES,
  },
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
];

const QCK_TIMEOUT_OPTIONS = [
  { id: "10", labelTr: "10 Saniye", labelEn: "10 Seconds" },
  { id: "30", labelTr: "30 Saniye", labelEn: "30 Seconds" },
  { id: "60", labelTr: "1 Dakika", labelEn: "1 Minute" },
  { id: "300", labelTr: "5 Dakika", labelEn: "5 Minutes" },
  { id: "0", labelTr: "Kapalı", labelEn: "Off" },
] as const;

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

function hslToRgb(hDeg: number): RgbColor {
  const h = ((hDeg % 360) + 360) % 360;
  const c = 1;
  const x = 1 - Math.abs(((h / 60) % 2) - 1);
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
    r: Math.round(r1 * 255),
    g: Math.round(g1 * 255),
    b: Math.round(b1 * 255),
  };
}

function snapBrightnessByte(pct: number): number {
  if (pct <= 16) return 0x00;
  if (pct <= 49) return 0x55;
  if (pct <= 82) return 0xaa;
  return 0xff;
}

export function QckPrismControlPanel({
  locale,
  displayName = "QcK Prism Cloth XL",
  rgbZones,
  brightness = 0xff,
  streamingPolicy = "smartBattery",
  streamingActive = false,
  streamingPaused = false,
  hideBottomDock = false,
  onOpenPrism,
  onUndo,
  onSaveOnboard,
  onWriteTwoZoneRgb,
  onApplyStaticRgb,
  onSetBrightness,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: QckPrismControlPanelProps) {
  const [activeTab, setActiveTab] = useState<QckTabId>("rgb");
  const [activeEffect, setActiveEffect] = useState<QckEffectId>("colorshift");
  const [selectedZoneIdx, setSelectedZoneIdx] = useState<0 | 1>(0);
  const [zonesLinked, setZonesLinked] = useState(false);
  const [hueDeg, setHueDeg] = useState(295);
  const [effectSpeed, setEffectSpeed] = useState(55);
  const [idleTimeoutSec, setIdleTimeoutSec] = useState("10");
  const [livePreview, setLivePreview] = useState(true);

  const zone0 = rgbZones[0];
  const zone1 = rgbZones[1];
  const z1Css = `rgb(${zone0.r}, ${zone0.g}, ${zone0.b})`;
  const z2Css = `rgb(${zone1.r}, ${zone1.g}, ${zone1.b})`;
  const brightnessPct = Math.round((Math.max(0, Math.min(255, brightness)) / 255) * 100);

  const syncZonesBoth = () => {
    setZonesLinked(true);
    if (onApplyStaticRgb) {
      onApplyStaticRgb(zone0);
    } else {
      onWriteTwoZoneRgb([zone0, zone0]);
    }
  };

  const handleSave = () => {
    if (onSaveOnboard) {
      onSaveOnboard();
    } else {
      onWriteTwoZoneRgb([zone0, zone1]);
    }
  };

  const subTabs: readonly {
    readonly id: QckTabId;
    readonly label: string;
    readonly icon: React.ReactNode;
  }[] = [
    {
      id: "rgb",
      label: locale === "tr" ? "2 Bölgeli RGB Aydınlatma" : "2-Zone RGB Lighting",
      icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "settings",
      label: locale === "tr" ? "Ayarlar" : "Settings",
      icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const centerMousepadStage = (
    <div className="relative flex items-center justify-center w-full py-4">
      <div
        className="relative z-10 w-[540px] lg:w-[640px] max-w-none shrink-0 scale-105 rounded-3xl p-6 flex flex-col items-center justify-center gap-3 overflow-hidden bg-[#0E121A]/55 backdrop-blur-md"
        style={{
          borderWidth: "3px",
          borderStyle: "solid",
          borderColor: `${z1Css} ${z2Css} ${z2Css} ${z1Css}`,
          boxShadow: `-18px -14px 48px -18px ${z1Css}, 18px 14px 48px -18px ${z2Css}`,
        }}
        role="img"
        aria-label={`QcK Prism live 2-zone glow: ${rgbToHex(zone0)} and ${rgbToHex(zone1)}`}
      >
        <DeviceProductImage
          family="mousemat-qck-prism"
          category="mousepad"
          displayName={displayName}
          sizeClass="h-64 w-96 sm:h-72 sm:w-[540px] webgg-hero-prod relative z-10"
          variant="floating"
        />
      </div>
    </div>
  );

  return (
    <section
      aria-label={
        locale === "tr" ? "QcK Prism Çift Bölgeli RGB Kontrolü" : "QcK Prism 2-Zone RGB Control"
      }
      className="space-y-3 pb-4"
    >
      {/* Centered 2-tab bar (2 Bölgeli RGB Aydınlatma / Ayarlar) matching 8.1 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div
          role="tablist"
          aria-label={locale === "tr" ? "QcK Prism Sekmeleri" : "QcK Prism Tabs"}
          className="flex items-center gap-1 border-b border-white/10"
        >
          {subTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`qck-tab-${t.id}`}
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
          <StatusPill tone="ok">Wave 2 · 2-Zone RGB</StatusPill>
          <span className="inline-flex items-center rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-muted">
            USB · 0x150D
          </span>
        </div>
      </div>

      {/* 8.1 2 BÖLGELİ RGB AYDINLATMA */}
      {activeTab === "rgb" && (
        <div role="tabpanel" aria-labelledby="qck-tab-rgb" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                <span className="text-muted">{locale === "tr" ? "KENAR RGB:" : "EDGE RGB:"}</span>
                <span className="text-foreground">
                  {locale === "tr" ? "2 Bölge Aktif" : "2 Zones Active"}
                </span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {QCK_EFFECT_PILLS.map((eff) => {
                  const active = activeEffect === eff.id;
                  return (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => setActiveEffect(eff.id)}
                      className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? eff.shortTr : eff.shortEn}
                    </button>
                  );
                })}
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
            ambientRgb={`${zone0.r}, ${zone0.g}, ${zone0.b}`}
            leaders={
              <SpatialLeaderOverlay
                variant="qckTwoZone"
                labels={[
                  { text: locale === "tr" ? "Bölge 1" : "Zone 1", x: 430, y: 154 },
                  { text: locale === "tr" ? "Bölge 2" : "Zone 2", x: 752, y: 348 },
                ]}
              />
            }
            centerStage={centerMousepadStage}
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "2 BÖLGELİ KENAR RGB KONTROLÜ" : "2-ZONE EDGE RGB CONTROL"}
                  </h3>
                </div>

                {/* Zone 1 (Top) & Zone 2 (Bottom) + Chain Link Lock */}
                <div className="flex items-stretch gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                  <div className="flex-1 space-y-1.5 min-w-0">
                    {[
                      {
                        idx: 0 as const,
                        label: locale === "tr" ? "Bölge 1 (Üst)" : "Zone 1 (Top)",
                        color: zone0,
                        css: z1Css,
                      },
                      {
                        idx: 1 as const,
                        label: locale === "tr" ? "Bölge 2 (Alt)" : "Zone 2 (Bottom)",
                        color: zone1,
                        css: z2Css,
                      },
                    ].map((z) => {
                      const active = selectedZoneIdx === z.idx;
                      return (
                        <div
                          key={z.idx}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 border transition-colors ${
                            active
                              ? "border-[#6C63FF]/60 bg-[#6C63FF]/10"
                              : "border-transparent bg-transparent"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedZoneIdx(z.idx)}
                            className="flex items-center gap-2 text-xs font-medium text-foreground bg-transparent border-0 p-0 cursor-pointer truncate"
                          >
                            <span
                              className="h-3 w-3 rounded-full border border-white/40 shrink-0"
                              style={{ backgroundColor: z.css }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{z.label}</span>
                          </button>
                          <input
                            type="color"
                            aria-label={z.label}
                            value={rgbToHex(z.color)}
                            onChange={(e) => {
                              const nextCol = hexToRgb(e.target.value);
                              if (zonesLinked) {
                                onWriteTwoZoneRgb([nextCol, nextCol]);
                              } else {
                                onWriteTwoZoneRgb(
                                  z.idx === 0 ? [nextCol, zone1] : [zone0, nextCol],
                                );
                              }
                            }}
                            className="h-5 w-7 rounded border border-white/20 bg-transparent cursor-pointer shrink-0"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    aria-pressed={zonesLinked}
                    aria-label={
                      locale === "tr" ? "Bölge 1'i İki Tarafa Eşitle" : "Sync Zone 1 to Both"
                    }
                    onClick={syncZonesBoth}
                    className={`w-10 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                      zonesLinked
                        ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 4 Effect Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {QCK_EFFECT_PILLS.map((eff) => {
                    const active = activeEffect === eff.id;
                    return (
                      <button
                        key={eff.id}
                        type="button"
                        onClick={() => setActiveEffect(eff.id)}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? "border-[#6C63FF]/80 bg-[#6C63FF]/20 text-foreground"
                            : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                        }`}
                      >
                        {locale === "tr" ? eff.longTr : eff.longEn}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Duo Scenes */}
                <div className="flex flex-wrap gap-1.5">
                  {QCK_DUO_SCENES.map((scene) => (
                    <Button
                      key={scene.id}
                      size="sm"
                      variant="secondary"
                      className="h-6 px-2 text-[10px]"
                      onPress={() => onWriteTwoZoneRgb(scene.zones)}
                    >
                      {locale === "tr" ? scene.labelTr : scene.labelEn}
                    </Button>
                  ))}
                </div>

                {/* Rainbow Spectrum Slider */}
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
                    aria-label={locale === "tr" ? "Kenar RGB Spektrumu" : "Edge RGB Spectrum"}
                    onChange={(e) => {
                      const nextHue = Number(e.target.value);
                      setHueDeg(nextHue);
                      const col = hslToRgb(nextHue);
                      if (zonesLinked) {
                        onWriteTwoZoneRgb([col, col]);
                      } else {
                        onWriteTwoZoneRgb(selectedZoneIdx === 0 ? [col, zone1] : [zone0, col]);
                      }
                    }}
                    className="w-full accent-[#6C63FF] cursor-pointer"
                  />
                </div>

                <HeroSlider
                  label={locale === "tr" ? "Efekt Hızı" : "Effect Speed"}
                  min={1}
                  max={100}
                  step={1}
                  value={effectSpeed}
                  displayValue={`%${effectSpeed}`}
                  onChange={setEffectSpeed}
                />

                <HeroSlider
                  label={locale === "tr" ? "Aydınlatma Parlaklığı" : "Lighting Brightness"}
                  min={0}
                  max={100}
                  step={1}
                  value={brightnessPct}
                  displayValue={`%${brightnessPct}`}
                  onChange={(nextPct) => onSetBrightness?.(snapBrightnessByte(nextPct))}
                />
              </div>
            }
            rightColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "GENEL AYDINLATMA PARLAKLIĞI" : "GLOBAL LIGHTING BRIGHTNESS"}
                  </h3>
                </div>

                <RotaryBrightnessDial
                  locale={locale}
                  valueByte={brightness}
                  onChange={(nextByte) => onSetBrightness?.(nextByte)}
                />

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
                  <HeroSwitch
                    label={locale === "tr" ? "Canlı Önizleme" : "Live Preview"}
                    checked={streamingActive || livePreview}
                    onChange={(next) => {
                      setLivePreview(next);
                      onToggleStreaming?.(next);
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold tracking-wider text-muted block">
                    {locale === "tr" ? "Aydınlatma Zaman Aşımı" : "Lighting Idle Timeout"}
                  </span>
                  <Select
                    fullWidth
                    variant="secondary"
                    aria-label={
                      locale === "tr" ? "Aydınlatma Zaman Aşımı" : "Lighting Idle Timeout"
                    }
                    value={idleTimeoutSec}
                    onChange={(k) => {
                      if (k !== null) setIdleTimeoutSec(String(k));
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr" ? "Aydınlatma Zaman Aşımı" : "Lighting Idle Timeout"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {QCK_TIMEOUT_OPTIONS.map((opt) => (
                          <ListBox.Item
                            key={opt.id}
                            id={opt.id}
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
              </div>
            }
          />
        </div>
      )}

      {/* 8.1 AYARLAR TAB */}
      {activeTab === "settings" && (
        <div role="tabpanel" aria-labelledby="qck-tab-settings" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Settings className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                <span className="text-muted">USB:</span>
                <span className="text-foreground">Wave 2 · 2-Zone RGB (0x150D)</span>
              </span>
            }
            centerPills={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-3 text-[11px]"
                onPress={syncZonesBoth}
              >
                {locale === "tr" ? "Bölge 1'i İki Tarafa Eşitle" : "Sync Zone 1 to Both"}
              </Button>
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
            ambientRgb={`${zone0.r}, ${zone0.g}, ${zone0.b}`}
            leaders={<SpatialLeaderOverlay variant="mousepad" />}
            centerStage={centerMousepadStage}
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "CİHAZ & USB PROTOKOLÜ" : "DEVICE & USB PROTOCOL"}
                  </h3>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted">Model</span>
                    <span className="font-semibold text-foreground">{displayName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">USB PID</span>
                    <span className="font-mono text-foreground">0x150D</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">
                      {locale === "tr" ? "Bölge 1 / Bölge 2" : "Zone 1 / Zone 2"}
                    </span>
                    <span className="font-mono text-foreground">
                      {rgbToHex(zone0)} · {rgbToHex(zone1)}
                    </span>
                  </div>
                </div>

                <Button size="sm" variant="secondary" fullWidth onPress={syncZonesBoth}>
                  {locale === "tr" ? "Bölge 1'i İki Tarafa Eşitle" : "Sync Zone 1 to Both"}
                </Button>
              </div>
            }
            rightColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "CANLI AKIŞ POLİTİKASI" : "LIVE STREAMING POLICY"}
                  </h3>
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
              onPress={() => onWriteTwoZoneRgb(DEFAULT_QCK_ZONES)}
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
          onToggleLivePreview={(next) => {
            setLivePreview(next);
            onToggleStreaming?.(next);
          }}
          onUndo={() => (onUndo ? onUndo() : onWriteTwoZoneRgb(DEFAULT_QCK_ZONES))}
          undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
          primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
          onPrimaryAction={handleSave}
        />
      )}
    </section>
  );
}
