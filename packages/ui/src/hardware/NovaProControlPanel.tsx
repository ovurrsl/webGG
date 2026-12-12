import { type Locale, translate } from "@webgg/core";
import type { NovaProLineOutStreamMix, NovaProStatus } from "@webgg/drivers";
import {
  NOVA_OLED_BYTE_SIZE,
  NOVA_OLED_FEATURE_PAYLOAD_BYTES,
  NOVA_OLED_HEIGHT,
  NOVA_OLED_STRIP_BYTES,
  NOVA_OLED_WIDTH,
  Oled128x64Buffer,
  renderBatteryOledWidget128x64,
  renderClockOledWidget128x64,
  renderTelemetryOledWidget128x64,
  rgbaToOled128x64,
} from "@webgg/effects";
import { ArrowRight, Headphones, Lightbulb, Mic, Monitor, Settings, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { OledAdvancedStudioControls } from "./OledAdvancedStudioControls.js";
import { OledImageDitherUploader } from "./OledImageDitherUploader.js";

const EQ_LABELS = ["31", "62", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;

const NOVA_EQ_PRESETS = [
  { idx: 0, labelTr: "Düz", labelEn: "Flat" },
  { idx: 1, labelTr: "Bas Artırma", labelEn: "Bass Boost" },
  { idx: 2, labelTr: "Odak", labelEn: "Focus" },
  { idx: 4, labelTr: "Özel", labelEn: "Custom" },
] as const;

const NOVA_AUTO_OFF_OPTIONS = [
  { minutes: 0, labelTr: "Kapalı", labelEn: "Never" },
  { minutes: 1, labelTr: "1 Dakika", labelEn: "1 Minute" },
  { minutes: 5, labelTr: "5 Dakika", labelEn: "5 Minutes" },
  { minutes: 10, labelTr: "10 Dakika", labelEn: "10 Minutes" },
  { minutes: 15, labelTr: "15 Dakika", labelEn: "15 Minutes" },
  { minutes: 30, labelTr: "30 Dakika", labelEn: "30 Minutes" },
  { minutes: 60, labelTr: "60 Dakika", labelEn: "60 Minutes" },
] as const;

const NOVA_DIM_OPTIONS = [
  { level: 0, labelTr: "Kapalı", labelEn: "Off" },
  { level: 1, labelTr: "30 Saniye", labelEn: "30 Seconds" },
  { level: 2, labelTr: "1 Dakika", labelEn: "1 Minute" },
  { level: 5, labelTr: "5 Dakika", labelEn: "5 Minutes" },
  { level: 10, labelTr: "10 Dakika", labelEn: "10 Minutes" },
] as const;

function nearestNovaAutoOff(minutes: number): number {
  let best: number = NOVA_AUTO_OFF_OPTIONS[0].minutes;
  let bestDist = Math.abs(minutes - best);
  for (const opt of NOVA_AUTO_OFF_OPTIONS) {
    const d = Math.abs(minutes - opt.minutes);
    if (d < bestDist) {
      bestDist = d;
      best = opt.minutes;
    }
  }
  return best;
}

function nearestNovaDimLevel(level: number): number {
  let best: number = NOVA_DIM_OPTIONS[0].level;
  let bestDist = Math.abs(level - best);
  for (const opt of NOVA_DIM_OPTIONS) {
    const d = Math.abs(level - opt.level);
    if (d < bestDist) {
      bestDist = d;
      best = opt.level;
    }
  }
  return best;
}

export type NovaStudioTabId = "audio" | "settings";

export interface NovaProControlPanelProps {
  readonly locale: Locale;
  readonly status: NovaProStatus;
  readonly oledBitmap128x64?: Uint8Array | null | undefined;
  readonly oledBrightness?: number | undefined;
  readonly wirelessSpeedMode?: "speed" | "range" | undefined;
  readonly lineOutMode?: "speakers" | "stream" | undefined;
  readonly hideBottomDock?: boolean | undefined;
  readonly onOpenSonar?: (() => void) | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly onSetAncMode: (mode: "off" | "anc" | "transparency", transparencyLevel?: number) => void;
  readonly onSetSidetone: (level: 0 | 1 | 2 | 3) => void;
  readonly onChangeEqBands: (bandsDb: readonly number[]) => void;
  readonly onSetEqPreset: (presetIdx: number) => void;
  readonly onSetGainMode: (mode: "low" | "high") => void;
  readonly onSetMicVolume?: ((level: number) => void) | undefined;
  readonly onSetMicLedBrightness?: ((level: number) => void) | undefined;
  readonly onSetAutoOffMinutes?: ((minutes: number) => void) | undefined;
  readonly onSetWirelessSpeedMode?: ((mode: "speed" | "range") => void) | undefined;
  readonly onSetLineOutMode?: ((mode: "speakers" | "stream") => void) | undefined;
  readonly onSetLineOutStreamMix?: ((mix: NovaProLineOutStreamMix) => void) | undefined;
  readonly onSetBluetoothStartup?: ((enabled: boolean) => void) | undefined;
  readonly onSetBluetoothCallAutoMode?:
    | ((mode: "none" | "attenuate12db" | "mute") => void)
    | undefined;
  readonly onSetHomeScreenType?: ((mode: "detailed" | "simple") => void) | undefined;
  readonly onSetOledBrightness?: ((level: number) => void) | undefined;
  readonly onSetOledDimTimeout?: ((level: number) => void) | undefined;
  readonly onChangeOledBitmap?: ((bitmap128x64: Uint8Array) => void) | undefined;
  readonly onSendBaseStationOled?: ((oled: Oled128x64Buffer) => void) | undefined;
  readonly onRestoreBaseStationOled?: (() => void) | undefined;
  readonly onSaveOnboard?: (() => void) | undefined;
}

function pixelsToOled128x64(bitmap: Uint8Array | null | undefined): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  if (!bitmap || bitmap.byteLength !== NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT) {
    buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
    buf.drawBitmapText5x7("ARCTIS NOVA", 28, 26, true);
    return buf;
  }
  for (let y = 0; y < NOVA_OLED_HEIGHT; y++) {
    for (let x = 0; x < NOVA_OLED_WIDTH; x++) {
      if ((bitmap[y * NOVA_OLED_WIDTH + x] ?? 0) !== 0) {
        buf.setPixel(x, y, true);
      }
    }
  }
  return buf;
}

function oled128x64ToPixelFlags(buf: Oled128x64Buffer): Uint8Array {
  const out = new Uint8Array(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT);
  for (let y = 0; y < NOVA_OLED_HEIGHT; y++) {
    for (let x = 0; x < NOVA_OLED_WIDTH; x++) {
      out[y * NOVA_OLED_WIDTH + x] = buf.getPixel(x, y) ? 1 : 0;
    }
  }
  return out;
}

function unpack1024ToOled128x64(packed1024: Uint8Array): Oled128x64Buffer {
  if (packed1024.byteLength !== NOVA_OLED_BYTE_SIZE) {
    return new Oled128x64Buffer();
  }
  const left = new Uint8Array(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
  left.set([0x93, 0, 0, 64, 64], 0);
  left.set(packed1024.subarray(0, NOVA_OLED_STRIP_BYTES), 5);
  const right = new Uint8Array(NOVA_OLED_FEATURE_PAYLOAD_BYTES);
  right.set([0x93, 64, 0, 64, 64], 0);
  right.set(packed1024.subarray(NOVA_OLED_STRIP_BYTES, NOVA_OLED_BYTE_SIZE), 5);
  return Oled128x64Buffer.unpackNovaProFeatureStrips([left, right]);
}

function NovaBaseStationOledStage({
  status,
  wirelessMode,
  btEnabled,
  homeScreen,
}: {
  readonly status: NovaProStatus;
  readonly wirelessMode: "speed" | "range";
  readonly btEnabled: boolean;
  readonly homeScreen: "detailed" | "simple";
}) {
  const headsetPct =
    status.headsetBatteryPercent ?? Math.round((status.headsetBatteryBars / 8) * 100);
  const dockPct = Math.round((status.dockBatteryBars / 8) * 100);
  const volByte = status.wheelVolumeByte ?? 40;
  const volNorm = Math.max(0, Math.min(1, volByte / 56));
  const arcLen = Math.round(volNorm * 138);

  return (
    <div className="relative flex items-center justify-center w-full py-6 select-none">
      {/* Realistic Matte-Black Wireless Base Station DAC (macro bleed-under scale) */}
      <div
        className="relative w-[540px] lg:w-[620px] max-w-none shrink-0 scale-105 lg:scale-110 rounded-[32px] border border-white/15 bg-gradient-to-b from-[#1e2430] via-[#10141c] to-[#080a0f] p-6 shadow-[0_32px_70px_-14px_rgba(0,0,0,0.88),inset_0_1px_1px_rgba(255,255,255,0.2)]"
        role="img"
        aria-label="Arctis Nova Pro Wireless OLED Baz İstasyonu (DAC)"
      >
        <div className="flex items-center justify-between gap-4">
          {/* Left 128x64 OLED Display Panel */}
          <div className="flex-1 rounded-2xl border border-white/15 bg-[#04060a] p-3.5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)] space-y-2.5 font-mono">
            {/* Top Status Row */}
            <div className="flex items-center justify-between text-[10px] text-white/85">
              <span className="inline-flex items-center gap-1">
                <Headphones className="h-3 w-3" aria-hidden="true" />
                <span>%{headsetPct}</span>
              </span>
              <span className="rounded px-1.5 py-0.5 bg-white text-[#04060a] font-bold tracking-wider text-[9px]">
                USB-1
              </span>
              <span className="text-[9px] text-white/75">
                {btEnabled ? "BT" : "2.4G"} · {wirelessMode === "speed" ? "SPD" : "RNG"}
              </span>
            </div>

            {/* Middle Sample Rate + Battery Bars & Volume Arc */}
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1">
                <div className="border border-white/40 border-dashed px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-white">
                  48kHz / 24bit
                </div>
                {homeScreen === "detailed" && (
                  <div className="space-y-1 pt-0.5">
                    <div className="flex items-center gap-1.5 text-[9px] text-white/85">
                      <span className="w-3 font-bold border border-white/40 text-center">L</span>
                      <div className="flex-1 h-2 border border-white/40 p-[1px]">
                        <div className="h-full bg-white" style={{ width: `${headsetPct}%` }} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[9px] text-white/85">
                      <span className="w-3 font-bold border border-white/40 text-center">R</span>
                      <div className="flex-1 h-2 border border-white/40 p-[1px]">
                        <div className="h-full bg-white" style={{ width: `${dockPct}%` }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* VOL Ring Gauge */}
              <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="none"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="6"
                    strokeDasharray={`${arcLen} 180`}
                    transform="rotate(135 32 32)"
                  />
                </svg>
                <span className="absolute text-[9px] font-bold tracking-wider text-white">VOL</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[9px] text-white/60">
              <span>steelseries</span>
              <span>
                {status.ancMode.toLocaleUpperCase("en-US")} · Yedek %{dockPct}
              </span>
            </div>
          </div>

          {/* Right Brushed-Metal Control Wheel + Capacitive Ring */}
          <div className="flex flex-col items-center gap-3 shrink-0">
            <div className="h-28 w-28 rounded-full border-2 border-white/15 bg-gradient-to-br from-[#2d3545] via-[#141820] to-[#0a0c10] p-2 shadow-[0_12px_28px_rgba(0,0,0,0.8),inset_0_2px_4px_rgba(255,255,255,0.2)] flex items-center justify-center">
              <div className="h-full w-full rounded-full border border-white/10 bg-gradient-to-tl from-[#1b202b] to-[#0b0e14] flex items-center justify-center">
                <div className="h-12 w-12 rounded-full border border-white/10 bg-[#0d1016]/90" />
              </div>
            </div>
            <div className="h-6 w-6 rounded-full border border-white/30 bg-[#090b10] shadow-inner" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function NovaProControlPanel({
  locale,
  status,
  oledBitmap128x64,
  oledBrightness,
  wirelessSpeedMode,
  lineOutMode,
  hideBottomDock = false,
  onOpenSonar,
  onUndo,
  onSetAncMode,
  onSetSidetone,
  onChangeEqBands,
  onSetEqPreset,
  onSetGainMode,
  onSetMicVolume,
  onSetMicLedBrightness,
  onSetAutoOffMinutes,
  onSetWirelessSpeedMode,
  onSetLineOutMode,
  onSetLineOutStreamMix,
  onSetBluetoothStartup,
  onSetBluetoothCallAutoMode,
  onSetHomeScreenType,
  onSetOledBrightness,
  onSetOledDimTimeout,
  onChangeOledBitmap,
  onSendBaseStationOled,
  onRestoreBaseStationOled,
  onSaveOnboard,
}: NovaProControlPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeTab, setActiveTab] = useState<NovaStudioTabId>("audio");
  const [livePreview, setLivePreview] = useState(true);
  const [liveMicPreview, setLiveMicPreview] = useState(true);
  const [oledTestActive, setOledTestActive] = useState(false);
  const [showOledStudio, setShowOledStudio] = useState(false);
  const [localTranspLevel, setLocalTranspLevel] = useState(status.transparencyLevel ?? 7);
  const [localMicVol, setLocalMicVol] = useState(() => Math.min(10, Math.max(1, status.micVolume)));
  const [localMicLed, setLocalMicLed] = useState(status.micLedBrightness);
  const [localAutoOff, setLocalAutoOff] = useState(status.autoOffMinutes);
  const [localWirelessMode, setLocalWirelessMode] = useState<"speed" | "range">("speed");
  const [localLineOut, setLocalLineOut] = useState<"speakers" | "stream">(
    status.lineOutMode ?? "speakers",
  );
  const [localStreamMix, setLocalStreamMix] = useState<NovaProLineOutStreamMix>(
    status.lineOutStreamMix ?? { mainLeft: 100, mainRight: 100, aux: 80, mic: 65 },
  );
  const [localBtStartup, setLocalBtStartup] = useState<boolean>(status.bluetoothStartup ?? true);
  const [localBtCallMode, setLocalBtCallMode] = useState<"none" | "attenuate12db" | "mute">(
    status.bluetoothCallAutoMode ?? "none",
  );
  const [localHomeScreen, setLocalHomeScreen] = useState<"detailed" | "simple">(
    status.homeScreenType ?? "detailed",
  );
  const [localOledBright, setLocalOledBright] = useState(status.oledBrightness ?? 6);
  const [localOledDim, setLocalOledDim] = useState(status.oledDimTimer ?? 2);
  const [localOledPixels, setLocalOledPixels] = useState<Uint8Array>(() =>
    oled128x64ToPixelFlags(pixelsToOled128x64(null)),
  );
  const [drawing, setDrawing] = useState(false);
  const [ditherThreshold, setDitherThreshold] = useState(128);

  const effectiveTranspLevel = status.transparencyLevel ?? localTranspLevel;
  const effectiveWirelessMode =
    wirelessSpeedMode ??
    (status.wirelessSpeedMode && status.wirelessSpeedMode !== "unknown"
      ? status.wirelessSpeedMode
      : undefined) ??
    localWirelessMode;
  const effectiveLineOut = lineOutMode ?? status.lineOutMode ?? localLineOut;
  const effectiveOledBright = oledBrightness ?? status.oledBrightness ?? localOledBright;
  const effectiveBtStartup = status.bluetoothStartup ?? localBtStartup;
  const effectiveBtCallMode = status.bluetoothCallAutoMode ?? localBtCallMode;
  const effectiveHomeScreen = status.homeScreenType ?? localHomeScreen;
  const effectiveStreamMix = status.lineOutStreamMix ?? localStreamMix;
  const effectiveOledPixels = oledBitmap128x64 ?? localOledPixels;

  useEffect(() => {
    setLocalMicVol(Math.min(10, Math.max(1, status.micVolume)));
  }, [status.micVolume]);

  useEffect(() => {
    setLocalMicLed(status.micLedBrightness);
  }, [status.micLedBrightness]);

  useEffect(() => {
    setLocalAutoOff(status.autoOffMinutes);
  }, [status.autoOffMinutes]);

  useEffect(() => {
    if (status.bluetoothStartup !== undefined) setLocalBtStartup(status.bluetoothStartup);
  }, [status.bluetoothStartup]);

  useEffect(() => {
    if (status.bluetoothCallAutoMode !== undefined) {
      setLocalBtCallMode(status.bluetoothCallAutoMode);
    }
  }, [status.bluetoothCallAutoMode]);

  useEffect(() => {
    if (status.homeScreenType !== undefined) setLocalHomeScreen(status.homeScreenType);
  }, [status.homeScreenType]);

  useEffect(() => {
    if (status.lineOutStreamMix !== undefined) setLocalStreamMix(status.lineOutStreamMix);
  }, [status.lineOutStreamMix]);

  useEffect(() => {
    if (status.oledDimTimer !== undefined) setLocalOledDim(status.oledDimTimer);
  }, [status.oledDimTimer]);

  useEffect(() => {
    if (activeTab !== "settings" || !showOledStudio) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const buf = pixelsToOled128x64(effectiveOledPixels);
    ctx.fillStyle = "#030712";
    ctx.fillRect(0, 0, NOVA_OLED_WIDTH * 4, NOVA_OLED_HEIGHT * 4);
    ctx.fillStyle = "#38bdf8";
    for (let y = 0; y < NOVA_OLED_HEIGHT; y++) {
      for (let x = 0; x < NOVA_OLED_WIDTH; x++) {
        if (buf.getPixel(x, y)) {
          ctx.fillRect(x * 4, y * 4, 3.5, 3.5);
        }
      }
    }
  }, [activeTab, showOledStudio, effectiveOledPixels]);

  const commitOledBuffer = (buf: Oled128x64Buffer) => {
    const flags = oled128x64ToPixelFlags(buf);
    setLocalOledPixels(flags);
    onChangeOledBitmap?.(flags);
    onSendBaseStationOled?.(buf);
  };

  const paintPixelAtEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * NOVA_OLED_WIDTH);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * NOVA_OLED_HEIGHT);
    const buf = pixelsToOled128x64(effectiveOledPixels);
    buf.setPixel(x, y, true);
    commitOledBuffer(buf);
  };

  const hasNonZeroEqBands = status.eqBandsDb.some((b) => Math.abs(b) > 0.05);
  const effectiveEqPresetIdx =
    status.eqPreset === 0 && hasNonZeroEqBands
      ? 4
      : NOVA_EQ_PRESETS.some((p) => p.idx === status.eqPreset)
        ? status.eqPreset
        : hasNonZeroEqBands
          ? 4
          : 0;
  const activePresetMeta =
    NOVA_EQ_PRESETS.find((p) => p.idx === effectiveEqPresetIdx) ?? NOVA_EQ_PRESETS[0];
  const dockBatteryPct = Math.round((status.dockBatteryBars / 8) * 100);

  const subTabs: readonly {
    readonly id: NovaStudioTabId;
    readonly label: string;
    readonly icon: React.ReactNode;
  }[] = [
    {
      id: "audio",
      label: locale === "tr" ? "Ses" : "Audio",
      icon: <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "settings",
      label: locale === "tr" ? "Ayarlar" : "Settings",
      icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const handleSave = () => {
    if (onSaveOnboard) {
      onSaveOnboard();
    } else {
      onChangeEqBands(status.eqBandsDb);
    }
  };

  const handleUndo = () => {
    if (onUndo) {
      onUndo();
    } else {
      onSetEqPreset(0);
    }
  };

  return (
    <section aria-label="Arctis Nova Pro Wireless" className="space-y-3 pb-4">
      {/* Centered 2-tab bar (Ses / Ayarlar) matching 6.1 & 6.2 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div
          role="tablist"
          aria-label={
            locale === "tr" ? "Arctis Nova Pro Wireless Sekmeleri" : "Arctis Nova Pro Wireless Tabs"
          }
          className="flex items-center gap-1 border-b border-white/10"
        >
          {subTabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                id={`nova-tab-${t.id}`}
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-300 tabular-nums">
            {locale === "tr" ? "Kulaklık" : "Headset"}:{" "}
            {status.headsetBatteryPercent !== null ? `%${status.headsetBatteryPercent}` : "—"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-muted tabular-nums">
            HID 0x12E0 · {translate(locale, "web.sonarLockedBadge")}
          </span>
        </div>
      </div>

      {/* 6.1 SES */}
      {activeTab === "audio" && (
        <div role="tabpanel" aria-labelledby="nova-tab-audio" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Headphones className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                <span className="text-muted">
                  {locale === "tr" ? "DONANIM EQ:" : "HARDWARE EQ:"}
                </span>
                <span className="text-foreground">
                  {locale === "tr" ? activePresetMeta.labelTr : activePresetMeta.labelEn}
                </span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {NOVA_EQ_PRESETS.map((preset) => {
                  const active = effectiveEqPresetIdx === preset.idx;
                  return (
                    <button
                      key={preset.idx}
                      type="button"
                      onClick={() => onSetEqPreset(preset.idx)}
                      className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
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
                variant="secondary"
                className="h-7 px-3 text-[11px] border-[#6C63FF]/45 bg-[#6C63FF]/15 text-foreground"
                onPress={() => onOpenSonar?.()}
              >
                <span>{locale === "tr" ? "Sonar Stüdyosunda Aç" : "Open in Sonar Studio"}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="headset" />}
            centerStage={
              <div className="relative flex items-center justify-center w-full h-full pointer-events-none">
                <DeviceProductImage
                  family="headset-nova-pro"
                  category="headset"
                  displayName="Arctis Nova Pro Wireless"
                  sizeClass="h-[340px] w-[340px] sm:h-[460px] sm:w-[460px] lg:h-[500px] lg:w-[500px] scale-105"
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
                          aria-label={`EQ ${freq} Hz`}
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
                    aria-label={locale === "tr" ? "EQ Ön Ayarları" : "EQ Presets"}
                    value={String(effectiveEqPresetIdx)}
                    onChange={(k) => {
                      if (k !== null) onSetEqPreset(Number(k));
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr" ? "EQ Ön Ayarları" : "EQ Presets"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {[
                          { id: "0", label: locale === "tr" ? "Düz" : "Flat" },
                          { id: "1", label: locale === "tr" ? "Bas Artırma" : "Bass Boost" },
                          { id: "2", label: locale === "tr" ? "Odak" : "Focus" },
                          { id: "3", label: "Smiley" },
                          { id: "4", label: locale === "tr" ? "Özel" : "Custom" },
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
                      {locale === "tr" ? "MİKROFON & SIDETONE" : "MICROPHONE & SIDETONE"}
                    </h3>
                  </div>

                  <HeroSlider
                    label={translate(locale, "web.novaMicVolume")}
                    min={1}
                    max={10}
                    step={1}
                    value={localMicVol}
                    displayValue={`${localMicVol}/10`}
                    onChange={(next) => {
                      setLocalMicVol(next);
                      onSetMicVolume?.(next);
                    }}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold tracking-wider text-muted">
                      {locale === "tr" ? "KAZANÇ" : "GAIN"}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["low", "high"] as const).map((gm) => (
                        <Button
                          key={gm}
                          size="sm"
                          className={`h-7 px-2.5 text-[11px] rounded-full! ${
                            status.gainMode === gm
                              ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                              : ""
                          }`}
                          variant="secondary"
                          onPress={() => onSetGainMode(gm)}
                        >
                          {gm === "high"
                            ? locale === "tr"
                              ? "YÜKSEK"
                              : "HIGH"
                            : locale === "tr"
                              ? "DÜŞÜK"
                              : "LOW"}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr" ? "MİKROFON SIDETONE (0x39)" : "MICROPHONE SIDETONE (0x39)"}
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { lvl: 0 as const, tr: "OFF", en: "OFF" },
                          { lvl: 1 as const, tr: "DÜŞÜK", en: "LOW" },
                          { lvl: 2 as const, tr: "ORTA", en: "MED" },
                          { lvl: 3 as const, tr: "YÜKSEK", en: "HIGH" },
                        ] as const
                      ).map((opt) => (
                        <Button
                          key={opt.lvl}
                          size="sm"
                          className={`h-7 px-1 text-[10px] rounded-full! ${
                            status.sidetoneLevel === opt.lvl
                              ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                              : ""
                          }`}
                          variant="secondary"
                          onPress={() => onSetSidetone(opt.lvl)}
                        >
                          {locale === "tr" ? opt.tr : opt.en}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-wider text-muted">
                        {locale === "tr" ? "CANLI MİKROFON ÖNİZLEME" : "LIVE MIC PREVIEW"}
                      </span>
                      <HeroSwitch
                        label=""
                        ariaLabel={locale === "tr" ? "Canlı Mikrofon Önizleme" : "Live Mic Preview"}
                        checked={liveMicPreview}
                        onChange={setLiveMicPreview}
                      />
                    </div>
                    <div className="rounded-lg border border-[#6C63FF]/35 bg-[#6C63FF]/10 px-3 py-1.5 flex items-center justify-center gap-2 text-[#A5B4FC]">
                      <Mic className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
                      <svg viewBox="0 0 120 18" className="h-4 w-28" aria-hidden="true">
                        {[8, 16, 24, 32, 40, 48, 72, 80, 88, 96, 104, 112].map((x, idx) => {
                          const h = liveMicPreview ? 4 + ((idx * 5) % 10) : 2;
                          return (
                            <line
                              key={x}
                              x1={x}
                              y1={9 - h / 2}
                              x2={x}
                              y2={9 + h / 2}
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  {/* Preserved compact ANC / Transparency controls */}
                  <div className="space-y-1.5 pt-1 border-t border-white/[0.08]">
                    <div className="grid grid-cols-3 gap-1">
                      {(["off", "anc", "transparency"] as const).map((mode) => (
                        <Button
                          key={mode}
                          size="sm"
                          className={`h-7 text-[10px] rounded-full! ${
                            status.ancMode === mode
                              ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                              : ""
                          }`}
                          variant="secondary"
                          onPress={() =>
                            onSetAncMode(
                              mode,
                              mode === "transparency" ? effectiveTranspLevel : undefined,
                            )
                          }
                        >
                          {mode === "off"
                            ? locale === "tr"
                              ? "Kapalı"
                              : "Off"
                            : mode === "anc"
                              ? "ANC"
                              : locale === "tr"
                                ? "Şeffaf"
                                : "Transp."}
                        </Button>
                      ))}
                    </div>
                    <HeroSlider
                      label={translate(locale, "web.novaTransparencyLevel")}
                      min={1}
                      max={10}
                      step={1}
                      value={effectiveTranspLevel}
                      displayValue={`${effectiveTranspLevel}/10`}
                      onChange={(next) => {
                        setLocalTranspLevel(next);
                        onSetAncMode("transparency", next);
                      }}
                    />
                  </div>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "ÇIKIŞ & KANAL MİKSERİ" : "OUTPUT & CHANNEL MIXER"}
                    </h3>
                  </div>

                  <Select
                    fullWidth
                    variant="secondary"
                    aria-label={translate(locale, "web.novaLineOutMode")}
                    value={effectiveLineOut}
                    onChange={(k) => {
                      if (k === "speakers" || k === "stream") {
                        setLocalLineOut(k);
                        onSetLineOutMode?.(k);
                      }
                    }}
                  >
                    <Label className="sr-only">{translate(locale, "web.novaLineOutMode")}</Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item
                          id="speakers"
                          textValue={translate(locale, "web.novaLineOutSpeakers")}
                        >
                          {translate(locale, "web.novaLineOutSpeakers")}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                        <ListBox.Item
                          id="stream"
                          textValue={translate(locale, "web.novaLineOutStream")}
                        >
                          {translate(locale, "web.novaLineOutStream")}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>

                  {/* 3 Vertical #FF5200 Orange Faders: Main, Aux, Mic */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[
                      {
                        id: "main",
                        label: "Main",
                        ariaLabel: locale === "tr" ? "Ana Ses (Main)" : "Main Output",
                        val: effectiveStreamMix.mainLeft,
                        onChange: (next: number) => {
                          const updated: NovaProLineOutStreamMix = {
                            ...effectiveStreamMix,
                            mainLeft: next,
                            mainRight: next,
                          };
                          setLocalStreamMix(updated);
                          onSetLineOutStreamMix?.(updated);
                        },
                      },
                      {
                        id: "aux",
                        label: "Aux",
                        ariaLabel: "Aux",
                        val: effectiveStreamMix.aux,
                        onChange: (next: number) => {
                          const updated: NovaProLineOutStreamMix = {
                            ...effectiveStreamMix,
                            aux: next,
                          };
                          setLocalStreamMix(updated);
                          onSetLineOutStreamMix?.(updated);
                        },
                      },
                      {
                        id: "mic",
                        label: "Mic",
                        ariaLabel: locale === "tr" ? "Mikrofon" : "Mic",
                        val: effectiveStreamMix.mic,
                        onChange: (next: number) => {
                          const updated: NovaProLineOutStreamMix = {
                            ...effectiveStreamMix,
                            mic: next,
                          };
                          setLocalStreamMix(updated);
                          onSetLineOutStreamMix?.(updated);
                        },
                      },
                    ].map((ch) => (
                      <div key={ch.id} className="flex flex-col items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-muted">{ch.label}</span>
                        <Slider
                          orientation="vertical"
                          value={ch.val}
                          minValue={0}
                          maxValue={100}
                          step={5}
                          aria-label={ch.ariaLabel}
                          className="items-center"
                          onChange={(nextVal) =>
                            ch.onChange(
                              typeof nextVal === "number" ? nextVal : (nextVal[0] ?? ch.val),
                            )
                          }
                        >
                          <Slider.Track>
                            <Slider.Fill style={{ backgroundColor: "#FF5200" }} />
                            <Slider.Thumb />
                          </Slider.Track>
                        </Slider>
                        <span className="font-mono text-[10px] text-foreground tabular-nums">
                          %{ch.val}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            }
          />
        </div>
      )}

      {/* 6.2 AYARLAR (OLED Baz İstasyonu) */}
      {activeTab === "settings" && (
        <div role="tabpanel" aria-labelledby="nova-tab-settings" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <Monitor className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                <span className="text-muted">
                  {locale === "tr" ? "BAZ İSTASYONU:" : "BASE STATION:"}
                </span>
                <span className="text-foreground">USB-1 • 48kHz/24bit</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 tabular-nums">
                  {locale === "tr" ? "Yedek Batarya:" : "Spare Battery:"} %{dockBatteryPct}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = effectiveWirelessMode === "speed" ? "range" : "speed";
                    setLocalWirelessMode(next);
                    onSetWirelessSpeedMode?.(next);
                  }}
                  className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground cursor-pointer"
                >
                  2.4GHz{" "}
                  {effectiveWirelessMode === "speed"
                    ? locale === "tr"
                      ? "Hız Modu"
                      : "Speed Mode"
                    : locale === "tr"
                      ? "Menzil Modu"
                      : "Range Mode"}
                </button>
              </div>
            }
            rightAction={
              <Button
                size="sm"
                variant={oledTestActive ? "primary" : "secondary"}
                className="h-7 px-3 text-[11px]"
                onPress={() => {
                  setOledTestActive((p) => !p);
                  setShowOledStudio(true);
                }}
              >
                {locale === "tr" ? "OLED Ekran Testi" : "OLED Screen Test"}
              </Button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="novaBaseDac" />}
            centerStage={
              <NovaBaseStationOledStage
                status={status}
                wirelessMode={effectiveWirelessMode}
                btEnabled={effectiveBtStartup}
                homeScreen={effectiveHomeScreen}
              />
            }
            leftColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "GÜÇ SEÇENEKLERİ" : "POWER OPTIONS"}
                    </h3>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr"
                        ? "KULAKLIĞI ŞU SÜRE İŞLEM YAPILMAZSA KAPAT"
                        : "TURN OFF HEADSET AFTER INACTIVITY"}
                    </span>
                    <Select
                      fullWidth
                      variant="secondary"
                      aria-label={translate(locale, "web.novaAutoOffMinutes")}
                      value={String(nearestNovaAutoOff(localAutoOff))}
                      onChange={(k) => {
                        if (k !== null) {
                          const mins = Number(k);
                          setLocalAutoOff(mins);
                          onSetAutoOffMinutes?.(mins);
                        }
                      }}
                    >
                      <Label className="sr-only">
                        {translate(locale, "web.novaAutoOffMinutes")}
                      </Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {NOVA_AUTO_OFF_OPTIONS.map((opt) => (
                            <ListBox.Item
                              key={opt.minutes}
                              id={String(opt.minutes)}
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
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-muted">
                      <span>
                        {locale === "tr"
                          ? "MİKROFON SESSİZDEYKEN PARLAKLIK"
                          : "MIC MUTE LED BRIGHTNESS"}
                      </span>
                      <Lightbulb className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    </div>
                    <HeroSlider
                      label={translate(locale, "web.novaMicLedBrightness")}
                      min={0}
                      max={10}
                      step={1}
                      value={localMicLed}
                      displayValue={`${localMicLed}/10`}
                      onChange={(next) => {
                        setLocalMicLed(next);
                        onSetMicLedBrightness?.(next);
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr" ? "2.4G MODU" : "2.4G MODE"}
                    </span>
                    <Select
                      fullWidth
                      variant="secondary"
                      aria-label={translate(locale, "web.novaWirelessMode")}
                      value={effectiveWirelessMode}
                      onChange={(k) => {
                        if (k === "speed" || k === "range") {
                          setLocalWirelessMode(k);
                          onSetWirelessSpeedMode?.(k);
                        }
                      }}
                    >
                      <Label className="sr-only">{translate(locale, "web.novaWirelessMode")}</Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item
                            id="speed"
                            textValue={locale === "tr" ? "Hız (Düşük Gecikme)" : "Speed"}
                          >
                            {locale === "tr" ? "Hız" : "Speed"}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                          <ListBox.Item
                            id="range"
                            textValue={locale === "tr" ? "Menzil (Geniş Kapsama)" : "Range"}
                          >
                            {locale === "tr" ? "Menzil (Geniş Kapsama)" : "Range"}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "BLUETOOTH & ÇAĞRI DAVRANIŞI"
                        : "BLUETOOTH & CALL BEHAVIOR"}
                    </h3>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold tracking-wider text-muted block">
                      {locale === "tr" ? "BLUETOOTH VARSAYILANI" : "BLUETOOTH DEFAULT"}
                    </span>
                    <p className="text-[11px] text-muted">
                      {locale === "tr"
                        ? "Kulaklık açıldığında Bluetooth'u açar."
                        : "Powers on Bluetooth when headset turns on."}
                    </p>
                    <HeroSwitch
                      label={
                        effectiveBtStartup
                          ? locale === "tr"
                            ? "Etkin"
                            : "Enabled"
                          : locale === "tr"
                            ? "Kapalı"
                            : "Off"
                      }
                      checked={effectiveBtStartup}
                      onChange={(next) => {
                        setLocalBtStartup(next);
                        onSetBluetoothStartup?.(next);
                      }}
                    />
                  </div>

                  <fieldset className="space-y-1.5 border-0 p-0 m-0 pt-1 border-t border-white/[0.08]">
                    <legend className="text-[10px] font-bold tracking-wider text-muted mb-1">
                      {locale === "tr" ? "BLUETOOTH ÇAĞRISI" : "BLUETOOTH CALL"}
                    </legend>
                    {(
                      [
                        {
                          id: "none",
                          tr: "Çağrılar sırasında hiçbir şey yapma",
                          en: "Do nothing during calls",
                        },
                        {
                          id: "attenuate12db",
                          tr: "Çağrılar sırasında oyun sesini 12 dB düşür",
                          en: "Lower game audio by 12 dB during calls",
                        },
                        {
                          id: "mute",
                          tr: "Çağrılar sırasında oyun sesini sessize al",
                          en: "Mute game audio during calls",
                        },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-center gap-2 text-[11px] text-foreground cursor-pointer"
                      >
                        <input
                          type="radio"
                          name="nova-bt-call-mode"
                          checked={effectiveBtCallMode === opt.id}
                          onChange={() => {
                            setLocalBtCallMode(opt.id);
                            onSetBluetoothCallAutoMode?.(opt.id);
                          }}
                          className="accent-[#6C63FF]"
                        />
                        <span>{locale === "tr" ? opt.tr : opt.en}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </>
            }
            rightColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "OLED BAZ İSTASYONU EKRANI" : "OLED BASE STATION SCREEN"}
                  </h3>
                </div>

                <HeroSlider
                  label={translate(locale, "web.novaOledBrightness")}
                  min={1}
                  max={10}
                  step={1}
                  value={effectiveOledBright}
                  displayValue={`${effectiveOledBright}/10`}
                  onChange={(next) => {
                    setLocalOledBright(next);
                    onSetOledBrightness?.(next);
                  }}
                />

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
                      locale === "tr" ? "OLED Boşta Karartma (0x83)" : "OLED Screen Idle Dim (0x83)"
                    }
                    value={String(nearestNovaDimLevel(localOledDim))}
                    onChange={(k) => {
                      if (k !== null) {
                        const lvl = Number(k);
                        setLocalOledDim(lvl);
                        onSetOledDimTimeout?.(lvl);
                      }
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr"
                        ? "OLED Boşta Karartma (0x83)"
                        : "OLED Screen Idle Dim (0x83)"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {NOVA_DIM_OPTIONS.map((opt) => (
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
                    {locale === "tr" ? "OLED ANA EKRAN MODU" : "OLED HOME SCREEN MODE"}
                  </span>
                  <Select
                    fullWidth
                    variant="secondary"
                    aria-label={
                      locale === "tr" ? "Ana Ekran Görünümü (0x89)" : "Base Home Screen View (0x89)"
                    }
                    value={effectiveHomeScreen}
                    onChange={(k) => {
                      if (k === "detailed" || k === "simple") {
                        setLocalHomeScreen(k);
                        onSetHomeScreenType?.(k);
                      }
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr"
                        ? "Ana Ekran Görünümü (0x89)"
                        : "Base Home Screen View (0x89)"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item
                          id="detailed"
                          textValue={locale === "tr" ? "Ayrıntılı" : "Detailed"}
                        >
                          {locale === "tr" ? "Ayrıntılı" : "Detailed"}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                        <ListBox.Item id="simple" textValue={locale === "tr" ? "Sade" : "Simple"}>
                          {locale === "tr" ? "Sade" : "Simple"}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </div>

                {/* Expandable 128x64 OLED Canvas & Dither Studio */}
                <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth
                    onPress={() => setShowOledStudio((p) => !p)}
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showOledStudio
                        ? locale === "tr"
                          ? "128×64 OLED Tuvali Gizle"
                          : "Hide 128×64 OLED Canvas"
                        : locale === "tr"
                          ? "128×64 OLED Tuval & Görsel Yükle"
                          : "128×64 OLED Canvas & Upload"}
                    </span>
                  </Button>

                  {showOledStudio && (
                    <div className="space-y-3 pt-1">
                      <canvas
                        ref={canvasRef}
                        width={NOVA_OLED_WIDTH * 4}
                        height={NOVA_OLED_HEIGHT * 4}
                        className="webgg-oled-canvas-64"
                        aria-label={
                          locale === "tr"
                            ? "128x64 Baz İstasyonu OLED çizim alanı"
                            : "128x64 Base Station OLED drawing canvas"
                        }
                        onPointerDown={(e) => {
                          setDrawing(true);
                          paintPixelAtEvent(e);
                        }}
                        onPointerMove={(e) => {
                          if (drawing) paintPixelAtEvent(e);
                        }}
                        onPointerUp={() => setDrawing(false)}
                        onPointerLeave={() => setDrawing(false)}
                      />

                      <OledImageDitherUploader
                        locale={locale}
                        targetWidth={128}
                        targetHeight={64}
                        threshold={ditherThreshold}
                        onThresholdChange={setDitherThreshold}
                        onDithered={(rgba, threshold) => {
                          commitOledBuffer(rgbaToOled128x64(rgba, threshold));
                        }}
                        onApplyClockWidget={() => commitOledBuffer(renderClockOledWidget128x64())}
                        onApplyBatteryWidget={() =>
                          commitOledBuffer(
                            renderBatteryOledWidget128x64({
                              primaryPercent: status.headsetBatteryPercent,
                              secondaryPercent: dockBatteryPct,
                            }),
                          )
                        }
                        onApplyTelemetryWidget={() =>
                          commitOledBuffer(
                            renderTelemetryOledWidget128x64({
                              title: "ARCTIS NOVA",
                              primaryMetric: `VOL ${status.wheelVolumeByte ?? 0}`,
                              secondaryMetric: `ANC ${status.ancMode.toLocaleUpperCase("en-US")}`,
                            }),
                          )
                        }
                        onInvert={() => {
                          const buf = pixelsToOled128x64(effectiveOledPixels);
                          buf.invert();
                          commitOledBuffer(buf);
                        }}
                        onClear={() => commitOledBuffer(new Oled128x64Buffer())}
                        onRestoreStock={() => onRestoreBaseStationOled?.()}
                        restoreLabel={`${translate(locale, "web.oledRestoreStock")} (0x95)`}
                      />

                      <OledAdvancedStudioControls
                        locale={locale}
                        target="128x64"
                        ditherThreshold={ditherThreshold}
                        onApplyPackedFrame={(packed1024) =>
                          commitOledBuffer(unpack1024ToOled128x64(packed1024))
                        }
                      />

                      {onSendBaseStationOled && (
                        <Button
                          size="sm"
                          variant="primary"
                          fullWidth
                          onPress={() =>
                            onSendBaseStationOled(pixelsToOled128x64(effectiveOledPixels))
                          }
                        >
                          {locale === "tr"
                            ? "Baz İstasyonu OLED'e Gönder (0x93)"
                            : "Send to Base OLED (0x93)"}
                        </Button>
                      )}
                    </div>
                  )}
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
              onPress={() => onSetEqPreset(4)}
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
          onUndo={handleUndo}
          undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
          primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
          onPrimaryAction={handleSave}
        />
      )}
    </section>
  );
}
