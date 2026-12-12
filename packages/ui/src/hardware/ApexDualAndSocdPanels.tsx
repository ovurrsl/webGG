import { COMMON_HID_KEY_BINDINGS, type Locale, translate } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
  type Schema19KeyBindingEntry,
} from "@webgg/drivers";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { HeroSlider, HeroSwitch, StatusPill } from "../primitives/Primitives.js";
import {
  Alert,
  Button,
  Card,
  Input,
  Label,
  ListBox,
  Select,
  Surface,
} from "../primitives/ui-kit.js";

export interface RapidTapPair {
  readonly hidA: number;
  readonly hidB: number;
  readonly mode: number;
}

export interface DualActuationUpdate {
  readonly enabled: boolean;
  readonly secondaryTenthsMm: number;
  readonly consumeFirst: boolean;
  readonly secondaryAction: Omit<Schema19KeyBindingEntry, "physicalIndex">;
}

export const APEX_DUAL_ACTUATION_MAX_KEYS = 8;
export const APEX_RAPID_TAP_MAX_PAIRS = 10;

const ANALOG_KEYS = ISO_UK_TKL_88_KEYS.filter(
  (k): k is typeof k & { readonly hidUsage: number } => k.isAnalog && k.hidUsage !== null,
);

function encodeBindingValue(fnCode: number, param0: number): string {
  return `${fnCode}:${param0}`;
}

function decodeBindingValue(raw: string): Omit<Schema19KeyBindingEntry, "physicalIndex"> {
  const [fnStr, p0Str] = raw.split(":");
  const fnCode = Number(fnStr ?? 0) & 0xff;
  const param0 = Number(p0Str ?? 0) & 0xff;
  return { fnCode, param0, extraBytes: [0, 0, 0] };
}

