import type { Locale } from "@webgg/core";
import {
  computeDualSenseEdgeStickCurve,
  createNewDualSenseEdgeProfile,
  DUALSENSE_EDGE_BUTTONS,
  DUALSENSE_EDGE_SLOTS,
  DUALSENSE_EDGE_STICK_PRESETS,
  type DualSenseEdgeProfile,
  type DualSenseEdgeSlotSelector,
  type DualSenseEdgeStickCurveId,
  type DualSenseEdgeWritableSelector,
  detectDualSenseEdgeCurveIndex,
  detectDualSenseEdgeDeadzonePct,
  exportDualSenseEdgeProfileJson,
  parseDualSenseEdgeProfileJson,
} from "@webgg/drivers";
import { Download, Layers, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useId, useState } from "react";

export interface DualSenseEdgeProfilesCardProps {
  readonly locale: Locale;
  readonly transportMode: "usb" | "bluetooth";
  readonly profiles: readonly DualSenseEdgeProfile[];
  readonly busy?: boolean | undefined;
  readonly onRefreshProfiles: () => Promise<void> | void;
  readonly onSaveProfile: (
    selector: DualSenseEdgeWritableSelector,
    profile: DualSenseEdgeProfile,
  ) => Promise<void> | void;
  readonly onClearProfile: (selector: DualSenseEdgeWritableSelector) => Promise<void> | void;
}

function StickCurveMiniSvg({
  label,
  curveValues,
  stroke,
}: {
  readonly label: string;
  readonly curveValues: readonly number[];
  readonly stroke: string;
}) {
  const x1 = ((curveValues[0] ?? 128) / 255) * 100;
  const y1 = 100 - ((curveValues[1] ?? 128) / 255) * 100;
  const x2 = ((curveValues[2] ?? 196) / 255) * 100;
  const y2 = 100 - ((curveValues[3] ?? 196) / 255) * 100;
  const x3 = ((curveValues[4] ?? 225) / 255) * 100;
  const y3 = 100 - ((curveValues[5] ?? 225) / 255) * 100;
  const pathD = `M 0 100 L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} L 100 0`;

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-20 w-20 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-950/90 shrink-0"
      role="img"
      aria-label={label}
    >
      <path
        d="M25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="0.8"
      />
      <line
        x1="0"
        y1="100"
        x2="100"
        y2="0"
        stroke="rgba(255,255,255,0.22)"
        strokeDasharray="3 3"
        strokeWidth="1"
      />
      <path d={pathD} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx={x1} cy={y1} r="2.6" fill={stroke} />
      <circle cx={x2} cy={y2} r="2.6" fill={stroke} />
      <circle cx={x3} cy={y3} r="2.6" fill={stroke} />
    </svg>
  );
}

