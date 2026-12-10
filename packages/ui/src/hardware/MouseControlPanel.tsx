import { type Aerox3ButtonSlotBinding, type Locale, translate } from "@webgg/core";
import type { BatteryState, DpiStage, RgbColor } from "@webgg/drivers";
import { useState } from "react";
import { GlassCard, NativeConfirmDialog, StatusPill } from "../primitives/Primitives.js";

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
  readonly buttonSlots: readonly Aerox3ButtonSlotBinding[] | null;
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
}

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

const STAGE_SLOT_KEYS = ["s1", "s2", "s3", "s4", "s5"] as const;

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
  onConfirmFirstWrite,
  onWriteDpiStages,
  onWritePollingRate,
  onWriteRgbZones,
  onCommitFlash,
}: MouseControlPanelProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void> | void) | null>(null);

  const runWithGate = (action: () => Promise<void> | void) => {
    if (requiresFirstWriteConfirm && !firstWriteConfirmed) {
      setPendingAction(() => action);
      setConfirmOpen(true);
      return;
    }
    void action();
  };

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
          const next = pendingAction;
          setConfirmOpen(false);
          setPendingAction(null);
          void Promise.resolve(onConfirmFirstWrite()).then(() => next?.());
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <GlassCard className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">{displayName}</h2>
              <div className="text-xs webgg-muted tabular-nums">
                {firmware ? `FW ${firmware} · ` : ""}
                {battery?.connectionState === "connected_sleeping"
                  ? locale === "tr"
                    ? "Uykuda / NACK"
                    : "Sleeping"
                  : battery?.percent !== null && battery?.percent !== undefined
                    ? `${locale === "tr" ? "Pil" : "Battery"} %${battery.percent}${battery.isCharging ? " ⚡" : ""}`
                    : locale === "tr"
                      ? "Pil okunmadı"
                      : "Battery unread"}
              </div>
            </div>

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

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold">
                {allowVariableStages
                  ? locale === "tr"
                    ? `${dpiStages.length} Kademeli CPI (${minDpi} – ${maxDpi})`
                    : `${dpiStages.length}-Stage CPI (${minDpi} – ${maxDpi})`
                  : locale === "tr"
                    ? `5 Kademeli CPI (${minDpi} – ${maxDpi})`
                    : `5-Stage CPI (${minDpi} – ${maxDpi})`}
              </div>
              {allowVariableStages && dpiStages.length < 5 && (
                <button
                  type="button"
                  className="webgg-btn px-2.5 py-1 text-xs"
                  onClick={() => {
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
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {dpiStages.slice(0, 5).map((stage, idx) => {
                const slotKey = STAGE_SLOT_KEYS[idx] ?? `s-${idx}`;
                const active = idx === activeDpiIndex;
                return (
                  <div
                    key={slotKey}
                    className="p-2.5 rounded-xl border border-current/20 space-y-2 text-xs"
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="webgg-btn flex-1 py-1.5 font-mono tabular-nums"
                        data-active={active ? "true" : "false"}
                        onClick={() => runWithGate(() => onWriteDpiStages(dpiStages, idx))}
                      >
                        #{idx + 1} · {stage.x}
                      </button>
                      {allowVariableStages && dpiStages.length > 1 && (
                        <button
                          type="button"
                          className="webgg-btn px-2 py-1.5 font-mono"
                          aria-label={`${translate(locale, "web.removeDpiStage")} #${idx + 1}`}
                          title={translate(locale, "web.removeDpiStage")}
                          onClick={() => {
                            const nextStages = dpiStages.filter((_, sIdx) => sIdx !== idx);
                            const nextActive =
                              activeDpiIndex > idx
                                ? activeDpiIndex - 1
                                : Math.min(activeDpiIndex, nextStages.length - 1);
                            runWithGate(() => onWriteDpiStages(nextStages, nextActive));
                          }}
                        >
                          -
                        </button>
                      )}
                    </div>
                    <label className="block space-y-1">
                      <span className="webgg-muted">X/Y CPI</span>
                      <input
                        type="number"
                        aria-label={`Stage ${idx + 1} CPI`}
                        min={minDpi}
                        max={maxDpi}
                        step={100}
                        value={stage.x}
                        onChange={(e) => {
                          const val = Math.max(
                            minDpi,
                            Math.min(maxDpi, Math.round(Number(e.target.value) / 100) * 100),
                          );
                          const updated = dpiStages.map((s, sIdx) =>
                            sIdx === idx ? { ...s, x: val, y: val } : s,
                          );
                          runWithGate(() => onWriteDpiStages(updated, activeDpiIndex));
                        }}
                        className="webgg-btn w-full px-2 py-1 font-mono tabular-nums"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-current/10 text-xs">
            <div className="space-y-2">
              <div className="font-semibold">
                {locale === "tr" ? "2.4 GHz Polling Rate" : "2.4 GHz Polling Rate"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {supportedWirelessRatesHz.map((hz) => (
                  <button
                    key={`wl-${hz}`}
                    type="button"
                    className="webgg-btn px-2.5 py-1.5 font-mono tabular-nums"
                    data-active={pollingWirelessHz === hz ? "true" : "false"}
                    onClick={() => runWithGate(() => onWritePollingRate(hz, pollingWiredHz))}
                  >
                    {hz} Hz
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold">
                {locale === "tr"
                  ? "USB-C Kablolu Polling (Max 1000 Hz)"
                  : "USB-C Wired Polling (Max 1000 Hz)"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {supportedWiredRatesHz.map((hz) => (
                  <button
                    key={`wd-${hz}`}
                    type="button"
                    className="webgg-btn px-2.5 py-1.5 font-mono tabular-nums"
                    data-active={pollingWiredHz === hz ? "true" : "false"}
                    onClick={() => runWithGate(() => onWritePollingRate(pollingWirelessHz, hz))}
                  >
                    {hz} Hz
                  </button>
                ))}
              </div>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="space-y-4">
          <h3 className="text-sm font-bold">
            {locale === "tr" ? "3 Bölgeli RGB & Kalıcı Kayıt" : "3-Zone RGB & Flash Save"}
          </h3>

          {[0, 1, 2].map((zoneIdx) => {
            const zone = rgbZones[zoneIdx] ?? { r: 255, g: 107, b: 43 };
            return (
              <div key={`rgb-z-${zoneIdx}`} className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {locale === "tr" ? `Bölge ${zoneIdx + 1}` : `Zone ${zoneIdx + 1}`}
                  </span>
                  <span className="font-mono webgg-muted tabular-nums">
                    rgb({zone.r}, {zone.g}, {zone.b})
                  </span>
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
                          runWithGate(() => onWriteRgbZones(nextZones));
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

          {buttonSlots && buttonSlots.length > 0 && (
            <div className="pt-2 border-t border-current/10 space-y-1 text-xs">
              <div className="font-semibold">
                {locale === "tr" ? "Okunan Tuş Haritası" : "Readback Button Map"}
              </div>
              <div className="grid grid-cols-2 gap-1 font-mono webgg-muted">
                {buttonSlots.map((slot) => (
                  <div key={slot.slotIndex} className="truncate">
                    S{slot.slotIndex + 1}: {slot.actionName}
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            className="webgg-btn w-full py-2.5"
            data-variant="primary"
            onClick={() => runWithGate(onCommitFlash)}
          >
            {locale === "tr" ? "Fare Flash Belleğine Kaydet" : "Commit Mouse Flash"}
          </button>
        </GlassCard>
      </div>
    </div>
  );
}
