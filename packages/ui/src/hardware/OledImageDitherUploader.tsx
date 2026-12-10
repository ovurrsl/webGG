import { type Locale, translate } from "@webgg/core";
import { useId, useState } from "react";

export interface OledImageDitherUploaderProps {
  readonly locale: Locale;
  readonly targetWidth: 128;
  readonly targetHeight: 40 | 64;
  readonly threshold: number;
  readonly onThresholdChange: (threshold: number) => void;
  readonly onDithered: (rgba: Uint8ClampedArray, threshold: number) => void;
  readonly onApplyClockWidget?: (() => void) | undefined;
  readonly onApplyBatteryWidget?: (() => void) | undefined;
  readonly onApplyTelemetryWidget?: (() => void) | undefined;
  readonly onInvert?: (() => void) | undefined;
  readonly onClear?: (() => void) | undefined;
  readonly onRestoreStock?: (() => void) | undefined;
  readonly restoreLabel?: string | undefined;
}

async function decodeLocalFileToRgba(
  file: File,
  targetWidth: number,
  targetHeight: number,
): Promise<Uint8ClampedArray> {
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context is unavailable for local OLED dithering.");
  }
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    try {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    } finally {
      bitmap.close?.();
    }
  } else {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Failed to decode local image."));
        image.src = objectUrl;
      });
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return ctx.getImageData(0, 0, targetWidth, targetHeight).data;
}

/**
 * Pure local-browser OLED image uploader & Floyd-Steinberg dithering widget (zero network calls, zero inline CSS).
 */
export function OledImageDitherUploader({
  locale,
  targetWidth,
  targetHeight,
  threshold,
  onThresholdChange,
  onDithered,
  onApplyClockWidget,
  onApplyBatteryWidget,
  onApplyTelemetryWidget,
  onInvert,
  onClear,
  onRestoreStock,
  restoreLabel,
}: OledImageDitherUploaderProps) {
  const fileInputId = useId();
  const thresholdId = useId();
  const [loadedRgba, setLoadedRgba] = useState<Uint8ClampedArray | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    try {
      const rgba = await decodeLocalFileToRgba(file, targetWidth, targetHeight);
      setLoadedRgba(rgba);
      setFileName(file.name);
      onDithered(rgba, threshold);
    } catch {
      // Ignore malformed local image gracefully
    }
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={fileInputId} className="webgg-btn px-3 py-1.5 cursor-pointer">
          {translate(locale, "web.oledUploadImage")}
        </label>
        <input
          id={fileInputId}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            void handleFileChange(file);
          }}
        />
        {fileName && (
          <span className="webgg-muted font-mono truncate max-w-[180px]">{fileName}</span>
        )}
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor={thresholdId} className="font-semibold">
            {translate(locale, "web.oledDitherThreshold")}
          </label>
          <strong className="font-mono tabular-nums">{threshold}</strong>
        </div>
        <input
          id={thresholdId}
          type="range"
          min={0}
          max={255}
          step={1}
          value={threshold}
          onChange={(e) => {
            const next = Number(e.target.value);
            onThresholdChange(next);
            if (loadedRgba) {
              onDithered(loadedRgba, next);
            }
          }}
          className="w-full"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {onApplyClockWidget && (
          <button type="button" className="webgg-btn px-2.5 py-1.5" onClick={onApplyClockWidget}>
            {translate(locale, "web.oledWidgetClock")}
          </button>
        )}
        {onApplyBatteryWidget && (
          <button type="button" className="webgg-btn px-2.5 py-1.5" onClick={onApplyBatteryWidget}>
            {translate(locale, "web.oledWidgetBattery")}
          </button>
        )}
        {onApplyTelemetryWidget && (
          <button
            type="button"
            className="webgg-btn px-2.5 py-1.5"
            onClick={onApplyTelemetryWidget}
          >
            {translate(locale, "web.oledWidgetTelemetry")}
          </button>
        )}
        {onInvert && (
          <button type="button" className="webgg-btn px-2.5 py-1.5" onClick={onInvert}>
            {translate(locale, "web.oledInvert")}
          </button>
        )}
        {onClear && (
          <button type="button" className="webgg-btn px-2.5 py-1.5" onClick={onClear}>
            {translate(locale, "web.oledClear")}
          </button>
        )}
        {onRestoreStock && (
          <button type="button" className="webgg-btn px-2.5 py-1.5" onClick={onRestoreStock}>
            {restoreLabel ?? translate(locale, "web.oledRestoreStock")}
          </button>
        )}
      </div>
    </div>
  );
}
