import { type Locale, translate } from "@webgg/core";
import { useId, useState } from "react";
import { HeroSlider } from "../primitives/Primitives.js";
import { Button } from "../primitives/ui-kit.js";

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
        <label
          htmlFor={fileInputId}
          className="inline-flex items-center justify-center rounded-xl bg-default px-3 py-1.5 font-semibold cursor-pointer hover:opacity-90"
        >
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
          <span className="text-muted font-mono truncate max-w-[180px]">{fileName}</span>
        )}
      </div>

      <HeroSlider
        label={translate(locale, "web.oledDitherThreshold")}
        min={0}
        max={255}
        step={1}
        value={threshold}
        onChange={(next) => {
          onThresholdChange(next);
          if (loadedRgba) {
            onDithered(loadedRgba, next);
          }
        }}
      />

      <div className="flex flex-wrap gap-1.5">
        {onApplyClockWidget && (
          <Button size="sm" variant="secondary" onPress={onApplyClockWidget}>
            {translate(locale, "web.oledWidgetClock")}
          </Button>
        )}
        {onApplyBatteryWidget && (
          <Button size="sm" variant="secondary" onPress={onApplyBatteryWidget}>
            {translate(locale, "web.oledWidgetBattery")}
          </Button>
        )}
        {onApplyTelemetryWidget && (
          <Button size="sm" variant="secondary" onPress={onApplyTelemetryWidget}>
            {translate(locale, "web.oledWidgetTelemetry")}
          </Button>
        )}
        {onInvert && (
          <Button size="sm" variant="tertiary" onPress={onInvert}>
            {translate(locale, "web.oledInvert")}
          </Button>
        )}
        {onClear && (
          <Button size="sm" variant="tertiary" onPress={onClear}>
            {translate(locale, "web.oledClear")}
          </Button>
        )}
        {onRestoreStock && (
          <Button size="sm" variant="outline" onPress={onRestoreStock}>
            {restoreLabel ?? translate(locale, "web.oledRestoreStock")}
          </Button>
        )}
      </div>
    </div>
  );
}