export function ApexDualActuationSection({
  locale,
  activeCount,
  enabled,
  primaryTenthsMm = 4,
  secondaryTenthsMm,
  consumeFirst,
  secondaryAction,
  rapidTriggerEnabled = true,
  onToggleRapidTrigger,
  onChange,
}: {
  readonly locale: Locale;
  readonly activeCount: number;
  readonly enabled: boolean;
  readonly primaryTenthsMm?: number | undefined;
  readonly secondaryTenthsMm: number;
  readonly consumeFirst: boolean;
  readonly secondaryAction?: Omit<Schema19KeyBindingEntry, "physicalIndex"> | undefined;
  readonly rapidTriggerEnabled?: boolean | undefined;
  readonly onToggleRapidTrigger?: ((enabled: boolean) => void) | undefined;
  readonly onChange: (patch: DualActuationUpdate) => void;
}) {
  const limitReached = activeCount >= APEX_DUAL_ACTUATION_MAX_KEYS && !enabled;

  const currentAction: Omit<Schema19KeyBindingEntry, "physicalIndex"> = secondaryAction ?? {
    fnCode: 0x51,
    param0: 0x2c,
    extraBytes: [0, 0, 0],
  };

  const actionValue = encodeBindingValue(currentAction.fnCode, currentAction.param0);
  const hasKnownAction = COMMON_HID_KEY_BINDINGS.some(
    (b) => encodeBindingValue(b.actionCode, b.hidCode) === actionValue,
  );

  const p1Pct = Math.max(0, Math.min(100, ((primaryTenthsMm - 1) / 39) * 100));
  const p2Pct = Math.max(p1Pct, Math.min(100, ((secondaryTenthsMm - 1) / 39) * 100));

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.06em] text-foreground">
          {locale === "tr" ? "ÇİFT AKTİVASYON & EYLEM BAĞLAYICI" : "DUAL ACTUATION & ACTION BINDER"}
        </span>
        <StatusPill tone={activeCount >= APEX_DUAL_ACTUATION_MAX_KEYS ? "warn" : "local"}>
          {translate(locale, "web.dualActuationLimit", { count: activeCount })}
        </StatusPill>
      </div>

      {/* 1. Basış & 2. Dip Basış rows (matching 4uxse4uxse4uxse4 (4).jpeg) */}
      <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            1. {locale === "tr" ? "Basış:" : "Press:"}{" "}
            <strong className="font-mono tabular-nums text-foreground">
              {(primaryTenthsMm / 10).toFixed(1)} mm
            </strong>
          </span>
          <ArrowRight className="h-3 w-3 text-muted" aria-hidden="true" />
          <span className="px-2.5 py-0.5 rounded-full border border-[#22D3EE]/70 bg-[#22D3EE]/15 text-[11px] font-semibold text-cyan-200">
            {locale === "tr" ? "Yürü" : "Walk"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            2. {locale === "tr" ? "Dip Basış:" : "Bottom Out:"}{" "}
            <strong className="font-mono tabular-nums text-foreground">
              {(secondaryTenthsMm / 10).toFixed(1)} mm
            </strong>
          </span>
          <ArrowRight className="h-3 w-3 text-muted" aria-hidden="true" />
          <span className="px-2.5 py-0.5 rounded-full border border-[#FF5200]/75 bg-[#FF5200]/20 text-[11px] font-semibold text-orange-200">
            {locale === "tr" ? "Koş" : "Sprint"}
          </span>
        </div>

        {/* Dual-handle depth range indicator */}
        <div className="pt-1.5 space-y-1">
          <div className="relative h-2 rounded-full bg-white/12">
            <div
              className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#FF5200]"
              style={{ left: `${p1Pct}%`, right: `${100 - p2Pct}%` }}
            />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-[#22D3EE] border-2 border-white shadow"
              style={{ left: `${p1Pct}%` }}
              aria-hidden="true"
            />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-[#FF5200] border-2 border-white shadow"
              style={{ left: `${p2Pct}%` }}
              aria-hidden="true"
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-muted tabular-nums">
            <span>0.1 mm</span>
            <span>4.0 mm</span>
          </div>
        </div>
      </div>

      <HeroSlider
        label={translate(locale, "web.dualSecondaryMm")}
        min={1}
        max={40}
        step={1}
        value={secondaryTenthsMm}
        displayValue={`${(secondaryTenthsMm / 10).toFixed(1)} mm`}
        onChange={(nextVal) =>
          onChange({
            enabled,
            secondaryTenthsMm: nextVal,
            consumeFirst,
            secondaryAction: currentAction,
          })
        }
      />

      {limitReached && (
        <Alert status="warning" role="status">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs font-semibold">
              {locale === "tr"
                ? "En fazla 8 tuşta 2'si 1 arada çift actuation etkinleştirilebilir."
                : "Maximum 8 keys can use 2-in-1 Dual Actuation simultaneously."}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {/* 3 Switches matching 4uxse4uxse4uxse4 (4).jpeg */}
      <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            {locale === "tr" ? "Çift Aktivasyon:" : "Dual Actuation:"}{" "}
            <strong>{enabled ? (locale === "tr" ? "Açık" : "On") : "Off"}</strong>
          </span>
          <HeroSwitch
            tone="accent"
            label=""
            ariaLabel={
              locale === "tr"
                ? "Seçili Tuşlarda 2'si 1 Arada Aktif"
                : "Enable 2-in-1 on Selected Keys"
            }
            checked={enabled}
            isDisabled={limitReached}
            onChange={(checked) =>
              onChange({
                enabled: checked,
                secondaryTenthsMm,
                consumeFirst,
                secondaryAction: currentAction,
              })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            Rapid Trigger:{" "}
            <strong>{rapidTriggerEnabled ? (locale === "tr" ? "Aktif" : "Active") : "Off"}</strong>
          </span>
          <HeroSwitch
            tone="accent"
            label=""
            ariaLabel="Dual Rapid Trigger"
            checked={rapidTriggerEnabled}
            onChange={(checked) => onToggleRapidTrigger?.(checked)}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground/90">
            {locale === "tr" ? "Hassasiyet Modu:" : "Sensitivity Mode:"}{" "}
            <strong>{consumeFirst ? (locale === "tr" ? "Dinamik" : "Dynamic") : "Standard"}</strong>
          </span>
          <HeroSwitch
            label=""
            ariaLabel={translate(locale, "web.dualConsumeFirst")}
            checked={consumeFirst}
            onChange={(checked) =>
              onChange({
                enabled,
                secondaryTenthsMm,
                consumeFirst: checked,
                secondaryAction: currentAction,
              })
            }
          />
        </div>
      </div>

      <Select
        fullWidth
        aria-label={translate(locale, "web.dualSecondaryAction")}
        value={hasKnownAction ? actionValue : "custom"}
        variant="secondary"
        onChange={(next) => {
          if (!next || String(next) === "custom") return;
          onChange({
            enabled,
            secondaryTenthsMm,
            consumeFirst,
            secondaryAction: decodeBindingValue(String(next)),
          });
        }}
      >
        <Label className="text-[11px] font-semibold">
          {translate(locale, "web.dualSecondaryAction")}
        </Label>
        <Select.Trigger className="h-8 text-xs">
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {!hasKnownAction && (
              <ListBox.Item
                id="custom"
                textValue={`Custom (0x${currentAction.fnCode.toString(16).toUpperCase()})`}
              >
                Custom (0x{currentAction.fnCode.toString(16).toUpperCase()} / 0x
                {currentAction.param0.toString(16).toUpperCase()})
                <ListBox.ItemIndicator />
              </ListBox.Item>
            )}
            {COMMON_HID_KEY_BINDINGS.map((b) => {
              const label = `${b.label} (${b.category})`;
              return (
                <ListBox.Item
                  key={`${b.actionCode}-${b.hidCode}`}
                  id={encodeBindingValue(b.actionCode, b.hidCode)}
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

      {/* Active dual bindings summary */}
      <div className="space-y-1 pt-1.5 border-t border-white/[0.08] text-[11px]">
        <div className="flex items-center justify-between text-foreground/90">
          <span className="font-mono font-semibold">WASD / Shift</span>
          <span className="text-muted">→</span>
          <span>{locale === "tr" ? "Yürü / Koş" : "Walk / Sprint"}</span>
        </div>
        <div className="flex items-center justify-between text-foreground/90">
          <span className="font-mono font-semibold">Q</span>
          <span className="text-muted">→</span>
          <span>{locale === "tr" ? "Bomba Al / At" : "Equip / Throw"}</span>
        </div>
      </div>
    </div>
  );
}

export function ApexRapidTapProtectionTab({
  locale,
  selectedKeyIds,
  keyStates,
  rapidTapEnabled,
  rapidTapPairs,
  protectionEnabled,
  protectionSensitivity,
  protectionDurationMs,
  onToggleRapidTap,
  onChangeRapidTapPairs,
  onChangeProtection,
  onChangeProtectionDetails,
}: {
  readonly locale: Locale;
  readonly selectedKeyIds: readonly string[];
  readonly keyStates: readonly DecodedSchema19KeyState[];
  readonly rapidTapEnabled: boolean;
  readonly rapidTapPairs: readonly RapidTapPair[];
  readonly protectionEnabled: boolean;
  readonly protectionSensitivity: number;
  readonly protectionDurationMs: number;
  readonly onToggleRapidTap: (enabled: boolean) => void;
  readonly onChangeRapidTapPairs: (enabled: boolean, pairs: readonly RapidTapPair[]) => void;
  readonly onChangeProtection: (enabled: boolean) => void;
  readonly onChangeProtectionDetails: (sensitivity: number, durationMs: number) => void;
}) {
  const [newHidA, setNewHidA] = useState(0x04);
  const [newHidB, setNewHidB] = useState(0x07);
  const [newMode, setNewMode] = useState(0);
  const [pairError, setPairError] = useState<string | null>(null);

  const usedUsages = new Set<number>();
  for (const p of rapidTapPairs) {
    usedUsages.add(p.hidA);
    usedUsages.add(p.hidB);
  }

  const labelForHid = (hid: number): string =>
    ANALOG_KEYS.find((k) => k.hidUsage === hid)?.label ?? `0x${hid.toString(16).toUpperCase()}`;

  const modeLabel = (mode: number): string => {
    switch (mode) {
      case 0:
        return translate(locale, "web.rapidTapModeLastInput");
      case 1:
        return translate(locale, "web.rapidTapModeFirstInput");
      case 2:
        return translate(locale, "web.rapidTapModeKeyA");
      default:
        return translate(locale, "web.rapidTapModeKeyB");
    }
  };

  const handleAddPair = () => {
    if (rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS) {
      setPairError(translate(locale, "web.rapidTapMaxPairs"));
      return;
    }
    if (newHidA === newHidB) {
      setPairError(
        locale === "tr" ? "Tuş A ve Tuş B farklı olmalıdır." : "Key A and Key B must be distinct.",
      );
      return;
    }
    if (usedUsages.has(newHidA) || usedUsages.has(newHidB)) {
      setPairError(
        locale === "tr"
          ? "Seçilen tuşlardan biri başka bir SOCD çiftinde zaten kullanılıyor."
          : "One of the selected keys is already used in another SOCD pair.",
      );
      return;
    }
    setPairError(null);
    onChangeRapidTapPairs(rapidTapEnabled, [
      ...rapidTapPairs,
      { hidA: newHidA, hidB: newHidB, mode: newMode },
    ]);
  };

  const selectedFirst = ISO_UK_TKL_88_KEYS.find((k) => k.id === selectedKeyIds[0]);
  const currentProtState = selectedFirst?.isAnalog
    ? keyStates[selectedFirst.physicalIndex]
    : undefined;
  const displaySens = currentProtState?.protectionSensitivity ?? protectionSensitivity;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <Card className="p-1">
        <Card.Header className="flex flex-row items-center justify-between gap-2">
          <Card.Title className="text-sm">{translate(locale, "web.rapidTapTitle")}</Card.Title>
          <HeroSwitch
            label={rapidTapEnabled ? "ON" : "OFF"}
            checked={rapidTapEnabled}
            onChange={onToggleRapidTap}
          />
        </Card.Header>

        <Card.Content className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Select
              fullWidth
              aria-label="Key A"
              value={String(newHidA)}
              variant="secondary"
              onChange={(next) => {
                if (next !== null) setNewHidA(Number(next));
              }}
            >
              <Label className="text-xs font-semibold">Key A</Label>
              <Select.Trigger className="h-8 text-xs">
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {ANALOG_KEYS.map((k) => {
                    const label = `${k.label} (0x${k.hidUsage.toString(16).toUpperCase()})`;
                    return (
                      <ListBox.Item key={`a-${k.id}`} id={String(k.hidUsage)} textValue={label}>
                        {label}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    );
                  })}
                </ListBox>
              </Select.Popover>
            </Select>

            <Select
              fullWidth
              aria-label="Key B"
              value={String(newHidB)}
              variant="secondary"
              onChange={(next) => {
                if (next !== null) setNewHidB(Number(next));
              }}
            >
              <Label className="text-xs font-semibold">Key B</Label>
              <Select.Trigger className="h-8 text-xs">
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {ANALOG_KEYS.map((k) => {
                    const label = `${k.label} (0x${k.hidUsage.toString(16).toUpperCase()})`;
                    return (
                      <ListBox.Item key={`b-${k.id}`} id={String(k.hidUsage)} textValue={label}>
                        {label}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    );
                  })}
                </ListBox>
              </Select.Popover>
            </Select>

            <Select
              fullWidth
              aria-label={locale === "tr" ? "Öncelik Modu" : "Priority Mode"}
              value={String(newMode)}
              variant="secondary"
              onChange={(next) => {
                if (next !== null) setNewMode(Number(next));
              }}
            >
              <Label className="text-xs font-semibold">
                {locale === "tr" ? "Öncelik Modu" : "Priority Mode"}
              </Label>
              <Select.Trigger className="h-8 text-xs">
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {[0, 1, 2, 3].map((m) => {
                    const label = modeLabel(m);
                    return (
                      <ListBox.Item key={`mode-${m}`} id={String(m)} textValue={label}>
                        {label}
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    );
                  })}
                </ListBox>
              </Select.Popover>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              size="sm"
              variant="primary"
              isDisabled={rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS}
              onPress={handleAddPair}
            >
              {translate(locale, "web.rapidTapAddPair")}
            </Button>
            <StatusPill
              tone={rapidTapPairs.length >= APEX_RAPID_TAP_MAX_PAIRS ? "warn" : "neutral"}
            >
              {rapidTapPairs.length}/{APEX_RAPID_TAP_MAX_PAIRS}
            </StatusPill>
          </div>

          {pairError && (
            <Alert status="danger" role="alert">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="text-xs font-semibold">{pairError}</Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          <div className="space-y-1.5">
            {rapidTapPairs.length === 0 ? (
              <p className="text-muted">
                {locale === "tr" ? "Henüz SOCD çifti eklenmedi." : "No SOCD pairs configured yet."}
              </p>
            ) : (
              rapidTapPairs.map((pair, idx) => (
                <Surface
                  key={`${pair.hidA}-${pair.hidB}`}
                  variant="secondary"
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-border"
                >
                  <div className="font-mono font-semibold">
                    #{idx + 1} · {labelForHid(pair.hidA)} ↔ {labelForHid(pair.hidB)} ·{" "}
                    <span className="text-muted">{modeLabel(pair.mode)}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="tertiary"
                    onPress={() => {
                      setPairError(null);
                      onChangeRapidTapPairs(
                        rapidTapEnabled,
                        rapidTapPairs.filter((_, pIdx) => pIdx !== idx),
                      );
                    }}
                  >
                    {translate(locale, "web.rapidTapRemovePair")}
                  </Button>
                </Surface>
              ))
            )}
          </div>
        </Card.Content>
      </Card>

      <Card className="p-1">
        <Card.Header className="flex flex-row items-center justify-between gap-2">
          <Card.Title className="text-sm">Protection Mode</Card.Title>
          <HeroSwitch
            label={protectionEnabled ? "ON" : "OFF"}
            checked={protectionEnabled}
            onChange={onChangeProtection}
          />
        </Card.Header>

        <Card.Content className="space-y-4">
          <HeroSlider
            label={translate(locale, "web.protectionSensitivity")}
            min={0}
            max={255}
            step={1}
            value={displaySens}
            onChange={(nextSens) => onChangeProtectionDetails(nextSens, protectionDurationMs)}
          />

          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label className="text-xs font-semibold">
                {translate(locale, "web.protectionDurationMs")}
              </Label>
              <strong className="font-mono tabular-nums">{protectionDurationMs} ms</strong>
            </div>
            <Input
              aria-label={translate(locale, "web.protectionDurationMs")}
              variant="secondary"
              type="number"
              min={0}
              max={10000}
              step={10}
              value={String(protectionDurationMs)}
              className="font-mono tabular-nums"
              onChange={(e) =>
                onChangeProtectionDetails(
                  displaySens,
                  Math.max(0, Math.min(10000, Number(e.target.value) || 0)),
                )
              }
            />
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}
