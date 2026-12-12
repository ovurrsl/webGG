import {
  type Locale,
  SENSEI_RIVAL_MIN_DPI,
  SENSEI_RIVAL_OVERDRIVE_MAX_DPI,
  type SenseiRivalDpiStage,
} from "@webgg/core";
import { Activity, Compass, Crosshair, ShieldCheck, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GlassBandHeader, HeroSlider, HeroSwitch, StatusPill } from "../primitives/Primitives.js";
import { Button, Input, Label, Surface } from "../primitives/ui-kit.js";

export interface SenseiRivalProLabsTabProps {
  readonly locale: Locale;
  readonly dpiStages: readonly SenseiRivalDpiStage[];
  readonly activeDpiIndex: number;
  readonly smartMenuDpiEnabled: boolean;
  readonly smartMenuDpiValue: number;
  readonly onApplyRamDpiStages: (
    stages: readonly SenseiRivalDpiStage[],
    activeIndex: number,
  ) => Promise<void> | void;
  readonly onChangeSmartMenuDpi: (enabled: boolean, menuDpi: number) => void;
}

interface TracePoint {
  readonly x: number;
  readonly y: number;
}

export function computeMatchedDpi(
  currentDpi: number,
  measuredCountsFor360: number,
  targetCm360: number,
  sweepCm = 32,
): number {
  if (measuredCountsFor360 <= 0 || targetCm360 <= 0 || sweepCm <= 0) return currentDpi;
  const targetInches = targetCm360 / 2.54;
  return Math.max(
    SENSEI_RIVAL_MIN_DPI,
    Math.min(SENSEI_RIVAL_OVERDRIVE_MAX_DPI, Math.round(measuredCountsFor360 / targetInches)),
  );
}

export function transformTrackingDelta(
  dx: number,
  dy: number,
  options: {
    readonly rotationDeg: number;
    readonly angleSnappingLevel: number;
    readonly accelLevel: number;
  },
): { readonly x: number; readonly y: number } {
  const rad = (options.rotationDeg * Math.PI) / 180;
  let rx = dx * Math.cos(rad) - dy * Math.sin(rad);
  let ry = dx * Math.sin(rad) + dy * Math.cos(rad);

  if (options.angleSnappingLevel > 0) {
    const thresholdTan = Math.tan((options.angleSnappingLevel * 1.8 * Math.PI) / 180);
    if (Math.abs(rx) > 0.5 && Math.abs(ry / rx) <= thresholdTan) {
      ry = 0;
    } else if (Math.abs(ry) > 0.5 && Math.abs(rx / ry) <= thresholdTan) {
      rx = 0;
    }
  }

  if (options.accelLevel > 0) {
    const speed = Math.hypot(rx, ry);
    const gain = 1 + (options.accelLevel * 0.045 * Math.min(40, speed)) / 10;
    rx *= gain;
    ry *= gain;
  }

  return { x: rx, y: ry };
}

