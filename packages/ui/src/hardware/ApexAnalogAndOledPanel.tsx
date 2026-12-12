import type { Locale } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
  type RgbColor,
  type Schema19KeyBindingEntry,
} from "@webgg/drivers";
import {
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
  type PerKeyRgbEffectSpec,
  renderBatteryOledWidget128x40,
  renderTelemetryOledWidget128x40,
  type StreamingPolicyMode,
  shouldPauseLiveStream,
} from "@webgg/effects";
import {
  ArrowRight,
  Cpu,
  Globe,
  Keyboard,
  Layers,
  MousePointer2,
  RotateCcw,
  Shield,
  Sparkles,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  BottomActionCapsule,
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  HeroSwitch,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { Button, Card, Label, ListBox, Select, Surface } from "../primitives/ui-kit.js";
import { ApexKeybindingsTab, ApexPerKeyRgbTab } from "./ApexBindingsAndRgbPanels.js";
import {
  ApexDualActuationSection,
  ApexRapidTapProtectionTab,
  type DualActuationUpdate,
  type RapidTapPair,
} from "./ApexDualAndSocdPanels.js";
import { ApexOledTab } from "./ApexOledTab.js";
import { IsoUkKeyboardMap } from "./IsoUkKeyboardMap.js";

export type ApexStudioTabId =
  | "bindings"
  | "actuation"
  | "dualBindings"
  | "dualActuation"
  | "metaBindings"
  | "oled"
  | "socd"
  | "rgb";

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
  readonly hideBottomDock?: boolean | undefined;
  readonly canUndo?: boolean | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly onCommitFlash?: (() => void) | undefined;
  readonly onOpenPrismStudio?: (() => void) | undefined;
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

const META_ROWS: readonly {
  readonly badge: string;
  readonly colorClass: string;
  readonly descTr: string;
  readonly descEn: string;
}[] = [
  {
    badge: "I",
    colorClass: "bg-[#FF5200] text-white border-[#FF5200]",
    descTr: "Aktivasyon Seviyesini Yükselt",
    descEn: "Raise Actuation Level",
  },
  {
    badge: "O",
    colorClass: "bg-[#FF5200] text-white border-[#FF5200]",
    descTr: "Aktivasyon Seviyesini Düşür",
    descEn: "Lower Actuation Level",
  },
  {
    badge: "Q",
    colorClass: "bg-pink-500 text-white border-pink-400",
    descTr: "Rapid Tap Aç/Kapat",
    descEn: "Toggle Rapid Tap",
  },
  {
    badge: "T",
    colorClass: "bg-[#6C63FF] text-white border-[#6C63FF]",
    descTr: "Rapid Trigger Aç/Kapat",
    descEn: "Toggle Rapid Trigger",
  },
  {
    badge: "F9 - F12",
    colorClass: "bg-white/[0.08] text-foreground border-white/25",
    descTr: "Profil & OLED Kısayolları",
    descEn: "Profile & OLED Shortcuts",
  },
  {
    badge: "A - Z",
    colorClass: "bg-white/[0.05] text-muted border-white/15",
    descTr: "Deactivated",
    descEn: "Deactivated",
  },
];

const DUAL_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

function SwitchCutawaySvg({ actuationTenths }: { readonly actuationTenths: number }) {
  const travelPct = Math.max(0, Math.min(100, (actuationTenths / 40) * 100));
  const stemY = 18 + (travelPct / 100) * 32;
  return (
    <svg
      viewBox="0 0 92 108"
      className="w-16 h-20 rounded-xl border border-white/12 bg-[#080B11]/90 shrink-0"
      role="img"
      aria-label={`OmniPoint 3.0 Magnetic Switch ${(actuationTenths / 10).toFixed(1)} mm`}
    >
      <rect
        x="14"
        y="24"
        width="64"
        height="68"
        rx="6"
        fill="#131823"
        stroke="rgba(255,255,255,0.16)"
      />
      <rect x="30" y="6" width="32" height={stemY} rx="3" fill="#6C63FF" opacity="0.85" />
      <rect x="34" y={stemY + 4} width="24" height="16" rx="2" fill="#e2e8f0" />
      <path d="M 38 66 L 54 72 L 38 78 L 54 84" fill="none" stroke="#94a3b8" strokeWidth="1.8" />
      <line
        x1="12"
        x2="80"
        y1={24 + (travelPct / 100) * 56}
        y2={24 + (travelPct / 100) * 56}
        stroke="#FF5200"
        strokeWidth="1.8"
        strokeDasharray="3 2"
      />
    </svg>
  );
}

function RapidTriggerCurveSvg({ rtTenths }: { readonly rtTenths: number }) {
  const step = Math.max(4, Math.min(20, rtTenths * 2));
  return (
    <svg
      viewBox="0 0 230 74"
      className="w-full h-12 rounded-lg border border-white/10 bg-[#080B11]/85"
      role="img"
      aria-label="Rapid Trigger Press Release Response Curve"
    >
      <path
        d="M0 18H230M0 37H230M0 56H230M46 0V74M92 0V74M138 0V74M184 0V74"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="1"
      />
      <path
        d={`M 10 62 L 64 16 L ${98 + step} 28 L 146 14 L ${180 + step} 34 L 220 12`}
        fill="none"
        stroke="#6C63FF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="16" r="3.5" fill="#22D3EE" />
      <circle cx={98 + step} cy="28" r="3.5" fill="#FF5200" />
      <circle cx="146" cy="14" r="3.5" fill="#22D3EE" />
    </svg>
  );
}

function WorldMapSvg() {
  return (
    <svg
      viewBox="0 0 260 112"
      className="w-full h-24 rounded-xl border border-white/10 bg-[#080B11]/85"
      role="img"
      aria-label="Keyboard Region Map"
    >
      {/* Simplified dark continents silhouette */}
      <path
        d="M 28 32 L 58 24 L 74 36 L 68 52 L 52 56 L 34 46 Z
           M 68 60 L 82 64 L 84 86 L 72 96 L 64 78 Z
           M 116 24 L 148 22 L 154 38 L 136 44 L 118 38 Z
           M 122 46 L 150 48 L 154 78 L 136 88 L 122 68 Z
           M 156 24 L 216 26 L 228 48 L 204 60 L 172 56 L 158 40 Z
           M 198 68 L 226 70 L 230 88 L 206 90 Z"
        fill="rgba(148, 163, 184, 0.25)"
        stroke="rgba(255, 255, 255, 0.1)"
        strokeWidth="0.8"
      />
      {/* Highlight pin on Europe / Turkey */}
      <circle cx="146" cy="39" r="9" fill="rgba(255, 82, 0, 0.28)" />
      <circle cx="146" cy="39" r="4" fill="#FF5200" stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
}

const OLED_WAVE_BARS: readonly { readonly id: string; readonly h: number }[] = [
  { id: "b1", h: 40 },
  { id: "b2", h: 75 },
  { id: "b3", h: 55 },
  { id: "b4", h: 95 },
  { id: "b5", h: 65 },
  { id: "b6", h: 85 },
  { id: "b7", h: 45 },
  { id: "b8", h: 70 },
  { id: "b9", h: 90 },
  { id: "b10", h: 50 },
  { id: "b11", h: 80 },
  { id: "b12", h: 60 },
];

function OledCornerMacroHero({ oledText }: { readonly oledText: string }) {
  return (
    <div className="relative w-[700px] sm:w-[820px] h-[480px] flex items-center justify-center pointer-events-none select-none overflow-visible">
      <div className="w-[740px] rounded-[28px] border border-white/15 bg-gradient-to-br from-[#191e2b] via-[#0d1018] to-[#080b11] p-7 shadow-[0_32px_70px_rgba(0,0,0,0.75)] -rotate-[13deg] scale-105">
        <div className="grid grid-cols-12 gap-3.5 items-start">
          {/* Top Function Row F9-F12 */}
          <div className="col-span-6 grid grid-cols-4 gap-2.5">
            {["F9", "F10", "F11", "F12"].map((k) => (
              <div
                key={k}
                className="h-16 rounded-xl border border-[#FF5200]/55 bg-[#121622] shadow-[0_10px_22px_rgba(255,82,0,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-center font-mono text-sm font-bold text-[#ff9f66]"
              >
                {k}
              </div>
            ))}
          </div>

          {/* 128x40 OLED Smart Display + Knurled Metallic Volume Roller + Mute Key */}
          <div className="col-span-6 flex items-stretch gap-3">
            <div className="flex-1 h-20 rounded-xl border border-white/25 bg-[#03050a] p-2.5 flex flex-col justify-between shadow-[0_0_28px_rgba(108,99,255,0.35)]">
              <div className="font-mono text-sm font-bold tracking-wider text-white truncate">
                steelseries
              </div>
              <div className="flex items-end gap-0.5 h-5">
                {OLED_WAVE_BARS.map((bar) => (
                  <span
                    key={bar.id}
                    className="flex-1 bg-white/85 rounded-t-[1px]"
                    style={{ height: `${bar.h}%` }}
                  />
                ))}
              </div>
              <div className="text-[9px] font-mono text-slate-400 truncate">{oledText}</div>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <div className="w-10 h-14 rounded-lg border border-white/25 bg-gradient-to-b from-slate-500 via-slate-800 to-slate-600 flex flex-col justify-evenly px-1 shadow-inner">
                {[0, 1, 2, 3, 4, 5].map((g) => (
                  <span key={g} className="h-[2px] w-full bg-black/65 rounded-full" />
                ))}
              </div>
              <div className="w-10 h-4 rounded-full border border-white/20 bg-[#151a26] flex items-center justify-center">
                <span className="h-0.5 w-4 bg-white/60 rounded-full" />
              </div>
            </div>
          </div>

          {/* Main Right Cluster + Nav Cluster */}
          <div className="col-span-6 space-y-2.5 pt-2">
            <div className="grid grid-cols-4 gap-2.5">
              <div className="h-16 rounded-xl border border-[#FF5200]/50 bg-[#121622] shadow-[0_8px_18px_rgba(255,82,0,0.2)] flex items-center justify-center font-mono text-sm font-bold text-[#ff9f66]">
                = +
              </div>
              <div className="col-span-2 h-16 rounded-xl border border-[#FF5200]/50 bg-[#121622] shadow-[0_8px_18px_rgba(255,82,0,0.2)] flex items-center justify-center font-mono text-sm font-bold text-[#ff9f66]">
                ← BACK
              </div>
              <div className="h-16 rounded-xl border border-[#FF5200]/45 bg-[#121622] shadow-[0_8px_18px_rgba(255,82,0,0.18)] flex items-center justify-center font-mono text-xs font-bold text-[#ff9f66]">
                \ |
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              <div className="h-16 rounded-xl border border-[#FF5200]/45 bg-[#121622] shadow-[0_8px_18px_rgba(255,82,0,0.18)] flex items-center justify-center font-mono text-xs font-bold text-[#ff9f66]">
                {"{ ["}
              </div>
              <div className="h-16 rounded-xl border border-[#FF5200]/45 bg-[#121622] shadow-[0_8px_18px_rgba(255,82,0,0.18)] flex items-center justify-center font-mono text-xs font-bold text-[#ff9f66]">
                {"} ]"}
              </div>
              <div className="col-span-2 h-16 rounded-xl border border-[#FF5200]/55 bg-[#121622] shadow-[0_10px_22px_rgba(255,82,0,0.24)] flex items-center justify-center font-mono text-sm font-bold text-[#ff9f66]">
                ENTER
              </div>
            </div>
          </div>

          <div className="col-span-6 grid grid-cols-3 gap-2.5 pt-2">
            {["INS", "HM", "PU", "DEL", "END", "PG"].map((k) => (
              <div
                key={k}
                className="h-16 rounded-xl border border-[#FF5200]/50 bg-[#121622] shadow-[0_8px_20px_rgba(255,82,0,0.22),inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-center font-mono text-sm font-bold text-[#ff9f66]"
              >
                {k}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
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
  hideBottomDock = false,
  canUndo = false,
  onUndo,
  onCommitFlash,
  onOpenPrismStudio,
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
  const [selectMode, setSelectMode] = useState<"single" | "frame">("single");
  const [bindingFilter, setBindingFilter] = useState("all");
  const [metaModePill, setMetaModePill] = useState<"standard" | "dual" | "meta">("meta");
  const [metaTriggerKey, setMetaTriggerKey] = useState("fn");
  const [metaLayerBehavior, setMetaLayerBehavior] = useState("hold");
  const [metaPriority, setMetaPriority] = useState("high");
  const [metaNotify, setMetaNotify] = useState(false);
  const [kbRegion, setKbRegion] = useState("tr-uk");
  const [kbSleepMin, setKbSleepMin] = useState(5);
  const [kbSmartLight, setKbSmartLight] = useState(true);
  const [kbLowBatMode, setKbLowBatMode] = useState("breathing-red");
  const [oledTemplate, setOledTemplate] = useState<"logo" | "telemetry" | "profile" | "gif">(
    "logo",
  );
  const [livePreview, setLivePreview] = useState(true);
  const [localUndoStack, setLocalUndoStack] = useState<readonly (() => void)[]>([]);
  const pushLocalUndo = (revert: () => void) =>
    setLocalUndoStack((prev) => [...prev.slice(-19), revert]);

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

  // 6 Canonical Tabs per SPEC.md Section 5 & R5
  const tabs: readonly StudioTabItem<ApexStudioTabId>[] = [
    { id: "bindings", label: locale === "tr" ? "Tuş Atamaları" : "Key Bindings" },
    { id: "actuation", label: locale === "tr" ? "Aktivasyon" : "Actuation" },
    { id: "dualBindings", label: locale === "tr" ? "Çift Atamalar" : "Dual Bindings" },
    { id: "dualActuation", label: locale === "tr" ? "Çift Aktivasyon" : "Dual Actuation" },
    { id: "metaBindings", label: locale === "tr" ? "Meta Atamaları" : "Meta Bindings" },
    { id: "oled", label: locale === "tr" ? "OLED ve Ayarlar" : "OLED & Settings" },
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

  const handleBindingChange = (layer: "primary" | "fnMeta", fnCode: number, param0: number) => {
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
      setLocalPrimaryBindings((prev) => [...prev.filter((b) => b.physicalIndex !== phys), entry]);
    } else {
      setLocalFnMetaBindings((prev) => [...prev.filter((b) => b.physicalIndex !== phys), entry]);
    }
  };

  const handleOledTemplateSelect = (tpl: "logo" | "telemetry" | "profile" | "gif") => {
    setOledTemplate(tpl);
    if (tpl === "logo") {
      const b = new Oled128x40Buffer();
      b.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
      b.drawBitmapText5x7("STEELSERIES", 22, 16, true);
      onOledChange(b.packVerticalPages640());
    } else if (tpl === "telemetry") {
      onOledChange(
        renderTelemetryOledWidget128x40({
          title: "CPU / GPU",
          primaryMetric: `ACT ${(currentActuationTenthsMm / 10).toFixed(1)}MM`,
          secondaryMetric: batteryPercent !== null ? `BAT ${batteryPercent}%` : "USB-C",
        }).packVerticalPages640(),
      );
    } else if (tpl === "profile") {
      onOledChange(
        renderBatteryOledWidget128x40({
          primaryPercent: batteryPercent,
          isCharging,
        }).packVerticalPages640(),
      );
    }
  };

  return (
    <div className="space-y-3">
      {/* Studio Sub-Header Capsule */}
      <div className="webgg-liquid-chrome px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 lang="en" className="text-sm font-bold tracking-wide truncate">
            {`Apex Pro TKL Wireless — ${profileName || `Default ${activeSlot}`}`}
          </h2>
          <span className="hidden xl:inline text-border">|</span>
          <StudioTabBar
            ariaLabel={locale === "tr" ? "Apex Pro Stüdyo Sekmeleri" : "Apex Pro Studio Tabs"}
            tabs={tabs}
            activeTab={
              activeTab === "socd" ? "actuation" : activeTab === "rgb" ? "bindings" : activeTab
            }
            onChange={setActiveTab}
          />
        </div>

        <fieldset
          className="flex flex-wrap items-center gap-1 border-0 p-0 m-0"
          aria-label="Profil Slotu"
        >
          {[1, 2, 3, 4, 5].map((slot) => (
            <Button
              key={slot}
              size="sm"
              variant="secondary"
              className={`h-7 px-2.5 text-xs tabular-nums rounded-full! ${
                activeSlot === slot
                  ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  : ""
              }`}
              onPress={() => onChangeSlot(slot)}
            >
              Slot {slot}
            </Button>
          ))}
        </fieldset>
      </div>

      {/* 5.1 Tuş Atamaları */}
      {activeTab === "bindings" && (
        <div className="space-y-2 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Keyboard className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                <span className="text-muted">
                  {locale === "tr" ? "DAHİLİ PROFİL:" : "ONBOARD PROFILE:"}
                </span>
                <span>{profileName || `Default ${activeSlot}`}</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectMode("single")}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectMode === "single"
                      ? "border-[#6C63FF]/80 bg-[#6C63FF]/18 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted"
                  }`}
                >
                  {locale === "tr" ? "Tekil Seçim" : "Single Select"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectMode("frame")}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectMode === "frame"
                      ? "border-[#6C63FF]/80 bg-[#6C63FF]/18 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted"
                  }`}
                >
                  {locale === "tr" ? "Çerçeve Seçimi" : "Marquee Select"}
                </button>
                <span className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03] text-[11px] text-muted">
                  {locale === "tr" ? "Ayarlanabilir Tüm Tuşlar: 62" : "All Tunable Keys: 62"}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectKeys(["W", "A", "S", "D"])}
                  className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-[11px] text-muted hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{locale === "tr" ? "Geri Al" : "Undo"}</span>
                </button>
              </div>
            }
            rightAction={
              <span className="px-2.5 py-1 rounded-lg border border-white/12 bg-white/[0.04] text-[11px] font-medium text-foreground">
                {locale === "tr" ? "Bölge: Standart Tuşlar" : "Zone: Standard Keys"}
              </span>
            }
          />

          <SpatialHardwareStage
            ambientRgb="255, 146, 48"
            className="min-h-[360px]! overflow-hidden"
            leaders={<SpatialLeaderOverlay variant="keyboard" />}
            leftColumn={
              <Card className="p-3 space-y-2">
                <div className="pb-1 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "STANDART TUŞ ATAMALARI" : "STANDARD KEY BINDINGS"}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setActiveTab("metaBindings")}
                  >
                    {locale === "tr" ? "Makro Düzenleyici" : "Macro Editor"}
                  </Button>
                  <Button size="sm" variant="outline" onPress={() => setActiveTab("rgb")}>
                    {locale === "tr" ? "Per-Key RGB" : "Per-Key RGB"}
                  </Button>
                </div>

                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Tuş Filtresi" : "Key Filter"}
                  value={bindingFilter}
                  variant="secondary"
                  onChange={(next) => {
                    if (next) setBindingFilter(String(next));
                  }}
                >
                  <Label className="sr-only">
                    {locale === "tr" ? "Tuş Filtresi" : "Key Filter"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item
                        id="all"
                        textValue={locale === "tr" ? "Tüm Tuş Atamaları" : "All Key Bindings"}
                      >
                        {locale === "tr" ? "Tüm Tuş Atamaları" : "All Key Bindings"}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="wasd" textValue="WASD">
                        WASD
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                  {DUAL_ROWS.map((letter) => {
                    const desc = ISO_UK_TKL_88_KEYS.find((k) => k.id === letter);
                    const mapped = desc
                      ? effectivePrimaryBindings.find((b) => b.physicalIndex === desc.physicalIndex)
                      : undefined;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => onSelectKeys([letter])}
                        className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-left transition-colors cursor-pointer ${
                          selectedKeyIds.includes(letter)
                            ? "border-[#6C63FF]/75 bg-[#6C63FF]/15 text-foreground"
                            : "border-white/10 bg-white/[0.03] text-muted hover:text-foreground"
                        }`}
                      >
                        <span className="font-mono font-bold text-foreground">
                          {letter} <span className="text-muted">→</span>
                        </span>
                        <span className="font-mono text-[11px]">
                          {mapped ? `0x${mapped.param0.toString(16).toUpperCase()}` : letter}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() => handleBindingChange("primary", 0x00, 0x04)}
                >
                  {locale === "tr" ? "Tümünü Sıfırla" : "Reset All"}
                </Button>
              </Card>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-2 -mt-12 pointer-events-none select-none">
                <DeviceProductImage
                  family="keyboard-apex-pro-gen3"
                  category="keyboard"
                  displayName="Apex Pro TKL Wireless Gen 3"
                  sizeClass="h-52 w-full max-w-[480px] sm:h-64 webgg-hero-prod relative z-10 -rotate-6"
                  variant="floating"
                />
              </div>
            }
            rightColumn={
              <ApexKeybindingsTab
                locale={locale}
                selectedKeyIds={selectedKeyIds}
                primaryBindings={effectivePrimaryBindings}
                fnMetaBindings={effectiveFnMetaBindings}
                pollingByte={effectivePollingByte}
                onChangeKeyBinding={handleBindingChange}
                onChangePollingByte={(byte) => {
                  if (onChangePollingByte) onChangePollingByte(byte);
                  else setLocalPollingByte(byte);
                }}
              />
            }
          />

          <Card className="relative z-10 p-2.5">
            <IsoUkKeyboardMap
              locale={locale}
              selectedKeyIds={selectedKeyIds}
              keyStates={keyStates}
              onSelectKeys={onSelectKeys}
              compact
            />
          </Card>
        </div>
      )}

      {/* 5.2 Aktivasyon (Default Active Landing Tab) */}
      {activeTab === "actuation" && (
        <div className="space-y-2 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Zap className="h-3.5 w-3.5 text-[#FF5200]" aria-hidden="true" />
                <span className="text-muted">OMNIPOINT:</span>
                <span>0.1 – 4.0 mm</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectMode("single")}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectMode === "single"
                      ? "border-[#6C63FF]/80 bg-[#6C63FF]/18 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted"
                  }`}
                >
                  {locale === "tr" ? "Tekil" : "Single"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectMode("frame")}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    selectMode === "frame"
                      ? "border-[#6C63FF]/80 bg-[#6C63FF]/18 text-foreground"
                      : "border-white/12 bg-white/[0.04] text-muted"
                  }`}
                >
                  {locale === "tr" ? "Çerçeve Seçimi" : "Marquee"}
                </button>
                <span className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03] text-[11px] text-foreground tabular-nums">
                  {selectedKeyIds.length} {locale === "tr" ? "Tuş Seçildi" : "Keys Selected"}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectKeys(["W"])}
                  className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] text-[11px] text-muted hover:text-foreground cursor-pointer"
                >
                  {locale === "tr" ? "Temizle" : "Clear"}
                </button>
              </div>
            }
            rightAction={
              <button
                type="button"
                onClick={() => setTestDepthTenths((d) => (d >= 20 ? 6 : 24))}
                className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground cursor-pointer"
              >
                {locale === "tr" ? "Canlı Basış Testi" : "Live Press Test"}
              </button>
            }
          />

          <SpatialHardwareStage
            ambientRgb="255, 146, 48"
            className="min-h-[360px]! overflow-hidden"
            leaders={<SpatialLeaderOverlay variant="keyboard" />}
            leftColumn={
              <Card className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                    <span>{locale === "tr" ? "OMNIPOINT AKTİVASYON" : "OMNIPOINT ACTUATION"}</span>
                  </h3>
                  <StatusPill tone="local">
                    {(currentActuationTenthsMm / 10).toFixed(1)} mm
                  </StatusPill>
                </div>

                {/* Cutaway 3D magnetic switch + vertical 0.1–4.0 mm bar */}
                <div className="flex items-center gap-3">
                  <SwitchCutawaySvg actuationTenths={currentActuationTenthsMm} />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-[11px] text-muted">
                      {locale === "tr" ? "Geçerli:" : "Current:"}{" "}
                      <strong className="font-mono text-foreground tabular-nums">
                        {(currentActuationTenthsMm / 10).toFixed(1)} mm
                      </strong>
                    </div>
                    <HeroSlider
                      label={locale === "tr" ? "Actuation Noktası" : "Actuation Point"}
                      min={1}
                      max={40}
                      step={1}
                      value={currentActuationTenthsMm}
                      ticks={10}
                      minLabel="0.1 mm"
                      maxLabel="4.0 mm"
                      displayValue={`${(currentActuationTenthsMm / 10).toFixed(1)} mm`}
                      onChange={onChangeActuation}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Surface variant="secondary" className="rounded-xl p-2 border border-white/10">
                    <HeroSwitch
                      label="Rapid Trigger"
                      checked={currentRtEnabled}
                      onChange={(checked) => onChangeRapidTrigger(checked, currentRtTenthsMm)}
                    />
                  </Surface>
                  <Surface variant="secondary" className="rounded-xl p-2 border border-white/10">
                    <HeroSwitch
                      label={locale === "tr" ? "Koruma Modu" : "Protection"}
                      checked={currentProtectionEnabled}
                      onChange={onChangeProtection}
                    />
                  </Surface>
                </div>

                {/* Per-key table (Tuş | Aktivas. | Şimşek | Kalkan) */}
                <div className="space-y-1">
                  <div className="grid grid-cols-4 text-[10px] font-bold text-muted px-2">
                    <span>{locale === "tr" ? "Tuş" : "Key"}</span>
                    <span className="text-center">{locale === "tr" ? "Aktivas." : "Act."}</span>
                    <span className="text-center">⚡</span>
                    <span className="text-center">🛡️</span>
                  </div>
                  {(selectedAnalogIndices.length > 0 ? selectedAnalogIndices : [16, 4, 22, 7])
                    .slice(0, 3)
                    .map((physIdx) => {
                      const desc = ISO_UK_TKL_88_KEYS.find((k) => k.physicalIndex === physIdx);
                      const st = keyStates[physIdx];
                      const mm = ((st?.actuationTenthsMm ?? currentActuationTenthsMm) / 10).toFixed(
                        1,
                      );
                      const rtOn = st?.rtEnabled ?? currentRtEnabled;
                      const protOn = st?.protectionEnabled ?? currentProtectionEnabled;
                      return (
                        <div
                          key={physIdx}
                          className="grid grid-cols-4 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1"
                        >
                          <span className="font-mono font-bold">
                            {desc?.label ?? `K${physIdx}`}
                          </span>
                          <span className="font-mono text-center text-[#10B981] font-semibold">
                            {mm} mm
                          </span>
                          <button
                            type="button"
                            aria-label={`${desc?.label ?? physIdx} Rapid Trigger`}
                            onClick={() => onChangeRapidTrigger(!rtOn, currentRtTenthsMm)}
                            className={`h-6 rounded text-[10px] font-semibold cursor-pointer ${
                              rtOn
                                ? "bg-[#FF5200]/20 text-[#FF5200] border border-[#FF5200]/50"
                                : "bg-white/[0.04] text-muted border border-white/10"
                            }`}
                          >
                            <Zap className="h-3 w-3 mx-auto" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`${desc?.label ?? physIdx} Protection`}
                            onClick={() => onChangeProtection(!protOn)}
                            className={`h-6 rounded text-[10px] font-semibold cursor-pointer ${
                              protOn
                                ? "bg-[#6C63FF]/20 text-indigo-300 border border-[#6C63FF]/50"
                                : "bg-white/[0.04] text-muted border border-white/10"
                            }`}
                          >
                            <Shield className="h-3 w-3 mx-auto" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() => onChangeActuation(20)}
                >
                  {locale === "tr" ? "Tümünü Sıfırla" : "Reset All"}
                </Button>
              </Card>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-2 -mt-12 select-none">
                <DeviceProductImage
                  family="keyboard-apex-pro-gen3"
                  category="keyboard"
                  displayName="Apex Pro TKL Wireless Gen 3"
                  sizeClass="h-52 w-full max-w-[480px] sm:h-64 webgg-hero-prod relative z-10 -rotate-6 pointer-events-none"
                  variant="floating"
                />
                {/* Glowing WASD + Shift Rapid Trigger / Protection indicators */}
                <div className="relative z-20 flex flex-wrap items-center justify-center gap-2 mt-2">
                  <span className="px-2.5 py-1 rounded-full border border-[#FF5200]/65 bg-[#0E121A]/85 text-[11px] font-mono text-foreground inline-flex items-center gap-1">
                    <Zap className="h-3 w-3 text-[#FF5200]" aria-hidden="true" />
                    <span>WASD · {(currentRtTenthsMm / 10).toFixed(1)} mm RT</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full border border-[#6C63FF]/65 bg-[#0E121A]/85 text-[11px] font-mono text-foreground inline-flex items-center gap-1">
                    <Shield className="h-3 w-3 text-[#6C63FF]" aria-hidden="true" />
                    <span>Shift · {currentProtectionEnabled ? "Koruma Aktif" : "Normal"}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("socd")}
                    className="webgg-callout-btn"
                  >
                    SOCD & Protection
                  </button>
                </div>
              </div>
            }
            rightColumn={
              <>
                <Card className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "RAPID TRIGGER & RAPID TAP - SOCD"
                        : "RAPID TRIGGER & RAPID TAP - SOCD"}
                    </h3>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "Rapid Trigger Hassasiyeti" : "RT Sensitivity"}
                    min={1}
                    max={40}
                    step={1}
                    value={currentRtTenthsMm}
                    ticks={10}
                    minLabel="0.1 mm"
                    maxLabel="4.0 mm"
                    displayValue={`${(currentRtTenthsMm / 10).toFixed(1)} mm`}
                    onChange={(val) => onChangeRapidTrigger(true, val)}
                  />

                  <div className="flex items-center justify-between gap-2">
                    <HeroSwitch
                      label="Rapid Tap (SOCD)"
                      checked={rapidTapEnabled}
                      onChange={onToggleRapidTap}
                    />
                    <span className="text-[10px] text-muted">
                      {locale === "tr" ? "Son Girdi Önceliği" : "Last Input Priority"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-muted">Tuş 1:</span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.1] font-mono font-bold">
                        A
                      </span>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-muted">Tuş 2:</span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.1] font-mono font-bold">
                        D
                      </span>
                    </div>
                  </div>

                  <RapidTriggerCurveSvg rtTenths={currentRtTenthsMm} />

                  <Button
                    size="sm"
                    variant="secondary"
                    fullWidth
                    onPress={() => setActiveTab("socd")}
                  >
                    {locale === "tr" ? "SOCD Çiftlerini Düzenle" : "Configure SOCD Pairs"}
                  </Button>
                </Card>

                {/* Preserved Switch Depth Preview card for ui-a11y.test.tsx */}
                <Card className="p-2.5 space-y-1.5">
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
                  <div className="flex items-center gap-3">
                    <div
                      className="relative w-7 h-16 rounded-lg border border-white/15 bg-[#080B11] overflow-hidden shrink-0"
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
                              ? "linear-gradient(180deg, rgba(108,99,255,0.4), #10B981)"
                              : "linear-gradient(180deg, rgba(108,99,255,0.25), #6C63FF)",
                        }}
                      />
                      <div
                        className="absolute inset-x-0 h-0.5 bg-white"
                        style={{ top: `${(currentActuationTenthsMm / 40) * 100}%` }}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="font-mono text-lg font-bold tabular-nums">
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
                    </div>
                  </div>
                </Card>
              </>
            }
          />

          <Card className="relative z-10 p-2.5">
            <IsoUkKeyboardMap
              locale={locale}
              selectedKeyIds={selectedKeyIds}
              keyStates={keyStates}
              onSelectKeys={onSelectKeys}
              compact
            />
          </Card>
        </div>
      )}

      {/* 5.3 Çift Aktivasyon & Çift Atamalar (matches 4uxse4uxse4uxse4 (4).jpeg) */}
      {(activeTab === "dualBindings" || activeTab === "dualActuation") && (
        <div className="space-y-3 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Layers className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                <span className="text-muted">
                  {locale === "tr" ? "ÇİFT KADEME:" : "DUAL STEP:"}
                </span>
                <span>{locale === "tr" ? "Maks. 8 Tuş" : "Max 8 Keys"}</span>
              </span>
            }
            centerPills={
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border border-white/12 bg-white/[0.04] text-[11px] text-foreground">
                <MousePointer2 className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                <span>
                  {locale === "tr"
                    ? "Çift aktivasyonlu tuşlar seçildi (WASD, Shift)"
                    : "Dual actuation keys selected (WASD, Shift)"}
                </span>
              </span>
            }
            rightAction={
              <button
                type="button"
                onClick={() => onSelectKeys(["W", "A", "S", "D"])}
                className="h-7 px-2.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-foreground inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{locale === "tr" ? "Kademe Testi" : "Step Test"}</span>
              </button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="keyboard" />}
            leftColumn={
              <Card
                className={`p-3.5 space-y-2.5 ${activeTab === "dualBindings" ? "webgg-glass-hl" : ""}`}
              >
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "ÇİFT ATAMALAR (MAKS 8)" : "DUAL BINDINGS (MAX 8)"}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Button size="sm" variant="secondary" onPress={() => setActiveTab("bindings")}>
                    {locale === "tr" ? "Makro Düzenleyici" : "Macro Editor"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setActiveTab("metaBindings")}
                  >
                    {locale === "tr" ? "BAŞLAT" : "LAUNCH"}
                  </Button>
                </div>

                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Çift Atama Filtresi" : "Dual Binding Filter"}
                  value={bindingFilter}
                  variant="secondary"
                  onChange={(next) => {
                    if (next) setBindingFilter(String(next));
                  }}
                >
                  <Label className="sr-only">Filter</Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item
                        id="all"
                        textValue={locale === "tr" ? "Tüm Tuş Atamaları" : "All Key Bindings"}
                      >
                        {locale === "tr" ? "Tüm Tuş Atamaları" : "All Key Bindings"}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <div className="space-y-1">
                  {DUAL_ROWS.map((letter) => (
                    <button
                      key={`dual-${letter}`}
                      type="button"
                      onClick={() => onSelectKeys([letter])}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="font-mono font-bold text-foreground">
                        {letter} <span className="text-muted">→</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-white/12 bg-white/[0.04] text-[10px] text-muted">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[#22D3EE]"
                          aria-hidden="true"
                        />
                        <span>Deactivated</span>
                      </span>
                    </button>
                  ))}
                </div>

                <p className="text-[10px] text-muted">
                  {locale === "tr"
                    ? "En fazla 8 çift aktivasyon tuş ataması yapılabilir"
                    : "Up to 8 dual actuation key bindings can be assigned"}
                </p>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() =>
                    handleDualChange({
                      enabled: false,
                      secondaryTenthsMm: 36,
                      consumeFirst: false,
                      secondaryAction: { fnCode: 0x51, param0: 0x2c, extraBytes: [0, 0, 0] },
                    })
                  }
                >
                  {locale === "tr" ? "Tümünü Sıfırla" : "Reset All"}
                </Button>
              </Card>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
                <DeviceProductImage
                  family="keyboard-apex-pro-gen3"
                  category="keyboard"
                  displayName="Apex Pro TKL Wireless Gen 3"
                  sizeClass="h-64 w-full max-w-[540px] sm:h-80 webgg-hero-prod relative z-10 -rotate-6"
                  variant="floating"
                />
                <div className="relative z-20 flex items-center gap-2 mt-2">
                  <span className="px-2.5 py-1 rounded-full border border-[#22D3EE]/70 bg-[#0E121A]/85 text-[11px] font-mono text-cyan-200">
                    WASD · 0.4 mm (Yürü)
                  </span>
                  <span className="px-2.5 py-1 rounded-full border border-[#FF5200]/70 bg-[#0E121A]/85 text-[11px] font-mono text-orange-200">
                    Shift · {(dualSecondaryTenths / 10).toFixed(1)} mm (Koş)
                  </span>
                </div>
              </div>
            }
            rightColumn={
              <Card className={`p-3.5 ${activeTab === "dualActuation" ? "webgg-glass-hl" : ""}`}>
                <ApexDualActuationSection
                  locale={locale}
                  activeCount={dualActiveCount}
                  enabled={dualEnabled}
                  primaryTenthsMm={currentActuationTenthsMm}
                  secondaryTenthsMm={dualSecondaryTenths}
                  consumeFirst={dualConsumeFirst}
                  secondaryAction={dualSecondaryAction}
                  rapidTriggerEnabled={currentRtEnabled}
                  onToggleRapidTrigger={(en) => onChangeRapidTrigger(en, currentRtTenthsMm)}
                  onChange={handleDualChange}
                />
              </Card>
            }
          />
        </div>
      )}

      {/* 5.4 Meta Atamaları (matches 4uxse4uxse4uxse4 (3).jpeg) */}
      {activeTab === "metaBindings" && (
        <div className="space-y-3 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Keyboard className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                <span className="text-muted">{locale === "tr" ? "TETİKLEYİCİ:" : "TRIGGER:"}</span>
                <span>SteelSeries Fn Tuşu</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "standard", label: locale === "tr" ? "Standart" : "Standard" },
                    { id: "dual", label: locale === "tr" ? "Çift Atama" : "Dual Binding" },
                    { id: "meta", label: locale === "tr" ? "Meta Katmanı" : "Meta Layer" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMetaModePill(m.id);
                      if (m.id === "standard") setActiveTab("bindings");
                      if (m.id === "dual") setActiveTab("dualBindings");
                    }}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      metaModePill === m.id
                        ? "border-[#FF5200]/75 bg-[#FF5200]/18 text-foreground"
                        : "border-white/12 bg-white/[0.04] text-muted"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            }
            rightAction={
              <span className="px-2.5 py-1 rounded-lg border border-[#6C63FF]/50 bg-[#6C63FF]/15 text-[11px] font-semibold text-foreground">
                {locale === "tr"
                  ? "Meta Katmanı Aktif • 6 Atama"
                  : "Meta Layer Active • 6 Bindings"}
              </span>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="apexMeta" />}
            leftColumn={
              <Card className="p-3.5 space-y-2.5">
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "TUŞ & META ATAMALARI" : "KEY & META BINDINGS"}
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 rounded-full border border-white/12 bg-white/[0.03] text-[10px]">
                  <button
                    type="button"
                    onClick={() => setActiveTab("bindings")}
                    className="h-6 rounded-full text-muted hover:text-foreground cursor-pointer"
                  >
                    Standart
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("dualBindings")}
                    className="h-6 rounded-full text-muted hover:text-foreground truncate px-1 cursor-pointer"
                  >
                    Çift Atama (Maks 8)
                  </button>
                  <button
                    type="button"
                    className="h-6 rounded-full bg-[#FF5200] text-white font-semibold cursor-pointer"
                  >
                    Meta Katmanı
                  </button>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() => setActiveTab("bindings")}
                >
                  {locale === "tr" ? "Makro Düzenleyici Başlat" : "Launch Macro Editor"}
                </Button>

                <div className="space-y-1.5">
                  {META_ROWS.map((row) => (
                    <div
                      key={row.badge}
                      className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] flex items-center gap-2"
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold shrink-0 ${row.colorClass}`}
                      >
                        {row.badge}
                      </span>
                      <span className="text-muted">→</span>
                      <span className="text-foreground/95 truncate">
                        {locale === "tr" ? row.descTr : row.descEn}
                      </span>
                    </div>
                  ))}
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onPress={() => handleBindingChange("fnMeta", 0x00, 0x00)}
                >
                  {locale === "tr" ? "Tümünü Sıfırla" : "Reset All"}
                </Button>
              </Card>
            }
            centerStage={
              <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
                <DeviceProductImage
                  family="keyboard-apex-pro-gen3"
                  category="keyboard"
                  displayName="Apex Pro TKL Wireless Gen 3"
                  sizeClass="h-64 w-full max-w-[540px] sm:h-80 webgg-hero-prod relative z-10 -rotate-6"
                  variant="floating"
                />
                <div className="relative z-20 flex flex-wrap items-center justify-center gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded bg-[#FF5200]/25 border border-[#FF5200]/70 font-mono text-[10px] font-bold text-orange-200">
                    I / O
                  </span>
                  <span className="px-2 py-0.5 rounded bg-pink-500/25 border border-pink-400/70 font-mono text-[10px] font-bold text-pink-200">
                    Q / T
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#6C63FF]/25 border border-[#6C63FF]/70 font-mono text-[10px] font-bold text-indigo-200">
                    F9–F12
                  </span>
                </div>
              </div>
            }
            rightColumn={
              <Card className="p-3.5 space-y-3">
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "META KATMANI AYARLARI" : "META LAYER SETTINGS"}
                  </h3>
                </div>

                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Meta Tetikleyici Tuşu" : "Meta Trigger Key"}
                  value={metaTriggerKey}
                  variant="secondary"
                  onChange={(next) => {
                    if (next) setMetaTriggerKey(String(next));
                  }}
                >
                  <Label className="text-[11px] font-semibold">
                    {locale === "tr" ? "Meta Tetikleyici Tuşu" : "Meta Trigger Key"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="fn" textValue="SteelSeries Tuşu (Fn)">
                        SteelSeries Tuşu (Fn)
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="caps" textValue="Caps Lock">
                        Caps Lock
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Katman Davranışı" : "Layer Behavior"}
                  value={metaLayerBehavior}
                  variant="secondary"
                  onChange={(next) => {
                    if (next) setMetaLayerBehavior(String(next));
                  }}
                >
                  <Label className="text-[11px] font-semibold">
                    {locale === "tr" ? "Katman Davranışı" : "Layer Behavior"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="hold" textValue="Basılı Tutulduğunda Etkin">
                        Basılı Tutulduğunda Etkin
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="toggle" textValue="Aç/Kapat (Toggle)">
                        Aç/Kapat (Toggle)
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <div className="rounded-xl border border-[#6C63FF]/50 bg-[#6C63FF]/10 p-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-foreground">
                    {locale === "tr" ? "Meta Katmanı Aktif" : "Meta Layer Active"}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="px-2 py-0.5 rounded border border-white/25 bg-white/[0.08] font-bold">
                      Fn
                    </span>
                    <span className="text-muted">+</span>
                    {["I", "O", "Q", "T"].map((k) => (
                      <span
                        key={k}
                        className="px-2 py-0.5 rounded border border-white/20 bg-[#080B11] font-bold"
                      >
                        {k}
                      </span>
                    ))}
                  </div>
                </div>

                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Öncelik Seviyesi" : "Priority Level"}
                  value={metaPriority}
                  variant="secondary"
                  onChange={(next) => {
                    if (next) setMetaPriority(String(next));
                  }}
                >
                  <Label className="text-[11px] font-semibold">
                    {locale === "tr" ? "Öncelik Seviyesi" : "Priority Level"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="high" textValue={locale === "tr" ? "Yüksek" : "High"}>
                        {locale === "tr" ? "Yüksek" : "High"}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="normal" textValue="Normal">
                        Normal
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-foreground">
                    {locale === "tr" ? "Profil Değiştiğinde Bildir" : "Notify on Profile Switch"}
                  </span>
                  <HeroSwitch
                    label=""
                    ariaLabel={
                      locale === "tr" ? "Profil Değiştiğinde Bildir" : "Notify on Profile Switch"
                    }
                    checked={metaNotify}
                    onChange={setMetaNotify}
                  />
                </div>
              </Card>
            }
          />
        </div>
      )}

      {/* 5.5 OLED ve Ayarlar (matches 4uxse4uxse4uxse4 (2).jpeg) */}
      {activeTab === "oled" && (
        <div className="space-y-3 text-xs">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
                <Cpu className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
                <span className="text-muted">OLED EKRAN:</span>
                <span>128×40 Piksel</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "logo", label: "SteelSeries Logo" },
                    { id: "telemetry", label: "CPU / GPU Telemetri" },
                    { id: "profile", label: locale === "tr" ? "Aktif Profil" : "Active Profile" },
                    { id: "gif", label: locale === "tr" ? "Özel GIF" : "Custom GIF" },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleOledTemplateSelect(tpl.id)}
                    className={`h-7 px-3 rounded-full border text-[11px] font-medium cursor-pointer ${
                      oledTemplate === tpl.id
                        ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            }
            rightAction={
              <button
                type="button"
                onClick={() => onOpenPrismStudio?.()}
                className="h-7 px-2.5 rounded-lg border border-[#6C63FF]/45 bg-[#6C63FF]/15 hover:bg-[#6C63FF]/25 text-[11px] font-semibold text-foreground inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>{locale === "tr" ? "Prism Stüdyosuna Git" : "Open Prism Studio"}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            }
          />

          <SpatialHardwareStage
            leaders={<SpatialLeaderOverlay variant="apexOledCorner" />}
            leftColumn={
              <>
                <Card className="p-3.5 space-y-2.5">
                  <div className="pb-1.5 border-b border-white/[0.08] flex items-center justify-between">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-[#FF5200]" aria-hidden="true" />
                      <span>{locale === "tr" ? "KLAVYE BÖLGESİ" : "KEYBOARD REGION"}</span>
                    </h3>
                  </div>

                  <WorldMapSvg />

                  <Select
                    fullWidth
                    aria-label={locale === "tr" ? "Klavye Bölgesi" : "Keyboard Region"}
                    value={kbRegion}
                    variant="secondary"
                    onChange={(next) => {
                      if (next) setKbRegion(String(next));
                    }}
                  >
                    <Label className="sr-only">
                      {locale === "tr" ? "Klavye Bölgesi" : "Keyboard Region"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item id="tr-uk" textValue="Türkçe Q / UK English">
                          Türkçe Q / UK English
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                        <ListBox.Item id="us" textValue="US English (ANSI)">
                          US English (ANSI)
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </Card>

                <Card className="p-3.5 space-y-3">
                  <div className="pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "PİL TASARRUFU & CİHAZ AYARLARI"
                        : "BATTERY SAVER & DEVICE SETTINGS"}
                    </h3>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "Uyku Zamanlayıcısı" : "Sleep Timer"}
                    min={5}
                    max={60}
                    step={5}
                    value={kbSleepMin}
                    displayValue={`${kbSleepMin} dk`}
                    onChange={(next) => {
                      const prev = kbSleepMin;
                      if (next !== prev) pushLocalUndo(() => setKbSleepMin(prev));
                      setKbSleepMin(next);
                    }}
                  />

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">
                        {locale === "tr" ? "Aydınlatma Akıllı Modu" : "Smart Illumination"}
                      </span>
                      <HeroSwitch
                        label={kbSmartLight ? (locale === "tr" ? "AÇIK" : "ON") : "OFF"}
                        checked={kbSmartLight}
                        onChange={setKbSmartLight}
                      />
                    </div>
                    <p className="text-[10px] text-muted leading-snug">
                      {locale === "tr"
                        ? "Tuşa basıldığında parlaklık %10'a düşer ve kullanılmadığında geri gelir"
                        : "Dims illumination to 10% while typing and restores when idle"}
                    </p>
                  </div>

                  <Select
                    fullWidth
                    aria-label={
                      locale === "tr" ? "Düşük Pil Aydınlatma Modu" : "Low Battery Lighting Mode"
                    }
                    value={kbLowBatMode}
                    variant="secondary"
                    onChange={(next) => {
                      if (next) setKbLowBatMode(String(next));
                    }}
                  >
                    <Label className="text-[11px] font-semibold">
                      {locale === "tr" ? "Düşük Pil Aydınlatma Modu" : "Low Battery Lighting Mode"}
                    </Label>
                    <Select.Trigger className="h-8 text-xs">
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item
                          id="breathing-red"
                          textValue={
                            locale === "tr"
                              ? "Nefes Alan Kırmızı (Varsayılan)"
                              : "Breathing Red (Default)"
                          }
                        >
                          {locale === "tr"
                            ? "Nefes Alan Kırmızı (Varsayılan)"
                            : "Breathing Red (Default)"}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                        <ListBox.Item id="off" textValue={locale === "tr" ? "Kapalı" : "Off"}>
                          {locale === "tr" ? "Kapalı" : "Off"}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </Card>
              </>
            }
            centerStage={<OledCornerMacroHero oledText={profileName || "Default 1"} />}
            rightColumn={
              <ApexOledTab
                locale={locale}
                oledBitmap640={oledBitmap640}
                currentActuationTenthsMm={currentActuationTenthsMm}
                batteryPercent={batteryPercent}
                isCharging={isCharging}
                streamingPolicy={effectivePolicy}
                streamingActive={effectiveStreamingActive}
                streamingPaused={effectivePaused}
                defaultExpanded={false}
                onOledChange={onOledChange}
                onRecordUndo={pushLocalUndo}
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
            }
          />
        </div>
      )}

      {/* Optional SOCD & Protection Detail Sub-View (reachable via button on Aktivasyon tab) */}
      {activeTab === "socd" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" variant="secondary" onPress={() => setActiveTab("actuation")}>
              {locale === "tr" ? "← Aktivasyon Sahnesine Dön" : "← Back to Actuation"}
            </Button>
          </div>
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
              if (onChangeRapidTapPairs) onChangeRapidTapPairs(enabled, pairs);
              else setLocalPairs(pairs);
            }}
            onChangeProtection={onChangeProtection}
            onChangeProtectionDetails={(sens, dur) => {
              if (onChangeProtectionDetails) onChangeProtectionDetails(sens, dur);
              else {
                setLocalProtSens(sens);
                setLocalProtDur(dur);
              }
            }}
          />
        </div>
      )}

      {/* Optional Per-Key RGB Sub-View (reachable via button on Tuş Atamaları tab) */}
      {activeTab === "rgb" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" variant="secondary" onPress={() => setActiveTab("bindings")}>
              {locale === "tr" ? "← Tuş Atamalarına Dön" : "← Back to Key Bindings"}
            </Button>
          </div>
          <ApexPerKeyRgbTab
            locale={locale}
            selectedKeyIds={selectedKeyIds}
            perKeyRgb={effectivePerKeyRgb}
            streamingPolicy={effectivePolicy}
            streamingActive={effectiveStreamingActive}
            streamingPaused={effectivePaused}
            onChangePerKeyRgb={(rgbMap, spec) => {
              if (onChangePerKeyRgb) onChangePerKeyRgb(rgbMap, spec);
              else setLocalPerKeyRgb(rgbMap);
            }}
            onChangeStreamingPolicy={(p) => {
              if (onChangeStreamingPolicy) onChangeStreamingPolicy(p);
              else setLocalPolicy(p);
            }}
            onToggleStreaming={(active) => {
              if (onToggleStreaming) onToggleStreaming(active);
              else setLocalStreamingActive(active);
            }}
            onReleaseToHardware={() => onReleaseTemporaryRgb?.()}
          />
        </div>
      )}

      {!hideBottomDock && (
        <BottomActionCapsule
          leftContent={
            <label className="inline-flex items-center gap-2 text-[11px] text-muted">
              <span>{locale === "tr" ? "Dahili Profiller:" : "Onboard Profiles:"}</span>
              <select
                aria-label={locale === "tr" ? "Dahili Profiller" : "Onboard Profiles"}
                value={String(activeSlot)}
                onChange={(e) => onChangeSlot(Number(e.target.value))}
                className="h-7 px-2 rounded-lg border border-white/15 bg-white/[0.05] text-foreground text-[11px] font-semibold cursor-pointer focus:outline-none"
              >
                {[1, 2, 3, 4, 5].map((s) => (
                  <option key={s} value={s} className="bg-[#0e1322] text-white">
                    {s === 1 ? "Default 1" : `Slot ${s}`}
                  </option>
                ))}
              </select>
            </label>
          }
          livePreviewLabel={
            locale === "tr"
              ? `Canlı Önizleme: ${livePreview ? "Açık" : "Kapalı"}`
              : `Live Preview: ${livePreview ? "On" : "Off"}`
          }
          livePreviewActive={livePreview}
          onToggleLivePreview={setLivePreview}
          onUndo={() => {
            if (localUndoStack.length > 0) {
              const revert = localUndoStack[localUndoStack.length - 1];
              setLocalUndoStack((prev) => prev.slice(0, -1));
              revert?.();
              return;
            }
            if (onUndo) {
              onUndo();
              return;
            }
            onChangeSlot(activeSlot);
          }}
          undoDisabled={onUndo ? !(canUndo || localUndoStack.length > 0) : false}
          undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
          primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
          onPrimaryAction={() => onCommitFlash?.()}
        />
      )}
    </div>
  );
}
