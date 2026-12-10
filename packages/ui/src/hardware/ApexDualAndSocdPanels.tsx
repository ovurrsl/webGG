import { COMMON_HID_KEY_BINDINGS, type Locale, translate } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
  type Schema19KeyBindingEntry,
} from "@webgg/drivers";
import { useId, useState } from "react";
import { StatusPill } from "../primitives/Primitives.js";

export interface RapidTapPair {
  readonly hidA: number;
  readonly hidB: number;
  readonly mode: number;
}

export interface DualActuationUpdate {
  readonly enabled: boolean;
  readonly secondaryTenthsMm: number;
  readonly consumeFirst: boolean;
  readonly secondaryAction: Omit<Schema19KeyBindingEntry, "physicalIndex">;
}

export const APEX_DUAL_ACTUATION_MAX_KEYS = 8;
export const APEX_RAPID_TAP_MAX_PAIRS = 10;

const ANALOG_KEYS = ISO_UK_TKL_88_KEYS.filter(
  (k): k is typeof k & { readonly hidUsage: number } => k.isAnalog && k.hidUsage !== null,
);

function encodeBindingValue(fnCode: number, param0: number): string {
  return `${fnCode}:${param0}`;
}

function decodeBindingValue(raw: string): Omit<Schema19KeyBindingEntry, "physicalIndex"> {
  const [fnStr, p0Str] = raw.split(":");
  const fnCode = Number(fnStr ?? 0) & 0xff;
  const param0 = Number(p0Str ?? 0) & 0xff;
  return { fnCode, param0, extraBytes: [0, 0, 0] };
}

