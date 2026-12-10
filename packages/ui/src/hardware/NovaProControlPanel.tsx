import { type Locale, translate } from "@webgg/core";
import type { NovaProStatus } from "@webgg/drivers";
import {
  NOVA_OLED_HEIGHT,
  NOVA_OLED_WIDTH,
  Oled128x64Buffer,
  renderBatteryOledWidget128x64,
  renderClockOledWidget128x64,
  renderTelemetryOledWidget128x64,
  rgbaToOled128x64,
} from "@webgg/effects";
import { useEffect, useId, useRef, useState } from "react";
import {
  GlassCard,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { OledImageDitherUploader } from "./OledImageDitherUploader.js";

const EQ_LABELS = ["31", "62", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;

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
  readonly onSetOledBrightness?: ((level: number) => void) | undefined;
  readonly onChangeOledBitmap?: ((bitmap128x64: Uint8Array) => void) | undefined;
  readonly onSendBaseStationOled?: ((oled: Oled128x64Buffer) => void) | undefined;
  readonly onRestoreBaseStationOled?: (() => void) | undefined;
}

function pixelsToOled128x64(bitmap: Uint8Array | null | undefined): Oled128x64Buffer {
  const buf = new Oled128x64Buffer();
  if (!bitmap || bitmap.byteLength !== NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT) {
    buf.drawRect(0, 0, NOVA_OLED_WIDTH, NOVA_OLED_HEIGHT, false, true);
    buf.drawBitmapText5x7("NOVA PRO DAC", 26, 26, true);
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
  onSetOledBrightness,
  onChangeOledBitmap,
  onSendBaseStationOled,
  onRestoreBaseStationOled,
}: NovaProControlPanelProps) {
  const tabPrefix = useId();
  const transpId = useId();
  const micVolId = useId();
  const micLedId = useId();
  const autoOffId = useId();
  const oledBrightId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeTab, setActiveTab] = useState<NovaStudioTabId>("audio");
  const [localTranspLevel, setLocalTranspLevel] = useState(status.transparencyLevel ?? 7);
  const [localMicVol, setLocalMicVol] = useState(status.micVolume);
  const [localMicLed, setLocalMicLed] = useState(status.micLedBrightness);
  const [localAutoOff, setLocalAutoOff] = useState(status.autoOffMinutes);
  const [localWirelessMode, setLocalWirelessMode] = useState<"speed" | "range">("speed");
  const [localLineOut, setLocalLineOut] = useState<"speakers" | "stream">("speakers");
  const [localOledBright, setLocalOledBright] = useState(6);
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
  const effectiveLineOut = lineOutMode ?? localLineOut;
  const effectiveOledBright = oledBrightness ?? localOledBright;
  const effectiveOledPixels = oledBitmap128x64 ?? localOledPixels;

  useEffect(() => {
    setLocalMicVol(status.micVolume);
  }, [status.micVolume]);

  useEffect(() => {
    setLocalMicLed(status.micLedBrightness);
  }, [status.micLedBrightness]);

  useEffect(() => {
    setLocalAutoOff(status.autoOffMinutes);
  }, [status.autoOffMinutes]);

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
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Arctis Nova Pro Wireless (0x12E0)</h2>
            <p className="text-xs webgg-muted tabular-nums">
              {locale === "tr" ? "Ses Tekerleği" : "Wheel Volume"}: {status.wheelVolumeByte ?? "—"}{" "}
              · Gain: {status.gainMode.toUpperCase()}
            </p>
          </div>
          <StatusPill tone="ok">{translate(locale, "web.sonarLockedBadge")}</StatusPill>
        </div>

        <StudioTabBar
          ariaLabel={locale === "tr" ? "Nova Pro Stüdyo Sekmeleri" : "Nova Pro Studio Tabs"}
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          idPrefix={tabPrefix}
        />
      </GlassCard>

      {activeTab === "audio" && (
        <div
          id={`${tabPrefix}-panel-audio`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-audio`}
          className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        >
          <GlassCard className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold">
                {locale === "tr"
                  ? "10-Bant Özel EQ (-10..+10 dB)"
                  : "10-Band Custom EQ (-10..+10 dB)"}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {["Flat", "Bass", "Focus", "Smiley"].map((name, idx) => (
                  <button
                    key={name}
                    type="button"
                    className="webgg-btn px-2.5 py-1"
                    onClick={() => onSetEqPreset(idx)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 text-center text-xs">
              {EQ_LABELS.map((freq, idx) => {
                const db = status.eqBandsDb[idx] ?? 0;
                return (
                  <div key={freq} className="p-2 rounded-xl border border-current/15 space-y-1.5">
                    <div className="font-mono font-bold tabular-nums">{db > 0 ? `+${db}` : db}</div>
                    <input
                      type="range"
                      aria-label={`EQ ${freq} Hz`}
                      min={-10}
                      max={10}
                      step={1}
                      value={db}
                      onChange={(e) => {
                        const next = [...status.eqBandsDb];
                        next[idx] = Number(e.target.value);
                        onChangeEqBands(next);
                      }}
                      className="w-full"
                    />
                    <div className="font-mono webgg-muted">{freq}</div>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard className="space-y-4 text-xs">
            <h3 className="text-sm font-bold">
              {locale === "tr" ? "ANC & Akustik Kontroller" : "ANC & Acoustic Controls"}
            </h3>

            <div className="space-y-1.5">
              <div className="font-semibold">ANC / Transparency</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["off", "anc", "transparency"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className="webgg-btn py-1.5"
                    data-active={status.ancMode === mode ? "true" : "false"}
                    onClick={() =>
                      onSetAncMode(mode, mode === "transparency" ? effectiveTranspLevel : undefined)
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
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor={transpId} className="font-semibold">
                  {translate(locale, "web.novaTransparencyLevel")}
                </label>
                <strong className="font-mono tabular-nums">{effectiveTranspLevel}/10</strong>
              </div>
              <input
                id={transpId}
                type="range"
                min={1}
                max={10}
                step={1}
                value={effectiveTranspLevel}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLocalTranspLevel(next);
                  onSetAncMode("transparency", next);
                }}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">Sidetone (0x39)</div>
              <div className="grid grid-cols-4 gap-1.5">
                {([0, 1, 2, 3] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className="webgg-btn py-1.5 tabular-nums"
                    data-active={status.sidetoneLevel === lvl ? "true" : "false"}
                    onClick={() => onSetSidetone(lvl)}
                  >
                    {lvl === 0 ? "Off" : `L${lvl}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">Gain Mode</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(["low", "high"] as const).map((gm) => (
                  <button
                    key={gm}
                    type="button"
                    className="webgg-btn py-1.5 uppercase"
                    data-active={status.gainMode === gm ? "true" : "false"}
                    onClick={() => onSetGainMode(gm)}
                  >
                    {gm}
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {activeTab === "micPower" && (
        <div
          id={`${tabPrefix}-panel-micPower`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-micPower`}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs"
        >
          <GlassCard className="space-y-4">
            <h3 className="text-sm font-bold">
              {locale === "tr" ? "Çift Pil & Mikrofon" : "Dual Battery & Microphone"}
            </h3>

            <div className="space-y-2 p-3 rounded-xl border border-current/15 tabular-nums">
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
              <svg width="100%" height="8" aria-hidden="true">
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
              <svg width="100%" height="8" aria-hidden="true">
                <rect width="100%" height="8" rx="4" fill="rgba(148,163,184,0.25)" />
                <rect
                  width={`${Math.min(100, Math.round((status.dockBatteryBars / 8) * 100))}%`}
                  height="8"
                  rx="4"
                  fill="currentColor"
                />
              </svg>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor={micVolId} className="font-semibold">
                  {translate(locale, "web.novaMicVolume")}
                </label>
                <strong className="font-mono tabular-nums">{localMicVol}</strong>
              </div>
              <input
                id={micVolId}
                type="range"
                min={1}
                max={160}
                step={1}
                value={localMicVol}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLocalMicVol(next);
                  onSetMicVolume?.(next);
                }}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor={micLedId} className="font-semibold">
                  {translate(locale, "web.novaMicLedBrightness")}
                </label>
                <strong className="font-mono tabular-nums">{localMicLed}/10</strong>
              </div>
              <input
                id={micLedId}
                type="range"
                min={0}
                max={10}
                step={1}
                value={localMicLed}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLocalMicLed(next);
                  onSetMicLedBrightness?.(next);
                }}
                className="w-full"
              />
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <h3 className="text-sm font-bold">
              {locale === "tr" ? "2.4 GHz Kablosuz & Line-Out" : "2.4 GHz Wireless & Line-Out"}
            </h3>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <label htmlFor={autoOffId} className="font-semibold">
                  {translate(locale, "web.novaAutoOffMinutes")}
                </label>
                <strong className="font-mono tabular-nums">{localAutoOff} min</strong>
              </div>
              <input
                id={autoOffId}
                type="range"
                min={0}
                max={90}
                step={5}
                value={localAutoOff}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLocalAutoOff(next);
                  onSetAutoOffMinutes?.(next);
                }}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">
                {translate(locale, "web.novaWirelessMode")} (0xC3)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="webgg-btn py-2"
                  data-active={effectiveWirelessMode === "speed" ? "true" : "false"}
                  onClick={() => {
                    setLocalWirelessMode("speed");
                    onSetWirelessSpeedMode?.("speed");
                  }}
                >
                  {translate(locale, "web.novaWirelessSpeed")}
                </button>
                <button
                  type="button"
                  className="webgg-btn py-2"
                  data-active={effectiveWirelessMode === "range" ? "true" : "false"}
                  onClick={() => {
                    setLocalWirelessMode("range");
                    onSetWirelessSpeedMode?.("range");
                  }}
                >
                  {translate(locale, "web.novaWirelessRange")}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">{translate(locale, "web.novaLineOutMode")} (0x43)</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="webgg-btn py-2"
                  data-active={effectiveLineOut === "speakers" ? "true" : "false"}
                  onClick={() => {
                    setLocalLineOut("speakers");
                    onSetLineOutMode?.("speakers");
                  }}
                >
                  {translate(locale, "web.novaLineOutSpeakers")}
                </button>
                <button
                  type="button"
                  className="webgg-btn py-2"
                  data-active={effectiveLineOut === "stream" ? "true" : "false"}
                  onClick={() => {
                    setLocalLineOut("stream");
                    onSetLineOutMode?.("stream");
                  }}
                >
                  {translate(locale, "web.novaLineOutStream")}
                </button>
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {activeTab === "oled" && (
        <div
          id={`${tabPrefix}-panel-oled`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-oled`}
        >
          <GlassCard className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{translate(locale, "web.novaOledTitle")}</h3>
              <span className="webgg-muted font-mono">0x93 Feature Strips (128×64)</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-3">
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

                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <label htmlFor={oledBrightId} className="font-semibold">
                      {translate(locale, "web.novaOledBrightness")}
                    </label>
                    <strong className="font-mono tabular-nums">{effectiveOledBright}/10</strong>
                  </div>
                  <input
                    id={oledBrightId}
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={effectiveOledBright}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setLocalOledBright(next);
                      onSetOledBrightness?.(next);
                    }}
                    className="w-full"
                  />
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
                        title: "NOVA PRO DAC",
                        primaryMetric: `VOL ${status.wheelVolumeByte ?? 0}`,
                        secondaryMetric: `ANC ${status.ancMode.toUpperCase()}`,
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
                  <button
                    type="button"
                    className="webgg-btn px-3.5 py-2"
                    data-variant="primary"
                    onClick={() => onSendBaseStationOled(pixelsToOled128x64(effectiveOledPixels))}
                  >
                    {locale === "tr"
                      ? "Baz İstasyonu OLED'e Gönder (0x93)"
                      : "Send to Base OLED (0x93)"}
                  </button>
                )}
              </div>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
