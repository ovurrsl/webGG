import { type Locale, translate } from "@webgg/core";
import {
  applyDualSenseImuCalibration,
  applyStickResponseCurve,
  type DualSenseCalibrationData,
  type DualSenseInputTelemetry,
  type StickResponseCurveMode,
} from "@webgg/drivers";
import { Crosshair, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const ARENA_W = 360;
const ARENA_H = 190;

export interface DualSenseGyroAimArenaProps {
  readonly locale: Locale;
  readonly telemetry?: DualSenseInputTelemetry | null;
  readonly calibration?: DualSenseCalibrationData | null;
}

export function DualSenseGyroAimArena({
  locale,
  telemetry = null,
  calibration = null,
}: DualSenseGyroAimArenaProps) {
  const [sensitivity, setSensitivity] = useState(2.2);
  const [deadzonePct, setDeadzonePct] = useState(6);
  const [curve, setCurve] = useState<StickResponseCurveMode>("s_curve");
  const [flickEnabled, setFlickEnabled] = useState(true);

  const [cursor, setCursor] = useState({ x: ARENA_W / 2, y: ARENA_H / 2 });
  const [target, setTarget] = useState({ x: 255, y: 72, spawnedAtMs: Date.now() });
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [reactionSumMs, setReactionSumMs] = useState(0);

  const prevFireRef = useRef(false);
  const prevRStickAngleRef = useRef<number | null>(null);
  const targetRef = useRef(target);
  targetRef.current = target;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;

  const fireAt = (fx: number, fy: number) => {
    const curTarget = targetRef.current;
    const dist = Math.hypot(fx - curTarget.x, fy - curTarget.y);
    if (dist <= 20) {
      const elapsed = Math.max(60, Date.now() - curTarget.spawnedAtMs);
      setHits((h) => h + 1);
      setReactionSumMs((s) => s + elapsed);
      const nextX = 36 + ((curTarget.x * 73 + 119) % (ARENA_W - 72));
      const nextY = 28 + ((curTarget.y * 59 + 67) % (ARENA_H - 56));
      setTarget({ x: nextX, y: nextY, spawnedAtMs: Date.now() });
    } else {
      setMisses((m) => m + 1);
    }
  };
  const fireAtRef = useRef(fireAt);
  fireAtRef.current = fireAt;

  const calibrated = useMemo(
    () => (telemetry ? applyDualSenseImuCalibration(telemetry, calibration) : null),
    [telemetry, calibration],
  );

  // Move crosshair from DualSense Gyro + Optional Flick Stick when controller streams telemetry
  useEffect(() => {
    if (!telemetry || !calibrated) return;
    const prev = cursorRef.current;
    let nx = prev.x - calibrated.gyroDegPerSec.y * sensitivity * 0.14;
    let ny = prev.y - calibrated.gyroDegPerSec.x * sensitivity * 0.14;

    const rx = applyStickResponseCurve(telemetry.rightStick.x, deadzonePct / 100, curve);
    const ry = applyStickResponseCurve(telemetry.rightStick.y, deadzonePct / 100, curve);
    const mag = Math.hypot(rx, ry);

    if (flickEnabled && mag > 0.72) {
      const angle = Math.atan2(ry, rx);
      if (prevRStickAngleRef.current === null) {
        nx += Math.cos(angle) * 44;
        ny += Math.sin(angle) * 28;
      }
      prevRStickAngleRef.current = angle;
    } else {
      if (mag <= 0.3) prevRStickAngleRef.current = null;
      nx += rx * sensitivity * 4.2;
      ny += ry * sensitivity * 4.2;
    }

    const nextCursor = {
      x: Math.max(14, Math.min(ARENA_W - 14, nx)),
      y: Math.max(14, Math.min(ARENA_H - 14, ny)),
    };
    cursorRef.current = nextCursor;
    setCursor(nextCursor);

    const firing = telemetry.r2Analog > 140 || telemetry.buttons.cross;
    if (firing && !prevFireRef.current) {
      fireAtRef.current(nextCursor.x, nextCursor.y);
    }
    prevFireRef.current = firing;
  }, [telemetry, calibrated, sensitivity, deadzonePct, curve, flickEnabled]);

  const accuracy = hits + misses === 0 ? 100 : Math.round((hits / (hits + misses)) * 100);
  const avgReaction = hits === 0 ? 0 : Math.round(reactionSumMs / hits);

  const curvePreviewPath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 10; i++) {
      const inp = i / 10;
      const out = applyStickResponseCurve(inp, deadzonePct / 100, curve);
      pts.push(`${i === 0 ? "M" : "L"} ${(8 + inp * 84).toFixed(1)} ${(56 - out * 46).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [deadzonePct, curve]);

  return (
    <div
      data-testid="dualsense-gyro-aim-arena"
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111622] p-4 space-y-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-[#FF5100]" aria-hidden="true" />
          <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
            {translate(locale, "web.dsAimArenaTitle")}
          </h4>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
            {locale === "tr" ? "İsabet" : "Hits"}: {hits}
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {locale === "tr" ? "İsabet %" : "Acc"}: {accuracy}%
          </span>
          <span className="text-slate-600 dark:text-slate-400">Avg: {avgReaction} ms</span>
          <button
            type="button"
            onClick={() => {
              const center = { x: ARENA_W / 2, y: ARENA_H / 2 };
              setHits(0);
              setMisses(0);
              setReactionSumMs(0);
              cursorRef.current = center;
              setCursor(center);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {locale === "tr" ? "Sıfırla" : "Reset"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
        <div className="md:col-span-7">
          <div className="relative">
            <svg
              viewBox={`0 0 ${ARENA_W} ${ARENA_H}`}
              className="w-full h-44 rounded-xl bg-[#0B0F18] border border-slate-200 dark:border-white/10"
              role="img"
              aria-label={translate(locale, "web.dsAimArenaTitle")}
            >
              <circle
                cx={target.x}
                cy={target.y}
                r="18"
                fill="rgba(255,81,0,0.22)"
                stroke="#FF5100"
                strokeWidth="2"
              />
              <circle cx={target.x} cy={target.y} r="6" fill="#FF5100" />
              <line
                x1={cursor.x - 10}
                y1={cursor.y}
                x2={cursor.x + 10}
                y2={cursor.y}
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <line
                x1={cursor.x}
                y1={cursor.y - 10}
                x2={cursor.x}
                y2={cursor.y + 10}
                stroke="#38BDF8"
                strokeWidth="2"
              />
            </svg>
            <button
              type="button"
              aria-label={locale === "tr" ? "Hedefe Ateş Et" : "Fire at Target"}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const next = {
                  x: Math.max(
                    10,
                    Math.min(ARENA_W - 10, ((e.clientX - rect.left) / rect.width) * ARENA_W),
                  ),
                  y: Math.max(
                    10,
                    Math.min(ARENA_H - 10, ((e.clientY - rect.top) / rect.height) * ARENA_H),
                  ),
                };
                cursorRef.current = next;
                setCursor(next);
              }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const fx =
                  rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * ARENA_W : cursor.x;
                const fy =
                  rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * ARENA_H : cursor.y;
                fireAt(fx, fy);
              }}
              className="absolute inset-0 w-full h-full rounded-xl cursor-crosshair bg-transparent"
            />
          </div>
        </div>

        <div className="md:col-span-5 space-y-2.5 text-xs">
          <label className="block space-y-1">
            <span className="flex justify-between text-slate-700 dark:text-slate-300 font-medium">
              <span>{locale === "tr" ? "Gyro Hassasiyet" : "Gyro Sensitivity"}</span>
              <span className="font-mono">{sensitivity.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={6}
              step={0.1}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              className="w-full accent-[#FF5100]"
            />
          </label>

          <label className="block space-y-1">
            <span className="flex justify-between text-slate-700 dark:text-slate-300 font-medium">
              <span>{locale === "tr" ? "Çubuk Ölü Bölge" : "Stick Deadzone"}</span>
              <span className="font-mono">{deadzonePct}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={deadzonePct}
              onChange={(e) => setDeadzonePct(Number(e.target.value))}
              className="w-full accent-[#FF5100]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {(["linear", "s_curve", "exponential"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurve(c)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium border ${
                    curve === c
                      ? "bg-[#FF5100] text-white border-[#FF5100]"
                      : "bg-slate-50 dark:bg-[#0B0F18] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/15"
                  }`}
                >
                  {c === "linear" ? "Linear" : c === "s_curve" ? "S-Curve" : "Expo"}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={flickEnabled}
                onChange={(e) => setFlickEnabled(e.target.checked)}
                className="accent-[#FF5100]"
              />
              <span>Flick Stick</span>
            </label>
          </div>

          <svg
            viewBox="0 0 100 62"
            className="w-full h-14 rounded-lg bg-[#0B0F18] border border-slate-200 dark:border-white/10"
            role="img"
            aria-label="Stick response curve"
          >
            <line x1="8" y1="56" x2="92" y2="56" stroke="rgba(148,163,184,0.25)" />
            <line x1="8" y1="10" x2="8" y2="56" stroke="rgba(148,163,184,0.25)" />
            <path d={curvePreviewPath} fill="none" stroke="#38BDF8" strokeWidth="2" />
          </svg>
        </div>
      </div>
    </div>
  );
}
