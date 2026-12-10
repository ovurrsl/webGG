import {
  type AuditLogRecord,
  type ConnectionMode,
  type DeviceFamilyId,
  isLowBatteryWarning,
  type Locale,
  type Schema19VisualDiff,
  type TimelineUndoEntry,
  translate,
} from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import { type ReactNode, useState } from "react";
import { Button } from "../components/ui/button.js";
import {
  type CockpitNavSection,
  CockpitSidebar,
  DeviceHeroThumb,
  LockedModulePreviewCard,
} from "../components/ui/dfux-primitives.js";
import { Separator } from "../components/ui/separator.js";
import {
  GlassCard,
  RamDirtyBanner,
  StatusPill,
  ThemeAndLocaleToolbar,
  TransportSwitchPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";
import {
  type ApexStudioState,
  HardwareStudio3DCanvas,
  type MouseStudioState,
  type NovaProStudioState,
  type QckPrismStudioState,
  type StudioCameraPreset,
  type StudioDeskDeviceItem,
  type StudioQualityTier,
} from "../studio3d/index.js";

export function UnsupportedBrowserView({
  locale,
  onLocaleChange,
}: {
  readonly locale: Locale;
  readonly onLocaleChange: (next: Locale) => void;
}) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <GlassCard className="max-w-xl w-full space-y-4">
        <div className="flex items-center justify-between gap-2">
          <StatusPill tone="danger">WebHID Required</StatusPill>
          <div className="flex gap-1">
            <Button
              size="sm"
              className="px-2.5 py-1"
              data-active={locale === "tr" ? "true" : "false"}
              onClick={() => onLocaleChange("tr")}
            >
              TR
            </Button>
            <Button
              size="sm"
              className="px-2.5 py-1"
              data-active={locale === "en" ? "true" : "false"}
              onClick={() => onLocaleChange("en")}
            >
              EN
            </Button>
          </div>
        </div>
        <h1 className="text-xl font-bold">{translate(locale, "unsupported.title")}</h1>
        <p className="text-sm webgg-muted">{translate(locale, "unsupported.body")}</p>
        <p className="text-xs font-semibold">{translate(locale, "unsupported.note")}</p>
      </GlassCard>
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
      : "Browser permission is needed to connect to your device's 2.4 GHz dongle.";
  const actionLabel = isWiredSibling
    ? translate(locale, "web.cablePromptAction")
    : locale === "tr"
      ? "2.4 GHz Dongle Bağla"
      : "Connect 2.4 GHz Dongle";

  return (
    <section
      aria-label={title}
      className="webgg-glass-card webgg-cable-banner px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="space-y-0.5 text-left max-w-3xl">
        <div className="flex flex-wrap items-center gap-2 font-semibold">
          <span>{title}</span>
          <StatusPill tone="local">
            {deviceName} · {pidHex}
          </StatusPill>
        </div>
        <p className="webgg-muted">{body}</p>
        <p className="webgg-muted">{translate(locale, "web.troubleshootUsbHubCode10")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="default"
          className="px-3.5 py-1.5"
          data-variant="primary"
          onClick={onAuthorize}
        >
          {actionLabel}
        </Button>
        <Button size="default" className="px-3 py-1.5" onClick={onDismiss}>
          {translate(locale, "web.cablePromptDismiss")}
        </Button>
      </div>
    </section>
  );
}

export interface PendingSiblingBannerPayload {
  readonly displayName: string;
  readonly siblingMode: ConnectionMode;
  readonly siblingPid: number;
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
    <div className="p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
      <header className="webgg-glass-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-sm">{translate(locale, "web.brandTitle")}</div>
          <div className="text-xs webgg-muted">{translate(locale, "web.brandSubtitle")}</div>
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

      {pendingSiblingPrompt && (
        <SiblingCablePromptBanner
          locale={locale}
          deviceName={pendingSiblingPrompt.displayName}
          siblingMode={pendingSiblingPrompt.siblingMode}
          siblingPid={pendingSiblingPrompt.siblingPid}
          onAuthorize={onAuthorizeSibling ?? (() => undefined)}
          onDismiss={onDismissSibling ?? (() => undefined)}
        />
      )}

      <GlassCard className="max-w-3xl mx-auto p-6 sm:p-10 space-y-6 text-center">
        <div className="flex flex-wrap justify-center gap-2">
          <StatusPill tone="ok">Apex Pro TKL Gen 3 (ISO UK)</StatusPill>
          <StatusPill tone="local">Aerox 3 Gen 2</StatusPill>
          <StatusPill tone="neutral">Aerox 5</StatusPill>
          <StatusPill tone="neutral">Arctis Nova Pro</StatusPill>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {translate(locale, "web.onboardingTitle")}
          </h1>
          <p className="text-sm webgg-muted max-w-xl mx-auto">
            {translate(locale, "web.onboardingSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            size="lg"
            className="px-5 py-2.5 text-sm"
            data-variant="primary"
            onClick={onConnectPrimary}
          >
            {translate(locale, "web.connectPrimary")}
          </Button>
          <Button size="default" className="px-4 py-2.5" onClick={onScanGranted}>
            {translate(locale, "web.scanGranted")}
          </Button>
          {onConnectAsync && (
            <Button size="default" className="px-3.5 py-2.5" onClick={onConnectAsync}>
              {translate(locale, "web.syncAsync")}
            </Button>
          )}
          {onConnectNovaSync && (
            <Button size="default" className="px-3.5 py-2.5" onClick={onConnectNovaSync}>
              {translate(locale, "web.syncNova")}
            </Button>
          )}
        </div>

        <div className="text-left p-4 rounded-xl border border-current/15 space-y-1 text-xs">
          <div className="font-bold">{translate(locale, "web.pickerHintTitle")}</div>
          <p className="webgg-muted">{translate(locale, "web.pickerHintBody")}</p>
        </div>

        <details className="text-left p-4 rounded-xl border border-current/15 text-xs space-y-2">
          <summary className="font-bold cursor-pointer">
            {translate(locale, "web.troubleshootSummary")}
          </summary>
          <p className="webgg-muted pt-2">{translate(locale, "ggWarning.body")}</p>
          <p className="webgg-muted">{translate(locale, "web.troubleshootUsbHubCode10")}</p>
          <pre className="p-2.5 rounded-lg border border-current/15 font-mono overflow-x-auto text-xs">
            {translate(locale, "web.troubleshootLinux")}
          </pre>
        </details>
      </GlassCard>
    </div>
  );
}

export interface BentoDeviceCardItem {
  readonly logicalId: string;
  readonly displayName: string;
  readonly family: DeviceFamilyId | null;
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

const QUALITY_TIERS: readonly StudioQualityTier[] = ["ultra", "balanced", "eco"];

function isWave3Device(dev: Pick<BentoDeviceCardItem, "family" | "isWave3ReadOnly">): boolean {
  return Boolean(dev.isWave3ReadOnly) || dev.family === "audio-arena-9";
}

function toStudioDeskDevice(dev: BentoDeviceCardItem): StudioDeskDeviceItem {
  return {
    logicalId: dev.logicalId,
    displayName: dev.displayName,
    family: dev.family,
    activeMode: dev.activeMode,
    batteryPercent: dev.batteryPercent,
    isCharging: dev.isCharging,
    sleeping: dev.sleeping,
    isWave3ReadOnly: isWave3Device(dev),
  };
}

function buildSiblingAriaLabel(locale: Locale, dev: BentoDeviceCardItem): string | undefined {
  if (!dev.ungrantedSiblingMode) return undefined;
  const pairText =
    dev.ungrantedSiblingMode === "wired"
      ? translate(locale, "web.pairSiblingWired")
      : translate(locale, "web.pairSiblingWireless");
  return `${pairText} — ${dev.displayName}`;
}

function qualityLabel(locale: Locale, tier: StudioQualityTier): string {
  switch (tier) {
    case "ultra":
      return translate(locale, "web.qualityUltra");
    case "balanced":
      return translate(locale, "web.qualityBalanced");
    case "eco":
      return translate(locale, "web.qualityEco");
  }
}

function presetLabel(locale: Locale, preset: StudioCameraPreset): string {
  switch (preset) {
    case "overview":
      return translate(locale, "web.presetOverview");
    case "xray":
      return translate(locale, "web.presetXray");
    case "oled":
      return translate(locale, "web.presetOled");
    case "underside":
      return translate(locale, "web.presetUnderside");
  }
}

function getAvailableCameraPresets(family: DeviceFamilyId | null): readonly StudioCameraPreset[] {
  const presets: StudioCameraPreset[] = ["overview"];
  if (family !== "audio-arena-9" && family !== "mousemat-qck-prism") {
    presets.push("xray");
  }
  if (family === "keyboard-apex-pro-gen3" || family === "headset-nova-pro") {
    presets.push("oled");
  }
  if (family === "mouse-aerox3-gen2" || family === "mouse-aerox5-wireless") {
    presets.push("underside");
  }
  return presets;
}

function OverviewModeSwitcher({
  locale,
  overviewMode,
  onChange,
}: {
  readonly locale: Locale;
  readonly overviewMode: "desk" | "bento";
  readonly onChange: (mode: "desk" | "bento") => void;
}) {
  return (
    <fieldset
      className="inline-flex items-center gap-1 border-0 p-0 m-0"
      aria-label={locale === "tr" ? "Görünüm Modu" : "View Mode"}
    >
      <Button
        size="sm"
        className="px-2.5 py-1.5"
        data-active={overviewMode === "desk" ? "true" : "false"}
        onClick={() => onChange("desk")}
      >
        {translate(locale, "web.viewDesk3d")}
      </Button>
      <Button
        size="sm"
        className="px-2.5 py-1.5"
        data-active={overviewMode === "bento" ? "true" : "false"}
        onClick={() => onChange("bento")}
      >
        {translate(locale, "web.viewBento")}
      </Button>
    </fieldset>
  );
}

function StudioQualityPills({
  locale,
  quality,
  onChange,
}: {
  readonly locale: Locale;
  readonly quality: StudioQualityTier;
  readonly onChange: (quality: StudioQualityTier) => void;
}) {
  return (
    <fieldset
      className="inline-flex items-center gap-1 border-0 p-0 m-0"
      aria-label={locale === "tr" ? "3B Kalite" : "3D Quality"}
    >
      {QUALITY_TIERS.map((tier) => (
        <Button
          key={tier}
          size="xs"
          className="px-2 py-1"
          data-active={quality === tier ? "true" : "false"}
          onClick={() => onChange(tier)}
        >
          {qualityLabel(locale, tier)}
        </Button>
      ))}
    </fieldset>
  );
}

function DeviceStatusAndBatteryBlock({
  locale,
  dev,
}: {
  readonly locale: Locale;
  readonly dev: BentoDeviceCardItem;
}) {
  const lowBat = isLowBatteryWarning(dev.batteryPercent, dev.isCharging);
  const wave3 = isWave3Device(dev);

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">{dev.displayName}</h2>
          {dev.firmware && <div className="text-xs webgg-muted font-mono">FW {dev.firmware}</div>}
        </div>
        {dev.sleeping ? (
          <StatusPill tone="warn">
            {dev.family === "headset-nova-pro" && dev.batteryPercent === 0
              ? dev.queuedCount > 0
                ? `${locale === "tr" ? "Kulaklık Kapalı" : "Headset Off"} (${dev.queuedCount})`
                : locale === "tr"
                  ? "Kulaklık Kapalı"
                  : "Headset Off"
              : translate(locale, "web.sleepQueueBadge", { count: dev.queuedCount })}
          </StatusPill>
        ) : lowBat ? (
          <StatusPill tone="danger">%{dev.batteryPercent} !</StatusPill>
        ) : (
          <StatusPill tone="ok">
            {dev.batteryPercent !== null
              ? `%${dev.batteryPercent}${dev.isCharging ? " ⚡" : ""}`
              : dev.isCharging
                ? `${translate(locale, "web.chargingLabel")} ⚡`
                : "HID OK"}
          </StatusPill>
        )}
      </div>

      {lowBat && (
        <p className="text-xs font-semibold" role="alert">
          {translate(locale, "web.lowBatteryAlert")}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {dev.dirtyRam && <StatusPill tone="warn">RAM Uncommitted</StatusPill>}
        {wave3 && <StatusPill tone="warn">{translate(locale, "web.wave3PreviewBadge")}</StatusPill>}
        {(dev.family === "mouse-aerox3-gen2" || dev.family === "mouse-aerox5-wireless") &&
          (dev.requiresFirstWriteConfirm === false ? (
            <StatusPill tone="ok">{translate(locale, "web.hardwareReadBadge")}</StatusPill>
          ) : (
            <StatusPill tone={dev.firstWriteConfirmed ? "local" : "warn"}>
              {dev.firstWriteConfirmed
                ? translate(locale, "web.localShadowBadge")
                : translate(locale, "web.needsConfirmBadge")}
            </StatusPill>
          ))}
      </div>
    </div>
  );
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

export interface ScenePresetsBarProps {
  readonly locale: Locale;
  readonly activePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly onApplyScenePreset: (presetId: ScenePresetId) => void;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
}

/**
 * Cross-device Scene Presets toolbar (`FPS Rekabetçi`, `Üretkenlik & Yazım`, `Sessiz Gece`)
 * with optional compact Streaming Policy selector.
 */
export function ScenePresetsBar({
  locale,
  activePreset = null,
  streamingPolicy,
  onApplyScenePreset,
  onStreamingPolicyChange,
}: ScenePresetsBarProps) {
  return (
    <div className="dfux-liquid-card dfux-scene-dock px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{translate(locale, "web.scenePresetTitle")}:</span>
        <fieldset
          className="inline-flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
          aria-label={translate(locale, "web.scenePresetTitle")}
        >
          {SCENE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="default"
              className="px-3 py-1.5"
              data-active={activePreset === preset.id ? "true" : "false"}
              onClick={() => onApplyScenePreset(preset.id)}
            >
              {translate(locale, preset.labelKey)}
            </Button>
          ))}
        </fieldset>
      </div>

      {onStreamingPolicyChange && streamingPolicy && (
        <label className="inline-flex items-center gap-1.5">
          <span className="webgg-muted font-semibold">
            {translate(locale, "web.streamPolicyLabel")}:
          </span>
          <select
            aria-label={translate(locale, "web.streamPolicyLabel")}
            className="webgg-btn px-2.5 py-1"
            value={streamingPolicy}
            onChange={(e) => onStreamingPolicyChange(e.target.value as StreamingPolicyMode)}
          >
            <option value="smartBattery">
              {translate(locale, "web.streamPolicySmartBattery")}
            </option>
            <option value="continuous">{translate(locale, "web.streamPolicyContinuous")}</option>
            <option value="singleFrame">{translate(locale, "web.streamPolicySingleFrame")}</option>
          </select>
        </label>
      )}
    </div>
  );
}

export interface DeskStageOverviewProps {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly overviewMode?: "desk" | "bento" | undefined;
  readonly quality?: StudioQualityTier | undefined;
  readonly activeScenePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly apexState?: ApexStudioState | undefined;
  readonly mouseState?: MouseStudioState | undefined;
  readonly novaProState?: NovaProStudioState | undefined;
  readonly qckPrismState?: QckPrismStudioState | undefined;
  readonly glbOverrideUrls?: Readonly<Partial<Record<DeviceFamilyId, string>>> | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onOverviewModeChange?: ((mode: "desk" | "bento") => void) | undefined;
  readonly onQualityChange?: ((quality: StudioQualityTier) => void) | undefined;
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
}

export function DeskStageOverview({
  locale,
  theme,
  accent,
  devices,
  overviewMode = "desk",
  quality = "balanced",
  activeScenePreset,
  streamingPolicy,
  apexState,
  mouseState,
  novaProState,
  qckPrismState,
  glbOverrideUrls,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onOverviewModeChange,
  onQualityChange,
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
}: DeskStageOverviewProps) {
  const [fallbackPreset, setFallbackPreset] = useState<ScenePresetId | null>(null);
  const deskDevices = devices.map(toStudioDeskDevice);
  const hasWave3 = devices.some(isWave3Device);
  const resolvedPreset = activeScenePreset !== undefined ? activeScenePreset : fallbackPreset;
  const handleApplyPreset = (presetId: ScenePresetId) => {
    setFallbackPreset(presetId);
    onApplyScenePreset?.(presetId);
  };

  return (
    <div className="space-y-4" data-quality={quality}>
      <header className="webgg-glass-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-sm">{translate(locale, "web.brandTitle")}</div>
          <div className="text-xs webgg-muted">
            {translate(locale, "device.connectedCount", { count: devices.length })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOverviewModeChange && (
            <OverviewModeSwitcher
              locale={locale}
              overviewMode={overviewMode}
              onChange={onOverviewModeChange}
            />
          )}
          {onQualityChange && (
            <StudioQualityPills locale={locale} quality={quality} onChange={onQualityChange} />
          )}
          <Button size="default" className="px-3 py-1.5" onClick={onConnectPrimary}>
            {translate(locale, "web.connectPrimary")}
          </Button>
          <Button size="default" className="px-3 py-1.5" onClick={onScanGranted}>
            {translate(locale, "web.scanGranted")}
          </Button>
          <Button size="default" className="px-3 py-1.5" onClick={onOpenDrawer}>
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
      </header>

      {pendingSiblingPrompt && (
        <SiblingCablePromptBanner
          locale={locale}
          deviceName={pendingSiblingPrompt.displayName}
          siblingMode={pendingSiblingPrompt.siblingMode}
          siblingPid={pendingSiblingPrompt.siblingPid}
          onAuthorize={onAuthorizeSibling ?? (() => undefined)}
          onDismiss={onDismissSibling ?? (() => undefined)}
        />
      )}

      <ScenePresetsBar
        locale={locale}
        activePreset={resolvedPreset}
        streamingPolicy={streamingPolicy}
        onApplyScenePreset={handleApplyPreset}
        onStreamingPolicyChange={onStreamingPolicyChange}
      />

      <div className="relative">
        <HardwareStudio3DCanvas
          locale={locale}
          theme={theme}
          accent={accent}
          mode="desk"
          quality={quality}
          deskDevices={deskDevices}
          apexState={apexState}
          mouseState={mouseState}
          novaProState={novaProState}
          qckPrismState={qckPrismState}
          glbOverrideUrls={glbOverrideUrls}
          onFocusDevice={onOpenFocus}
          className="webgg-3d-studio-desk"
        />

        <div className="webgg-3d-hud-top text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="local">{translate(locale, "web.viewDesk3d")}</StatusPill>
            {hasWave3 && (
              <StatusPill tone="warn">{translate(locale, "web.wave3PreviewBadge")}</StatusPill>
            )}
          </div>
          <StatusPill tone="neutral">{qualityLabel(locale, quality)}</StatusPill>
        </div>

        <div className="webgg-3d-hud-bottom text-xs">
          <span className="webgg-muted">
            {locale === "tr"
              ? "Sürükle: Döndür · Shift+Sürükle: Kaydır · Cihaza Tıkla: Odak Stüdyosu"
              : "Drag: Orbit · Shift+Drag: Pan · Click Device: Focus Studio"}
          </span>
        </div>
      </div>

      <section className="webgg-3d-dock space-y-3" aria-label={translate(locale, "web.bentoTitle")}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {devices.map((dev) => (
            <GlassCard key={dev.logicalId} className="flex flex-col justify-between space-y-3">
              <DeviceStatusAndBatteryBlock locale={locale} dev={dev} />

              <div className="space-y-3 pt-2 border-t border-current/10">
                <TransportSwitchPill
                  locale={locale}
                  activeMode={dev.activeMode}
                  availableModes={dev.availableModes}
                  ungrantedSiblingMode={dev.ungrantedSiblingMode}
                  siblingAriaLabel={buildSiblingAriaLabel(locale, dev)}
                  onSelectMode={(mode) => onSelectTransportMode(dev.logicalId, mode)}
                  onPairSibling={onPairSibling ? () => onPairSibling(dev.logicalId) : undefined}
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    className="webgg-btn flex-1 py-2"
                    data-variant="primary"
                    onClick={() => onOpenFocus(dev.logicalId)}
                  >
                    {translate(locale, "web.openFocus")}
                  </button>
                  {dev.queuedCount > 0 && (
                    <button
                      type="button"
                      className="webgg-btn px-3 py-2"
                      onClick={() => onFlushQueue(dev.logicalId)}
                    >
                      {translate(locale, "web.flushQueue")}
                    </button>
                  )}
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      </section>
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
  overviewMode = "bento",
  quality = "balanced",
  activeScenePreset,
  streamingPolicy,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onOverviewModeChange,
  onQualityChange,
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
  readonly overviewMode?: "desk" | "bento" | undefined;
  readonly quality?: StudioQualityTier | undefined;
  readonly activeScenePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onOverviewModeChange?: ((mode: "desk" | "bento") => void) | undefined;
  readonly onQualityChange?: ((quality: StudioQualityTier) => void) | undefined;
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
  const [fallbackPreset, setFallbackPreset] = useState<ScenePresetId | null>(null);
  const resolvedPreset = activeScenePreset !== undefined ? activeScenePreset : fallbackPreset;
  const handleApplyPreset = (presetId: ScenePresetId) => {
    setFallbackPreset(presetId);
    onApplyScenePreset?.(presetId);
  };

  const isLockedModule =
    activeNav === "sonar" || activeNav === "moments" || activeNav === "aimTools";

  const mainContent = (
    <div className="min-w-0 flex flex-col">
      <header className="webgg-glass-card dfux-topbar px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-sm">{translate(locale, "web.brandTitle")}</div>
          <div className="text-xs webgg-muted">
            {translate(locale, "device.connectedCount", { count: devices.length })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOverviewModeChange && (
            <OverviewModeSwitcher
              locale={locale}
              overviewMode={overviewMode}
              onChange={onOverviewModeChange}
            />
          )}
          {onQualityChange && (
            <StudioQualityPills locale={locale} quality={quality} onChange={onQualityChange} />
          )}
          <Button size="default" className="px-3 py-1.5" onClick={onConnectPrimary}>
            {translate(locale, "web.connectPrimary")}
          </Button>
          <Button size="default" className="px-3 py-1.5" onClick={onScanGranted}>
            {translate(locale, "web.scanGranted")}
          </Button>
          <Button size="default" className="px-3 py-1.5" onClick={onOpenDrawer}>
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
      </header>

      <div className="p-4 sm:p-6 space-y-5 flex-1">
        {pendingSiblingPrompt && (
          <SiblingCablePromptBanner
            locale={locale}
            deviceName={pendingSiblingPrompt.displayName}
            siblingMode={pendingSiblingPrompt.siblingMode}
            siblingPid={pendingSiblingPrompt.siblingPid}
            onAuthorize={onAuthorizeSibling ?? (() => undefined)}
            onDismiss={onDismissSibling ?? (() => undefined)}
          />
        )}

        {isLockedModule && onSelectNav ? (
          <LockedModulePreviewCard
            locale={locale}
            moduleId={activeNav}
            onBackToDevices={() => onSelectNav("overview")}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {devices.map((dev) => (
              <GlassCard
                key={dev.logicalId}
                className="dfux-liquid-card flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <DeviceStatusAndBatteryBlock locale={locale} dev={dev} />
                  </div>
                  <DeviceHeroThumb family={dev.family} displayName={dev.displayName} />
                </div>

                <Separator />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <TransportSwitchPill
                    locale={locale}
                    activeMode={dev.activeMode}
                    availableModes={dev.availableModes}
                    ungrantedSiblingMode={dev.ungrantedSiblingMode}
                    siblingAriaLabel={buildSiblingAriaLabel(locale, dev)}
                    onSelectMode={(mode) => onSelectTransportMode(dev.logicalId, mode)}
                    onPairSibling={onPairSibling ? () => onPairSibling(dev.logicalId) : undefined}
                  />

                  <div className="flex gap-2">
                    <Button
                      size="default"
                      className="px-4 py-1.5"
                      data-variant="primary"
                      onClick={() => onOpenFocus(dev.logicalId)}
                    >
                      {translate(locale, "web.openFocus")}
                    </Button>
                    {dev.queuedCount > 0 && (
                      <Button
                        size="default"
                        className="px-3 py-1.5"
                        onClick={() => onFlushQueue(dev.logicalId)}
                      >
                        {translate(locale, "web.flushQueue")}
                      </Button>
                    )}
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        <ScenePresetsBar
          locale={locale}
          activePreset={resolvedPreset}
          streamingPolicy={streamingPolicy}
          onApplyScenePreset={handleApplyPreset}
          onStreamingPolicyChange={onStreamingPolicyChange}
        />
      </div>
    </div>
  );

  if (onSelectNav) {
    return (
      <div className="dfux-cockpit-shell" data-quality={quality}>
        <CockpitSidebar
          locale={locale}
          devices={allDevices ?? devices}
          focusedLogicalId={null}
          activeNav={activeNav}
          onSelectNav={onSelectNav}
          onSelectDevice={onSelectDevice ?? onOpenFocus}
        />
        {mainContent}
      </div>
    );
  }

  return <div data-quality={quality}>{mainContent}</div>;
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
  canUndo,
  studioQuality,
  cameraPreset,
  apexState,
  mouseState,
  novaProState,
  qckPrismState,
  glbOverrideUrls,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onQualityChange,
  onCameraPresetChange,
  showStudio3D = true,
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
  readonly canUndo: boolean;
  readonly studioQuality?: StudioQualityTier | undefined;
  readonly cameraPreset?: StudioCameraPreset | undefined;
  readonly apexState?: ApexStudioState | undefined;
  readonly mouseState?: MouseStudioState | undefined;
  readonly novaProState?: NovaProStudioState | undefined;
  readonly qckPrismState?: QckPrismStudioState | undefined;
  readonly glbOverrideUrls?: Readonly<Partial<Record<DeviceFamilyId, string>>> | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onQualityChange?: ((quality: StudioQualityTier) => void) | undefined;
  readonly onCameraPresetChange?: ((preset: StudioCameraPreset) => void) | undefined;
  readonly showStudio3D?: boolean | undefined;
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
  const [fallbackQuality, setFallbackQuality] = useState<StudioQualityTier>("balanced");
  const [fallbackPreset, setFallbackPreset] = useState<StudioCameraPreset>("overview");

  const activeQuality = studioQuality ?? fallbackQuality;
  const activePreset = cameraPreset ?? fallbackPreset;
  const handleQualityChange = onQualityChange ?? setFallbackQuality;
  const handlePresetChange = onCameraPresetChange ?? setFallbackPreset;

  const lowBat = isLowBatteryWarning(device.batteryPercent, device.isCharging);
  const wave3 = isWave3Device(device);
  const availablePresets = getAvailableCameraPresets(device.family);
  const isLockedModule =
    activeNav === "sonar" || activeNav === "moments" || activeNav === "aimTools";

  const focusWorkspace = (
    <div className="min-w-0 flex flex-col">
      <header className="webgg-glass-card dfux-topbar px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="default" className="px-3 py-1.5" onClick={onBackToBento}>
            ← {translate(locale, "web.navAllDevices")}
          </Button>
          <span className="font-bold text-sm">{device.displayName}</span>
          <TransportSwitchPill
            locale={locale}
            activeMode={device.activeMode}
            availableModes={device.availableModes}
            ungrantedSiblingMode={device.ungrantedSiblingMode}
            siblingAriaLabel={buildSiblingAriaLabel(locale, device)}
            onSelectMode={onSelectTransportMode}
            onPairSibling={onPairSibling}
          />
          {device.sleeping ? (
            <StatusPill tone="warn">
              {device.family === "headset-nova-pro" && device.batteryPercent === 0
                ? device.queuedCount > 0
                  ? `${locale === "tr" ? "Kulaklık Kapalı" : "Headset Off"} (${device.queuedCount})`
                  : locale === "tr"
                    ? "Kulaklık Kapalı"
                    : "Headset Off"
                : translate(locale, "web.sleepQueueBadge", { count: device.queuedCount })}
            </StatusPill>
          ) : (
            (device.batteryPercent !== null || device.isCharging) && (
              <StatusPill tone={lowBat ? "danger" : "ok"}>
                {device.batteryPercent !== null
                  ? `%${device.batteryPercent}${device.isCharging ? " ⚡" : ""}`
                  : `${translate(locale, "web.chargingLabel")} ⚡`}
              </StatusPill>
            )
          )}
          {device.firmware && <StatusPill tone="neutral">FW {device.firmware}</StatusPill>}
          {device.queuedCount > 0 && (
            <Button size="sm" className="px-2.5 py-1" onClick={onFlushQueue}>
              {translate(locale, "web.flushQueue")}
            </Button>
          )}
          {lowBat && (
            <StatusPill tone="danger">{translate(locale, "web.lowBatteryAlert")}</StatusPill>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="default" className="px-3 py-1.5" onClick={onOpenDrawer}>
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
      </header>

      <div className="p-4 sm:p-5 space-y-4 flex-1">
        {pendingSiblingPrompt && (
          <SiblingCablePromptBanner
            locale={locale}
            deviceName={pendingSiblingPrompt.displayName}
            siblingMode={pendingSiblingPrompt.siblingMode}
            siblingPid={pendingSiblingPrompt.siblingPid}
            onAuthorize={onAuthorizeSibling ?? (() => undefined)}
            onDismiss={onDismissSibling ?? (() => undefined)}
          />
        )}

        <RamDirtyBanner
          locale={locale}
          dirty={dirtyRam}
          activeSlot={activeSlot}
          canUndo={canUndo}
          onUndo={onUndo}
          onRevert={onRevertRam}
          onCommitFlash={onCommitFlash}
        />

        {showStudio3D && (
          <div className="relative">
            <HardwareStudio3DCanvas
              locale={locale}
              theme={theme}
              accent={accent}
              mode="focus"
              quality={activeQuality}
              cameraPreset={activePreset}
              focusedDevice={toStudioDeskDevice(device)}
              apexState={apexState}
              mouseState={mouseState}
              novaProState={novaProState}
              qckPrismState={qckPrismState}
              glbOverrideUrls={glbOverrideUrls}
              onCameraPresetChange={handlePresetChange}
              className="webgg-3d-studio-hero"
            />

            <div className="webgg-3d-hud-top text-xs">
              <fieldset
                className="inline-flex flex-wrap items-center gap-1 border-0 p-0 m-0"
                aria-label={locale === "tr" ? "Kamera Açıları" : "Camera Presets"}
              >
                {availablePresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="webgg-btn px-2.5 py-1"
                    data-active={activePreset === preset ? "true" : "false"}
                    onClick={() => handlePresetChange(preset)}
                  >
                    {presetLabel(locale, preset)}
                  </button>
                ))}
              </fieldset>

              <StudioQualityPills
                locale={locale}
                quality={activeQuality}
                onChange={handleQualityChange}
              />
            </div>

            <div className="webgg-3d-hud-bottom text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {wave3 ? (
                  <StatusPill tone="warn">{translate(locale, "web.wave3PreviewBadge")}</StatusPill>
                ) : (
                  <StatusPill tone="local">{presetLabel(locale, activePreset)}</StatusPill>
                )}
                {device.firmware && (
                  <span className="webgg-muted font-mono">FW {device.firmware}</span>
                )}
              </div>
              <span className="webgg-muted">
                {locale === "tr"
                  ? "Sürükle: Döndür · Tekerlek: Yakınlaştır · Klavye: Ok Tuşları / 0"
                  : "Drag: Orbit · Wheel: Zoom · Keys: Arrows / 0"}
              </span>
            </div>
          </div>
        )}

        {isLockedModule && onSelectNav ? (
          <LockedModulePreviewCard
            locale={locale}
            moduleId={activeNav}
            onBackToDevices={() => onSelectNav("devices")}
          />
        ) : (
          children
        )}
      </div>
    </div>
  );

  if (onSelectNav) {
    return (
      <div className="dfux-cockpit-shell" data-quality={activeQuality}>
        <CockpitSidebar
          locale={locale}
          devices={allDevices ?? [device]}
          focusedLogicalId={device.logicalId}
          activeNav={activeNav}
          onSelectNav={onSelectNav}
          onSelectDevice={onSelectDevice ?? (() => onSelectNav("devices"))}
        />
        {focusWorkspace}
      </div>
    );
  }

  return <div data-quality={activeQuality}>{focusWorkspace}</div>;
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
  readonly onParseIncomingJson: (jsonText: string) => void;
  readonly onApplyDiffToRam: () => void;
}) {
  const [importText, setImportText] = useState("");
  if (!open) return null;

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-current/15">
        <h2 className="text-base font-bold">{translate(locale, "web.drawerTitle")}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onExportJson}>
            {translate(locale, "web.exportJson")}
          </button>
          <button
            type="button"
            className="webgg-btn px-3 py-1.5"
            disabled={!canUndo}
            onClick={onUndo}
          >
            {translate(locale, "web.undoStep")}
          </button>
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="space-y-2">
          <div className="font-bold">JSON Diff</div>
          <textarea
            aria-label={translate(locale, "web.importDiffBtn")}
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={
              locale === "tr"
                ? "webGG JSON yedek metnini buraya yapıştırın..."
                : "Paste webGG JSON backup text here..."
            }
            className="webgg-btn w-full p-2.5 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="webgg-btn px-3 py-1.5"
              onClick={() => onParseIncomingJson(importText)}
            >
              {translate(locale, "web.importDiffBtn")}
            </button>
            {exportedJson && (
              <button
                type="button"
                className="webgg-btn px-3 py-1.5"
                onClick={() => setImportText(exportedJson)}
              >
                {locale === "tr" ? "Mevcut Dışa Aktarılanı Yükle" : "Load Current Export"}
              </button>
            )}
          </div>

          {schemaDiff && (
            <div className="p-3 rounded-xl border border-current/20 space-y-2 font-mono tabular-nums">
              <div className="font-bold">
                {schemaDiff.currentProfileName} → {schemaDiff.incomingProfileName}
              </div>
              <div>
                {locale === "tr"
                  ? `Değişen Tuş: ${schemaDiff.keyChanges.length} | OLED: ${schemaDiff.oledChangedBytes} B`
                  : `Changed Keys: ${schemaDiff.keyChanges.length} | OLED: ${schemaDiff.oledChangedBytes} B`}
              </div>
              {schemaDiff.keyChanges.slice(0, 6).map((k) => (
                <div key={k.physicalIndex} className="webgg-muted">
                  idx{k.physicalIndex}: {(k.currentTenthsMm / 10).toFixed(1)}mm →{" "}
                  {(k.incomingTenthsMm / 10).toFixed(1)}mm
                </div>
              ))}
              {schemaDiff.hasAnyChange && (
                <button
                  type="button"
                  className="webgg-btn px-3 py-1.5"
                  data-variant="primary"
                  onClick={onApplyDiffToRam}
                >
                  {translate(locale, "web.applyDiffRam")}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="font-bold">
              {locale === "tr"
                ? `Zaman Çizelgesi (${timeline.length})`
                : `Timeline (${timeline.length})`}
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1 font-mono tabular-nums">
              {timeline.map((item) => (
                <div key={item.id} className="p-1.5 rounded border border-current/15">
                  [{item.timestampUtc.slice(11, 19)}] {item.label}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-bold">{translate(locale, "storage.auditHeading")}</div>
            <div className="max-h-36 overflow-y-auto space-y-1 font-mono tabular-nums">
              {auditLogs.length === 0 ? (
                <div className="webgg-muted">{translate(locale, "storage.noAudit")}</div>
              ) : (
                auditLogs.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="p-1.5 rounded border border-current/15">
                    [{entry.timestampUtc.slice(11, 19)}] [{entry.category}] {entry.summary}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
