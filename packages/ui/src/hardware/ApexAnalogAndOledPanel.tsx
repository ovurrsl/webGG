import { Button, Card, Chip, Separator, Surface } from "@heroui/react";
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
import { Zap } from "lucide-react";
import { useMemo, useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  HeroSwitch,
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
  const [activeTab, setActiveTab] = useState<ApexStudioTabId>("actuation");
  const [focusZone, setFocusZone] = useState<"actuation" | "rt" | "perKey">("actuation");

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
  const [testDepthTenths, setTestDepthTenths] = useState(14);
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
      <Card className="card--secondary p-1">
        <Card.Content className="px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <DeviceProductImage
                family="keyboard-apex-pro-gen3"
                category="keyboard"
                displayName="Apex Pro TKL Wireless Gen 3"
                sizeClass="h-10 w-14 shrink-0"
                variant="framed"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    {`Apex Pro TKL Wireless Gen 3 — ${profileName || `Slot ${activeSlot}`}`}
                  </h2>
                  <Chip size="sm" variant="soft" color="accent">
                    <Chip.Label className="font-mono text-[10px] font-semibold">
                      {locale === "tr" ? "Tüm Apex Pro cihazları" : "All Apex Pro devices"}
                    </Chip.Label>
                  </Chip>
                </div>
                <p className="text-xs text-muted truncate">
                  {locale === "tr"
                    ? "Shift + tık ile çoklu tuş seçin; Actuation (0.1–4.0 mm) ve Rapid Trigger canlı RAM önizleme olarak akar."
                    : "Shift + click for multi-key selection; Actuation (0.1–4.0 mm) and Rapid Trigger stream as live RAM preview."}
                </p>
              </div>
            </div>

            <fieldset
              className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
              aria-label="Profil Slotu"
            >
              {[1, 2, 3, 4, 5].map((slot) => (
                <Button
                  key={slot}
                  size="sm"
                  variant={activeSlot === slot ? "primary" : "secondary"}
                  className="tabular-nums"
                  onPress={() => onChangeSlot(slot)}
                >
                  Slot {slot}
                </Button>
              ))}
            </fieldset>
          </div>
        </Card.Content>
        <Separator />
        <Card.Content className="px-3 py-1.5">
          <StudioTabBar
            ariaLabel={locale === "tr" ? "Apex Pro Stüdyo Sekmeleri" : "Apex Pro Studio Tabs"}
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </Card.Content>
      </Card>

      {activeTab === "actuation" && (
        <div className="webgg-kb-grid">
          <div className="space-y-4">
            <Card
              className={
                focusZone === "actuation" || focusZone === "rt" ? "p-1 webgg-glass-hl" : "p-1"
              }
            >
              <GlassBandHeader
                tone="indigo"
                icon={<Zap className="h-4 w-4 text-white" aria-hidden="true" />}
                title={
                  locale === "tr"
                    ? "Analog Eşik & Rapid Trigger"
                    : "Analog Actuation & Rapid Trigger"
                }
                actions={
                  <StatusPill tone="local">
                    {selectedKeyIds.slice(0, 4).join(", ")}
                    {selectedKeyIds.length > 4 ? ` +${selectedKeyIds.length - 4}` : ""}
                  </StatusPill>
                }
              />

              <Card.Content className="space-y-4 pt-3">
                <HeroSlider
                  label={locale === "tr" ? "Actuation Noktası" : "Actuation Point"}
                  min={1}
                  max={40}
                  step={1}
                  value={currentActuationTenthsMm}
                  displayValue={`${(currentActuationTenthsMm / 10).toFixed(1)} mm`}
                  onChange={onChangeActuation}
                />

                <Surface variant="secondary" className="rounded-2xl p-3 space-y-3 text-xs">
                  <HeroSwitch
                    label="Rapid Trigger"
                    checked={currentRtEnabled}
                    onChange={(checked) => onChangeRapidTrigger(checked, currentRtTenthsMm)}
                  />
                  {currentRtEnabled && (
                    <HeroSlider
                      label={locale === "tr" ? "RT Hassasiyeti" : "RT Sensitivity"}
                      min={1}
                      max={40}
                      step={1}
                      value={currentRtTenthsMm}
                      displayValue={`${(currentRtTenthsMm / 10).toFixed(1)} mm`}
                      onChange={(val) => onChangeRapidTrigger(true, val)}
                    />
                  )}
                </Surface>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <Surface variant="secondary" className="rounded-2xl p-3">
                    <HeroSwitch
                      label="Protection Mode"
                      checked={currentProtectionEnabled}
                      onChange={onChangeProtection}
                    />
                  </Surface>
                  <Surface variant="secondary" className="rounded-2xl p-3">
                    <HeroSwitch
                      label="Rapid Tap (SOCD)"
                      checked={rapidTapEnabled}
                      onChange={onToggleRapidTap}
                    />
                  </Surface>
                </div>
              </Card.Content>
            </Card>

            <Card className="p-1">
              <Card.Content>
                <ApexDualActuationSection
                  locale={locale}
                  activeCount={dualActiveCount}
                  enabled={dualEnabled}
                  secondaryTenthsMm={dualSecondaryTenths}
                  consumeFirst={dualConsumeFirst}
                  secondaryAction={dualSecondaryAction}
                  onChange={handleDualChange}
                />
              </Card.Content>
            </Card>
          </div>

          <div className="space-y-4">
            <div className="relative flex flex-col items-center justify-center py-4 sm:py-6">
              <div className="webgg-hero-core" aria-hidden="true" />
              <div className="webgg-hero-ring" aria-hidden="true" />
              <svg
                className="webgg-stage-contour"
                viewBox="0 0 560 220"
                fill="none"
                aria-hidden="true"
              >
                <ellipse
                  cx="280"
                  cy="122"
                  rx="246"
                  ry="66"
                  stroke="rgba(125,211,252,0.16)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <ellipse
                  cx="280"
                  cy="122"
                  rx="178"
                  ry="42"
                  stroke="rgba(124,140,255,0.22)"
                  strokeWidth="1"
                />
              </svg>

              <DeviceProductImage
                family="keyboard-apex-pro-gen3"
                category="keyboard"
                displayName="Apex Pro TKL Wireless Gen 3"
                sizeClass="h-44 w-full max-w-md sm:h-56 webgg-hero-prod relative z-10"
                variant="floating"
              />

              <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mt-3">
                <button
                  type="button"
                  className="webgg-callout-btn"
                  data-active={focusZone === "rt" ? "true" : "false"}
                  onClick={() => setFocusZone("rt")}
                >
                  RAPID TRIGGER · {(currentRtTenthsMm / 10).toFixed(1)} mm
                </button>
                <button
                  type="button"
                  className="webgg-callout-btn"
                  data-active="false"
                  onClick={() => setActiveTab("socd")}
                >
                  RAPID TAP (SOCD)
                </button>
                <button
                  type="button"
                  className="webgg-callout-btn"
                  data-active={focusZone === "perKey" ? "true" : "false"}
                  onClick={() => setFocusZone("perKey")}
                >
                  {locale === "tr" ? "TUŞ ÖZETİ" : "PER-KEY"}
                </button>
                <button
                  type="button"
                  className="webgg-callout-btn"
                  data-active="false"
                  onClick={() => setActiveTab("oled")}
                >
                  {locale === "tr" ? "OLED EKRAN" : "OLED SCREEN"}
                </button>
              </div>
            </div>

            <Card className="p-1">
              <GlassBandHeader
                tone="indigo"
                title={
                  locale === "tr"
                    ? "Tuş Haritası · ISO UK (68 Analog)"
                    : "Key Map · ISO UK (68 Analog)"
                }
                subtitle={`${selectedKeyIds.length} ${locale === "tr" ? "seçili" : "selected"}`}
              />
              <Card.Content className="pt-3">
                <IsoUkKeyboardMap
                  locale={locale}
                  selectedKeyIds={selectedKeyIds}
                  keyStates={keyStates}
                  onSelectKeys={onSelectKeys}
                />
              </Card.Content>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className={focusZone === "perKey" ? "p-1 webgg-glass-hl" : "p-1"}>
              <GlassBandHeader
                tone="cyan"
                title={locale === "tr" ? "Engine · Tuş Başına Özet" : "Engine · Per-Key Summary"}
                subtitle={`${Math.min(4, Math.max(1, selectedAnalogIndices.length))} ${
                  locale === "tr" ? "tuş" : "keys"
                }`}
              />
              <Card.Content className="space-y-2 pt-3 text-xs">
                {(selectedAnalogIndices.length > 0 ? selectedAnalogIndices : [16, 4, 22, 7])
                  .slice(0, 4)
                  .map((physIdx) => {
                    const desc = ISO_UK_TKL_88_KEYS.find((k) => k.physicalIndex === physIdx);
                    const st = keyStates[physIdx];
                    const mm = ((st?.actuationTenthsMm ?? currentActuationTenthsMm) / 10).toFixed(
                      1,
                    );
                    const rtOn = st?.rtEnabled ?? currentRtEnabled;
                    const protOn = st?.protectionEnabled ?? currentProtectionEnabled;
                    return (
                      <Surface
                        key={physIdx}
                        variant="secondary"
                        className="rounded-xl p-2 border border-border grid grid-cols-4 items-center gap-1.5"
                      >
                        <span className="font-mono font-bold text-center">
                          {desc?.label ?? `K${physIdx}`}
                        </span>
                        <span className="font-mono text-center text-success font-semibold">
                          {mm} mm
                        </span>
                        <Button
                          size="sm"
                          variant={rtOn ? "primary" : "tertiary"}
                          aria-label={`${desc?.label ?? physIdx} Rapid Trigger`}
                          onPress={() => onChangeRapidTrigger(!rtOn, currentRtTenthsMm)}
                        >
                          {rtOn ? "⚡ RT" : "RT Off"}
                        </Button>
                        <Button
                          size="sm"
                          variant={protOn ? "secondary" : "tertiary"}
                          aria-label={`${desc?.label ?? physIdx} Protection`}
                          onPress={() => onChangeProtection(!protOn)}
                        >
                          {protOn ? "Koruma" : "Normal"}
                        </Button>
                      </Surface>
                    );
                  })}
              </Card.Content>
            </Card>

            <Card className="p-1">
              <GlassBandHeader
                tone="green"
                title={
                  locale === "tr" ? "Switch Basma Derinliği Önizlemesi" : "Switch Depth Preview"
                }
                subtitle={
                  testDepthTenths >= currentActuationTenthsMm
                    ? locale === "tr"
                      ? "Etkin"
                      : "Actuated"
                    : locale === "tr"
                      ? "Beklemede"
                      : "Above Point"
                }
              />
              <Card.Content className="flex items-center gap-4 pt-3 text-xs">
                <div
                  className="relative w-12 h-40 rounded-xl border border-border bg-surface-secondary overflow-hidden shrink-0"
                  role="img"
                  aria-label={
                    locale === "tr"
                      ? `Switch basma derinliği ${(testDepthTenths / 10).toFixed(1)} mm`
                      : `Switch depth ${(testDepthTenths / 10).toFixed(1)} mm`
                  }
                >
                  <div
                    className="absolute inset-x-0 top-0 transition-all"
                    style={{
                      height: `${(testDepthTenths / 40) * 100}%`,
                      background:
                        testDepthTenths >= currentActuationTenthsMm
                          ? "linear-gradient(180deg, rgba(142,140,255,0.35), #34d399)"
                          : "linear-gradient(180deg, rgba(142,140,255,0.22), #8e8cff)",
                    }}
                  />
                  <div
                    className="absolute inset-x-0 h-0.5 bg-white"
                    style={{ top: `${(currentActuationTenthsMm / 40) * 100}%` }}
                  />
                </div>
                <div className="flex-1 space-y-3 min-w-0">
                  <div className="font-mono text-2xl font-bold tabular-nums">
                    {(testDepthTenths / 10).toFixed(1)} mm
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Basışı Dene (mm)" : "Test Key Press (mm)"}
                    min={0}
                    max={40}
                    step={1}
                    value={testDepthTenths}
                    displayValue={`${(testDepthTenths / 10).toFixed(1)} mm`}
                    onChange={setTestDepthTenths}
                  />
                  <p className="text-[11px] text-muted">
                    {locale === "tr"
                      ? `Beyaz çizgi aktivasyon eşiği (${(currentActuationTenthsMm / 10).toFixed(1)} mm).`
                      : `White line marks actuation point (${(currentActuationTenthsMm / 10).toFixed(1)} mm).`}
                  </p>
                </div>
              </Card.Content>
            </Card>
          </div>
        </div>
      )}

      {activeTab !== "actuation" && activeTab !== "oled" && (
        <Card className="p-1">
          <GlassBandHeader
            tone="indigo"
            title={
              locale === "tr" ? "Tuş Haritası · ISO UK (68 Analog)" : "Key Map · ISO UK (68 Analog)"
            }
            subtitle={`${selectedKeyIds.length} ${locale === "tr" ? "seçili" : "selected"}`}
          />
          <Card.Content className="pt-3">
            <IsoUkKeyboardMap
              locale={locale}
              selectedKeyIds={selectedKeyIds}
              keyStates={keyStates}
              onSelectKeys={onSelectKeys}
            />
          </Card.Content>
        </Card>
      )}

      {activeTab === "socd" && (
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
      )}

      {activeTab === "bindings" && (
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
      )}

      {activeTab === "rgb" && (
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
      )}

      {activeTab === "oled" && (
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
      )}
    </div>
  );
}
