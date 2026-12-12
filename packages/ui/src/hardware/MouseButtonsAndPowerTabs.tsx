import {
  type Aerox3ButtonSlotBinding,
  COMMON_HID_KEY_BINDINGS,
  describeAerox3ButtonAction,
  type Locale,
  type MouseButtonSlotWriteInput,
  translate,
} from "@webgg/core";
import type { RgbColor } from "@webgg/drivers";
import type { StreamingPolicyMode } from "@webgg/effects";
import { Activity, ArrowRight, Lightbulb, MousePointerClick, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSlider,
  HeroSwitch,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
  StreamingPolicyBar,
} from "../primitives/Primitives.js";
import {
  Alert,
  Button,
  Card,
  Chip,
  Header,
  Label,
  ListBox,
  Select,
  Surface,
} from "../primitives/ui-kit.js";

const MOUSE_DIRECT_ACTIONS: readonly {
  readonly actionCode: number;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { actionCode: 0x01, labelTr: "Sol Tık (0x01)", labelEn: "Left Click (0x01)" },
  { actionCode: 0x02, labelTr: "Sağ Tık (0x02)", labelEn: "Right Click (0x02)" },
  { actionCode: 0x03, labelTr: "Orta Tık (0x03)", labelEn: "Middle Click (0x03)" },
  { actionCode: 0x04, labelTr: "Geri / Tuş 4 (0x04)", labelEn: "Back / Button 4 (0x04)" },
  { actionCode: 0x05, labelTr: "İleri / Tuş 5 (0x05)", labelEn: "Forward / Button 5 (0x05)" },
  { actionCode: 0x30, labelTr: "DPI Döngüsü (0x30)", labelEn: "DPI Cycle (0x30)" },
  { actionCode: 0x31, labelTr: "Yukarı Kaydır (0x31)", labelEn: "Scroll Up (0x31)" },
  { actionCode: 0x32, labelTr: "Aşağı Kaydır (0x32)", labelEn: "Scroll Down (0x32)" },
  { actionCode: 0x00, labelTr: "Devre Dışı (0x00)", labelEn: "Disabled (0x00)" },
];

const PALETTE_16_SWATCHES: readonly RgbColor[] = [
  { r: 255, g: 82, b: 0 },
  { r: 220, g: 38, b: 38 },
  { r: 217, g: 119, b: 6 },
  { r: 20, g: 184, b: 166 },
  { r: 108, g: 99, b: 255 },
  { r: 147, g: 51, b: 234 },
  { r: 219, g: 39, b: 119 },
  { r: 6, g: 182, b: 212 },
  { r: 59, g: 130, b: 246 },
  { r: 79, g: 70, b: 229 },
  { r: 225, g: 29, b: 72 },
  { r: 194, g: 65, b: 12 },
  { r: 146, g: 113, b: 74 },
  { r: 148, g: 163, b: 184 },
  { r: 71, g: 85, b: 105 },
  { r: 30, g: 41, b: 59 },
];

const STARTUP_MODES: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { id: "0", labelTr: "Kapalı (0)", labelEn: "Off (0)" },
  { id: "1", labelTr: "Sabit (1)", labelEn: "Static (1)" },
  { id: "2", labelTr: "Gökkuşağı / Akış (2)", labelEn: "Flow / Rainbow (2)" },
  { id: "3", labelTr: "Tepkisel + Gökkuşağı (3)", labelEn: "Reactive + Rainbow (3)" },
];

const AEROX3_EFFECTS: readonly {
  readonly id: "colorShift" | "wave" | "breathe" | "reactive";
  readonly labelTr: string;
  readonly labelEn: string;
  readonly shortTr: string;
}[] = [
  {
    id: "colorShift",
    labelTr: "Renk Geçişi (Color Shift)",
    labelEn: "Color Shift",
    shortTr: "ColorShift",
  },
  { id: "wave", labelTr: "Dalga (Wave)", labelEn: "Wave", shortTr: "Dalga" },
  { id: "breathe", labelTr: "Nefes Alma (Breathe)", labelEn: "Breathe", shortTr: "Nefes Alma" },
  { id: "reactive", labelTr: "Tepkisel (Reactive)", labelEn: "Reactive", shortTr: "Tepkisel" },
];

const AEROX5_EFFECTS: readonly {
  readonly id: string;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { id: "static", labelTr: "Sabit", labelEn: "Static" },
  { id: "colorShift", labelTr: "ColorShift", labelEn: "ColorShift" },
  { id: "wave", labelTr: "Dalga", labelEn: "Wave" },
  { id: "breathe", labelTr: "Nefes Alma", labelEn: "Breathe" },
];

