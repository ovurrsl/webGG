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
import { useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  HeroSwitch,
  NativeConfirmDialog,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import {
  Button,
  Card,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Surface,
} from "../primitives/ui-kit.js";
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
  readonly buttonSlots?: readonly Aerox3ButtonSlotBinding[] | null | undefined;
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

function PollingSquareWaveSvg({ hz }: { readonly hz: number }) {
  const stepX = hz >= 4000 ? 14 : hz >= 2000 ? 22 : hz >= 1000 ? 32 : hz >= 500 ? 48 : 72;
  const pts: string[] = [];
  for (let x = 0; x <= 260; x += stepX) {
    const hi = x % (stepX * 2) === 0;
    const y = hi ? 8 : 30;
    pts.push(`${x},${hi ? 30 : 8} ${x},${y} ${Math.min(260, x + stepX)},${y}`);
  }
  const intervalMs = (1000 / Math.max(125, hz)).toFixed(hz >= 2000 ? 2 : 1);
  return (
    <div className="webgg-osc-box p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] text-white/85">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Activity className="h-3.5 w-3.5 text-[#ff9f0a]" aria-hidden="true" />
          <span>Polling Telemetry</span>
        </span>
        <span className="font-mono font-bold tabular-nums text-[#ffb547]">
          {hz} Hz · {intervalMs} ms
        </span>
      </div>
      <svg
        viewBox="0 0 260 38"
        className="w-full h-11"
        role="img"
        aria-label={`Polling waveform ${hz} Hz`}
      >
        <path
          d="M0 10H260M0 19H260M0 28H260M52 0V38M104 0V38M156 0V38M208 0V38"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#ff9f0a"
          strokeWidth="2.2"
          strokeLinejoin="round"
          points={pts.join(" ")}
        />
      </svg>
    </div>
  );
}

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
  const [activeTab, setActiveTab] = useState<MouseStudioTabId>("dpi");
  const [focusZone, setFocusZone] = useState<"cpi" | "buttons" | "polling" | "lod">("cpi");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void> | void) | null>(null);
  const [linkXy, setLinkXy] = useState(true);

  const isAerox5 = !allowVariableStages || displayName.toLowerCase().includes("aerox 5");
  const familyId = isAerox5 ? "mouse-aerox5-wireless" : "mouse-aerox3-gen2";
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

  const lodOptions = [
    { id: "0", label: translate(locale, "web.mouseLodLow") },
    { id: "1", label: translate(locale, "web.mouseLodMedium") },
    { id: "2", label: translate(locale, "web.mouseLodHigh") },
  ];

  const currentLod = dpiStages[0]?.lod ?? 0;
  const activeStage = dpiStages[activeDpiIndex] ?? dpiStages[0];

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
          setConfirmOpen(false);
          const next = pendingAction;
          setPendingAction(null);
          void Promise.resolve(onConfirmFirstWrite()).then(() => next?.());
        }}
      />

      <Card className="card--secondary p-1">
        <Card.Content className="px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <DeviceProductImage
                family={familyId}
                category="mouse"
                displayName={displayName}
                sizeClass="h-10 w-10 shrink-0"
                variant="framed"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    {displayName}
                  </h2>
                  <Chip size="sm" variant="soft" color="accent">
                    <Chip.Label className="font-mono text-[10px] font-semibold">
                      {isAerox5 ? "TrueMove Air" : "TrueMove Air 4K"}
                    </Chip.Label>
                  </Chip>
                </div>
                <p className="text-xs text-muted truncate">
                  {isAerox5
                    ? locale === "tr"
                      ? "TrueMove Air (100–18.000 CPI LUT) · 11 Tuş"
                      : "TrueMove Air (100–18,000 CPI LUT) · 11 Buttons"
                    : locale === "tr"
                      ? "TrueMove Air 4K (100–26.000 DPI) · 4000 Hz"
                      : "TrueMove Air 4K (100–26,000 DPI) · 4000 Hz"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {firmware && firmware !== "—" && (
                <Chip size="sm" variant="tertiary" color="default">
                  <Chip.Label className="font-mono tabular-nums">FW {firmware}</Chip.Label>
                </Chip>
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
        </Card.Content>
        <Separator />
        <Card.Content className="px-3 py-1.5">
          <StudioTabBar
            ariaLabel={locale === "tr" ? "Fare Stüdyo Sekmeleri" : "Mouse Studio Tabs"}
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </Card.Content>
      </Card>

      {activeTab === "dpi" && (
        <div className="webgg-studio-stage">
          <div className="webgg-stage-left">
            <Card
              className={focusZone === "cpi" || focusZone === "lod" ? "p-1 webgg-glass-hl" : "p-1"}
            >
              <GlassBandHeader
                tone="indigo"
                icon={<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />}
                title={
                  allowVariableStages
                    ? locale === "tr"
                      ? `${dpiStages.length} Kademeli CPI (${minDpi} – ${maxDpi})`
                      : `${dpiStages.length}-Stage CPI (${minDpi} – ${maxDpi})`
                    : locale === "tr"
                      ? `5 Kademeli CPI (${minDpi} – ${maxDpi})`
                      : `5-Stage CPI (${minDpi} – ${maxDpi})`
                }
                actions={
                  allowVariableStages &&
                  dpiStages.length < 5 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => {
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
                  )
                }
              />

              <Card.Content className="space-y-4 pt-3">
                {allowVariableStages && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <HeroSwitch
                      label={translate(locale, "web.mouseLinkXy")}
                      checked={linkXy}
                      onChange={setLinkXy}
                    />

                    <Select
                      className="w-40"
                      aria-label={translate(locale, "web.mouseLodLabel")}
                      value={String(currentLod)}
                      variant="secondary"
                      onChange={(next) => {
                        if (next === null) return;
                        const nextLod = Number(next);
                        const updated = dpiStages.map((s) => ({ ...s, lod: nextLod }));
                        runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                      }}
                    >
                      <Label className="text-xs font-semibold">
                        {translate(locale, "web.mouseLodLabel")}
                      </Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {lodOptions.map((opt) => (
                            <ListBox.Item key={opt.id} id={opt.id} textValue={opt.label}>
                              {opt.label}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>
                )}

                <div className="grid grid-cols-5 gap-1.5 text-xs">
                  {dpiStages.slice(0, 5).map((stage, idx) => {
                    const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                    const active = idx === activeDpiIndex;
                    return (
                      <div key={slotKey} className="min-w-0 space-y-1">
                        <Button
                          size="sm"
                          fullWidth
                          variant={active ? "primary" : "secondary"}
                          data-active={active ? "true" : "false"}
                          className="min-w-0 flex-col h-auto py-2 px-1 font-mono tabular-nums"
                          onPress={() => runWithGate(() => onWriteDpiStages(dpiStages, idx))}
                        >
                          <span className="text-[10px] opacity-80">
                            #{idx + 1}
                            <span className="sr-only"> · </span>
                          </span>
                          <span className="text-xs font-bold">{stage.x}</span>
                        </Button>
                        {allowVariableStages && dpiStages.length > 1 && (
                          <Button
                            size="sm"
                            fullWidth
                            variant="tertiary"
                            className="h-6 min-h-6 px-0 text-[11px] opacity-70 hover:opacity-100"
                            aria-label={`${translate(locale, "web.removeDpiStage")} #${idx + 1}`}
                            onPress={() => {
                              const nextStages = dpiStages.filter((_, sIdx) => sIdx !== idx);
                              const nextActive =
                                activeDpiIndex > idx
                                  ? activeDpiIndex - 1
                                  : Math.min(activeDpiIndex, nextStages.length - 1);
                              runWithGate(() => onWriteDpiStages(nextStages, nextActive));
                            }}
                          >
                            -
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {activeStage && (
                  <HeroSlider
                    label={
                      locale === "tr"
                        ? `Aktif Kademe (#${activeDpiIndex + 1}) CPI`
                        : `Active Stage (#${activeDpiIndex + 1}) CPI`
                    }
                    min={minDpi}
                    max={maxDpi}
                    step={100}
                    value={activeStage.x}
                    displayValue={`${activeStage.x} CPI`}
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

                <div className="grid grid-cols-5 gap-1.5 text-xs">
                  {dpiStages.slice(0, 5).map((stage, idx) => {
                    const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                    return (
                      <div key={`${slotKey}-inputs`} className="min-w-0 space-y-1">
                        <Input
                          aria-label={
                            linkXy || !allowVariableStages
                              ? `Stage ${idx + 1} DPI`
                              : `Stage ${idx + 1} X DPI`
                          }
                          variant="secondary"
                          type="number"
                          min={minDpi}
                          max={maxDpi}
                          step={100}
                          value={String(stage.x)}
                          className="w-full min-w-0 h-8 px-1! text-center font-mono text-[11px] tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          onChange={(e) => {
                            const val = Math.max(
                              minDpi,
                              Math.min(maxDpi, Number(e.target.value) || minDpi),
                            );
                            const updated = dpiStages.map((s, sIdx) =>
                              sIdx === idx
                                ? { ...s, x: val, y: !allowVariableStages || linkXy ? val : s.y }
                                : s,
                            );
                            runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                          }}
                        />
                        {allowVariableStages && !linkXy && (
                          <Input
                            aria-label={`Stage ${idx + 1} Y DPI`}
                            variant="secondary"
                            type="number"
                            min={minDpi}
                            max={maxDpi}
                            step={100}
                            value={String(stage.y)}
                            className="w-full min-w-0 h-8 px-1! text-center font-mono text-[11px] tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            onChange={(e) => {
                              const valY = Math.max(
                                minDpi,
                                Math.min(maxDpi, Number(e.target.value) || minDpi),
                              );
                              const updated = dpiStages.map((s, sIdx) =>
                                sIdx === idx ? { ...s, y: valY } : s,
                              );
                              runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card.Content>
            </Card>

            <Card
              className={focusZone === "buttons" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}
            >
              <GlassBandHeader
                tone="cyan"
                icon={<MousePointerClick className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "Hızlı Tuş Özeti" : "Quick Button Summary"}
                actions={
                  <Button size="sm" variant="secondary" onPress={() => setActiveTab("buttons")}>
                    {locale === "tr"
                      ? `Tüm Tuşlar (${effectiveSlots.length})`
                      : `All Buttons (${effectiveSlots.length})`}
                  </Button>
                }
              />
              <Card.Content className="space-y-1.5 pt-3">
                {effectiveSlots.slice(0, 5).map((slot) => (
                  <Surface
                    key={slot.slotIndex}
                    variant="secondary"
                    className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5"
                  >
                    <span className="truncate font-medium text-muted">{slot.slotName}</span>
                    <span className="font-mono font-semibold truncate">{slot.actionName}</span>
                  </Surface>
                ))}
              </Card.Content>
            </Card>
          </div>

          <div className="webgg-stage-center py-4 lg:py-8">
            <div className="relative flex flex-col items-center justify-center w-full py-6 sm:py-10">
              <div className="webgg-hero-core" aria-hidden="true" />
              <div className="webgg-hero-ring" aria-hidden="true" />
              <svg
                className="webgg-stage-contour"
                viewBox="0 0 420 260"
                fill="none"
                aria-hidden="true"
              >
                <ellipse
                  cx="210"
                  cy="148"
                  rx="178"
                  ry="68"
                  stroke="rgba(125,211,252,0.18)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <ellipse
                  cx="210"
                  cy="148"
                  rx="126"
                  ry="44"
                  stroke="rgba(124,140,255,0.22)"
                  strokeWidth="1"
                />
              </svg>

              <DeviceProductImage
                family={familyId}
                category="mouse"
                displayName={displayName}
                sizeClass="h-64 w-64 sm:h-80 sm:w-80 webgg-hero-prod relative z-10"
                variant="floating"
              />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mt-2">
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "cpi" ? "true" : "false"}
                onClick={() => setFocusZone("cpi")}
              >
                CPI · {activeStage?.x ?? 800}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "buttons" ? "true" : "false"}
                onClick={() => setFocusZone("buttons")}
              >
                {locale === "tr"
                  ? `TUŞLAR (${effectiveSlots.length})`
                  : `BUTTONS (${effectiveSlots.length})`}
              </button>
              <button
                type="button"
                className="webgg-callout-btn"
                data-active={focusZone === "polling" ? "true" : "false"}
                onClick={() => setFocusZone("polling")}
              >
                {locale === "tr" ? "YOKLAMA HIZI" : "POLLING RATE"}
              </button>
              {allowVariableStages && (
                <button
                  type="button"
                  className="webgg-callout-btn"
                  data-active={focusZone === "lod" ? "true" : "false"}
                  onClick={() => setFocusZone("lod")}
                >
                  LOD · {lodOptions[currentLod]?.label ?? currentLod}
                </button>
              )}
              <button
                type="button"
                className="webgg-callout-btn"
                data-active="false"
                onClick={() => setActiveTab("rgbPower")}
              >
                {locale === "tr" ? "AYDINLATMA · 3 BÖLGE" : "RGB · 3-ZONE"}
              </button>
            </div>

            <div className="relative z-10 w-full max-w-sm grid grid-cols-3 gap-2 text-center text-xs mt-4">
              <Surface variant="secondary" className="rounded-xl p-2">
                <div className="text-[10px] text-muted">DPI</div>
                <div className="font-mono font-bold tabular-nums">
                  {activeStage ? `${activeStage.x}×${activeStage.y}` : "800×800"}
                </div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl p-2">
                <div className="text-[10px] text-muted">{locale === "tr" ? "Tuş" : "Buttons"}</div>
                <div className="font-mono font-bold">{effectiveSlots.length}</div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl p-2">
                <div className="text-[10px] text-muted">RGB</div>
                <div className="font-mono font-bold">3-Zone</div>
              </Surface>
            </div>
          </div>

          <div className="webgg-stage-right">
            <Card
              className={focusZone === "polling" ? "p-1 text-xs webgg-glass-hl" : "p-1 text-xs"}
            >
              <GlassBandHeader
                tone="violet"
                icon={<Activity className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "Yoklama Hızı & Telemetri" : "Polling Rate & Telemetry"}
              />
              <Card.Content className="space-y-4 pt-3">
                <PollingSquareWaveSvg hz={pollingWirelessHz} />

                <div className="space-y-2">
                  <div className="font-semibold">
                    {locale === "tr" ? "2.4 GHz Polling Rate" : "2.4 GHz Polling Rate"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {supportedWirelessRatesHz.map((hz) => (
                      <Button
                        key={`wl-${hz}`}
                        size="sm"
                        variant={pollingWirelessHz === hz ? "primary" : "secondary"}
                        onPress={() => runWithGate(() => onWritePollingRate(hz, pollingWiredHz))}
                      >
                        {hz} Hz
                      </Button>
                    ))}
                  </div>
                </div>

                <Separator />

                <div className="space-y-2">
                  <div className="font-semibold">
                    {locale === "tr"
                      ? "USB-C Kablolu Polling (Max 1000 Hz)"
                      : "USB-C Wired Polling (Max 1000 Hz)"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {supportedWiredRatesHz.map((hz) => (
                      <Button
                        key={`wd-${hz}`}
                        size="sm"
                        variant={pollingWiredHz === hz ? "primary" : "secondary"}
                        onPress={() => runWithGate(() => onWritePollingRate(pollingWirelessHz, hz))}
                      >
                        {hz} Hz
                      </Button>
                    ))}
                  </div>
                </div>
              </Card.Content>
            </Card>

            <Card className="p-1 text-xs">
              <Card.Header className="flex flex-row items-center justify-between gap-2">
                <Card.Title className="inline-flex items-center gap-2 text-sm">
                  <Palette className="h-4 w-4 text-accent" aria-hidden="true" />
                  {locale === "tr" ? "3 Bölge Aydınlatma Özeti" : "3-Zone Illumination"}
                </Card.Title>
                <Button size="sm" variant="secondary" onPress={() => setActiveTab("rgbPower")}>
                  {locale === "tr" ? "RGB Ayarları" : "Tune RGB"}
                </Button>
              </Card.Header>
              <Card.Content className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                {rgbZones.map((z, idx) => (
                  <Surface
                    key={RGB_ZONE_KEYS[idx] ?? `z-${z.r}-${z.g}-${z.b}`}
                    variant="secondary"
                    className="flex items-center gap-1.5 rounded-xl px-2 py-2 border border-border"
                  >
                    <svg width="10" height="10" aria-hidden="true">
                      <rect width="10" height="10" rx="3" fill={`rgb(${z.r}, ${z.g}, ${z.b})`} />
                    </svg>
                    <span>Z{idx + 1}</span>
                  </Surface>
                ))}
              </Card.Content>
            </Card>

            <Card className="p-1">
              <Card.Content className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted">
                  {locale === "tr"
                    ? "Değişiklikler önce canlı RAM'e yazılır."
                    : "Changes apply first to active mouse RAM."}
                </span>
                <Button size="md" variant="primary" onPress={() => runWithGate(onCommitFlash)}>
                  {locale === "tr" ? "Fare Flash Belleğine Kaydet" : "Commit Mouse Flash"}
                </Button>
              </Card.Content>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "buttons" && (
        <MouseButtonsTab
          locale={locale}
          slots={effectiveSlots}
          onChangeButtonSlots={(nextInputs) =>
            runWithGate(() => {
              setLocalSlots((prev) =>
                prev.map((slot, idx) => {
                  const found = nextInputs[idx];
                  if (!found) return slot;
                  return {
                    ...slot,
                    actionCode: found.actionCode,
                    paramBytes: found.paramBytes,
                  };
                }),
              );
              return onWriteButtonMap?.(nextInputs);
            })
          }
        />
      )}

      {activeTab === "rgbPower" && (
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
          onWriteRainbowEffect={() =>
            runWithGate(() => {
              setLocalRainbow((prev) => !prev);
              return onWriteRainbowEffect?.();
            })
          }
          onWriteReactiveColor={(color) =>
            runWithGate(() => {
              setLocalReactive(color);
              return onWriteReactiveColor?.(color);
            })
          }
          onWriteStartupLighting={(mode) =>
            runWithGate(() => {
              setLocalStartup(mode);
              return onWriteStartupLighting?.(mode);
            })
          }
          onWriteSleepTimerMinutes={(min) =>
            runWithGate(() => {
              setLocalSleep(min);
              return onWriteSleepTimerMinutes?.(min);
            })
          }
          onWriteDimTimerSeconds={(sec) =>
            runWithGate(() => {
              setLocalDim(sec);
              return onWriteDimTimerSeconds?.(sec);
            })
          }
          onWriteHighEfficiencyMode={(en) =>
            runWithGate(() => {
              setLocalHighEff(en);
              return onWriteHighEfficiencyMode?.(en);
            })
          }
          onChangeStreamingPolicy={(policy) =>
            onChangeStreamingPolicy ? onChangeStreamingPolicy(policy) : setLocalPolicy(policy)
          }
          onToggleStreaming={(active) =>
            onToggleStreaming ? onToggleStreaming(active) : setLocalStreamingActive(active)
          }
        />
      )}

      {activeTab !== "dpi" && (
        <Card className="p-1">
          <Card.Content className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted">
              {locale === "tr"
                ? "Değişiklikler önce canlı RAM'e yazılır; kalıcı olması için Flash Belleğe Kaydet gerekir."
                : "Changes apply to active mouse RAM first; commit to Flash to persist across power cycles."}
            </span>
            <Button size="md" variant="primary" onPress={() => runWithGate(onCommitFlash)}>
              {locale === "tr" ? "Fare Flash Belleğine Kaydet" : "Commit Mouse Flash"}
            </Button>
          </Card.Content>
        </Card>
      )}
    </div>
  );
}
