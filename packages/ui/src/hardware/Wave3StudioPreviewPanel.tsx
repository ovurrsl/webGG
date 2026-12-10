import { type ConnectionMode, type Locale, translate } from "@webgg/core";
import { GlassCard, StatusPill } from "../primitives/Primitives.js";

export interface Wave3StudioPreviewPanelProps {
  readonly locale: Locale;
  readonly family: "audio-arena-9" | "mousemat-qck-prism";
  readonly displayName: string;
  readonly activeMode: ConnectionMode;
  readonly firmware?: string | null | undefined;
}

export function Wave3StudioPreviewPanel({
  locale,
  family,
  displayName,
  activeMode,
  firmware,
}: Wave3StudioPreviewPanelProps) {
  const isArena9 = family === "audio-arena-9";
  const modeLabel =
    activeMode === "baseStation"
      ? translate(locale, "device.modeBaseStation")
      : activeMode === "wired"
        ? translate(locale, "device.modeWired")
        : translate(locale, "device.modeWireless");

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">{displayName}</h2>
            <p className="text-xs webgg-muted tabular-nums">
              {firmware ? `FW ${firmware} · ` : ""}
              {modeLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="warn">{translate(locale, "web.wave3PreviewBadge")}</StatusPill>
            <StatusPill tone="local">WAVE3_WRITE_LOCKED</StatusPill>
          </div>
        </div>

        <p className="text-xs webgg-muted">
          {locale === "tr"
            ? "Bu Wave 3 donanımı şu anda 3B sahnede salt-okunur önizleme olarak sunulmaktadır. SafetyFirewall yazma komutlarını kilitli tutar (WAVE3_WRITE_LOCKED)."
            : "This Wave 3 device is currently presented as a read-only 3D preview. SafetyFirewall keeps all HID write commands locked (WAVE3_WRITE_LOCKED)."}
        </p>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl border border-current/15 space-y-1">
            <dt className="webgg-muted font-semibold">
              {locale === "tr" ? "USB Kimlik / Bootloader" : "USB PIDs / Bootloader"}
            </dt>
            <dd className="font-mono font-bold tabular-nums">
              {isArena9 ? "0x1A05 / 0x1A02 (BL 0x1A06)" : "0x150D (BL 0x150E)"}
            </dd>
          </div>

          <div className="p-3 rounded-xl border border-current/15 space-y-1">
            <dt className="webgg-muted font-semibold">
              {locale === "tr" ? "Donanım Mimarisi" : "Hardware Architecture"}
            </dt>
            <dd className="font-semibold">
              {isArena9
                ? locale === "tr"
                  ? '5.1 Surround + 6.5" Subwoofer + OLED Pod'
                  : '5.1 Surround + 6.5" Subwoofer + OLED Pod'
                : locale === "tr"
                  ? "2 Bölgeli Fiber Optik Prism Kenar Difüzörü"
                  : "2-Zone Fiber-Optic Prism Edge Diffuser"}
            </dd>
          </div>

          <div className="p-3 rounded-xl border border-current/15 space-y-1">
            <dt className="webgg-muted font-semibold">
              {locale === "tr" ? "Güvenlik Durumu" : "Safety Status"}
            </dt>
            <dd className="font-mono font-semibold">
              {locale === "tr"
                ? "Salt-Okunur 3B · Sıfır HID Yazma"
                : "Read-Only 3D · Zero HID Writes"}
            </dd>
          </div>
        </dl>
      </GlassCard>
    </div>
  );
}
