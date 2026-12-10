import { type Locale, translate } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
  type RgbColor,
  type Schema19KeyBindingEntry,
} from "@webgg/drivers";
import {
  type PerKeyRgbEffectSpec,
  type StreamingPolicyMode,
  shouldPauseLiveStream,
} from "@webgg/effects";
import { useId, useMemo, useState } from "react";
import {
  GlassCard,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { ApexKeybindingsTab, ApexPerKeyRgbTab } from "./ApexBindingsAndRgbPanels.js";
import {
  ApexDualActuationSection,
  ApexRapidTapProtectionTab,
  type DualActuationUpdate,
  type RapidTapPair,
} from "./ApexDualAndSocdPanels.js";
import { ApexOledTab } from "./ApexOledTab.js";
import { IsoUkKeyboardMap } from "./IsoUkKeyboardMap.js";

export type ApexStudioTabId = "actuation" | "socd" | "bindings" | "rgb" | "oled";

export interface ApexAnalogAndOledPanelProps {
  readonly locale: Locale;
  readonly activeSlot: number;
  readonly profileName: string;
  readonly selectedKeyIds: readonly string[];
  readonly keyStates: readonly DecodedSchema19KeyState[];
  readonly currentActuationTenthsMm: number;
  readonly currentRtEnabled: boolean;
  readonly currentRtTenthsMm: number;
  readonly currentProtectionEnabled: boolean;
  readonly rapidTapEnabled: boolean;
  readonly oledBitmap640: Uint8Array;
  readonly pollingByte?: number | undefined;
  readonly protectionDurationMs?: number | undefined;
  readonly primaryBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly fnMetaBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly rapidTapPairs?: readonly RapidTapPair[] | undefined;
  readonly perKeyRgb?: Readonly<Record<string, RgbColor>> | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly streamingActive?: boolean | undefined;
  readonly streamingPaused?: boolean | undefined;
  readonly batteryPercent?: number | null | undefined;
  readonly isCharging?: boolean | undefined;
  readonly onSelectKeys: (ids: readonly string[]) => void;
  readonly onChangeSlot: (slot: number) => void;
  readonly onChangeActuation: (tenthsMm: number) => void;
  readonly onChangeRapidTrigger: (enabled: boolean, tenthsMm: number) => void;
  readonly onChangeProtection: (enabled: boolean) => void;
  readonly onToggleRapidTap: (enabled: boolean) => void;
  readonly onOledChange: (bitmap640: Uint8Array) => void;
  readonly onSendTemporaryOled?: ((bitmap640: Uint8Array) => void) | undefined;
  readonly onRestoreOled?: (() => void) | undefined;
  readonly onChangeDualActuation?: ((patch: DualActuationUpdate) => void) | undefined;
  readonly onChangeRapidTapPairs?:
    | ((enabled: boolean, pairs: readonly RapidTapPair[]) => void)
    | undefined;
  readonly onChangeProtectionDetails?:
    | ((sensitivity: number, durationMs: number) => void)
    | undefined;
  readonly onChangeKeyBinding?:
    | ((layer: "primary" | "fnMeta", fnCode: number, param0: number) => void)
    | undefined;
  readonly onChangePollingByte?: ((pollingByte: number) => void) | undefined;
  readonly onChangePerKeyRgb?:
    | ((rgbMap: Readonly<Record<string, RgbColor>>, spec: PerKeyRgbEffectSpec) => void)
    | undefined;
  readonly onReleaseTemporaryRgb?: (() => void) | undefined;
  readonly onChangeStreamingPolicy?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onToggleStreaming?: ((active: boolean) => void) | undefined;
}

export function ApexAnalogAndOledPanel({
  locale,
  activeSlot,
  profileName,
  selectedKeyIds,
  keyStates,
  currentActuationTenthsMm,
  currentRtEnabled,
  currentRtTenthsMm,
  currentProtectionEnabled,
  rapidTapEnabled,
  oledBitmap640,
  pollingByte,
  protectionDurationMs,
  primaryBindings,
  fnMetaBindings,
  rapidTapPairs,
  perKeyRgb,
  streamingPolicy,
  streamingActive,
  streamingPaused,
  batteryPercent = null,
  isCharging = false,
  onSelectKeys,
  onChangeSlot,
  onChangeActuation,
  onChangeRapidTrigger,
  onChangeProtection,
  onToggleRapidTap,
  onOledChange,
  onSendTemporaryOled,
  onRestoreOled,
  onChangeDualActuation,
  onChangeRapidTapPairs,
  onChangeProtectionDetails,
  onChangeKeyBinding,
  onChangePollingByte,
  onChangePerKeyRgb,
  onReleaseTemporaryRgb,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: ApexAnalogAndOledPanelProps) {
  const tabPrefix = useId();
  const [activeTab, setActiveTab] = useState<ApexStudioTabId>("actuation");

  // Local fallbacks when optional Wave 2.5 callbacks are not supplied (e.g. Storybook / unit tests)
  const [localDualMap, setLocalDualMap] = useState<
    Record<
      number,
      {
        enabled: boolean;
        secondaryTenthsMm: number;
        consumeFirst: boolean;
        secondaryAction: Omit<Schema19KeyBindingEntry, "physicalIndex">;
      }
    >
  >({});
  const [localPairs, setLocalPairs] = useState<readonly RapidTapPair[]>([
    { hidA: 0x04, hidB: 0x07, mode: 0 },
  ]);
  const [localProtSens, setLocalProtSens] = useState(20);
  const [localProtDur, setLocalProtDur] = useState(120);
  const [localPollingByte, setLocalPollingByte] = useState(0x01);
  const [localPerKeyRgb, setLocalPerKeyRgb] = useState<Readonly<Record<string, RgbColor>>>({});
  const [localPolicy, setLocalPolicy] = useState<StreamingPolicyMode>("smartBattery");
  const [localStreamingActive, setLocalStreamingActive] = useState(false);
  const [localPrimaryBindings, setLocalPrimaryBindings] = useState<Schema19KeyBindingEntry[]>([]);
  const [localFnMetaBindings, setLocalFnMetaBindings] = useState<Schema19KeyBindingEntry[]>([]);

  const effectivePolicy = streamingPolicy ?? localPolicy;
  const effectiveStreamingActive = streamingActive ?? localStreamingActive;
  const effectivePaused =
    streamingPaused ??
    shouldPauseLiveStream({
      policy: effectivePolicy,
      documentHidden: typeof document !== "undefined" ? document.hidden : false,
      batteryPercent,
      isCharging,
    });

  const selectedAnalogIndices = useMemo(() => {
    const out: number[] = [];
    for (const id of selectedKeyIds) {
      const desc = ISO_UK_TKL_88_KEYS.find((k) => k.id === id);
      if (desc?.isAnalog) out.push(desc.physicalIndex);
    }
    return out;
  }, [selectedKeyIds]);

  const firstAnalogIdx = selectedAnalogIndices[0] ?? 16;
  const firstKeyState = keyStates[firstAnalogIdx];
  const localDualEntry = localDualMap[firstAnalogIdx];
  const dualEnabled = firstKeyState?.dualActuationEnabled ?? localDualEntry?.enabled ?? false;
  const dualSecondaryTenths =
    firstKeyState?.secondaryActuationTenthsMm ?? localDualEntry?.secondaryTenthsMm ?? 36;
  const dualConsumeFirst = firstKeyState?.dualConsumeFirst ?? localDualEntry?.consumeFirst ?? false;
  const dualSecondaryAction = firstKeyState?.secondaryAction ?? localDualEntry?.secondaryAction;

  const dualActiveCount = useMemo(() => {
    const fromProps = keyStates.filter((k) => Boolean(k.dualActuationEnabled)).length;
    if (fromProps > 0) return fromProps;
    return Object.values(localDualMap).filter((v) => v.enabled).length;
  }, [keyStates, localDualMap]);

  const effectivePairs = rapidTapPairs ?? localPairs;
  const effectiveProtDur = protectionDurationMs ?? localProtDur;
  const effectivePollingByte = pollingByte ?? localPollingByte;
  const effectivePerKeyRgb = perKeyRgb ?? localPerKeyRgb;
  const effectivePrimaryBindings = primaryBindings ?? localPrimaryBindings;
  const effectiveFnMetaBindings = fnMetaBindings ?? localFnMetaBindings;

  const tabs: readonly StudioTabItem<ApexStudioTabId>[] = [
    { id: "actuation", label: translate(locale, "web.tabApexActuation") },
    { id: "socd", label: "Rapid Tap (SOCD) & Protection" },
    { id: "bindings", label: translate(locale, "web.tabApexBindings") },
    { id: "rgb", label: translate(locale, "web.tabApexRgb") },
    { id: "oled", label: translate(locale, "web.tabApexOled") },
  ];

  const handleDualChange = (patch: DualActuationUpdate) => {
    if (onChangeDualActuation) {
      onChangeDualActuation(patch);
      return;
    }
    setLocalDualMap((prev) => {
      const next = { ...prev };
      let currentCount = Object.values(next).filter((v) => v.enabled).length;
      for (const idx of selectedAnalogIndices) {
        const wasOn = Boolean(next[idx]?.enabled);
        if (patch.enabled && !wasOn && currentCount >= 8) continue;
        if (patch.enabled && !wasOn) currentCount += 1;
        if (!patch.enabled && wasOn) currentCount -= 1;
        next[idx] = {
          enabled: patch.enabled,
          secondaryTenthsMm: patch.secondaryTenthsMm,
          consumeFirst: patch.consumeFirst,
          secondaryAction: patch.secondaryAction,
        };
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">
              Apex Pro TKL Wireless Gen 3 — {profileName || `Slot ${activeSlot}`}
            </h2>
            <p className="text-xs webgg-muted">
              {locale === "tr"
                ? "Shift + tık ile çoklu tuş seçin; Actuation (0.1–4.0 mm) ve Rapid Trigger canlı RAM önizleme olarak akar."
                : "Shift + click for multi-key selection; Actuation (0.1–4.0 mm) and Rapid Trigger stream as live RAM preview."}
            </p>
          </div>

          <fieldset
            className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
            aria-label="Profil Slotu"
          >
            {[1, 2, 3, 4, 5].map((slot) => (
              <button
                key={slot}
                type="button"
                className="webgg-btn px-2.5 py-1 tabular-nums"
                data-active={activeSlot === slot ? "true" : "false"}
                onClick={() => onChangeSlot(slot)}
              >
                Slot {slot}
              </button>
            ))}
          </fieldset>
        </div>

        <IsoUkKeyboardMap
          locale={locale}
          selectedKeyIds={selectedKeyIds}
          keyStates={keyStates}
          onSelectKeys={onSelectKeys}
        />

        <StudioTabBar
          ariaLabel={locale === "tr" ? "Apex Pro Stüdyo Sekmeleri" : "Apex Pro Studio Tabs"}
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          idPrefix={tabPrefix}
        />
      </GlassCard>

      {activeTab === "actuation" && (
        <div
          id={`${tabPrefix}-panel-actuation`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-actuation`}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {locale === "tr"
                  ? "Analog Eşik & Rapid Trigger"
                  : "Analog Actuation & Rapid Trigger"}
              </h3>
              <StatusPill tone="local">
                {selectedKeyIds.slice(0, 4).join(", ")}
                {selectedKeyIds.length > 4 ? ` +${selectedKeyIds.length - 4}` : ""}
              </StatusPill>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <label htmlFor="apex-actuation-slider" className="font-semibold">
                  {locale === "tr" ? "Actuation Noktası" : "Actuation Point"}
                </label>
                <strong className="font-mono tabular-nums text-sm">
                  {(currentActuationTenthsMm / 10).toFixed(1)} mm
                </strong>
              </div>
              <input
                id="apex-actuation-slider"
                type="range"
                min={1}
                max={40}
                step={1}
                value={currentActuationTenthsMm}
                onChange={(e) => onChangeActuation(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-2 p-3 rounded-xl border border-current/15 text-xs">
              <label className="flex items-center justify-between cursor-pointer font-semibold">
                <span>Rapid Trigger</span>
                <input
                  type="checkbox"
                  checked={currentRtEnabled}
                  onChange={(e) => onChangeRapidTrigger(e.target.checked, currentRtTenthsMm)}
                />
              </label>
              {currentRtEnabled && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between">
                    <label htmlFor="apex-rt-slider">
                      {locale === "tr" ? "RT Hassasiyeti" : "RT Sensitivity"}
                    </label>
                    <strong className="font-mono tabular-nums">
                      {(currentRtTenthsMm / 10).toFixed(1)} mm
                    </strong>
                  </div>
                  <input
                    id="apex-rt-slider"
                    type="range"
                    min={1}
                    max={40}
                    step={1}
                    value={currentRtTenthsMm}
                    onChange={(e) => onChangeRapidTrigger(true, Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center justify-between p-2.5 rounded-xl border border-current/15 cursor-pointer font-semibold">
                <span>Protection Mode</span>
                <input
                  type="checkbox"
                  checked={currentProtectionEnabled}
                  onChange={(e) => onChangeProtection(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-xl border border-current/15 cursor-pointer font-semibold">
                <span>Rapid Tap (SOCD)</span>
                <input
                  type="checkbox"
                  checked={rapidTapEnabled}
                  onChange={(e) => onToggleRapidTap(e.target.checked)}
                />
              </label>
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <ApexDualActuationSection
              locale={locale}
              activeCount={dualActiveCount}
              enabled={dualEnabled}
              secondaryTenthsMm={dualSecondaryTenths}
              consumeFirst={dualConsumeFirst}
              secondaryAction={dualSecondaryAction}
              onChange={handleDualChange}
            />
          </GlassCard>
        </div>
      )}

      {activeTab === "socd" && (
        <div
          id={`${tabPrefix}-panel-socd`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-socd`}
        >
          <ApexRapidTapProtectionTab
            locale={locale}
            selectedKeyIds={selectedKeyIds}
            keyStates={keyStates}
            rapidTapEnabled={rapidTapEnabled}
            rapidTapPairs={effectivePairs}
            protectionEnabled={currentProtectionEnabled}
            protectionSensitivity={localProtSens}
            protectionDurationMs={effectiveProtDur}
            onToggleRapidTap={onToggleRapidTap}
            onChangeRapidTapPairs={(enabled, pairs) => {
              if (onChangeRapidTapPairs) {
                onChangeRapidTapPairs(enabled, pairs);
              } else {
                setLocalPairs(pairs);
              }
            }}
            onChangeProtection={onChangeProtection}
            onChangeProtectionDetails={(sens, dur) => {
              if (onChangeProtectionDetails) {
                onChangeProtectionDetails(sens, dur);
              } else {
                setLocalProtSens(sens);
                setLocalProtDur(dur);
              }
            }}
          />
        </div>
      )}

      {activeTab === "bindings" && (
        <div
          id={`${tabPrefix}-panel-bindings`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-bindings`}
        >
          <ApexKeybindingsTab
            locale={locale}
            selectedKeyIds={selectedKeyIds}
            primaryBindings={effectivePrimaryBindings}
            fnMetaBindings={effectiveFnMetaBindings}
            pollingByte={effectivePollingByte}
            onChangeKeyBinding={(layer, fnCode, param0) => {
              if (onChangeKeyBinding) {
                onChangeKeyBinding(layer, fnCode, param0);
                return;
              }
              const firstKey = ISO_UK_TKL_88_KEYS.find((k) => k.id === selectedKeyIds[0]);
              const phys = firstKey?.physicalIndex ?? 0;
              const entry: Schema19KeyBindingEntry = {
                physicalIndex: phys,
                fnCode,
                param0,
                extraBytes: [0, 0, 0],
              };
              if (layer === "primary") {
                setLocalPrimaryBindings((prev) => [
                  ...prev.filter((b) => b.physicalIndex !== phys),
                  entry,
                ]);
              } else {
                setLocalFnMetaBindings((prev) => [
                  ...prev.filter((b) => b.physicalIndex !== phys),
                  entry,
                ]);
              }
            }}
            onChangePollingByte={(byte) => {
              if (onChangePollingByte) {
                onChangePollingByte(byte);
              } else {
                setLocalPollingByte(byte);
              }
            }}
          />
        </div>
      )}

      {activeTab === "rgb" && (
        <div id={`${tabPrefix}-panel-rgb`} role="tabpanel" aria-labelledby={`${tabPrefix}-tab-rgb`}>
          <ApexPerKeyRgbTab
            locale={locale}
            selectedKeyIds={selectedKeyIds}
            perKeyRgb={effectivePerKeyRgb}
            streamingPolicy={effectivePolicy}
            streamingActive={effectiveStreamingActive}
            streamingPaused={effectivePaused}
            onChangePerKeyRgb={(rgbMap, spec) => {
              if (onChangePerKeyRgb) {
                onChangePerKeyRgb(rgbMap, spec);
              } else {
                setLocalPerKeyRgb(rgbMap);
              }
            }}
            onChangeStreamingPolicy={(p) => {
              if (onChangeStreamingPolicy) onChangeStreamingPolicy(p);
              else setLocalPolicy(p);
            }}
            onToggleStreaming={(active) => {
              if (onToggleStreaming) onToggleStreaming(active);
              else setLocalStreamingActive(active);
            }}
            onReleaseToHardware={() => {
              onReleaseTemporaryRgb?.();
            }}
          />
        </div>
      )}

      {activeTab === "oled" && (
        <div
          id={`${tabPrefix}-panel-oled`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-oled`}
        >
          <ApexOledTab
            locale={locale}
            oledBitmap640={oledBitmap640}
            currentActuationTenthsMm={currentActuationTenthsMm}
            batteryPercent={batteryPercent}
            isCharging={isCharging}
            streamingPolicy={effectivePolicy}
            streamingActive={effectiveStreamingActive}
            streamingPaused={effectivePaused}
            onOledChange={onOledChange}
            onSendTemporaryOled={onSendTemporaryOled}
            onRestoreOled={onRestoreOled}
            onChangeStreamingPolicy={(p) => {
              if (onChangeStreamingPolicy) onChangeStreamingPolicy(p);
              else setLocalPolicy(p);
            }}
            onToggleStreaming={(active) => {
              if (onToggleStreaming) onToggleStreaming(active);
              else setLocalStreamingActive(active);
            }}
          />
        </div>
      )}
    </div>
  );
}
