import { useEffect, useMemo, useRef, useState } from "react";
import { StatusPill } from "../primitives/Primitives.js";
import {
  HardwareStudioEngine,
  type HardwareStudioEngineConfig,
  probeWebGL2Support,
} from "./scene-engine.js";
import { buildHardwareStudioSummary } from "./summary.js";
import type { HardwareStudio3DCanvasProps } from "./types.js";

export function HardwareStudio3DCanvas(props: HardwareStudio3DCanvasProps) {
  const {
    locale,
    theme = "dark",
    accent = "amber",
    mode,
    quality = "balanced",
    cameraPreset = "overview",
    focusedDevice = null,
    deskDevices = [],
    apexState,
    mouseState,
    novaProState,
    qckPrismState,
    glbOverrideUrls,
    onFocusDevice,
    className = "",
    ariaLabel,
  } = props;

  const [webglAvailable, setWebglAvailable] = useState<boolean>(() => probeWebGL2Support());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HardwareStudioEngine | null>(null);

  const engineConfig = useMemo<HardwareStudioEngineConfig>(
    () => ({
      theme,
      accent,
      mode,
      quality,
      cameraPreset,
      focusedDevice,
      deskDevices,
      apexState,
      mouseState,
      novaProState,
      qckPrismState,
      glbOverrideUrls,
      onFocusDevice,
    }),
    [
      theme,
      accent,
      mode,
      quality,
      cameraPreset,
      focusedDevice,
      deskDevices,
      apexState,
      mouseState,
      novaProState,
      qckPrismState,
      glbOverrideUrls,
      onFocusDevice,
    ],
  );
  const latestConfigRef = useRef<HardwareStudioEngineConfig>(engineConfig);
  latestConfigRef.current = engineConfig;

  const summary = useMemo(
    () =>
      buildHardwareStudioSummary({
        locale,
        mode,
        quality,
        cameraPreset,
        focusedDevice,
        deskDevices,
        apexState,
        mouseState,
        novaProState,
        qckPrismState,
        ariaLabel,
      }),
    [
      locale,
      mode,
      quality,
      cameraPreset,
      focusedDevice,
      deskDevices,
      apexState,
      mouseState,
      novaProState,
      qckPrismState,
      ariaLabel,
    ],
  );

  useEffect(() => {
    if (!webglAvailable) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    try {
      const engine = new HardwareStudioEngine(canvas, container, latestConfigRef.current);
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglAvailable(false);
      return undefined;
    }
  }, [webglAvailable]);

  useEffect(() => {
    engineRef.current?.applyConfig(engineConfig);
  }, [engineConfig]);

  if (!webglAvailable) {
    return (
      <div
        role="img"
        aria-label={summary.ariaLabel}
        data-testid="webgg-studio-3d"
        data-mode={mode}
        data-preset={cameraPreset}
        data-quality={quality}
        className={`webgg-3d-fallback webgg-glass-card p-5 space-y-3 ${className}`.trim()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm">{summary.focusedTitle}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusPill tone="local">{summary.presetLabel}</StatusPill>
            <StatusPill tone="neutral">{summary.qualityLabel}</StatusPill>
            {summary.wave3BadgeLabel && (
              <StatusPill tone="warn">{summary.wave3BadgeLabel}</StatusPill>
            )}
          </div>
        </div>

        <div className="space-y-1 text-xs webgg-muted tabular-nums">
          {summary.telemetryLines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="webgg-studio-3d"
      data-mode={mode}
      data-preset={cameraPreset}
      data-quality={quality}
      className={`webgg-3d-studio relative w-full h-96 overflow-hidden rounded-2xl border border-current/15 ${className}`.trim()}
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={summary.ariaLabel}
        className="webgg-3d-canvas block h-full w-full touch-none select-none"
      />
      <div className="sr-only">
        {summary.focusedTitle} — {summary.presetLabel} ({summary.qualityLabel})
        {summary.wave3BadgeLabel ? ` — ${summary.wave3BadgeLabel}` : ""}
      </div>
    </div>
  );
}
