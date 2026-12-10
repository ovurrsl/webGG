import type { Locale } from "@webgg/core";
import type { DecodedSchema19KeyState } from "@webgg/drivers";
import { OLED_HEIGHT, OLED_WIDTH, Oled128x40Buffer } from "@webgg/effects";
import { useEffect, useRef, useState } from "react";
import { GlassCard, StatusPill } from "../primitives/Primitives.js";
import { IsoUkKeyboardMap } from "./IsoUkKeyboardMap.js";

export interface ApexAnalogAndOledPanelProps {
  readonly locale: Locale;
  readonly activeSlot: number;
  readonly profileName: string;
  readonly selectedKeyIds: readonly string[];
  readonly keyStates: readonly DecodedSchema19KeyState[];
  readonly currentActuationTenthsMm: number;
  readonly currentRtEnabled: boolean;
  readonly currentRtTenthsMm: number;
  readonly currentProtectionEnabled: boolean;
  readonly rapidTapEnabled: boolean;
  readonly oledBitmap640: Uint8Array;
  readonly onSelectKeys: (ids: readonly string[]) => void;
  readonly onChangeSlot: (slot: number) => void;
  readonly onChangeActuation: (tenthsMm: number) => void;
  readonly onChangeRapidTrigger: (enabled: boolean, tenthsMm: number) => void;
  readonly onChangeProtection: (enabled: boolean) => void;
  readonly onToggleRapidTap: (enabled: boolean) => void;
  readonly onOledChange: (bitmap640: Uint8Array) => void;
  readonly onSendTemporaryOled?: ((bitmap640: Uint8Array) => void) | undefined;
  readonly onRestoreOled?: (() => void) | undefined;
}