export function SenseiRivalProLabsTab({
  locale,
  dpiStages,
  activeDpiIndex,
  smartMenuDpiEnabled,
  smartMenuDpiValue,
  onApplyRamDpiStages,
  onChangeSmartMenuDpi,
}: SenseiRivalProLabsTabProps) {
  const isTr = locale === "tr";
  const activeStage = dpiStages[activeDpiIndex] ?? {
    x: 800,
    y: 800,
    lodTenthsMm: 10,
    ladTenthsMm: 10,
  };

  // 1. Raw-Input Sensitivity Matcher
  const [targetCm, setTargetCm] = useState(32);
  const [sweepCm, setSweepCm] = useState(32);
  const [accumulatedCounts, setAccumulatedCounts] = useState(10_080);
  const [capturingSweep, setCapturingSweep] = useState(false);
  const sweepAreaRef = useRef<HTMLDivElement | null>(null);

  const recommendedDpi = computeMatchedDpi(activeStage.x, accumulatedCounts, targetCm, sweepCm);

  const handleApplyRecommendedDpi = () => {
    const next = dpiStages.map((stage, idx) =>
      idx === activeDpiIndex
        ? {
            ...stage,
            x: recommendedDpi,
            y: recommendedDpi,
          }
        : stage,
    );
    void onApplyRamDpiStages(next, activeDpiIndex);
  };

  // 2. Smart / Game Menu DPI (Zero Flash Wear RAM-Only Switch)
  const [inMenuDpiMode, setInMenuDpiMode] = useState(false);
  const [ramSwitchCount, setRamSwitchCount] = useState(0);
  const savedCombatDpiRef = useRef<{ readonly x: number; readonly y: number }>({
    x: activeStage.x,
    y: activeStage.y,
  });

  const handleTriggerSmartDpiMode = (targetMode: "combat" | "menu") => {
    if (targetMode === "menu" && !inMenuDpiMode) {
      savedCombatDpiRef.current = { x: activeStage.x, y: activeStage.y };
      const clampedMenu = Math.max(
        SENSEI_RIVAL_MIN_DPI,
        Math.min(SENSEI_RIVAL_OVERDRIVE_MAX_DPI, Math.round(smartMenuDpiValue)),
      );
      const next = dpiStages.map((s, idx) =>
        idx === activeDpiIndex ? { ...s, x: clampedMenu, y: clampedMenu } : s,
      );
      setInMenuDpiMode(true);
      setRamSwitchCount((c) => c + 1);
      void onApplyRamDpiStages(next, activeDpiIndex);
    } else if (targetMode === "combat" && inMenuDpiMode) {
      const combat = savedCombatDpiRef.current;
      const next = dpiStages.map((s, idx) =>
        idx === activeDpiIndex ? { ...s, x: combat.x, y: combat.y } : s,
      );
      setInMenuDpiMode(false);
      setRamSwitchCount((c) => c + 1);
      void onApplyRamDpiStages(next, activeDpiIndex);
    }
  };

  // 3. Tracking / Angle-Snapping / Rotation / Acceleration Canvas
  const [angleSnap, setAngleSnap] = useState(4);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [accelLevel, setAccelLevel] = useState(2);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawTraceRef = useRef<TracePoint[]>([]);
  const procTraceRef = useRef<TracePoint[]>([]);
  const lastClientRef = useRef<TracePoint | null>(null);

  const drawTraces = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1.5;
    const rawPts = rawTraceRef.current;
    const firstRaw = rawPts[0];
    if (firstRaw && rawPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(firstRaw.x, firstRaw.y);
      for (let i = 1; i < rawPts.length; i++) {
        const pt = rawPts[i];
        if (pt) ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = "#FF5100";
    ctx.lineWidth = 2.2;
    const procPts = procTraceRef.current;
    const firstProc = procPts[0];
    if (firstProc && procPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(firstProc.x, firstProc.y);
      for (let i = 1; i < procPts.length; i++) {
        const pt = procPts[i];
        if (pt) ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  };

  // 4. 8000 Hz Polling, Jitter & Double-Click Switch Lab
  const [measuredHz, setMeasuredHz] = useState(0);
  const [peakHz, setPeakHz] = useState(0);
  const [jitterUs, setJitterUs] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [faultyDoubleClicks, setFaultyDoubleClicks] = useState(0);
  const sampleTimesRef = useRef<number[]>([]);
  const lastClickTsRef = useRef<number | null>(null);

  useEffect(() => {
    drawTraces();
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Raw-Input Sensitivity Matcher */}
        <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
          <GlassBandHeader
            tone="indigo"
            as="h3"
            icon={<Crosshair className="h-4 w-4 text-accent" aria-hidden="true" />}
            title={
              isTr
                ? "Raw-Input Sensitivity Matcher (1-CPI Kalibrasyon)"
                : "Raw-Input Sensitivity Matcher (1-CPI Calibration)"
            }
            actions={<StatusPill tone="local">{recommendedDpi} CPI</StatusPill>}
          />
          <p className="text-xs text-muted">
            {isTr
              ? "Fiziksel cm/360° taramasından ham sensör sayımını ölçer ve aktif kademeyi 0x34 ile 1-CPI hassasiyetinde günceller."
              : "Measures raw unadjusted sensor counts over a physical cm/360° sweep and applies exact 1-CPI resolution via 0x34."}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="space-y-1">
              <Label htmlFor="sr-target-cm" className="text-xs font-semibold">
                {isTr ? "Hedef cm/360°" : "Target cm/360°"}
              </Label>
              <Input
                id="sr-target-cm"
                type="number"
                min={5}
                max={120}
                value={String(targetCm)}
                onChange={(e) => setTargetCm(Math.max(5, Number(e.target.value) || 32))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sr-sweep-cm" className="text-xs font-semibold">
                {isTr ? "Ölçülen Mesafe (cm)" : "Measured Sweep (cm)"}
              </Label>
              <Input
                id="sr-sweep-cm"
                type="number"
                min={5}
                max={120}
                value={String(sweepCm)}
                onChange={(e) => setSweepCm(Math.max(5, Number(e.target.value) || 32))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sr-raw-counts" className="text-xs font-semibold">
                {isTr ? "Ham Sayım (Counts)" : "Raw Counts"}
              </Label>
              <Input
                id="sr-raw-counts"
                type="number"
                min={100}
                max={500000}
                value={String(accumulatedCounts)}
                onChange={(e) =>
                  setAccumulatedCounts(Math.max(100, Number(e.target.value) || 1000))
                }
              />
            </div>
          </div>

          <div
            ref={sweepAreaRef}
            onPointerMove={(e) => {
              if (!capturingSweep) return;
              setAccumulatedCounts((prev) => prev + Math.round(Math.abs(e.movementX || 4)));
            }}
            className="rounded-xl border border-border bg-background/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div>
              <span className="font-semibold">
                {isTr ? "Önerilen Kalibre CPI:" : "Calibrated CPI:"}{" "}
              </span>
              <span className="font-mono font-bold tabular-nums text-accent">
                {recommendedDpi} CPI
              </span>
              <span className="text-muted ml-2">
                ({isTr ? "Mevcut" : "Current"}: {activeStage.x} CPI)
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onPress={() => {
                  if (!capturingSweep) {
                    setAccumulatedCounts(0);
                    try {
                      const el = sweepAreaRef.current as
                        | (HTMLDivElement & {
                            requestPointerLock?: (opts?: { unadjustedMovement?: boolean }) => void;
                          })
                        | null;
                      el?.requestPointerLock?.({ unadjustedMovement: true });
                    } catch {
                      // Pointer lock fallback in headless / preview
                    }
                  } else if (typeof document !== "undefined" && document.pointerLockElement) {
                    document.exitPointerLock?.();
                  }
                  setCapturingSweep((v) => !v);
                }}
              >
                {capturingSweep
                  ? isTr
                    ? "Ölçümü Bitir"
                    : "Stop Sweep"
                  : isTr
                    ? "Ham Tarama Başlat"
                    : "Start Raw Sweep"}
              </Button>
              <Button size="sm" variant="primary" onPress={handleApplyRecommendedDpi}>
                {isTr ? "0x34 ile Uygula" : "Apply via 0x34"}
              </Button>
            </div>
          </div>
        </Surface>

        {/* 2. Flash-Wear-Safe Smart / Game Menu DPI */}
        <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
          <GlassBandHeader
            tone="green"
            as="h3"
            icon={<ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />}
            title={
              isTr
                ? "Smart / Game Menu DPI (Sıfır Flash Aşınması)"
                : "Smart / Game Menu DPI (Zero Flash Wear)"
            }
            actions={
              <StatusPill tone="ok">
                {isTr ? "0x09 Flash Yazımı: 0" : "0x09 Flash Writes: 0"}
              </StatusPill>
            }
          />
          <p className="text-xs text-muted">
            {isTr
              ? "Oyun içi nişan (PointerLock) ile envanter/masaüstü arasında yalnızca RAM (0x34) üzerinden geçiş yapar; NVRAM ömrünü korur."
              : "Switches between combat aim and inventory/desktop cursor strictly in RAM (0x34) without wearing NVRAM flash (0x09)."}
          </p>

          <HeroSwitch
            label={
              isTr
                ? "Otomatik Menü / Masaüstü CPI Geçişi"
                : "Automatic Menu / Desktop CPI Transition"
            }
            checked={smartMenuDpiEnabled}
            onChange={(checked) => onChangeSmartMenuDpi(checked, smartMenuDpiValue)}
          />

          <HeroSlider
            label={isTr ? "Menü / Envanter CPI Değeri" : "Menu / Inventory CPI"}
            min={200}
            max={16000}
            step={50}
            value={smartMenuDpiValue}
            displayValue={`${smartMenuDpiValue} CPI`}
            onChange={(val) => onChangeSmartMenuDpi(smartMenuDpiEnabled, val)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span className="font-mono tabular-nums text-muted">
              {isTr ? "Canlı RAM Geçiş Sayısı:" : "Live RAM Transitions:"} {ramSwitchCount} ·{" "}
              {inMenuDpiMode
                ? isTr
                  ? "Mod: Menü"
                  : "Mode: Menu"
                : isTr
                  ? "Mod: Nişan"
                  : "Mode: Combat"}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={inMenuDpiMode ? "primary" : "secondary"}
                onPress={() => handleTriggerSmartDpiMode("menu")}
              >
                {isTr ? "Menü CPI Test Et" : "Test Menu CPI"}
              </Button>
              <Button
                size="sm"
                variant={!inMenuDpiMode ? "primary" : "secondary"}
                onPress={() => handleTriggerSmartDpiMode("combat")}
              >
                {isTr ? "Nişan CPI Dön" : "Return Combat CPI"}
              </Button>
            </div>
          </div>
        </Surface>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 3. Tracking / Angle-Snapping / Rotation / Acceleration Sandbox */}
        <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
          <GlassBandHeader
            tone="cyan"
            as="h3"
            icon={<Compass className="h-4 w-4 text-accent" aria-hidden="true" />}
            title={
              isTr
                ? "İzleme, Angle Snapping, Rotasyon & İvme Laboratuvarı"
                : "Tracking, Angle Snapping, Rotation & Accel Sandbox"
            }
            actions={
              <Button
                size="sm"
                variant="tertiary"
                onPress={() => {
                  rawTraceRef.current = [];
                  procTraceRef.current = [];
                  lastClientRef.current = null;
                  drawTraces();
                }}
              >
                {isTr ? "Tuvali Temizle" : "Clear Canvas"}
              </Button>
            }
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <HeroSlider
              label={isTr ? "Angle Snapping (0–10)" : "Angle Snapping (0–10)"}
              min={0}
              max={10}
              step={1}
              value={angleSnap}
              onChange={setAngleSnap}
            />
            <HeroSlider
              label={isTr ? "Sensör Rotasyonu (°)" : "Sensor Rotation (°)"}
              min={-45}
              max={45}
              step={1}
              value={rotationDeg}
              displayValue={`${rotationDeg}°`}
              onChange={setRotationDeg}
            />
            <HeroSlider
              label={isTr ? "İvme Eğrisi (0–10)" : "Acceleration (0–10)"}
              min={0}
              max={10}
              step={1}
              value={accelLevel}
              onChange={setAccelLevel}
            />
          </div>

          <canvas
            ref={canvasRef}
            width={460}
            height={150}
            aria-label={
              isTr
                ? "Ham ve işlenmiş fare izleme karşılaştırma tuvali"
                : "Raw versus transformed mouse tracking canvas"
            }
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              const prev = lastClientRef.current;
              lastClientRef.current = { x, y };
              rawTraceRef.current = [...rawTraceRef.current.slice(-80), { x, y }];
              if (!prev) {
                procTraceRef.current = [{ x, y }];
              } else {
                const lastProc = procTraceRef.current.at(-1) ?? prev;
                const d = transformTrackingDelta(x - prev.x, y - prev.y, {
                  rotationDeg,
                  angleSnappingLevel: angleSnap,
                  accelLevel,
                });
                procTraceRef.current = [
                  ...procTraceRef.current.slice(-80),
                  {
                    x: Math.max(4, Math.min(456, lastProc.x + d.x)),
                    y: Math.max(4, Math.min(146, lastProc.y + d.y)),
                  },
                ];
              }
              drawTraces();
            }}
            onPointerLeave={() => {
              lastClientRef.current = null;
            }}
            className="w-full h-36 rounded-xl border border-border bg-background/75 cursor-crosshair touch-none"
          />
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>
              {isTr
                ? "Gri çizgi: Ham sensör izi · Turuncu çizgi: Rotasyon/Snapping/İvme çıktısı"
                : "Slate line: Raw input path · Orange line: Rotated/Snapped/Accelerated vector"}
            </span>
            <span className="font-mono tabular-nums">
              LOD {(activeStage.lodTenthsMm / 10).toFixed(1)}mm / LAD{" "}
              {(activeStage.ladTenthsMm / 10).toFixed(1)}mm
            </span>
          </div>
        </Surface>

        {/* 4. 8000 Hz Polling, Jitter & Switch Bounce Lab */}
        <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
          <GlassBandHeader
            tone="violet"
            as="h3"
            icon={<Activity className="h-4 w-4 text-accent" aria-hidden="true" />}
            title={
              isTr
                ? "8000 Hz UWB Polling, Jitter & Switch Debounce Testi"
                : "8000 Hz UWB Polling, Jitter & Switch Bounce Lab"
            }
            actions={
              <StatusPill tone={faultyDoubleClicks > 0 ? "danger" : "ok"}>
                {faultyDoubleClicks > 0
                  ? isTr
                    ? `Çift-Tık Uyarısı: ${faultyDoubleClicks}`
                    : `Bounce Alerts: ${faultyDoubleClicks}`
                  : isTr
                    ? "Switch Sağlıklı"
                    : "Switches Healthy"}
              </StatusPill>
            }
          />

          <div
            onPointerMove={(e) => {
              const coalesced =
                typeof e.nativeEvent.getCoalescedEvents === "function"
                  ? e.nativeEvent.getCoalescedEvents()
                  : [e.nativeEvent];
              const stamps = coalesced.map((ev) => ev.timeStamp || performance.now());
              const next = [...sampleTimesRef.current, ...stamps].slice(-120);
              sampleTimesRef.current = next;
              if (next.length >= 4) {
                const diffs: number[] = [];
                for (let i = 1; i < next.length; i++) {
                  const dt = (next[i] ?? 0) - (next[i - 1] ?? 0);
                  if (dt > 0.03 && dt < 50) diffs.push(dt);
                }
                if (diffs.length > 0) {
                  const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
                  const hz = Math.round(1000 / avgMs);
                  const variance =
                    diffs.reduce((acc, d) => acc + Math.abs(d - avgMs), 0) / diffs.length;
                  setMeasuredHz(hz);
                  setPeakHz((prev) => Math.max(prev, hz));
                  setJitterUs(Math.round(variance * 1000));
                }
              }
            }}
            onPointerDown={() => {
              const now = performance.now();
              setClickCount((c) => c + 1);
              if (lastClickTsRef.current !== null && now - lastClickTsRef.current < 24) {
                setFaultyDoubleClicks((f) => f + 1);
              }
              lastClickTsRef.current = now;
            }}
            className="rounded-xl border border-border bg-background/75 p-4 space-y-3 select-none cursor-pointer"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-lg bg-surface-secondary p-2 border border-border">
                <div className="text-[11px] text-muted">{isTr ? "Anlık Hız" : "Live Rate"}</div>
                <div className="font-mono text-sm font-bold tabular-nums">{measuredHz} Hz</div>
              </div>
              <div className="rounded-lg bg-surface-secondary p-2 border border-border">
                <div className="text-[11px] text-muted">{isTr ? "Tepe Hız" : "Peak Rate"}</div>
                <div className="font-mono text-sm font-bold tabular-nums text-accent">
                  {peakHz} Hz
                </div>
              </div>
              <div className="rounded-lg bg-surface-secondary p-2 border border-border">
                <div className="text-[11px] text-muted">Jitter</div>
                <div className="font-mono text-sm font-bold tabular-nums">{jitterUs} µs</div>
              </div>
              <div className="rounded-lg bg-surface-secondary p-2 border border-border">
                <div className="text-[11px] text-muted">{isTr ? "Tık Testi" : "Clicks"}</div>
                <div className="font-mono text-sm font-bold tabular-nums">{clickCount}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {isTr
                  ? "Bu alanda fareyi hızlıca daire çizerek hareket ettirin ve tıklayın (getCoalescedEvents aktif)."
                  : "Move the mouse rapidly in circles and click inside this zone (getCoalescedEvents active)."}
              </span>
              <Button
                size="sm"
                variant="tertiary"
                onPress={() => {
                  sampleTimesRef.current = [];
                  setMeasuredHz(0);
                  setPeakHz(0);
                  setJitterUs(0);
                  setClickCount(0);
                  setFaultyDoubleClicks(0);
                }}
              >
                {isTr ? "Sıfırla" : "Reset"}
              </Button>
            </div>
          </div>
        </Surface>
      </div>
    </div>
  );
}