export function DualSenseEdgeProfilesCard({
  locale,
  transportMode,
  profiles,
  busy = false,
  onRefreshProfiles,
  onSaveProfile,
  onClearProfile,
}: DualSenseEdgeProfilesCardProps) {
  const isTr = locale === "tr";
  const baseId = useId();
  const [selectedSelector, setSelectedSelector] = useState<DualSenseEdgeSlotSelector>(0x60);
  const [draft, setDraft] = useState<DualSenseEdgeProfile>(() =>
    createNewDualSenseEdgeProfile("FPS Competitive", 0x60, false),
  );
  const [jsonBoxOpen, setJsonBoxOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const selectedSlotMeta =
    DUALSENSE_EDGE_SLOTS.find((s) => s.selector === selectedSelector) ?? DUALSENSE_EDGE_SLOTS[1];
  const isReadOnly = selectedSlotMeta?.readOnly ?? false;
  const usbAllowed = transportMode === "usb";

  useEffect(() => {
    const found = profiles.find((p) => p.profileButtonSelector === selectedSelector);
    if (found) {
      setDraft(found);
    } else {
      setDraft(
        createNewDualSenseEdgeProfile(
          selectedSelector === 0x63 ? "Default" : `Slot ${selectedSlotMeta?.glyph ?? ""}`,
          selectedSelector,
          selectedSelector !== 0x63,
        ),
      );
    }
    setConfirmClear(false);
  }, [profiles, selectedSelector, selectedSlotMeta?.glyph]);

  const leftIdx = detectDualSenseEdgeCurveIndex(
    draft.leftJoystick.profileId,
    draft.leftJoystick.curveValues,
  );
  const leftDz = detectDualSenseEdgeDeadzonePct(draft.leftJoystick.curveValues);
  const rightIdx = detectDualSenseEdgeCurveIndex(
    draft.rightJoystick.profileId,
    draft.rightJoystick.curveValues,
  );
  const rightDz = detectDualSenseEdgeDeadzonePct(draft.rightJoystick.curveValues);

  const updateStick = (
    side: "leftJoystick" | "rightJoystick",
    presetId: DualSenseEdgeStickCurveId,
    adjIdx: number,
    dzPct: number,
  ) => {
    const preset = DUALSENSE_EDGE_STICK_PRESETS[presetId] ?? DUALSENSE_EDGE_STICK_PRESETS[0];
    setDraft((prev) => ({
      ...prev,
      empty: false,
      [side]: {
        profileId: presetId,
        modifier: preset?.modifier ?? 3,
        curveValues: computeDualSenseEdgeStickCurve(presetId, adjIdx, dzPct),
      },
    }));
  };

  const updateButtonMap = (physicalIdx: number, targetIdx: number) => {
    setDraft((prev) => {
      const next = [...prev.buttonMapping];
      next[physicalIdx] = targetIdx;
      return { ...prev, empty: false, buttonMapping: next };
    });
  };

  const handleCommit = () => {
    if (isReadOnly || !usbAllowed) return;
    const writable = selectedSelector as DualSenseEdgeWritableSelector;
    void Promise.resolve(onSaveProfile(writable, { ...draft, empty: false }))
      .then(() =>
        setStatusNote(
          isTr
            ? `${selectedSlotMeta?.shortcut} (0x${writable.toString(16)}) slotu CRC-32 ile doğrulandı ve kaydedildi.`
            : `${selectedSlotMeta?.shortcut} (0x${writable.toString(16)}) verified with CRC-32 and saved.`,
        ),
      )
      .catch((err) => setStatusNote(err instanceof Error ? err.message : String(err)));
  };

  const handleClear = () => {
    if (isReadOnly || !usbAllowed) return;
    const writable = selectedSelector as DualSenseEdgeWritableSelector;
    setConfirmClear(false);
    void Promise.resolve(onClearProfile(writable))
      .then(() =>
        setStatusNote(
          isTr
            ? `${selectedSlotMeta?.shortcut} slotu 0x68 ile temizlendi.`
            : `${selectedSlotMeta?.shortcut} slot cleared via 0x68.`,
        ),
      )
      .catch((err) => setStatusNote(err instanceof Error ? err.message : String(err)));
  };

  return (
    <div
      data-testid="dualsense-edge-profiles-card"
      className="card rounded-2xl border border-slate-200/80 dark:border-white/[0.13] bg-white/80 dark:bg-[rgba(14,18,26,0.65)] backdrop-blur-[22px] backdrop-saturate-[160%] p-5 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_36px_-14px_rgba(0,0,0,0.62)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-7 w-7 rounded-lg bg-[#6C63FF]/15 border border-[#6C63FF]/35 flex items-center justify-center shrink-0 text-[#6C63FF]">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {isTr
                ? "DualSense Edge 4 Yerleşik Profil Slotu (0x60..0x7B)"
                : "DualSense Edge 4 Onboard Profile Slots (0x60..0x7B)"}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isTr
                ? "USB üzerinden 0x70..0x7B oku · 0x60/0x61/0x62 CRC-32 + otomatik yedekli yaz · FN + △ varsayılan korumalı"
                : "Read 0x70..0x7B over USB · Write 0x60/0x61/0x62 with 0xA3 CRC-32 + auto-backup · FN + △ protected"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!usbAllowed || busy}
            onClick={() => void onRefreshProfiles()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {isTr ? "Slotları Oku (0x70..0x7B)" : "Read Slots (0x70..0x7B)"}
          </button>
          <button
            type="button"
            onClick={() => {
              setJsonText(exportDualSenseEdgeProfileJson(draft));
              setJsonBoxOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {!usbAllowed && (
        <div
          role="note"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
        >
          {isTr
            ? "Yerleşik Edge profil okuma/yazma (0x60..0x7B) yalnızca kablolu USB bağlantısında desteklenir."
            : "DualSense Edge onboard profile read/write (0x60..0x7B) is strictly USB-only."}
        </div>
      )}

      {/* 4 Hardware Slot Selector Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DUALSENSE_EDGE_SLOTS.map((slot) => {
          const p = profiles.find((item) => item.profileButtonSelector === slot.selector);
          const selected = selectedSelector === slot.selector;
          const label = p
            ? p.empty
              ? isTr
                ? "Boş Slot"
                : "Empty Slot"
              : p.label || "Profile"
            : slot.readOnly
              ? "Default"
              : isTr
                ? "Okunmadı"
                : "Not Loaded";
          return (
            <button
              key={slot.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setSelectedSelector(slot.selector)}
              className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                selected
                  ? "border-[#FF5200] bg-[#FF5200]/15 text-slate-950 dark:text-white"
                  : "border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:border-white/25"
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono font-bold">
                <span>{slot.shortcut}</span>
                <span className="text-[10px] opacity-75">
                  {slot.readOnly
                    ? isTr
                      ? "Salt-Okunur"
                      : "Read-Only"
                    : `0x${slot.selector.toString(16)}`}
                </span>
              </div>
              <div className="text-xs font-semibold truncate mt-0.5">{label}</div>
            </button>
          );
        })}
      </div>

      {/* Profile Label + Stick Curves */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3.5 space-y-3">
          <div className="space-y-1">
            <label
              htmlFor={`${baseId}-label`}
              className="block font-semibold text-slate-700 dark:text-slate-200"
            >
              {isTr
                ? "Profil Adı (UTF-16LE, maks. 40 karakter)"
                : "Profile Name (UTF-16LE, max 40 chars)"}
            </label>
            <input
              id={`${baseId}-label`}
              type="text"
              maxLength={40}
              disabled={isReadOnly}
              value={draft.label}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, empty: false, label: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E121A] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
            />
          </div>

          {/* Left Stick Curve */}
          <div className="flex items-start gap-3 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
            <StickCurveMiniSvg
              label={isTr ? "Sol çubuk tepki eğrisi" : "Left stick response curve"}
              curveValues={draft.leftJoystick.curveValues}
              stroke="#6C63FF"
            />
            <div className="flex-1 space-y-2 min-w-0">
              <label
                htmlFor={`${baseId}-ls-preset`}
                className="block font-semibold text-slate-700 dark:text-slate-200"
              >
                {isTr ? "Sol Çubuk Eğrisi (L3)" : "Left Stick Curve (L3)"}
              </label>
              <select
                id={`${baseId}-ls-preset`}
                disabled={isReadOnly}
                value={draft.leftJoystick.profileId}
                onChange={(e) =>
                  updateStick(
                    "leftJoystick",
                    Number(e.target.value) as DualSenseEdgeStickCurveId,
                    leftIdx,
                    leftDz,
                  )
                }
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E121A] px-2 py-1 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                {DUALSENSE_EDGE_STICK_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isTr ? p.nameTr : p.nameEn}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTr ? `Eğim (${leftIdx - 5})` : `Curve (${leftIdx - 5})`}
                  </span>
                  <input
                    type="range"
                    aria-label={isTr ? "Sol çubuk eğim ayarı" : "Left stick curve adjustment"}
                    disabled={isReadOnly}
                    min={0}
                    max={10}
                    value={leftIdx}
                    onChange={(e) =>
                      updateStick(
                        "leftJoystick",
                        draft.leftJoystick.profileId,
                        Number(e.target.value),
                        leftDz,
                      )
                    }
                    className="w-full h-1 rounded-full accent-[#6C63FF]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTr ? `Ölü Bölge (%${leftDz})` : `Deadzone (${leftDz}%)`}
                  </span>
                  <input
                    type="range"
                    aria-label={isTr ? "Sol çubuk ölü bölge" : "Left stick deadzone"}
                    disabled={isReadOnly}
                    min={0}
                    max={30}
                    value={leftDz}
                    onChange={(e) =>
                      updateStick(
                        "leftJoystick",
                        draft.leftJoystick.profileId,
                        leftIdx,
                        Number(e.target.value),
                      )
                    }
                    className="w-full h-1 rounded-full accent-[#6C63FF]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right Stick Curve */}
          <div className="flex items-start gap-3 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
            <StickCurveMiniSvg
              label={isTr ? "Sağ çubuk tepki eğrisi" : "Right stick response curve"}
              curveValues={draft.rightJoystick.curveValues}
              stroke="#FF5200"
            />
            <div className="flex-1 space-y-2 min-w-0">
              <label
                htmlFor={`${baseId}-rs-preset`}
                className="block font-semibold text-slate-700 dark:text-slate-200"
              >
                {isTr ? "Sağ Çubuk Eğrisi (R3)" : "Right Stick Curve (R3)"}
              </label>
              <select
                id={`${baseId}-rs-preset`}
                disabled={isReadOnly}
                value={draft.rightJoystick.profileId}
                onChange={(e) =>
                  updateStick(
                    "rightJoystick",
                    Number(e.target.value) as DualSenseEdgeStickCurveId,
                    rightIdx,
                    rightDz,
                  )
                }
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E121A] px-2 py-1 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
              >
                {DUALSENSE_EDGE_STICK_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isTr ? p.nameTr : p.nameEn}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTr ? `Eğim (${rightIdx - 5})` : `Curve (${rightIdx - 5})`}
                  </span>
                  <input
                    type="range"
                    aria-label={isTr ? "Sağ çubuk eğim ayarı" : "Right stick curve adjustment"}
                    disabled={isReadOnly}
                    min={0}
                    max={10}
                    value={rightIdx}
                    onChange={(e) =>
                      updateStick(
                        "rightJoystick",
                        draft.rightJoystick.profileId,
                        Number(e.target.value),
                        rightDz,
                      )
                    }
                    className="w-full h-1 rounded-full accent-[#6C63FF]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTr ? `Ölü Bölge (%${rightDz})` : `Deadzone (${rightDz}%)`}
                  </span>
                  <input
                    type="range"
                    aria-label={isTr ? "Sağ çubuk ölü bölge" : "Right stick deadzone"}
                    disabled={isReadOnly}
                    min={0}
                    max={30}
                    value={rightDz}
                    onChange={(e) =>
                      updateStick(
                        "rightJoystick",
                        draft.rightJoystick.profileId,
                        rightIdx,
                        Number(e.target.value),
                      )
                    }
                    className="w-full h-1 rounded-full accent-[#6C63FF]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Trigger Deadzones + Back Paddles & 16-Button Remapping */}
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3.5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                L2 Travel ({draft.leftTrigger.min}–{draft.leftTrigger.max})
              </div>
              <input
                type="range"
                aria-label="L2 deadzone min"
                disabled={isReadOnly}
                min={0}
                max={250}
                value={draft.leftTrigger.min}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    empty: false,
                    leftTrigger: {
                      min: Number(e.target.value),
                      max: Math.max(Number(e.target.value), prev.leftTrigger.max),
                    },
                  }))
                }
                className="w-full h-1 rounded-full accent-[#6C63FF]"
              />
              <input
                type="range"
                aria-label="L2 deadzone max"
                disabled={isReadOnly}
                min={5}
                max={255}
                value={draft.leftTrigger.max}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    empty: false,
                    leftTrigger: {
                      min: Math.min(prev.leftTrigger.min, Number(e.target.value)),
                      max: Number(e.target.value),
                    },
                  }))
                }
                className="w-full h-1 rounded-full accent-[#6C63FF]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                R2 Travel ({draft.rightTrigger.min}–{draft.rightTrigger.max})
              </div>
              <input
                type="range"
                aria-label="R2 deadzone min"
                disabled={isReadOnly}
                min={0}
                max={250}
                value={draft.rightTrigger.min}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    empty: false,
                    rightTrigger: {
                      min: Number(e.target.value),
                      max: Math.max(Number(e.target.value), prev.rightTrigger.max),
                    },
                  }))
                }
                className="w-full h-1 rounded-full accent-[#6C63FF]"
              />
              <input
                type="range"
                aria-label="R2 deadzone max"
                disabled={isReadOnly}
                min={5}
                max={255}
                value={draft.rightTrigger.max}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    empty: false,
                    rightTrigger: {
                      min: Math.min(prev.rightTrigger.min, Number(e.target.value)),
                      max: Number(e.target.value),
                    },
                  }))
                }
                className="w-full h-1 rounded-full accent-[#6C63FF]"
              />
            </div>
          </div>

          {/* Highlighted Back Paddles (LB / RB) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
            {([14, 15] as const).map((paddleIdx) => {
              const btnMeta = DUALSENSE_EDGE_BUTTONS[paddleIdx];
              const mappedTo = draft.buttonMapping[paddleIdx] ?? paddleIdx;
              return (
                <div key={paddleIdx} className="space-y-1">
                  <label
                    htmlFor={`${baseId}-btn-${paddleIdx}`}
                    className="block font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {isTr ? btnMeta?.labelTr : btnMeta?.labelEn}
                  </label>
                  <select
                    id={`${baseId}-btn-${paddleIdx}`}
                    disabled={isReadOnly}
                    value={mappedTo}
                    onChange={(e) => updateButtonMap(paddleIdx, Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E121A] px-2 py-1 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
                  >
                    {DUALSENSE_EDGE_BUTTONS.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {isTr ? opt.labelTr : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <details className="pt-1 border-t border-slate-200 dark:border-white/[0.08]">
            <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
              {isTr ? "Tüm 16 Donanım Tuş Ataması" : "All 16 Hardware Button Mappings"}
            </summary>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {DUALSENSE_EDGE_BUTTONS.slice(0, 14).map((btn) => (
                <label key={btn.index} className="space-y-0.5">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {isTr ? btn.labelTr : btn.labelEn}
                  </span>
                  <select
                    disabled={isReadOnly}
                    value={draft.buttonMapping[btn.index] ?? btn.index}
                    onChange={(e) => updateButtonMap(btn.index, Number(e.target.value))}
                    className="w-full rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0E121A] px-1.5 py-0.5 text-[11px] text-slate-900 dark:text-slate-100 disabled:opacity-50"
                  >
                    {DUALSENSE_EDGE_BUTTONS.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {isTr ? opt.labelTr : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </details>
        </div>
      </div>

      {/* edge-config.com Interchangeable JSON Panel */}
      {jsonBoxOpen && (
        <div className="rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.03] p-3 space-y-2 text-xs">
          <label
            htmlFor={`${baseId}-edge-json`}
            className="block font-semibold text-slate-700 dark:text-slate-200"
          >
            DualSense Edge Profile JSON (edge-config.com)
          </label>
          <textarea
            id={`${baseId}-edge-json`}
            rows={4}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B11] p-2 font-mono text-[11px] text-slate-900 dark:text-slate-100"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                try {
                  const imported = parseDualSenseEdgeProfileJson(jsonText);
                  setDraft({ ...imported, profileButtonSelector: selectedSelector });
                  setStatusNote(isTr ? "JSON profil içe aktarıldı." : "Profile JSON imported.");
                } catch (err) {
                  setStatusNote(err instanceof Error ? err.message : String(err));
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 font-medium text-slate-900 dark:text-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {isTr ? "JSON İçe Aktar" : "Import JSON"}
            </button>
          </div>
        </div>
      )}

      {/* Commit / Clear Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.08] text-xs">
        <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-300">
          {statusNote ??
            (isReadOnly
              ? isTr
                ? "FN + △ fabrika varsayılanı SafetyFirewall tarafından salt-okunur korunur."
                : "FN + △ factory default is protected read-only by SafetyFirewall."
              : isTr
                ? `Yazma hedefi: ${selectedSlotMeta?.shortcut} (0x${selectedSelector.toString(16)}) · 0xA3 CRC-32 + Yedek`
                : `Write target: ${selectedSlotMeta?.shortcut} (0x${selectedSelector.toString(16)}) · 0xA3 CRC-32 + Backup`)}
        </div>

        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1.5 font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {isTr ? "İptal" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={!usbAllowed || busy}
                  onClick={handleClear}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  {isTr ? "Slotu Temizlemeyi Onayla (0x68)" : "Confirm Clear Slot (0x68)"}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!usbAllowed || busy}
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 font-medium text-red-700 dark:text-red-300 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isTr ? "Slotu Temizle (0x68)" : "Clear Slot (0x68)"}
              </button>
            )}

            <button
              type="button"
              disabled={!usbAllowed || busy}
              onClick={handleCommit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5200] px-3.5 py-1.5 font-semibold text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {isTr
                ? `Edge Belleğine Yaz (0x${selectedSelector.toString(16)})`
                : `Write to Edge Flash (0x${selectedSelector.toString(16)})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
