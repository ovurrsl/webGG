import { COMMON_HID_KEY_BINDINGS, type Locale, translate } from "@webgg/core";
import { ISO_UK_TKL_88_KEYS, type RgbColor, type Schema19KeyBindingEntry } from "@webgg/drivers";
import {
  evaluatePerKeyRgb,
  type PerKeyRgbEffectKind,
  type PerKeyRgbEffectSpec,
  type StreamingPolicyMode,
} from "@webgg/effects";
import { Activity, Keyboard } from "lucide-react";
import { useId, useState } from "react";
import { InsetPillCard, PollingWaveVisualizer } from "../components/ui/dfux-primitives.js";
import { StatusPill, StreamingPolicyBar } from "../primitives/Primitives.js";

const POLLING_OPTIONS: readonly { readonly byte: number; readonly label: string }[] = [
  { byte: 0x01, label: "1000 Hz" },
  { byte: 0x02, label: "500 Hz" },
  { byte: 0x03, label: "250 Hz" },
  { byte: 0x04, label: "125 Hz" },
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
  const selectId = useId();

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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <InsetPillCard
        title={translate(locale, "web.tabApexBindings")}
        icon={<Keyboard className="h-3.5 w-3.5" aria-hidden="true" />}
        trailing={
          <fieldset
            className="inline-flex gap-1 border-0 p-0 m-0"
            aria-label={translate(locale, "web.tabApexBindings")}
          >
            <button
              type="button"
              className="webgg-btn px-2.5 py-1"
              data-active={layer === "primary" ? "true" : "false"}
              onClick={() => setLayer("primary")}
            >
              {translate(locale, "web.layerPrimary")}
            </button>
            <button
              type="button"
              className="webgg-btn px-2.5 py-1"
              data-active={layer === "fnMeta" ? "true" : "false"}
              onClick={() => setLayer("fnMeta")}
            >
              {translate(locale, "web.layerFnMeta")}
            </button>
          </fieldset>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="local">
            {selectedKeyIds.slice(0, 4).join(", ")}
            {selectedKeyIds.length > 4 ? ` +${selectedKeyIds.length - 4}` : ""}
          </StatusPill>
          {isMacroProtected && (
            <StatusPill tone="warn">{translate(locale, "web.macroPreservedBadge")}</StatusPill>
          )}
        </div>

        <label htmlFor={selectId} className="block space-y-1">
          <span className="font-semibold">
            {layer === "primary"
              ? `${translate(locale, "web.layerPrimary")} (48..547)`
              : `${translate(locale, "web.layerFnMeta")} (548..1047)`}
          </span>
          <select
            id={selectId}
            className="webgg-btn w-full px-2.5 py-1.5"
            disabled={isMacroProtected}
            value={matchesCatalog ? currentSelectVal : "default"}
            onChange={(e) => {
              if (e.target.value === "default") {
                onChangeKeyBinding(layer, 0x00, firstKey?.hidUsage ?? 0);
                return;
              }
              const [fnStr, p0Str] = e.target.value.split(":");
              onChangeKeyBinding(layer, Number(fnStr ?? 0), Number(p0Str ?? 0));
            }}
          >
            <option value="default">
              {locale === "tr" ? "Varsayılan / Mevcut Tuş" : "Default / Current Key"}
            </option>
            {COMMON_HID_KEY_BINDINGS.map((b) => (
              <option key={`${b.actionCode}-${b.hidCode}`} value={`${b.actionCode}:${b.hidCode}`}>
                {b.label} ({b.category})
              </option>
            ))}
          </select>
        </label>
      </InsetPillCard>

      <InsetPillCard
        title={translate(locale, "web.pollingRateLabel")}
        icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        <PollingWaveVisualizer rateHz={effectivePollingHz} locale={locale} />
        <div className="flex flex-wrap gap-2">
          {POLLING_OPTIONS.map((opt) => (
            <button
              key={opt.byte}
              type="button"
              className="webgg-btn px-3 py-1.5 font-mono tabular-nums"
              data-active={(pollingByte === 0 ? 0x01 : pollingByte) === opt.byte ? "true" : "false"}
              onClick={() => onChangePollingByte(opt.byte)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="webgg-muted">
          {locale === "tr"
            ? "Schema 19 ofset 11414 üzerinden klavye raporlama hızını ayarlar."
            : "Configures keyboard USB/2.4 GHz polling byte at Schema 19 offset 11414."}
        </p>
      </InsetPillCard>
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
  const baseInputId = useId();
  const accentInputId = useId();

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
    <div className="webgg-glass-card p-4 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{translate(locale, "web.tabApexRgb")}</h3>
        <StatusPill tone="local">
          {Object.keys(perKeyRgb ?? {}).length || ISO_UK_TKL_88_KEYS.length} LEDs
        </StatusPill>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {RGB_EFFECT_KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            className="webgg-btn px-3 py-1.5"
            data-active={effectKind === item.kind ? "true" : "false"}
            onClick={() => {
              setEffectKind(item.kind);
              applyEffect(item.kind, baseColor, accentColor);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label htmlFor={baseInputId} className="inline-flex items-center gap-2 font-semibold">
          <span>{locale === "tr" ? "Ana Renk" : "Base Color"}</span>
          <input
            id={baseInputId}
            type="color"
            className="webgg-color-input"
            value={rgbToHex(baseColor)}
            onChange={(e) => {
              const next = hexToRgb(e.target.value);
              setBaseColor(next);
              applyEffect(effectKind, next, accentColor);
            }}
          />
        </label>

        <label htmlFor={accentInputId} className="inline-flex items-center gap-2 font-semibold">
          <span>{locale === "tr" ? "Vurgu Rengi" : "Accent Color"}</span>
          <input
            id={accentInputId}
            type="color"
            className="webgg-color-input"
            value={rgbToHex(accentColor)}
            onChange={(e) => {
              const next = hexToRgb(e.target.value);
              setAccentColor(next);
              applyEffect(effectKind, baseColor, next);
            }}
          />
        </label>

        <button type="button" className="webgg-btn px-3 py-1.5" onClick={paintSelectedKeys}>
          {locale === "tr"
            ? `Seçili Tuşları Boya (${selectedKeyIds.length})`
            : `Paint Selected (${selectedKeyIds.length})`}
        </button>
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
    </div>
  );
}
