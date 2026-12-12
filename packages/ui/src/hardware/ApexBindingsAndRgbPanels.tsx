import { COMMON_HID_KEY_BINDINGS, type Locale, translate } from "@webgg/core";
import { ISO_UK_TKL_88_KEYS, type RgbColor, type Schema19KeyBindingEntry } from "@webgg/drivers";
import {
  evaluatePerKeyRgb,
  type PerKeyRgbEffectKind,
  type PerKeyRgbEffectSpec,
  type StreamingPolicyMode,
} from "@webgg/effects";
import { Activity, Keyboard, Play, Plus } from "lucide-react";
import { useState } from "react";
import { HeroSwitch, StatusPill, StreamingPolicyBar } from "../primitives/Primitives.js";
import { Button, Card, Label, ListBox, Select } from "../primitives/ui-kit.js";

const POLLING_OPTIONS: readonly { readonly byte: number; readonly label: string }[] = [
  { byte: 0x01, label: "1000 Hz" },
  { byte: 0x02, label: "500 Hz" },
  { byte: 0x03, label: "250 Hz" },
  { byte: 0x04, label: "125 Hz" },
];

const SAVED_MACROS: readonly {
  readonly id: string;
  readonly name: string;
  readonly duration: string;
}[] = [
  { id: "m1", name: "Macro 1", duration: "120 ms" },
  { id: "m2", name: "Valorant Buy", duration: "240 ms" },
  { id: "m3", name: "CS2 Drop", duration: "85 ms" },
];

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return { r: 255, g: 107, b: 43 };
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