export function ApexDualActuationSection({
  locale,
  activeCount,
  enabled,
  secondaryTenthsMm,
  consumeFirst,
  secondaryAction,
  onChange,
}: {
  readonly locale: Locale;
  readonly activeCount: number;
  readonly enabled: boolean;
  readonly secondaryTenthsMm: number;
  readonly consumeFirst: boolean;
  readonly secondaryAction?: Omit<Schema19KeyBindingEntry, "physicalIndex"> | undefined;
  readonly onChange: (patch: DualActuationUpdate) => void;
}) {
  const sliderId = useId();
  const selectId = useId();
  const limitReached = activeCount >= APEX_DUAL_ACTUATION_MAX_KEYS && !enabled;

  const currentAction: Omit<Schema19KeyBindingEntry, "physicalIndex"> = secondaryAction ?? {
    fnCode: 0x51,
    param0: 0x2c,
    extraBytes: [0, 0, 0],
  };

  const actionValue = encodeBindingValue(currentAction.fnCode, currentAction.param0);
  const hasKnownAction = COMMON_HID_KEY_BINDINGS.some(
    (b) => encodeBindingValue(b.actionCode, b.hidCode) === actionValue,
  );

  return (
    <div className="space-y-3 p-3.5 rounded-xl border border-current/15 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">{translate(locale, "web.dualActuationTitle")}</span>
        <StatusPill tone={activeCount >= APEX_DUAL_ACTUATION_MAX_KEYS ? "warn" : "local"}>
          {translate(locale, "web.dualActuationLimit", { count: activeCount })}
        </StatusPill>
      </div>

      <label className="flex items-center justify-between cursor-pointer font-semibold">
        <span>
          {locale === "tr"
            ? "Seçili Tuşlarda 2'si 1 Arada Aktif"
            : "Enable 2-in-1 on Selected Keys"}
        </span>
        <input
          type="checkbox"
          checked={enabled}
          disabled={limitReached}
          aria-label={translate(locale, "web.dualActuationTitle")}
          onChange={(e) =>
            onChange({
              enabled: e.target.checked,
              secondaryTenthsMm,
              consumeFirst,
              secondaryAction: currentAction,
            })
          }
        />
      </label>

      {limitReached && (
        <p className="webgg-inline-alert font-semibold" role="status">
          {locale === "tr"
            ? "En fazla 8 tuşta 2'si 1 arada çift actuation etkinleştirilebilir."
            : "Maximum 8 keys can use 2-in-1 Dual Actuation simultaneously."}
        </p>
      )}

      <div className="space-y-1">
        <div className="flex justify-between">
          <label htmlFor={sliderId} className="font-semibold">
            {translate(locale, "web.dualSecondaryMm")}
          </label>
          <strong className="font-mono tabular-nums">
            {(secondaryTenthsMm / 10).toFixed(1)} mm
          </strong>
        </div>
        <input
          id={sliderId}
          type="range"
          min={1}
          max={40}
          step={1}
          value={secondaryTenthsMm}
          onChange={(e) =>
            onChange({
              enabled,
              secondaryTenthsMm: Number(e.target.value),
              consumeFirst,
              secondaryAction: currentAction,
            })
          }
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
        <label className="flex items-center justify-between p-2 rounded-lg border border-current/15 cursor-pointer font-semibold">
          <span>{translate(locale, "web.dualConsumeFirst")}</span>
          <input
            type="checkbox"
            checked={consumeFirst}
            onChange={(e) =>
              onChange({
                enabled,
                secondaryTenthsMm,
                consumeFirst: e.target.checked,
                secondaryAction: currentAction,
              })
            }
          />
        </label>

        <label htmlFor={selectId} className="space-y-1">
          <span className="block font-semibold">
            {translate(locale, "web.dualSecondaryAction")}
          </span>
          <select
            id={selectId}
            className="webgg-btn w-full px-2 py-1.5"
            value={hasKnownAction ? actionValue : "custom"}
            onChange={(e) => {
              if (e.target.value === "custom") return;
              onChange({
                enabled,
                secondaryTenthsMm,
                consumeFirst,
                secondaryAction: decodeBindingValue(e.target.value),
              });
            }}
          >
            {!hasKnownAction && (
              <option value="custom">
                Custom (0x{currentAction.fnCode.toString(16).toUpperCase()} / 0x
                {currentAction.param0.toString(16).toUpperCase()})
              </option>
            )}
            {COMMON_HID_KEY_BINDINGS.map((b) => (
              <option
                key={`${b.actionCode}-${b.hidCode}`}
                value={encodeBindingValue(b.actionCode, b.hidCode)}
              >
                {b.label} ({b.category})
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

export function ApexRapidTapProtectionTab({
  locale,
  selectedKeyIds,
  keyStates,
  rapidTapEnabled,
  rapidTapPairs,
  protectionEnabled,
  protectionSensitivity,
  protectionDurationMs,
  onToggleRapidTap,
  onChangeRapidTapPairs,
  onChangeProtection,
  onChangeProtectionDetails,
}: {
  readonly locale: Locale;
  readonly selectedKeyIds: readonly string[];
  readonly keyStates: readonly DecodedSchema19KeyState[];
  readonly rapidTapEnabled: boolean;
  readonly rapidTapPairs: readonly RapidTapPair[];
  readonly protectionEnabled: boolean;
  readonly protectionSensitivity: number;
  readonly protectionDurationMs: number;
  readonly onToggleRapidTap: (enabled: boolean) => void;
  readonly onChangeRapidTapPairs: (enabled: boolean, pairs: readonly RapidTapPair[]) => void;
  readonly onChangeProtection: (enabled: boolean) => void;
  readonly onChangeProtectionDetails: (sensitivity: number, durationMs: number) => void;
}) {
  const [newHidA, setNewHidA] = useState(0x04); // A
  const [newHidB, setNewHidB] = useState(0x07); // D
  const [newMode, setNewMode] = useState(0);
  const [pairError, setPairError] = useState<string | null>(null);
  const protSensId = useId();
  const protDurId = useId();
  const keyAId = useId();
  const keyBId = useId();
  const modeId = useId();

  const usedUsages = new Set<number>();
  for (const p of rapidTapPairs) {
    usedUsages.add(p.hidA);
    usedUsages.add(p.hidB);
  }

  const labelForHid = (hid: number): string =>
    ANALOG_KEYS.find((k) => k.hidUsage === hid)?.label ?? `0x${hid.toString(16).toUpperCase()}`;

  const modeLabel = (mode: number): string => {
    switch (mode) {
      case 0:
        return translate(locale, "web.rapidTapModeLastInput");
      case 1:
        return translate(locale, "web.rapidTapModeFirstInput");
      case 2:
        return translate(locale, "web.rapidTapModeKeyA");
      default:
        return translate(locale, "web.rapidTapModeKeyB");
    }
  };

  const handleAddPair = () => {
    if (rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS) {
      setPairError(translate(locale, "web.rapidTapMaxPairs"));
      return;
    }
    if (newHidA === newHidB) {
      setPairError(
        locale === "tr" ? "Tuş A ve Tuş B farklı olmalıdır." : "Key A and Key B must be distinct.",
      );
      return;
    }
    if (usedUsages.has(newHidA) || usedUsages.has(newHidB)) {
      setPairError(
        locale === "tr"
          ? "Seçilen tuşlardan biri başka bir SOCD çiftinde zaten kullanılıyor."
          : "One of the selected keys is already used in another SOCD pair.",
      );
      return;
    }
    setPairError(null);
    onChangeRapidTapPairs(rapidTapEnabled, [
      ...rapidTapPairs,
      { hidA: newHidA, hidB: newHidB, mode: newMode },
    ]);
  };

  const selectedFirst = ISO_UK_TKL_88_KEYS.find((k) => k.id === selectedKeyIds[0]);
  const currentProtState = selectedFirst?.isAnalog
    ? keyStates[selectedFirst.physicalIndex]
    : undefined;
  const displaySens = currentProtState?.protectionSensitivity ?? protectionSensitivity;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="webgg-glass-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">{translate(locale, "web.rapidTapTitle")}</h3>
          <label className="flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={rapidTapEnabled}
              onChange={(e) => onToggleRapidTap(e.target.checked)}
            />
            <span>{rapidTapEnabled ? "ON" : "OFF"}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label htmlFor={keyAId} className="space-y-1">
            <span className="webgg-muted font-semibold">Key A</span>
            <select
              id={keyAId}
              className="webgg-btn w-full px-2 py-1.5"
              value={newHidA}
              onChange={(e) => setNewHidA(Number(e.target.value))}
            >
              {ANALOG_KEYS.map((k) => (
                <option key={`a-${k.id}`} value={k.hidUsage}>
                  {k.label} (0x{k.hidUsage.toString(16).toUpperCase()})
                </option>
              ))}
            </select>
          </label>

          <label htmlFor={keyBId} className="space-y-1">
            <span className="webgg-muted font-semibold">Key B</span>
            <select
              id={keyBId}
              className="webgg-btn w-full px-2 py-1.5"
              value={newHidB}
              onChange={(e) => setNewHidB(Number(e.target.value))}
            >
              {ANALOG_KEYS.map((k) => (
                <option key={`b-${k.id}`} value={k.hidUsage}>
                  {k.label} (0x{k.hidUsage.toString(16).toUpperCase()})
                </option>
              ))}
            </select>
          </label>

          <label htmlFor={modeId} className="space-y-1">
            <span className="webgg-muted font-semibold">
              {locale === "tr" ? "Öncelik Modu" : "Priority Mode"}
            </span>
            <select
              id={modeId}
              className="webgg-btn w-full px-2 py-1.5"
              value={newMode}
              onChange={(e) => setNewMode(Number(e.target.value))}
            >
              <option value={0}>{translate(locale, "web.rapidTapModeLastInput")}</option>
              <option value={1}>{translate(locale, "web.rapidTapModeFirstInput")}</option>
              <option value={2}>{translate(locale, "web.rapidTapModeKeyA")}</option>
              <option value={3}>{translate(locale, "web.rapidTapModeKeyB")}</option>
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="webgg-btn px-3 py-1.5"
            data-variant="primary"
            disabled={rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS}
            onClick={handleAddPair}
          >
            {translate(locale, "web.rapidTapAddPair")}
          </button>
          <StatusPill tone={rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS ? "warn" : "neutral"}>
            {rapidTapPairs.length}/{APEX_RAPID_TAP_MAX_PAIRS}
          </StatusPill>
        </div>

        {pairError && (
          <p className="webgg-inline-alert font-semibold" role="alert">
            {pairError}
          </p>
        )}

        <div className="space-y-1.5">
          {rapidTapPairs.length === 0 ? (
            <p className="webgg-muted">
              {locale === "tr" ? "Henüz SOCD çifti eklenmedi." : "No SOCD pairs configured yet."}
            </p>
          ) : (
            rapidTapPairs.map((pair, idx) => (
              <div
                key={`${pair.hidA}-${pair.hidB}`}
                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-current/15"
              >
                <div className="font-mono font-semibold">
                  #{idx + 1} · {labelForHid(pair.hidA)} ↔ {labelForHid(pair.hidB)} ·{" "}
                  <span className="webgg-muted">{modeLabel(pair.mode)}</span>
                </div>
                <button
                  type="button"
                  className="webgg-btn px-2 py-1"
                  onClick={() => {
                    setPairError(null);
                    onChangeRapidTapPairs(
                      rapidTapEnabled,
                      rapidTapPairs.filter((_, pIdx) => pIdx !== idx),
                    );
                  }}
                >
                  {translate(locale, "web.rapidTapRemovePair")}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="webgg-glass-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Protection Mode</h3>
          <label className="flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={protectionEnabled}
              onChange={(e) => onChangeProtection(e.target.checked)}
            />
            <span>{protectionEnabled ? "ON" : "OFF"}</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor={protSensId} className="font-semibold">
              {translate(locale, "web.protectionSensitivity")}
            </label>
            <strong className="font-mono tabular-nums">{displaySens}</strong>
          </div>
          <input
            id={protSensId}
            type="range"
            min={0}
            max={255}
            step={1}
            value={displaySens}
            onChange={(e) =>
              onChangeProtectionDetails(Number(e.target.value), protectionDurationMs)
            }
            className="w-full"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor={protDurId} className="font-semibold">
              {translate(locale, "web.protectionDurationMs")}
            </label>
            <strong className="font-mono tabular-nums">{protectionDurationMs} ms</strong>
          </div>
          <input
            id={protDurId}
            type="number"
            min={0}
            max={10000}
            step={10}
            value={protectionDurationMs}
            onChange={(e) =>
              onChangeProtectionDetails(
                displaySens,
                Math.max(0, Math.min(10000, Number(e.target.value) || 0)),
              )
            }
            className="webgg-btn w-full px-2.5 py-1.5 font-mono tabular-nums"
          />
        </div>
      </div>
    </div>
  );
}
