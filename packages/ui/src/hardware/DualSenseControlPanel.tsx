import { type Locale, type RgbColorRecord, translate } from "@webgg/core";
import {
  assessDualSenseFirmwareCurrency,
  DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
  DUALSENSE_PLAYER_LED_PATTERNS,
  type DualSenseAdaptiveTriggerConfig,
  type DualSenseAudioHapticsStatus,
  type DualSenseAudioRoute,
  type DualSenseAudioSpectrumBands,
  type DualSenseAudioToHapticsConfig,
  DualSenseButtonMatrixTracker,
  type DualSenseButtonStats,
  type DualSenseDeviceIdentity,
  type DualSenseDynamicLightbarMode,
  type DualSenseEdgeProfile,
  type DualSenseEdgeWritableSelector,
  type DualSenseHapticsMode,
  type DualSenseHapticTexture,
  type DualSenseInputTelemetry,
  type DualSenseMuteLedMode,
  type DualSenseOutputState,
  type DualSensePollingSnapshot,
  type DualSenseTouchSnapshot,
  type DualSenseTransportMode,
  EMPTY_DUALSENSE_POLLING_SNAPSHOT,
  evaluateDualSenseAuthenticity,
} from "@webgg/drivers";
import {
  AlertTriangle,
  Bluetooth,
  Compass,
  Crosshair,
  ExternalLink,
  Gamepad2,
  Mic,
  Palette,
  Power,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Speaker,
  Usb,
  Volume2,
  Waves,
  Zap,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  BottomActionCapsule,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
} from "../primitives/Primitives.js";
import {
  ButtonMatrixChatterCard,
  Imu3DCubeCard,
  PollingBenchmarkCard,
  TouchpadMultiTouchCard,
} from "./DualSenseDiagnosticsWidgets.js";
import { DualSenseEdgeProfilesCard } from "./DualSenseEdgeProfilesCard.js";
import { DualSenseTriggerCurveCard } from "./DualSenseTriggerCurveCard.js";

export type DualSenseStudioTabId = "telemetry" | "triggers" | "lighting" | "audio" | "system";

export interface DualSenseControlPanelProps {
  readonly locale: Locale;
  readonly transportMode: DualSenseTransportMode;
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly identity: DualSenseDeviceIdentity | null;
  readonly outputState: DualSenseOutputState;
  readonly audioStatus: DualSenseAudioHapticsStatus;
  readonly nvsUnlocked: boolean;
  readonly isEdge?: boolean;
  readonly productId?: number;
  readonly polling?: DualSensePollingSnapshot;
  readonly dynamicLightbarMode?: DualSenseDynamicLightbarMode;
  readonly prismSyncEnabled?: boolean;
  readonly sceneShortcutsEnabled?: boolean;
  readonly btSlotAliases?: Readonly<Record<string, string>>;
  readonly audioToHapticsConfig?: DualSenseAudioToHapticsConfig;
  readonly audioBands?: DualSenseAudioSpectrumBands;
  readonly micLevel?: number;
  readonly micActive?: boolean;
  readonly buttonStats?: readonly DualSenseButtonStats[];
  readonly touchSnapshot?: DualSenseTouchSnapshot;
  readonly onUpdateOutput: (patch: Partial<DualSenseOutputState>) => void;
  readonly onPulseRumble: (left: number, right: number) => void;
  readonly onReleaseLeds?: () => void;
  readonly onPowerOffBluetooth?: () => void;
  readonly onResetPolling?: () => void;
  readonly onResetButtonStats?: () => void;
  readonly onResetTouchpad?: () => void;
  readonly onChangeDynamicLightbarMode?: (mode: DualSenseDynamicLightbarMode) => void;
  readonly onTogglePrismSync?: (enabled: boolean) => void;
  readonly onToggleSceneShortcuts?: (enabled: boolean) => void;
  readonly onChangeBtSlotAlias?: (slotIndex: number, alias: string) => void;
  readonly onSelectAudioSink: () => void;
  readonly onPulseVoiceCoil: (side: "left" | "right" | "both", frequencyHz?: number) => void;
  readonly onPlayHapticTexture?: (texture: DualSenseHapticTexture, frequencyHz?: number) => void;
  readonly onStartAudioToHaptics?: () => void;
  readonly onUpdateAudioToHapticsConfig?: (patch: Partial<DualSenseAudioToHapticsConfig>) => void;
  readonly onStopAudioToHaptics?: () => void;
  readonly onPlaySpeakerChime: () => void;
  readonly onStartMicTest?: (loopback: boolean) => void;
  readonly onStopMicTest?: () => void;
  readonly onRecordAndPlayMic?: () => void;
  readonly onRefreshIdentity: () => void;
  readonly onToggleNvsUnlock: (unlocked: boolean) => void;
  readonly onRunCalibration: (kind: "center" | "range", commitPermanent: boolean) => Promise<void>;
  readonly edgeProfiles?: readonly DualSenseEdgeProfile[] | undefined;
  readonly onRefreshEdgeProfiles?: (() => Promise<void> | void) | undefined;
  readonly onSaveEdgeProfile?:
    | ((
        selector: DualSenseEdgeWritableSelector,
        profile: DualSenseEdgeProfile,
      ) => Promise<void> | void)
    | undefined;
  readonly onClearEdgeProfile?:
    | ((selector: DualSenseEdgeWritableSelector) => Promise<void> | void)
    | undefined;
}

const LIGHTBAR_SWATCHES: readonly {
  readonly id: string;
  readonly label: string;
  readonly color: RgbColorRecord;
}[] = [
  { id: "ps-blue", label: "PlayStation Blue", color: { r: 0, g: 112, b: 243 } },
  { id: "orange", label: "WebGG Orange", color: { r: 255, g: 81, b: 0 } },
  { id: "cyan", label: "Cyber Cyan", color: { r: 0, g: 229, b: 255 } },
  { id: "emerald", label: "Emerald Pulse", color: { r: 16, g: 185, b: 129 } },
  { id: "crimson", label: "Crimson Alert", color: { r: 239, g: 68, b: 68 } },
  { id: "off", label: "LEDs Off", color: { r: 0, g: 0, b: 0 } },
];

const CIRCULARITY_SECTORS = 36;

interface PolarStats {
  readonly sectorMax: readonly number[];
  readonly avgErrorPct: number;
  readonly sampleCount: number;
}

function emptyPolarStats(): PolarStats {
  return {
    sectorMax: new Array<number>(CIRCULARITY_SECTORS).fill(0),
    avgErrorPct: 0,
    sampleCount: 0,
  };
}

function updatePolarStats(prev: PolarStats, nx: number, ny: number): PolarStats {
  const mag = Math.hypot(nx, ny);
  if (mag < 0.25) return prev;
  const angle = Math.atan2(ny, nx);
  const sector =
    Math.floor(((angle + Math.PI) / (2 * Math.PI)) * CIRCULARITY_SECTORS) % CIRCULARITY_SECTORS;
  const nextSectors = [...prev.sectorMax];
  const cur = nextSectors[sector] ?? 0;
  if (mag > cur) {
    nextSectors[sector] = Math.min(1.35, mag);
  }
  const activeVals = nextSectors.filter((v) => v > 0.4);
  const avgErr =
    activeVals.length === 0
      ? 0
      : (activeVals.reduce((acc, v) => acc + Math.abs(v - 1), 0) / activeVals.length) * 100;
  return {
    sectorMax: nextSectors,
    avgErrorPct: Number(avgErr.toFixed(1)),
    sampleCount: prev.sampleCount + 1,
  };
}

