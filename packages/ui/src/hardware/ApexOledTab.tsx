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
import { useEffect, useRef, useState } from "react";
import { StreamingPolicyBar } from "../primitives/Primitives.js";
import { Button, Card, Chip, Input } from "../primitives/ui-kit.js";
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
  onOledChange,
  onSendTemporaryOled,
  onRestoreOled,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: {
  readonly locale: Locale;
  readonly oledBitmap640: Uint8Array;
  readonly currentActuationTenthsMm: number;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly streamingPaused: boolean;
  readonly onOledChange: (bitmap640: Uint8Array) => void;
  readonly onSendTemporaryOled?: ((bitmap640: Uint8Array) => void) | undefined;
  readonly onRestoreOled?: (() => void) | undefined;
  readonly onChangeStreamingPolicy: (policy: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [oledText, setOledText] = useState("WEBGG");
  const [drawing, setDrawing] = useState(false);
  const [ditherThreshold, setDitherThreshold] = useState(128);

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
    <Card className="p-1">
      <Card.Header className="flex flex-row items-center justify-between gap-2">
        <Card.Title className="text-sm">128×40 OLED Editörü</Card.Title>
        <Chip size="sm" variant="tertiary" color="default">
          <Chip.Label className="font-mono">640 B Vertical LSB</Chip.Label>
        </Chip>
      </Card.Header>

      <Card.Content className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <canvas
              ref={canvasRef}
              width={OLED_WIDTH * 4}
              height={OLED_HEIGHT * 4}
              className="webgg-oled-canvas"
              aria-label={
                locale === "tr" ? "128x40 OLED çizim alanı" : "128x40 OLED drawing canvas"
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

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Input
                aria-label={locale === "tr" ? "OLED Metin" : "OLED Text"}
                variant="secondary"
                value={oledText}
                maxLength={18}
                onChange={(e) => setOledText(e.target.value)}
                className="flex-1 min-w-[140px] font-mono h-8 text-xs"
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

            <div className="flex flex-wrap gap-2 text-xs">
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
          </div>

          <div className="space-y-3">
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
          </div>
        </div>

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
      </Card.Content>
    </Card>
  );
}