export function ApexKeybindingsTab({
  locale,
  selectedKeyIds,
  primaryBindings,
  fnMetaBindings,
  pollingByte,
  onChangeKeyBinding,
  onChangePollingByte,
}: {
  readonly locale: Locale;
  readonly selectedKeyIds: readonly string[];
  readonly primaryBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly fnMetaBindings?: readonly Schema19KeyBindingEntry[] | undefined;
  readonly pollingByte: number;
  readonly onChangeKeyBinding: (
    layer: "primary" | "fnMeta",
    fnCode: number,
    param0: number,
  ) => void;
  readonly onChangePollingByte: (pollingByte: number) => void;
}) {
  const [layer, setLayer] = useState<"primary" | "fnMeta">("primary");
  const [recordingMacro, setRecordingMacro] = useState(false);
  const [holdRepeat, setHoldRepeat] = useState(true);
  const [recordedDelay, setRecordedDelay] = useState(true);
  const [activeMacroId, setActiveMacroId] = useState("m1");

  const firstKey =
    ISO_UK_TKL_88_KEYS.find((k) => k.id === selectedKeyIds[0]) ?? ISO_UK_TKL_88_KEYS[0];
  const physicalIdx = firstKey?.physicalIndex ?? 0;
  const activeList = layer === "primary" ? primaryBindings : fnMetaBindings;
  const currentEntry = activeList?.find((b) => b.physicalIndex === physicalIdx);
  const isMacroProtected = currentEntry?.fnCode === 0x71;

  const currentSelectVal = currentEntry
    ? `${currentEntry.fnCode}:${currentEntry.param0}`
    : "default";
  const matchesCatalog = COMMON_HID_KEY_BINDINGS.some(
    (b) => `${b.actionCode}:${b.hidCode}` === currentSelectVal,
  );

  const effectivePollingHz =
    pollingByte === 0x02 ? 500 : pollingByte === 0x03 ? 250 : pollingByte === 0x04 ? 125 : 1000;

  return (
    <div className="space-y-2 text-xs">
      <Card className="p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.08]">
          <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
            <span>
              {locale === "tr" ? "TUŞ EYLEM AYARLARI & MAKROLAR" : "KEY ACTIONS & MACROS"}
            </span>
          </h3>
          <fieldset
            className="inline-flex gap-1 border-0 p-0 m-0"
            aria-label={translate(locale, "web.tabApexBindings")}
          >
            <Button
              size="sm"
              variant={layer === "primary" ? "primary" : "secondary"}
              className="h-6 px-2 text-[10px]"
              onPress={() => setLayer("primary")}
            >
              {translate(locale, "web.layerPrimary")}
            </Button>
            <Button
              size="sm"
              variant={layer === "fnMeta" ? "primary" : "secondary"}
              className="h-6 px-2 text-[10px]"
              onPress={() => setLayer("fnMeta")}
            >
              {translate(locale, "web.layerFnMeta")}
            </Button>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="local">
            {selectedKeyIds.slice(0, 4).join(", ")}
            {selectedKeyIds.length > 4 ? ` +${selectedKeyIds.length - 4}` : ""}
          </StatusPill>
          {isMacroProtected && (
            <StatusPill tone="warn">{translate(locale, "web.macroPreservedBadge")}</StatusPill>
          )}
        </div>

        <Select
          fullWidth
          isDisabled={isMacroProtected}
          aria-label={
            layer === "primary"
              ? `${translate(locale, "web.layerPrimary")} (48..547)`
              : `${translate(locale, "web.layerFnMeta")} (548..1047)`
          }
          value={matchesCatalog ? currentSelectVal : "default"}
          variant="secondary"
          onChange={(next) => {
            if (!next) return;
            const raw = String(next);
            if (raw === "default") {
              onChangeKeyBinding(layer, 0x00, firstKey?.hidUsage ?? 0);
              return;
            }
            const [fnStr, p0Str] = raw.split(":");
            onChangeKeyBinding(layer, Number(fnStr ?? 0), Number(p0Str ?? 0));
          }}
        >
          <Label className="text-[11px] font-semibold">
            {locale === "tr" ? "Atanan Eylem" : "Assigned Action"}
          </Label>
          <Select.Trigger className="h-8 text-xs">
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              <ListBox.Item
                id="default"
                textValue={locale === "tr" ? "Varsayılan / Mevcut Tuş" : "Default / Current Key"}
              >
                {locale === "tr" ? "Varsayılan / Mevcut Tuş" : "Default / Current Key"}
                <ListBox.ItemIndicator />
              </ListBox.Item>
              {COMMON_HID_KEY_BINDINGS.map((b) => {
                const label = `${b.label} (${b.category})`;
                return (
                  <ListBox.Item
                    key={`${b.actionCode}-${b.hidCode}`}
                    id={`${b.actionCode}:${b.hidCode}`}
                    textValue={label}
                  >
                    {label}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                );
              })}
            </ListBox>
          </Select.Popover>
        </Select>

        {/* Macro Waveform Recorder (5.1) */}
        <div className="rounded-xl border border-white/10 bg-[#080B11]/85 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRecordingMacro((r) => !r)}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                recordingMacro
                  ? "border-[#FF5200] bg-[#FF5200]/20 text-foreground"
                  : "border-white/15 bg-white/[0.05] text-foreground hover:bg-white/[0.1]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${recordingMacro ? "bg-[#FF5200]" : "bg-[#6C63FF]"}`}
                aria-hidden="true"
              />
              <span>
                {recordingMacro
                  ? locale === "tr"
                    ? "Kaydı Durdur"
                    : "Stop Recording"
                  : locale === "tr"
                    ? "Yeni Makro Kaydet"
                    : "Record New Macro"}
              </span>
            </button>
            <span className="font-mono text-[10px] text-muted">
              {recordingMacro ? "REC • 00:01.4" : "HID • Ready"}
            </span>
          </div>

          <svg viewBox="0 0 260 34" className="w-full h-6" aria-hidden="true">
            <path
              d="M 4 24 H 34 V 8 H 62 V 24 H 96 V 10 H 124 V 24 H 158 V 6 H 192 V 24 H 256"
              fill="none"
              stroke={recordingMacro ? "#FF5200" : "#6C63FF"}
              strokeWidth="1.8"
            />
          </svg>

          <div className="grid grid-cols-2 gap-2">
            <HeroSwitch
              label={locale === "tr" ? "Basılı Tutulduğunda" : "Repeat While Held"}
              checked={holdRepeat}
              onChange={setHoldRepeat}
            />
            <HeroSwitch
              label={locale === "tr" ? "Kayıtlı Gecikme" : "Recorded Delay"}
              checked={recordedDelay}
              onChange={setRecordedDelay}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-muted">
            <span>{locale === "tr" ? "KAYITLI MAKROLAR" : "SAVED MACROS"}</span>
            <Plus className="h-3 w-3" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            {SAVED_MACROS.map((m) => {
              const active = activeMacroId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveMacroId(m.id)}
                  className={`w-full px-2.5 py-1 rounded-lg border flex items-center justify-between text-left transition-colors cursor-pointer ${
                    active
                      ? "border-[#6C63FF]/80 bg-[#6C63FF]/15 text-foreground"
                      : "border-white/10 bg-white/[0.03] text-muted hover:text-foreground"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Play className="h-3 w-3 text-[#6C63FF]" aria-hidden="true" />
                    <span>{m.name}</span>
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">{m.duration}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#6C63FF]" aria-hidden="true" />
              <span>{translate(locale, "web.pollingRateLabel")}</span>
            </span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {effectivePollingHz} Hz
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {POLLING_OPTIONS.map((opt) => {
              const active = (pollingByte === 0 ? 0x01 : pollingByte) === opt.byte;
              return (
                <Button
                  key={opt.byte}
                  size="sm"
                  variant={active ? "primary" : "secondary"}
                  className="h-7 px-1 font-mono text-[10px] tabular-nums"
                  onPress={() => onChangePollingByte(opt.byte)}
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}

const RGB_EFFECT_KINDS: readonly { readonly kind: PerKeyRgbEffectKind; readonly label: string }[] =
  [
    { kind: "static", label: "Static" },
    { kind: "breathing", label: "Breathing" },
    { kind: "spectrum", label: "Spectrum" },
    { kind: "wave", label: "Wave" },
    { kind: "tacticalWasd", label: "Tactical WASD" },
  ];

export function ApexPerKeyRgbTab({
  locale,
  selectedKeyIds,
  perKeyRgb,
  streamingPolicy,
  streamingActive,
  streamingPaused,
  onChangePerKeyRgb,
  onChangeStreamingPolicy,
  onToggleStreaming,
  onReleaseToHardware,
}: {
  readonly locale: Locale;
  readonly selectedKeyIds: readonly string[];
  readonly perKeyRgb?: Readonly<Record<string, RgbColor>> | undefined;
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly streamingPaused: boolean;
  readonly onChangePerKeyRgb: (
    rgbMap: Readonly<Record<string, RgbColor>>,
    spec: PerKeyRgbEffectSpec,
  ) => void;
  readonly onChangeStreamingPolicy: (policy: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
  readonly onReleaseToHardware: () => void;
}) {
  const [effectKind, setEffectKind] = useState<PerKeyRgbEffectKind>("tacticalWasd");
  const [baseColor, setBaseColor] = useState<RgbColor>({ r: 255, g: 107, b: 43 });
  const [accentColor, setAccentColor] = useState<RgbColor>({ r: 34, g: 211, b: 238 });

  const applyEffect = (nextKind: PerKeyRgbEffectKind, nextBase: RgbColor, nextAccent: RgbColor) => {
    const spec: PerKeyRgbEffectSpec = {
      kind: nextKind,
      baseColor: nextBase,
      accentColor: nextAccent,
      periodMs: 2400,
    };
    const evaluated = evaluatePerKeyRgb(
      ISO_UK_TKL_88_KEYS.map((k) => ({
        id: k.id,
        xUnits: k.xUnits,
        row: k.row,
        hidUsage: k.hidUsage,
      })),
      spec,
      600,
    );
    onChangePerKeyRgb(evaluated, spec);
  };

  const paintSelectedKeys = () => {
    const baseMap: Record<string, RgbColor> = { ...(perKeyRgb ?? {}) };
    for (const keyId of selectedKeyIds) {
      baseMap[keyId] = baseColor;
    }
    onChangePerKeyRgb(baseMap, { kind: effectKind, baseColor, accentColor });
  };

  return (
    <Card className="p-1 text-xs">
      <Card.Header className="flex flex-row items-center justify-between gap-2">
        <Card.Title className="text-sm">{translate(locale, "web.tabApexRgb")}</Card.Title>
        <StatusPill tone="local">
          {Object.keys(perKeyRgb ?? {}).length || ISO_UK_TKL_88_KEYS.length} LEDs
        </StatusPill>
      </Card.Header>

      <Card.Content className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {RGB_EFFECT_KINDS.map((item) => (
            <Button
              key={item.kind}
              size="sm"
              variant={effectKind === item.kind ? "primary" : "secondary"}
              onPress={() => {
                setEffectKind(item.kind);
                applyEffect(item.kind, baseColor, accentColor);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center gap-2 font-semibold">
            <span>{locale === "tr" ? "Ana Renk" : "Base Color"}</span>
            <input
              type="color"
              aria-label={locale === "tr" ? "Ana Renk" : "Base Color"}
              className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
              value={rgbToHex(baseColor)}
              onChange={(e) => {
                const next = hexToRgb(e.target.value);
                setBaseColor(next);
                applyEffect(effectKind, next, accentColor);
              }}
            />
          </div>

          <div className="inline-flex items-center gap-2 font-semibold">
            <span>{locale === "tr" ? "Vurgu Rengi" : "Accent Color"}</span>
            <input
              type="color"
              aria-label={locale === "tr" ? "Vurgu Rengi" : "Accent Color"}
              className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
              value={rgbToHex(accentColor)}
              onChange={(e) => {
                const next = hexToRgb(e.target.value);
                setAccentColor(next);
                applyEffect(effectKind, baseColor, next);
              }}
            />
          </div>

          <Button size="sm" variant="secondary" onPress={paintSelectedKeys}>
            {locale === "tr"
              ? `Seçili Tuşları Boya (${selectedKeyIds.length})`
              : `Paint Selected (${selectedKeyIds.length})`}
          </Button>
        </div>

        <StreamingPolicyBar
          locale={locale}
          policy={streamingPolicy}
          streamingActive={streamingActive}
          paused={streamingPaused}
          onChangePolicy={onChangeStreamingPolicy}
          onToggleStreaming={onToggleStreaming}
          onReleaseToHardware={onReleaseToHardware}
          releaseLabel={
            locale === "tr" ? "Donanıma Bırak (0x62 / 0x22)" : "Release to Hardware (0x62 / 0x22)"
          }
        />
      </Card.Content>
    </Card>
  );
}
