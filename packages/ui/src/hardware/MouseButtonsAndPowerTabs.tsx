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
import { MousePointerClick, Palette, Power } from "lucide-react";
import { useState } from "react";
import {
  DeviceProductImage,
  HeroSlider,
  HeroSwitch,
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

const RGB_PRESETS: readonly {
  readonly id: string;
  readonly label: string;
  readonly color: RgbColor;
}[] = [
  { id: "amber", label: "Amber", color: { r: 255, g: 107, b: 43 } },
  { id: "cyan", label: "Cyan", color: { r: 34, g: 211, b: 238 } },
  { id: "emerald", label: "Fosfor", color: { r: 52, g: 211, b: 153 } },
  { id: "crimson", label: "Kızıl", color: { r: 251, g: 113, b: 133 } },
  { id: "white", label: "Beyaz", color: { r: 245, g: 245, b: 245 } },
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

const RGB_ZONE_KEYS = ["zone-1", "zone-2", "zone-3"] as const;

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
      <Card.Header className="flex flex-row items-center justify-between gap-2">
        <Card.Title className="inline-flex items-center gap-2 text-sm">
          <MousePointerClick className="h-4 w-4 text-accent" aria-hidden="true" />
          {translate(locale, "web.tabMouseButtons")}
        </Card.Title>
        <StatusPill tone="local">
          {slots.length} {locale === "tr" ? "Tuş Yuvası" : "Button Slots"}
        </StatusPill>
      </Card.Header>

      <Card.Content className="space-y-4">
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
                className="p-3 rounded-2xl border border-border space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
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
}) {
  const resolvedFamily = familyId ?? (isAerox5 ? "mouse-aerox5-wireless" : "mouse-aerox3-gen2");
  const resolvedName = displayName ?? (isAerox5 ? "Aerox 5 Wireless" : "Aerox 3 Wireless Gen 2");

  return (
    <div className="webgg-studio-stage text-xs">
      <div className="webgg-stage-left">
        <Card className="p-1">
          <Card.Header className="flex flex-row items-center justify-between gap-2">
            <Card.Title className="inline-flex items-center gap-2 text-sm">
              <Palette className="h-4 w-4 text-accent" aria-hidden="true" />
              {locale === "tr" ? "3 Bölgeli RGB & Efektler" : "3-Zone RGB & Effects"}
            </Card.Title>
            {(isAerox5 || onWriteRainbowEffect) && (
              <Button
                size="sm"
                variant={rainbowEnabled ? "primary" : "secondary"}
                onPress={() => onWriteRainbowEffect?.()}
              >
                {translate(locale, "web.mouseRainbowEffect")}
              </Button>
            )}
          </Card.Header>

          <Card.Content className="space-y-4">
            {([0, 1, 2] as const).map((zoneIdx) => {
              const zone = rgbZones[zoneIdx];
              const key = RGB_ZONE_KEYS[zoneIdx];
              return (
                <Surface key={key} variant="secondary" className="rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {locale === "tr" ? `Bölge ${zoneIdx + 1}` : `Zone ${zoneIdx + 1}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-muted tabular-nums">
                        rgb({zone.r}, {zone.g}, {zone.b})
                      </span>
                      <input
                        type="color"
                        aria-label={`Zone ${zoneIdx + 1} Color`}
                        className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
                        value={rgbToHex(zone)}
                        onChange={(e) => {
                          const nextCol = hexToRgb(e.target.value);
                          const nextZones: [RgbColor, RgbColor, RgbColor] = [
                            zoneIdx === 0 ? nextCol : rgbZones[0],
                            zoneIdx === 1 ? nextCol : rgbZones[1],
                            zoneIdx === 2 ? nextCol : rgbZones[2],
                          ];
                          onWriteRgbZones(nextZones);
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {RGB_PRESETS.map((p) => {
                      const matched =
                        zone.r === p.color.r && zone.g === p.color.g && zone.b === p.color.b;
                      return (
                        <Button
                          key={`${key}-${p.id}`}
                          size="sm"
                          variant={matched ? "primary" : "tertiary"}
                          onPress={() => {
                            const nextZones: [RgbColor, RgbColor, RgbColor] = [
                              zoneIdx === 0 ? p.color : rgbZones[0],
                              zoneIdx === 1 ? p.color : rgbZones[1],
                              zoneIdx === 2 ? p.color : rgbZones[2],
                            ];
                            onWriteRgbZones(nextZones);
                          }}
                        >
                          <svg width="10" height="10" aria-hidden="true">
                            <rect
                              width="10"
                              height="10"
                              rx="3"
                              fill={`rgb(${p.color.r}, ${p.color.g}, ${p.color.b})`}
                            />
                          </svg>
                          <span>{p.label}</span>
                        </Button>
                      );
                    })}
                  </div>
                </Surface>
              );
            })}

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
          </Card.Content>
        </Card>
      </div>

      <div className="webgg-stage-center py-4 lg:py-8">
        <div className="relative flex flex-col items-center justify-center w-full py-6 sm:py-10">
          <div className="webgg-hero-core" aria-hidden="true" />
          <div className="webgg-hero-ring" aria-hidden="true" />
          <SpatialLeaderOverlay variant="mouse" showMouseZones />

          <DeviceProductImage
            family={resolvedFamily}
            category="mouse"
            displayName={resolvedName}
            sizeClass="h-72 w-72 sm:h-96 sm:w-96 webgg-hero-prod relative z-10"
            variant="floating"
          />
        </div>

        <div className="relative z-10 w-full max-w-sm grid grid-cols-3 gap-2 text-center text-xs mt-2">
          {([0, 1, 2] as const).map((zIdx) => {
            const zColor = rgbZones[zIdx];
            const zLabel =
              zIdx === 0
                ? locale === "tr"
                  ? "Bölge 1 · Üst"
                  : "Zone 1 · Top"
                : zIdx === 1
                  ? locale === "tr"
                    ? "Bölge 2 · Orta"
                    : "Zone 2 · Mid"
                  : locale === "tr"
                    ? "Bölge 3 · Alt"
                    : "Zone 3 · Base";
            return (
              <Surface key={RGB_ZONE_KEYS[zIdx]} variant="secondary" className="rounded-xl p-2">
                <div className="text-[10px] text-muted">{zLabel}</div>
                <div className="font-mono font-semibold text-[11px] tabular-nums">
                  {rgbToHex(zColor)}
                </div>
              </Surface>
            );
          })}
        </div>
      </div>

      <div className="webgg-stage-right">
        <Card className="p-1">
          <Card.Header>
            <Card.Title className="inline-flex items-center gap-2 text-sm">
              <Power className="h-4 w-4 text-accent" aria-hidden="true" />
              {locale === "tr" ? "Güç Yönetimi & Ek Aydınlatma" : "Power & Startup Lighting"}
            </Card.Title>
          </Card.Header>

          <Card.Content className="space-y-4">
            <HeroSlider
              label={translate(locale, "web.mouseDimSeconds")}
              min={0}
              max={1200}
              step={15}
              value={dimSeconds}
              displayValue={`${dimSeconds}s`}
              onChange={(val) => onWriteDimTimerSeconds?.(val)}
            />

            {(isAerox5 || onWriteSleepTimerMinutes) && (
              <HeroSlider
                label={translate(locale, "web.mouseSleepMinutes")}
                min={0}
                max={20}
                step={1}
                value={sleepMinutes}
                displayValue={`${sleepMinutes} min`}
                onChange={(val) => onWriteSleepTimerMinutes?.(val)}
              />
            )}

            {(!isAerox5 || onWriteHighEfficiencyMode) && (
              <Surface variant="secondary" className="rounded-2xl p-3">
                <HeroSwitch
                  label={translate(locale, "web.mouseHighEfficiency")}
                  checked={highEfficiencyMode}
                  onChange={(checked) => onWriteHighEfficiencyMode?.(checked)}
                />
              </Surface>
            )}

            {(isAerox5 || onWriteReactiveColor) && (
              <Surface
                variant="secondary"
                className="rounded-2xl p-3 flex items-center justify-between gap-2"
              >
                <span className="font-semibold">{translate(locale, "web.mouseReactiveColor")}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={translate(locale, "web.mouseReactiveColor")}
                    className="h-7 w-9 rounded border border-border bg-transparent cursor-pointer"
                    value={rgbToHex(reactiveColor ?? { r: 34, g: 211, b: 238 })}
                    onChange={(e) => onWriteReactiveColor?.(hexToRgb(e.target.value))}
                  />
                  <Button
                    size="sm"
                    variant={reactiveColor === null ? "primary" : "tertiary"}
                    onPress={() => onWriteReactiveColor?.(null)}
                  >
                    {locale === "tr" ? "Kapalı" : "Off"}
                  </Button>
                </div>
              </Surface>
            )}

            {(isAerox5 || onWriteStartupLighting) && (
              <Select
                fullWidth
                aria-label={translate(locale, "web.mouseStartupLighting")}
                value={String(startupLighting)}
                variant="secondary"
                onChange={(next) => {
                  if (next !== null) onWriteStartupLighting?.(Number(next));
                }}
              >
                <Label className="text-xs font-semibold">
                  {translate(locale, "web.mouseStartupLighting")}
                </Label>
                <Select.Trigger className="h-9 text-xs">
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
          </Card.Content>
        </Card>
      </div>
    </div>
  );
}
