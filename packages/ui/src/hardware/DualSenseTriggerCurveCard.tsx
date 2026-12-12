import { type Locale, translate } from "@webgg/core";
import {
  DUALSENSE_TRIGGER_PRESETS,
  type DualSenseAdaptiveTriggerConfig,
  type DualSenseInputTelemetry,
  decodeTriggerFeedbackStatus,
  parseTriggerProfileJson,
  sampleAdaptiveTriggerCurve,
  serializeTriggerProfileJson,
} from "@webgg/drivers";
import { Activity, Download, Upload } from "lucide-react";
import { useState } from "react";

const CARD_CLASS =
  "rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111622] p-5 shadow-sm";

function buildCurvePath(
  points: readonly { readonly pos: number; readonly force: number }[],
): string {
  if (points.length === 0) return "";
  return points
    .map((pt, i) => {
      const x = 14 + (pt.pos / 9) * 212;
      const y = 76 - (pt.force / 8) * 60;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function DualSenseTriggerCurveCard({
  locale,
  leftTrigger,
  rightTrigger,
  telemetry,
  onApplyPreset,
}: {
  readonly locale: Locale;
  readonly leftTrigger: DualSenseAdaptiveTriggerConfig;
  readonly rightTrigger: DualSenseAdaptiveTriggerConfig;
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly onApplyPreset: (
    left: DualSenseAdaptiveTriggerConfig,
    right: DualSenseAdaptiveTriggerConfig,
  ) => void;
}) {
  const [jsonText, setJsonText] = useState("");
  const [showJsonBox, setShowJsonBox] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);

  const lPoints = sampleAdaptiveTriggerCurve(leftTrigger);
  const rPoints = sampleAdaptiveTriggerCurve(rightTrigger);

  const lAnalog = telemetry?.l2Analog ?? 0;
  const rAnalog = telemetry?.r2Analog ?? 0;

  const lStatus = decodeTriggerFeedbackStatus(
    telemetry?.triggerFeedback.leftState ?? 0,
    telemetry?.triggerFeedback.leftStop ?? 0,
  );
  const rStatus = decodeTriggerFeedbackStatus(
    telemetry?.triggerFeedback.rightState ?? 0,
    telemetry?.triggerFeedback.rightStop ?? 0,
  );

  const renderCurveSvg = (
    title: string,
    points: readonly { readonly pos: number; readonly force: number }[],
    analog: number,
    status: { readonly phase: string; readonly stopZone: number },
    strokeColor: string,
  ) => {
    const cursorX = 14 + (analog / 255) * 212;
    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0F18] p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{title}</span>
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
            {status.phase.toUpperCase()} · Stop @{status.stopZone} · {analog}/255
          </span>
        </div>
        <svg
          viewBox="0 0 240 88"
          className="w-full h-24 rounded-lg bg-[#090D16]"
          role="img"
          aria-label={title}
        >
          <line x1="14" y1="76" x2="226" y2="76" stroke="rgba(148,163,184,0.25)" />
          <line x1="14" y1="16" x2="14" y2="76" stroke="rgba(148,163,184,0.25)" />
          <path
            d={buildCurvePath(points)}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <line
            x1={cursorX}
            y1="12"
            x2={cursorX}
            y2="78"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
        </svg>
      </div>
    );
  };

  return (
    <div className={`space-y-4 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </span>
          <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {translate(locale, "web.dsTriggerCurveTitle")}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setJsonText(
                serializeTriggerProfileJson("WebGG Custom Triggers", leftTrigger, rightTrigger),
              );
              setShowJsonBox(true);
              setJsonError(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "JSON Dışa Aktar" : "Export JSON"}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowJsonBox((s) => !s);
              setJsonError(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "JSON İçe Aktar" : "Import JSON"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {renderCurveSvg("L2 Force Curve", lPoints, lAnalog, lStatus, "#38BDF8")}
        {renderCurveSvg("R2 Force Curve", rPoints, rAnalog, rStatus, "#FF5100")}
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          {locale === "tr"
            ? "Tetik Profili Kütüphanesi (8 Hazır DSP Şablonu)"
            : "Trigger Profile Library (8 Curated DSP Presets)"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {DUALSENSE_TRIGGER_PRESETS.map((preset) => {
            const isActive =
              JSON.stringify(leftTrigger) === JSON.stringify(preset.left) &&
              JSON.stringify(rightTrigger) === JSON.stringify(preset.right);
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyPreset(preset.left, preset.right)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? "border-[#FF5100] bg-[#FF5100]/15 text-[#FF5100] dark:text-orange-300"
                    : "border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] text-slate-800 dark:text-slate-200 hover:border-[#FF5100]"
                }`}
              >
                {locale === "tr" ? preset.nameTr : preset.nameEn}
              </button>
            );
          })}
        </div>
      </div>

      {showJsonBox && (
        <div className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B0F18] p-3 space-y-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
            {locale === "tr"
              ? "Tetik Profili JSON (Düzenle & Uygula)"
              : "Trigger Profile JSON (Edit & Apply)"}
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={5}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#070B12] p-2 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </label>
          {jsonError ? <p className="text-xs text-red-600 dark:text-red-400">{jsonError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowJsonBox(false)}
              className="rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1 text-xs text-slate-700 dark:text-slate-300"
            >
              {locale === "tr" ? "Kapat" : "Close"}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  const parsed = parseTriggerProfileJson(jsonText);
                  onApplyPreset(parsed.leftTrigger, parsed.rightTrigger);
                  setJsonError(null);
                  setShowJsonBox(false);
                } catch (err) {
                  setJsonError(err instanceof Error ? err.message : String(err));
                }
              }}
              className="rounded-lg bg-[#FF5100] px-3 py-1 text-xs font-semibold text-white"
            >
              {locale === "tr" ? "Tetiklere Uygula" : "Apply Profile"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