function rgbToHex(c: RgbColorRecord): string {
  const h = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

function hexToRgb(hex: string): RgbColorRecord {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 0, g: 112, b: 243 };
  return {
    r: Number.parseInt(clean.slice(0, 2), 16) || 0,
    g: Number.parseInt(clean.slice(2, 4), 16) || 0,
    b: Number.parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function defaultTriggerConfigForMode(
  mode: DualSenseAdaptiveTriggerConfig["mode"],
): DualSenseAdaptiveTriggerConfig {
  switch (mode) {
    case "off":
      return { mode: "off" };
    case "feedback":
      return { mode: "feedback", startPosition: 2, strength: 6 };
    case "weapon":
      return { mode: "weapon", startPosition: 2, endPosition: 6, strength: 7 };
    case "vibration":
      return { mode: "vibration", startPosition: 2, amplitude: 6, frequencyHz: 40 };
    case "bow":
      return { mode: "bow", startPosition: 1, endPosition: 7, strength: 5, snapForce: 6 };
    case "galloping":
      return {
        mode: "galloping",
        startPosition: 1,
        endPosition: 8,
        firstFoot: 2,
        secondFoot: 5,
        frequencyHz: 25,
      };
    case "machine":
      return {
        mode: "machine",
        startPosition: 1,
        endPosition: 8,
        strengthA: 4,
        strengthB: 7,
        frequencyHz: 38,
        periodTenths: 5,
      };
    case "slope_feedback":
      return {
        mode: "slope_feedback",
        startPosition: 1,
        endPosition: 8,
        startStrength: 2,
        endStrength: 7,
      };
    case "raw":
      return {
        mode: "raw",
        rawHex: "21 0F 00 24 92 04 00 00 00 00 00",
      };
  }
}

type PillTone = "ok" | "local" | "warn" | "danger" | "neutral";

function GlassBadge({
  children,
  tone = "neutral",
}: {
  readonly children: React.ReactNode;
  readonly tone?: PillTone;
}) {
  const styles: Record<PillTone, string> = {
    ok: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    local: "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
    warn: "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    danger: "border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300",
    neutral:
      "border-slate-300 dark:border-white/15 bg-slate-200/70 dark:bg-white/10 text-slate-800 dark:text-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

/**
 * Spatial HUD Frosted Smoke Glass surface (`#0E121A` ~65% + crisp 1px matte border).
 */
const OPAQUE_CARD_CLASS =
  "card rounded-2xl border border-slate-200/80 dark:border-white/[0.13] bg-white/80 dark:bg-[rgba(14,18,26,0.65)] backdrop-blur-[22px] backdrop-saturate-[160%] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_36px_-14px_rgba(0,0,0,0.62)]";

function SectionTitle({
  icon,
  title,
  subtitle,
  actions,
}: {
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly actions?: React.ReactNode | undefined;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/[0.08]">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-white/[0.045] border border-slate-200 dark:border-white/[0.11] flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {title}
          </h3>
          {subtitle && <p className="text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly suffix?: string;
  readonly onChange: (val: number) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="text-slate-600 dark:text-slate-300 font-medium">
          {label}
        </label>
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
          {value}
          {suffix}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1 rounded-full accent-[#6C63FF] cursor-pointer"
      />
    </div>
  );
}

function TriggerSideEditor({
  locale,
  sideLabel,
  config,
  onChange,
}: {
  readonly locale: Locale;
  readonly sideLabel: string;
  readonly config: DualSenseAdaptiveTriggerConfig;
  readonly onChange: (next: DualSenseAdaptiveTriggerConfig) => void;
}) {
  const selectId = useId();
  const modeOptions: readonly {
    readonly value: DualSenseAdaptiveTriggerConfig["mode"];
    readonly label: string;
  }[] = [
    { value: "off", label: translate(locale, "web.dsTriggerModeOff") },
    { value: "feedback", label: translate(locale, "web.dsTriggerModeFeedback") },
    { value: "weapon", label: translate(locale, "web.dsTriggerModeWeapon") },
    { value: "vibration", label: translate(locale, "web.dsTriggerModeVibration") },
    { value: "bow", label: translate(locale, "web.dsTriggerModeBow") },
    { value: "galloping", label: translate(locale, "web.dsTriggerModeGalloping") },
    { value: "machine", label: translate(locale, "web.dsTriggerModeMachine") },
    {
      value: "slope_feedback",
      label: locale === "tr" ? "Kademeli Eğim Direnci (0x21)" : "Slope Resistance (0x21)",
    },
    { value: "raw", label: locale === "tr" ? "Ham 11-Byte DSP Hex" : "Raw 11-Byte DSP Hex" },
  ];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {sideLabel}
        </span>
        <GlassBadge tone={config.mode === "off" ? "neutral" : "local"}>
          {config.mode.toUpperCase()}
        </GlassBadge>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={selectId}
          className="block text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          {locale === "tr" ? "DSP Tetik Modu" : "DSP Trigger Effect"}
        </label>
        <select
          id={selectId}
          value={config.mode}
          onChange={(e) =>
            onChange(
              defaultTriggerConfigForMode(e.target.value as DualSenseAdaptiveTriggerConfig["mode"]),
            )
          }
          className="w-full rounded-xl border border-slate-300 dark:border-white/[0.13] bg-white dark:bg-[#0E121A]/90 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
        >
          {modeOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {config.mode === "feedback" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç Bölgesi (0–9)" : "Start Zone (0–9)"}
            value={config.startPosition}
            min={0}
            max={9}
            onChange={(v) => onChange({ ...config, startPosition: v })}
          />
          <RangeField
            label={locale === "tr" ? "Direnç Kuvveti (1–8)" : "Resistance Force (1–8)"}
            value={config.strength}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, strength: v })}
          />
        </div>
      )}

      {config.mode === "weapon" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç (2–7)" : "Start (2–7)"}
            value={config.startPosition}
            min={2}
            max={7}
            onChange={(v) =>
              onChange({
                ...config,
                startPosition: v,
                endPosition: Math.max(v + 1, config.endPosition),
              })
            }
          />
          <RangeField
            label={locale === "tr" ? "Bitiş (3–8)" : "End (3–8)"}
            value={config.endPosition}
            min={Math.min(8, config.startPosition + 1)}
            max={8}
            onChange={(v) => onChange({ ...config, endPosition: v })}
          />
          <RangeField
            label={locale === "tr" ? "Kırılma Gücü (1–8)" : "Force (1–8)"}
            value={config.strength}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, strength: v })}
          />
        </div>
      )}

      {config.mode === "vibration" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç (0–9)" : "Start (0–9)"}
            value={config.startPosition}
            min={0}
            max={9}
            onChange={(v) => onChange({ ...config, startPosition: v })}
          />
          <RangeField
            label={locale === "tr" ? "Genlik (1–8)" : "Amplitude (1–8)"}
            value={config.amplitude}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, amplitude: v })}
          />
          <RangeField
            label={locale === "tr" ? "Frekans (Hz)" : "Frequency (Hz)"}
            value={config.frequencyHz}
            min={1}
            max={120}
            onChange={(v) => onChange({ ...config, frequencyHz: v })}
          />
        </div>
      )}

      {config.mode === "bow" && (
        <div className="grid grid-cols-2 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç (0–7)" : "Start (0–7)"}
            value={config.startPosition}
            min={0}
            max={7}
            onChange={(v) =>
              onChange({
                ...config,
                startPosition: v,
                endPosition: Math.max(v + 1, config.endPosition),
              })
            }
          />
          <RangeField
            label={locale === "tr" ? "Bitiş (1–8)" : "End (1–8)"}
            value={config.endPosition}
            min={Math.min(8, config.startPosition + 1)}
            max={8}
            onChange={(v) => onChange({ ...config, endPosition: v })}
          />
          <RangeField
            label={locale === "tr" ? "Kuvvet (1–8)" : "Force (1–8)"}
            value={config.strength}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, strength: v })}
          />
          <RangeField
            label={locale === "tr" ? "Geri Tepme (1–8)" : "Snap Force (1–8)"}
            value={config.snapForce}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, snapForce: v })}
          />
        </div>
      )}

      {config.mode === "galloping" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç (0–8)" : "Start (0–8)"}
            value={config.startPosition}
            min={0}
            max={8}
            onChange={(v) =>
              onChange({
                ...config,
                startPosition: v,
                endPosition: Math.max(v + 1, config.endPosition),
              })
            }
          />
          <RangeField
            label={locale === "tr" ? "İlk Vuruş (0–6)" : "First Foot (0–6)"}
            value={config.firstFoot}
            min={0}
            max={6}
            onChange={(v) =>
              onChange({
                ...config,
                firstFoot: v,
                secondFoot: Math.max(v + 1, config.secondFoot),
              })
            }
          />
          <RangeField
            label={locale === "tr" ? "Frekans (Hz)" : "Frequency (Hz)"}
            value={config.frequencyHz}
            min={1}
            max={100}
            onChange={(v) => onChange({ ...config, frequencyHz: v })}
          />
        </div>
      )}

      {config.mode === "machine" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <RangeField
            label={locale === "tr" ? "Genlik A (0–7)" : "Amplitude A (0–7)"}
            value={config.strengthA}
            min={0}
            max={7}
            onChange={(v) => onChange({ ...config, strengthA: v })}
          />
          <RangeField
            label={locale === "tr" ? "Genlik B (0–7)" : "Amplitude B (0–7)"}
            value={config.strengthB}
            min={0}
            max={7}
            onChange={(v) => onChange({ ...config, strengthB: v })}
          />
          <RangeField
            label={locale === "tr" ? "Frekans (Hz)" : "Frequency (Hz)"}
            value={config.frequencyHz}
            min={1}
            max={120}
            onChange={(v) => onChange({ ...config, frequencyHz: v })}
          />
        </div>
      )}

      {config.mode === "slope_feedback" && (
        <div className="grid grid-cols-2 gap-3">
          <RangeField
            label={locale === "tr" ? "Başlangıç (0–8)" : "Start Zone (0–8)"}
            value={config.startPosition}
            min={0}
            max={8}
            onChange={(v) =>
              onChange({
                ...config,
                startPosition: v,
                endPosition: Math.max(v + 1, config.endPosition),
              })
            }
          />
          <RangeField
            label={locale === "tr" ? "Bitiş (1–9)" : "End Zone (1–9)"}
            value={config.endPosition}
            min={Math.min(9, config.startPosition + 1)}
            max={9}
            onChange={(v) => onChange({ ...config, endPosition: v })}
          />
          <RangeField
            label={locale === "tr" ? "Başlangıç Gücü (1–8)" : "Start Strength (1–8)"}
            value={config.startStrength}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, startStrength: v })}
          />
          <RangeField
            label={locale === "tr" ? "Bitiş Gücü (1–8)" : "End Strength (1–8)"}
            value={config.endStrength}
            min={1}
            max={8}
            onChange={(v) => onChange({ ...config, endStrength: v })}
          />
        </div>
      )}

      {config.mode === "raw" && (
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {locale === "tr" ? "Ham 11-Byte Hex (Boşluklu)" : "Raw 11-Byte Hex (Space-separated)"}
            <input
              type="text"
              value={config.rawHex}
              onChange={(e) => onChange({ mode: "raw", rawHex: e.target.value })}
              placeholder="21 0F 00 24 92 04 00 00 00 00 00"
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-white/[0.13] bg-white dark:bg-[#0E121A]/90 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>
      )}
    </div>
  );
}

