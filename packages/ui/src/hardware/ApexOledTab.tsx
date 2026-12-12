import type { Locale } from "@webgg/core";
import {
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
  renderBatteryOledWidget128x40,
  renderClockOledWidget128x40,
  renderTelemetryOledWidget128x40,
  rgbaToOled128x40,
  type StreamingPolicyMode,
} from "@webgg/effects";
import { ChevronDown, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HeroSlider, HeroSwitch, StreamingPolicyBar } from "../primitives/Primitives.js";
import { Button, Card, Chip, Input } from "../primitives/ui-kit.js";
import { OledAdvancedStudioControls } from "./OledAdvancedStudioControls.js";
import { OledImageDitherUploader } from "./OledImageDitherUploader.js";

export function ApexOledTab({
  locale,
  oledBitmap640,
  currentActuationTenthsMm,
  batteryPercent,
  isCharging,
  streamingPolicy,
  streamingActive,
  streamingPaused,
  defaultExpanded = true,
  onOledChange,
  onSendTemporaryOled,
  onRestoreOled,
  onChangeStreamingPolicy,
  onToggleStreaming,
  onRecordUndo,
}: {
  readonly locale: Locale;
  readonly oledBitmap640: Uint8Array;
  readonly currentActuationTenthsMm: number;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly streamingPaused: boolean;
  readonly defaultExpanded?: boolean | undefined;
  readonly onOledChange: (bitmap640: Uint8Array) => void;
  readonly onSendTemporaryOled?: ((bitmap640: Uint8Array) => void) | undefined;
  readonly onRestoreOled?: (() => void) | undefined;
  readonly onChangeStreamingPolicy: (policy: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
  readonly onRecordUndo?: ((revert: () => void) => void) | undefined;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [oledText, setOledText] = useState("WEBGG");
  const [drawing, setDrawing] = useState(false);
  const [ditherThreshold, setDitherThreshold] = useState(128);
  const [telemetryEnabled, setTelemetryEnabled] = useState(false);
  const [oledBrightnessPct, setOledBrightnessPct] = useState(75);
  const [textAndAnimEnabled, setTextAndAnimEnabled] = useState(false);
  const [studioExpanded, setStudioExpanded] = useState(defaultExpanded);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const buf =
      oledBitmap640.byteLength === 640
        ? Oled128x40Buffer.unpackVerticalPages640(oledBitmap640)
        : new Oled128x40Buffer();
    ctx.fillStyle = "#080b11";
    ctx.fillRect(0, 0, OLED_WIDTH * 4, OLED_HEIGHT * 4);
    ctx.fillStyle = "#e2e8f0";
    for (let y = 0; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        if (buf.getPixel(x, y)) {
          ctx.fillRect(x * 4, y * 4, 3.5, 3.5);
        }
      }
    }
  }, [oledBitmap640]);

  const unpackCurrent = (): Oled128x40Buffer =>
    oledBitmap640.byteLength === 640
      ? Oled128x40Buffer.unpackVerticalPages640(oledBitmap640)
      : new Oled128x40Buffer();

  const paintPixelAtEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * OLED_WIDTH);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * OLED_HEIGHT);
    const buf = unpackCurrent();
    buf.setPixel(x, y, true);
    onOledChange(buf.packVerticalPages640());
  };

  return (
    <Card className="p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
        <div>
          <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
            {locale === "tr" ? "OLED AKILLI EKRAN TUVALİ" : "OLED SMART SCREEN CANVAS"}
          </h3>
          <span className="text-[10px] text-muted">128×40 OLED Editörü</span>
        </div>
        <Chip size="sm" variant="tertiary" color="default">
          <Chip.Label className="font-mono text-[10px]">640 B</Chip.Label>
        </Chip>
      </div>

      <div className="space-y-2.5">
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

        <Button
          size="sm"
          variant="secondary"
          fullWidth
          onPress={() => setStudioExpanded((v) => !v)}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{locale === "tr" ? "GIF / Görsel Yükle" : "Upload GIF / Image"}</span>
        </Button>

        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            {locale === "tr" ? "Sistem Telemetrisi: CPU / GPU" : "System Telemetry: CPU / GPU"}
          </span>
          <HeroSwitch
            label=""
            ariaLabel={
              locale === "tr" ? "Sistem Telemetrisi: CPU / GPU" : "System Telemetry: CPU / GPU"
            }
            checked={telemetryEnabled}
            onChange={(next) => {
              setTelemetryEnabled(next);
              if (next) {
                onOledChange(
                  renderTelemetryOledWidget128x40({
                    title: "APEX PRO GEN 3",
                    primaryMetric: `ACT ${(currentActuationTenthsMm / 10).toFixed(1)}MM`,
                    secondaryMetric: batteryPercent !== null ? `BAT ${batteryPercent}%` : "USB-C",
                  }).packVerticalPages640(),
                );
              }
            }}
          />
        </div>

        <HeroSlider
          label={locale === "tr" ? "Ekran Parlaklığı" : "Screen Brightness"}
          min={10}
          max={100}
          step={5}
          value={oledBrightnessPct}
          displayValue={`%${oledBrightnessPct}`}
          onChange={(next) => {
            const prev = oledBrightnessPct;
            if (next !== prev) {
              onRecordUndo?.(() => setOledBrightnessPct(prev));
            }
            setOledBrightnessPct(next);
          }}
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            {locale === "tr" ? "Metin ve Animasyon" : "Text & Animation"}
          </span>
          <HeroSwitch
            label=""
            ariaLabel={locale === "tr" ? "Metin ve Animasyon" : "Text & Animation"}
            checked={textAndAnimEnabled}
            onChange={(next) => {
              setTextAndAnimEnabled(next);
              if (next) setStudioExpanded(true);
            }}
          />
        </div>

        <button
          type="button"
          aria-expanded={studioExpanded}
          onClick={() => setStudioExpanded((v) => !v)}
          className="w-full h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-[11px] font-medium text-muted hover:text-foreground flex items-center justify-between transition-colors cursor-pointer"
        >
          <span>
            {locale === "tr" ? "Gelişmiş OLED Stüdyo Araçları" : "Advanced OLED Studio Tools"}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${studioExpanded ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {studioExpanded && (
        <div className="space-y-3 pt-2 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label={locale === "tr" ? "OLED Metin" : "OLED Text"}
              variant="secondary"
              value={oledText}
              maxLength={18}
              onChange={(e) => setOledText(e.target.value)}
              className="flex-1 min-w-[120px] font-mono h-8 text-xs"
            />
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                const buf = new Oled128x40Buffer();
                buf.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
                buf.drawBitmapText5x7(oledText, 8, 16, true);
                onOledChange(buf.packVerticalPages640());
              }}
            >
              {locale === "tr" ? "Metni Yaz" : "Stamp Text"}
            </Button>
          </div>

          {(onSendTemporaryOled || onRestoreOled) && (
            <div className="flex flex-wrap gap-1.5">
              {onSendTemporaryOled && (
                <Button
                  size="sm"
                  variant="primary"
                  onPress={() => onSendTemporaryOled(oledBitmap640)}
                >
                  {locale === "tr" ? "OLED Geçici Gönder (0x4A)" : "Preview on OLED (0x4A)"}
                </Button>
              )}
              {onRestoreOled && (
                <Button size="sm" variant="secondary" onPress={onRestoreOled}>
                  {locale === "tr" ? "Arka Planı Geri Yükle (0x4B)" : "Restore OLED (0x4B)"}
                </Button>
              )}
            </div>
          )}

          <OledImageDitherUploader
            locale={locale}
            targetWidth={128}
            targetHeight={40}
            threshold={ditherThreshold}
            onThresholdChange={setDitherThreshold}
            onDithered={(rgba, threshold) => {
              const buf = rgbaToOled128x40(rgba, threshold);
              onOledChange(buf.packVerticalPages640());
            }}
            onApplyClockWidget={() =>
              onOledChange(renderClockOledWidget128x40().packVerticalPages640())
            }
            onApplyBatteryWidget={() =>
              onOledChange(
                renderBatteryOledWidget128x40({
                  primaryPercent: batteryPercent,
                  isCharging,
                }).packVerticalPages640(),
              )
            }
            onApplyTelemetryWidget={() =>
              onOledChange(
                renderTelemetryOledWidget128x40({
                  title: "APEX PRO GEN 3",
                  primaryMetric: `ACT ${(currentActuationTenthsMm / 10).toFixed(1)}MM`,
                  secondaryMetric: batteryPercent !== null ? `BAT ${batteryPercent}%` : "USB-C",
                }).packVerticalPages640(),
              )
            }
            onInvert={() => {
              const buf = unpackCurrent();
              buf.invert();
              onOledChange(buf.packVerticalPages640());
            }}
            onClear={() => onOledChange(new Oled128x40Buffer().packVerticalPages640())}
            onRestoreStock={onRestoreOled}
          />

          <OledAdvancedStudioControls
            locale={locale}
            target="128x40"
            ditherThreshold={ditherThreshold}
            onApplyPackedFrame={onOledChange}
          />

          <StreamingPolicyBar
            locale={locale}
            policy={streamingPolicy}
            streamingActive={streamingActive}
            paused={streamingPaused}
            onChangePolicy={onChangeStreamingPolicy}
            onToggleStreaming={onToggleStreaming}
            onReleaseToHardware={onRestoreOled}
            releaseLabel={
              locale === "tr" ? "OLED Geri Yükle (0x4B/0x0B)" : "Restore OLED (0x4B/0x0B)"
            }
          />
        </div>
      )}
    </Card>
  );
}
