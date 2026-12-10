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
  AudioWaveform,
  Crosshair,
  Film,
  Gamepad2,
  LayoutGrid,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Usb,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  DeviceCategoryIcon,
  DeviceProductImage,
  deviceCategoryLabel,
  RamDirtyBanner,
  resolveDeviceCategory,
  StatusPill,
  ThemeAndLocaleToolbar,
  TransportSwitchPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";

export type CockpitNavSection = "overview" | "devices" | "sonar" | "moments" | "aimTools";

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
        <Card.Header className="flex flex-row items-center justify-between gap-2">
          <Chip color="danger" variant="soft" size="sm">
            <Chip.Label>WebHID Required</Chip.Label>
          </Chip>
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
      ? "2.4 GHz Dongle Bağlı — Kablosuz Mod Mevcut"
      : "2.4 GHz Dongle Detected — Wireless Mode Available";
  const body = isWiredSibling
    ? translate(locale, "web.cablePromptBody")
    : locale === "tr"
      ? "Cihazınızın 2.4 GHz kablosuz bağlantısı için tarayıcı izni gerekiyor."
      : "Your device's 2.4 GHz wireless dongle requires a one-time browser authorization.";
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
        <p className="text-xs font-mono text-muted">
          {translate(locale, "web.troubleshootUsbHubCode10")}
        </p>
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
    <main className="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <Surface
            variant="secondary"
            className="h-10 w-10 rounded-xl border border-border flex items-center justify-center font-bold text-accent"
          >
            wG
          </Surface>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              {translate(locale, "web.brandTitle")}
            </h1>
            <p className="text-xs text-muted">{translate(locale, "web.brandSubtitle")}</p>
          </div>
        </div>
        <ThemeAndLocaleToolbar
          locale={locale}
          theme={theme}
          accent={accent}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
        />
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

      <Card className="p-2">
        <Card.Header className="flex flex-col items-start gap-2">
          <Chip size="sm" color="accent" variant="soft">
            <Chip.Label>Chromium WebHID · HeroUI v3</Chip.Label>
          </Chip>
          <h2 className="card__title text-2xl sm:text-3xl font-bold tracking-tight">
            {translate(locale, "web.onboardingTitle")}
          </h2>
          <Card.Description className="text-sm max-w-2xl">
            {translate(locale, "web.onboardingSubtitle")}
          </Card.Description>
        </Card.Header>

        <Card.Content className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" variant="primary" onPress={onConnectPrimary}>
              <Usb className="h-4 w-4" aria-hidden="true" />
              {translate(locale, "web.connectPrimary")}
            </Button>
            <Button size="lg" variant="secondary" onPress={onScanGranted}>
              {translate(locale, "web.scanGranted")}
            </Button>
            {onConnectAsync && (
              <Button size="md" variant="tertiary" onPress={onConnectAsync}>
                {translate(locale, "web.syncAsync")}
              </Button>
            )}
            {onConnectNovaSync && (
              <Button size="md" variant="tertiary" onPress={onConnectNovaSync}>
                {translate(locale, "web.syncNova")}
              </Button>
            )}
          </div>

          <Alert status="accent">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title className="text-xs font-bold">
                {translate(locale, "web.pickerHintTitle")}
              </Alert.Title>
              <Alert.Description className="text-xs">
                {translate(locale, "web.pickerHintBody")}
              </Alert.Description>
            </Alert.Content>
          </Alert>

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
  const [fromSens, setFromSens] = useState(0.35);
  const [fromYaw, setFromYaw] = useState(0.07);
  const [toYaw, setToYaw] = useState(0.022);
  const [dpi, setDpi] = useState(800);

  const conv = computeSensConversion({ fromSens, fromYaw, toYaw, dpi });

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

  return (
    <Card className="p-2" aria-label={title}>
      <Card.Header className="flex flex-row items-center justify-between gap-2">
        <div className="space-y-1">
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
          </div>
          <Card.Title className="text-base">{title}</Card.Title>
        </div>
        <Button size="sm" variant="secondary" onPress={onBackToDevices}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {locale === "tr" ? "Donanımlara Dön" : "Back to Hardware"}
        </Button>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <Surface variant="secondary" className="rounded-xl p-3 space-y-1">
                <div className="text-muted">Converted Sens</div>
                <div className="font-mono text-lg font-bold tabular-nums">{conv.convertedSens}</div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl p-3 space-y-1">
                <div className="text-muted">cm / 360°</div>
                <div className="font-mono text-lg font-bold tabular-nums">{conv.cmPer360} cm</div>
              </Surface>
              <Surface variant="secondary" className="rounded-xl p-3 space-y-1">
                <div className="text-muted">eDPI</div>
                <div className="font-mono text-lg font-bold tabular-nums">{conv.eDpi}</div>
              </Surface>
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
    <div className="min-h-dvh w-full flex flex-col lg:flex-row bg-background text-foreground">
      <aside
        aria-label={locale === "tr" ? "Donanım Gezinme Menüsü" : "Hardware Navigation"}
        className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-surface flex flex-col justify-between p-4 gap-4"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <div className="flex items-center gap-2.5 min-w-0">
              <Surface
                variant="secondary"
                className="h-8 w-8 rounded-lg border border-border flex items-center justify-center font-bold text-accent shrink-0"
              >
                wG
              </Surface>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">webGG</div>
                <div className="text-[11px] text-muted truncate">WebHID · HeroUI v3</div>
              </div>
            </div>
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label>{devices.length}</Chip.Label>
            </Chip>
          </div>

          <nav
            className="space-y-1.5"
            aria-label={locale === "tr" ? "Ana Modüller" : "Main Modules"}
          >
            <Button
              size="sm"
              fullWidth
              variant={activeNav === "overview" && !focusedLogicalId ? "primary" : "ghost"}
              className="justify-start"
              onPress={() => onSelectNav("overview")}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              {locale === "tr" ? "Genel Bakış" : "Overview"}
            </Button>

            <Button
              size="sm"
              fullWidth
              variant={activeNav === "devices" && !focusedLogicalId ? "primary" : "ghost"}
              className="justify-start"
              onPress={() => onSelectNav("devices")}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              {locale === "tr" ? "Cihaz Stüdyosu" : "Device Studio"}
            </Button>

            {devices.length > 0 && (
              <div className="pt-2 space-y-1">
                {devices.map((d) => {
                  const selected = focusedLogicalId === d.logicalId && activeNav === "devices";
                  const cat = resolveDeviceCategory(d.family, d.category);
                  return (
                    <Button
                      key={d.logicalId}
                      size="sm"
                      fullWidth
                      variant={selected ? "primary" : "ghost"}
                      className="justify-between"
                      onPress={() => onSelectDevice(d.logicalId)}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <DeviceCategoryIcon category={cat} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate text-xs">{d.displayName}</span>
                      </span>
                      <span className="text-[10px] font-mono opacity-75 shrink-0">
                        {d.sleeping
                          ? "ZZZ"
                          : d.batteryPercent !== null
                            ? `%${d.batteryPercent}`
                            : "HID"}
                      </span>
                    </Button>
                  );
                })}
              </div>
            )}

            <Separator className="my-3" />

            <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted">
              {locale === "tr" ? "Masaüstü Modülleri" : "Desktop Modules"}
            </div>

            <Button
              size="sm"
              fullWidth
              variant={activeNav === "sonar" ? "primary" : "ghost"}
              className="justify-between"
              onPress={() => onSelectNav("sonar")}
            >
              <span className="inline-flex items-center gap-2">
                <AudioWaveform className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sonar</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                <Lock className="h-3 w-3" aria-hidden="true" />
                {locale === "tr" ? "Kilitli" : "Locked"}
              </span>
            </Button>

            <Button
              size="sm"
              fullWidth
              variant={activeNav === "moments" ? "primary" : "ghost"}
              className="justify-between"
              onPress={() => onSelectNav("moments")}
            >
              <span className="inline-flex items-center gap-2">
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Moments</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                <Lock className="h-3 w-3" aria-hidden="true" />
                {locale === "tr" ? "Kilitli" : "Locked"}
              </span>
            </Button>

            <Button
              size="sm"
              fullWidth
              variant={activeNav === "aimTools" ? "primary" : "ghost"}
              className="justify-between"
              onPress={() => onSelectNav("aimTools")}
            >
              <span className="inline-flex items-center gap-2">
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Aim Tools</span>
              </span>
              <span className="text-[10px] text-muted">{locale === "tr" ? "Araç" : "Tool"}</span>
            </Button>
          </nav>
        </div>

        <div className="pt-3 border-t border-border text-[11px] font-mono text-muted flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            {locale === "tr" ? "Yerel WebHID" : "Local WebHID"}
          </span>
          <span>ONLINE</span>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="border-b border-border bg-surface px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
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

      {lockedModule ? (
        <LockedModulePreviewCard
          locale={locale}
          moduleId={lockedModule}
          onBackToDevices={() => onSelectNav?.("overview")}
        />
      ) : (
        <section aria-label={translate(locale, "web.bentoTitle")} className="space-y-5">
          {devices.length === 0 ? (
            <Card className="p-4">
              <Card.Content>
                <p className="text-sm text-muted">{translate(locale, "web.bentoEmpty")}</p>
              </Card.Content>
            </Card>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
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
                  <Card key={dev.logicalId} className="p-1">
                    <Card.Content className="flex flex-col justify-between gap-4 h-full">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-2.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip size="sm" variant="secondary" color="default">
                              <DeviceCategoryIcon category={category} className="h-3 w-3" />
                              <Chip.Label>{catLabel}</Chip.Label>
                            </Chip>
                            {dev.firmware && (
                              <Chip size="sm" variant="tertiary" color="default">
                                <Chip.Label className="font-mono tabular-nums">
                                  FW {dev.firmware}
                                </Chip.Label>
                              </Chip>
                            )}
                          </div>

                          <h2 className="text-base sm:text-lg font-bold tracking-tight">
                            {dev.displayName}
                          </h2>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {dev.family === "headset-nova-pro" &&
                            dev.sleeping &&
                            (dev.batteryPercent === null || dev.batteryPercent === 0) ? (
                              <StatusPill tone="warn">
                                {locale === "tr" ? "Kulaklık Kapalı" : "Headset Off"}
                              </StatusPill>
                            ) : dev.batteryPercent !== null ? (
                              <StatusPill tone={lowBat ? "danger" : "ok"}>
                                %{dev.batteryPercent}
                                {dev.isCharging ? " ⚡" : ""}
                              </StatusPill>
                            ) : dev.isCharging ? (
                              <StatusPill tone="ok">
                                {translate(locale, "web.chargingLabel")} ⚡
                              </StatusPill>
                            ) : (
                              <StatusPill tone="neutral">HID OK</StatusPill>
                            )}

                            {dev.dirtyRam && <StatusPill tone="warn">RAM Unsaved</StatusPill>}
                            {dev.sleeping && (
                              <StatusPill tone="warn">
                                {translate(locale, "web.sleepQueueBadge", {
                                  count: dev.queuedCount,
                                })}
                              </StatusPill>
                            )}
                            {dev.requiresFirstWriteConfirm && !dev.firstWriteConfirmed && (
                              <StatusPill tone="local">
                                {translate(locale, "web.localShadowBadge")}
                              </StatusPill>
                            )}
                            {dev.requiresFirstWriteConfirm === false && (
                              <StatusPill tone="ok">
                                {translate(locale, "web.hardwareReadBadge")}
                              </StatusPill>
                            )}
                            {dev.isWave3ReadOnly && (
                              <StatusPill tone="warn">
                                {translate(locale, "web.wave3PreviewBadge")}
                              </StatusPill>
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
                        </div>

                        <DeviceProductImage
                          family={dev.family}
                          category={category}
                          imagePath={dev.imagePath}
                          displayName={dev.displayName}
                          sizeClass="h-28 w-28 sm:h-32 sm:w-32"
                        />
                      </div>

                      <Separator />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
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
                          variant="primary"
                          aria-label={`${dev.displayName} — ${translate(locale, "web.openFocus")}`}
                          onPress={() => onOpenFocus(dev.logicalId)}
                        >
                          {translate(locale, "web.openFocus")}
                        </Button>
                      </div>
                    </Card.Content>
                  </Card>
                );
              })}
            </div>
          )}

          {onApplyScenePreset && (
            <ScenePresetsBar
              locale={locale}
              activePreset={activeScenePreset}
              streamingPolicy={streamingPolicy}
              onApplyScenePreset={onApplyScenePreset}
              onStreamingPolicyChange={onStreamingPolicyChange}
            />
          )}

          <Surface
            variant="secondary"
            className="rounded-2xl border border-border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Gamepad2 className="h-4 w-4 text-accent" aria-hidden="true" />
              <span className="font-semibold">
                {locale === "tr"
                  ? "Çoklu Marka Yol Haritası (Sony PlayStation):"
                  : "Multi-Vendor Roadmap (Sony PlayStation):"}
              </span>
              {PLANNED_MULTI_VENDOR_DEVICES.map((item) => (
                <Chip key={item.id} size="sm" variant="tertiary" color="default">
                  <Chip.Label>
                    {item.displayName} (0x
                    {item.productId.toString(16).toUpperCase().padStart(4, "0")})
                  </Chip.Label>
                </Chip>
              ))}
            </div>
            <Chip size="sm" variant="soft" color="accent">
              <Chip.Label>{locale === "tr" ? "Mimari Hazır" : "Catalog Ready"}</Chip.Label>
            </Chip>
          </Surface>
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

      {lockedModule ? (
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