function PolarCircularityPlot({
  title,
  stickX,
  stickY,
  stats,
}: {
  readonly title: string;
  readonly stickX: number;
  readonly stickY: number;
  readonly stats: PolarStats;
}) {
  const cx = 64;
  const cy = 64;
  const r = 46;
  const polygonPoints = stats.sectorMax
    .map((m, i) => {
      const ang = (i / CIRCULARITY_SECTORS) * 2 * Math.PI - Math.PI;
      const dist = (m > 0.05 ? m : 0.15) * r;
      return `${(cx + Math.cos(ang) * dist).toFixed(1)},${(cy + Math.sin(ang) * dist).toFixed(1)}`;
    })
    .join(" ");
  const driftPct = (Math.hypot(stickX, stickY) * 100).toFixed(1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-3 flex items-center gap-3">
      <svg
        viewBox="0 0 128 128"
        className="h-24 w-24 shrink-0"
        role="img"
        aria-label={`${title} circularity polar plot`}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="rgba(15,23,42,0.22)"
          stroke="rgba(148,163,184,0.45)"
          strokeDasharray="3 3"
          strokeWidth="1.5"
        />
        <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="rgba(148,163,184,0.25)" />
        <line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke="rgba(148,163,184,0.25)" />
        {stats.sampleCount > 0 && (
          <polygon
            points={polygonPoints}
            fill="rgba(255,81,0,0.18)"
            stroke="#FF5100"
            strokeWidth="1.8"
          />
        )}
        <circle cx={cx + stickX * r} cy={cy + stickY * r} r="4" fill="#38BDF8" />
      </svg>
      <div className="min-w-0 space-y-1 text-xs">
        <div className="font-semibold text-slate-900 dark:text-slate-100">{title}</div>
        <div className="font-mono text-slate-600 dark:text-slate-300">
          Avg Err: <strong>{stats.avgErrorPct}%</strong>
        </div>
        <div className="font-mono text-slate-600 dark:text-slate-300">
          Mag: {driftPct}% · n={stats.sampleCount}
        </div>
      </div>
    </div>
  );
}

