import {
  Accordion,
  Alert,
  Button,
  Card,
  Chip,
  Drawer,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Surface,
  TextArea,
} from "@heroui/react";
import {
  type AuditLogRecord,
  type ConnectionMode,
  type DeviceCategory,
  type DeviceFamilyId,
  type DeviceVendorId,
  type Locale,
  PLANNED_MULTI_VENDOR_DEVICES,
  type Schema19VisualDiff,
  type TimelineUndoEntry,
  translate,
} from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import {
  ArrowLeft,
  ArrowLeftRight,
  AudioWaveform,
  CheckCircle2,
  Crosshair,
  Film,
  Gamepad2,
  LayoutGrid,
  Lock,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Usb,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { DualSensePreviewPanel } from "../hardware/DualSensePreviewPanel.js";
import {
  CompatGlassPill,
  DeviceCategoryIcon,
  DeviceProductImage,
  deviceCategoryLabel,
  GlassBandHeader,
  RamDirtyBanner,
  resolveDeviceCategory,
  StatusPill,
  ThemeAndLocaleToolbar,
  TransportSwitchPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";
import { SettingsWorkspace } from "./SettingsWorkspace.js";

export type CockpitNavSection =
  | "overview"
  | "devices"
  | "sonar"
  | "moments"
  | "aimTools"
  | "controllerPreview"
  | "settings";

export interface BentoDeviceCardItem {
  readonly logicalId: string;
  readonly displayName: string;
  readonly family: DeviceFamilyId | null;
  readonly vendor?: DeviceVendorId | undefined;
  readonly category?: DeviceCategory | null | undefined;
  readonly imagePath?: string | null | undefined;
  readonly firmware?: string | null | undefined;
  readonly activeMode: ConnectionMode;
  readonly availableModes: readonly ConnectionMode[];
  readonly ungrantedSiblingMode?: ConnectionMode | null | undefined;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly sleeping: boolean;
  readonly queuedCount: number;
  readonly dirtyRam: boolean;
  readonly firstWriteConfirmed: boolean;
  readonly requiresFirstWriteConfirm?: boolean | undefined;
  readonly isWave3ReadOnly?: boolean | undefined;
}

export interface PendingSiblingBannerPayload {
  readonly displayName: string;
  readonly siblingMode: ConnectionMode;
  readonly siblingPid: number;
}

export type ScenePresetId = "fps" | "productivity" | "silent";

const SCENE_PRESETS: readonly {
  readonly id: ScenePresetId;
  readonly labelKey: "web.sceneFpsCompetitive" | "web.sceneProductivity" | "web.sceneSilentNight";
}[] = [
  { id: "fps", labelKey: "web.sceneFpsCompetitive" },
  { id: "productivity", labelKey: "web.sceneProductivity" },
  { id: "silent", labelKey: "web.sceneSilentNight" },
];

const STREAM_POLICIES: readonly {
  readonly id: StreamingPolicyMode;
  readonly labelKey:
    | "web.streamPolicySmartBattery"
    | "web.streamPolicyContinuous"
    | "web.streamPolicySingleFrame";
}[] = [
  { id: "smartBattery", labelKey: "web.streamPolicySmartBattery" },
  { id: "continuous", labelKey: "web.streamPolicyContinuous" },
  { id: "singleFrame", labelKey: "web.streamPolicySingleFrame" },
];

export function UnsupportedBrowserView({
  locale,
  onLocaleChange,
}: {
  readonly locale: Locale;
  readonly onLocaleChange: (next: Locale) => void;
}) {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <Card className="max-w-xl w-full p-2">
        <GlassBandHeader
          tone="mag"
          title="WebHID Required"
          actions={
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={locale === "tr" ? "primary" : "secondary"}
                onPress={() => onLocaleChange("tr")}
              >
                TR
              </Button>
              <Button
                size="sm"
                variant={locale === "en" ? "primary" : "secondary"}
                onPress={() => onLocaleChange("en")}
              >
                EN
              </Button>
            </div>
          }
        />
        <Card.Header className="flex flex-row items-center justify-between gap-2 pt-3">
          <Chip color="danger" variant="soft" size="sm">
            <Chip.Label>Chromium WebHID</Chip.Label>
          </Chip>
        </Card.Header>
        <Card.Content className="space-y-4">
          <h1 className="text-xl font-bold">{translate(locale, "unsupported.title")}</h1>
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-sm leading-relaxed">
                {translate(locale, "unsupported.body")}
              </Alert.Description>
            </Alert.Content>
          </Alert>
          <p className="text-xs text-muted">{translate(locale, "unsupported.note")}</p>
        </Card.Content>
      </Card>
    </main>
  );
}

export interface SiblingCablePromptBannerProps {
  readonly locale: Locale;
  readonly deviceName: string;
  readonly siblingMode: ConnectionMode;
  readonly siblingPid: number;
  readonly onAuthorize: () => void;
  readonly onDismiss: () => void;
}

export function SiblingCablePromptBanner({
  locale,
  deviceName,
  siblingMode,
  siblingPid,
  onAuthorize,
  onDismiss,
}: SiblingCablePromptBannerProps) {
  const pidHex = `0x${siblingPid.toString(16).toUpperCase().padStart(4, "0")}`;
  const isWiredSibling = siblingMode === "wired";
  const title = isWiredSibling
    ? translate(locale, "web.cablePromptTitle")
    : locale === "tr"
      ? "2.4 GHz Kablosuz Mod İzni Gerekebilir"
      : "2.4 GHz Wireless Authorization May Be Needed";
  const body = isWiredSibling
    ? translate(locale, "web.cablePromptBody")
    : locale === "tr"
      ? "Kablolu bağlantı koptuysa, 2.4 GHz dongle üzerinden devam etmek için tek seferlik tarayıcı izni gerekebilir."
      : "If the wired cable disconnected, continuing over the 2.4 GHz dongle may require a one-time browser authorization.";
  const authorizeLabel = isWiredSibling
    ? translate(locale, "web.cablePromptAction")
    : locale === "tr"
      ? "2.4 GHz Dongle Bağla"
      : "Connect 2.4 GHz Dongle";

  return (
    <Alert status="accent" aria-label={title}>
      <Alert.Indicator />
      <Alert.Content className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Alert.Title className="text-xs font-bold">{title}</Alert.Title>
          <StatusPill tone="local">
            {deviceName} · {pidHex}
          </StatusPill>
        </div>
        <Alert.Description className="text-xs">{body}</Alert.Description>
        {isWiredSibling && (
          <p className="text-xs font-mono text-muted">
            {translate(locale, "web.troubleshootUsbHubCode10")}
          </p>
        )}
      </Alert.Content>
      <div className="flex items-center gap-2 shrink-0">
        <Button size="sm" variant="primary" onPress={onAuthorize}>
          {authorizeLabel}
        </Button>
        <Button size="sm" variant="tertiary" onPress={onDismiss}>
          {translate(locale, "web.cablePromptDismiss")}
        </Button>
      </div>
    </Alert>
  );
}

export function OnboardingHero({
  locale,
  theme,
  accent,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onConnectPrimary,
  onScanGranted,
  onConnectAsync,
  onConnectNovaSync,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onConnectPrimary: () => void;
  readonly onScanGranted: () => void;
  readonly onConnectAsync?: (() => void) | undefined;
  readonly onConnectNovaSync?: (() => void) | undefined;
}) {
  return (
    <main className="max-w-[1440px] mx-auto px-5 sm:px-10 py-6 sm:py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-2xl font-extrabold tracking-tight leading-none">webGG</div>
          <span className="text-xs text-muted hidden sm:inline">
            {translate(locale, "web.brandTitle")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip size="sm" variant="soft" color="default">
            <Chip.Label>{locale === "tr" ? "Masaüstü · Chrome" : "Desktop · Chrome"}</Chip.Label>
          </Chip>
          <Chip size="sm" variant="soft" color="accent">
            <Chip.Label>SteelSeries</Chip.Label>
          </Chip>
          <Chip size="sm" variant="tertiary" color="default">
            <Chip.Label>{locale === "tr" ? "Sony · yakında" : "Sony · soon"}</Chip.Label>
          </Chip>
          <ThemeAndLocaleToolbar
            locale={locale}
            theme={theme}
            accent={accent}
            onLocaleChange={onLocaleChange}
            onThemeChange={onThemeChange}
            onAccentChange={onAccentChange}
          />
        </div>
      </header>

      {pendingSiblingPrompt && onAuthorizeSibling && onDismissSibling && (
        <SiblingCablePromptBanner
          locale={locale}
          deviceName={pendingSiblingPrompt.displayName}
          siblingMode={pendingSiblingPrompt.siblingMode}
          siblingPid={pendingSiblingPrompt.siblingPid}
          onAuthorize={onAuthorizeSibling}
          onDismiss={onDismissSibling}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-5xl font-bold webgg-headline-display max-w-xl">
              {translate(locale, "web.onboardingTitle")}
            </h1>
            <p className="text-sm sm:text-base text-muted max-w-lg leading-relaxed">
              {translate(locale, "web.onboardingSubtitle")}
            </p>
          </div>

          <Card className="p-1.5">
            <GlassBandHeader
              as="h2"
              tone="indigo"
              icon={<Usb className="h-4 w-4" aria-hidden="true" />}
              title={locale === "tr" ? "Bağlantı" : "Connection"}
              subtitle={locale === "tr" ? "3 Adımda Başla" : "3-Step Setup"}
            />

            <Card.Content className="space-y-3 pt-3">
              <ol className="space-y-2.5 list-none m-0 p-0">
                <li className="rounded-2xl border border-border bg-surface-secondary/75 p-3.5 flex gap-3 items-start">
                  <span className="h-8 w-8 rounded-xl bg-accent/20 text-accent font-mono text-sm font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="space-y-2 min-w-0 flex-1">
                    <div>
                      <h3 className="text-sm font-bold">
                        {locale === "tr"
                          ? "SteelSeries Cihazını Bağla"
                          : "Authorize SteelSeries Device"}
                      </h3>
                      <p className="text-xs text-muted">
                        {locale === "tr"
                          ? "Önce SteelSeries GG süreçlerini kapatın, ardından USB HID arayüzünü seçin."
                          : "Close background GG processes first, then select the vendor HID interface."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="md" variant="primary" onPress={onConnectPrimary}>
                        <Usb className="h-4 w-4" aria-hidden="true" />
                        {translate(locale, "web.connectPrimary")}
                      </Button>
                      <Button size="md" variant="secondary" onPress={onScanGranted}>
                        {translate(locale, "web.scanGranted")}
                      </Button>
                    </div>
                  </div>
                </li>

                {(onConnectAsync || onConnectNovaSync) && (
                  <li className="rounded-2xl border border-border bg-surface-secondary/55 p-3.5 flex gap-3 items-start">
                    <span className="h-8 w-8 rounded-xl bg-surface-tertiary font-mono text-sm font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="space-y-2 min-w-0 flex-1">
                      <div>
                        <h3 className="text-sm font-bold">
                          {locale === "tr"
                            ? "Canlı Olay & Ses Senkronizasyonu (Opsiyonel)"
                            : "Live Events & Audio Sync (Optional)"}
                        </h3>
                        <p className="text-xs text-muted">
                          {locale === "tr"
                            ? "Pil ve profil değişikliklerini anlık okumak için ikincil arayüzleri açın."
                            : "Enable secondary async interfaces for instant battery and wheel sync."}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {onConnectAsync && (
                          <Button size="sm" variant="tertiary" onPress={onConnectAsync}>
                            {translate(locale, "web.syncAsync")}
                          </Button>
                        )}
                        {onConnectNovaSync && (
                          <Button size="sm" variant="tertiary" onPress={onConnectNovaSync}>
                            {translate(locale, "web.syncNova")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                )}

                <li className="rounded-2xl border border-border bg-surface-secondary/45 p-3 flex gap-3 items-start">
                  <span className="h-7 w-7 rounded-lg bg-surface-tertiary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs font-bold">
                      {translate(locale, "web.pickerHintTitle")}
                    </h3>
                    <p className="text-xs text-muted">{translate(locale, "web.pickerHintBody")}</p>
                  </div>
                </li>
              </ol>

              <Accordion variant="surface">
                <Accordion.Item id="troubleshoot">
                  <Accordion.Heading>
                    <Accordion.Trigger className="text-xs font-semibold">
                      {translate(locale, "web.troubleshootSummary")}
                      <Accordion.Indicator />
                    </Accordion.Trigger>
                  </Accordion.Heading>
                  <Accordion.Panel>
                    <Accordion.Body className="space-y-2 text-xs text-muted">
                      <p>{translate(locale, "ggWarning.body")}</p>
                      <p>{translate(locale, "web.troubleshootUsbHubCode10")}</p>
                      <p className="font-mono break-all">
                        {translate(locale, "web.troubleshootLinux")}
                      </p>
                    </Accordion.Body>
                  </Accordion.Panel>
                </Accordion.Item>
              </Accordion>
            </Card.Content>
          </Card>

          <p className="flex items-start gap-2.5 text-xs text-muted max-w-xl leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {locale === "tr"
                ? "webGG yalnızca ayarları ve onboard profilleri okur/yazar. Firmware salt okunurdur; bootloader engellidir ve CRC-32 doğrulaması aktiftir."
                : "webGG reads and writes device profiles safely. Firmware stays read-only, bootloader PIDs are blocked, and CRC-32 validation protects writes."}
            </span>
          </p>
        </div>

        <section
          className="lg:col-span-6 webgg-karsilama-scene flex items-center justify-center"
          aria-label={locale === "tr" ? "Desteklenen Ekosistem" : "Supported Ecosystem"}
        >
          <div className="webgg-hero-core" aria-hidden="true" />
          <div className="webgg-hero-ring" aria-hidden="true" />

          <img
            src="/assets/devices/arctis-nova-pro-wireless.webp"
            alt="Arctis Nova Pro Wireless"
            className="absolute right-0 top-[2%] w-[58%] h-[50%] object-contain webgg-hero-prod pointer-events-none"
          />
          <img
            src="/assets/devices/aerox-5-wireless.webp"
            alt="Aerox 5 Wireless"
            className="absolute left-[4%] top-[10%] w-[34%] h-[34%] object-contain webgg-hero-prod pointer-events-none"
          />
          <img
            src="/assets/devices/apex-pro-tkl-wl-gen3.webp"
            alt="Apex Pro TKL Wireless Gen 3"
            className="absolute left-[2%] bottom-[4%] w-[90%] h-[44%] object-contain webgg-hero-prod pointer-events-none"
          />

          <div className="card relative lg:absolute lg:left-[18%] lg:top-[44%] z-10 max-w-[320px] p-3.5 flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-success/15 text-success flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold">
                {locale === "tr" ? "Anti-Brick Koruma Aktif" : "Anti-Brick Protection Active"}
              </div>
              <p className="text-[11px] text-muted leading-snug">
                {locale === "tr"
                  ? "9 bootloader PID ve sıfırlama opcode'u kilitli."
                  : "9 bootloader PIDs and reset opcodes blocked."}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export interface ScenePresetsBarProps {
  readonly locale: Locale;
  readonly activePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly onApplyScenePreset: (presetId: ScenePresetId) => void;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
}

export function ScenePresetsBar({
  locale,
  activePreset = null,
  streamingPolicy,
  onApplyScenePreset,
  onStreamingPolicyChange,
}: ScenePresetsBarProps) {
  return (
    <Surface
      variant="default"
      className="rounded-2xl border border-border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{translate(locale, "web.scenePresetTitle")}:</span>
        <fieldset
          className="inline-flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
          aria-label={translate(locale, "web.scenePresetTitle")}
        >
          {SCENE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={activePreset === preset.id ? "primary" : "secondary"}
              data-active={activePreset === preset.id ? "true" : "false"}
              onPress={() => onApplyScenePreset(preset.id)}
            >
              {translate(locale, preset.labelKey)}
            </Button>
          ))}
        </fieldset>
      </div>

      {streamingPolicy && onStreamingPolicyChange && (
        <div className="inline-flex items-center gap-2">
          <span className="text-muted font-semibold">
            {translate(locale, "web.streamPolicyLabel")}:
          </span>
          <Select
            className="w-48"
            aria-label={translate(locale, "web.streamPolicyLabel")}
            value={streamingPolicy}
            variant="secondary"
            onChange={(next) => {
              if (next) onStreamingPolicyChange(String(next) as StreamingPolicyMode);
            }}
          >
            <Label className="sr-only">{translate(locale, "web.streamPolicyLabel")}</Label>
            <Select.Trigger className="h-8 text-xs">
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {STREAM_POLICIES.map((p) => {
                  const text = translate(locale, p.labelKey);
                  return (
                    <ListBox.Item key={p.id} id={p.id} textValue={text}>
                      {text}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  );
                })}
              </ListBox>
            </Select.Popover>
          </Select>
        </div>
      )}
    </Surface>
  );
}

function computeSensConversion(params: {
  readonly fromSens: number;
  readonly fromYaw: number;
  readonly toYaw: number;
  readonly dpi: number;
}): { readonly convertedSens: string; readonly cmPer360: string; readonly eDpi: string } {
  const safeFromSens = Math.max(0.0001, params.fromSens);
  const safeFromYaw = Math.max(0.0001, params.fromYaw);
  const safeToYaw = Math.max(0.0001, params.toYaw);
  const safeDpi = Math.max(50, params.dpi);
  const converted = (safeFromSens * safeFromYaw) / safeToYaw;
  const degPerInch = safeFromSens * safeFromYaw * safeDpi;
  const cmPer360 = degPerInch > 0 ? (360 / degPerInch) * 2.54 : 0;
  const eDpi = Math.round(safeFromSens * safeDpi);
  return {
    convertedSens: converted.toFixed(4),
    cmPer360: cmPer360.toFixed(2),
    eDpi: String(eDpi),
  };
}

const AIM_GAME_PRESETS: readonly {
  readonly id: string;
  readonly name: string;
  readonly yaw: number;
}[] = [
  { id: "valorant", name: "Valorant", yaw: 0.07 },
  { id: "cs2", name: "Counter-Strike 2", yaw: 0.022 },
  { id: "apex", name: "Apex Legends", yaw: 0.022 },
  { id: "ow2", name: "Overwatch 2", yaw: 0.0066 },
];

/**
 * Clean-room locked module view for desktop-only features (`Sonar`, `Moments`, `Aim Tools`),
 * powered purely by HeroUI v3 Card/Surface/Input/Button/Chip components.
 */
export function LockedModulePreviewCard({
  locale,
  moduleId,
  onBackToDevices,
}: {
  readonly locale: Locale;
  readonly moduleId: "sonar" | "moments" | "aimTools";
  readonly onBackToDevices: () => void;
}) {
  const [fromGame, setFromGame] = useState("valorant");
  const [toGame, setToGame] = useState("cs2");
  const [fromSens, setFromSens] = useState(0.35);
  const [fromYaw, setFromYaw] = useState(0.07);
  const [toYaw, setToYaw] = useState(0.022);
  const [dpi, setDpi] = useState(800);

  const conv = computeSensConversion({ fromSens, fromYaw, toYaw, dpi });

  const pickFromGame = (id: string) => {
    setFromGame(id);
    const found = AIM_GAME_PRESETS.find((g) => g.id === id);
    if (found) setFromYaw(found.yaw);
  };

  const pickToGame = (id: string) => {
    setToGame(id);
    const found = AIM_GAME_PRESETS.find((g) => g.id === id);
    if (found) setToYaw(found.yaw);
  };

  const swapGames = () => {
    setFromGame(toGame);
    setToGame(fromGame);
    setFromYaw(toYaw);
    setToYaw(fromYaw);
  };

  const title =
    moduleId === "sonar"
      ? locale === "tr"
        ? "Sonar — Masaüstü Sanal Ses Mikseri (Kilitli)"
        : "Sonar — Desktop Audio Mixer (Locked)"
      : moduleId === "moments"
        ? locale === "tr"
          ? "Moments — Video Klip & Yakalama (Kilitli)"
          : "Moments — Video Capture (Locked)"
        : locale === "tr"
          ? "Aim Tools — Hassasiyet & cm/360° Hesaplayıcı"
          : "Aim Tools — Sensitivity & cm/360° Converter";

  const toGameName = AIM_GAME_PRESETS.find((g) => g.id === toGame)?.name ?? "Target";

  return (
    <Card className="p-2" aria-label={title}>
      <GlassBandHeader
        tone={moduleId === "aimTools" ? "indigo" : "violet"}
        title={title}
        subtitle={
          moduleId === "aimTools"
            ? locale === "tr"
              ? "Tarayıcı Aracı"
              : "Browser Utility"
            : locale === "tr"
              ? "Yalnızca Masaüstü"
              : "Desktop Only"
        }
        actions={
          <Button size="sm" variant="secondary" onPress={onBackToDevices}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "Donanımlara Dön" : "Back to Hardware"}
          </Button>
        }
      />

      <Card.Header className="flex flex-row items-center justify-between gap-2 pt-3">
        <div className="flex items-center gap-2">
          <Chip size="sm" color="warning" variant="soft">
            <Chip.Label>
              {moduleId === "aimTools"
                ? locale === "tr"
                  ? "Tarayıcı Aracı"
                  : "Browser Utility"
                : locale === "tr"
                  ? "Yalnızca Masaüstü Modülü"
                  : "Desktop-Only Module"}
            </Chip.Label>
          </Chip>
          {moduleId === "aimTools" && (
            <CompatGlassPill label="Aerox 5 Wireless · Aerox 3 Wireless Gen 2" />
          )}
        </div>
      </Card.Header>

      <Card.Content className="space-y-4">
        {moduleId !== "aimTools" ? (
          <Alert status="default">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-xs leading-relaxed">
                {moduleId === "sonar"
                  ? locale === "tr"
                    ? "Çok kanallı sanal ses cihazları tarayıcı WebHID kapsamı dışındadır; Arctis Nova Pro Wireless kulaklık baz istasyonu ANC, 10-bant EQ ve OLED ayarları tarayıcıda doğrudan çalışır."
                    : "Multi-channel OS virtual audio routing requires desktop drivers; Arctis Nova Pro Wireless base station ANC, 10-band EQ, and OLED work directly via WebHID."
                  : locale === "tr"
                    ? "Oyun içi GPU video yakalama ve kırpma masaüstü işletim sistemi izni gerektirir. webGG sıfır arka plan servisiyle yalnızca saf donanım HID katmanına odaklanır."
                    : "In-game GPU capture requires desktop hooks. webGG stays focused on zero-background WebHID hardware tuning."}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <Surface
                variant="secondary"
                className="rounded-xl p-3 space-y-1 border border-border"
              >
                <div className="text-muted">{toGameName} — Converted Sens</div>
                <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-accent">
                  {conv.convertedSens}
                </div>
              </Surface>
              <Surface
                variant="secondary"
                className="rounded-xl p-3 space-y-1 border border-border"
              >
                <div className="text-muted">cm / 360°</div>
                <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                  {conv.cmPer360} cm
                </div>
              </Surface>
              <Surface
                variant="secondary"
                className="rounded-xl p-3 space-y-1 border border-border"
              >
                <div className="text-muted">eDPI</div>
                <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                  {conv.eDpi}
                </div>
              </Surface>
            </div>

            <div className="flex flex-wrap items-end gap-2 text-xs">
              <div className="flex-1 min-w-[160px] space-y-1">
                <span className="font-semibold text-muted block">
                  {locale === "tr" ? "Kaynak Oyun" : "Source Game"}
                </span>
                <div className="flex flex-wrap gap-1">
                  {AIM_GAME_PRESETS.map((g) => (
                    <Button
                      key={`from-${g.id}`}
                      size="sm"
                      variant={fromGame === g.id ? "primary" : "secondary"}
                      onPress={() => pickFromGame(g.id)}
                    >
                      {g.name}
                    </Button>
                  ))}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                aria-label={locale === "tr" ? "Oyunları Değiştir" : "Swap Games"}
                onPress={swapGames}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <div className="flex-1 min-w-[160px] space-y-1">
                <span className="font-semibold text-muted block">
                  {locale === "tr" ? "Hedef Oyun" : "Target Game"}
                </span>
                <div className="flex flex-wrap gap-1">
                  {AIM_GAME_PRESETS.map((g) => (
                    <Button
                      key={`to-${g.id}`}
                      size="sm"
                      variant={toGame === g.id ? "primary" : "secondary"}
                      onPress={() => pickToGame(g.id)}
                    >
                      {g.name}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">From Sens</Label>
                <Input
                  aria-label="From Sens"
                  variant="secondary"
                  type="number"
                  step="0.01"
                  value={String(fromSens)}
                  onChange={(e) => setFromSens(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">From Yaw (e.g. 0.07)</Label>
                <Input
                  aria-label="From Yaw"
                  variant="secondary"
                  type="number"
                  step="0.001"
                  value={String(fromYaw)}
                  onChange={(e) => setFromYaw(Number(e.target.value) || 0.001)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">To Yaw (e.g. 0.022)</Label>
                <Input
                  aria-label="To Yaw"
                  variant="secondary"
                  type="number"
                  step="0.001"
                  value={String(toYaw)}
                  onChange={(e) => setToYaw(Number(e.target.value) || 0.001)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Mouse DPI</Label>
                <Input
                  aria-label="Mouse DPI"
                  variant="secondary"
                  type="number"
                  step="50"
                  value={String(dpi)}
                  onChange={(e) => setDpi(Number(e.target.value) || 100)}
                />
              </div>
            </div>
          </div>
        )}
      </Card.Content>
    </Card>
  );
}

interface CockpitShellProps {
  readonly locale: Locale;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly activeNav: CockpitNavSection;
  readonly focusedLogicalId: string | null;
  readonly onSelectNav: (section: CockpitNavSection) => void;
  readonly onSelectDevice: (logicalId: string) => void;
  readonly topBar: ReactNode;
  readonly children: ReactNode;
}

function CockpitShell({
  locale,
  devices,
  activeNav,
  focusedLogicalId,
  onSelectNav,
  onSelectDevice,
  topBar,
  children,
}: CockpitShellProps) {
  return (
    <div className="min-h-dvh w-full flex flex-col lg:flex-row text-foreground">
      <aside
        aria-label={locale === "tr" ? "Donanım Gezinme Menüsü" : "Hardware Navigation"}
        className="w-full lg:w-[232px] xl:w-[248px] shrink-0 lg:sticky lg:top-0 lg:h-dvh border-b lg:border-b-0 lg:border-r border-border bg-background flex flex-col px-3.5 py-5 gap-4"
      >
        <div className="flex items-center justify-between gap-2 pb-3 px-2 border-b border-border shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="text-lg font-semibold tracking-tight leading-none truncate">webGG</div>
          </div>
          <span className="text-xs font-mono tabular-nums text-muted">{devices.length}</span>
        </div>

        <nav
          className="space-y-1 overflow-y-auto min-h-0 flex-1 pr-0.5"
          aria-label={locale === "tr" ? "Ana Modüller" : "Main Modules"}
        >
          <Button
            size="sm"
            fullWidth
            variant={activeNav === "overview" && !focusedLogicalId ? "secondary" : "ghost"}
            className="justify-start font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("overview")}
          >
            <LayoutGrid className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            {locale === "tr" ? "Ana Sayfa" : "Overview"}
          </Button>

          <Button
            size="sm"
            fullWidth
            variant={activeNav === "devices" && !focusedLogicalId ? "secondary" : "ghost"}
            className="justify-start font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("devices")}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            {locale === "tr" ? "Engine · Stüdyolar" : "Engine · Studios"}
          </Button>

          <div className="ml-3.5 pl-2.5 border-l border-border space-y-0.5 py-1.5">
            {devices.map((d) => {
              const selected = focusedLogicalId === d.logicalId && activeNav === "devices";
              const cat = resolveDeviceCategory(d.family, d.category);
              return (
                <Button
                  key={d.logicalId}
                  size="sm"
                  fullWidth
                  variant={selected ? "secondary" : "ghost"}
                  className="justify-between h-8 px-2 font-normal"
                  onPress={() => onSelectDevice(d.logicalId)}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <DeviceCategoryIcon
                      category={cat}
                      className="h-3.5 w-3.5 shrink-0 text-muted"
                    />
                    <span className="truncate text-xs">{d.displayName}</span>
                  </span>
                  <span className="text-[11px] font-mono text-muted shrink-0">
                    {d.sleeping
                      ? "ZZZ"
                      : d.batteryPercent !== null
                        ? `%${d.batteryPercent}`
                        : "HID"}
                  </span>
                </Button>
              );
            })}
            <Button
              size="sm"
              fullWidth
              variant={activeNav === "controllerPreview" ? "secondary" : "ghost"}
              className="justify-between h-8 px-2 font-normal"
              onPress={() => onSelectNav("controllerPreview")}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                <span className="truncate text-xs">
                  {locale === "tr" ? "DualSense · yakında" : "DualSense · soon"}
                </span>
              </span>
            </Button>
          </div>

          <Separator className="my-2.5" />

          <Button
            size="sm"
            fullWidth
            variant={activeNav === "sonar" ? "secondary" : "ghost"}
            className="justify-between font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("sonar")}
          >
            <span className="inline-flex items-center gap-2">
              <AudioWaveform className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span>Sonar</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted font-normal">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {locale === "tr" ? "Kilitli" : "Locked"}
            </span>
          </Button>

          <Button
            size="sm"
            fullWidth
            variant={activeNav === "aimTools" ? "secondary" : "ghost"}
            className="justify-between font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("aimTools")}
          >
            <span className="inline-flex items-center gap-2">
              <Crosshair className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span>Aim Tools</span>
            </span>
            <span className="text-[11px] text-muted font-normal">
              {locale === "tr" ? "Araç" : "Tool"}
            </span>
          </Button>

          <Button
            size="sm"
            fullWidth
            variant={activeNav === "moments" ? "secondary" : "ghost"}
            className="justify-between font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("moments")}
          >
            <span className="inline-flex items-center gap-2">
              <Film className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span>Moments</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted font-normal">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {locale === "tr" ? "Kilitli" : "Locked"}
            </span>
          </Button>

          <Separator className="my-2.5" />

          <Button
            size="sm"
            fullWidth
            variant={activeNav === "settings" ? "secondary" : "ghost"}
            className="justify-start font-medium text-[13px] h-9 px-2.5"
            onPress={() => onSelectNav("settings")}
          >
            <Settings className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span>{locale === "tr" ? "Ayarlar" : "Settings"}</span>
          </Button>
        </nav>

        <div className="pt-3 border-t border-border text-[11px] text-muted flex items-center justify-between gap-2 shrink-0 px-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            {locale === "tr" ? `${devices.length} cihaz bağlı` : `${devices.length} connected`}
          </span>
          <span className="font-mono opacity-75">WebHID</span>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-14 border-b border-border bg-background/90 backdrop-blur-md px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          {topBar}
        </header>
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
          <h2 className="sr-only">
            {locale === "tr" ? "Donanım Kontrol Paneli" : "Hardware Control Workspace"}
          </h2>
          {children}
        </main>
      </div>
    </div>
  );
}

export function BentoOverviewGrid({
  locale,
  theme,
  accent,
  devices,
  allDevices,
  activeNav = "overview",
  activeScenePreset,
  streamingPolicy,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onApplyScenePreset,
  onStreamingPolicyChange,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onConnectPrimary,
  onScanGranted,
  onSelectTransportMode,
  onPairSibling,
  onOpenFocus,
  onOpenDrawer,
  onFlushQueue,
  onSelectNav,
  onSelectDevice,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly allDevices?: readonly BentoDeviceCardItem[] | undefined;
  readonly activeNav?: CockpitNavSection | undefined;
  readonly activeScenePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onApplyScenePreset?: ((presetId: ScenePresetId) => void) | undefined;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onConnectPrimary: () => void;
  readonly onScanGranted: () => void;
  readonly onSelectTransportMode: (logicalId: string, mode: ConnectionMode) => void;
  readonly onPairSibling?: ((logicalId: string) => void) | undefined;
  readonly onOpenFocus: (logicalId: string) => void;
  readonly onOpenDrawer: () => void;
  readonly onFlushQueue: (logicalId: string) => void;
  readonly onSelectNav?: ((section: CockpitNavSection) => void) | undefined;
  readonly onSelectDevice?: ((logicalId: string) => void) | undefined;
}) {
  const sidebarDevices = allDevices ?? devices;
  const lockedModule =
    activeNav === "sonar" || activeNav === "moments" || activeNav === "aimTools" ? activeNav : null;

  const topBar = (
    <>
      <div>
        <h1 className="text-base sm:text-lg font-bold tracking-tight">
          {translate(locale, "web.brandTitle")}
        </h1>
        <p className="text-xs text-muted">
          {translate(locale, "device.connectedCount", { count: devices.length })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onPress={onConnectPrimary}>
          {translate(locale, "web.connectPrimary")}
        </Button>
        <Button size="sm" variant="secondary" onPress={onScanGranted}>
          {translate(locale, "web.scanGranted")}
        </Button>
        <Button size="sm" variant="outline" onPress={onOpenDrawer}>
          {translate(locale, "web.drawerToggle")}
        </Button>
        <ThemeAndLocaleToolbar
          locale={locale}
          theme={theme}
          accent={accent}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
        />
      </div>
    </>
  );

  return (
    <CockpitShell
      locale={locale}
      devices={sidebarDevices}
      activeNav={activeNav}
      focusedLogicalId={null}
      onSelectNav={onSelectNav ?? (() => undefined)}
      onSelectDevice={onSelectDevice ?? onOpenFocus}
      topBar={topBar}
    >
      {pendingSiblingPrompt && onAuthorizeSibling && onDismissSibling && (
        <SiblingCablePromptBanner
          locale={locale}
          deviceName={pendingSiblingPrompt.displayName}
          siblingMode={pendingSiblingPrompt.siblingMode}
          siblingPid={pendingSiblingPrompt.siblingPid}
          onAuthorize={onAuthorizeSibling}
          onDismiss={onDismissSibling}
        />
      )}

      {activeNav === "settings" ? (
        <SettingsWorkspace
          locale={locale}
          theme={theme}
          accent={accent}
          activeScenePreset={activeScenePreset}
          streamingPolicy={streamingPolicy}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
          onApplyScenePreset={onApplyScenePreset}
          onStreamingPolicyChange={onStreamingPolicyChange}
          onOpenDrawer={onOpenDrawer}
        />
      ) : activeNav === "controllerPreview" ? (
        <DualSensePreviewPanel locale={locale} onBackToDevices={() => onSelectNav?.("overview")} />
      ) : lockedModule ? (
        <LockedModulePreviewCard
          locale={locale}
          moduleId={lockedModule}
          onBackToDevices={() => onSelectNav?.("overview")}
        />
      ) : (
        <section aria-label={translate(locale, "web.bentoTitle")} className="space-y-8 py-2">
          <div className="webgg-ov-grid">
            <div className="space-y-6 min-w-0">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted">
                    {translate(locale, "web.bentoTitle")}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                    {locale === "tr" ? "Cihazların" : "Your Devices"}
                  </h2>
                </div>
                {onApplyScenePreset && (
                  <div className="w-full lg:w-auto">
                    <ScenePresetsBar
                      locale={locale}
                      activePreset={activeScenePreset}
                      streamingPolicy={streamingPolicy}
                      onApplyScenePreset={onApplyScenePreset}
                      onStreamingPolicyChange={onStreamingPolicyChange}
                    />
                  </div>
                )}
              </div>

              {devices.length === 0 ? (
                <Card className="p-6">
                  <Card.Content>
                    <p className="text-sm text-muted">{translate(locale, "web.bentoEmpty")}</p>
                  </Card.Content>
                </Card>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
                  {devices.map((dev) => {
                    const novaHeadsetOff =
                      dev.family === "headset-nova-pro" &&
                      dev.sleeping &&
                      (dev.batteryPercent === null || dev.batteryPercent === 0);
                    const lowBat =
                      !novaHeadsetOff &&
                      dev.batteryPercent !== null &&
                      dev.batteryPercent < 15 &&
                      !dev.isCharging;
                    const category = resolveDeviceCategory(dev.family, dev.category);
                    const catLabel = deviceCategoryLabel(locale, category);
                    return (
                      <article key={dev.logicalId} className="webgg-ov-card">
                        <div className="webgg-ov-media">
                          <DeviceProductImage
                            family={dev.family}
                            category={category}
                            imagePath={dev.imagePath}
                            displayName={dev.displayName}
                            sizeClass="h-44 w-full"
                            variant="floating"
                          />
                        </div>

                        <div className="webgg-ov-dock space-y-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <DeviceCategoryIcon category={category} className="h-3.5 w-3.5" />
                                <span>{catLabel}</span>
                              </span>
                              {dev.firmware && (
                                <span className="font-mono tabular-nums opacity-80">
                                  FW {dev.firmware}
                                </span>
                              )}
                            </div>

                            <h3 className="text-[15px] font-semibold tracking-tight leading-snug">
                              {dev.displayName}
                            </h3>
                          </div>

                          <div className="space-y-2">
                            {dev.batteryPercent !== null && !novaHeadsetOff ? (
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-1 rounded-full bg-surface-tertiary overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      lowBat ? "bg-danger" : "bg-success"
                                    }`}
                                    style={{
                                      width: `${Math.min(100, Math.max(0, dev.batteryPercent))}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-mono font-medium tabular-nums text-muted">
                                  %{dev.batteryPercent}
                                  {dev.isCharging ? " ⚡" : ""}
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between text-xs text-muted">
                                <span>
                                  {novaHeadsetOff
                                    ? locale === "tr"
                                      ? "Kulaklık Kapalı"
                                      : "Headset Off"
                                    : dev.isCharging
                                      ? `${translate(locale, "web.chargingLabel")} ⚡`
                                      : "HID OK"}
                                </span>
                              </div>
                            )}

                            {(dev.dirtyRam ||
                              dev.sleeping ||
                              (dev.requiresFirstWriteConfirm && !dev.firstWriteConfirmed) ||
                              dev.requiresFirstWriteConfirm === false ||
                              dev.isWave3ReadOnly) && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                                {dev.dirtyRam && <StatusPill tone="warn">RAM Unsaved</StatusPill>}
                                {dev.sleeping && (
                                  <StatusPill tone="warn">
                                    {translate(locale, "web.sleepQueueBadge", {
                                      count: dev.queuedCount,
                                    })}
                                  </StatusPill>
                                )}
                                {dev.requiresFirstWriteConfirm && !dev.firstWriteConfirmed && (
                                  <span>{translate(locale, "web.localShadowBadge")}</span>
                                )}
                                {dev.requiresFirstWriteConfirm === false && (
                                  <span className="text-success">
                                    {translate(locale, "web.hardwareReadBadge")}
                                  </span>
                                )}
                                {dev.isWave3ReadOnly && (
                                  <StatusPill tone="warn">
                                    {translate(locale, "web.wave3PreviewBadge")}
                                  </StatusPill>
                                )}
                              </div>
                            )}
                          </div>

                          {lowBat && (
                            <Alert status="danger" className="text-xs">
                              <Alert.Indicator />
                              <Alert.Content>
                                <Alert.Description className="text-xs">
                                  {translate(locale, "web.lowBatteryAlert")}
                                </Alert.Description>
                              </Alert.Content>
                            </Alert>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-separator">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <TransportSwitchPill
                                locale={locale}
                                activeMode={dev.activeMode}
                                availableModes={dev.availableModes}
                                ungrantedSiblingMode={dev.ungrantedSiblingMode}
                                siblingAriaLabel={
                                  dev.ungrantedSiblingMode
                                    ? `${translate(
                                        locale,
                                        dev.ungrantedSiblingMode === "wired"
                                          ? "web.pairSiblingWired"
                                          : "web.pairSiblingWireless",
                                      )} — ${dev.displayName}`
                                    : undefined
                                }
                                onSelectMode={(mode) => onSelectTransportMode(dev.logicalId, mode)}
                                onPairSibling={
                                  dev.ungrantedSiblingMode && onPairSibling
                                    ? () => onPairSibling(dev.logicalId)
                                    : undefined
                                }
                              />
                              {dev.sleeping && dev.queuedCount > 0 && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onPress={() => onFlushQueue(dev.logicalId)}
                                >
                                  {translate(locale, "web.flushQueue")}
                                </Button>
                              )}
                            </div>

                            <Button
                              size="sm"
                              variant="secondary"
                              className="shrink-0 font-medium px-3.5"
                              aria-label={`${dev.displayName} — ${translate(locale, "web.openFocus")}`}
                              onPress={() => onOpenFocus(dev.logicalId)}
                            >
                              {translate(locale, "web.openFocus")}
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  {PLANNED_MULTI_VENDOR_DEVICES.map((item) => (
                    <article key={item.id} className="webgg-ov-card opacity-85">
                      <div className="webgg-ov-media">
                        <svg
                          viewBox="0 0 200 140"
                          className="h-32 w-40 opacity-60"
                          aria-hidden="true"
                        >
                          <path
                            d="M58 40c-22 0-34 18-38 44-4 26 6 44 22 44 12 0 18-10 30-18h56c12 8 18 18 30 18 16 0 26-18 22-44-4-26-16-44-38-44-8 0-12 4-18 8H76c-6-4-10-8-18-8z"
                            fill="currentColor"
                            fillOpacity="0.06"
                            stroke="currentColor"
                            strokeOpacity="0.45"
                            strokeWidth="2"
                          />
                          <circle
                            cx="70"
                            cy="76"
                            r="12"
                            fill="none"
                            stroke="currentColor"
                            strokeOpacity="0.4"
                            strokeWidth="2"
                          />
                          <circle
                            cx="130"
                            cy="76"
                            r="12"
                            fill="none"
                            stroke="currentColor"
                            strokeOpacity="0.4"
                            strokeWidth="2"
                          />
                          <path
                            d="M152 56h.01M162 66h.01M142 66h.01M152 76h.01"
                            stroke="currentColor"
                            strokeOpacity="0.55"
                            strokeWidth="7"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>

                      <div className="webgg-ov-dock space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{locale === "tr" ? "Kontrolcü" : "Controller"}</span>
                            </span>
                            <span>{locale === "tr" ? "Yakında" : "Soon"}</span>
                          </div>

                          <h3 className="text-[15px] font-semibold tracking-tight leading-snug">
                            {item.displayName}
                          </h3>
                        </div>

                        {onSelectNav && (
                          <div className="flex justify-end pt-2 border-t border-separator">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="font-medium px-3"
                              aria-label={`${item.displayName} — ${
                                locale === "tr" ? "Önizle" : "Preview"
                              }`}
                              onPress={() => onSelectNav("controllerPreview")}
                            >
                              {locale === "tr" ? "Önizle" : "Preview"}
                            </Button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-border text-xs">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                  <span>{locale === "tr" ? "Güvenlik Durumu" : "Security Status"}</span>
                </div>
                <ul className="space-y-1.5 text-muted">
                  <li className="flex items-center gap-2">
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-success shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {locale === "tr"
                        ? "Firmware tüm cihazlarda salt okunur"
                        : "Firmware strictly read-only across all PIDs"}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-success shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {locale === "tr"
                        ? "Bootloader & fabrika sıfırlama engelli"
                        : "Bootloader & factory reset opcodes blocked"}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-success shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {locale === "tr"
                        ? "Profil yazımı öncesi yedek & CRC-32"
                        : "Backup + CRC-32 validation before commits"}
                    </span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <Lock className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>
                    {locale === "tr" ? "Kilitli Modüller · Masaüstü" : "Locked Modules · Desktop"}
                  </span>
                </div>
                <div className="space-y-1.5 text-muted">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">Moments</span>
                    <span>{locale === "tr" ? "Video klip ve yakalama" : "Gameplay clipping"}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">3D Aim Trainer</span>
                    <span>{locale === "tr" ? "Nişan antrenmanı" : "Aim training"}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <Gamepad2 className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>
                    {locale === "tr" ? "Sony · Yol Haritası" : "Sony PlayStation Roadmap"}
                  </span>
                </div>
                <p className="text-muted">
                  {locale === "tr"
                    ? "PlayStation DualSense kontrolcü ekranları önizlemeye hazır."
                    : "PlayStation DualSense interactive screens ready for preview."}
                </p>
                {onSelectNav && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="px-0 text-accent font-medium"
                    onPress={() => onSelectNav("controllerPreview")}
                  >
                    {locale === "tr" ? "Kontrolcü Ekranlarını Önizle" : "Preview Controller UI"}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {onApplyScenePreset && (
            <section
              className="webgg-dock-bar"
              aria-label={locale === "tr" ? "Canlı Profil Şeridi" : "Live Profile Strip"}
            >
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
                <span className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
                <span>{locale === "tr" ? "CANLI PROFİL" : "LIVE PROFILE"}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "fps", cls: "webgg-cover-fps", labelTr: "FPS Arena" },
                    { id: "productivity", cls: "webgg-cover-work", labelTr: "Çalışma Masası" },
                    { id: "silent", cls: "webgg-cover-silent", labelTr: "Gece Modu" },
                  ] as const
                ).map((tile) => {
                  const selected = activeScenePreset === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      aria-label={`${locale === "tr" ? "Hızlı Sahne" : "Quick Scene"}: ${tile.labelTr}`}
                      aria-pressed={selected}
                      onClick={() => onApplyScenePreset(tile.id)}
                      className={`h-9 w-9 rounded-lg border cursor-pointer ${tile.cls} ${
                        selected ? "ring-2 ring-success border-white" : "border-white/25"
                      }`}
                    />
                  );
                })}
              </div>
            </section>
          )}
        </section>
      )}
    </CockpitShell>
  );
}

export function DeviceFocusLayout({
  locale,
  theme,
  accent,
  device,
  allDevices,
  activeNav = "devices",
  dirtyRam,
  activeSlot,
  canUndo = false,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onBackToBento,
  onSelectTransportMode,
  onPairSibling,
  onOpenDrawer,
  onUndo,
  onRevertRam,
  onCommitFlash,
  onFlushQueue,
  onSelectNav,
  onSelectDevice,
  children,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly device: BentoDeviceCardItem;
  readonly allDevices?: readonly BentoDeviceCardItem[] | undefined;
  readonly activeNav?: CockpitNavSection | undefined;
  readonly dirtyRam: boolean;
  readonly activeSlot: number;
  readonly canUndo?: boolean | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onBackToBento: () => void;
  readonly onSelectTransportMode: (mode: ConnectionMode) => void;
  readonly onPairSibling?: (() => void) | undefined;
  readonly onOpenDrawer: () => void;
  readonly onUndo?: (() => void) | undefined;
  readonly onRevertRam: () => void;
  readonly onCommitFlash: () => void;
  readonly onFlushQueue: () => void;
  readonly onSelectNav?: ((section: CockpitNavSection) => void) | undefined;
  readonly onSelectDevice?: ((logicalId: string) => void) | undefined;
  readonly children: ReactNode;
}) {
  const sidebarDevices = allDevices ?? [device];
  const category = resolveDeviceCategory(device.family, device.category);
  const lockedModule =
    activeNav === "sonar" || activeNav === "moments" || activeNav === "aimTools" ? activeNav : null;

  const topBar = (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="sm" variant="secondary" onPress={onBackToBento}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {translate(locale, "web.navAllDevices")}
        </Button>

        <Chip size="sm" variant="secondary" color="default">
          <DeviceCategoryIcon category={category} className="h-3 w-3" />
          <Chip.Label>{deviceCategoryLabel(locale, category)}</Chip.Label>
        </Chip>

        <h1 className="text-base font-bold tracking-tight">{device.displayName}</h1>

        <TransportSwitchPill
          locale={locale}
          activeMode={device.activeMode}
          availableModes={device.availableModes}
          ungrantedSiblingMode={device.ungrantedSiblingMode}
          siblingAriaLabel={
            device.ungrantedSiblingMode
              ? `${device.displayName} — ${translate(
                  locale,
                  device.ungrantedSiblingMode === "wired"
                    ? "web.pairSiblingWired"
                    : "web.pairSiblingWireless",
                )}`
              : undefined
          }
          onSelectMode={onSelectTransportMode}
          onPairSibling={device.ungrantedSiblingMode ? onPairSibling : undefined}
        />

        {device.firmware && (
          <Chip size="sm" variant="tertiary" color="default">
            <Chip.Label className="font-mono tabular-nums">FW {device.firmware}</Chip.Label>
          </Chip>
        )}

        {(device.batteryPercent !== null || device.isCharging) && (
          <StatusPill
            tone={
              device.batteryPercent !== null && device.batteryPercent < 15 && !device.isCharging
                ? "danger"
                : "ok"
            }
          >
            {device.batteryPercent !== null
              ? `%${device.batteryPercent}${device.isCharging ? " ⚡" : ""}`
              : `${translate(locale, "web.chargingLabel")} ⚡`}
          </StatusPill>
        )}

        {device.sleeping && (
          <div className="flex items-center gap-1.5">
            <StatusPill tone="warn">
              {translate(locale, "web.sleepQueueBadge", { count: device.queuedCount })}
            </StatusPill>
            {device.queuedCount > 0 && (
              <Button size="sm" variant="secondary" onPress={onFlushQueue}>
                {translate(locale, "web.flushQueue")}
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onPress={onOpenDrawer}>
          {translate(locale, "web.drawerToggle")}
        </Button>
        <ThemeAndLocaleToolbar
          locale={locale}
          theme={theme}
          accent={accent}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
        />
      </div>
    </>
  );

  return (
    <CockpitShell
      locale={locale}
      devices={sidebarDevices}
      activeNav={activeNav}
      focusedLogicalId={device.logicalId}
      onSelectNav={
        onSelectNav ??
        ((sec) => {
          if (sec === "overview") onBackToBento();
        })
      }
      onSelectDevice={onSelectDevice ?? (() => undefined)}
      topBar={topBar}
    >
      {pendingSiblingPrompt && onAuthorizeSibling && onDismissSibling && (
        <SiblingCablePromptBanner
          locale={locale}
          deviceName={pendingSiblingPrompt.displayName}
          siblingMode={pendingSiblingPrompt.siblingMode}
          siblingPid={pendingSiblingPrompt.siblingPid}
          onAuthorize={onAuthorizeSibling}
          onDismiss={onDismissSibling}
        />
      )}

      {activeNav === "settings" ? (
        <SettingsWorkspace
          locale={locale}
          theme={theme}
          accent={accent}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
          onOpenDrawer={onOpenDrawer}
        />
      ) : activeNav === "controllerPreview" ? (
        <DualSensePreviewPanel locale={locale} onBackToDevices={() => onSelectNav?.("devices")} />
      ) : lockedModule ? (
        <LockedModulePreviewCard
          locale={locale}
          moduleId={lockedModule}
          onBackToDevices={() => onSelectNav?.("devices")}
        />
      ) : (
        <div className="space-y-4">
          {device.family === "keyboard-apex-pro-gen3" && (
            <RamDirtyBanner
              locale={locale}
              dirty={dirtyRam}
              activeSlot={activeSlot}
              canUndo={canUndo}
              variant="C"
              onUndo={onUndo}
              onRevert={onRevertRam}
              onCommitFlash={onCommitFlash}
            />
          )}
          {children}
        </div>
      )}
    </CockpitShell>
  );
}

export function AuditDiffUndoDrawer({
  locale,
  open,
  canUndo,
  timeline,
  auditLogs,
  exportedJson,
  schemaDiff,
  onClose,
  onUndo,
  onExportJson,
  onParseIncomingJson,
  onApplyDiffToRam,
}: {
  readonly locale: Locale;
  readonly open: boolean;
  readonly canUndo: boolean;
  readonly timeline: readonly TimelineUndoEntry<unknown>[];
  readonly auditLogs: readonly AuditLogRecord[];
  readonly exportedJson: string | null;
  readonly schemaDiff: Schema19VisualDiff | null;
  readonly onClose: () => void;
  readonly onUndo: () => void;
  readonly onExportJson: () => void;
  readonly onParseIncomingJson: (raw: string) => void;
  readonly onApplyDiffToRam: () => void;
}) {
  const [incomingText, setIncomingText] = useState("");

  return (
    <Drawer>
      <Drawer.Backdrop
        isOpen={open}
        onOpenChange={(isOpen) => {
          if (!isOpen) onClose();
        }}
      >
        <Drawer.Content placement="right">
          <Drawer.Dialog
            aria-label={translate(locale, "web.drawerTitle")}
            className="w-full max-w-lg"
          >
            <Drawer.CloseTrigger />
            <Drawer.Header className="flex flex-row items-center justify-between gap-2">
              <Drawer.Heading>{translate(locale, "web.drawerTitle")}</Drawer.Heading>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" isDisabled={!canUndo} onPress={onUndo}>
                  {translate(locale, "web.undoStep")} ({timeline.length})
                </Button>
                <Button size="sm" variant="tertiary" onPress={onClose}>
                  {translate(locale, "web.cablePromptDismiss")}
                </Button>
              </div>
            </Drawer.Header>

            <Drawer.Body className="space-y-4">
              <Surface variant="secondary" className="rounded-2xl p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button size="sm" variant="secondary" onPress={onExportJson}>
                    {translate(locale, "web.exportJson")}
                  </Button>
                  {exportedJson && (
                    <Button
                      size="sm"
                      variant="tertiary"
                      onPress={() => setIncomingText(exportedJson)}
                    >
                      {locale === "tr" ? "Mevcut Dışa Aktarılanı Yükle" : "Load Current Export"}
                    </Button>
                  )}
                </div>
                {exportedJson && (
                  <pre className="p-2.5 rounded-xl bg-background border border-border overflow-x-auto max-h-40 font-mono text-[11px]">
                    {exportedJson}
                  </pre>
                )}
              </Surface>

              <Surface variant="secondary" className="rounded-2xl p-3 space-y-2 text-xs">
                <Label className="font-semibold text-xs">
                  {locale === "tr" ? "JSON Yedek İçe Aktar / Diff" : "Import JSON Backup / Diff"}
                </Label>
                <TextArea
                  aria-label={
                    locale === "tr" ? "JSON Yedek İçe Aktar / Diff" : "Import JSON Backup / Diff"
                  }
                  fullWidth
                  rows={4}
                  placeholder={
                    locale === "tr"
                      ? "WebGGJsonBackupV1 JSON içeriğini yapıştırın..."
                      : "Paste WebGGJsonBackupV1 JSON..."
                  }
                  value={incomingText}
                  onChange={(e) => setIncomingText(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => onParseIncomingJson(incomingText)}
                  >
                    {translate(locale, "web.importDiffBtn")}
                  </Button>
                  {schemaDiff && (
                    <Button size="sm" variant="primary" onPress={onApplyDiffToRam}>
                      {translate(locale, "web.applyDiffRam")}
                    </Button>
                  )}
                </div>

                {schemaDiff && (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <div className="flex flex-wrap gap-1.5">
                      <StatusPill tone="local">
                        {locale === "tr" ? "Değişen Tuş:" : "Changed Keys:"}{" "}
                        {schemaDiff.keyChanges.length}
                      </StatusPill>
                      {schemaDiff.oledChangedBytes > 0 && (
                        <StatusPill tone="warn">
                          OLED Diff ({schemaDiff.oledChangedBytes}B)
                        </StatusPill>
                      )}
                      {(schemaDiff.rapidTapChanged || schemaDiff.protectionChanged) && (
                        <StatusPill tone="warn">RT / Protection Diff</StatusPill>
                      )}
                    </div>
                    <ul className="space-y-1 max-h-36 overflow-y-auto font-mono text-xs">
                      {schemaDiff.keyChanges.slice(0, 12).map((k) => (
                        <li key={k.physicalIndex}>
                          #{k.physicalIndex}: {(k.currentTenthsMm / 10).toFixed(1)}mm →{" "}
                          {(k.incomingTenthsMm / 10).toFixed(1)}mm
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Surface>

              <div className="space-y-2 text-xs">
                <h3 className="font-semibold">{translate(locale, "storage.auditHeading")}</h3>
                <div className="space-y-1.5">
                  {auditLogs.slice(0, 25).map((entry) => (
                    <Surface
                      key={entry.id ?? `${entry.timestampUtc}-${entry.category}`}
                      variant="secondary"
                      className="p-2.5 rounded-xl flex justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold">{entry.category}</span> —{" "}
                        {entry.summary}
                      </div>
                      <StatusPill tone={entry.severity === "error" ? "danger" : "neutral"}>
                        {entry.severity}
                      </StatusPill>
                    </Surface>
                  ))}
                </div>
              </div>
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
}
