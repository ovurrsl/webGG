import {
  type Aerox3ButtonSlotBinding,
  COMMON_HID_KEY_BINDINGS,
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  describeSenseiRivalButtonAction,
  isSenseiRivalOverdriveDpi,
  type Locale,
  type MouseButtonSlotWriteInput,
  SENSEI_RIVAL_MAX_LOD_TENTHS_MM,
  SENSEI_RIVAL_MIN_DPI,
  SENSEI_RIVAL_MIN_LOD_TENTHS_MM,
  SENSEI_RIVAL_OVERDRIVE_MAX_DPI,
  SENSEI_RIVAL_RATES_HZ,
  SENSEI_RIVAL_SUPERSYNC_PRESETS,
  type SenseiRivalColorCode,
  type SenseiRivalDpiStage,
  type SenseiRivalHighEfficiencyConfig,
  type SenseiRivalHighEfficiencyRateCode,
  type SenseiRivalLedIndicatorMode,
  type SenseiRivalModelCode,
  type SenseiRivalModelIdentity,
  type SenseiRivalPerfProfile,
  type SenseiRivalRateHz,
  type SenseiRivalScrollJumpConfig,
  type SenseiRivalSuperSyncPreset,
  translate,
} from "@webgg/core";
import type { BatteryState } from "@webgg/drivers";
import {
  Activity,
  BatteryCharging,
  Cpu,
  Gauge,
  Keyboard,
  MousePointerClick,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HardwareHeroBanner,
  HeroSlider,
  HeroSwitch,
  SpatialLeaderOverlay,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import {
  Alert,
  Button,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Surface,
} from "../primitives/ui-kit.js";
import { SenseiRivalProLabsTab } from "./SenseiRivalProLabsTab.js";

export type SenseiRivalStudioTabId =
  | "sensitivity"
  | "performance"
  | "buttons"
  | "power"
  | "proLabs";

export interface SenseiRivalProControlPanelProps {
  readonly locale: Locale;
  readonly family: "mouse-sensei-pro" | "mouse-rival-pro";
  readonly identity: SenseiRivalModelIdentity;
  readonly endpointFirmware: string | null;
  readonly mouseFirmware: string | null;
  readonly endpointSerial?: string | null | undefined;
  readonly mouseSerial?: string | null | undefined;
  readonly supportsChargerBattery: boolean;
  readonly battery: BatteryState | null;
  readonly dpiStages: readonly SenseiRivalDpiStage[];
  readonly activeDpiIndex: number;
  readonly perfProfiles: readonly SenseiRivalPerfProfile[];
  readonly activePerfIndex: number;
  readonly buttonSlots: readonly Aerox3ButtonSlotBinding[];
  readonly motionSyncEnabled: boolean;
  readonly lanModeEnabled: boolean;
  readonly maxPerformanceEnabled: boolean;
  readonly clickResponseMs: number;
  readonly scrollJump: SenseiRivalScrollJumpConfig;
  readonly highEfficiency: SenseiRivalHighEfficiencyConfig;
  readonly sleepMinutes: number;
  readonly ledIndicatorMode: SenseiRivalLedIndicatorMode;
  readonly smartMenuDpiEnabled?: boolean | undefined;
  readonly smartMenuDpiValue?: number | undefined;
  readonly onWriteDpiAndLodStages: (
    stages: readonly SenseiRivalDpiStage[],
    activeIndex: number,
  ) => Promise<void> | void;
  readonly onWritePerformanceProfiles: (
    profiles: readonly SenseiRivalPerfProfile[],
    activeIndex: number,
  ) => Promise<void> | void;
  readonly onApplySuperSyncPreset: (
    presetId: SenseiRivalSuperSyncPreset["id"],
  ) => Promise<void> | void;
  readonly onWriteButtonMap: (slots: readonly MouseButtonSlotWriteInput[]) => Promise<void> | void;
  readonly onWriteMotionSync: (enabled: boolean) => Promise<void> | void;
  readonly onWriteLanMode: (enabled: boolean) => Promise<void> | void;
  readonly onWriteMaxPerformance: (enabled: boolean) => Promise<void> | void;
  readonly onWriteClickResponseMs: (ms: number) => Promise<void> | void;
  readonly onWriteScrollJump: (cfg: SenseiRivalScrollJumpConfig) => Promise<void> | void;
  readonly onWriteHighEfficiency: (cfg: SenseiRivalHighEfficiencyConfig) => Promise<void> | void;
  readonly onWriteSleepTimerMinutes: (minutes: number) => Promise<void> | void;
  readonly onWriteLedIndicatorMode: (mode: SenseiRivalLedIndicatorMode) => Promise<void> | void;
  readonly onChangeSmartMenuDpi?: ((enabled: boolean, menuDpi: number) => void) | undefined;
  readonly onPreviewSwitchVariant?:
    | ((modelCode: SenseiRivalModelCode, colorCode: SenseiRivalColorCode) => void)
    | undefined;
  readonly onCommitFlash: () => Promise<void> | void;
}

const DIRECT_BUTTON_ACTIONS: readonly {
  readonly code: number;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { code: 0x01, labelTr: "Sol Tık (0x01)", labelEn: "Left Click (0x01)" },
  { code: 0x02, labelTr: "Sağ Tık (0x02)", labelEn: "Right Click (0x02)" },
  { code: 0x03, labelTr: "Orta Tık (0x03)", labelEn: "Middle Click (0x03)" },
  { code: 0x04, labelTr: "Geri / Tuş 4 (0x04)", labelEn: "Back / Button 4 (0x04)" },
  { code: 0x05, labelTr: "İleri / Tuş 5 (0x05)", labelEn: "Forward / Button 5 (0x05)" },
  { code: 0x06, labelTr: "Fare Tuşu 6 (0x06)", labelEn: "Mouse Button 6 (0x06)" },
  {
    code: 0x07,
    labelTr: "Fare Tuşu 7 · Gizli FW (0x07)",
    labelEn: "Mouse Button 7 · Hidden FW (0x07)",
  },
  {
    code: 0x08,
    labelTr: "Fare Tuşu 8 · Gizli FW (0x08)",
    labelEn: "Mouse Button 8 · Hidden FW (0x08)",
  },
  { code: 0x30, labelTr: "CPI Döngüsü (0x30)", labelEn: "CPI Toggle (0x30)" },
  { code: 0x31, labelTr: "Yukarı Kaydır (0x31)", labelEn: "Scroll Up (0x31)" },
  { code: 0x32, labelTr: "Aşağı Kaydır (0x32)", labelEn: "Scroll Down (0x32)" },
  {
    code: 0x33,
    labelTr: "Sola Yatay Kaydır · Gizli FW (0x33)",
    labelEn: "Pan Left · Hidden FW (0x33)",
  },
  {
    code: 0x34,
    labelTr: "Sağa Yatay Kaydır · Gizli FW (0x34)",
    labelEn: "Pan Right · Hidden FW (0x34)",
  },
  { code: 0x00, labelTr: "Devre Dışı · Gizli FW (0x00)", labelEn: "Disabled · Hidden FW (0x00)" },
];

const QUICK_DPI_CHIPS = [400, 800, 1600, 3200, 6400, 26000, 42000, 65000] as const;
const STAGE_SLOT_KEYS = ["sr-s1", "sr-s2", "sr-s3", "sr-s4", "sr-s5"] as const;
const PERF_SLOT_KEYS = ["sr-p1", "sr-p2", "sr-p3", "sr-p4", "sr-p5"] as const;

const CHORD_KEY_OPTIONS: readonly { readonly hid: number; readonly label: string }[] = [
  { hid: 0x00, label: "— (Yok / None)" },
  ...COMMON_HID_KEY_BINDINGS.filter((b) => b.actionCode === 0x51).map((b) => ({
    hid: b.hidCode,
    label: b.label,
  })),
];

function PollingOscilloscope8K({
  pollingHz,
  reportHz,
}: {
  readonly pollingHz: number;
  readonly reportHz: number;
}) {
  const stepX =
    pollingHz >= 8000
      ? 10
      : pollingHz >= 4000
        ? 15
        : pollingHz >= 2000
          ? 22
          : pollingHz >= 1000
            ? 32
            : 52;
  const pts: string[] = [];
  for (let x = 0; x <= 260; x += stepX) {
    const hi = x % (stepX * 2) === 0;
    const y = hi ? 7 : 31;
    pts.push(`${x},${hi ? 31 : 7} ${x},${y} ${Math.min(260, x + stepX)},${y}`);
  }
  const intervalUs = Math.round(1_000_000 / Math.max(125, pollingHz));
  return (
    <div className="webgg-osc-box p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/90">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Activity className="h-3.5 w-3.5 text-[#ff9f0a]" aria-hidden="true" />
          <span>UWB 8K Telemetry</span>
        </span>
        <span className="font-mono font-bold tabular-nums text-[#ffb547]">
          {pollingHz} Hz ({intervalUs} µs) · Sensor {reportHz} Hz
        </span>
      </div>
      <svg
        viewBox="0 0 260 38"
        className="w-full h-11"
        role="img"
        aria-label={`UWB waveform ${pollingHz} Hz`}
      >
        <path
          d="M0 10H260M0 19H260M0 28H260M52 0V38M104 0V38M156 0V38M208 0V38"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#ff9f0a"
          strokeWidth="2.1"
          strokeLinejoin="round"
          points={pts.join(" ")}
        />
      </svg>
    </div>
  );
}

function encodeButtonSelectValue(slot: Aerox3ButtonSlotBinding): string {
  if (slot.actionCode === 0x51) {
    const activeKeys = slot.paramBytes.filter((k) => k > 0);
    if (activeKeys.length > 1) return "chord";
    return `81:${slot.paramBytes[0] ?? 0}`;
  }
  if (slot.actionCode === 0x61) {
    return `97:${slot.paramBytes[0] ?? 0}`;
  }
  return `${slot.actionCode}:0`;
}

export function SenseiRivalProControlPanel({
  locale,
  family,
  identity,
  endpointFirmware,
  mouseFirmware,
  endpointSerial,
  mouseSerial,
  supportsChargerBattery,
  battery,
  dpiStages,
  activeDpiIndex,
  perfProfiles,
  activePerfIndex,
  buttonSlots,
  motionSyncEnabled,
  lanModeEnabled,
  maxPerformanceEnabled,
  clickResponseMs,
  scrollJump,
  highEfficiency,
  sleepMinutes,
  ledIndicatorMode,
  smartMenuDpiEnabled = false,
  smartMenuDpiValue = 1200,
  onWriteDpiAndLodStages,
  onWritePerformanceProfiles,
  onApplySuperSyncPreset,
  onWriteButtonMap,
  onWriteMotionSync,
  onWriteLanMode,
  onWriteMaxPerformance,
  onWriteClickResponseMs,
  onWriteScrollJump,
  onWriteHighEfficiency,
  onWriteSleepTimerMinutes,
  onWriteLedIndicatorMode,
  onChangeSmartMenuDpi,
  onPreviewSwitchVariant,
  onCommitFlash,
}: SenseiRivalProControlPanelProps) {
  const isTr = locale === "tr";
  const [activeTab, setActiveTab] = useState<SenseiRivalStudioTabId>("sensitivity");
  const [linkXy, setLinkXy] = useState(true);
  const [leftClickGuardError, setLeftClickGuardError] = useState(false);
  const [chordSlotIndex, setChordSlotIndex] = useState(3); // Default Button 4 (Back)
  const [chordKeys, setChordKeys] = useState<readonly [number, number, number, number]>([
    0xe0, 0xe1, 0x06, 0x00,
  ]); // Ctrl + Shift + C

  const stages = dpiStages.length > 0 ? dpiStages : DEFAULT_SENSEI_RIVAL_DPI_STAGES;
  const safeDpiIdx = Math.max(0, Math.min(stages.length - 1, activeDpiIndex));
  const currentStage = stages[safeDpiIdx] ?? {
    x: 800,
    y: 800,
    lodTenthsMm: 10,
    ladTenthsMm: 10,
  };

  const profiles = perfProfiles.length > 0 ? perfProfiles : DEFAULT_SENSEI_RIVAL_PERF_PROFILES;
  const safePerfIdx = Math.max(0, Math.min(profiles.length - 1, activePerfIndex));
  const currentPerf = profiles[safePerfIdx] ?? { pollingHz: 8000, reportHz: 8000 };

  const slots = buttonSlots.length === 8 ? buttonSlots : DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS;

  const isOverdrive =
    isSenseiRivalOverdriveDpi(currentStage.x) || isSenseiRivalOverdriveDpi(currentStage.y);

  const tabs: readonly StudioTabItem<SenseiRivalStudioTabId>[] = [
    { id: "sensitivity", label: translate(locale, "web.tabSrSensitivity") },
    { id: "performance", label: translate(locale, "web.tabSrPerformance") },
    { id: "buttons", label: translate(locale, "web.tabSrButtons") },
    { id: "power", label: translate(locale, "web.tabSrPower") },
    { id: "proLabs", label: translate(locale, "web.tabSrProLabs") },
  ];

  const updateCurrentDpiStage = (patch: Partial<SenseiRivalDpiStage>) => {
    const next = stages.map((st, idx) => (idx === safeDpiIdx ? { ...st, ...patch } : st));
    void onWriteDpiAndLodStages(next, safeDpiIdx);
  };

  const updateCurrentPerfProfile = (
    nextPollingHz: SenseiRivalRateHz,
    nextReportHz: SenseiRivalRateHz,
  ) => {
    const clampedReport = Math.min(nextPollingHz, nextReportHz) as SenseiRivalRateHz;
    const next = profiles.map((p, idx) =>
      idx === safePerfIdx ? { pollingHz: nextPollingHz, reportHz: clampedReport } : p,
    );
    void onWritePerformanceProfiles(next, safePerfIdx);
  };

  const handleApplyButtonSlot = (slotIdx: number, nextBinding: MouseButtonSlotWriteInput) => {
    const nextInputs: MouseButtonSlotWriteInput[] = slots.map((s, idx) =>
      idx === slotIdx ? nextBinding : { actionCode: s.actionCode, paramBytes: s.paramBytes },
    );
    const hasLeftClick = nextInputs.some((s) => (s.actionCode & 0xff) === 0x01);
    if (!hasLeftClick) {
      setLeftClickGuardError(true);
      return;
    }
    setLeftClickGuardError(false);
    void onWriteButtonMap(nextInputs);
  };

  const handleApplyChord = () => {
    handleApplyButtonSlot(chordSlotIndex, {
      actionCode: 0x51,
      paramBytes: chordKeys,
    });
  };

  const chargerPercent = battery?.chargerBatteryPercent ?? null;

  return (
    <div className="space-y-4" data-testid={`sensei-rival-studio-${family}`}>
      <HardwareHeroBanner
        family={family}
        category="mouse"
        imagePath={identity.imagePath}
        displayName={`${identity.modelName} · ${isTr ? (identity.colorCode === 1 ? "Beyaz" : "Siyah") : identity.colorName}`}
        subtitle={
          isTr
            ? `TrueMove Pro+ 65K · UWB 8000 Hz · Alıcı FW ${endpointFirmware ?? "—"} · Fare FW ${mouseFirmware ?? "—"}${mouseSerial ? ` · SN ${mouseSerial}` : ""}`
            : `TrueMove Pro+ 65K · UWB 8000 Hz · Receiver FW ${endpointFirmware ?? "—"} · Mouse FW ${mouseFirmware ?? "—"}${mouseSerial ? ` · SN ${mouseSerial}` : ""}`
        }
        compatBadge={isTr ? "8K UWB" : "8K UWB"}
        compatLabel={
          endpointSerial
            ? `${identity.modelName} (${endpointSerial})`
            : `${identity.modelName} · 0xFFC0/0xFFC1`
        }
        badges={
          <>
            <StatusPill tone="ok">{translate(locale, "web.srAntiBrickBadge")}</StatusPill>
            {battery?.connectionState === "connected_sleeping" ? (
              <StatusPill tone="warn">
                {isTr ? "Kablosuz Uyku Modu (0xBC=0)" : "Wireless Sleep (0xBC=0)"}
              </StatusPill>
            ) : (
              <StatusPill tone="ok">
                {isTr ? "Fare Pili" : "Mouse"}:{" "}
                {battery?.percent !== null && battery?.percent !== undefined
                  ? `%${battery.percent}`
                  : "—"}
                {battery?.isCharging ? (isTr ? " ⚡ Şarj" : " ⚡ Chg") : ""}
              </StatusPill>
            )}
            {supportsChargerBattery && (
              <StatusPill tone="local">
                {isTr ? "Baz İstasyonu Yedek Pil" : "Base Spare Battery"}:{" "}
                {chargerPercent !== null ? `%${chargerPercent}` : "—"}
              </StatusPill>
            )}
            {currentPerf.pollingHz === 8000 && (
              <StatusPill tone="warn">{translate(locale, "web.srOverpollingBadge")}</StatusPill>
            )}
            {isOverdrive && (
              <StatusPill tone="danger">{translate(locale, "web.srOverdriveBadge")}</StatusPill>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onPreviewSwitchVariant && (
              <Select
                aria-label={isTr ? "Model ve Renk Varyantı" : "Model & Color Variant"}
                value={`${identity.modelCode}:${identity.colorCode}`}
                variant="primary"
                onChange={(next) => {
                  if (!next) return;
                  const [mStr, cStr] = String(next).split(":");
                  onPreviewSwitchVariant(
                    (Number(mStr) & 0x03) as SenseiRivalModelCode,
                    (Number(cStr) === 1 ? 1 : 0) as SenseiRivalColorCode,
                  );
                }}
              >
                <Label className="sr-only">
                  {isTr ? "Model ve Renk Varyantı" : "Model & Color Variant"}
                </Label>
                <Select.Trigger className="h-8 text-xs min-w-[180px]">
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {[
                      { id: "0:0", label: "Sensei Pro · Black" },
                      { id: "0:1", label: "Sensei Pro · White" },
                      { id: "1:0", label: "Sensei Pro Mini · Black" },
                      { id: "1:1", label: "Sensei Pro Mini · White" },
                      { id: "2:0", label: "Rival Pro · Black" },
                      { id: "2:1", label: "Rival Pro · White" },
                      { id: "3:0", label: "Rival Pro Mini · Black" },
                      { id: "3:1", label: "Rival Pro Mini · White" },
                    ].map((opt) => (
                      <ListBox.Item key={opt.id} id={opt.id} textValue={opt.label}>
                        {opt.label}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
            )}
            <Button size="sm" variant="primary" onPress={() => void onCommitFlash()}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {translate(locale, "web.srSaveOnboard")}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StudioTabBar
          ariaLabel={
            isTr ? "Sensei ve Rival Pro 8K Stüdyo Sekmeleri" : "Sensei & Rival Pro 8K Studio Tabs"
          }
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {/* TAB 1: 65K CPI & INDEPENDENT LOD / LAD + SCROLL JUMP */}
      {activeTab === "sensitivity" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Surface
            variant="secondary"
            className="lg:col-span-5 rounded-2xl border border-border p-4 flex flex-col justify-between gap-4"
          >
            <GlassBandHeader
              tone="indigo"
              as="h3"
              icon={<SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden="true" />}
              title={
                isTr ? "Kademeler & Uzamsal Sensör Haritası" : "CPI Stages & Spatial Sensor Map"
              }
              actions={
                <StatusPill tone="local">
                  {stages.length}/5 {isTr ? "Kademe" : "Stages"}
                </StatusPill>
              }
            />

            <div className="relative flex items-center justify-center min-h-[210px] rounded-xl bg-background/50 border border-border overflow-hidden">
              <SpatialLeaderOverlay variant="mouse" />
              <DeviceProductImage
                family={family}
                category="mouse"
                imagePath={identity.imagePath}
                displayName={identity.modelName}
                sizeClass="h-44 w-44 relative z-10"
                variant="floating"
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {stages.map((st, idx) => (
                  <Button
                    key={STAGE_SLOT_KEYS[idx] ?? `sr-s-${st.x}`}
                    size="sm"
                    variant={idx === safeDpiIdx ? "primary" : "secondary"}
                    onPress={() => void onWriteDpiAndLodStages(stages, idx)}
                  >
                    S{idx + 1} · {st.x}
                    {st.x !== st.y ? `/${st.y}` : ""} CPI
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={stages.length >= 5}
                  onPress={() => {
                    if (stages.length >= 5) return;
                    const next = [
                      ...stages,
                      { x: 3200, y: 3200, lodTenthsMm: 10, ladTenthsMm: 10 },
                    ];
                    void onWriteDpiAndLodStages(next, next.length - 1);
                  }}
                >
                  + {translate(locale, "web.addDpiStage")}
                </Button>
                <Button
                  size="sm"
                  variant="tertiary"
                  isDisabled={stages.length <= 1}
                  onPress={() => {
                    if (stages.length <= 1) return;
                    const next = stages.filter((_, idx) => idx !== safeDpiIdx);
                    void onWriteDpiAndLodStages(next, Math.max(0, safeDpiIdx - 1));
                  }}
                >
                  {translate(locale, "web.removeDpiStage")}
                </Button>
              </div>
            </div>
          </Surface>

          <div className="lg:col-span-7 space-y-4">
            <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-4">
              <GlassBandHeader
                tone="cyan"
                as="h3"
                icon={<Gauge className="h-4 w-4 text-accent" aria-hidden="true" />}
                title={
                  isTr
                    ? `Kademe ${safeDpiIdx + 1} — 1..65.000 CPI & Bağımsız LOD / LAD (0x34)`
                    : `Stage ${safeDpiIdx + 1} — 1..65,000 CPI & Independent LOD / LAD (0x34)`
                }
                actions={
                  <HeroSwitch
                    label={translate(locale, "web.mouseLinkXy")}
                    checked={linkXy}
                    onChange={setLinkXy}
                  />
                }
              />

              {isOverdrive && (
                <Alert status="warning" role="status">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description className="text-xs">
                      {isTr
                        ? "Overdrive Bölgesi (> 42.000 CPI): Sensör interpolasyonu aktif; e-spor için 400–42.000 doğal aralık önerilir."
                        : "Overdrive Zone (> 42,000 CPI): Sensor interpolation active; 400–42,000 native range recommended for esports."}
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="flex flex-wrap gap-1.5">
                {QUICK_DPI_CHIPS.map((presetDpi) => (
                  <Button
                    key={presetDpi}
                    size="sm"
                    variant={currentStage.x === presetDpi ? "primary" : "tertiary"}
                    onPress={() =>
                      updateCurrentDpiStage(
                        linkXy ? { x: presetDpi, y: presetDpi } : { x: presetDpi },
                      )
                    }
                  >
                    {presetDpi >= 1000 ? `${presetDpi / 1000}K` : presetDpi}
                  </Button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <HeroSlider
                    label={linkXy ? "X / Y CPI (1–65000)" : "X CPI (1–65000)"}
                    min={SENSEI_RIVAL_MIN_DPI}
                    max={SENSEI_RIVAL_OVERDRIVE_MAX_DPI}
                    step={50}
                    value={currentStage.x}
                    displayValue={`${currentStage.x} CPI`}
                    onChange={(val) =>
                      updateCurrentDpiStage(linkXy ? { x: val, y: val } : { x: val })
                    }
                  />
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor="sr-exact-x-dpi"
                      className="text-xs text-muted whitespace-nowrap"
                    >
                      {isTr ? "1-CPI Hassas X:" : "Exact 1-CPI X:"}
                    </Label>
                    <Input
                      id="sr-exact-x-dpi"
                      type="number"
                      min={1}
                      max={65000}
                      value={String(currentStage.x)}
                      onChange={(e) => {
                        const v = Math.max(1, Math.min(65000, Number(e.target.value) || 800));
                        updateCurrentDpiStage(linkXy ? { x: v, y: v } : { x: v });
                      }}
                    />
                  </div>
                </div>

                {!linkXy && (
                  <div className="space-y-2">
                    <HeroSlider
                      label="Y CPI (1–65000)"
                      min={SENSEI_RIVAL_MIN_DPI}
                      max={SENSEI_RIVAL_OVERDRIVE_MAX_DPI}
                      step={50}
                      value={currentStage.y}
                      displayValue={`${currentStage.y} CPI`}
                      onChange={(val) => updateCurrentDpiStage({ y: val })}
                    />
                    <div className="flex items-center gap-2">
                      <Label
                        htmlFor="sr-exact-y-dpi"
                        className="text-xs text-muted whitespace-nowrap"
                      >
                        {isTr ? "1-CPI Hassas Y:" : "Exact 1-CPI Y:"}
                      </Label>
                      <Input
                        id="sr-exact-y-dpi"
                        type="number"
                        min={1}
                        max={65000}
                        value={String(currentStage.y)}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(65000, Number(e.target.value) || 800));
                          updateCurrentDpiStage({ y: v });
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
                <HeroSlider
                  label={
                    isTr
                      ? "Lift-Off Distance · Kalkış (0.7–1.7 mm)"
                      : "Lift-Off Distance · LOD (0.7–1.7 mm)"
                  }
                  min={SENSEI_RIVAL_MIN_LOD_TENTHS_MM}
                  max={SENSEI_RIVAL_MAX_LOD_TENTHS_MM}
                  step={1}
                  value={currentStage.lodTenthsMm}
                  displayValue={`${(currentStage.lodTenthsMm / 10).toFixed(1)} mm`}
                  onChange={(val) => updateCurrentDpiStage({ lodTenthsMm: val })}
                />
                <HeroSlider
                  label={
                    isTr
                      ? "Landing Distance · İniş (0.7–1.7 mm)"
                      : "Landing Distance · LAD (0.7–1.7 mm)"
                  }
                  min={SENSEI_RIVAL_MIN_LOD_TENTHS_MM}
                  max={SENSEI_RIVAL_MAX_LOD_TENTHS_MM}
                  step={1}
                  value={currentStage.ladTenthsMm}
                  displayValue={`${(currentStage.ladTenthsMm / 10).toFixed(1)} mm`}
                  onChange={(val) => updateCurrentDpiStage({ ladTenthsMm: val })}
                />
              </div>
            </Surface>

            <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
              <GlassBandHeader
                tone="violet"
                as="h3"
                icon={<ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />}
                title={
                  isTr
                    ? "Scroll Jump Koruması (Tekerlek Sıçrama Filtresi · 0x96/0x16)"
                    : "Scroll Jump Protection (Reverse-Tick Suppression · 0x96/0x16)"
                }
                actions={
                  <HeroSwitch
                    label={isTr ? "Aktif" : "Enabled"}
                    checked={scrollJump.enabled}
                    onChange={(enabled) =>
                      void onWriteScrollJump({ enabled, delayMs: scrollJump.delayMs })
                    }
                  />
                }
              />
              <HeroSlider
                label={
                  isTr ? "Bastırma Penceresi (100–1500 ms)" : "Suppression Window (100–1500 ms)"
                }
                min={100}
                max={1500}
                step={100}
                value={scrollJump.delayMs}
                isDisabled={!scrollJump.enabled}
                displayValue={`${scrollJump.delayMs} ms`}
                onChange={(delayMs) =>
                  void onWriteScrollJump({ enabled: scrollJump.enabled, delayMs })
                }
              />
            </Surface>
          </div>
        </div>
      )}

      {/* TAB 2: 8000 HZ UWB POLLING + SENSOR REPORT RATE + SUPERSYNC + CLICK DEBOUNCE */}
      {activeTab === "performance" && (
        <div className="space-y-4">
          <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
            <GlassBandHeader
              tone="indigo"
              as="h3"
              icon={<Zap className="h-4 w-4 text-accent" aria-hidden="true" />}
              title={
                isTr
                  ? "SuperSync Harmonik Ön-Ayarları (Polling + Sensör + Tık Tepkisi + Motion Sync)"
                  : "SuperSync Harmonic Presets (Polling + Sensor + Click Debounce + Motion Sync)"
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {SENSEI_RIVAL_SUPERSYNC_PRESETS.map((preset) => {
                const titles: Record<SenseiRivalSuperSyncPreset["id"], string> = {
                  "esports-8k": isTr ? "E-Spor 8K Overpolling" : "Esports 8K Overpolling",
                  "harmonic-4k": isTr ? "Harmonik 4K Dengeli" : "Harmonic 4K Synced",
                  "tournament-2k": isTr ? "Turnuva 2K + LAN Kalkanı" : "Tournament 2K + LAN Shield",
                  "endurance-1k": isTr ? "Maraton 1K Uzun Pil" : "Endurance 1K Battery",
                };
                return (
                  <Surface
                    key={preset.id}
                    variant="tertiary"
                    className="rounded-xl border border-border p-3 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-foreground">{titles[preset.id]}</div>
                      <div className="font-mono text-[11px] text-muted">
                        UWB {preset.pollingHz} Hz · Sensor {preset.reportHz} Hz ·{" "}
                        {preset.clickResponseMs} ms
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => void onApplySuperSyncPreset(preset.id)}
                    >
                      {isTr ? "SuperSync Uygula" : "Apply SuperSync"}
                    </Button>
                  </Surface>
                );
              })}
            </div>
          </Surface>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Surface
              variant="secondary"
              className="lg:col-span-7 rounded-2xl border border-border p-4 space-y-4"
            >
              <GlassBandHeader
                tone="cyan"
                as="h3"
                icon={<Activity className="h-4 w-4 text-accent" aria-hidden="true" />}
                title={
                  isTr
                    ? "5 Kademeli UWB Polling & Sensör Rapor Hızı (0xAD/0x2D)"
                    : "5-Stage UWB Polling & Sensor Report Rate (0xAD/0x2D)"
                }
                actions={
                  <StatusPill tone="local">
                    P{safePerfIdx + 1} · {currentPerf.pollingHz}/{currentPerf.reportHz} Hz
                  </StatusPill>
                }
              />

              <PollingOscilloscope8K
                pollingHz={currentPerf.pollingHz}
                reportHz={currentPerf.reportHz}
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {profiles.map((prof, idx) => (
                  <Button
                    key={PERF_SLOT_KEYS[idx] ?? `sr-p-${prof.pollingHz}`}
                    size="sm"
                    variant={idx === safePerfIdx ? "primary" : "secondary"}
                    onPress={() => void onWritePerformanceProfiles(profiles, idx)}
                  >
                    P{idx + 1} · {prof.pollingHz} / {prof.reportHz} Hz
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="tertiary"
                  isDisabled={profiles.length >= 5}
                  onPress={() => {
                    if (profiles.length >= 5) return;
                    const next = [...profiles, { pollingHz: 4000, reportHz: 4000 } as const];
                    void onWritePerformanceProfiles(next, next.length - 1);
                  }}
                >
                  + {isTr ? "Profil Ekle" : "Add Slot"}
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    {isTr ? "UWB Polling Hızı (125–8000 Hz)" : "UWB Polling Rate (125–8000 Hz)"}
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {SENSEI_RIVAL_RATES_HZ.map((hz) => (
                      <Button
                        key={`poll-${hz}`}
                        size="sm"
                        variant={currentPerf.pollingHz === hz ? "primary" : "secondary"}
                        onPress={() =>
                          updateCurrentPerfProfile(
                            hz,
                            Math.min(hz, currentPerf.reportHz) as SenseiRivalRateHz,
                          )
                        }
                      >
                        {hz} Hz
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    {isTr
                      ? "Sensör Rapor Hızı (<= Polling Hızı)"
                      : "Sensor Report Rate (<= Polling Rate)"}
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    {SENSEI_RIVAL_RATES_HZ.map((hz) => (
                      <Button
                        key={`rep-${hz}`}
                        size="sm"
                        isDisabled={hz > currentPerf.pollingHz}
                        variant={currentPerf.reportHz === hz ? "primary" : "secondary"}
                        onPress={() => updateCurrentPerfProfile(currentPerf.pollingHz, hz)}
                      >
                        {hz} Hz
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </Surface>

            <Surface
              variant="secondary"
              className="lg:col-span-5 rounded-2xl border border-border p-4 space-y-4"
            >
              <GlassBandHeader
                tone="green"
                as="h3"
                icon={<Cpu className="h-4 w-4 text-accent" aria-hidden="true" />}
                title={
                  isTr
                    ? "Tıklama Tepkisi & Turnuva Sensör Bayrakları"
                    : "Click Response & Tournament Sensor Flags"
                }
              />

              <HeroSlider
                label={
                  isTr
                    ? "Tıklama Tepki Süresi / Debounce (0–20 ms · 0x1C)"
                    : "Click Response Debounce (0–20 ms · 0x1C)"
                }
                min={0}
                max={20}
                step={1}
                value={clickResponseMs}
                displayValue={`${clickResponseMs} ms`}
                onChange={(ms) => void onWriteClickResponseMs(ms)}
              />

              <div className="space-y-3 pt-2 border-t border-border">
                <HeroSwitch
                  label={
                    isTr
                      ? "Motion Sync (USB Sorgu Senkronizasyonu · 0x18)"
                      : "Motion Sync (USB Frame Alignment · 0x18)"
                  }
                  checked={motionSyncEnabled}
                  onChange={(en) => void onWriteMotionSync(en)}
                />
                <HeroSwitch
                  label={
                    isTr
                      ? "LAN Turnuva Modu (Yüksek RF Çıkış Kalkanı · 0x1A)"
                      : "LAN Tournament Mode (High-Density RF Shield · 0x1A)"
                  }
                  checked={lanModeEnabled}
                  onChange={(en) => void onWriteLanMode(en)}
                />
                <HeroSwitch
                  label={
                    isTr
                      ? "Max Performance (Sıfır Sensör Uyku Gecikmesi · 0x1B)"
                      : "Max Performance (Zero Sensor Idle Latency · 0x1B)"
                  }
                  checked={maxPerformanceEnabled}
                  onChange={(en) => void onWriteMaxPerformance(en)}
                />
              </div>
            </Surface>
          </div>
        </div>
      )}

      {/* TAB 3: 8 BUTTON SLOTS + HIDDEN CODES + 4-KEY HARDWARE CHORD BUILDER */}
      {activeTab === "buttons" && (
        <div className="space-y-4">
          {leftClickGuardError && (
            <Alert status="danger" role="alert">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="text-xs font-semibold">
                  {translate(locale, "web.mouseLeftClickGuard")}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
            <GlassBandHeader
              tone="indigo"
              as="h3"
              icon={<MousePointerClick className="h-4 w-4 text-accent" aria-hidden="true" />}
              title={
                isTr
                  ? "8-Yuva Donanım Tuş Haritası + Gizli Firmware Kodları (0xAA/0x2A)"
                  : "8-Slot Hardware Button Map + Hidden Firmware Actions (0xAA/0x2A)"
              }
              actions={<StatusPill tone="local">8×5B Onboard</StatusPill>}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {slots.map((slot) => {
                const encoded = encodeButtonSelectValue(slot);
                return (
                  <Surface
                    key={slot.slotIndex}
                    variant="tertiary"
                    className="rounded-xl border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        #{slot.slotIndex + 1} · {slot.slotName}
                      </span>
                      <Chip size="sm" variant="soft" color="accent">
                        <Chip.Label className="font-mono truncate max-w-[180px]">
                          {describeSenseiRivalButtonAction(slot.actionCode, slot.paramBytes)}
                        </Chip.Label>
                      </Chip>
                    </div>

                    <Select
                      fullWidth
                      aria-label={slot.slotName}
                      value={encoded}
                      variant="primary"
                      onChange={(next) => {
                        if (!next || String(next) === "chord") return;
                        const [codeStr, paramStr] = String(next).split(":");
                        handleApplyButtonSlot(slot.slotIndex, {
                          actionCode: Number(codeStr ?? 0) & 0xff,
                          paramBytes: [Number(paramStr ?? 0) & 0xff, 0, 0, 0],
                        });
                      }}
                    >
                      <Label className="sr-only">{slot.slotName}</Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {encoded === "chord" && (
                            <ListBox.Item id="chord" textValue={slot.actionName}>
                              {slot.actionName}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          )}
                          {DIRECT_BUTTON_ACTIONS.map((act) => {
                            const id = `${act.code}:0`;
                            const label = isTr ? act.labelTr : act.labelEn;
                            return (
                              <ListBox.Item key={id} id={id} textValue={label}>
                                {label}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            );
                          })}
                          {COMMON_HID_KEY_BINDINGS.map((b) => {
                            const id = `${b.actionCode}:${b.hidCode}`;
                            const prefix = b.category === "media" ? "Media" : "Key";
                            const label = `${prefix}: ${b.label}`;
                            return (
                              <ListBox.Item key={id} id={id} textValue={label}>
                                {label}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            );
                          })}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </Surface>
                );
              })}
            </div>
          </Surface>

          {/* 4-Key Hardware Chord Builder */}
          <Surface variant="secondary" className="rounded-2xl border border-border p-4 space-y-3">
            <GlassBandHeader
              tone="violet"
              as="h3"
              icon={<Keyboard className="h-4 w-4 text-accent" aria-hidden="true" />}
              title={
                isTr
                  ? "4-Tuş Donanım Kısayol (Chord) Derleyici — keyCodes[0..3] (0x51)"
                  : "4-Key Hardware Chord Compiler — keyCodes[0..3] (0x51)"
              }
              actions={
                <StatusPill tone="ok">
                  {describeSenseiRivalButtonAction(0x51, chordKeys)}
                </StatusPill>
              }
            />
            <p className="text-xs text-muted">
              {isTr
                ? "Resmi GG Web arayüzünde kapalı olan 4 eşzamanlı HID klavye tuşunu (ör. Ctrl + Shift + Alt + Tuş) doğrudan farenin 5-baytlık 0x2A yuvasına yazar."
                : "Writes up to 4 simultaneous HID keyboard usages (e.g. Ctrl + Shift + Alt + Key) directly into the mouse's 5-byte 0x2A hardware slot."}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
              <Select
                aria-label={isTr ? "Hedef Fare Tuşu" : "Target Mouse Slot"}
                value={String(chordSlotIndex)}
                variant="primary"
                onChange={(next) => {
                  if (next !== null) setChordSlotIndex(Number(next));
                }}
              >
                <Label className="text-xs font-semibold">
                  {isTr ? "Hedef Fare Tuşu" : "Target Mouse Slot"}
                </Label>
                <Select.Trigger className="h-8 text-xs">
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {slots.map((s) => (
                      <ListBox.Item
                        key={s.slotIndex}
                        id={String(s.slotIndex)}
                        textValue={`#${s.slotIndex + 1} ${s.slotName}`}
                      >
                        #{s.slotIndex + 1} {s.slotName}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>

              {([0, 1, 2, 3] as const).map((kIdx) => {
                const label = isTr ? `Tuş ${kIdx + 1}` : `Key ${kIdx + 1}`;
                return (
                  <Select
                    key={kIdx}
                    aria-label={label}
                    value={String(chordKeys[kIdx])}
                    variant="primary"
                    onChange={(next) => {
                      if (next === null) return;
                      const nextTuple = [...chordKeys] as [number, number, number, number];
                      nextTuple[kIdx] = Number(next) & 0xff;
                      setChordKeys(nextTuple);
                    }}
                  >
                    <Label className="text-xs font-semibold">{label}</Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        {CHORD_KEY_OPTIONS.map((opt) => (
                          <ListBox.Item
                            key={`${kIdx}-${opt.hid}`}
                            id={String(opt.hid)}
                            textValue={opt.label}
                          >
                            {opt.label}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    </Select.Popover>
                  </Select>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button size="sm" variant="primary" onPress={handleApplyChord}>
                {isTr
                  ? "4-Tuş Kısayolu Donanıma Yaz (0x2A)"
                  : "Write 4-Key Chord to Hardware (0x2A)"}
              </Button>
            </div>
          </Surface>
        </div>
      )}

      {/* TAB 4: DUAL BATTERY (MOUSE + BASE STATION SPARE), POWER & BASE LED */}
      {activeTab === "power" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Surface
            variant="secondary"
            className="lg:col-span-6 rounded-2xl border border-border p-4 space-y-4"
          >
            <GlassBandHeader
              tone="green"
              as="h3"
              icon={<BatteryCharging className="h-4 w-4 text-success" aria-hidden="true" />}
              title={
                isTr
                  ? "Çift Batarya Telemetrisi & Uyku Zamanlayıcı (0x92 / 0x29)"
                  : "Dual Battery Telemetry & Sleep Timer (0x92 / 0x29)"
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <Surface variant="tertiary" className="rounded-xl border border-border p-3 space-y-1">
                <div className="text-muted">
                  {isTr ? "Aktif Fare Bataryası" : "Active Mouse Battery"}
                </div>
                <div className="text-lg font-mono font-bold tabular-nums">
                  {battery?.percent !== null && battery?.percent !== undefined
                    ? `%${battery.percent}`
                    : isTr
                      ? "Uykuda"
                      : "Sleeping"}
                </div>
                <div className="text-[11px] text-muted">
                  {battery?.isCharging
                    ? isTr
                      ? "USB-C Şarj Oluyor"
                      : "Charging via USB-C"
                    : isTr
                      ? "UWB Kablosuz Deşarj"
                      : "Discharging on UWB"}
                </div>
              </Surface>

              <Surface variant="tertiary" className="rounded-xl border border-border p-3 space-y-1">
                <div className="text-muted">
                  {isTr
                    ? "Baz İstasyonu Yedek Batarya (0x1880)"
                    : "Base Station Spare Battery (0x1880)"}
                </div>
                <div className="text-lg font-mono font-bold tabular-nums">
                  {supportsChargerBattery && chargerPercent !== null
                    ? `%${chargerPercent}`
                    : isTr
                      ? "Yalnızca 0x1880 Baz"
                      : "0x1880 Base Only"}
                </div>
                <div className="text-[11px] text-muted">
                  {supportsChargerBattery && chargerPercent !== null && chargerPercent >= 95
                    ? isTr
                      ? "Anında Değişime Hazır (Hot-Swap)"
                      : "Hot-Swap Ready"
                    : isTr
                      ? "Şarj Yuvası İzleniyor"
                      : "Charger Bay Monitored"}
                </div>
              </Surface>
            </div>

            <HeroSlider
              label={
                isTr
                  ? "Hareketsizlik Uyku Süresi (1–20 dk · 0x29)"
                  : "Inactivity Sleep Timer (1–20 min · 0x29)"
              }
              min={1}
              max={20}
              step={1}
              value={sleepMinutes}
              displayValue={`${sleepMinutes} ${isTr ? "dk" : "min"}`}
              onChange={(min) => void onWriteSleepTimerMinutes(min)}
            />
          </Surface>

          <Surface
            variant="secondary"
            className="lg:col-span-6 rounded-2xl border border-border p-4 space-y-4"
          >
            <GlassBandHeader
              tone="indigo"
              as="h3"
              icon={<Zap className="h-4 w-4 text-accent" aria-hidden="true" />}
              title={
                isTr
                  ? "Düşük Güç Koruması (0x19) & Baz İstasyonu LED (0x25)"
                  : "Low Power Guard (0x19) & Base Station LED (0x25)"
              }
            />

            <HeroSlider
              label={
                isTr
                  ? "Düşük Pil Tetikleme Eşiği (%5–%20)"
                  : "Low Battery Trigger Threshold (5%–20%)"
              }
              min={5}
              max={20}
              step={1}
              value={highEfficiency.batteryThresholdPercent}
              displayValue={`%${highEfficiency.batteryThresholdPercent}`}
              onChange={(batteryThresholdPercent) =>
                void onWriteHighEfficiency({
                  batteryThresholdPercent,
                  rateCode: highEfficiency.rateCode,
                })
              }
            />

            <div className="space-y-1.5 text-xs">
              <Label className="text-xs font-semibold">
                {isTr ? "Eşik Altında Otomatik Polling Düşürme" : "Low-Battery Fallback Action"}
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { code: 3, label: "1000 Hz" },
                    { code: 4, label: "500 Hz" },
                    { code: 5, label: "250 Hz" },
                    { code: 6, label: "125 Hz" },
                    { code: 7, label: isTr ? "Sadece LED Uyarısı" : "LED Warning Only" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.code}
                    size="sm"
                    variant={highEfficiency.rateCode === item.code ? "primary" : "secondary"}
                    onPress={() =>
                      void onWriteHighEfficiency({
                        batteryThresholdPercent: highEfficiency.batteryThresholdPercent,
                        rateCode: item.code as SenseiRivalHighEfficiencyRateCode,
                      })
                    }
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-border text-xs">
              <Label className="text-xs font-semibold">
                {isTr
                  ? "Baz İstasyonu Durum LED Modu (0x25)"
                  : "Base Station Status LED Mode (0x25)"}
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { mode: 0, label: isTr ? "Polling × Sensör Hızı" : "Polling × Sensor Rate" },
                    { mode: 1, label: isTr ? "Fare Pil Seviyesi" : "Mouse Battery Level" },
                    { mode: 2, label: isTr ? "Kapalı (Gece Modu)" : "Off (Stealth)" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.mode}
                    size="sm"
                    variant={ledIndicatorMode === item.mode ? "primary" : "secondary"}
                    onPress={() =>
                      void onWriteLedIndicatorMode(item.mode as SenseiRivalLedIndicatorMode)
                    }
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
          </Surface>
        </div>
      )}

      {/* TAB 5: PURE-BROWSER 8K PRO LABS */}
      {activeTab === "proLabs" && (
        <SenseiRivalProLabsTab
          locale={locale}
          dpiStages={stages}
          activeDpiIndex={safeDpiIdx}
          smartMenuDpiEnabled={smartMenuDpiEnabled}
          smartMenuDpiValue={smartMenuDpiValue}
          onApplyRamDpiStages={onWriteDpiAndLodStages}
          onChangeSmartMenuDpi={(en, val) => onChangeSmartMenuDpi?.(en, val)}
        />
      )}
    </div>
  );
}