export function DualSenseControlPanel({
  locale,
  transportMode,
  telemetry,
  identity,
  outputState,
  audioStatus,
  nvsUnlocked,
  isEdge = false,
  productId = 0x0ce6,
  polling = EMPTY_DUALSENSE_POLLING_SNAPSHOT,
  dynamicLightbarMode = "static",
  prismSyncEnabled = false,
  sceneShortcutsEnabled = true,
  btSlotAliases = {},
  audioToHapticsConfig = DEFAULT_AUDIO_TO_HAPTICS_CONFIG,
  audioBands = { bass: 0, mid: 0, treble: 0, rms: 0 },
  micLevel = 0,
  micActive = false,
  buttonStats: externalButtonStats,
  touchSnapshot: externalTouchSnapshot,
  onUpdateOutput,
  onPulseRumble,
  onReleaseLeds,
  onPowerOffBluetooth,
  onResetPolling,
  onResetButtonStats,
  onResetTouchpad,
  onChangeDynamicLightbarMode,
  onTogglePrismSync,
  onToggleSceneShortcuts,
  onChangeBtSlotAlias,
  onSelectAudioSink,
  onPulseVoiceCoil,
  onPlayHapticTexture,
  onStartAudioToHaptics,
  onUpdateAudioToHapticsConfig,
  onStopAudioToHaptics,
  onPlaySpeakerChime,
  onStartMicTest,
  onStopMicTest,
  onRecordAndPlayMic,
  onRefreshIdentity,
  onToggleNvsUnlock,
  onRunCalibration,
  edgeProfiles = [],
  onRefreshEdgeProfiles,
  onSaveEdgeProfile,
  onClearEdgeProfile,
}: DualSenseControlPanelProps) {
  const [activeTab, setActiveTab] = useState<DualSenseStudioTabId>("telemetry");
  const [rumbleTestL, setRumbleTestL] = useState(140);
  const [rumbleTestR, setRumbleTestR] = useState(140);
  const [voiceCoilFreqHz, setVoiceCoilFreqHz] = useState(135);
  const [micLoopback, setMicLoopback] = useState(false);
  const [confirmCalKind, setConfirmCalKind] = useState<"center" | "range" | null>(null);
  const [calStatusMsg, setCalStatusMsg] = useState<string | null>(null);
  const [leftPolar, setLeftPolar] = useState<PolarStats>(emptyPolarStats);
  const [rightPolar, setRightPolar] = useState<PolarStats>(emptyPolarStats);
  const [overlayCopied, setOverlayCopied] = useState(false);

  const buttonTrackerRef = useRef<DualSenseButtonMatrixTracker>(new DualSenseButtonMatrixTracker());
  const [localButtonStats, setLocalButtonStats] = useState<readonly DualSenseButtonStats[]>(() =>
    buttonTrackerRef.current.getSnapshot(isEdge),
  );
  const resolvedButtonStats = externalButtonStats ?? localButtonStats;

  const tabRefs = useRef<Partial<Record<DualSenseStudioTabId, HTMLButtonElement | null>>>({});
  const baseId = useId();
  const colorPickerId = useId();
  const audioRouteId = useId();
  const hapticsModeId = useId();
  const nvsCheckboxId = useId();
  const micLoopId = useId();
  const dynLightbarId = useId();

  useEffect(() => {
    if (!telemetry) {
      if (externalButtonStats === undefined) {
        setLocalButtonStats(buttonTrackerRef.current.getSnapshot(isEdge));
      }
      return;
    }
    setLeftPolar((p) => updatePolarStats(p, telemetry.leftStick.x, telemetry.leftStick.y));
    setRightPolar((p) => updatePolarStats(p, telemetry.rightStick.x, telemetry.rightStick.y));
    if (externalButtonStats === undefined) {
      setLocalButtonStats(buttonTrackerRef.current.ingest(telemetry, Date.now(), isEdge));
    }
  }, [telemetry, isEdge, externalButtonStats]);

  useEffect(() => {
    if (!confirmCalKind) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setConfirmCalKind(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmCalKind]);

  const authenticity = evaluateDualSenseAuthenticity(identity, transportMode);
  const fwCurrency = assessDualSenseFirmwareCurrency(identity?.firmware);
  const pidHex = `0x${productId.toString(16).toUpperCase().padStart(4, "0")}`;

  const tabs: readonly { readonly id: DualSenseStudioTabId; readonly label: string }[] = [
    { id: "telemetry", label: translate(locale, "web.dsTabTelemetry") },
    { id: "triggers", label: translate(locale, "web.dsTabTriggers") },
    { id: "lighting", label: translate(locale, "web.dsTabLighting") },
    { id: "audio", label: translate(locale, "web.dsTabAudio") },
    { id: "system", label: translate(locale, "web.dsTabSystem") },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;
    e.preventDefault();
    const target = tabs[nextIdx];
    if (target) {
      setActiveTab(target.id);
      tabRefs.current[target.id]?.focus();
    }
  };

  const lxOffset = (telemetry?.leftStick.x ?? 0) * 18;
  const lyOffset = (telemetry?.leftStick.y ?? 0) * 18;
  const rxOffset = (telemetry?.rightStick.x ?? 0) * 18;
  const ryOffset = (telemetry?.rightStick.y ?? 0) * 18;
  const tp0 = telemetry?.touchPoints[0];
  const tp1 = telemetry?.touchPoints[1];

  const macroControllerStage = (
    <div className="relative flex flex-col items-center justify-center w-full min-h-[360px] lg:min-h-[420px] gap-4 select-none">
      <div className="w-full max-w-[460px] px-2">
        <svg
          viewBox="0 0 440 260"
          className="w-full h-auto drop-shadow-[0_24px_42px_rgba(0,0,0,0.72)]"
          role="img"
          aria-label={
            locale === "tr"
              ? "DualSense canlı girdi görselleştiricisi"
              : "DualSense live input visualizer"
          }
        >
          <path
            d="M115 48 C155 42 285 42 325 48 C368 55 398 110 410 175 C418 220 392 246 364 244 C340 242 318 208 296 178 C275 154 165 154 144 178 C122 208 100 242 76 244 C48 246 22 220 30 175 C42 110 72 55 115 48 Z"
            fill="rgba(18,24,38,0.82)"
            stroke="rgba(148,163,184,0.42)"
            strokeWidth="2"
          />
          <rect
            x="150"
            y="52"
            width="140"
            height="68"
            rx="10"
            fill="rgba(8,11,17,0.9)"
            stroke={rgbToHex(outputState.lightbar)}
            strokeWidth="3"
          />
          {tp0?.active && (
            <circle
              cx={150 + (tp0.x / 1919) * 140}
              cy={52 + (tp0.y / 1079) * 68}
              r="5"
              fill="#FF5200"
            />
          )}
          {tp1?.active && (
            <circle
              cx={150 + (tp1.x / 1919) * 140}
              cy={52 + (tp1.y / 1079) * 68}
              r="5"
              fill="#38BDF8"
            />
          )}
          <rect
            x="76"
            y="34"
            width="54"
            height="12"
            rx="5"
            fill={telemetry?.buttons.l1 ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <rect
            x="310"
            y="34"
            width="54"
            height="12"
            rx="5"
            fill={telemetry?.buttons.r1 ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <circle
            cx="102"
            cy="96"
            r="6"
            fill={telemetry?.dpad.includes("n") ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <circle
            cx="102"
            cy="128"
            r="6"
            fill={telemetry?.dpad.includes("s") ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <circle
            cx="86"
            cy="112"
            r="6"
            fill={telemetry?.dpad.includes("w") ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <circle
            cx="118"
            cy="112"
            r="6"
            fill={telemetry?.dpad.includes("e") ? "#FF5200" : "rgba(148,163,184,0.35)"}
          />
          <circle
            cx="338"
            cy="94"
            r="8"
            fill={telemetry?.buttons.triangle ? "#34D399" : "rgba(148,163,184,0.3)"}
          />
          <circle
            cx="358"
            cy="112"
            r="8"
            fill={telemetry?.buttons.circle ? "#FB7185" : "rgba(148,163,184,0.3)"}
          />
          <circle
            cx="338"
            cy="130"
            r="8"
            fill={telemetry?.buttons.cross ? "#60A5FA" : "rgba(148,163,184,0.3)"}
          />
          <circle
            cx="318"
            cy="112"
            r="8"
            fill={telemetry?.buttons.square ? "#F472B6" : "rgba(148,163,184,0.3)"}
          />
          <circle
            cx="166"
            cy="158"
            r="24"
            fill="rgba(15,23,42,0.55)"
            stroke="rgba(148,163,184,0.5)"
            strokeWidth="2"
          />
          <circle
            cx={166 + lxOffset}
            cy={158 + lyOffset}
            r="11"
            fill={telemetry?.buttons.l3 ? "#FF5200" : "#E2E8F0"}
          />
          <circle
            cx="274"
            cy="158"
            r="24"
            fill="rgba(15,23,42,0.55)"
            stroke="rgba(148,163,184,0.5)"
            strokeWidth="2"
          />
          <circle
            cx={274 + rxOffset}
            cy={158 + ryOffset}
            r="11"
            fill={telemetry?.buttons.r3 ? "#FF5200" : "#E2E8F0"}
          />
          <circle
            cx="220"
            cy="152"
            r="8"
            fill={telemetry?.buttons.ps ? "#6C63FF" : "rgba(148,163,184,0.4)"}
          />
          <rect
            x="210"
            y="168"
            width="20"
            height="6"
            rx="3"
            fill={
              telemetry?.buttons.mute || telemetry?.micMutedHw ? "#FF5200" : "rgba(148,163,184,0.4)"
            }
          />
        </svg>
      </div>

      <div className="w-full max-w-[380px] grid grid-cols-2 gap-3 px-2 z-10">
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white/80 dark:bg-[#0E121A]/80 backdrop-blur-md p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="font-medium text-slate-600 dark:text-slate-300">L2 Analog</span>
            <span className="font-mono text-slate-900 dark:text-slate-100">
              {telemetry?.l2Analog ?? 0} / 255
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#6C63FF] transition-all"
              style={{ width: `${((telemetry?.l2Analog ?? 0) / 255) * 100}%` }}
            />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white/80 dark:bg-[#0E121A]/80 backdrop-blur-md p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="font-medium text-slate-600 dark:text-slate-300">R2 Analog</span>
            <span className="font-mono text-slate-900 dark:text-slate-100">
              {telemetry?.r2Analog ?? 0} / 255
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#FF5200] transition-all"
              style={{ width: `${((telemetry?.r2Analog ?? 0) / 255) * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 pb-16">
      {/* Spatial HUD Top Tab Row + Compact Telemetry & Verification Pills */}
      <section aria-label="PlayStation DualSense Studio Bar" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Headless ARIA TabList — WWDC25 Monochromatic Liquid Glass Pill Bar */}
          <div
            role="tablist"
            aria-label={locale === "tr" ? "DualSense Kontrol Sekmeleri" : "DualSense Control Tabs"}
            className="webgg-glass-pill webgg-top-tab-capsule inline-flex flex-wrap items-center gap-0.5 p-1"
          >
            {tabs.map((tab, idx) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`${baseId}-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel-${tab.id}`}
                  data-active={selected ? "true" : "false"}
                  tabIndex={selected ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => setActiveTab(tab.id)}
                  className="webgg-top-tab whitespace-nowrap cursor-pointer"
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <GlassBadge tone={transportMode === "usb" ? "ok" : "local"}>
              {transportMode === "usb"
                ? translate(locale, "web.dsBadgeUsb")
                : translate(locale, "web.dsBadgeBt")}
            </GlassBadge>
            {isEdge && <GlassBadge tone="local">Edge · 0x0DF2</GlassBadge>}
            {identity?.firmware && (
              <GlassBadge tone="neutral">{identity.firmware.bdmRevision}</GlassBadge>
            )}
            {fwCurrency.status === "up_to_date" ? (
              <GlassBadge tone="ok">FW {fwCurrency.currentHex}</GlassBadge>
            ) : fwCurrency.status === "update_available" ? (
              <GlassBadge tone="warn">FW {fwCurrency.currentHex}</GlassBadge>
            ) : null}
            <GlassBadge
              tone={
                authenticity.status === "verified_authentic"
                  ? "ok"
                  : authenticity.status === "partial_bt"
                    ? "local"
                    : "warn"
              }
            >
              {authenticity.status === "verified_authentic"
                ? locale === "tr"
                  ? "Orijinal Sony ✓"
                  : "Verified Sony ✓"
                : authenticity.status === "partial_bt"
                  ? "BT Verified"
                  : "Check ID"}
            </GlassBadge>
            {telemetry?.crcValid === true && <GlassBadge tone="ok">0x31 CRC OK</GlassBadge>}
            {telemetry?.crcValid === false && (
              <GlassBadge tone="danger">0x31 CRC Mismatch</GlassBadge>
            )}
          </div>
        </div>

        {/* Spatial HUD Secondary Context Capsule */}
        <SecondaryContextCapsule
          leftBadge={
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-white/12 bg-white/75 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-900 dark:text-slate-100">
              {transportMode === "usb" ? (
                <Usb className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              ) : (
                <Bluetooth className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              )}
              <h2 className="text-[11px] font-bold tracking-tight truncate">
                {isEdge
                  ? "PlayStation DualSense Edge Wireless Controller"
                  : "PlayStation DualSense Wireless Controller"}
              </h2>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                VID 0x054C · PID {pidHex}
              </span>
            </div>
          }
          centerPills={
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
              {telemetry && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2 py-0.5 font-mono">
                  {locale === "tr" ? "Pil" : "Battery"}: {telemetry.batteryPercent}% (
                  {telemetry.chargingState})
                </span>
              )}
              {identity?.color && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2 py-0.5">
                  {identity.color.name}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2 py-0.5 font-mono text-[10px]">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/30"
                  style={{ backgroundColor: rgbToHex(outputState.lightbar) }}
                  aria-hidden="true"
                />
                <span>
                  L2 {outputState.leftTrigger.mode.toUpperCase()} · R2{" "}
                  {outputState.rightTrigger.mode.toUpperCase()}
                </span>
              </span>
            </div>
          }
          rightAction={
            <button
              type="button"
              onClick={() => {
                const isPreview =
                  new URLSearchParams(window.location.search).get("preview") === "ui";
                const url = `${window.location.origin}/?overlay=dualsense&bg=transparent${isPreview ? "&preview=ui" : ""}`;
                void navigator.clipboard?.writeText(url).catch(() => undefined);
                setOverlayCopied(true);
                setTimeout(() => setOverlayCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white/90 dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-900 dark:text-white hover:bg-white dark:hover:bg-white/15 transition cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              {overlayCopied
                ? locale === "tr"
                  ? "OBS URL Kopyalandı"
                  : "OBS URL Copied"
                : "OBS Overlay"}
            </button>
          }
        />
      </section>

      {/* TAB 1: TELEMETRY — Spatial HUD 3-Column Stage + Full-Width Polling & Chatter Matrix */}
      {activeTab === "telemetry" && (
        <div
          id={`${baseId}-panel-telemetry`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-telemetry`}
          className="space-y-4"
        >
          <SpatialHardwareStage
            ambientRgb={`${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b}`}
            leaders={<SpatialLeaderOverlay variant="controller" />}
            centerStage={macroControllerStage}
            leftColumn={
              <>
                <Imu3DCubeCard locale={locale} telemetry={telemetry} identity={identity} />
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Gamepad2 className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsTabTelemetry")}
                    subtitle={
                      telemetry?.minimalReportOnly
                        ? locale === "tr"
                          ? "Temel 9B Mod (Feature 0x05 okununca 77B açılır)"
                          : "Minimal 9B Report (Read Feature 0x05 unlocks 77B)"
                        : transportMode === "bluetooth"
                          ? "77B CRC-32 (0x31)"
                          : "64B USB 1 kHz (0x01)"
                    }
                  />
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <MetricTile
                      label={locale === "tr" ? "Sol Çubuk (LX, LY)" : "Left Stick (LX, LY)"}
                      value={`${telemetry?.leftStick.rawX ?? 128}, ${telemetry?.leftStick.rawY ?? 128}`}
                    />
                    <MetricTile
                      label={locale === "tr" ? "Sağ Çubuk (RX, RY)" : "Right Stick (RX, RY)"}
                      value={`${telemetry?.rightStick.rawX ?? 128}, ${telemetry?.rightStick.rawY ?? 128}`}
                    />
                    <MetricTile
                      label="Touchpad FP0 / Click"
                      value={
                        tp0?.active
                          ? `${tp0.x}, ${tp0.y} ${telemetry?.buttons.touchpad ? "(CLICK)" : ""}`
                          : telemetry?.buttons.touchpad
                            ? "CLICK"
                            : "Idle"
                      }
                    />
                    <MetricTile
                      label={locale === "tr" ? "Ses Jakı / Mic" : "3.5mm Jack / Mic"}
                      value={
                        telemetry
                          ? `${telemetry.headphonesConnected ? "HP On" : "HP Off"} · ${telemetry.micMutedHw ? "Muted" : "Live"}`
                          : "—"
                      }
                    />
                  </div>
                </div>
              </>
            }
            rightColumn={
              <>
                <TouchpadMultiTouchCard
                  locale={locale}
                  telemetry={telemetry}
                  {...(externalTouchSnapshot !== undefined
                    ? { snapshot: externalTouchSnapshot }
                    : {})}
                  {...(onResetTouchpad ? { onReset: onResetTouchpad } : {})}
                />
                <div className={`space-y-2 ${OPAQUE_CARD_CLASS}`}>
                  <details className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {translate(locale, "web.dsConflictTitle")}
                    </summary>
                    <p className="mt-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                      {translate(locale, "web.dsConflictBody")}
                    </p>
                  </details>
                </div>
              </>
            }
          />

          <div className="space-y-4">
            <PollingBenchmarkCard
              locale={locale}
              polling={polling}
              onReset={() => onResetPolling?.()}
            />
            <ButtonMatrixChatterCard
              locale={locale}
              telemetry={telemetry}
              isEdge={isEdge}
              stats={resolvedButtonStats}
              onReset={() => {
                onResetButtonStats?.();
                buttonTrackerRef.current.reset();
                setLocalButtonStats(buttonTrackerRef.current.getSnapshot(isEdge));
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 2: ADAPTIVE TRIGGERS — Spatial HUD 3-Column Stage + Trigger Force Curve */}
      {activeTab === "triggers" && (
        <div
          id={`${baseId}-panel-triggers`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-triggers`}
          className="space-y-4"
        >
          <SpatialHardwareStage
            ambientRgb={`${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b}`}
            leaders={<SpatialLeaderOverlay variant="controller" />}
            centerStage={macroControllerStage}
            leftColumn={
              <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                <SectionTitle
                  icon={<Zap className="h-4 w-4" aria-hidden="true" />}
                  title={translate(locale, "web.dsTriggerLeft")}
                />
                <TriggerSideEditor
                  locale={locale}
                  sideLabel={translate(locale, "web.dsTriggerLeft")}
                  config={outputState.leftTrigger}
                  onChange={(leftTrigger) => onUpdateOutput({ leftTrigger })}
                />
              </div>
            }
            rightColumn={
              <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                <SectionTitle
                  icon={<Zap className="h-4 w-4" aria-hidden="true" />}
                  title={translate(locale, "web.dsTriggerRight")}
                />
                <TriggerSideEditor
                  locale={locale}
                  sideLabel={translate(locale, "web.dsTriggerRight")}
                  config={outputState.rightTrigger}
                  onChange={(rightTrigger) => onUpdateOutput({ rightTrigger })}
                />
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOutput({
                        leftTrigger: { mode: "off" },
                        rightTrigger: { mode: "off" },
                      })
                    }
                    className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {locale === "tr" ? "Hepsini Sıfırla (0x05)" : "Reset Both (0x05)"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOutput({
                        leftTrigger: {
                          mode: "bow",
                          startPosition: 1,
                          endPosition: 7,
                          strength: 5,
                          snapForce: 7,
                        },
                        rightTrigger: {
                          mode: "weapon",
                          startPosition: 2,
                          endPosition: 6,
                          strength: 8,
                        },
                      })
                    }
                    className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {locale === "tr" ? "FPS Yay + Silah" : "FPS Bow + Weapon"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOutput({
                        leftTrigger: { mode: "feedback", startPosition: 2, strength: 6 },
                        rightTrigger: {
                          mode: "vibration",
                          startPosition: 3,
                          amplitude: 6,
                          frequencyHz: 45,
                        },
                      })
                    }
                    className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {locale === "tr" ? "Yarış Pedalı" : "Racing Pedal"}
                  </button>
                </div>
              </div>
            }
          />

          <DualSenseTriggerCurveCard
            locale={locale}
            leftTrigger={outputState.leftTrigger}
            rightTrigger={outputState.rightTrigger}
            telemetry={telemetry}
            onApplyPreset={(leftTrigger, rightTrigger) =>
              onUpdateOutput({ leftTrigger, rightTrigger })
            }
          />
        </div>
      )}

      {/* TAB 3: LIGHTING & RUMBLE — Spatial HUD 3-Column Stage */}
      {activeTab === "lighting" && (
        <div
          id={`${baseId}-panel-lighting`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-lighting`}
        >
          <SpatialHardwareStage
            ambientRgb={`${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b}`}
            leaders={<SpatialLeaderOverlay variant="controller" />}
            centerStage={macroControllerStage}
            leftColumn={
              <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                <SectionTitle
                  icon={<Palette className="h-4 w-4" aria-hidden="true" />}
                  title={translate(locale, "web.dsLightbarColor")}
                  actions={
                    onReleaseLeds && (
                      <button
                        type="button"
                        onClick={onReleaseLeds}
                        className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        {translate(locale, "web.dsReleaseLeds")}
                      </button>
                    )
                  }
                />
                <div className="flex flex-wrap gap-2">
                  {LIGHTBAR_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => onUpdateOutput({ lightbar: sw.color })}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100"
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/30"
                        style={{ backgroundColor: rgbToHex(sw.color) }}
                        aria-hidden="true"
                      />
                      {sw.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor={colorPickerId}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    {locale === "tr" ? "Özel RGB Renk" : "Custom RGB Hex"}
                  </label>
                  <input
                    id={colorPickerId}
                    type="color"
                    value={rgbToHex(outputState.lightbar)}
                    onChange={(e) => onUpdateOutput({ lightbar: hexToRgb(e.target.value) })}
                    className="h-9 w-16 rounded border border-slate-300 dark:border-white/15 bg-transparent cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {locale === "tr" ? "Lightbar Parlaklığı" : "Lightbar Brightness"}
                  </span>
                  <div className="flex gap-2">
                    {([0, 1, 2] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onUpdateOutput({ lightbarBrightness: lvl })}
                        className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                          outputState.lightbarBrightness === lvl
                            ? "border-[#FF5100] bg-[#FF5100] text-white"
                            : "border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {lvl === 0 ? "High" : lvl === 1 ? "Mid" : "Low"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {translate(locale, "web.dsPlayerLeds")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["P1", DUALSENSE_PLAYER_LED_PATTERNS.p1],
                        ["P2", DUALSENSE_PLAYER_LED_PATTERNS.p2],
                        ["P3", DUALSENSE_PLAYER_LED_PATTERNS.p3],
                        ["P4", DUALSENSE_PLAYER_LED_PATTERNS.p4],
                        ["ALL", DUALSENSE_PLAYER_LED_PATTERNS.all],
                        ["OFF", DUALSENSE_PLAYER_LED_PATTERNS.off],
                      ] as const
                    ).map(([label, pattern]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => onUpdateOutput({ playerLeds: pattern })}
                        className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                          outputState.playerLeds === pattern
                            ? "border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                            : "border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {translate(locale, "web.dsMuteLedMode")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      ["off", "solid", "pulse"] as const satisfies readonly DualSenseMuteLedMode[]
                    ).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateOutput({ muteLed: mode })}
                        className={`rounded-lg border px-3 py-1 text-xs font-medium capitalize ${
                          outputState.muteLed === mode
                            ? "border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                            : "border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/10">
                  <label
                    htmlFor={dynLightbarId}
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {translate(locale, "web.dsDynamicLightbar")}
                  </label>
                  <select
                    id={dynLightbarId}
                    value={dynamicLightbarMode}
                    onChange={(e) =>
                      onChangeDynamicLightbarMode?.(e.target.value as DualSenseDynamicLightbarMode)
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.13] bg-white dark:bg-[#0E121A]/90 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="static">
                      {locale === "tr" ? "Sabit Renk" : "Static Color"}
                    </option>
                    <option value="battery">
                      {locale === "tr" ? "Pil & Şarj Durumu" : "Battery & Charging State"}
                    </option>
                    <option value="audio_reactive">
                      {locale === "tr"
                        ? "Audio-Reactive (Ses Spektrumu)"
                        : "Audio-Reactive Spectrum"}
                    </option>
                    <option value="trigger_reactive">
                      {locale === "tr" ? "Tetik (L2/R2) Tepkili" : "Trigger (L2/R2) Reactive"}
                    </option>
                    <option value="rainbow_prism">
                      {locale === "tr" ? "Prism Gökkuşağı Döngüsü" : "Rainbow Prism Cycle"}
                    </option>
                  </select>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                    <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prismSyncEnabled}
                        onChange={(e) => onTogglePrismSync?.(e.target.checked)}
                        className="accent-[#FF5100]"
                      />
                      {locale === "tr"
                        ? "SteelSeries PrismSync ile Eşitle"
                        : "Sync with SteelSeries PrismSync"}
                    </label>
                    <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sceneShortcutsEnabled}
                        onChange={(e) => onToggleSceneShortcuts?.(e.target.checked)}
                        className="accent-[#FF5100]"
                      />
                      {locale === "tr"
                        ? "Create + D-Pad Sahne Kısayolu"
                        : "Create + D-Pad Scene Shortcut"}
                    </label>
                  </div>
                </div>
              </div>
            }
            rightColumn={
              <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                <SectionTitle
                  icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                  title={translate(locale, "web.dsRumbleTest")}
                />
                <RangeField
                  label={locale === "tr" ? "Sol Motor (Düşük Frekans)" : "Left Motor (Low Freq)"}
                  value={rumbleTestL}
                  min={0}
                  max={255}
                  onChange={setRumbleTestL}
                />
                <RangeField
                  label={locale === "tr" ? "Sağ Motor (Yüksek Frekans)" : "Right Motor (High Freq)"}
                  value={rumbleTestR}
                  min={0}
                  max={255}
                  onChange={setRumbleTestR}
                />
                <RangeField
                  label={locale === "tr" ? "Titreşim Zayıflatma (0–7)" : "Rumble Attenuation (0–7)"}
                  value={outputState.rumbleAttenuation}
                  min={0}
                  max={7}
                  onChange={(rumbleAttenuation) => onUpdateOutput({ rumbleAttenuation })}
                />
                <RangeField
                  label={locale === "tr" ? "Tetik Zayıflatma (0–7)" : "Trigger Attenuation (0–7)"}
                  value={outputState.triggerAttenuation}
                  min={0}
                  max={7}
                  onChange={(triggerAttenuation) => onUpdateOutput({ triggerAttenuation })}
                />
                <div className="space-y-1.5">
                  <label
                    htmlFor={hapticsModeId}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    {locale === "tr" ? "Haptik Sürüş Modu" : "Haptic Actuator Mode"}
                  </label>
                  <select
                    id={hapticsModeId}
                    value={outputState.hapticsMode}
                    onChange={(e) =>
                      onUpdateOutput({ hapticsMode: e.target.value as DualSenseHapticsMode })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.13] bg-white dark:bg-[#0E121A]/90 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="auto">Auto (HD Voice-Coil idle + Rumble pulse)</option>
                    <option value="audio_voice_coil">USB 4-Ch HD Voice-Coil Priority</option>
                    <option value="rumble">Classic Dual-Motor Rumble Emulation</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onPulseRumble(rumbleTestL, rumbleTestR)}
                    className="rounded-xl bg-[#FF5100] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    {locale === "tr" ? "1 sn Titreşim Testi Gönder" : "Send 1s Rumble Pulse"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateOutput({ rumbleLeft: 0, rumbleRight: 0 })}
                    className="rounded-xl border border-slate-300 dark:border-white/15 px-4 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {locale === "tr" ? "Durdur" : "Stop Motors"}
                  </button>
                </div>
              </div>
            }
          />
        </div>
      )}

      {/* TAB 4: HD HAPTICS & AUDIO — Spatial HUD 3-Column Stage */}
      {activeTab === "audio" && (
        <div id={`${baseId}-panel-audio`} role="tabpanel" aria-labelledby={`${baseId}-tab-audio`}>
          <SpatialHardwareStage
            ambientRgb={`${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b}`}
            leaders={<SpatialLeaderOverlay variant="controller" />}
            centerStage={macroControllerStage}
            leftColumn={
              <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                <SectionTitle
                  icon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
                  title={
                    locale === "tr" ? "Donanım Ses & Yönlendirme" : "Hardware Volume & Routing"
                  }
                />
                <RangeField
                  label={locale === "tr" ? "Kulaklık Seviyesi (0–127)" : "Headphone Volume (0–127)"}
                  value={outputState.headphoneVolume}
                  min={0}
                  max={127}
                  onChange={(headphoneVolume) => onUpdateOutput({ headphoneVolume })}
                />
                <RangeField
                  label={locale === "tr" ? "Dahili Hoparlör (0–100)" : "Built-in Speaker (0–100)"}
                  value={outputState.speakerVolume}
                  min={0}
                  max={100}
                  onChange={(speakerVolume) => onUpdateOutput({ speakerVolume })}
                />
                <RangeField
                  label={
                    locale === "tr" ? "Hoparlör Ön Kazancı (0–7)" : "Speaker Preamp Gain (0–7)"
                  }
                  value={outputState.speakerPreampGain}
                  min={0}
                  max={7}
                  onChange={(speakerPreampGain) => onUpdateOutput({ speakerPreampGain })}
                />
                <RangeField
                  label={locale === "tr" ? "Mikrofon Kazancı (0–64)" : "Mic Gain (0–64)"}
                  value={outputState.micVolume}
                  min={0}
                  max={64}
                  onChange={(micVolume) => onUpdateOutput({ micVolume })}
                />
                <div className="space-y-1.5">
                  <label
                    htmlFor={audioRouteId}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    {locale === "tr" ? "Çıkış Yolu" : "Audio Output Route"}
                  </label>
                  <select
                    id={audioRouteId}
                    value={outputState.audioRoute}
                    onChange={(e) =>
                      onUpdateOutput({ audioRoute: e.target.value as DualSenseAudioRoute })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.13] bg-white dark:bg-[#0E121A]/90 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="headphone">Headphone Stereo</option>
                    <option value="headphone_mono">Headphone Mono</option>
                    <option value="split_hp_spk">Split L-HP / R-Speaker</option>
                    <option value="speaker_only">Built-in Speaker</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outputState.muteMicInput}
                      onChange={(e) => onUpdateOutput({ muteMicInput: e.target.checked })}
                      className="accent-[#FF5100]"
                    />
                    Mute Mic
                  </label>
                  <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outputState.muteSpeaker}
                      onChange={(e) => onUpdateOutput({ muteSpeaker: e.target.checked })}
                      className="accent-[#FF5100]"
                    />
                    Mute Speaker
                  </label>
                  <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outputState.muteHeadphone}
                      onChange={(e) => onUpdateOutput({ muteHeadphone: e.target.checked })}
                      className="accent-[#FF5100]"
                    />
                    Mute Headphones
                  </label>
                  <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outputState.hapticLowPassFilter}
                      onChange={(e) => onUpdateOutput({ hapticLowPassFilter: e.target.checked })}
                      className="accent-[#FF5100]"
                    />
                    Haptic Low-Pass Filter
                  </label>
                </div>
              </div>
            }
            rightColumn={
              <>
                <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Speaker className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsAudioHapticsTitle")}
                    subtitle={audioStatus.activeSinkLabel ?? undefined}
                  />
                  {transportMode === "bluetooth" ? (
                    <div
                      role="note"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed"
                    >
                      {translate(locale, "web.dsAudioBtFallback")}
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {translate(locale, "web.dsAudioHapticsDesc")}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!audioStatus.sinkSelectionSupported}
                          onClick={onSelectAudioSink}
                          className="rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 disabled:opacity-40"
                        >
                          {locale === "tr"
                            ? "DualSense Ses Aygıtı Seç"
                            : "Select DualSense Audio Sink"}
                        </button>
                        <button
                          type="button"
                          onClick={onPlaySpeakerChime}
                          className="rounded-xl border border-slate-300 dark:border-white/15 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
                        >
                          {locale === "tr" ? "Hoparlör Sesi (Ch 0–1)" : "Speaker Chime (Ch 0–1)"}
                        </button>
                      </div>
                      <RangeField
                        label={
                          locale === "tr"
                            ? "Voice-Coil Taşıyıcı Frekansı"
                            : "Voice-Coil Carrier Frequency"
                        }
                        value={voiceCoilFreqHz}
                        min={25}
                        max={300}
                        suffix=" Hz"
                        onChange={setVoiceCoilFreqHz}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onPulseVoiceCoil("left", voiceCoilFreqHz)}
                          className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white"
                        >
                          {locale === "tr" ? "Sol Voice-Coil (Ch 2)" : "Left Voice-Coil (Ch 2)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPulseVoiceCoil("right", voiceCoilFreqHz)}
                          className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white"
                        >
                          {locale === "tr" ? "Sağ Voice-Coil (Ch 3)" : "Right Voice-Coil (Ch 3)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPulseVoiceCoil("both", voiceCoilFreqHz)}
                          className="rounded-xl bg-[#FF5100] px-3 py-2 text-xs font-semibold text-white"
                        >
                          {locale === "tr" ? "Çift HD Darbe" : "Dual HD Pulse"}
                        </button>
                      </div>
                      {onPlayHapticTexture && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {(["heartbeat", "recoil", "engine", "rain", "sweep"] as const).map(
                            (tex) => (
                              <button
                                key={tex}
                                type="button"
                                onClick={() => onPlayHapticTexture(tex, voiceCoilFreqHz)}
                                className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium capitalize text-slate-800 dark:text-slate-200 hover:border-[#FF5100]"
                              >
                                {tex}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Live Audio-to-Haptics (System / Tab Audio -> Ch 2-3) */}
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Waves className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsAudioToHapticsTitle")}
                    actions={
                      <GlassBadge tone={audioStatus.audioToHapticsActive ? "ok" : "neutral"}>
                        {audioStatus.audioToHapticsActive ? "Streaming Ch 2–3" : "Idle"}
                      </GlassBadge>
                    }
                  />
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {locale === "tr"
                      ? "Tarayıcı sekmesi veya sistem sesini düşük geçiren filtreyle USB Ch 2–3 voice-coil aktüatörlerine basar (Windows Quadraphonic 4-kanal gerektirir)."
                      : "Captures tab/system audio via getDisplayMedia and routes low-pass bass/haptics into USB Ch 2–3 voice coils (set Windows sound speaker setup to Quadraphonic)."}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <RangeField
                      label={locale === "tr" ? "LPF Kesim" : "Cutoff Hz"}
                      value={audioToHapticsConfig.cutoffHz}
                      min={80}
                      max={500}
                      suffix=" Hz"
                      onChange={(cutoffHz) => onUpdateAudioToHapticsConfig?.({ cutoffHz })}
                    />
                    <RangeField
                      label={locale === "tr" ? "Bas Artışı" : "Bass Boost"}
                      value={audioToHapticsConfig.bassBoostDb}
                      min={0}
                      max={14}
                      suffix=" dB"
                      onChange={(bassBoostDb) => onUpdateAudioToHapticsConfig?.({ bassBoostDb })}
                    />
                    <RangeField
                      label={locale === "tr" ? "Kazanç (%)" : "Gain (%)"}
                      value={Math.round(audioToHapticsConfig.gain * 100)}
                      min={20}
                      max={300}
                      suffix="%"
                      onChange={(pct) => onUpdateAudioToHapticsConfig?.({ gain: pct / 100 })}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                    <div className="rounded-lg border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-2">
                      Bass: {Math.round(audioBands.bass * 100)}%
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-2">
                      Mid: {Math.round(audioBands.mid * 100)}%
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-2">
                      Treble: {Math.round(audioBands.treble * 100)}%
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={audioToHapticsConfig.stereoSplit}
                          onChange={(e) =>
                            onUpdateAudioToHapticsConfig?.({ stereoSplit: e.target.checked })
                          }
                          className="accent-[#FF5100]"
                        />
                        {locale === "tr"
                          ? "Stereo Split (Ch 2 / Ch 3)"
                          : "Stereo Split (Ch 2 / Ch 3)"}
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={audioToHapticsConfig.monitorSpeakers}
                          onChange={(e) =>
                            onUpdateAudioToHapticsConfig?.({ monitorSpeakers: e.target.checked })
                          }
                          className="accent-[#FF5100]"
                        />
                        {locale === "tr" ? "Ch 0–1 Hoparlörde Monitörle" : "Monitor on Ch 0–1"}
                      </label>
                    </div>
                    {audioStatus.audioToHapticsActive ? (
                      <button
                        type="button"
                        onClick={() => onStopAudioToHaptics?.()}
                        className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {locale === "tr" ? "Audio-to-Haptics Durdur" : "Stop Audio-to-Haptics"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          !audioStatus.audioToHapticsSupported || transportMode === "bluetooth"
                        }
                        onClick={() => onStartAudioToHaptics?.()}
                        className="rounded-xl bg-[#FF5100] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        {locale === "tr"
                          ? "Sekme / Sistem Sesi Yakala"
                          : "Capture Tab / System Audio"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Opt-in DualSense Microphone VU Test */}
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Mic className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsMicTestTitle")}
                    actions={
                      <GlassBadge
                        tone={
                          audioStatus.micRecording
                            ? "warn"
                            : audioStatus.micPlaying || micActive
                              ? "ok"
                              : "neutral"
                        }
                      >
                        {audioStatus.micRecording
                          ? locale === "tr"
                            ? "Kaydediliyor..."
                            : "Recording..."
                          : audioStatus.micPlaying
                            ? locale === "tr"
                              ? "Oynatılıyor..."
                              : "Playing..."
                            : micActive
                              ? `${micLevel}%`
                              : "Idle"}
                      </GlassBadge>
                    }
                  />
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${micActive ? micLevel : 0}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={micLoopId}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        id={micLoopId}
                        type="checkbox"
                        checked={micLoopback}
                        onChange={(e) => setMicLoopback(e.target.checked)}
                        className="accent-[#FF5100]"
                      />
                      {translate(locale, "web.dsMicLoopback")}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {onRecordAndPlayMic && (
                        <button
                          type="button"
                          disabled={
                            !audioStatus.micSupported ||
                            audioStatus.micRecording ||
                            audioStatus.micPlaying
                          }
                          onClick={() => onRecordAndPlayMic()}
                          className="rounded-xl border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 disabled:opacity-40"
                        >
                          {audioStatus.micRecording
                            ? locale === "tr"
                              ? "Kaydediliyor..."
                              : "Recording..."
                            : audioStatus.micPlaying
                              ? locale === "tr"
                                ? "Oynatılıyor..."
                                : "Playing..."
                              : locale === "tr"
                                ? "3 sn Kaydet & Dinle"
                                : "Record 3s & Playback"}
                        </button>
                      )}
                      {micActive ? (
                        <button
                          type="button"
                          onClick={onStopMicTest}
                          className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          {translate(locale, "web.dsMicStop")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!audioStatus.micSupported || !onStartMicTest}
                          onClick={() => onStartMicTest?.(micLoopback)}
                          className="rounded-xl border border-slate-300 dark:border-white/15 px-3.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-40"
                        >
                          {translate(locale, "web.dsMicStart")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            }
          />
        </div>
      )}

      {/* TAB 5: SYSTEM, 4-SLOT BT & NVS — Spatial HUD 3-Column Stage */}
      {activeTab === "system" && (
        <div
          id={`${baseId}-panel-system`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-system`}
          className="space-y-4"
        >
          <SpatialHardwareStage
            ambientRgb={`${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b}`}
            leaders={<SpatialLeaderOverlay variant="controller" />}
            centerStage={macroControllerStage}
            leftColumn={
              <>
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Compass className="h-4 w-4" aria-hidden="true" />}
                    title={
                      locale === "tr" ? "Sistem Kimliği (0x20 / 0x09 / 0x05)" : "Hardware Identity"
                    }
                    actions={
                      transportMode === "bluetooth" &&
                      onPowerOffBluetooth && (
                        <button
                          type="button"
                          onClick={onPowerOffBluetooth}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-700 dark:text-red-300"
                        >
                          <Power className="h-3 w-3" aria-hidden="true" />
                          {translate(locale, "web.dsBtPowerOff")}
                        </button>
                      )
                    }
                  />
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <MetricTile
                      label="Board / BDM"
                      value={identity?.firmware?.bdmRevision ?? "—"}
                    />
                    <MetricTile
                      label="Main FW"
                      value={identity?.firmware?.mainFwVersionHex ?? "—"}
                    />
                    <MetricTile
                      label="Update Version"
                      value={identity?.firmware?.updateVersionHex ?? "—"}
                    />
                    <MetricTile
                      label="Build Date"
                      value={
                        identity?.firmware
                          ? `${identity.firmware.buildDate} ${identity.firmware.buildTime}`
                          : "—"
                      }
                    />
                    <MetricTile
                      label="Controller MAC"
                      value={identity?.bluetooth?.controllerMac ?? "—"}
                    />
                    <MetricTile
                      label="Serial / Color"
                      value={
                        identity?.serialNumber
                          ? `${identity.serialNumber} (${identity.color?.name ?? identity.color?.code ?? "?"})`
                          : "—"
                      }
                    />
                    <MetricTile
                      label="Battery Voltage"
                      value={identity?.batteryMillivolts ? `${identity.batteryMillivolts} mV` : "—"}
                    />
                    <MetricTile
                      label="IMU Calibration"
                      value={identity?.calibration?.valid ? "Valid (0x05)" : "Unavailable"}
                    />
                  </div>
                </div>

                {/* Authenticity & Firmware Currency */}
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsAuthenticityTitle")}
                    actions={
                      <GlassBadge
                        tone={
                          authenticity.status === "verified_authentic"
                            ? "ok"
                            : authenticity.status === "partial_bt"
                              ? "local"
                              : "warn"
                        }
                      >
                        {authenticity.score}%
                      </GlassBadge>
                    }
                  />
                  <div className="space-y-1.5 text-xs">
                    {authenticity.checks.map((c) => (
                      <div
                        key={c.label}
                        className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] px-3 py-1.5"
                      >
                        <span className="text-slate-700 dark:text-slate-300">{c.label}</span>
                        <span
                          className={`font-semibold ${
                            c.passed ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                          }`}
                        >
                          {c.passed ? "PASS" : "N/A"}
                        </span>
                      </div>
                    ))}
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                      {fwCurrency.status === "up_to_date"
                        ? locale === "tr"
                          ? `Firmware güncel (${fwCurrency.currentHex} ≥ ${fwCurrency.baselineHex} Çoklu Eşleşme desteği aktif).`
                          : `Firmware is current (${fwCurrency.currentHex} ≥ ${fwCurrency.baselineHex} Multi-Device supported).`
                        : locale === "tr"
                          ? `Firmware güncellemesi önerilir (${fwCurrency.currentHex} → ${fwCurrency.baselineHex}); resmi PlayStation Accessories uygulamasını kullanın.`
                          : `Update recommended (${fwCurrency.currentHex} → ${fwCurrency.baselineHex}) via official PlayStation Accessories app.`}
                    </p>
                    {isEdge && (
                      <p className="rounded-lg border border-indigo-500/35 bg-indigo-500/10 p-2 text-[11px] text-indigo-800 dark:text-indigo-200">
                        {locale === "tr"
                          ? "DualSense Edge (0x0DF2): Değiştirilebilir analog modüller modül içi EEPROM kilidi taşır; kalıcı yazım donanım kilidine bağlıdır."
                          : "DualSense Edge (0x0DF2): Swappable stick modules carry an internal EEPROM lock; permanent NVS calibration requires unlocked modules."}
                      </p>
                    )}
                  </div>
                </div>

                {/* 4-Slot BT Pairing Table */}
                <div className={`space-y-3 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Bluetooth className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsBtSlotsTitle")}
                  />
                  {identity?.pairingSlots && identity.pairingSlots.length > 0 ? (
                    <div className="space-y-2 text-xs">
                      {[...identity.pairingSlots]
                        .sort((a, b) => a.slotId - b.slotId)
                        .map((slot) => {
                          const comboBadge =
                            slot.slotId === 0
                              ? "PS + △"
                              : slot.slotId === 1
                                ? "PS + ○"
                                : slot.slotId === 2
                                  ? "PS + ×"
                                  : "PS + □";
                          const aliasVal =
                            btSlotAliases[String(slot.slotId)] ??
                            btSlotAliases[String(slot.slotIndex)] ??
                            "";
                          return (
                            <div
                              key={`${slot.slotId}-${slot.slotIndex}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] px-3 py-2"
                            >
                              <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                                <span>Slot #{slot.slotId + 1}</span>
                                <GlassBadge tone="neutral">{comboBadge}</GlassBadge>
                                {slot.isActiveHost && <GlassBadge tone="ok">Active</GlassBadge>}
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  aria-label={`Slot #${slot.slotId + 1} alias`}
                                  value={aliasVal}
                                  placeholder={locale === "tr" ? "Örn: PC / PS5" : "e.g. PC / PS5"}
                                  onChange={(e) =>
                                    onChangeBtSlotAlias?.(slot.slotId, e.target.value)
                                  }
                                  className="w-24 rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111622] px-2 py-0.5 text-[11px] text-slate-900 dark:text-slate-100"
                                />
                                <span className="font-mono text-slate-900 dark:text-slate-100">
                                  {slot.hostMac}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {locale === "tr"
                        ? "Slot verisi henüz okunmadı."
                        : "No 0x0B pairing slots read yet."}
                    </p>
                  )}
                </div>
              </>
            }
            rightColumn={
              <>
                {/* Stick Drift & Circularity Analyzer */}
                <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<Crosshair className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsDriftTitle")}
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          setLeftPolar(emptyPolarStats());
                          setRightPolar(emptyPolarStats());
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        {translate(locale, "web.dsDriftReset")}
                      </button>
                    }
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <PolarCircularityPlot
                      title={locale === "tr" ? "Sol Çubuk (L3)" : "Left Stick (L3)"}
                      stickX={telemetry?.leftStick.x ?? 0}
                      stickY={telemetry?.leftStick.y ?? 0}
                      stats={leftPolar}
                    />
                    <PolarCircularityPlot
                      title={locale === "tr" ? "Sağ Çubuk (R3)" : "Right Stick (R3)"}
                      stickX={telemetry?.rightStick.x ?? 0}
                      stickY={telemetry?.rightStick.y ?? 0}
                      stats={rightPolar}
                    />
                  </div>
                </div>

                {/* USB-only NVS Stick Calibration */}
                <div className={`space-y-4 ${OPAQUE_CARD_CLASS}`}>
                  <SectionTitle
                    icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
                    title={translate(locale, "web.dsNvsTitle")}
                    actions={
                      <GlassBadge tone={nvsUnlocked ? "warn" : "neutral"}>
                        {nvsUnlocked
                          ? translate(locale, "web.dsNvsStatusUnlocked")
                          : translate(locale, "web.dsNvsStatusLocked")}
                      </GlassBadge>
                    }
                  />

                  <div
                    role="note"
                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed"
                  >
                    {translate(locale, "web.dsNvsWarning")}
                  </div>

                  {transportMode !== "usb" ? (
                    <p className="text-xs font-medium text-amber-600 dark:text-amber-300">
                      {locale === "tr"
                        ? "NVS kalibrasyonu Bluetooth üzerinde devre dışıdır; lütfen USB kablosu ile bağlanın."
                        : "NVS calibration is disabled over Bluetooth; connect via USB cable."}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <label
                        htmlFor={nvsCheckboxId}
                        className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        <input
                          id={nvsCheckboxId}
                          type="checkbox"
                          checked={nvsUnlocked}
                          onChange={(e) => onToggleNvsUnlock(e.target.checked)}
                          className="h-4 w-4 accent-[#FF5100]"
                        />
                        {translate(locale, "web.dsNvsUnlockLabel")}
                      </label>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={!nvsUnlocked}
                          onClick={() => {
                            void onRunCalibration("center", false)
                              .then(() =>
                                setCalStatusMsg(
                                  locale === "tr"
                                    ? "Geçici (RAM) merkez kalibrasyonu tamamlandı."
                                    : "Temporary RAM center calibration completed.",
                                ),
                              )
                              .catch((err) =>
                                setCalStatusMsg(err instanceof Error ? err.message : String(err)),
                              );
                          }}
                          className="rounded-xl border border-slate-300 dark:border-white/15 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 disabled:opacity-40"
                        >
                          {translate(locale, "web.dsCalibrateCenter")} (RAM)
                        </button>
                        <button
                          type="button"
                          disabled={!nvsUnlocked}
                          onClick={() => setConfirmCalKind("center")}
                          className="rounded-xl bg-[#FF5100] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          {translate(locale, "web.dsCalibrateCenter")} (NVS)
                        </button>
                        <button
                          type="button"
                          disabled={!nvsUnlocked}
                          onClick={() => setConfirmCalKind("range")}
                          className="rounded-xl bg-[#FF5100] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          {translate(locale, "web.dsCalibrateRange")} (NVS)
                        </button>
                      </div>

                      {calStatusMsg && (
                        <p className="text-xs font-mono text-emerald-600 dark:text-emerald-300">
                          {calStatusMsg}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            }
          />
          {isEdge && (
            <DualSenseEdgeProfilesCard
              locale={locale}
              transportMode={transportMode}
              profiles={edgeProfiles}
              onRefreshProfiles={() => onRefreshEdgeProfiles?.()}
              onSaveProfile={(selector, profile) => onSaveEdgeProfile?.(selector, profile)}
              onClearProfile={(selector) => onClearEdgeProfile?.(selector)}
            />
          )}
        </div>
      )}

      {/* Spatial HUD Bottom Action Capsule */}
      <BottomActionCapsule
        leftContent={
          <span className="inline-flex items-center gap-2 text-[11px] font-mono text-muted">
            <span
              className="h-2.5 w-2.5 rounded-full border border-white/30"
              style={{ backgroundColor: rgbToHex(outputState.lightbar) }}
              aria-hidden="true"
            />
            <span className="text-foreground font-semibold">
              {isEdge ? "DualSense Edge" : "DualSense"} · {pidHex}
            </span>
            {telemetry && <span>• %{telemetry.batteryPercent}</span>}
          </span>
        }
        livePreviewLabel={locale === "tr" ? "Canlı HID Akışı: Aktif" : "Live HID Stream: Active"}
        livePreviewActive={true}
        primaryLabel={locale === "tr" ? "Donanımı Yenile" : "Refresh Info"}
        onPrimaryAction={onRefreshIdentity}
      />

      {/* Pure Headless ARIA Confirmation Modal */}
      {confirmCalKind !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-dlg-title`}
            className={`max-w-md w-full space-y-4 ${OPAQUE_CARD_CLASS}`}
          >
            <h4
              id={`${baseId}-dlg-title`}
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {locale === "tr"
                ? "Kalıcı NVS Kalibrasyonu Onayı"
                : "Confirm Permanent NVS Calibration Commit"}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {locale === "tr"
                ? "Bu işlem NVS kilidini geçici olarak açıp kalibrasyon verisini kalıcı belleğe yazacak ve işlem sonunda kilidi otomatik olarak yeniden kapatacaktır."
                : "This unlocks NVS, writes stick calibration to controller NVS flash memory, and automatically re-locks NVS on completion."}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCalKind(null)}
                className="rounded-xl border border-slate-300 dark:border-white/15 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {locale === "tr" ? "İptal" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmCalKind;
                  setConfirmCalKind(null);
                  if (!target) return;
                  void onRunCalibration(target, true)
                    .then(() =>
                      setCalStatusMsg(
                        locale === "tr"
                          ? `Kalıcı NVS (${target}) tamamlandı ve kilit kapatıldı.`
                          : `Permanent NVS (${target}) committed and NVS re-locked.`,
                      ),
                    )
                    .catch((err) =>
                      setCalStatusMsg(err instanceof Error ? err.message : String(err)),
                    );
                }}
                className="rounded-xl bg-[#FF5100] px-4 py-2 text-xs font-semibold text-white"
              >
                {locale === "tr" ? "Onayla ve Kalibre Et" : "Confirm & Calibrate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricTile({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/[0.10] bg-slate-50 dark:bg-white/[0.04] p-2.5 space-y-0.5">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 break-all">
        {value}
      </div>
    </div>
  );
}
