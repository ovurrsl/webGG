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
import { useId, useState } from "react";
import { GlassCard, StatusPill, StreamingPolicyBar } from "../primitives/Primitives.js";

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
    <GlassCard className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{translate(locale, "web.tabMouseButtons")}</h3>
        <StatusPill tone="local">
          {slots.length} {locale === "tr" ? "Tuş Yuvası" : "Button Slots"}
        </StatusPill>
      </div>

      {guardError && (
        <p className="webgg-inline-alert font-semibold" role="alert">
          {translate(locale, "web.mouseLeftClickGuard")}
        </p>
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
            <label
              key={slot.slotIndex}
              className="p-3 rounded-xl border border-current/15 space-y-1.5 block"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  #{slot.slotIndex + 1} · {slot.slotName}
                </span>
                <span className="webgg-muted font-mono truncate max-w-[140px]">
                  {describeAerox3ButtonAction(slot.actionCode, slot.paramBytes[0])}
                </span>
              </div>
              <select
                aria-label={slot.slotName}
                className="webgg-btn w-full px-2.5 py-1.5"
                value={isKnown ? encoded : "custom"}
                onChange={(e) => {
                  if (e.target.value === "custom") return;
                  handleSelectSlot(slot.slotIndex, e.target.value);
                }}
              >
                {!isKnown && <option value="custom">{slot.actionName}</option>}
                <optgroup label={locale === "tr" ? "Fare Eylemleri" : "Mouse Actions"}>
                  {MOUSE_DIRECT_ACTIONS.map((a) => (
                    <option key={`${slot.slotIndex}-m-${a.actionCode}`} value={`${a.actionCode}:0`}>
                      {locale === "tr" ? a.labelTr : a.labelEn}
                    </option>
                  ))}
                </optgroup>
                <optgroup
                  label={locale === "tr" ? "Klavye & Medya (HID)" : "Keyboard & Media (HID)"}
                >
                  {COMMON_HID_KEY_BINDINGS.map((b) => (
                    <option
                      key={`${slot.slotIndex}-k-${b.actionCode}-${b.hidCode}`}
                      value={`${b.actionCode}:${b.hidCode}`}
                    >
                      {b.label} ({b.category})
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          );
        })}
      </div>
    </GlassCard>
  );
}

export function MouseRgbAndPowerTab({
  locale,
  isAerox5,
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
  const sleepId = useId();
  const dimId = useId();
  const reactiveId = useId();
  const startupId = useId();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">
            {locale === "tr" ? "3 Bölgeli RGB & Efektler" : "3-Zone RGB & Effects"}
          </h3>
          {(isAerox5 || onWriteRainbowEffect) && (
            <button
              type="button"
              className="webgg-btn px-3 py-1"
              data-active={rainbowEnabled ? "true" : "false"}
              onClick={() => onWriteRainbowEffect?.()}
            >
              {translate(locale, "web.mouseRainbowEffect")}
            </button>
          )}
        </div>

        {[0, 1, 2].map((zoneIdx) => {
          const zone = rgbZones[zoneIdx] ?? { r: 255, g: 107, b: 43 };
          return (
            <div key={`rgb-z-${zoneIdx}`} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {locale === "tr" ? `Bölge ${zoneIdx + 1}` : `Zone ${zoneIdx + 1}`}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono webgg-muted tabular-nums">
                    rgb({zone.r}, {zone.g}, {zone.b})
                  </span>
                  <input
                    type="color"
                    aria-label={`Zone ${zoneIdx + 1} Color`}
                    className="webgg-color-input"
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
                    <button
                      key={`${zoneIdx}-${p.id}`}
                      type="button"
                      className="webgg-btn px-2 py-1 flex items-center gap-1"
                      data-active={matched ? "true" : "false"}
                      onClick={() => {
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
                    </button>
                  );
                })}
              </div>
            </div>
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
      </GlassCard>

      <GlassCard className="space-y-4">
        <h3 className="text-sm font-bold">
          {locale === "tr" ? "Güç Yönetimi & Ek Aydınlatma" : "Power & Startup Lighting"}
        </h3>

        <div className="space-y-1.5">
          <div className="flex justify-between">
            <label htmlFor={dimId} className="font-semibold">
              {translate(locale, "web.mouseDimSeconds")}
            </label>
            <strong className="font-mono tabular-nums">{dimSeconds} s</strong>
          </div>
          <input
            id={dimId}
            type="range"
            min={0}
            max={1200}
            step={15}
            value={dimSeconds}
            onChange={(e) => onWriteDimTimerSeconds?.(Number(e.target.value))}
            className="w-full"
          />
        </div>

        {(isAerox5 || onWriteSleepTimerMinutes) && (
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <label htmlFor={sleepId} className="font-semibold">
                {translate(locale, "web.mouseSleepMinutes")}
              </label>
              <strong className="font-mono tabular-nums">{sleepMinutes} min</strong>
            </div>
            <input
              id={sleepId}
              type="range"
              min={0}
              max={20}
              step={1}
              value={sleepMinutes}
              onChange={(e) => onWriteSleepTimerMinutes?.(Number(e.target.value))}
              className="w-full"
            />
          </div>
        )}

        {(!isAerox5 || onWriteHighEfficiencyMode) && (
          <label className="flex items-center justify-between p-3 rounded-xl border border-current/15 cursor-pointer font-semibold">
            <span>{translate(locale, "web.mouseHighEfficiency")}</span>
            <input
              type="checkbox"
              checked={highEfficiencyMode}
              onChange={(e) => onWriteHighEfficiencyMode?.(e.target.checked)}
            />
          </label>
        )}

        {(isAerox5 || onWriteReactiveColor) && (
          <div className="p-3 rounded-xl border border-current/15 space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor={reactiveId} className="font-semibold">
                {translate(locale, "web.mouseReactiveColor")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={reactiveId}
                  type="color"
                  className="webgg-color-input"
                  value={rgbToHex(reactiveColor ?? { r: 34, g: 211, b: 238 })}
                  onChange={(e) => onWriteReactiveColor?.(hexToRgb(e.target.value))}
                />
                <button
                  type="button"
                  className="webgg-btn px-2.5 py-1"
                  data-active={reactiveColor === null ? "true" : "false"}
                  onClick={() => onWriteReactiveColor?.(null)}
                >
                  {locale === "tr" ? "Kapalı" : "Off"}
                </button>
              </div>
            </div>
          </div>
        )}

        {(isAerox5 || onWriteStartupLighting) && (
          <label htmlFor={startupId} className="block space-y-1">
            <span className="font-semibold">{translate(locale, "web.mouseStartupLighting")}</span>
            <select
              id={startupId}
              className="webgg-btn w-full px-2.5 py-1.5"
              value={startupLighting}
              onChange={(e) => onWriteStartupLighting?.(Number(e.target.value))}
            >
              <option value={0}>{locale === "tr" ? "Kapalı (0)" : "Off (0)"}</option>
              <option value={1}>{locale === "tr" ? "Sabit (1)" : "Static (1)"}</option>
              <option value={2}>
                {locale === "tr" ? "Gökkuşağı / Akış (2)" : "Flow / Rainbow (2)"}
              </option>
              <option value={3}>
                {locale === "tr" ? "Tepkisel + Gökkuşağı (3)" : "Reactive + Rainbow (3)"}
              </option>
            </select>
          </label>
        )}
      </GlassCard>
    </div>
  );
}
