import {
  type Aerox3ButtonSlotBinding,
  DEFAULT_AEROX3_BUTTON_SLOTS,
  DEFAULT_AEROX5_BUTTON_SLOTS,
  type Locale,
  type MouseButtonSlotWriteInput,
  translate,
} from "@webgg/core";
import {
  type BatteryState,
  DEFAULT_AEROX3_STAGES,
  type DpiStage,
  type RgbColor,
} from "@webgg/drivers";
import { type StreamingPolicyMode, shouldPauseLiveStream } from "@webgg/effects";
import {
  Activity,
  Bluetooth,
  Compass,
  MousePointerClick,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  AngleProtractorWidget,
  BottomActionCapsule,
  DeviceProductImage,
  HeroSlider,
  HeroSwitch,
  NativeConfirmDialog,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { Button, Card, Chip, Input, Modal } from "../primitives/ui-kit.js";
import { MouseButtonsTab, MouseRgbAndPowerTab } from "./MouseButtonsAndPowerTabs.js";

export type MouseStudioTabId = "dpi" | "advanced" | "buttons" | "rgbPower";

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
  readonly hideBottomDock?: boolean | undefined;
  readonly canUndo?: boolean | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly onOpenPrismStudio?: (() => void) | undefined;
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

const AEROX3_BUTTON_LABELS_TR: readonly string[] = [
  "Düğme 1 • Sol Tık (B1)",
  "Düğme 2 • Sağ Tık (B2)",
  "Düğme 3 • Tekerlek Tık (B3)",
  "Düğme 4 • Yan Ön (B4)",
  "Düğme 5 • Yan Arka (B5)",
  "Düğme 6 • DPI Geçişi (B6)",
  "Yukarı Kaydır",
  "Aşağı Kaydır",
];

const AEROX5_BUTTON_LABELS_TR: readonly string[] = [
  "Düğme 1 • Sol Tık (B1)",
  "Düğme 2 • Sağ Tık (B2)",
  "Düğme 3 • Tekerlek Tık (B3)",
  "Düğme 4 • Yan Ön (B4)",
  "Düğme 5 • Yan Arka (B5)",
  "Düğme 6 • CPI Geçişi (B6)",
  "Düğme 7 • F1",
  "Düğme 8 • F2",
  "Düğme 9 • F3",
  "Yukarı Kaydır",
  "Aşağı Kaydır",
];

function AngleSnappingSineSvg({
  enabled,
  level,
}: {
  readonly enabled: boolean;
  readonly level: number;
}) {
  const amp = enabled ? Math.max(2, 18 - level * 1.4) : 18;
  return (
    <svg
      viewBox="0 0 220 68"
      className="w-full h-16 rounded-lg border border-white/10 bg-[#080B11]/85"
      role="img"
      aria-label="Angle Snapping Curve"
    >
      <path
        d="M0 17H220M0 34H220M0 51H220M44 0V68M88 0V68M132 0V68M176 0V68"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="1"
      />
      <path
        d={`M 8 34 Q 36 ${34 - amp}, 64 34 T 120 34 T 176 34 T 212 34`}
        fill="none"
        stroke="rgba(255,255,255,0.3)"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      <path
        d={
          enabled ? "M 8 34 L 212 34" : `M 8 34 Q 36 ${34 - amp}, 64 34 T 120 34 T 176 34 T 212 34`
        }
        fill="none"
        stroke="#6C63FF"
        strokeWidth="2.2"
      />
    </svg>
  );
}

function AccelCurveSvg({ accel, decel }: { readonly accel: number; readonly decel: number }) {
  const cp1y = Math.max(10, 56 - accel * 0.42);
  const cp2y = Math.max(8, 22 - decel * 0.14);
  return (
    <svg
      viewBox="0 0 130 68"
      className="w-full h-16 rounded-lg border border-white/10 bg-[#080B11]/85"
      role="img"
      aria-label="Acceleration Curve"
    >
      <path
        d="M0 17H130M0 34H130M0 51H130M32 0V68M65 0V68M98 0V68"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth="1"
      />
      <path
        d={`M 6 60 C 38 ${cp1y}, 82 ${cp2y}, 124 10`}
        fill="none"
        stroke="#FF5200"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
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
  hideBottomDock = false,
  canUndo = false,
  onUndo,
  onOpenPrismStudio,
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
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void> | void) | null>(null);
  const [linkXy, setLinkXy] = useState(true);
  const [macroModalOpen, setMacroModalOpen] = useState(false);
  const [activeProfilePill, setActiveProfilePill] = useState<"default" | "cs2" | "valorant">(
    "default",
  );
  const [bluetoothOn, setBluetoothOn] = useState(false);
  const [livePreview, setLivePreview] = useState(true);
  const [mouseUndoStack, setMouseUndoStack] = useState<readonly (() => void)[]>([]);
  const pushMouseUndo = (revert: () => void) =>
    setMouseUndoStack((prev) => [...prev.slice(-19), revert]);
  const [cameraView, setCameraView] = useState<"left" | "top">("left");
  const [showButtonBadges, setShowButtonBadges] = useState(true);

  // 3.2 Advanced / 4.1 Accel states
  const [advMode, setAdvMode] = useState<"matcher" | "accel" | "sensitivity">("sensitivity");
  const [rotationEnabled, setRotationEnabled] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [angleSnapEnabled, setAngleSnapEnabled] = useState(true);
  const [angleSnapLevel, setAngleSnapLevel] = useState(6);
  const [scrollBounceEnabled, setScrollBounceEnabled] = useState(true);
  const [scrollBounceMs, setScrollBounceMs] = useState(300);
  const [accelPct, setAccelPct] = useState(35);
  const [decelPct, setDecelPct] = useState(25);

  const isAerox5 = !allowVariableStages || displayName.toLowerCase().includes("aerox 5");
  const familyId = isAerox5 ? "mouse-aerox5-wireless" : "mouse-aerox3-gen2";
  const defaultSlots = isAerox5 ? DEFAULT_AEROX5_BUTTON_SLOTS : DEFAULT_AEROX3_BUTTON_SLOTS;

  useEffect(() => {
    if (displayName || familyId) {
      setActiveTab("dpi");
      setMacroModalOpen(false);
    }
  }, [displayName, familyId]);

  const resolvedTab: MouseStudioTabId = isAerox5 && activeTab === "advanced" ? "dpi" : activeTab;

  const [localSlots, setLocalSlots] = useState<readonly Aerox3ButtonSlotBinding[]>(defaultSlots);
  const [localSleep, setLocalSleep] = useState(5);
  const [localDim, setLocalDim] = useState(30);
  const [localHighEff, setLocalHighEff] = useState(false);
  const [localReactive, setLocalReactive] = useState<RgbColor | null>(null);
  const [localStartup, setLocalStartup] = useState(1);
  const [localRainbow, setLocalRainbow] = useState(false);
  const [localPolicy, setLocalPolicy] = useState<StreamingPolicyMode>("smartBattery");
  const [localStreamingActive, setLocalStreamingActive] = useState(false);
  const [smartLightingA5, setSmartLightingA5] = useState(true);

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
  const effectiveSleep = sleepMinutes ?? localSleep;
  const effectiveDim = dimSeconds ?? localDim;
  const effectiveHighEff = highEfficiencyMode ?? localHighEff;

  const runWithGate = (action: () => Promise<void> | void, undoRevert?: () => void) => {
    if (requiresFirstWriteConfirm && !firstWriteConfirmed) {
      setPendingAction(() => () => {
        if (undoRevert) pushMouseUndo(undoRevert);
        return action();
      });
      setConfirmOpen(true);
      return;
    }
    if (undoRevert) pushMouseUndo(undoRevert);
    void action();
  };

  const writeDpiStagesWithUndo = (
    nextStages: Parameters<typeof onWriteDpiStages>[0],
    nextActiveIdx: number,
  ) => {
    const prevStages = dpiStages.map((s) => ({ ...s }));
    const prevActiveIdx = activeDpiIndex;
    runWithGate(
      () => onWriteDpiStages(nextStages, nextActiveIdx),
      () => void onWriteDpiStages(prevStages, prevActiveIdx),
    );
  };

  const writePollingRateWithUndo = (nextWirelessHz: number, nextWiredHz: number) => {
    const prevWl = pollingWirelessHz;
    const prevWired = pollingWiredHz;
    runWithGate(
      () => onWritePollingRate(nextWirelessHz, nextWiredHz),
      () => void onWritePollingRate(prevWl, prevWired),
    );
  };

  const writeRgbZonesWithUndo = (nextZones: Parameters<typeof onWriteRgbZones>[0]) => {
    const prevZones: readonly [RgbColor, RgbColor, RgbColor] = [
      { ...rgbZones[0] },
      { ...rgbZones[1] },
      { ...rgbZones[2] },
    ];
    runWithGate(
      () => onWriteRgbZones(nextZones),
      () => void onWriteRgbZones(prevZones),
    );
  };

  const tabs: readonly StudioTabItem<MouseStudioTabId>[] = isAerox5
    ? [
        { id: "dpi", label: locale === "tr" ? "Ayarlar" : "Settings" },
        { id: "rgbPower", label: locale === "tr" ? "Aydınlatma" : "Illumination" },
      ]
    : [
        { id: "dpi", label: locale === "tr" ? "Ayarlar" : "Settings" },
        { id: "advanced", label: locale === "tr" ? "Gelişmiş" : "Advanced" },
        { id: "rgbPower", label: locale === "tr" ? "Aydınlatma" : "Illumination" },
      ];

  const currentLod = dpiStages[0]?.lod ?? 0;
  const activeStage = dpiStages[activeDpiIndex] ?? dpiStages[0];

  const buttonLeaderLabels = isAerox5
    ? [
        { text: "B1", x: 566, y: 144 },
        { text: "B2", x: 604, y: 162 },
        { text: "B3", x: 586, y: 182 },
        { text: "B7", x: 544, y: 234 },
        { text: "B9", x: 532, y: 274 },
        { text: "B6", x: 628, y: 196 },
      ]
    : [
        { text: "B1", x: 554, y: 154 },
        { text: "B2", x: 604, y: 172 },
        { text: "B3", x: 578, y: 206 },
        { text: "B4", x: 542, y: 256 },
        { text: "B5", x: 548, y: 292 },
        { text: "B6", x: 584, y: 242 },
      ];

  const handleSlotUpdates = (nextInputs: readonly MouseButtonSlotWriteInput[]) =>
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
    });

  return (
    <div className="space-y-3">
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

      <Modal>
        <Modal.Backdrop
          isOpen={macroModalOpen}
          onOpenChange={(isOpen) => {
            if (!isOpen) setMacroModalOpen(false);
          }}
        >
          <Modal.Container placement="center" size="lg">
            <Modal.Dialog aria-labelledby="mouse-buttons-modal-title">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading id="mouse-buttons-modal-title">
                  {locale === "tr"
                    ? `${displayName} — Düğme Atama & Makro Düzenleyici`
                    : `${displayName} — Button Mapping & Macro Editor`}
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="max-h-[70vh] overflow-y-auto">
                <MouseButtonsTab
                  locale={locale}
                  slots={effectiveSlots}
                  onChangeButtonSlots={handleSlotUpdates}
                />
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Studio Module Header Strip */}
      <div className="webgg-liquid-chrome px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 lang="en" className="text-sm font-bold tracking-wide truncate">
            {displayName}
          </h2>
          <Chip size="sm" variant="soft" color="accent">
            <Chip.Label className="font-mono text-[10px] font-semibold">
              {isAerox5 ? "TrueMove Air" : "TrueMove Air 4K"}
            </Chip.Label>
          </Chip>
          <span className="hidden xl:inline text-border">|</span>
          <StudioTabBar
            ariaLabel={locale === "tr" ? "Fare Stüdyo Sekmeleri" : "Mouse Studio Tabs"}
            tabs={tabs}
            activeTab={resolvedTab === "buttons" ? "dpi" : resolvedTab}
            onChange={setActiveTab}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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

      {/* 3.1 Aerox 3 Ayarlar & 4.1 Aerox 5 Ayarlar */}
      {resolvedTab === "dpi" && (
        <div className="space-y-3 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                <span className="text-muted">{locale === "tr" ? "YAPILANDIRMA:" : "CONFIG:"}</span>
                <span>
                  {activeProfilePill === "cs2"
                    ? "CS2"
                    : activeProfilePill === "valorant"
                      ? "Valorant"
                      : "Default"}
                </span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {isAerox5 && (
                  <div className="inline-flex items-center p-0.5 rounded-lg border border-white/12 bg-white/[0.04] mr-1">
                    <button
                      type="button"
                      onClick={() => setCameraView("left")}
                      className={`h-6 px-2 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                        cameraView === "left"
                          ? "bg-white/[0.16] text-foreground"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? "SOL GÖRÜNÜM" : "LEFT VIEW"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraView("top")}
                      className={`h-6 px-2 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                        cameraView === "top"
                          ? "bg-white/[0.16] text-foreground"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? "ÜST GÖRÜNÜM" : "TOP VIEW"}
                    </button>
                  </div>
                )}

                {(
                  [
                    { id: "default", label: locale === "tr" ? "Masaüstü" : "Desktop" },
                    { id: "cs2", label: "CS2" },
                    { id: "valorant", label: "Valorant" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-active={activeProfilePill === p.id ? "true" : "false"}
                    onClick={() => setActiveProfilePill(p.id)}
                    className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                      activeProfilePill === p.id
                        ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            }
            rightAction={
              isAerox5 ? (
                <button
                  type="button"
                  onClick={() => setShowButtonBadges((v) => !v)}
                  className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${showButtonBadges ? "bg-[#10B981]" : "bg-muted"}`}
                    aria-hidden="true"
                  />
                  <span>
                    {locale === "tr"
                      ? `9 Düğme Etiketleri: ${showButtonBadges ? "Açık" : "Kapalı"}`
                      : `9 Button Labels: ${showButtonBadges ? "On" : "Off"}`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMacroModalOpen(true)}
                  className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                  <span>
                    {locale === "tr" ? "Canlı Yoklama / CPI Testi" : "Live Polling / CPI Test"}
                  </span>
                </button>
              )
            }
          />

          <SpatialHardwareStage
            ambientRgb={`${rgbZones[0].r}, ${rgbZones[0].g}, ${rgbZones[0].b}`}
            leaders={
              <SpatialLeaderOverlay
                variant={isAerox5 ? "mouseButtonMap9" : "mouseButtonMap6"}
                labels={showButtonBadges ? buttonLeaderLabels : undefined}
              />
            }
            leftColumn={
              <>
                <Card className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {isAerox5
                        ? locale === "tr"
                          ? "EYLEMLER • 9 DÜĞME ATAMASI"
                          : "ACTIONS • 9 BUTTON MAPPING"
                        : locale === "tr"
                          ? "EYLEMLER • BUTTON MAPPING"
                          : "ACTIONS • BUTTON MAPPING"}
                    </h3>
                  </div>

                  <div className="space-y-1.5">
                    {(isAerox5 ? AEROX5_BUTTON_LABELS_TR : AEROX3_BUTTON_LABELS_TR).map(
                      (label, idx) => {
                        const slot = effectiveSlots[idx];
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setMacroModalOpen(true)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] hover:border-white/25 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                          >
                            <span className="truncate font-medium text-foreground/95">{label}</span>
                            {slot && (
                              <span className="text-[10px] font-mono text-muted shrink-0">
                                {slot.actionName}
                              </span>
                            )}
                          </button>
                        );
                      },
                    )}
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth
                    onPress={() => setMacroModalOpen(true)}
                  >
                    <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "tr" ? "Makro Düzenleyici" : "Macro Editor"}</span>
                  </Button>
                </Card>

                <Card className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground flex items-center gap-1.5">
                        <Bluetooth className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                        <span>{locale === "tr" ? "BLUETOOTH MODU" : "BLUETOOTH MODE"}</span>
                      </h3>
                      <p className="text-[10px] text-muted">
                        {bluetoothOn
                          ? locale === "tr"
                            ? "ŞU ANDA ON"
                            : "CURRENTLY ON"
                          : locale === "tr"
                            ? "ŞU ANDA OFF"
                            : "CURRENTLY OFF"}
                      </p>
                    </div>
                    <HeroSwitch
                      label=""
                      ariaLabel={locale === "tr" ? "Bluetooth Modu" : "Bluetooth Mode"}
                      checked={bluetoothOn}
                      onChange={setBluetoothOn}
                    />
                  </div>
                </Card>
              </>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
                <DeviceProductImage
                  family={familyId}
                  category="mouse"
                  displayName={displayName}
                  sizeClass={`h-80 w-80 sm:h-[450px] sm:w-[450px] webgg-hero-prod relative z-10 transition-transform duration-300 ${
                    isAerox5 && cameraView === "top" ? "rotate-0 scale-105" : "-rotate-12"
                  }`}
                  variant="floating"
                />
              </div>
            }
            rightColumn={
              <>
                <Card className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "MOUSE HASSASİYET SEVİYELERİ (CPI)"
                        : "MOUSE SENSITIVITY LEVELS (CPI)"}
                    </h3>
                    {allowVariableStages && dpiStages.length < 5 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 px-2 text-[10px]"
                        onPress={() => {
                          const last = dpiStages[dpiStages.length - 1];
                          const nextVal = Math.min(maxDpi, (last?.x ?? 800) + 400);
                          const nextStages = [
                            ...dpiStages,
                            { x: nextVal, y: nextVal, lod: last?.lod ?? 0 },
                          ];
                          const nextActive = dpiStages.length === 0 ? 0 : activeDpiIndex;
                          writeDpiStagesWithUndo(nextStages, nextActive);
                        }}
                      >
                        + {translate(locale, "web.addDpiStage")}
                      </Button>
                    )}
                  </div>

                  {/* CPI Stage Tiles (4 for Aerox 3, 5 for Aerox 5) */}
                  <div
                    className={`grid gap-1.5 ${dpiStages.length >= 5 ? "grid-cols-5" : "grid-cols-4"}`}
                  >
                    {dpiStages.slice(0, 5).map((stage, idx) => {
                      const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                      const active = idx === activeDpiIndex;
                      return (
                        <div key={slotKey} className="min-w-0 space-y-1">
                          <button
                            type="button"
                            data-active={active ? "true" : "false"}
                            onClick={() => writeDpiStagesWithUndo(dpiStages, idx)}
                            className={`w-full rounded-lg border px-1 py-1.5 flex flex-col items-center justify-center font-mono tabular-nums transition-colors cursor-pointer ${
                              active
                                ? "border-[#FF5200] bg-[#FF5200] text-white shadow-sm"
                                : "border-white/12 bg-white/[0.05] text-foreground hover:bg-white/[0.09]"
                            }`}
                          >
                            <span className="text-[9px] opacity-85">
                              {locale === "tr" ? `Seviye ${idx + 1}` : `Stage ${idx + 1}`}
                            </span>
                            <span className="text-[11px] font-bold leading-tight">
                              {stage.x} {isAerox5 ? "CPI" : "DPI"}
                            </span>
                          </button>
                          {allowVariableStages && dpiStages.length > 1 && (
                            <Button
                              size="sm"
                              fullWidth
                              variant="tertiary"
                              className="h-5 min-h-5 px-0 text-[10px] opacity-75 hover:opacity-100"
                              aria-label={`${translate(locale, "web.removeDpiStage")} #${idx + 1}`}
                              onPress={() => {
                                const nextStages = dpiStages.filter((_, sIdx) => sIdx !== idx);
                                const nextActive =
                                  activeDpiIndex > idx
                                    ? activeDpiIndex - 1
                                    : Math.min(activeDpiIndex, nextStages.length - 1);
                                writeDpiStagesWithUndo(nextStages, nextActive);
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
                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <HeroSlider
                          label={
                            locale === "tr"
                              ? `Aktif Kademe (#${activeDpiIndex + 1}) CPI`
                              : `Active Stage (#${activeDpiIndex + 1}) CPI`
                          }
                          min={minDpi}
                          max={maxDpi}
                          step={50}
                          value={activeStage.x}
                          ticks={9}
                          displayValue={`${activeStage.x}`}
                          onChange={(val) => {
                            const updated = dpiStages.map((s, sIdx) =>
                              sIdx === activeDpiIndex
                                ? { ...s, x: val, y: !allowVariableStages || linkXy ? val : s.y }
                                : s,
                            );
                            writeDpiStagesWithUndo(updated, activeDpiIndex);
                          }}
                        />
                      </div>
                      <Input
                        aria-label={`Stage ${activeDpiIndex + 1} DPI`}
                        variant="secondary"
                        type="number"
                        min={minDpi}
                        max={maxDpi}
                        step={50}
                        value={String(activeStage.x)}
                        className="w-16 h-7 px-1.5 text-center font-mono text-[11px] tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        onChange={(e) => {
                          const val = Math.max(
                            minDpi,
                            Math.min(maxDpi, Number(e.target.value) || minDpi),
                          );
                          const updated = dpiStages.map((s, sIdx) =>
                            sIdx === activeDpiIndex
                              ? { ...s, x: val, y: !allowVariableStages || linkXy ? val : s.y }
                              : s,
                          );
                          writeDpiStagesWithUndo(updated, activeDpiIndex);
                        }}
                      />
                    </div>
                  )}

                  {allowVariableStages && (
                    <div className="space-y-2 pt-1 border-t border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2">
                        <HeroSwitch
                          label={translate(locale, "web.mouseLinkXy")}
                          checked={linkXy}
                          onChange={setLinkXy}
                        />
                        {!linkXy && activeStage && (
                          <div className="flex items-center gap-1">
                            <Input
                              aria-label="Stage 1 X DPI"
                              variant="secondary"
                              type="number"
                              min={minDpi}
                              max={maxDpi}
                              step={50}
                              value={String(dpiStages[0]?.x ?? activeStage.x)}
                              className="w-16 h-7 px-1 text-center font-mono text-[11px] tabular-nums"
                              onChange={(e) => {
                                const val = Math.max(
                                  minDpi,
                                  Math.min(maxDpi, Number(e.target.value) || minDpi),
                                );
                                const updated = dpiStages.map((s, sIdx) =>
                                  sIdx === 0 ? { ...s, x: val } : s,
                                );
                                writeDpiStagesWithUndo(updated, activeDpiIndex);
                              }}
                            />
                            <Input
                              aria-label="Stage 1 Y DPI"
                              variant="secondary"
                              type="number"
                              min={minDpi}
                              max={maxDpi}
                              step={50}
                              value={String(dpiStages[0]?.y ?? activeStage.y)}
                              className="w-16 h-7 px-1 text-center font-mono text-[11px] tabular-nums"
                              onChange={(e) => {
                                const valY = Math.max(
                                  minDpi,
                                  Math.min(maxDpi, Number(e.target.value) || minDpi),
                                );
                                const updated = dpiStages.map((s, sIdx) =>
                                  sIdx === 0 ? { ...s, y: valY } : s,
                                );
                                writeDpiStagesWithUndo(updated, activeDpiIndex);
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* 3.1 LOD Radio Group (Aerox 3 ONLY — hidden on Aerox 5) */}
                      <div
                        role="radiogroup"
                        aria-label={translate(locale, "web.mouseLodLabel")}
                        className="space-y-1.5"
                      >
                        <div className="text-[10px] font-bold tracking-wider text-muted">
                          {locale === "tr" ? "KALDIRMA MESAFESİ (LOD)" : "LIFT-OFF DISTANCE (LOD)"}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          {(
                            [
                              {
                                id: 0,
                                label: locale === "tr" ? "Düşük (1mm)" : "Low (1mm)",
                              },
                              {
                                id: 2,
                                label: locale === "tr" ? "Yüksek (2mm)" : "High (2mm)",
                              },
                            ] as const
                          ).map((opt) => {
                            const selected = opt.id === 0 ? currentLod === 0 : currentLod >= 1;
                            return (
                              <label
                                key={opt.id}
                                className="inline-flex items-center gap-1.5 text-xs text-foreground cursor-pointer"
                              >
                                <input
                                  type="radio"
                                  name="aerox-lod"
                                  checked={selected}
                                  onChange={() => {
                                    const updated = dpiStages.map((s) => ({ ...s, lod: opt.id }));
                                    writeDpiStagesWithUndo(updated, activeDpiIndex);
                                  }}
                                  className="sr-only"
                                />
                                <span
                                  className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center ${
                                    selected ? "border-[#FF5200]" : "border-white/25"
                                  }`}
                                  aria-hidden="true"
                                >
                                  {selected && (
                                    <span className="h-2 w-2 rounded-full bg-[#FF5200]" />
                                  )}
                                </span>
                                <span
                                  className={
                                    selected ? "text-foreground font-medium" : "text-muted"
                                  }
                                >
                                  {opt.label}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </Card>

                {/* Aerox 3: Yoklama Hızı & Güç Yönetimi | Aerox 5: Hızlanma/Açı Sabitleme + Pil Tasarrufu */}
                {!isAerox5 ? (
                  <Card className="p-3.5 space-y-3">
                    <div className="pb-1.5 border-b border-white/[0.08]">
                      <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                        {locale === "tr"
                          ? "YOKLAMA HIZI & GÜÇ YÖNETİMİ"
                          : "POLLING RATE & POWER MANAGEMENT"}
                      </h3>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-muted">
                        {locale === "tr" ? "Yoklama Hızı" : "Polling Rate"}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (supportedWiredRatesHz.indexOf(pollingWiredHz) + 1) %
                              Math.max(1, supportedWiredRatesHz.length);
                            const nextWired = supportedWiredRatesHz[nextIdx] ?? 1000;
                            writePollingRateWithUndo(pollingWirelessHz, nextWired);
                          }}
                          className="h-8 px-2 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-mono font-semibold text-foreground cursor-pointer"
                        >
                          {locale === "tr"
                            ? `Kablolu: ${pollingWiredHz} Hz`
                            : `Wired: ${pollingWiredHz} Hz`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (supportedWirelessRatesHz.indexOf(pollingWirelessHz) + 1) %
                              Math.max(1, supportedWirelessRatesHz.length);
                            const nextWl = supportedWirelessRatesHz[nextIdx] ?? 4000;
                            writePollingRateWithUndo(nextWl, pollingWiredHz);
                          }}
                          className="h-8 px-2 rounded-lg border border-[#6C63FF]/60 bg-[#6C63FF]/15 hover:bg-[#6C63FF]/25 text-[11px] font-mono font-semibold text-foreground cursor-pointer"
                        >
                          {locale === "tr"
                            ? `Kablosuz: ${pollingWirelessHz} Hz`
                            : `Wireless: ${pollingWirelessHz} Hz`}
                        </button>
                      </div>
                    </div>

                    <HeroSlider
                      label={locale === "tr" ? "Uyku Zamanlayıcısı" : "Sleep Timer"}
                      min={1}
                      max={20}
                      step={1}
                      value={effectiveSleep}
                      displayValue={`${effectiveSleep} dk`}
                      onChange={(val) => {
                        setLocalSleep(val);
                        onWriteSleepTimerMinutes?.(val);
                      }}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {locale === "tr" ? "Düşük Güç Modu" : "Low Power Mode"}
                      </span>
                      <HeroSwitch
                        label=""
                        ariaLabel={locale === "tr" ? "Düşük Güç Modu" : "Low Power Mode"}
                        checked={effectiveHighEff}
                        onChange={(checked) => {
                          setLocalHighEff(checked);
                          runWithGate(() => onWriteHighEfficiencyMode?.(checked));
                        }}
                      />
                    </div>

                    {/* RAM-ONLY SAFE RESET — NEVER EMITS 0x91 / 0xD1 */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
                      <span className="text-[11px] text-muted">
                        {locale === "tr"
                          ? "Fabrika Varsayılanlarına Dön:"
                          : "Restore RAM Defaults:"}
                      </span>
                      <button
                        type="button"
                        onClick={() => writeDpiStagesWithUndo(DEFAULT_AEROX3_STAGES.slice(0, 4), 1)}
                        className="px-2 py-1 rounded-md border border-[#FF5200]/45 bg-[#FF5200]/10 hover:bg-[#FF5200]/20 text-[10px] font-bold tracking-wider text-[#FF5200] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>{locale === "tr" ? "SIFIRLA" : "RESET"}</span>
                      </button>
                    </div>
                  </Card>
                ) : (
                  <>
                    <Card className="p-3.5 space-y-2.5">
                      <div className="pb-1.5 border-b border-white/[0.08]">
                        <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                          {locale === "tr"
                            ? "HIZLANMA / YAVAŞLAMA & AÇI SABİTLEME"
                            : "ACCEL / DECEL & ANGLE SNAPPING"}
                        </h3>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 items-center">
                        <AccelCurveSvg accel={accelPct} decel={decelPct} />
                        <div className="space-y-2">
                          <HeroSlider
                            label={locale === "tr" ? "Hızlanma" : "Acceleration"}
                            min={0}
                            max={100}
                            step={5}
                            value={accelPct}
                            displayValue={`${accelPct}%`}
                            onChange={setAccelPct}
                          />
                          <HeroSlider
                            label={locale === "tr" ? "Yavaşlama" : "Deceleration"}
                            min={0}
                            max={100}
                            step={5}
                            value={decelPct}
                            displayValue={`${decelPct}%`}
                            onChange={setDecelPct}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-medium text-foreground">
                          {locale === "tr" ? "Açı Sabitleme" : "Angle Snapping"}
                        </span>
                        <HeroSwitch
                          label={angleSnapEnabled ? (locale === "tr" ? "AÇIK" : "ON") : "OFF"}
                          checked={angleSnapEnabled}
                          onChange={setAngleSnapEnabled}
                        />
                      </div>

                      <HeroSlider
                        label={locale === "tr" ? "Yoklama Hızı" : "Polling Rate"}
                        min={125}
                        max={1000}
                        step={125}
                        value={pollingWirelessHz}
                        ticks={[125, 250, 500, 1000]}
                        displayValue={`${pollingWirelessHz} Hz`}
                        onChange={(hz) => {
                          const nearest =
                            supportedWirelessRatesHz.reduce((best, cur) =>
                              Math.abs(cur - hz) < Math.abs(best - hz) ? cur : best,
                            ) ?? 1000;
                          writePollingRateWithUndo(nearest, pollingWiredHz);
                        }}
                      />
                    </Card>

                    <Card className="p-3.5 space-y-2.5">
                      <div className="pb-1.5 border-b border-white/[0.08]">
                        <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                          {locale === "tr" ? "PİL TASARRUFU AYARLARI" : "BATTERY SAVER SETTINGS"}
                        </h3>
                      </div>

                      <HeroSlider
                        label={locale === "tr" ? "Uyku Zamanlayıcısı" : "Sleep Timer"}
                        min={1}
                        max={20}
                        step={1}
                        value={effectiveSleep}
                        displayValue={`${effectiveSleep} dk`}
                        onChange={(val) => {
                          setLocalSleep(val);
                          runWithGate(() => onWriteSleepTimerMinutes?.(val));
                        }}
                      />

                      <HeroSlider
                        label={
                          locale === "tr"
                            ? "Aydınlatma Karartma Zamanlayıcısı"
                            : "Illumination Dim Timer"
                        }
                        min={0}
                        max={1200}
                        step={30}
                        value={effectiveDim}
                        displayValue={`${Math.max(0.5, Number((effectiveDim / 60).toFixed(1)))} dk`}
                        onChange={(sec) => {
                          setLocalDim(sec);
                          runWithGate(() => onWriteDimTimerSeconds?.(sec));
                        }}
                      />

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-foreground">
                          {locale === "tr" ? "Yüksek Verimlilik Modu" : "High Efficiency Mode"}
                        </span>
                        <HeroSwitch
                          label=""
                          ariaLabel={
                            locale === "tr" ? "Yüksek Verimlilik Modu" : "High Efficiency Mode"
                          }
                          checked={effectiveHighEff}
                          onChange={(checked) => {
                            setLocalHighEff(checked);
                            runWithGate(() => onWriteHighEfficiencyMode?.(checked));
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-foreground">
                          {locale === "tr" ? "Aydınlatma Akıllı Modu" : "Smart Illumination"}
                        </span>
                        <HeroSwitch
                          label=""
                          ariaLabel={
                            locale === "tr" ? "Aydınlatma Akıllı Modu" : "Smart Illumination"
                          }
                          checked={smartLightingA5}
                          onChange={setSmartLightingA5}
                        />
                      </div>
                    </Card>
                  </>
                )}
              </>
            }
          />
        </div>
      )}

      {/* 3.2 Aerox 3 Gelişmiş (TrueMove Air Optik + Protractor + Angle Snapping + Scroll Bounce) */}
      {resolvedTab === "advanced" && !isAerox5 && (
        <div className="space-y-3 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Compass className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                <span className="text-muted">SENSÖR:</span>
                <span>TrueMove Air Optik</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "matcher",
                      label: locale === "tr" ? "Hassasiyet Eşleştirici" : "Sensitivity Matcher",
                    },
                    { id: "accel", label: locale === "tr" ? "Hızlanma" : "Acceleration" },
                    { id: "sensitivity", label: locale === "tr" ? "Hassasiyet" : "Sensitivity" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-active={advMode === m.id ? "true" : "false"}
                    onClick={() => setAdvMode(m.id)}
                    className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                      advMode === m.id
                        ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            }
            rightAction={
              <button
                type="button"
                onClick={() => setRotationDeg(0)}
                className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground cursor-pointer"
              >
                {locale === "tr" ? "Yüzey Kalibrasyon Testi" : "Surface Calibration Test"}
              </button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="mouseUnderside" />}
            leftColumn={
              <Card className="p-3.5 space-y-3">
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "DÖNDÜRME" : "ROTATION"}
                  </h3>
                </div>
                <p className="text-[11px] text-muted leading-relaxed">
                  {locale === "tr"
                    ? "Doğal kavrama açınıza göre sensör eksenini -45° ile +45° arasında telafi eder."
                    : "Compensates sensor X/Y axis between -45° and +45° to match your natural grip angle."}
                </p>
                <AngleProtractorWidget
                  angleDeg={rotationDeg}
                  enabled={rotationEnabled}
                  onChangeAngle={setRotationDeg}
                  onToggleEnabled={setRotationEnabled}
                />
              </Card>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
                <div
                  aria-hidden="true"
                  className="absolute w-24 h-24 rounded-full bg-[#6C63FF]/35 blur-xl"
                />
                <DeviceProductImage
                  family={familyId}
                  category="mouse"
                  displayName={displayName}
                  sizeClass="h-80 w-80 sm:h-[430px] sm:w-[430px] webgg-hero-prod relative z-10 rotate-[148deg] opacity-90"
                  variant="floating"
                />
                <div className="relative z-20 mt-2 px-3 py-1 rounded-full border border-[#6C63FF]/50 bg-[#0E121A]/85 text-[11px] font-mono text-foreground">
                  TrueMove Air Sensor · {rotationDeg > 0 ? `+${rotationDeg}°` : `${rotationDeg}°`}
                </div>
              </div>
            }
            rightColumn={
              <>
                <Card className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "AÇI SABİTLEME" : "ANGLE SNAPPING"}
                    </h3>
                    <HeroSwitch
                      label=""
                      ariaLabel={locale === "tr" ? "Açı Sabitleme" : "Angle Snapping"}
                      checked={angleSnapEnabled}
                      onChange={setAngleSnapEnabled}
                    />
                  </div>
                  <AngleSnappingSineSvg enabled={angleSnapEnabled} level={angleSnapLevel} />
                  <HeroSlider
                    label={locale === "tr" ? "Sabitleme Düzeyi" : "Snapping Level"}
                    min={1}
                    max={10}
                    step={1}
                    value={angleSnapLevel}
                    isDisabled={!angleSnapEnabled}
                    displayValue={`${angleSnapLevel}/10`}
                    onChange={setAngleSnapLevel}
                  />
                </Card>

                <Card className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "KAYDIRMA ZIPLAMA KORUMASI" : "SCROLL BOUNCE PROTECTION"}
                    </h3>
                    <HeroSwitch
                      label=""
                      ariaLabel={
                        locale === "tr" ? "Kaydırma Zıplama Koruması" : "Scroll Bounce Protection"
                      }
                      checked={scrollBounceEnabled}
                      onChange={setScrollBounceEnabled}
                    />
                  </div>
                  <p className="text-[11px] text-muted leading-relaxed">
                    {locale === "tr"
                      ? "Tekerlek kaydırma sonrası istenmeyen ters yönlü geri sıçrama sinyallerini filtreler."
                      : "Filters unintended reverse-bounce wheel ticks after rapid scrolling."}
                  </p>
                  <HeroSlider
                    label={locale === "tr" ? "Gecikme Eşiği" : "Debounce Threshold"}
                    min={100}
                    max={1500}
                    step={50}
                    value={scrollBounceMs}
                    isDisabled={!scrollBounceEnabled}
                    displayValue={`${scrollBounceMs} ms`}
                    onChange={setScrollBounceMs}
                  />
                </Card>
              </>
            }
          />
        </div>
      )}

      {resolvedTab === "buttons" && (
        <MouseButtonsTab
          locale={locale}
          slots={effectiveSlots}
          onChangeButtonSlots={handleSlotUpdates}
        />
      )}

      {resolvedTab === "rgbPower" && (
        <MouseRgbAndPowerTab
          locale={locale}
          isAerox5={isAerox5}
          familyId={familyId}
          displayName={displayName}
          rgbZones={rgbZones}
          rainbowEnabled={rainbowEnabled ?? localRainbow}
          reactiveColor={reactiveColor !== undefined ? reactiveColor : localReactive}
          startupLighting={startupLighting ?? localStartup}
          sleepMinutes={effectiveSleep}
          dimSeconds={effectiveDim}
          highEfficiencyMode={effectiveHighEff}
          streamingPolicy={effectivePolicy}
          streamingActive={effectiveStreamingActive}
          streamingPaused={effectivePaused}
          onOpenPrismStudio={onOpenPrismStudio}
          onWriteRgbZones={(zones) => writeRgbZonesWithUndo(zones)}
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

      {!hideBottomDock && (
        <BottomActionCapsule
          leftContent={
            <button
              type="button"
              onClick={() => setActiveProfilePill("default")}
              className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.05] hover:bg-white/[0.09] text-[11px] font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "tr" ? "Yeni Yapılandırma" : "New Config"}</span>
            </button>
          }
          livePreviewLabel={
            locale === "tr"
              ? `Canlı Önizleme: ${livePreview ? "Açık" : "Kapalı"}`
              : `Live Preview: ${livePreview ? "On" : "Off"}`
          }
          livePreviewActive={livePreview}
          onToggleLivePreview={setLivePreview}
          onUndo={() => {
            if (mouseUndoStack.length > 0) {
              const revert = mouseUndoStack[mouseUndoStack.length - 1];
              setMouseUndoStack((prev) => prev.slice(0, -1));
              revert?.();
              return;
            }
            if (onUndo && canUndo) {
              onUndo();
              return;
            }
            setActiveProfilePill("default");
          }}
          undoDisabled={onUndo ? !(canUndo || mouseUndoStack.length > 0) : false}
          undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
          primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
          onPrimaryAction={() => runWithGate(onCommitFlash)}
        />
      )}
    </div>
  );
}
