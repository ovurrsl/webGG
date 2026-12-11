import { type Locale, translate } from "@webgg/core";
import type { NovaProLineOutStreamMix, NovaProStatus } from "@webgg/drivers";
import {
  NOVA_OLED_HEIGHT,
  NOVA_OLED_WIDTH,
  Oled128x64Buffer,
  renderBatteryOledWidget128x64,
  renderClockOledWidget128x64,
  renderTelemetryOledWidget128x64,
  rgbaToOled128x64,
} from "@webgg/effects";
import { AudioWaveform, Headphones, Mic, Monitor, Radio } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { Button, Card, Chip, Label, Separator, Slider, Surface } from "../primitives/ui-kit.js";
import { OledImageDitherUploader } from "./OledImageDitherUploader.js";

const EQ_LABELS = ["31", "62", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;
const NOVA_AUTO_OFF_OPTIONS = [0, 1, 5, 10, 15, 30, 60] as const;

export type NovaStudioTabId = "audio" | "micPower" | "oled";

export interface NovaProControlPanelProps {
  readonly locale: Locale;
  readonly status: NovaProStatus;
  readonly oledBitmap128x64?: Uint8Array | null | undefined;
  readonly oledBrightness?: number | undefined;
  readonly wirelessSpeedMode?: "speed" | "range" | undefined;
  readonly lineOutMode?: "speakers" | "stream" | undefined;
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

export function NovaProControlPanel({
  locale,
  status,
  oledBitmap128x64,
  oledBrightness,
  wirelessSpeedMode,
  lineOutMode,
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
  const [focusZone, setFocusZone] = useState<"anc" | "eq" | "battery" | "dock">("anc");
  const [localTranspLevel, setLocalTranspLevel] = useState(status.transparencyLevel ?? 7);
  const [localMicVol, setLocalMicVol] = useState(() => Math.min(10, Math.max(1, status.micVolume)));
  const [localMicLed, setLocalMicLed] = useState(status.micLedBrightness);
  const [localAutoOff, setLocalAutoOff] = useState(status.autoOffMinutes);
  const [localWirelessMode, setLocalWirelessMode] = useState<"speed" | "range">("speed");
  const [localLineOut, setLocalLineOut] = useState<"speakers" | "stream">(
    status.lineOutMode ?? "speakers",
  );
  const [localStreamMix, setLocalStreamMix] = useState<NovaProLineOutStreamMix>(
    status.lineOutStreamMix ?? { mainLeft: 100, mainRight: 100, aux: 100, mic: 100 },
  );
  const [localBtStartup, setLocalBtStartup] = useState<boolean>(status.bluetoothStartup ?? false);
  const [localBtCallMode, setLocalBtCallMode] = useState<"none" | "attenuate12db" | "mute">(
    status.bluetoothCallAutoMode ?? "none",
  );
  const [localHomeScreen, setLocalHomeScreen] = useState<"detailed" | "simple">(
    status.homeScreenType ?? "detailed",
  );
  const [localOledBright, setLocalOledBright] = useState(status.oledBrightness ?? 6);
  const [localOledDim, setLocalOledDim] = useState(status.oledDimTimer ?? 1);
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
    if (activeTab !== "oled") return;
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
  }, [activeTab, effectiveOledPixels]);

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

  const tabs: readonly StudioTabItem<NovaStudioTabId>[] = [
    { id: "audio", label: translate(locale, "web.tabNovaAudio") },
    { id: "micPower", label: translate(locale, "web.tabNovaMicPower") },
    { id: "oled", label: translate(locale, "web.tabNovaOled") },
  ];

  return (
    <div className="space-y-4">
      <Card className="card--secondary p-1">
        <Card.Content className="px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <DeviceProductImage
                family="headset-nova-pro"
                category="headset"
                displayName="Arctis Nova Pro Wireless"
                sizeClass="h-10 w-10 shrink-0"
                variant="framed"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    Arctis Nova Pro Wireless
                  </h2>
                  <Chip size="sm" variant="soft" color="accent">
                    <Chip.Label className="font-mono text-[10px] font-semibold">
                      HID 0x12E0 · {translate(locale, "web.sonarLockedBadge")}
                    </Chip.Label>
                  </Chip>
                </div>
                <p className="text-xs text-muted truncate">
                  {`${locale === "tr" ? "Ses Tekerleği" : "Wheel Volume"}: ${
                    status.wheelVolumeByte ?? "—"
                  } · Gain: ${status.gainMode.toLocaleUpperCase("en-US")}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="ok">
                {locale === "tr" ? "Kulaklık" : "Headset"}:{" "}
                {status.headsetBatteryPercent !== null ? `%${status.headsetBatteryPercent}` : "—"}
              </StatusPill>
              <StatusPill tone="local">
                {locale === "tr" ? "Yedek Pil" : "Dock Slot"}:{" "}
                {Math.round((status.dockBatteryBars / 8) * 100)}%
              </StatusPill>
              {onSaveOnboard && (
                <Button size="sm" variant="primary" onPress={onSaveOnboard}>
                  {locale === "tr" ? "Donanıma Kaydet (0x09)" : "Save Onboard (0x09)"}
                </Button>
              )}
            </div>
          </div>
        </Card.Content>
        <Separator />
        <Card.Content className="px-3 py-1.5">
          <StudioTabBar
            ariaLabel={
              locale === "tr"
                ? "Arctis Nova Pro Wireless Stüdyo Sekmeleri"
                : "Arctis Nova Pro Wireless Studio Tabs"
            }
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </Card.Content>
      </Card>

      {activeTab === "audio" && (
        <div className="webgg-studio-stage">
          <div className="webgg-stage-left">
            <Card className={focusZone === "anc" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}>
              <GlassBandHeader
                tone="cyan"
                icon={<Headphones className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "ANC & Akustik Kontroller" : "ANC & Acoustic Controls"}
              />

              <Card.Content className="space-y-4 pt-3">
                <div className="space-y-1.5">
                  <div className="font-semibold">ANC / Transparency</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["off", "anc", "transparency"] as const).map((mode) => (
                      <Button
                        key={mode}
                        size="sm"
                        variant={status.ancMode === mode ? "primary" : "secondary"}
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

                <div className="space-y-1.5">
                  <div className="font-semibold">Sidetone (0x39)</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([0, 1, 2, 3] as const).map((lvl) => (
                      <Button
                        key={lvl}
                        size="sm"
                        variant={status.sidetoneLevel === lvl ? "primary" : "secondary"}
                        className="tabular-nums"
                        onPress={() => onSetSidetone(lvl)}
                      >
                        {lvl === 0 ? "Off" : `L${lvl}`}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold">Gain Mode</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["low", "high"] as const).map((gm) => (
                      <Button
                        key={gm}
                        size="sm"
                        variant={status.gainMode === gm ? "primary" : "secondary"}
                        onPress={() => onSetGainMode(gm)}
                      >
                        {gm.toLocaleUpperCase("en-US")}
                      </Button>
                    ))}
                  </div>
                </div>
              </Card.Content>
            </Card>

            <Card className="p-1 text-xs">
              <GlassBandHeader
                tone="indigo"
                icon={<Mic className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "Mikrofon & Kablosuz" : "Mic & Wireless"}
                actions={
                  <Button size="sm" variant="secondary" onPress={() => setActiveTab("micPower")}>
                    {locale === "tr" ? "Detay" : "More"}
                  </Button>
                }
              />
              <Card.Content className="grid grid-cols-2 gap-2 pt-3 font-mono text-[11px] tabular-nums">
                <Surface variant="secondary" className="rounded-xl p-2 border border-border">
                  <div className="text-[10px] text-muted">Mic Level</div>
                  <div className="font-bold">{localMicVol}/10</div>
                </Surface>
                <Surface variant="secondary" className="rounded-xl p-2 border border-border">
                  <div className="text-[10px] text-muted">2.4G Mode</div>
                  <div className="font-bold uppercase">{effectiveWirelessMode}</div>
                </Surface>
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
                family="headset-nova-pro"
                category="headset"
                displayName="Arctis Nova Pro Wireless"
                sizeClass="h-64 w-64 sm:h-80 sm:w-80 webgg-hero-prod relative z-10"
                variant="floating"
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mt-2">
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "anc" ? "true" : "false"}
                onClick={() => setFocusZone("anc")}
              >
                ANC · {status.ancMode.toLocaleUpperCase("en-US")}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "eq" ? "true" : "false"}
                onClick={() => setFocusZone("eq")}
              >
                EQ · {["Flat", "Bass", "Focus", "Smiley", "Custom"][status.eqPreset ?? 0] ?? "Flat"}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "battery" ? "true" : "false"}
                onClick={() => setFocusZone("battery")}
              >
                {locale === "tr" ? "ÇİFT PİL" : "DUAL BATTERY"}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "dock" ? "true" : "false"}
                onClick={() => setFocusZone("dock")}
              >
                {locale === "tr" ? "BAZ İSTASYONU" : "BASE STATION"}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active="false"
                onClick={() => setActiveTab("oled")}
              >
                OLED · 128×64
              </button>
            </div>
          </div>

          <div className="webgg-stage-right">
            <Card className={focusZone === "eq" ? "p-1 webgg-glass-hl" : "p-1"}>
              <GlassBandHeader
                tone="indigo"
                icon={<AudioWaveform className="h-4 w-4" aria-hidden="true" />}
                title={
                  locale === "tr"
                    ? "10-Bant Özel EQ (-10..+10 dB)"
                    : "10-Band Custom EQ (-10..+10 dB)"
                }
                actions={
                  <div className="flex flex-wrap gap-1">
                    {["Flat", "Bass", "Focus", "Smiley", "Custom"].map((name, idx) => (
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
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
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
                          aria-label={`EQ ${freq} Hz`}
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

            <Card
              className={focusZone === "battery" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}
            >
              <GlassBandHeader
                tone="green"
                title={locale === "tr" ? "Çift Pil Sistemi" : "Dual Battery System"}
              />
              <Card.Content className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-muted">
                      {locale === "tr" ? "Kulaklık Pili" : "Headset Battery"}
                    </span>
                    <span className="font-mono">
                      {status.headsetBatteryPercent !== null
                        ? `%${status.headsetBatteryPercent}`
                        : "—"}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-success"
                      style={{
                        width: `${Math.min(100, Math.max(0, status.headsetBatteryPercent ?? 0))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-muted">
                      {locale === "tr" ? "Baz İstasyonu Yedek" : "Dock Spare"}
                    </span>
                    <span className="font-mono">
                      %{Math.round((status.dockBatteryBars / 8) * 100)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{
                        width: `${Math.min(100, Math.max(0, Math.round((status.dockBatteryBars / 8) * 100)))}%`,
                      }}
                    />
                  </div>
                </div>
              </Card.Content>
            </Card>

            <Card className={focusZone === "dock" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}>
              <GlassBandHeader
                tone="violet"
                icon={<Monitor className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "Baz İstasyonu · Hızlı Görünüm" : "Base Station · Quick"}
                actions={
                  <Button size="sm" variant="secondary" onPress={() => setActiveTab("oled")}>
                    {locale === "tr" ? "OLED Stüdyo" : "OLED Studio"}
                  </Button>
                }
              />
              <Card.Content className="flex flex-wrap items-center justify-between gap-2 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant={effectiveHomeScreen === "detailed" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalHomeScreen("detailed");
                      onSetHomeScreenType?.("detailed");
                    }}
                  >
                    {locale === "tr" ? "Detaylı Ekran" : "Detailed"}
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveHomeScreen === "simple" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalHomeScreen("simple");
                      onSetHomeScreenType?.("simple");
                    }}
                  >
                    {locale === "tr" ? "Sade Ekran" : "Simple"}
                  </Button>
                </div>
                <span className="font-mono text-[11px] text-muted">
                  BT: {effectiveBtStartup ? "Auto On" : "Manual"}
                </span>
              </Card.Content>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "micPower" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <Card className="p-1">
            <Card.Header>
              <Card.Title className="inline-flex items-center gap-2 text-sm">
                <Mic className="h-4 w-4 text-accent" aria-hidden="true" />
                {locale === "tr" ? "Çift Pil & Mikrofon" : "Dual Battery & Microphone"}
              </Card.Title>
            </Card.Header>

            <Card.Content className="space-y-4">
              <Surface
                variant="secondary"
                className="space-y-2 p-3 rounded-2xl border border-border tabular-nums"
              >
                <div className="flex justify-between">
                  <span>{locale === "tr" ? "Kulaklık Pili" : "Headset Battery"}</span>
                  <strong>
                    {status.headsetBatteryPercent === 0 &&
                    status.connectionState === "connected_sleeping"
                      ? locale === "tr"
                        ? "Kulaklık Kapalı"
                        : "Headset Off"
                      : `${status.headsetBatteryBars}/8 (${status.headsetBatteryPercent}%)`}
                  </strong>
                </div>
                <svg width="100%" height="8" aria-hidden="true" className="text-accent">
                  <rect width="100%" height="8" rx="4" fill="rgba(148,163,184,0.25)" />
                  <rect
                    width={`${Math.min(100, Math.round((status.headsetBatteryBars / 8) * 100))}%`}
                    height="8"
                    rx="4"
                    fill="currentColor"
                  />
                </svg>

                <div className="flex justify-between pt-1">
                  <span>{locale === "tr" ? "Baz İstasyonu Yedek Pil" : "Dock Spare Battery"}</span>
                  <strong>{status.dockBatteryBars}/8</strong>
                </div>
                <svg width="100%" height="8" aria-hidden="true" className="text-success">
                  <rect width="100%" height="8" rx="4" fill="rgba(148,163,184,0.25)" />
                  <rect
                    width={`${Math.min(100, Math.round((status.dockBatteryBars / 8) * 100))}%`}
                    height="8"
                    rx="4"
                    fill="currentColor"
                  />
                </svg>
              </Surface>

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

              <div className="space-y-1.5 pt-1">
                <div className="font-semibold">
                  {locale === "tr" ? "Bluetooth Başlangıç (0xB2)" : "Bluetooth Power-Up (0xB2)"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant={!effectiveBtStartup ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalBtStartup(false);
                      onSetBluetoothStartup?.(false);
                    }}
                  >
                    {locale === "tr" ? "Kapalı" : "Off"}
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveBtStartup ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalBtStartup(true);
                      onSetBluetoothStartup?.(true);
                    }}
                  >
                    {locale === "tr" ? "Açık" : "On"}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold">
                  {locale === "tr"
                    ? "Arama Geldiğinde Oyun Sesi (0xB3)"
                    : "Bluetooth Call Auto-Mute (0xB3)"}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "none", labelTr: "Yok", labelEn: "None" },
                      { id: "attenuate12db", labelTr: "-12 dB", labelEn: "-12 dB" },
                      { id: "mute", labelTr: "Sessiz", labelEn: "Mute" },
                    ] as const
                  ).map((opt) => (
                    <Button
                      key={opt.id}
                      size="sm"
                      variant={effectiveBtCallMode === opt.id ? "primary" : "secondary"}
                      onPress={() => {
                        setLocalBtCallMode(opt.id);
                        onSetBluetoothCallAutoMode?.(opt.id);
                      }}
                    >
                      {locale === "tr" ? opt.labelTr : opt.labelEn}
                    </Button>
                  ))}
                </div>
              </div>
            </Card.Content>
          </Card>

          <Card className="p-1">
            <Card.Header>
              <Card.Title className="inline-flex items-center gap-2 text-sm">
                <Radio className="h-4 w-4 text-accent" aria-hidden="true" />
                {locale === "tr" ? "2.4 GHz Kablosuz & Line-Out" : "2.4 GHz Wireless & Line-Out"}
              </Card.Title>
            </Card.Header>

            <Card.Content className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-semibold">
                  <span>{translate(locale, "web.novaAutoOffMinutes")} (0xC1)</span>
                  <span className="font-mono text-muted">
                    {localAutoOff === 0
                      ? locale === "tr"
                        ? "Kapalı"
                        : "Never"
                      : `${localAutoOff} ${locale === "tr" ? "dk" : "min"}`}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {NOVA_AUTO_OFF_OPTIONS.map((minutes) => (
                    <Button
                      key={minutes}
                      size="sm"
                      variant={localAutoOff === minutes ? "primary" : "secondary"}
                      className="tabular-nums"
                      onPress={() => {
                        setLocalAutoOff(minutes);
                        onSetAutoOffMinutes?.(minutes);
                      }}
                    >
                      {minutes === 0
                        ? locale === "tr"
                          ? "Kapalı"
                          : "Off"
                        : `${minutes}${locale === "tr" ? "dk" : "m"}`}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold">
                  {translate(locale, "web.novaWirelessMode")} (0xC3)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant={effectiveWirelessMode === "speed" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalWirelessMode("speed");
                      onSetWirelessSpeedMode?.("speed");
                    }}
                  >
                    {translate(locale, "web.novaWirelessSpeed")}
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveWirelessMode === "range" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalWirelessMode("range");
                      onSetWirelessSpeedMode?.("range");
                    }}
                  >
                    {translate(locale, "web.novaWirelessRange")}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold">
                  {translate(locale, "web.novaLineOutMode")} (0x43)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant={effectiveLineOut === "speakers" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalLineOut("speakers");
                      onSetLineOutMode?.("speakers");
                    }}
                  >
                    {translate(locale, "web.novaLineOutSpeakers")}
                  </Button>
                  <Button
                    size="sm"
                    variant={effectiveLineOut === "stream" ? "primary" : "secondary"}
                    onPress={() => {
                      setLocalLineOut("stream");
                      onSetLineOutMode?.("stream");
                    }}
                  >
                    {translate(locale, "web.novaLineOutStream")}
                  </Button>
                </div>
              </div>

              {effectiveLineOut === "stream" && (
                <Surface
                  variant="secondary"
                  className="p-3 rounded-2xl border border-border space-y-3"
                >
                  <div className="font-semibold">
                    {locale === "tr" ? "Stream Çıkış Mikseri (0x47)" : "Stream Line-Out Mix (0x47)"}
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Ana Ses (Main)" : "Main Output"}
                    min={0}
                    max={100}
                    step={5}
                    value={effectiveStreamMix.mainLeft}
                    displayValue={`${effectiveStreamMix.mainLeft}%`}
                    onChange={(next) => {
                      const updated: NovaProLineOutStreamMix = {
                        ...effectiveStreamMix,
                        mainLeft: next,
                        mainRight: next,
                      };
                      setLocalStreamMix(updated);
                      onSetLineOutStreamMix?.(updated);
                    }}
                  />
                  <HeroSlider
                    label="Aux"
                    min={0}
                    max={100}
                    step={5}
                    value={effectiveStreamMix.aux}
                    displayValue={`${effectiveStreamMix.aux}%`}
                    onChange={(next) => {
                      const updated: NovaProLineOutStreamMix = { ...effectiveStreamMix, aux: next };
                      setLocalStreamMix(updated);
                      onSetLineOutStreamMix?.(updated);
                    }}
                  />
                  <HeroSlider
                    label={locale === "tr" ? "Mikrofon" : "Mic"}
                    min={0}
                    max={100}
                    step={5}
                    value={effectiveStreamMix.mic}
                    displayValue={`${effectiveStreamMix.mic}%`}
                    onChange={(next) => {
                      const updated: NovaProLineOutStreamMix = { ...effectiveStreamMix, mic: next };
                      setLocalStreamMix(updated);
                      onSetLineOutStreamMix?.(updated);
                    }}
                  />
                </Surface>
              )}
            </Card.Content>
          </Card>
        </div>
      )}

      {activeTab === "oled" && (
        <Card className="p-1 text-xs">
          <GlassBandHeader
            tone="green"
            icon={<Monitor className="h-4 w-4" aria-hidden="true" />}
            title={translate(locale, "web.novaOledTitle")}
            subtitle="0x93 (128×64)"
          />

          <Card.Content className="pt-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-3">
                <Surface
                  variant="secondary"
                  className="p-3 rounded-2xl border border-border bg-[#03050a] text-[#e2f2ff] font-mono space-y-1.5"
                  aria-label={
                    locale === "tr"
                      ? "Baz istasyonu canlı ekran modu önizlemesi"
                      : "Base station home screen preview"
                  }
                >
                  <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider">
                    <span>{locale === "tr" ? "KULAKLIK" : "HEADSET"}</span>
                    <span>
                      {status.headsetBatteryPercent !== null
                        ? `%${status.headsetBatteryPercent}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider">
                    <span>{locale === "tr" ? "YEDEK PİL" : "SPARE BATTERY"}</span>
                    <span>%{Math.round((status.dockBatteryBars / 8) * 100)}</span>
                  </div>
                  {effectiveHomeScreen === "detailed" && (
                    <div className="flex justify-between text-[10px] text-[#38bdf8] pt-1 border-t border-white/10">
                      <span>VOL {status.wheelVolumeByte ?? 0}</span>
                      <span>
                        {status.ancMode.toLocaleUpperCase("en-US")} ·{" "}
                        {effectiveBtStartup ? "BT ON" : "2.4G"}
                      </span>
                    </div>
                  )}
                </Surface>

                <Surface
                  variant="secondary"
                  className="p-2 rounded-2xl inline-block border border-border"
                >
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
                </Surface>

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

                {onSetOledDimTimeout && (
                  <HeroSlider
                    label={
                      locale === "tr" ? "OLED Boşta Karartma (0x83)" : "OLED Screen Idle Dim (0x83)"
                    }
                    min={0}
                    max={10}
                    step={1}
                    value={localOledDim}
                    displayValue={
                      localOledDim === 0
                        ? locale === "tr"
                          ? "Kapalı"
                          : "Off"
                        : String(localOledDim)
                    }
                    onChange={(next) => {
                      setLocalOledDim(next);
                      onSetOledDimTimeout(next);
                    }}
                  />
                )}

                <div className="space-y-1.5">
                  <div className="font-semibold">
                    {locale === "tr" ? "Ana Ekran Görünümü (0x89)" : "Base Home Screen View (0x89)"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant={effectiveHomeScreen === "detailed" ? "primary" : "secondary"}
                      onPress={() => {
                        setLocalHomeScreen("detailed");
                        onSetHomeScreenType?.("detailed");
                      }}
                    >
                      {locale === "tr" ? "Detaylı" : "Detailed"}
                    </Button>
                    <Button
                      size="sm"
                      variant={effectiveHomeScreen === "simple" ? "primary" : "secondary"}
                      onPress={() => {
                        setLocalHomeScreen("simple");
                        onSetHomeScreenType?.("simple");
                      }}
                    >
                      {locale === "tr" ? "Sade" : "Simple"}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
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
                        secondaryPercent: Math.round((status.dockBatteryBars / 8) * 100),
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
                  onRestoreStock={() => {
                    onRestoreBaseStationOled?.();
                  }}
                  restoreLabel={`${translate(locale, "web.oledRestoreStock")} (0x95)`}
                />

                {onSendBaseStationOled && (
                  <Button
                    size="sm"
                    variant="primary"
                    onPress={() => onSendBaseStationOled(pixelsToOled128x64(effectiveOledPixels))}
                  >
                    {locale === "tr"
                      ? "Baz İstasyonu OLED'e Gönder (0x93)"
                      : "Send to Base OLED (0x93)"}
                  </Button>
                )}
              </div>
            </div>
          </Card.Content>
        </Card>
      )}
    </div>
  );
}
