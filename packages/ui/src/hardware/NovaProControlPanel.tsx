import { type Locale, translate } from "@webgg/core";
import type { NovaProStatus } from "@webgg/drivers";
import { GlassCard, StatusPill } from "../primitives/Primitives.js";

const EQ_LABELS = ["31", "62", "125", "250", "500", "1K", "2K", "4K", "8K", "16K"] as const;

export interface NovaProControlPanelProps {
  readonly locale: Locale;
  readonly status: NovaProStatus;
  readonly onSetAncMode: (mode: "off" | "anc" | "transparency") => void;
  readonly onSetSidetone: (level: 0 | 1 | 2 | 3) => void;
  readonly onChangeEqBands: (bandsDb: readonly number[]) => void;
  readonly onSetEqPreset: (presetIdx: number) => void;
  readonly onSetGainMode: (mode: "low" | "high") => void;
}

export function NovaProControlPanel({
  locale,
  status,
  onSetAncMode,
  onSetSidetone,
  onChangeEqBands,
  onSetEqPreset,
  onSetGainMode,
}: NovaProControlPanelProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <GlassCard className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Arctis Nova Pro Wireless (0x12E0)</h2>
              <p className="text-xs webgg-muted tabular-nums">
                {locale === "tr" ? "Ses Tekerleği" : "Wheel Volume"}:{" "}
                {status.wheelVolumeByte ?? "—"} · Gain: {status.gainMode.toUpperCase()}
              </p>
            </div>
            <StatusPill tone="ok">{translate(locale, "web.sonarLockedBadge")}</StatusPill>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold">
              {locale === "tr"
                ? "10-Bant Özel EQ (-10..+10 dB)"
                : "10-Band Custom EQ (-10..+10 dB)"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {["Flat", "Bass", "Focus", "Smiley"].map((name, idx) => (
                <button
                  key={name}
                  type="button"
                  className="webgg-btn px-2.5 py-1"
                  onClick={() => onSetEqPreset(idx)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 text-center text-xs">
            {EQ_LABELS.map((freq, idx) => {
              const db = status.eqBandsDb[idx] ?? 0;
              return (
                <div key={freq} className="p-2 rounded-xl border border-current/15 space-y-1.5">
                  <div className="font-mono font-bold tabular-nums">{db > 0 ? `+${db}` : db}</div>
                  <input
                    type="range"
                    aria-label={`EQ ${freq} Hz`}
                    min={-10}
                    max={10}
                    step={1}
                    value={db}
                    onChange={(e) => {
                      const next = [...status.eqBandsDb];
                      next[idx] = Number(e.target.value);
                      onChangeEqBands(next);
                    }}
                    className="w-full"
                  />
                  <div className="font-mono webgg-muted">{freq}</div>
                </div>
              );
            })}
          </div>
        </GlassCard>

        <GlassCard className="space-y-4 text-xs">
          <h3 className="text-sm font-bold">
            {locale === "tr" ? "Çift Pil & Akustik Kontroller" : "Dual Battery & Acoustic Controls"}
          </h3>

          <div className="space-y-2 p-3 rounded-xl border border-current/15 tabular-nums">
            <div className="flex justify-between">
              <span>{locale === "tr" ? "Kulaklık Pili" : "Headset Battery"}</span>
              <strong>
                {status.headsetBatteryBars}/8 ({status.headsetBatteryPercent}%)
              </strong>
            </div>
            <svg width="100%" height="8" aria-hidden="true">
              <rect width="100%" height="8" rx="4" fill="rgba(148,163,184,0.25)" />
              <rect
                width={`${Math.min(100, Math.round((status.headsetBatteryBars / 8) * 100))}%`}
                height="8"
                rx="4"
                fill="currentColor"
              />
            </svg>

            <div className="flex justify-between pt-1">
              <span>{locale === "tr" ? "Baz İstasyonu Yedek Pil" : "Dock Spare Battery"}</span>
              <strong>{status.dockBatteryBars}/8</strong>
            </div>
            <svg width="100%" height="8" aria-hidden="true">
              <rect width="100%" height="8" rx="4" fill="rgba(148,163,184,0.25)" />
              <rect
                width={`${Math.min(100, Math.round((status.dockBatteryBars / 8) * 100))}%`}
                height="8"
                rx="4"
                fill="currentColor"
              />
            </svg>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold">ANC / Transparency</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["off", "anc", "transparency"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="webgg-btn py-1.5"
                  data-active={status.ancMode === mode ? "true" : "false"}
                  onClick={() => onSetAncMode(mode)}
                >
                  {mode === "off"
                    ? locale === "tr"
                      ? "Kapalı"
                      : "Off"
                    : mode === "anc"
                      ? "ANC"
                      : locale === "tr"
                        ? "Şeffaf"
                        : "Transp."}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold">Sidetone (0x39)</div>
            <div className="grid grid-cols-4 gap-1.5">
              {([0, 1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className="webgg-btn py-1.5 tabular-nums"
                  data-active={status.sidetoneLevel === lvl ? "true" : "false"}
                  onClick={() => onSetSidetone(lvl)}
                >
                  {lvl === 0 ? "Off" : `L${lvl}`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold">Gain Mode</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(["low", "high"] as const).map((gm) => (
                <button
                  key={gm}
                  type="button"
                  className="webgg-btn py-1.5 uppercase"
                  data-active={status.gainMode === gm ? "true" : "false"}
                  onClick={() => onSetGainMode(gm)}
                >
                  {gm}
                </button>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
