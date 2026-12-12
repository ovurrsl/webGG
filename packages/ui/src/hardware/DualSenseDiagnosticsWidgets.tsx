import { type Locale, translate } from "@webgg/core";
import {
  applyDualSenseImuCalibration,
  type DualSenseButtonStats,
  type DualSenseDeviceIdentity,
  DualSenseImuOrientationTracker,
  type DualSenseInputTelemetry,
  type DualSensePollingSnapshot,
  DualSenseTouchGestureTracker,
  type DualSenseTouchSnapshot,
  projectCubeVertices,
} from "@webgg/drivers";
import { Activity, Box, Compass, Keyboard, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const CARD_CLASS =
  "rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111622] p-5 shadow-sm";

function WidgetHeader({
  icon,
  title,
  actions,
}: {
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
          {icon}
        </span>
        <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
          {title}
        </h3>
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function PollingBenchmarkCard({
  locale,
  polling,
  onReset,
}: {
  readonly locale: Locale;
  readonly polling: DualSensePollingSnapshot;
  readonly onReset: () => void;
}) {
  const maxBucket = Math.max(1, ...polling.histogramBuckets);
  const hintLabel =
    polling.overclockHint === "usb_oc_500_1000"
      ? locale === "tr"
        ? "USB Overclock (500–1000 Hz)"
        : "USB Overclocked (500–1000 Hz)"
      : polling.overclockHint === "usb_stock_250"
        ? locale === "tr"
          ? "USB Standart (250 Hz)"
          : "USB Stock (~250 Hz)"
        : polling.overclockHint === "bt_125"
          ? locale === "tr"
            ? "Bluetooth (~125 Hz)"
            : "Bluetooth (~125 Hz)"
          : locale === "tr"
            ? "Beklemede"
            : "Waiting Frames";

  return (
    <div className={`space-y-4 ${CARD_CLASS}`}>
      <WidgetHeader
        icon={<Activity className="h-4 w-4" aria-hidden="true" />}
        title={translate(locale, "web.dsPollingTitle")}
        actions={
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {locale === "tr" ? "Sıfırla" : "Reset"}
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] p-2.5">
          <div className="text-slate-500 dark:text-slate-400">Polling Rate</div>
          <div className="font-mono text-lg font-bold text-[#FF5100] tabular-nums">
            {polling.pollingRateHz} Hz
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] p-2.5">
          <div className="text-slate-500 dark:text-slate-400">
            {locale === "tr" ? "Ort. / Min–Max" : "Avg / Min–Max"}
          </div>
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {polling.avgIntervalMs} ms ({polling.minIntervalMs}–{polling.maxIntervalMs})
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] p-2.5">
          <div className="text-slate-500 dark:text-slate-400">Jitter (SD)</div>
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {polling.jitterMs} ms
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] p-2.5">
          <div className="text-slate-500 dark:text-slate-400">
            {locale === "tr" ? "Kare / BT CRC Hata" : "Frames / BT CRC Err"}
          </div>
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {polling.totalFrames} /{" "}
            <span
              className={
                polling.crcErrorCount > 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }
            >
              {polling.crcErrorCount}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
          <span>
            {locale === "tr" ? "Gecikme Dağılımı (0–11+ ms)" : "Interval Histogram (0–11+ ms)"}
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">{hintLabel}</span>
        </div>
        <svg
          viewBox="0 0 240 44"
          className="w-full h-11 rounded-lg bg-[#0B0F18] border border-slate-200 dark:border-white/10 p-1"
          role="img"
          aria-label="Polling interval histogram"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((bin) => {
            const count = polling.histogramBuckets[bin] ?? 0;
            const h = Math.max(2, Math.round((count / maxBucket) * 30));
            return (
              <rect
                key={`hist-ms-${bin}`}
                x={bin * 20 + 2}
                y={36 - h}
                width={15}
                height={h}
                rx={2}
                fill={
                  bin <= 1 ? "#10B981" : bin <= 4 ? "#38BDF8" : bin <= 8 ? "#FF5100" : "#EF4444"
                }
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function Imu3DCubeCard({
  locale,
  telemetry,
  identity,
}: {
  readonly locale: Locale;
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly identity: DualSenseDeviceIdentity | null;
}) {
  const [viewMode, setViewMode] = useState<"3d" | "2d">("3d");
  const trackerRef = useRef<DualSenseImuOrientationTracker>(new DualSenseImuOrientationTracker());
  const lastFrameMsRef = useRef<number>(Date.now());
  const [orient, setOrient] = useState(() => ({
    quat: { w: 1, x: 0, y: 0, z: 0 },
    pitchDeg: 0,
    yawDeg: 0,
    rollDeg: 0,
    gyroDriftRmsDegPerSec: 0,
  }));

  const calibrated = useMemo(
    () =>
      telemetry ? applyDualSenseImuCalibration(telemetry, identity?.calibration ?? null) : null,
    [telemetry, identity?.calibration],
  );

  const sensorTimestampRaw = telemetry?.sensorTimestampRaw;
  useEffect(() => {
    if (!calibrated) return;
    const now = Date.now();
    const dtSec = Math.max(0.004, Math.min(0.08, (now - lastFrameMsRef.current) / 1000));
    lastFrameMsRef.current = now;
    setOrient(trackerRef.current.update(calibrated, dtSec, sensorTimestampRaw));
  }, [calibrated, sensorTimestampRaw]);

  const edges = useMemo(() => projectCubeVertices(orient.quat, 90, 56, 36), [orient.quat]);

  const tiltRoll = calibrated?.tiltRollDeg ?? 0;
  const tiltPitch = calibrated?.tiltPitchDeg ?? 0;

  return (
    <div className={`space-y-4 ${CARD_CLASS}`}>
      <WidgetHeader
        icon={<Compass className="h-4 w-4" aria-hidden="true" />}
        title={
          locale === "tr" ? "3D IMU Oryantasyon & Drift Analizi" : "3D IMU Orientation & Gyro Drift"
        }
        actions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === "3d" ? "2d" : "3d"))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Box className="h-3 w-3" aria-hidden="true" />
              {viewMode === "3d" ? "2D Horizon" : "3D Cube"}
            </button>
            <button
              type="button"
              onClick={() => {
                trackerRef.current.recenter();
                setOrient({
                  quat: { w: 1, x: 0, y: 0, z: 0 },
                  pitchDeg: 0,
                  yawDeg: 0,
                  rollDeg: 0,
                  gyroDriftRmsDegPerSec: orient.gyroDriftRmsDegPerSec,
                });
              }}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {locale === "tr" ? "3D Merkezle" : "Recenter 3D"}
            </button>
          </div>
        }
      />

      <div className="rounded-xl bg-[#0B0F18] border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-3">
        {viewMode === "3d" ? (
          <svg
            viewBox="0 0 180 112"
            className="w-40 h-28 shrink-0"
            role="img"
            aria-label="3D IMU orientation cube"
          >
            <circle cx="90" cy="56" r="46" fill="none" stroke="rgba(148,163,184,0.16)" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((edgeId) => {
              const e = edges[edgeId];
              if (!e) return null;
              return (
                <line
                  key={`cube-edge-${edgeId}`}
                  x1={e.x1}
                  y1={e.y1}
                  x2={e.x2}
                  y2={e.y2}
                  stroke={edgeId < 4 ? "#38BDF8" : edgeId < 8 ? "#FF5100" : "#94A3B8"}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        ) : (
          <svg
            viewBox="0 0 140 80"
            className="w-40 h-28 shrink-0"
            role="img"
            aria-label="2D IMU horizon gauge"
          >
            <g transform={`translate(70,40) rotate(${tiltRoll})`}>
              <line
                x1="-52"
                y1={Math.max(-24, Math.min(24, tiltPitch * 0.45))}
                x2="52"
                y2={Math.max(-24, Math.min(24, tiltPitch * 0.45))}
                stroke="#38BDF8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
            <circle cx="70" cy="40" r="4" fill="#FF5100" />
          </svg>
        )}

        <div className="text-xs font-mono text-slate-200 space-y-1 flex-1">
          <div>
            Pitch {orient.pitchDeg}° · Yaw {orient.yawDeg}° · Roll {orient.rollDeg}°
          </div>
          <div className="text-slate-400">
            Gyro °/s:{" "}
            {calibrated
              ? `${calibrated.gyroDegPerSec.x}, ${calibrated.gyroDegPerSec.y}, ${calibrated.gyroDegPerSec.z}`
              : "0, 0, 0"}
          </div>
          <div className="text-slate-400">
            Accel g:{" "}
            {calibrated
              ? `${calibrated.accelG.x}, ${calibrated.accelG.y}, ${calibrated.accelG.z}`
              : "0, 0, 0"}
          </div>
          <div className="text-sky-300">
            {locale === "tr" ? "Sabit Gyro Drift RMS" : "Stationary Drift RMS"}:{" "}
            {orient.gyroDriftRmsDegPerSec} °/s
          </div>
        </div>
      </div>
    </div>
  );
}

export function TouchpadMultiTouchCard({
  locale,
  telemetry,
  snapshot: externalSnapshot,
  onReset,
}: {
  readonly locale: Locale;
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly snapshot?: DualSenseTouchSnapshot;
  readonly onReset?: () => void;
}) {
  const trackerRef = useRef<DualSenseTouchGestureTracker>(new DualSenseTouchGestureTracker());
  const [localSnapshot, setLocalSnapshot] = useState<DualSenseTouchSnapshot>(() =>
    trackerRef.current.getSnapshot(),
  );

  useEffect(() => {
    if (externalSnapshot !== undefined || !telemetry) return;
    setLocalSnapshot(trackerRef.current.ingest(telemetry, Date.now()));
  }, [telemetry, externalSnapshot]);

  const snapshot = externalSnapshot ?? localSnapshot;

  const scaleX = (x: number) => Math.max(0, Math.min(320, (x / 1920) * 320));
  const scaleY = (y: number) => Math.max(0, Math.min(180, (y / 1080) * 180));
  const fp0 = telemetry?.touchPoints[0];
  const fp1 = telemetry?.touchPoints[1];

  return (
    <div className={`space-y-3 ${CARD_CLASS}`}>
      <WidgetHeader
        icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
        title={translate(locale, "web.dsTouchpadTitle")}
        actions={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              {snapshot.gestureLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                onReset?.();
                trackerRef.current.reset();
                setLocalSnapshot(trackerRef.current.getSnapshot());
              }}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
            >
              {locale === "tr" ? "Temizle" : "Clear"}
            </button>
          </div>
        }
      />

      <svg
        viewBox="0 0 320 180"
        className="w-full h-36 rounded-xl bg-[#0B0F18] border border-slate-200 dark:border-white/10"
        role="img"
        aria-label="1920 by 1080 DualSense multi-touch canvas"
      >
        <rect
          x="3"
          y="3"
          width="314"
          height="174"
          rx="10"
          fill={telemetry?.buttons.touchpad ? "rgba(56,189,248,0.14)" : "transparent"}
          stroke={telemetry?.buttons.touchpad ? "#38BDF8" : "rgba(148,163,184,0.22)"}
          strokeWidth="2"
        />
        {snapshot.trail0.length > 1 && (
          <polyline
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2"
            points={snapshot.trail0.map((p) => `${scaleX(p.x)},${scaleY(p.y)}`).join(" ")}
          />
        )}
        {snapshot.trail1.length > 1 && (
          <polyline
            fill="none"
            stroke="#FF5100"
            strokeWidth="2"
            points={snapshot.trail1.map((p) => `${scaleX(p.x)},${scaleY(p.y)}`).join(" ")}
          />
        )}
        {fp0?.active && (
          <circle
            cx={scaleX(fp0.x)}
            cy={scaleY(fp0.y)}
            r="8"
            fill="#38BDF8"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        )}
        {fp1?.active && (
          <circle
            cx={scaleX(fp1.x)}
            cy={scaleY(fp1.y)}
            r="8"
            fill="#FF5100"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        )}
      </svg>

      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
        <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1.5 text-slate-800 dark:text-slate-200">
          FP0: {fp0?.active ? `${fp0.x}, ${fp0.y} (#${fp0.trackingId})` : "Idle"}
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1.5 text-slate-800 dark:text-slate-200">
          FP1: {fp1?.active ? `${fp1.x}, ${fp1.y} (#${fp1.trackingId})` : "Idle"}
        </div>
      </div>
    </div>
  );
}

export function ButtonMatrixChatterCard({
  locale,
  telemetry,
  isEdge,
  stats,
  onReset,
}: {
  readonly locale: Locale;
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly isEdge: boolean;
  readonly stats: readonly DualSenseButtonStats[];
  readonly onReset: () => void;
}) {
  const totalChatter = stats.reduce((acc, s) => acc + s.chatterCount, 0);

  return (
    <div className={`space-y-3 ${CARD_CLASS}`}>
      <WidgetHeader
        icon={<Keyboard className="h-4 w-4" aria-hidden="true" />}
        title={translate(locale, "web.dsButtonMatrixTitle")}
        actions={
          <div className="flex items-center gap-2">
            {isEdge &&
            telemetry?.activeEdgeProfile !== undefined &&
            telemetry.activeEdgeProfile !== null ? (
              <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                Edge Profile #{telemetry.activeEdgeProfile + 1}
              </span>
            ) : null}
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                totalChatter > 0
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              Chatter: {totalChatter}
            </span>
            <button
              type="button"
              onClick={onReset}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
            >
              {locale === "tr" ? "Sayaçları Sıfırla" : "Reset Counts"}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2 text-xs">
        {stats.map((btn) => (
          <div
            key={btn.key}
            className={`rounded-xl border px-2.5 py-2 transition-colors ${
              btn.pressed
                ? "border-[#FF5100] bg-[#FF5100]/15 text-slate-900 dark:text-white"
                : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] text-slate-700 dark:text-slate-300"
            }`}
          >
            <div className="font-semibold truncate">{btn.label}</div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
              <span>×{btn.pressCount}</span>
              {btn.chatterCount > 0 ? (
                <span className="text-amber-600 dark:text-amber-300 font-bold">
                  !{btn.chatterCount}
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
