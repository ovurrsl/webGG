import { type ConnectionMode, type Locale, translate } from "@webgg/core";
import { Speaker } from "lucide-react";
import { DeviceProductImage, StatusPill } from "../primitives/Primitives.js";
import { Alert, Card, Chip, Surface } from "../primitives/ui-kit.js";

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
    <Card className="p-1">
      <Card.Header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <DeviceProductImage
            family={family}
            category={isArena9 ? "speaker" : "mousepad"}
            displayName={displayName}
            sizeClass="h-20 w-20"
          />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {isArena9 && (
                <Chip size="sm" variant="secondary" color="default">
                  <Speaker className="h-3 w-3" aria-hidden="true" />
                  <Chip.Label>{locale === "tr" ? "5.1 Hoparlör" : "5.1 Speakers"}</Chip.Label>
                </Chip>
              )}
            </div>
            <Card.Title className="text-base">{displayName}</Card.Title>
            <Card.Description className="text-xs tabular-nums">
              {firmware ? `FW ${firmware} · ` : ""}
              {modeLabel}
            </Card.Description>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="warn">{translate(locale, "web.wave3PreviewBadge")}</StatusPill>
          <StatusPill tone="local">WAVE3_WRITE_LOCKED</StatusPill>
        </div>
      </Card.Header>

      <Card.Content className="space-y-4">
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs">
              {locale === "tr"
                ? "Bu Wave 3 donanımı şu anda salt-okunur güvenli inceleme modundadır. SafetyFirewall yazma komutlarını kilitli tutar (WAVE3_WRITE_LOCKED)."
                : "This Wave 3 device is currently in read-only inspection mode. SafetyFirewall keeps all HID write commands locked (WAVE3_WRITE_LOCKED)."}
            </Alert.Description>
          </Alert.Content>
        </Alert>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <Surface variant="secondary" className="p-3 rounded-2xl border border-border space-y-1">
            <dt className="text-muted font-semibold">
              {locale === "tr" ? "USB Kimlik / Bootloader" : "USB PIDs / Bootloader"}
            </dt>
            <dd className="font-mono font-bold tabular-nums">
              {isArena9 ? "0x1A05 / 0x1A02 (BL 0x1A06)" : "0x150D (BL 0x150E)"}
            </dd>
          </Surface>

          <Surface variant="secondary" className="p-3 rounded-2xl border border-border space-y-1">
            <dt className="text-muted font-semibold">
              {locale === "tr" ? "Donanım Mimarisi" : "Hardware Architecture"}
            </dt>
            <dd className="font-semibold">
              {isArena9
                ? '5.1 Surround + 6.5" Subwoofer + OLED Pod'
                : locale === "tr"
                  ? "2 Bölgeli Fiber Optik Prism Kenar Difüzörü"
                  : "2-Zone Fiber-Optic Prism Edge Diffuser"}
            </dd>
          </Surface>

          <Surface variant="secondary" className="p-3 rounded-2xl border border-border space-y-1">
            <dt className="text-muted font-semibold">
              {locale === "tr" ? "Güvenlik Durumu" : "Safety Status"}
            </dt>
            <dd className="font-mono font-semibold">
              {locale === "tr" ? "Salt-Okunur · Sıfır HID Yazma" : "Read-Only · Zero HID Writes"}
            </dd>
          </Surface>
        </dl>
      </Card.Content>
    </Card>
  );
}