const RGB_ZONE_KEYS = ["zone-1", "zone-2", "zone-3"] as const;

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 255, g: 82, b: 0 };
  return {
    r: Number.parseInt(clean.slice(0, 2), 16) || 0,
    g: Number.parseInt(clean.slice(2, 4), 16) || 0,
    b: Number.parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function rgbToHex(c: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

function hueToRgb(hueDeg: number, lightnessPct = 50): RgbColor {
  const h = ((hueDeg % 360) + 360) % 360;
  const s = 0.96;
  const l = Math.max(0.12, Math.min(0.88, lightnessPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function encodeSlotValue(slot: Pick<Aerox3ButtonSlotBinding, "actionCode" | "paramBytes">): string {
  if (slot.actionCode === 0x51 || slot.actionCode === 0x61) {
    return `${slot.actionCode}:${slot.paramBytes[0]}`;
  }
  return `${slot.actionCode}:0`;
}

function decodeSlotValue(raw: string): MouseButtonSlotWriteInput {
  const [codeStr, paramStr] = raw.split(":");
  const actionCode = Number(codeStr ?? 0) & 0xff;
  const p0 = Number(paramStr ?? 0) & 0xff;
  return { actionCode, paramBytes: [p0, 0, 0, 0] };
}

export function MouseButtonsTab({
  locale,
  slots,
  onChangeButtonSlots,
}: {
  readonly locale: Locale;
  readonly slots: readonly Aerox3ButtonSlotBinding[];
  readonly onChangeButtonSlots: (nextSlots: readonly MouseButtonSlotWriteInput[]) => void;
}) {
  const [guardError, setGuardError] = useState(false);

  const handleSelectSlot = (slotIdx: number, rawValue: string) => {
    if (rawValue === "custom") return;
    const nextBinding = decodeSlotValue(rawValue);
    const nextInputs: MouseButtonSlotWriteInput[] = slots.map((s, idx) =>
      idx === slotIdx ? nextBinding : { actionCode: s.actionCode, paramBytes: s.paramBytes },
    );
    const hasLeftClick = nextInputs.some((s) => (s.actionCode & 0xff) === 0x01);
    if (!hasLeftClick) {
      setGuardError(true);
      return;
    }
    setGuardError(false);
    onChangeButtonSlots(nextInputs);
  };

  return (
    <Card className="p-1 text-xs">
      <GlassBandHeader
        tone="indigo"
        icon={<MousePointerClick className="h-4 w-4 text-[#6C63FF]" aria-hidden="true" />}
        title={translate(locale, "web.tabMouseButtons")}
        actions={
          <StatusPill tone="local">
            {slots.length} {locale === "tr" ? "Tuş Yuvası" : "Button Slots"}
          </StatusPill>
        }
      />

      <Card.Content className="space-y-4 pt-3">
        {guardError && (
          <Alert status="danger" role="alert">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-xs font-semibold">
                {translate(locale, "web.mouseLeftClickGuard")}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {slots.map((slot) => {
            const encoded = encodeSlotValue(slot);
            const knownDirect = MOUSE_DIRECT_ACTIONS.some((a) => `${a.actionCode}:0` === encoded);
            const knownHid = COMMON_HID_KEY_BINDINGS.some(
              (b) => `${b.actionCode}:${b.hidCode}` === encoded,
            );
            const isKnown = knownDirect || knownHid;

            return (
              <Surface
                key={slot.slotIndex}
                variant="secondary"
                className="p-3 rounded-xl border border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    #{slot.slotIndex + 1} · {slot.slotName}
                  </span>
                  <Chip size="sm" variant="tertiary" color="default">
                    <Chip.Label className="font-mono truncate max-w-[140px]">
                      {describeAerox3ButtonAction(slot.actionCode, slot.paramBytes[0])}
                    </Chip.Label>
                  </Chip>
                </div>

                <Select
                  fullWidth
                  aria-label={slot.slotName}
                  value={isKnown ? encoded : "custom"}
                  variant="primary"
                  onChange={(next) => {
                    if (next) handleSelectSlot(slot.slotIndex, String(next));
                  }}
                >
                  <Label className="sr-only">{slot.slotName}</Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {!isKnown && (
                        <ListBox.Item id="custom" textValue={slot.actionName}>
                          {slot.actionName}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      )}
                      <ListBox.Section>
                        <Header>{locale === "tr" ? "Fare Eylemleri" : "Mouse Actions"}</Header>
                        {MOUSE_DIRECT_ACTIONS.map((a) => {
                          const label = locale === "tr" ? a.labelTr : a.labelEn;
                          return (
                            <ListBox.Item
                              key={`${slot.slotIndex}-m-${a.actionCode}`}
                              id={`${a.actionCode}:0`}
                              textValue={label}
                            >
                              {label}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          );
                        })}
                      </ListBox.Section>
                      <ListBox.Section>
                        <Header>
                          {locale === "tr" ? "Klavye & Medya (HID)" : "Keyboard & Media (HID)"}
                        </Header>
                        {COMMON_HID_KEY_BINDINGS.map((b) => {
                          const label = `${b.label} (${b.category})`;
                          return (
                            <ListBox.Item
                              key={`${slot.slotIndex}-k-${b.actionCode}-${b.hidCode}`}
                              id={`${b.actionCode}:${b.hidCode}`}
                              textValue={label}
                            >
                              {label}
                              <ListBox.ItemIndicator />
                            </ListBox.Item>
                          );
                        })}
                      </ListBox.Section>
                    </ListBox>
                  </Select.Popover>
                </Select>
              </Surface>
            );
          })}
        </div>
      </Card.Content>
    </Card>
  );
}

export function MouseRgbAndPowerTab({
  locale,
  isAerox5,
  familyId,
  displayName,
  rgbZones,
  rainbowEnabled,
  reactiveColor,
  startupLighting,
  sleepMinutes,
  dimSeconds,
  highEfficiencyMode,
  streamingPolicy,
  streamingActive,
  streamingPaused,
  onWriteRgbZones,
  onWriteRainbowEffect,
  onWriteReactiveColor,
  onWriteStartupLighting,
  onWriteSleepTimerMinutes,
  onWriteDimTimerSeconds,
  onWriteHighEfficiencyMode,
  onChangeStreamingPolicy,
  onToggleStreaming,
  onOpenPrismStudio,
}: {
  readonly locale: Locale;
  readonly isAerox5: boolean;
  readonly familyId?: "mouse-aerox3-gen2" | "mouse-aerox5-wireless" | undefined;
  readonly displayName?: string | undefined;
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor];
  readonly rainbowEnabled: boolean;
  readonly reactiveColor: RgbColor | null;
  readonly startupLighting: number;
  readonly sleepMinutes: number;
  readonly dimSeconds: number;
  readonly highEfficiencyMode: boolean;
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly streamingPaused: boolean;
  readonly onWriteRgbZones: (zones: readonly [RgbColor, RgbColor, RgbColor]) => void;
  readonly onWriteRainbowEffect?: (() => void) | undefined;
  readonly onWriteReactiveColor?: ((color: RgbColor | null) => void) | undefined;
  readonly onWriteStartupLighting?: ((mode: number) => void) | undefined;
  readonly onWriteSleepTimerMinutes?: ((minutes: number) => void) | undefined;
  readonly onWriteDimTimerSeconds?: ((seconds: number) => void) | undefined;
  readonly onWriteHighEfficiencyMode?: ((enabled: boolean) => void) | undefined;
  readonly onChangeStreamingPolicy: (policy: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
  readonly onOpenPrismStudio?: (() => void) | undefined;
}) {
  const resolvedFamily = familyId ?? (isAerox5 ? "mouse-aerox5-wireless" : "mouse-aerox3-gen2");
  const resolvedName = displayName ?? (isAerox5 ? "Aerox 5 Wireless" : "Aerox 3 Wireless Gen 2");

  const [selectedZone, setSelectedZone] = useState<0 | 1 | 2>(0);
  const [a3Effect, setA3Effect] = useState<"colorShift" | "wave" | "breathe" | "reactive">(
    rainbowEnabled ? "colorShift" : "wave",
  );
  const [a5Mode, setA5Mode] = useState<"active" | "reactive">("active");
  const [a5Effect, setA5Effect] = useState<string>("static");
  const [a5ZoneFilter, setA5ZoneFilter] = useState<"all" | "0" | "1" | "2">("all");
  const [showZoneGuides, setShowZoneGuides] = useState(true);
  const [hueDeg, setHueDeg] = useState(215);
  const [lightnessPct, setLightnessPct] = useState(54);
  const [effectSpeedPct, setEffectSpeedPct] = useState(55);
  const [brightnessPct, setBrightnessPct] = useState(100);
  const [smartLighting, setSmartLighting] = useState(true);
  const [reactivePulseTick, setReactivePulseTick] = useState(0);

  const activeZoneColor = rgbZones[selectedZone] ?? rgbZones[0];
  const dimMinutes = Math.max(0.5, Math.min(20, Number((dimSeconds / 60).toFixed(1))));

  const applyColorToSelectedZone = (color: RgbColor) => {
    if (isAerox5 && a5ZoneFilter === "all") {
      onWriteRgbZones([color, color, color]);
      return;
    }
    const targetIdx = isAerox5 && a5ZoneFilter !== "all" ? Number(a5ZoneFilter) : selectedZone;
    const nextZones: [RgbColor, RgbColor, RgbColor] = [
      targetIdx === 0 ? color : rgbZones[0],
      targetIdx === 1 ? color : rgbZones[1],
      targetIdx === 2 ? color : rgbZones[2],
    ];
    onWriteRgbZones(nextZones);
  };

  if (!isAerox5) {
    /* ── 3.3 Aerox 3 Wireless Gen 2 — Aydınlatma (matches pqt7jvpqt7jvpqt7 (14).jpeg) ── */
    return (
      <div className="space-y-3 text-xs">
        <SecondaryContextCapsule
          leftBadge={
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
              <span className="text-muted">
                {locale === "tr" ? "AYDINLATMA:" : "ILLUMINATION:"}
              </span>
              <span>{locale === "tr" ? "3 Bölgeli Prism RGB" : "3-Zone Prism RGB"}</span>
            </span>
          }
          centerPills={
            <div className="flex flex-wrap items-center gap-1.5">
              {AEROX3_EFFECTS.map((ef) => {
                const active = a3Effect === ef.id;
                return (
                  <button
                    key={ef.id}
                    type="button"
                    data-active={active ? "true" : "false"}
                    onClick={() => {
                      setA3Effect(ef.id);
                      if (ef.id === "colorShift") onWriteRainbowEffect?.();
                    }}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[#6C63FF]/80 bg-[#6C63FF]/20 text-foreground"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {locale === "tr" ? ef.shortTr : ef.labelEn}
                  </button>
                );
              })}
            </div>
          }
          rightAction={
            <button
              type="button"
              onClick={() => onOpenPrismStudio?.()}
              className="h-7 px-3 rounded-lg border border-[#6C63FF]/45 bg-[#6C63FF]/15 hover:bg-[#6C63FF]/25 text-[11px] font-semibold text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{locale === "tr" ? "Prism Stüdyosuna Git" : "Open Prism Studio"}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          }
        />

        <SpatialHardwareStage
          leaders={<SpatialLeaderOverlay variant="mouseZones3" />}
          leftColumn={
            <Card className="p-3.5 space-y-3">
              <div className="pb-1.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr"
                    ? "3 BÖLGELİ PRISM RGB & EFEKTLER"
                    : "3-ZONE PRISM RGB & EFFECTS"}
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-white/10 bg-white/[0.03]">
                {([0, 1, 2] as const).map((idx) => {
                  const active = selectedZone === idx;
                  const lbl =
                    idx === 0
                      ? locale === "tr"
                        ? "Bölge 1: Ön"
                        : "Zone 1: Front"
                      : idx === 1
                        ? locale === "tr"
                          ? "Bölge 2: Orta"
                          : "Zone 2: Mid"
                        : locale === "tr"
                          ? "Bölge 3: Arka"
                          : "Zone 3: Rear";
                  return (
                    <button
                      key={RGB_ZONE_KEYS[idx]}
                      type="button"
                      onClick={() => setSelectedZone(idx)}
                      className={`h-7 px-1.5 rounded-lg text-[10px] font-semibold transition-colors truncate cursor-pointer ${
                        active
                          ? "bg-white/[0.14] text-foreground shadow-sm"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {AEROX3_EFFECTS.map((ef) => {
                  const active = a3Effect === ef.id;
                  return (
                    <button
                      key={`pill-${ef.id}`}
                      type="button"
                      onClick={() => {
                        setA3Effect(ef.id);
                        if (ef.id === "colorShift") onWriteRainbowEffect?.();
                      }}
                      className={`h-8 px-2.5 rounded-full border text-[11px] font-medium truncate transition-colors cursor-pointer ${
                        active
                          ? "border-[#6C63FF] bg-[#6C63FF]/18 text-foreground"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? ef.labelTr : ef.labelEn}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted">
                    {locale === "tr"
                      ? `Bölge ${selectedZone + 1} Spektrumu`
                      : `Zone ${selectedZone + 1} Spectrum`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-muted tabular-nums">
                      {rgbToHex(activeZoneColor).toUpperCase()}
                    </span>
                    <input
                      type="color"
                      aria-label={`Zone ${selectedZone + 1} Color`}
                      className="h-5 w-6 rounded border border-white/15 bg-transparent cursor-pointer"
                      value={rgbToHex(activeZoneColor)}
                      onChange={(e) => applyColorToSelectedZone(hexToRgb(e.target.value))}
                    />
                  </div>
                </div>
                <input
                  type="range"
                  aria-label={locale === "tr" ? "Renk Spektrumu" : "Color Spectrum"}
                  min={0}
                  max={360}
                  value={hueDeg}
                  onChange={(e) => {
                    const nextHue = Number(e.target.value);
                    setHueDeg(nextHue);
                    applyColorToSelectedZone(hueToRgb(nextHue, lightnessPct));
                  }}
                  style={{
                    background:
                      "linear-gradient(90deg,#ef4444,#f59e0b,#22c55e,#06b6d4,#6c63ff,#ec4899,#ef4444)",
                  }}
                  className="w-full h-3 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <HeroSlider
                label={locale === "tr" ? "Efekt Hızı" : "Effect Speed"}
                min={10}
                max={100}
                step={5}
                value={effectSpeedPct}
                displayValue={`${effectSpeedPct}%`}
                onChange={setEffectSpeedPct}
              />

              <HeroSlider
                label={locale === "tr" ? "Aydınlatma Parlaklığı" : "Illumination Brightness"}
                min={0}
                max={100}
                step={5}
                value={brightnessPct}
                displayValue={`${brightnessPct}%`}
                onChange={setBrightnessPct}
              />

              <StreamingPolicyBar
                locale={locale}
                policy={streamingPolicy}
                streamingActive={streamingActive}
                paused={streamingPaused}
                onChangePolicy={onChangeStreamingPolicy}
                onToggleStreaming={onToggleStreaming}
                releaseLabel={locale === "tr" ? "Sabit RGB'ye Dön" : "Release to Static RGB"}
                onReleaseToHardware={() => onWriteRgbZones(rgbZones)}
              />
            </Card>
          }
          centerStage={
            <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
              {/* 3-Zone internal honeycomb RGB underglow */}
              <div
                aria-hidden="true"
                className="absolute w-44 h-44 rounded-full blur-2xl opacity-45 -translate-y-20"
                style={{
                  background: `rgb(${rgbZones[0].r}, ${rgbZones[0].g}, ${rgbZones[0].b})`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute w-48 h-44 rounded-full blur-2xl opacity-45"
                style={{
                  background: `rgb(${rgbZones[1].r}, ${rgbZones[1].g}, ${rgbZones[1].b})`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute w-44 h-44 rounded-full blur-2xl opacity-45 translate-y-24"
                style={{
                  background: `rgb(${rgbZones[2].r}, ${rgbZones[2].g}, ${rgbZones[2].b})`,
                }}
              />
              <DeviceProductImage
                family={resolvedFamily}
                category="mouse"
                displayName={resolvedName}
                sizeClass="h-80 w-80 sm:h-[440px] sm:w-[440px] webgg-hero-prod relative z-10 -rotate-12"
                variant="floating"
              />
            </div>
          }
          rightColumn={
            <>
              <Card className="p-3.5 space-y-3">
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "AYDINLATMA PARLAKLIĞI" : "ILLUMINATION BRIGHTNESS"}
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="h-9 w-9 rounded-xl border border-white/12 bg-white/[0.04] flex items-center justify-center text-foreground shrink-0">
                    <Lightbulb className="h-4 w-4 text-[#FF5200]" aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <HeroSlider
                      label={locale === "tr" ? "Parlaklık Seviyesi" : "Brightness Level"}
                      min={0}
                      max={100}
                      step={5}
                      value={brightnessPct}
                      displayValue={`%${brightnessPct}`}
                      onChange={setBrightnessPct}
                    />
                  </div>
                </div>
              </Card>

              <Card className="p-3.5 space-y-2.5">
                <div className="pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "AYDINLATMA KARARTMA ZAMANLAYICISI"
                      : "ILLUMINATION DIM TIMER"}
                  </h3>
                </div>
                <p className="text-[11px] text-muted">
                  {locale === "tr"
                    ? "Aydınlatma seçilen zamanda kararır"
                    : "Illumination dims after idle duration"}
                </p>
                <HeroSlider
                  label={translate(locale, "web.mouseDimSeconds")}
                  min={0}
                  max={1200}
                  step={30}
                  value={dimSeconds}
                  displayValue={`${dimMinutes} dk`}
                  onChange={(val) => onWriteDimTimerSeconds?.(val)}
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-muted tabular-nums pt-0.5">
                  <span>0.5 dk</span>
                  <span className="text-foreground font-semibold">5.0 dk</span>
                  <span>10 dk</span>
                  <span>15 dk</span>
                  <span>20 dk</span>
                </div>
              </Card>

              <Card className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "AYDINLATMA AKILLI MODU" : "SMART ILLUMINATION MODE"}
                  </h3>
                  <HeroSwitch
                    tone="accent"
                    label={smartLighting ? (locale === "tr" ? "AÇIK" : "ON") : "OFF"}
                    checked={smartLighting}
                    onChange={(next) => {
                      setSmartLighting(next);
                      onWriteHighEfficiencyMode?.(next);
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted leading-relaxed">
                    {locale === "tr"
                      ? "Mouse hareket ederken ışıklar kapanır, durduğunda tekrar açılır."
                      : "Lights turn off while mouse moves and resume on rest."}
                  </p>
                  <Activity className="h-5 w-5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                </div>
                {onWriteSleepTimerMinutes && (
                  <HeroSlider
                    label={translate(locale, "web.mouseSleepMinutes")}
                    min={0}
                    max={20}
                    step={1}
                    value={sleepMinutes}
                    displayValue={`${sleepMinutes} dk`}
                    onChange={(val) => onWriteSleepTimerMinutes(val)}
                  />
                )}
              </Card>
            </>
          }
        />
      </div>
    );
  }

  /* ── 4.2 Aerox 5 Wireless — Aydınlatma (matches c3zvm4c3zvm4c3zv.jpeg) ── */
  return (
    <div className="space-y-3 text-xs">
      <SecondaryContextCapsule
        leftBadge={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
            <span className="text-muted">MOD:</span>
            <span>{a5Mode === "active" ? "Etkin / Reaktif" : "Reaktif Tetik"}</span>
          </span>
        }
        centerPills={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: locale === "tr" ? "Tüm Bölgeler" : "All Zones" },
                { id: "0", label: locale === "tr" ? "Üst" : "Top" },
                { id: "1", label: locale === "tr" ? "Orta" : "Mid" },
                { id: "2", label: locale === "tr" ? "Alt" : "Base" },
              ] as const
            ).map((z) => {
              const active = a5ZoneFilter === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setA5ZoneFilter(z.id);
                    if (z.id !== "all") setSelectedZone(Number(z.id) as 0 | 1 | 2);
                  }}
                  className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                  }`}
                >
                  {z.label}
                </button>
              );
            })}
          </div>
        }
        rightAction={
          <HeroSwitch
            label={
              locale === "tr" ? "Bölge Kılavuzlarını Göster (Ctrl + Tıklama)" : "Show Zone Guides"
            }
            checked={showZoneGuides}
            onChange={setShowZoneGuides}
          />
        }
      />

      <SpatialHardwareStage
        leaders={<SpatialLeaderOverlay variant="mouseZones3" showMouseZones={showZoneGuides} />}
        leftColumn={
          <Card className="p-3.5 space-y-3">
            <div className="pb-1.5 border-b border-white/[0.08]">
              <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                {locale === "tr" ? "AYDINLATMA & EFEKTLER" : "ILLUMINATION & EFFECTS"}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-white/10 bg-white/[0.03]">
              {(["active", "reactive"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setA5Mode(m)}
                  className={`h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    a5Mode === m
                      ? "bg-white/[0.14] text-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {m === "active"
                    ? locale === "tr"
                      ? "Etkin"
                      : "Active"
                    : locale === "tr"
                      ? "Reaktif"
                      : "Reactive"}
                </button>
              ))}
            </div>

            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <Select
                  fullWidth
                  aria-label={locale === "tr" ? "Efektler" : "Effects"}
                  value={a5Effect}
                  variant="secondary"
                  onChange={(next) => {
                    if (!next) return;
                    const id = String(next);
                    setA5Effect(id);
                    if (id === "colorShift") onWriteRainbowEffect?.();
                  }}
                >
                  <Label className="text-[10px] font-bold tracking-wider text-muted">
                    {locale === "tr" ? "EFEKTLER" : "EFFECTS"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {AEROX5_EFFECTS.map((ef) => {
                        const text = locale === "tr" ? ef.labelTr : ef.labelEn;
                        return (
                          <ListBox.Item key={ef.id} id={ef.id} textValue={text}>
                            {text}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        );
                      })}
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>
              <input
                type="color"
                aria-label={`Zone ${selectedZone + 1} Color`}
                value={rgbToHex(activeZoneColor)}
                onChange={(e) => applyColorToSelectedZone(hexToRgb(e.target.value))}
                className="h-8 w-8 rounded-lg border border-white/20 bg-transparent cursor-pointer shrink-0"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold tracking-wider text-muted">
                {locale === "tr" ? "GEÇMİŞ (RENK PALETİ)" : "HISTORY (COLOR PALETTE)"}
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {PALETTE_16_SWATCHES.map((sw) => {
                  const hex = rgbToHex(sw);
                  const selected = rgbToHex(activeZoneColor) === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Color ${hex}`}
                      onClick={() => applyColorToSelectedZone(sw)}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-full rounded-md border transition-transform cursor-pointer ${
                        selected
                          ? "border-white scale-105 ring-1 ring-[#FF5200]"
                          : "border-white/20"
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <HeroSlider
              label={locale === "tr" ? "AYDINLATMA PARLAKLIĞI" : "ILLUMINATION BRIGHTNESS"}
              min={0}
              max={100}
              step={5}
              value={brightnessPct}
              displayValue={`%${brightnessPct}`}
              onChange={setBrightnessPct}
            />

            <StreamingPolicyBar
              locale={locale}
              policy={streamingPolicy}
              streamingActive={streamingActive}
              paused={streamingPaused}
              onChangePolicy={onChangeStreamingPolicy}
              onToggleStreaming={onToggleStreaming}
              releaseLabel={locale === "tr" ? "Sabit RGB'ye Dön" : "Release to Static RGB"}
              onReleaseToHardware={() => onWriteRgbZones(rgbZones)}
            />
          </Card>
        }
        centerStage={
          <div className="relative flex flex-col items-center justify-center w-full py-4 pointer-events-none select-none">
            <div
              aria-hidden="true"
              className="absolute w-52 h-52 rounded-full blur-2xl opacity-40 translate-y-16"
              style={{
                background: `rgb(${rgbZones[2].r}, ${rgbZones[2].g}, ${rgbZones[2].b})`,
              }}
            />
            <DeviceProductImage
              family={resolvedFamily}
              category="mouse"
              displayName={resolvedName}
              sizeClass="h-80 w-80 sm:h-[440px] sm:w-[440px] webgg-hero-prod relative z-10"
              variant="floating"
            />
            {showZoneGuides && (
              <div className="hidden lg:flex flex-col gap-16 absolute right-14 top-1/2 -translate-y-1/2 z-20 text-[11px] font-semibold">
                <span className="px-2.5 py-0.5 rounded-md border border-white/20 bg-[#0E121A]/85 text-foreground">
                  {locale === "tr" ? "Üst" : "Top"}
                </span>
                <span className="px-2.5 py-0.5 rounded-md border border-white/20 bg-[#0E121A]/85 text-foreground">
                  {locale === "tr" ? "Orta" : "Mid"}
                </span>
                <span className="px-2.5 py-0.5 rounded-md border border-white/20 bg-[#0E121A]/85 text-foreground">
                  {locale === "tr" ? "Alt" : "Base"}
                </span>
              </div>
            )}
          </div>
        }
        rightColumn={
          <Card className="p-3.5 space-y-3">
            <div className="pb-1.5 border-b border-white/[0.08]">
              <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                {locale === "tr"
                  ? "AKTİF BÖLGE & REAKTİF TETİKLEYİCİ"
                  : "ACTIVE ZONE & REACTIVE TRIGGER"}
              </h3>
            </div>

            <div className="space-y-1.5">
              {([0, 1, 2] as const).map((idx) => {
                const zColor = rgbZones[idx];
                const active = selectedZone === idx;
                const label =
                  idx === 0
                    ? locale === "tr"
                      ? "Bölge 1: Üst"
                      : "Zone 1: Top"
                    : idx === 1
                      ? locale === "tr"
                        ? "Bölge 2: Orta"
                        : "Zone 2: Mid"
                      : locale === "tr"
                        ? "Bölge 3: Alt"
                        : "Zone 3: Base";
                return (
                  <button
                    key={RGB_ZONE_KEYS[idx]}
                    type="button"
                    onClick={() => {
                      setSelectedZone(idx);
                      setA5ZoneFilter(String(idx) as "0" | "1" | "2");
                    }}
                    className={`w-full px-3 py-2 rounded-lg border flex items-center justify-between text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[#6C63FF]/80 bg-white/[0.08] text-foreground"
                        : "border-white/10 bg-white/[0.03] text-muted hover:text-foreground"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: rgbToHex(zColor) }}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums">
                      {rgbToHex(zColor).toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <input
                type="range"
                aria-label={locale === "tr" ? "Spektrum Tonu" : "Spectrum Hue"}
                min={0}
                max={360}
                value={hueDeg}
                onChange={(e) => {
                  const nextHue = Number(e.target.value);
                  setHueDeg(nextHue);
                  applyColorToSelectedZone(hueToRgb(nextHue, lightnessPct));
                }}
                style={{
                  background:
                    "linear-gradient(90deg,#ef4444,#f59e0b,#22c55e,#06b6d4,#6c63ff,#ec4899,#ef4444)",
                }}
                className="w-full h-3 rounded-lg appearance-none cursor-pointer"
              />
              <input
                type="range"
                aria-label={locale === "tr" ? "Renk Açıklığı" : "Color Lightness"}
                min={15}
                max={85}
                value={lightnessPct}
                onChange={(e) => {
                  const nextL = Number(e.target.value);
                  setLightnessPct(nextL);
                  applyColorToSelectedZone(hueToRgb(hueDeg, nextL));
                }}
                style={{
                  background: `linear-gradient(90deg,#080b11,${rgbToHex(hueToRgb(hueDeg, 50))},#ffffff)`,
                }}
                className="w-full h-2.5 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            {/* Click-reactive light wave preview */}
            <button
              type="button"
              onClick={() => setReactivePulseTick((t) => t + 1)}
              aria-label={
                locale === "tr" ? "Tıklama tepkili ışık dalgası testi" : "Click reactive wave test"
              }
              className="w-full rounded-xl border border-white/12 bg-[#080B11]/85 p-2.5 flex items-center gap-3 hover:border-[#FF5200]/50 transition-colors cursor-pointer"
            >
              <MousePointerClick
                className="h-5 w-5 text-foreground/85 shrink-0"
                aria-hidden="true"
              />
              <svg viewBox="0 0 220 44" className="w-full h-10" aria-hidden="true">
                <path
                  d={
                    reactivePulseTick % 2 === 0
                      ? "M 4 22 Q 48 6, 92 22 T 180 22 T 216 22"
                      : "M 4 22 Q 48 38, 92 22 T 180 22 T 216 22"
                  }
                  fill="none"
                  stroke="#FF5200"
                  strokeWidth="2"
                />
                <path
                  d="M 4 22 Q 52 14, 100 22 T 192 22 T 216 22"
                  fill="none"
                  stroke="#6C63FF"
                  strokeWidth="1.2"
                  opacity="0.7"
                />
              </svg>
            </button>

            <div className="space-y-2.5 pt-1 border-t border-white/[0.08]">
              <HeroSlider
                label={translate(locale, "web.mouseDimSeconds")}
                min={0}
                max={1200}
                step={30}
                value={dimSeconds}
                displayValue={`${dimMinutes} dk`}
                onChange={(val) => onWriteDimTimerSeconds?.(val)}
              />

              <HeroSlider
                label={translate(locale, "web.mouseSleepMinutes")}
                min={0}
                max={20}
                step={1}
                value={sleepMinutes}
                displayValue={`${sleepMinutes} dk`}
                onChange={(val) => onWriteSleepTimerMinutes?.(val)}
              />

              {onWriteHighEfficiencyMode && (
                <HeroSwitch
                  label={translate(locale, "web.mouseHighEfficiency")}
                  checked={highEfficiencyMode}
                  onChange={(checked) => onWriteHighEfficiencyMode(checked)}
                />
              )}

              {onWriteReactiveColor && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-muted">
                    {translate(locale, "web.mouseReactiveColor")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={translate(locale, "web.mouseReactiveColor")}
                      className="h-6 w-8 rounded border border-white/15 bg-transparent cursor-pointer"
                      value={rgbToHex(reactiveColor ?? { r: 34, g: 211, b: 238 })}
                      onChange={(e) => onWriteReactiveColor(hexToRgb(e.target.value))}
                    />
                    <Button
                      size="sm"
                      variant={reactiveColor === null ? "primary" : "tertiary"}
                      className="h-6 px-2 text-[10px]"
                      onPress={() => onWriteReactiveColor(null)}
                    >
                      {locale === "tr" ? "Kapalı" : "Off"}
                    </Button>
                  </div>
                </div>
              )}

              {onWriteStartupLighting && (
                <Select
                  fullWidth
                  aria-label={translate(locale, "web.mouseStartupLighting")}
                  value={String(startupLighting)}
                  variant="secondary"
                  onChange={(next) => {
                    if (next !== null) onWriteStartupLighting(Number(next));
                  }}
                >
                  <Label className="text-[11px] font-semibold">
                    {translate(locale, "web.mouseStartupLighting")}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {STARTUP_MODES.map((m) => {
                        const text = locale === "tr" ? m.labelTr : m.labelEn;
                        return (
                          <ListBox.Item key={m.id} id={m.id} textValue={text}>
                            {text}
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        );
                      })}
                    </ListBox>
                  </Select.Popover>
                </Select>
              )}
            </div>
          </Card>
        }
      />
    </div>
  );
}