export function ApexAnalogAndOledPanel({
  locale,
  activeSlot,
  profileName,
  selectedKeyIds,
  keyStates,
  currentActuationTenthsMm,
  currentRtEnabled,
  currentRtTenthsMm,
  currentProtectionEnabled,
  rapidTapEnabled,
  oledBitmap640,
  onSelectKeys,
  onChangeSlot,
  onChangeActuation,
  onChangeRapidTrigger,
  onChangeProtection,
  onToggleRapidTap,
  onOledChange,
  onSendTemporaryOled,
  onRestoreOled,
}: ApexAnalogAndOledPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [oledText, setOledText] = useState("WEBGG");
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const buf =
      oledBitmap640.byteLength === 640
        ? Oled128x40Buffer.unpackVerticalPages640(oledBitmap640)
        : new Oled128x40Buffer();
    ctx.fillStyle = "#030712";
    ctx.fillRect(0, 0, OLED_WIDTH * 4, OLED_HEIGHT * 4);
    ctx.fillStyle = "#38bdf8";
    for (let y = 0; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        if (buf.getPixel(x, y)) {
          ctx.fillRect(x * 4, y * 4, 3.5, 3.5);
        }
      }
    }
  }, [oledBitmap640]);

  const paintPixelAtEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * OLED_WIDTH);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * OLED_HEIGHT);
    const buf =
      oledBitmap640.byteLength === 640
        ? Oled128x40Buffer.unpackVerticalPages640(oledBitmap640)
        : new Oled128x40Buffer();
    buf.setPixel(x, y, true);
    onOledChange(buf.packVerticalPages640());
  };

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">
              Apex Pro TKL Wireless Gen 3 — {profileName || `Slot ${activeSlot}`}
            </h2>
            <p className="text-xs webgg-muted">
              {locale === "tr"
                ? "Shift + tık ile çoklu tuş seçin; Actuation (0.1–4.0 mm) ve Rapid Trigger canlı RAM önizleme olarak akar."
                : "Shift + click for multi-key selection; Actuation (0.1–4.0 mm) and Rapid Trigger stream as live RAM preview."}
            </p>
          </div>

          <fieldset
            className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
            aria-label="Profil Slotu"
          >
            {[1, 2, 3, 4, 5].map((slot) => (
              <button
                key={slot}
                type="button"
                className="webgg-btn px-2.5 py-1 tabular-nums"
                data-active={activeSlot === slot ? "true" : "false"}
                onClick={() => onChangeSlot(slot)}
              >
                Slot {slot}
              </button>
            ))}
          </fieldset>
        </div>

        <IsoUkKeyboardMap
          locale={locale}
          selectedKeyIds={selectedKeyIds}
          keyStates={keyStates}
          onSelectKeys={onSelectKeys}
        />
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">
              {locale === "tr" ? "Analog Eşik & Rapid Trigger" : "Analog Actuation & Rapid Trigger"}
            </h3>
            <StatusPill tone="local">
              {selectedKeyIds.slice(0, 4).join(", ")}
              {selectedKeyIds.length > 4 ? ` +${selectedKeyIds.length - 4}` : ""}
            </StatusPill>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <label htmlFor="apex-actuation-slider" className="font-semibold">
                {locale === "tr" ? "Actuation Noktası" : "Actuation Point"}
              </label>
              <strong className="font-mono tabular-nums text-sm">
                {(currentActuationTenthsMm / 10).toFixed(1)} mm
              </strong>
            </div>
            <input
              id="apex-actuation-slider"
              type="range"
              min={1}
              max={40}
              step={1}
              value={currentActuationTenthsMm}
              onChange={(e) => onChangeActuation(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="space-y-2 p-3 rounded-xl border border-current/15 text-xs">
            <label className="flex items-center justify-between cursor-pointer font-semibold">
              <span>Rapid Trigger</span>
              <input
                type="checkbox"
                checked={currentRtEnabled}
                onChange={(e) => onChangeRapidTrigger(e.target.checked, currentRtTenthsMm)}
              />
            </label>
            {currentRtEnabled && (
              <div className="space-y-1 pt-1">
                <div className="flex justify-between">
                  <label htmlFor="apex-rt-slider">
                    {locale === "tr" ? "RT Hassasiyeti" : "RT Sensitivity"}
                  </label>
                  <strong className="font-mono tabular-nums">
                    {(currentRtTenthsMm / 10).toFixed(1)} mm
                  </strong>
                </div>
                <input
                  id="apex-rt-slider"
                  type="range"
                  min={1}
                  max={40}
                  step={1}
                  value={currentRtTenthsMm}
                  onChange={(e) => onChangeRapidTrigger(true, Number(e.target.value))}
                  className="w-full"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <label className="flex items-center justify-between p-2.5 rounded-xl border border-current/15 cursor-pointer font-semibold">
              <span>Protection Mode</span>
              <input
                type="checkbox"
                checked={currentProtectionEnabled}
                onChange={(e) => onChangeProtection(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between p-2.5 rounded-xl border border-current/15 cursor-pointer font-semibold">
              <span>Rapid Tap (SOCD)</span>
              <input
                type="checkbox"
                checked={rapidTapEnabled}
                onChange={(e) => onToggleRapidTap(e.target.checked)}
              />
            </label>
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">128×40 OLED Editörü</h3>
            <span className="text-xs webgg-muted font-mono">640 B Vertical LSB</span>
          </div>

          <canvas
            ref={canvasRef}
            width={OLED_WIDTH * 4}
            height={OLED_HEIGHT * 4}
            className="webgg-oled-canvas"
            aria-label={locale === "tr" ? "128x40 OLED çizim alanı" : "128x40 OLED drawing canvas"}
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

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              aria-label={locale === "tr" ? "OLED Metin" : "OLED Text"}
              value={oledText}
              maxLength={18}
              onChange={(e) => setOledText(e.target.value)}
              className="webgg-btn px-2.5 py-1.5 flex-1 min-w-[120px] font-mono"
            />
            <button
              type="button"
              className="webgg-btn px-3 py-1.5"
              onClick={() => {
                const buf = new Oled128x40Buffer();
                buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
                buf.drawBitmapText5x7(oledText, 8, 16, true);
                onOledChange(buf.packVerticalPages640());
              }}
            >
              {locale === "tr" ? "Metni Yaz" : "Stamp Text"}
            </button>
            <button
              type="button"
              className="webgg-btn px-2.5 py-1.5"
              onClick={() => onOledChange(new Oled128x40Buffer().packVerticalPages640())}
            >
              {locale === "tr" ? "Temizle" : "Clear"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {onSendTemporaryOled && (
              <button
                type="button"
                className="webgg-btn px-3 py-1.5"
                data-variant="primary"
                onClick={() => onSendTemporaryOled(oledBitmap640)}
              >
                {locale === "tr" ? "OLED Geçici Gönder (0x4A)" : "Preview on OLED (0x4A)"}
              </button>
            )}
            {onRestoreOled && (
              <button type="button" className="webgg-btn px-3 py-1.5" onClick={onRestoreOled}>
                {locale === "tr" ? "Arka Planı Geri Yükle (0x4B)" : "Restore OLED (0x4B)"}
              </button>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
