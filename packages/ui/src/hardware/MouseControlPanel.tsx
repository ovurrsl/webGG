import {
  type Aerox3ButtonSlotBinding,
  DEFAULT_AEROX3_BUTTON_SLOTS,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  type Locale,
  type MouseButtonSlotWriteInput,
  translate,
} from "@webgg/core";
import type { BatteryState, DpiStage, RgbColor } from "@webgg/drivers";
import { type StreamingPolicyMode, shouldPauseLiveStream } from "@webgg/effects";
import { Activity, MousePointerClick, Palette, SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../components/ui/button.js";
import {
  InsetPillCard,
  MouseSilhouetteStage,
  PollingWaveVisualizer,
  StudioSlider,
} from "../components/ui/dfux-primitives.js";
import {
  NativeConfirmDialog,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { MouseButtonsTab, MouseRgbAndPowerTab } from "./MouseButtonsAndPowerTabs.js";

export type MouseStudioTabId = "dpi" | "buttons" | "rgbPower";

export interface MouseControlPanelProps {
  readonly locale: Locale;
  readonly displayName: string;
  readonly firmware: string | null;
  readonly battery: BatteryState | null;
  readonly firstWriteConfirmed: boolean;
  readonly requiresFirstWriteConfirm?: boolean | undefined;
  readonly allowVariableStages?: boolean | undefined;
  readonly minDpi: number;
  readonly maxDpi: number;
  readonly supportedWirelessRatesHz: readonly number[];
  readonly supportedWiredRatesHz: readonly number[];
  readonly dpiStages: readonly DpiStage[];
  readonly activeDpiIndex: number;
  readonly pollingWirelessHz: number;
  readonly pollingWiredHz: number;
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor];
  readonly buttonSlots: readonly Aerox3ButtonSlotBinding[] | null;
  readonly sleepMinutes?: number | undefined;
  readonly dimSeconds?: number | undefined;
  readonly highEfficiencyMode?: boolean | undefined;
  readonly reactiveColor?: RgbColor | null | undefined;
  readonly startupLighting?: number | undefined;
  readonly rainbowEnabled?: boolean | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly streamingActive?: boolean | undefined;
  readonly streamingPaused?: boolean | undefined;
  readonly onConfirmFirstWrite: () => Promise<void> | void;
  readonly onWriteDpiStages: (
    stages: readonly DpiStage[],
    activeIndex: number,
  ) => Promise<void> | void;
  readonly onWritePollingRate: (wirelessHz: number, wiredHz: number) => Promise<void> | void;
  readonly onWriteRgbZones: (
    zones: readonly [RgbColor, RgbColor, RgbColor],
  ) => Promise<void> | void;
  readonly onCommitFlash: () => Promise<void> | void;
  readonly onWriteButtonMap?:
    | ((slots: readonly MouseButtonSlotWriteInput[]) => Promise<void> | void)
    | undefined;
  readonly onWriteDimTimerSeconds?: ((seconds: number) => Promise<void> | void) | undefined;
  readonly onWriteHighEfficiencyMode?: ((enabled: boolean) => Promise<void> | void) | undefined;
  readonly onWriteSleepTimerMinutes?: ((minutes: number) => Promise<void> | void) | undefined;
  readonly onWriteRainbowEffect?: (() => Promise<void> | void) | undefined;
  readonly onWriteReactiveColor?: ((color: RgbColor | null) => Promise<void> | void) | undefined;
  readonly onWriteStartupLighting?: ((mode: number) => Promise<void> | void) | undefined;
  readonly onChangeStreamingPolicy?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onToggleStreaming?: ((active: boolean) => void) | undefined;
}

const STAGE_SLOT_KEYS = ["s1", "s2", "s3", "s4", "s5"] as const;
const RGB_ZONE_KEYS = ["z1", "z2", "z3"] as const;

export function MouseControlPanel({
  locale,
  displayName,
  firmware,
  battery,
  firstWriteConfirmed,
  requiresFirstWriteConfirm = true,
  allowVariableStages = false,
  minDpi,
  maxDpi,
  supportedWirelessRatesHz,
  supportedWiredRatesHz,
  dpiStages,
  activeDpiIndex,
  pollingWirelessHz,
  pollingWiredHz,
  rgbZones,
  buttonSlots,
  sleepMinutes,
  dimSeconds,
  highEfficiencyMode,
  reactiveColor,
  startupLighting,
  rainbowEnabled,
  streamingPolicy,
  streamingActive,
  streamingPaused,
  onConfirmFirstWrite,
  onWriteDpiStages,
  onWritePollingRate,
  onWriteRgbZones,
  onCommitFlash,
  onWriteButtonMap,
  onWriteDimTimerSeconds,
  onWriteHighEfficiencyMode,
  onWriteSleepTimerMinutes,
  onWriteRainbowEffect,
  onWriteReactiveColor,
  onWriteStartupLighting,
  onChangeStreamingPolicy,
  onToggleStreaming,
}: MouseControlPanelProps) {
  const tabPrefix = useId();
  const lodId = useId();
  const activeStageSliderId = useId();
  const [activeTab, setActiveTab] = useState<MouseStudioTabId>("dpi");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void> | void) | null>(null);
  const [linkXy, setLinkXy] = useState(true);

  const isAerox5 = !allowVariableStages || displayName.toLowerCase().includes("aerox 5");
  const defaultSlots = isAerox5 ? DEFAULT_AEROX5_BUTTON_SLOTS : DEFAULT_AEROX3_BUTTON_SLOTS;

  const [localSlots, setLocalSlots] = useState<readonly Aerox3ButtonSlotBinding[]>(defaultSlots);
  const [localSleep, setLocalSleep] = useState(5);
  const [localDim, setLocalDim] = useState(120);
  const [localHighEff, setLocalHighEff] = useState(false);
  const [localReactive, setLocalReactive] = useState<RgbColor | null>(null);
  const [localStartup, setLocalStartup] = useState(1);
  const [localRainbow, setLocalRainbow] = useState(false);
  const [localPolicy, setLocalPolicy] = useState<StreamingPolicyMode>("smartBattery");
  const [localStreamingActive, setLocalStreamingActive] = useState(false);

  const effectiveSlots = buttonSlots && buttonSlots.length > 0 ? buttonSlots : localSlots;
  const effectivePolicy = streamingPolicy ?? localPolicy;
  const effectiveStreamingActive = streamingActive ?? localStreamingActive;
  const effectivePaused =
    streamingPaused ??
    shouldPauseLiveStream({
      policy: effectivePolicy,
      documentHidden: typeof document !== "undefined" ? document.hidden : false,
      batteryPercent: battery?.percent ?? null,
      isCharging: battery?.isCharging ?? false,
    });

  const runWithGate = (action: () => Promise<void> | void) => {
    if (requiresFirstWriteConfirm && !firstWriteConfirmed) {
      setPendingAction(() => action);
      setConfirmOpen(true);
      return;
    }
    void action();
  };

  const tabs: readonly StudioTabItem<MouseStudioTabId>[] = [
    { id: "dpi", label: translate(locale, "web.tabMouseDpi") },
    { id: "buttons", label: translate(locale, "web.tabMouseButtons") },
    { id: "rgbPower", label: translate(locale, "web.tabMouseRgbPower") },
  ];

  const activeStage = dpiStages[activeDpiIndex] ?? dpiStages[0];
  const currentLod = activeStage?.lod ?? 0;

  return (
    <div className="space-y-4">
      <NativeConfirmDialog
        open={confirmOpen}
        title={translate(locale, "web.mouseConfirmTitle")}
        body={translate(locale, "web.mouseConfirmBody")}
        approveLabel={translate(locale, "web.mouseConfirmApprove")}
        cancelLabel={translate(locale, "web.mouseConfirmCancel")}
        onCancel={() => {
          setConfirmOpen(false);
          setPendingAction(null);
        }}
        onApprove={() => {
          const next = pendingAction;
          setConfirmOpen(false);
          setPendingAction(null);
          void Promise.resolve(onConfirmFirstWrite()).then(() => next?.());
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StudioTabBar
          ariaLabel={locale === "tr" ? "Fare Stüdyo Sekmeleri" : "Mouse Studio Tabs"}
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          idPrefix={tabPrefix}
        />

        <div className="flex flex-wrap items-center gap-2">
          {firmware && firmware !== "—" && (
            <span className="font-mono text-[11px] webgg-muted tabular-nums">FW {firmware}</span>
          )}
          {battery && (battery.percent !== null || battery.isCharging) && (
            <StatusPill tone={battery.isCharging ? "ok" : "neutral"}>
              {battery.percent !== null
                ? `${locale === "tr" ? `%${battery.percent}` : `${battery.percent}%`}${battery.isCharging ? " ⚡" : ""}`
                : `${translate(locale, "web.chargingLabel")} ⚡`}
            </StatusPill>
          )}
          {!requiresFirstWriteConfirm ? (
            <StatusPill tone="ok">{translate(locale, "web.hardwareReadBadge")}</StatusPill>
          ) : (
            <StatusPill tone={firstWriteConfirmed ? "local" : "warn"}>
              {firstWriteConfirmed
                ? translate(locale, "web.localShadowBadge")
                : translate(locale, "web.needsConfirmBadge")}
            </StatusPill>
          )}
        </div>
      </div>

      {activeTab === "dpi" && (
        <div
          id={`${tabPrefix}-panel-dpi`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-dpi`}
          className="dfux-cockpit-3col"
        >
          <div className="space-y-4">
            <InsetPillCard
              title={
                allowVariableStages
                  ? locale === "tr"
                    ? `${dpiStages.length} Kademeli CPI (${minDpi} – ${maxDpi})`
                    : `${dpiStages.length}-Stage CPI (${minDpi} – ${maxDpi})`
                  : locale === "tr"
                    ? `5 Kademeli CPI (${minDpi} – ${maxDpi})`
                    : `5-Stage CPI (${minDpi} – ${maxDpi})`
              }
              icon={<SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
              trailing={
                allowVariableStages && dpiStages.length < 5 ? (
                  <Button
                    size="xs"
                    className="px-2 py-1"
                    onClick={() => {
                      const last = dpiStages[dpiStages.length - 1];
                      const nextVal = Math.min(maxDpi, (last?.x ?? 800) + 400);
                      const nextStages = [
                        ...dpiStages,
                        { x: nextVal, y: nextVal, lod: last?.lod ?? 0 },
                      ];
                      const nextActive = dpiStages.length === 0 ? 0 : activeDpiIndex;
                      runWithGate(() => onWriteDpiStages(nextStages, nextActive));
                    }}
                  >
                    + {translate(locale, "web.addDpiStage")}
                  </Button>
                ) : undefined
              }
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {allowVariableStages && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={linkXy}
                      onChange={(e) => setLinkXy(e.target.checked)}
                    />
                    <span>{translate(locale, "web.mouseLinkXy")}</span>
                  </label>
                )}

                {allowVariableStages && (
                  <label htmlFor={lodId} className="inline-flex items-center gap-1.5 font-semibold">
                    <span>{translate(locale, "web.mouseLodLabel")}:</span>
                    <select
                      id={lodId}
                      aria-label={translate(locale, "web.mouseLodLabel")}
                      className="webgg-btn px-2 py-1"
                      value={currentLod}
                      onChange={(e) => {
                        const nextLod = Number(e.target.value);
                        const updated = dpiStages.map((s) => ({ ...s, lod: nextLod }));
                        runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                      }}
                    >
                      <option value={0}>{translate(locale, "web.mouseLodLow")}</option>
                      <option value={1}>{translate(locale, "web.mouseLodMedium")}</option>
                      <option value={2}>{translate(locale, "web.mouseLodHigh")}</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-xs">
                {dpiStages.slice(0, 5).map((stage, idx) => {
                  const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                  const active = idx === activeDpiIndex;
                  return (
                    <div key={slotKey} className="space-y-1">
                      <button
                        type="button"
                        className="dfux-stage-tile w-full font-mono tabular-nums"
                        data-active={active ? "true" : "false"}
                        onClick={() => runWithGate(() => onWriteDpiStages(dpiStages, idx))}
                      >
                        <span className="text-[10px] webgg-muted">
                          #{idx + 1}
                          <span className="sr-only"> · </span>
                        </span>
                        <span className="text-xs font-bold">{stage.x}</span>
                      </button>
                      {allowVariableStages && dpiStages.length > 1 && (
                        <button
                          type="button"
                          className="webgg-btn w-full py-0.5 font-mono text-[10px]"
                          aria-label={`${translate(locale, "web.removeDpiStage")} #${idx + 1}`}
                          title={translate(locale, "web.removeDpiStage")}
                          onClick={() => {
                            const nextStages = dpiStages.filter((_, sIdx) => sIdx !== idx);
                            const nextActive =
                              activeDpiIndex > idx
                                ? activeDpiIndex - 1
                                : Math.min(activeDpiIndex, nextStages.length - 1);
                            runWithGate(() => onWriteDpiStages(nextStages, nextActive));
                          }}
                        >
                          -
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeStage && (
                <StudioSlider
                  id={activeStageSliderId}
                  label={
                    locale === "tr"
                      ? `Aktif Kademe (#${activeDpiIndex + 1}) CPI`
                      : `Active Stage (#${activeDpiIndex + 1}) CPI`
                  }
                  min={minDpi}
                  max={maxDpi}
                  step={100}
                  unit="CPI"
                  showTicks={true}
                  tickCount={5}
                  leftHint={`${minDpi}`}
                  rightHint={`${maxDpi} CPI`}
                  value={activeStage.x}
                  onChange={(val) => {
                    const updated = dpiStages.map((s, sIdx) =>
                      sIdx === activeDpiIndex
                        ? { ...s, x: val, y: !allowVariableStages || linkXy ? val : s.y }
                        : s,
                    );
                    runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                  }}
                />
              )}

              <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                {dpiStages.slice(0, 5).map((stage, idx) => {
                  const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                  return !allowVariableStages || linkXy ? (
                    <label key={`${slotKey}-in`} className="block space-y-0.5">
                      <span className="webgg-muted block text-center">#{idx + 1}</span>
                      <input
                        type="number"
                        aria-label={`Stage ${idx + 1} CPI`}
                        min={minDpi}
                        max={maxDpi}
                        step={100}
                        value={stage.x}
                        onChange={(e) => {
                          const val = Math.max(
                            minDpi,
                            Math.min(maxDpi, Math.round(Number(e.target.value) / 100) * 100),
                          );
                          const updated = dpiStages.map((s, sIdx) =>
                            sIdx === idx ? { ...s, x: val, y: val } : s,
                          );
                          runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                        }}
                        className="webgg-btn w-full px-1 py-1 font-mono tabular-nums text-center"
                      />
                    </label>
                  ) : (
                    <div key={`${slotKey}-xy`} className="space-y-1">
                      <input
                        type="number"
                        aria-label={`Stage ${idx + 1} X CPI`}
                        min={minDpi}
                        max={maxDpi}
                        step={100}
                        value={stage.x}
                        onChange={(e) => {
                          const val = Math.max(
                            minDpi,
                            Math.min(maxDpi, Math.round(Number(e.target.value) / 100) * 100),
                          );
                          const updated = dpiStages.map((s, sIdx) =>
                            sIdx === idx ? { ...s, x: val } : s,
                          );
                          runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                        }}
                        className="webgg-btn w-full px-1 py-0.5 font-mono tabular-nums text-center"
                      />
                      <input
                        type="number"
                        aria-label={`Stage ${idx + 1} Y CPI`}
                        min={minDpi}
                        max={maxDpi}
                        step={100}
                        value={stage.y}
                        onChange={(e) => {
                          const val = Math.max(
                            minDpi,
                            Math.min(maxDpi, Math.round(Number(e.target.value) / 100) * 100),
                          );
                          const updated = dpiStages.map((s, sIdx) =>
                            sIdx === idx ? { ...s, y: val } : s,
                          );
                          runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                        }}
                        className="webgg-btn w-full px-1 py-0.5 font-mono tabular-nums text-center"
                      />
                    </div>
                  );
                })}
              </div>
            </InsetPillCard>

            <InsetPillCard
              title={locale === "tr" ? "Hızlı Tuş Özeti" : "Button Actions Summary"}
              icon={<MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />}
              trailing={
                <Button size="xs" className="px-2 py-1" onClick={() => setActiveTab("buttons")}>
                  {locale === "tr" ? "Düzenle" : "Edit"} ({effectiveSlots.length})
                </Button>
              }
            >
              <div className="space-y-1.5 text-xs">
                {effectiveSlots.slice(0, 5).map((slot) => (
                  <div
                    key={slot.slotIndex}
                    className="flex items-center justify-between gap-2 rounded-lg border border-current/10 px-2.5 py-1.5"
                  >
                    <span className="webgg-muted truncate">{slot.slotName}</span>
                    <span className="font-mono font-semibold truncate max-w-[140px]">
                      {slot.actionName}
                    </span>
                  </div>
                ))}
              </div>
            </InsetPillCard>
          </div>

          <MouseSilhouetteStage
            locale={locale}
            displayName={displayName}
            isAerox5={isAerox5}
            rgbZones={rgbZones}
            activeDpiIndex={activeDpiIndex}
            dpiStages={dpiStages}
            pollingHz={pollingWirelessHz}
            batteryPercent={battery?.percent ?? null}
            isCharging={battery?.isCharging ?? false}
            sleeping={battery?.connectionState === "connected_sleeping"}
            buttonCount={effectiveSlots.length}
          />

          <div className="space-y-4">
            <InsetPillCard
              title={locale === "tr" ? "Yoklama Hızı & Telemetri" : "Polling Rate & Telemetry"}
              icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              <PollingWaveVisualizer rateHz={pollingWirelessHz} locale={locale} />

              <div className="space-y-3 text-xs">
                <div className="space-y-2">
                  <div className="font-semibold">2.4 GHz Polling Rate</div>
                  <div className="flex flex-wrap gap-1.5">
                    {supportedWirelessRatesHz.map((hz) => (
                      <button
                        key={`wl-${hz}`}
                        type="button"
                        className="dfux-rate-pill px-2.5 py-1.5 font-mono tabular-nums"
                        data-active={pollingWirelessHz === hz ? "true" : "false"}
                        onClick={() => runWithGate(() => onWritePollingRate(hz, pollingWiredHz))}
                      >
                        {hz} Hz
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-current/10">
                  <div className="font-semibold">
                    {locale === "tr"
                      ? "USB-C Kablolu Polling (Max 1000 Hz)"
                      : "USB-C Wired Polling (Max 1000 Hz)"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {supportedWiredRatesHz.map((hz) => (
                      <button
                        key={`wd-${hz}`}
                        type="button"
                        className="dfux-rate-pill px-2.5 py-1.5 font-mono tabular-nums"
                        data-active={pollingWiredHz === hz ? "true" : "false"}
                        onClick={() => runWithGate(() => onWritePollingRate(pollingWirelessHz, hz))}
                      >
                        {hz} Hz
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </InsetPillCard>

            <InsetPillCard
              title={locale === "tr" ? "3 Bölge Aydınlatma Özeti" : "3-Zone Illumination"}
              icon={<Palette className="h-3.5 w-3.5" aria-hidden="true" />}
              trailing={
                <Button size="xs" className="px-2 py-1" onClick={() => setActiveTab("rgbPower")}>
                  {locale === "tr" ? "RGB Ayarları" : "Tune RGB"}
                </Button>
              }
            >
              <div className="dfux-spectrum-bar" aria-hidden="true" />
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                {rgbZones.map((z, idx) => (
                  <div
                    key={RGB_ZONE_KEYS[idx] ?? `z-${z.r}-${z.g}-${z.b}`}
                    className="flex items-center gap-1.5 rounded-lg border border-current/15 px-2 py-1.5"
                  >
                    <svg width="10" height="10" aria-hidden="true">
                      <rect width="10" height="10" rx="3" fill={`rgb(${z.r}, ${z.g}, ${z.b})`} />
                    </svg>
                    <span>Z{idx + 1}</span>
                  </div>
                ))}
              </div>
            </InsetPillCard>

            <section className="dfux-liquid-card p-3.5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs webgg-muted">
                {locale === "tr"
                  ? "Değişiklikler önce canlı RAM'e yazılır."
                  : "Changes apply first to active mouse RAM."}
              </span>
              <Button
                size="default"
                className="px-4 py-2 text-xs"
                data-variant="primary"
                onClick={() => runWithGate(onCommitFlash)}
              >
                {locale === "tr" ? "Fare Flash Belleğine Kaydet" : "Commit Mouse Flash"}
              </Button>
            </section>
          </div>
        </div>
      )}

      {activeTab === "buttons" && (
        <div
          id={`${tabPrefix}-panel-buttons`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-buttons`}
        >
          <MouseButtonsTab
            locale={locale}
            slots={effectiveSlots}
            onChangeButtonSlots={(nextSlots) => {
              runWithGate(async () => {
                if (onWriteButtonMap) {
                  await onWriteButtonMap(nextSlots);
                } else {
                  setLocalSlots(
                    effectiveSlots.map((prev, idx) => {
                      const next = nextSlots[idx];
                      if (!next) return prev;
                      return {
                        ...prev,
                        actionCode: next.actionCode,
                        paramBytes: next.paramBytes,
                        rawBytes: [
                          next.actionCode,
                          next.paramBytes[0],
                          next.paramBytes[1],
                          next.paramBytes[2],
                          next.paramBytes[3],
                        ],
                      };
                    }),
                  );
                }
              });
            }}
          />
        </div>
      )}

      {activeTab === "rgbPower" && (
        <div
          id={`${tabPrefix}-panel-rgbPower`}
          role="tabpanel"
          aria-labelledby={`${tabPrefix}-tab-rgbPower`}
        >
          <MouseRgbAndPowerTab
            locale={locale}
            isAerox5={isAerox5}
            rgbZones={rgbZones}
            rainbowEnabled={rainbowEnabled ?? localRainbow}
            reactiveColor={reactiveColor !== undefined ? reactiveColor : localReactive}
            startupLighting={startupLighting ?? localStartup}
            sleepMinutes={sleepMinutes ?? localSleep}
            dimSeconds={dimSeconds ?? localDim}
            highEfficiencyMode={highEfficiencyMode ?? localHighEff}
            streamingPolicy={effectivePolicy}
            streamingActive={effectiveStreamingActive}
            streamingPaused={effectivePaused}
            onWriteRgbZones={(zones) => runWithGate(() => onWriteRgbZones(zones))}
            onWriteRainbowEffect={
              onWriteRainbowEffect
                ? () => runWithGate(onWriteRainbowEffect)
                : isAerox5
                  ? () => runWithGate(() => setLocalRainbow((v) => !v))
                  : undefined
            }
            onWriteReactiveColor={(color) => {
              runWithGate(() => {
                if (onWriteReactiveColor) return onWriteReactiveColor(color);
                setLocalReactive(color);
              });
            }}
            onWriteStartupLighting={(mode) => {
              runWithGate(() => {
                if (onWriteStartupLighting) return onWriteStartupLighting(mode);
                setLocalStartup(mode);
              });
            }}
            onWriteSleepTimerMinutes={(min) => {
              runWithGate(() => {
                if (onWriteSleepTimerMinutes) return onWriteSleepTimerMinutes(min);
                setLocalSleep(min);
              });
            }}
            onWriteDimTimerSeconds={(sec) => {
              runWithGate(() => {
                if (onWriteDimTimerSeconds) return onWriteDimTimerSeconds(sec);
                setLocalDim(sec);
              });
            }}
            onWriteHighEfficiencyMode={(en) => {
              runWithGate(() => {
                if (onWriteHighEfficiencyMode) return onWriteHighEfficiencyMode(en);
                setLocalHighEff(en);
              });
            }}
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

      {activeTab !== "dpi" && (
        <section className="dfux-liquid-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs webgg-muted">
            {locale === "tr"
              ? "Değişiklikler önce canlı fare belleğine yazılır; kalıcı kayıt için Flash Commit kullanın."
              : "Changes apply immediately to active mouse RAM; commit to Flash for persistence."}
          </span>
          <Button
            size="lg"
            className="px-4 py-2 text-xs"
            data-variant="primary"
            onClick={() => runWithGate(onCommitFlash)}
          >
            {locale === "tr" ? "Fare Flash Belleğine Kaydet" : "Commit Mouse Flash"}
          </Button>
        </section>
      )}
    </div>
  );
}
