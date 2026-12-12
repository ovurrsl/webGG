import {
  type AuditLogRecord,
  type BatteryHealthSampleRecord,
  type ConnectionMode,
  type DeviceCategory,
  type DeviceFamilyId,
  type DeviceVendorId,
  exportQuickSetLoadoutsJson,
  type Locale,
  parseQuickSetLoadoutsJson,
  type QuickSetLoadoutRecord,
  type Schema19VisualDiff,
  type TimelineUndoEntry,
  translate,
  validateQuickSetLoadoutRecord,
} from "@webgg/core";
import type { DualSenseCalibrationData, DualSenseInputTelemetry } from "@webgg/drivers";
import type {
  DeviceDeskPlacement,
  PrismTemplateId,
  RgbTriplet,
  StreamingPolicyMode,
} from "@webgg/effects";
import {
  ArrowLeft,
  ArrowLeftRight,
  AudioWaveform,
  Bell,
  ChevronDown,
  Crosshair,
  FileJson,
  Film,
  Headphones,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Mouse,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Speaker,
  Trash2,
  Usb,
} from "lucide-react";
import { lazy, type ReactNode, Suspense, useState } from "react";
import { DualSenseGyroAimArena } from "../hardware/DualSenseGyroAimArena.js";
import { DualSensePreviewPanel } from "../hardware/DualSensePreviewPanel.js";
import {
  BottomActionCapsule,
  CompatGlassPill,
  DeviceProductImage,
  GlassBandHeader,
  HeroSwitch,
  LiquidGlassPopoverMenu,
  RamDirtyBanner,
  resolveDeviceCategory,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
  ThemeAndLocaleToolbar,
  TopDoubleRowCapsule,
  TransportSwitchPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";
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
  Modal,
  Select,
  Surface,
  TextArea,
} from "../primitives/ui-kit.js";
import type { AimConnectedMouse } from "../studios/AimAndSensorStudioView.js";
import type { SonarConnectedAudioDevice } from "../studios/SonarStudioView.js";
import { SettingsWorkspace } from "./SettingsWorkspace.js";

const LazySonarStudioView = lazy(() =>
  import("../studios/SonarStudioView.js").then((m) => ({ default: m.SonarStudioView })),
);
const LazyPrismSyncStudioView = lazy(() =>
  import("../studios/PrismSyncStudioView.js").then((m) => ({ default: m.PrismSyncStudioView })),
);
const LazyMomentsStudioView = lazy(() =>
  import("../studios/MomentsStudioView.js").then((m) => ({ default: m.MomentsStudioView })),
);
const LazyAimAndSensorStudioView = lazy(() =>
  import("../studios/AimAndSensorStudioView.js").then((m) => ({
    default: m.AimAndSensorStudioView,
  })),
);

function buildDefaultDeskPlacementsFallback(
  devices: readonly BentoDeviceCardItem[],
): DeviceDeskPlacement[] {
  return devices.map((dev, idx) => {
    const isKeyboard = dev.family?.includes("keyboard");
    const isMousepad = dev.family?.includes("mousemat");
    const isMouse = dev.family?.includes("mouse") && !isMousepad;
    const isSpeaker = dev.family?.includes("audio") || dev.family?.includes("speaker");
    if (isMousepad) {
      return { logicalId: dev.logicalId, x: 140, y: 200, width: 720, height: 290 };
    }
    if (isKeyboard) {
      return { logicalId: dev.logicalId, x: 240, y: 255, width: 340, height: 155 };
    }
    if (isMouse) {
      return { logicalId: dev.logicalId, x: 640, y: 270, width: 135, height: 120 };
    }
    if (isSpeaker) {
      return { logicalId: dev.logicalId, x: 165, y: 45, width: 180, height: 140 };
    }
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      logicalId: dev.logicalId,
      x: 100 + col * 280,
      y: 70 + row * 190,
      width: 170,
      height: 125,
    };
  });
}

function StudioLoadingFallback({ locale }: { readonly locale: Locale }) {
  return (
    <Card className="p-6" role="status">
      <Card.Content>
        <p className="text-xs text-muted">
          {locale === "tr" ? "Stüdyo modülü yükleniyor..." : "Loading studio module..."}
        </p>
      </Card.Content>
    </Card>
  );
}

export type CockpitNavSection =
  | "overview"
  | "devices"
  | "pairing"
  | "prism"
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
  readonly isUniversalReadOnly?: boolean | undefined;
  readonly usbPidHex?: string | undefined;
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
    <main className="min-h-dvh flex flex-col items-center justify-center p-5 sm:p-8 gap-5">
      <header className="w-full max-w-xl flex items-center justify-between gap-3">
        <div className="webgg-glass-pill h-11 px-4 inline-flex items-center gap-2.5">
          <span className="text-sm font-extrabold tracking-tight text-foreground">webGG</span>
          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
          <span className="text-[11px] font-medium text-muted">WebHID</span>
        </div>
        <div className="webgg-glass-pill h-11 px-1.5 inline-flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            className={`h-8 px-3 rounded-full! text-xs ${locale === "tr" ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : "border-transparent! bg-transparent! text-muted"}`}
            onPress={() => onLocaleChange("tr")}
          >
            TR
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className={`h-8 px-3 rounded-full! text-xs ${locale === "en" ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : "border-transparent! bg-transparent! text-muted"}`}
            onPress={() => onLocaleChange("en")}
          >
            EN
          </Button>
        </div>
      </header>

      <section className="card max-w-xl w-full rounded-[28px]! p-6 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-full border border-white/15 bg-white/[0.06] flex items-center justify-center text-foreground">
              <Usb className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">
                WebHID Required
              </p>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                {translate(locale, "unsupported.title")}
              </h1>
            </div>
          </div>
          <Chip color="danger" variant="soft" size="sm">
            <Chip.Label>Chromium WebHID</Chip.Label>
          </Chip>
        </div>

        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-sm leading-relaxed">
              {translate(locale, "unsupported.body")}
            </Alert.Description>
          </Alert.Content>
        </Alert>

        <p className="text-xs text-muted leading-relaxed pt-1">
          {translate(locale, "unsupported.note")}
        </p>
      </section>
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
    <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 sm:py-6 space-y-6">
      {/* WWDC25 Liquid Glass v3.0 Floating Top Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="webgg-glass-pill h-11 px-4 inline-flex items-center gap-3">
          <span className="text-base font-extrabold tracking-tight leading-none text-foreground">
            webGG
          </span>
          <span className="h-3.5 w-px bg-white/15 hidden sm:inline-block" aria-hidden="true" />
          <span className="text-xs font-medium text-muted hidden sm:inline">
            {translate(locale, "web.brandTitle")}
          </span>
        </div>

        <div className="webgg-glass-pill h-11 px-3.5 hidden md:inline-flex items-center gap-2 text-[11px] font-medium text-muted">
          <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <span className="text-foreground/90">
            {locale === "tr" ? "Masaüstü · Chrome" : "Desktop · Chrome"}
          </span>
          <span className="text-white/20">·</span>
          <span>SteelSeries</span>
          <span className="text-white/20">·</span>
          <span>{locale === "tr" ? "Sony · DualSense WebHID" : "Sony · DualSense WebHID"}</span>
        </div>

        <div className="webgg-glass-pill h-11 px-2 inline-flex items-center gap-1.5">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-1">
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2.5">
            <h1 className="text-3xl sm:text-[42px] sm:leading-[1.08] font-bold tracking-tight webgg-headline-display max-w-xl">
              {translate(locale, "web.onboardingTitle")}
            </h1>
            <p className="text-sm sm:text-[15px] text-muted max-w-lg leading-relaxed">
              {translate(locale, "web.onboardingSubtitle")}
            </p>
          </div>

          {/* Single 28px Squircle Liquid Glass Inspector Sheet — Hairline Dividers Only */}
          <section className="card rounded-[28px]! p-5 sm:p-6 space-y-0 divide-y divide-white/[0.08]">
            <div className="flex items-center justify-between gap-2 pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-full border border-white/15 bg-white/[0.06] flex items-center justify-center text-foreground">
                  <Usb className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-foreground">
                    {locale === "tr" ? "Bağlantı" : "Connection"}
                  </h2>
                  <p className="text-[11px] text-muted">
                    {locale === "tr" ? "3 Adımda Başla" : "3-Step Setup"}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-muted">
                %100 WebHID
              </span>
            </div>

            <ol className="list-none m-0 p-0 divide-y divide-white/[0.08]">
              <li className="py-4 flex gap-3.5 items-start">
                <span className="h-7 w-7 rounded-full border border-white/15 bg-white/[0.08] text-foreground font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div className="space-y-2.5 min-w-0 flex-1">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {locale === "tr" ? "Donanım Cihazını Bağla" : "Authorize HID Device"}
                    </h3>
                    <p className="text-xs text-muted leading-relaxed mt-0.5">
                      {locale === "tr"
                        ? "SteelSeries cihazları için GG'yi kapatın; Sony DualSense (0x0CE6) USB veya Bluetooth üzerinden doğrudan bağlanır."
                        : "For SteelSeries devices close GG first; Sony DualSense (0x0CE6) connects directly over USB or Bluetooth."}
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
                <li className="py-4 flex gap-3.5 items-start">
                  <span className="h-7 w-7 rounded-full border border-white/12 bg-white/[0.05] text-muted font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="space-y-2 min-w-0 flex-1">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {locale === "tr"
                          ? "Canlı Olay & Ses Senkronizasyonu (Opsiyonel)"
                          : "Live Events & Audio Sync (Optional)"}
                      </h3>
                      <p className="text-xs text-muted leading-relaxed mt-0.5">
                        {locale === "tr"
                          ? "Pil ve profil değişikliklerini anlık okumak için ikincil arayüzleri açın."
                          : "Enable secondary async interfaces for instant battery and wheel sync."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onConnectAsync && (
                        <Button size="sm" variant="secondary" onPress={onConnectAsync}>
                          {translate(locale, "web.syncAsync")}
                        </Button>
                      )}
                      {onConnectNovaSync && (
                        <Button size="sm" variant="secondary" onPress={onConnectNovaSync}>
                          {translate(locale, "web.syncNova")}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )}

              <li className="py-3.5 flex gap-3.5 items-start">
                <span className="h-7 w-7 rounded-full border border-white/12 bg-white/[0.05] text-muted font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-semibold text-foreground">
                    {translate(locale, "web.pickerHintTitle")}
                  </h3>
                  <p className="text-xs text-muted leading-relaxed mt-0.5">
                    {translate(locale, "web.pickerHintBody")}
                  </p>
                </div>
              </li>
            </ol>

            <div className="pt-3.5">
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
            </div>
          </section>

          <p className="flex items-start gap-2.5 text-xs text-muted max-w-xl leading-relaxed px-1">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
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
            className="absolute right-0 top-[2%] w-[56%] h-[48%] object-contain webgg-hero-prod pointer-events-none"
          />
          <img
            src="/assets/devices/aerox-5-wireless.webp"
            alt="Aerox 5 Wireless"
            className="absolute left-[4%] top-[8%] w-[34%] h-[34%] object-contain webgg-hero-prod pointer-events-none"
          />
          <img
            src="/assets/devices/apex-pro-tkl-wl-gen3.webp"
            alt="Apex Pro TKL Wireless Gen 3"
            className="absolute left-[4%] bottom-[12%] w-[88%] h-[42%] object-contain webgg-hero-prod pointer-events-none"
          />

          <div className="webgg-glass-pill relative lg:absolute lg:bottom-2 lg:left-1/2 lg:-translate-x-1/2 z-10 px-4 py-2.5 flex items-center gap-3 max-w-[360px]">
            <span className="h-8 w-8 rounded-full border border-emerald-400/25 bg-emerald-500/10 text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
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
  readonly activePreset?: ScenePresetId | string | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly customLoadouts?: readonly QuickSetLoadoutRecord[] | undefined;
  readonly variant?: "default" | "capsule" | undefined;
  readonly onApplyScenePreset: (presetId: ScenePresetId) => void;
  readonly onApplyLoadout?: ((loadout: QuickSetLoadoutRecord) => void) | undefined;
  readonly onCreateLoadout?: ((loadout: QuickSetLoadoutRecord) => void) | undefined;
  readonly onDeleteLoadout?: ((loadoutId: string) => void) | undefined;
  readonly onImportLoadouts?: ((loadouts: readonly QuickSetLoadoutRecord[]) => void) | undefined;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onConnectPrimary?: (() => void) | undefined;
  readonly onOpenPairing?: (() => void) | undefined;
}

export function ScenePresetsBar({
  locale,
  activePreset = null,
  streamingPolicy,
  customLoadouts,
  variant = "default",
  onApplyScenePreset,
  onApplyLoadout,
  onCreateLoadout,
  onDeleteLoadout,
  onImportLoadouts,
  onStreamingPolicyChange,
  onConnectPrimary,
  onOpenPairing: _onOpenPairing,
}: ScenePresetsBarProps) {
  const [internalLoadouts, setInternalLoadouts] = useState<QuickSetLoadoutRecord[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);

  const [formName, setFormName] = useState("");
  const [formGame, setFormGame] = useState("");
  const [formDpi, setFormDpi] = useState("1600");
  const [formActuation, setFormActuation] = useState("4");
  const [formOledBadge, setFormOledBadge] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const effectiveLoadouts = customLoadouts ?? internalLoadouts;

  const handleSaveNewLoadout = () => {
    try {
      setFormError(null);
      const parsedDpi = formDpi.trim() ? Number(formDpi) : null;
      const parsedAct = formActuation.trim() ? Number(formActuation) : null;
      const candidate = validateQuickSetLoadoutRecord({
        id: `custom-${Date.now()}`,
        name: formName,
        gameTitle: formGame,
        builtIn: false,
        mouseDpi: parsedDpi,
        mousePollingHz: 1000,
        apexSlot: null,
        apexActuationTenthsMm: parsedAct,
        apexRapidTap: true,
        dacEqPresetId: null,
        prismTemplateId: "rainbow_wave",
        oledBadgeText: formOledBadge.trim() ? formOledBadge.trim() : null,
        updatedAtUtc: new Date().toISOString(),
      });
      if (onCreateLoadout) {
        onCreateLoadout(candidate);
      } else {
        setInternalLoadouts((prev) => [...prev, candidate]);
      }
      setFormName("");
      setFormGame("");
      setFormOledBadge("");
      setCreateOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteLoadout = (id: string) => {
    if (onDeleteLoadout) {
      onDeleteLoadout(id);
    } else {
      setInternalLoadouts((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleImportJson = () => {
    try {
      setJsonError(null);
      const imported = parseQuickSetLoadoutsJson(jsonText).filter((item) => !item.builtIn);
      if (onImportLoadouts) {
        onImportLoadouts(imported);
      } else {
        setInternalLoadouts((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...prev, ...imported.filter((item) => !existingIds.has(item.id))];
        });
      }
      setJsonOpen(false);
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : String(err));
    }
  };

  const [capsuleSubSelection, setCapsuleSubSelection] = useState<string>("desktop");

  const activeCapsuleLabel =
    effectiveLoadouts.find((l) => l.id === activePreset)?.name ??
    (activePreset === "fps"
      ? capsuleSubSelection === "valorant"
        ? "Valorant"
        : "CS2"
      : activePreset === "silent"
        ? "Apex Legends"
        : locale === "tr"
          ? "Masaüstü Varsayılan"
          : "Desktop Default");

  const quickSetModals = (
    <>
      {/* Create Custom QuickSet Loadout Modal */}
      <Modal>
        <Modal.Backdrop
          isOpen={createOpen}
          onOpenChange={(isOpen) => {
            if (!isOpen) setCreateOpen(false);
          }}
        >
          <Modal.Container placement="center" size="sm">
            <Modal.Dialog aria-labelledby="quickset-create-heading">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading id="quickset-create-heading">
                  {translate(locale, "quickset.createTitle")}
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-3 text-xs">
                {formError && (
                  <Alert status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Description className="text-xs">{formError}</Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}
                <div className="space-y-1">
                  <Label htmlFor="qs-name-input" className="text-xs font-semibold">
                    {translate(locale, "quickset.nameLabel")}
                  </Label>
                  <Input
                    id="qs-name-input"
                    fullWidth
                    variant="secondary"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="qs-game-input" className="text-xs font-semibold">
                    {translate(locale, "quickset.gameTitleLabel")}
                  </Label>
                  <Input
                    id="qs-game-input"
                    fullWidth
                    variant="secondary"
                    value={formGame}
                    onChange={(e) => setFormGame(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="qs-dpi-input" className="text-xs font-semibold">
                      {locale === "tr" ? "Fare DPI (100–26000)" : "Mouse DPI (100–26000)"}
                    </Label>
                    <Input
                      id="qs-dpi-input"
                      fullWidth
                      type="number"
                      variant="secondary"
                      value={formDpi}
                      onChange={(e) => setFormDpi(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="qs-act-input" className="text-xs font-semibold">
                      {locale === "tr" ? "Aktüasyon (0.1mm × 1–40)" : "Actuation (0.1mm × 1–40)"}
                    </Label>
                    <Input
                      id="qs-act-input"
                      fullWidth
                      type="number"
                      variant="secondary"
                      value={formActuation}
                      onChange={(e) => setFormActuation(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="qs-oled-input" className="text-xs font-semibold">
                    {translate(locale, "quickset.oledBadgeLabel")}
                  </Label>
                  <Input
                    id="qs-oled-input"
                    fullWidth
                    variant="secondary"
                    value={formOledBadge}
                    onChange={(e) => setFormOledBadge(e.target.value)}
                  />
                </div>
              </Modal.Body>
              <Modal.Footer className="gap-2">
                <Button size="sm" variant="tertiary" onPress={() => setCreateOpen(false)}>
                  {translate(locale, "web.mouseConfirmCancel")}
                </Button>
                <Button size="sm" variant="primary" onPress={handleSaveNewLoadout}>
                  {translate(locale, "quickset.saveButton")}
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* QuickSet JSON Import/Export Modal */}
      <Modal>
        <Modal.Backdrop
          isOpen={jsonOpen}
          onOpenChange={(isOpen) => {
            if (!isOpen) setJsonOpen(false);
          }}
        >
          <Modal.Container placement="center" size="md">
            <Modal.Dialog aria-labelledby="quickset-json-heading">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading id="quickset-json-heading">
                  {translate(locale, "quickset.exportJson")} /{" "}
                  {translate(locale, "quickset.importJson")}
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-3 text-xs">
                {jsonError && (
                  <Alert status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Description className="text-xs">{jsonError}</Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}
                <div className="space-y-1">
                  <Label htmlFor="qs-json-textarea" className="text-xs font-semibold">
                    QuickSet JSON (webgg-quickset-v1)
                  </Label>
                  <TextArea
                    id="qs-json-textarea"
                    fullWidth
                    rows={6}
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                  />
                </div>
              </Modal.Body>
              <Modal.Footer className="gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => setJsonText(exportQuickSetLoadoutsJson(effectiveLoadouts))}
                >
                  {translate(locale, "quickset.exportJson")}
                </Button>
                <Button size="sm" variant="primary" onPress={handleImportJson}>
                  {translate(locale, "quickset.importJson")}
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </>
  );

  if (variant === "capsule") {
    const capsulePills: readonly {
      readonly key: string;
      readonly presetId: ScenePresetId;
      readonly label: string;
    }[] = [
      {
        key: "desktop",
        presetId: "productivity",
        label: locale === "tr" ? "Masaüstü" : "Desktop",
      },
      { key: "cs2", presetId: "fps", label: "CS2" },
      { key: "valorant", presetId: "fps", label: "Valorant" },
      { key: "apex", presetId: "silent", label: "Apex Legends" },
    ];

    return (
      <>
        <div
          data-quickset-bar="v3"
          className="w-full flex flex-wrap items-center justify-center gap-2.5 py-0.5 text-xs"
        >
          <span className="sr-only">
            {locale === "tr" ? "AKTİF QUICKSET:" : "ACTIVE QUICKSET:"} {activeCapsuleLabel}
          </span>
          <div className="webgg-glass-pill webgg-top-tab-capsule flex-wrap justify-center">
            {capsulePills.map((pill) => {
              const isSelected =
                (pill.key === "desktop" &&
                  (activePreset === null ||
                    activePreset === "productivity" ||
                    capsuleSubSelection === "desktop")) ||
                (pill.key !== "desktop" &&
                  activePreset === pill.presetId &&
                  capsuleSubSelection === pill.key);
              return (
                <button
                  key={pill.key}
                  type="button"
                  data-active={isSelected ? "true" : "false"}
                  onClick={() => {
                    setCapsuleSubSelection(pill.key);
                    onApplyScenePreset(pill.presetId);
                  }}
                  className="webgg-top-tab py-1! px-3! text-xs!"
                >
                  {pill.label}
                </button>
              );
            })}

            {effectiveLoadouts.map((loadout) => (
              <span key={loadout.id} className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  data-active={activePreset === loadout.id ? "true" : "false"}
                  onClick={() => onApplyLoadout?.(loadout)}
                  className="webgg-top-tab py-1! px-3! text-xs!"
                >
                  {loadout.name}
                </button>
                <button
                  type="button"
                  aria-label={`${translate(locale, "quickset.deleteButton")}: ${loadout.name}`}
                  onClick={() => handleDeleteLoadout(loadout.id)}
                  className="h-6 w-6 rounded-full text-muted hover:text-danger inline-flex items-center justify-center bg-transparent border-0 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>

          {/* Isolated 1:1 Circular '+' QuickSet Creation Glass Button */}
          <button
            type="button"
            aria-label={translate(locale, "quickset.createTitle")}
            onClick={() => setCreateOpen(true)}
            className="webgg-glass-circle h-9! w-9! min-h-9! min-w-9!"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="QuickSet JSON"
            onClick={() => {
              setJsonError(null);
              setJsonText(exportQuickSetLoadoutsJson(effectiveLoadouts));
              setJsonOpen(true);
            }}
            className="webgg-glass-circle h-9! w-9! min-h-9! min-w-9!"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        {quickSetModals}
      </>
    );
  }

  return (
    <Surface
      variant="default"
      className="rounded-2xl border border-border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        {onConnectPrimary && (
          <Button
            size="sm"
            variant="primary"
            className="h-7 w-7 p-0 rounded-lg shrink-0"
            aria-label={locale === "tr" ? "WebHID Cihaz Eşleştir" : "Pair WebHID Device"}
            onPress={onConnectPrimary}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
        <span className="font-semibold">{translate(locale, "web.scenePresetTitle")}:</span>
        <fieldset
          className="inline-flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
          aria-label={translate(locale, "web.scenePresetTitle")}
        >
          {SCENE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant="secondary"
              className={
                activePreset === preset.id
                  ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  : ""
              }
              data-active={activePreset === preset.id ? "true" : "false"}
              onPress={() => onApplyScenePreset(preset.id)}
            >
              {translate(locale, preset.labelKey)}
            </Button>
          ))}
          {effectiveLoadouts.map((loadout) => (
            <span key={loadout.id} className="inline-flex items-center gap-1">
              <Button
                size="sm"
                variant="secondary"
                className={
                  activePreset === loadout.id
                    ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : ""
                }
                data-active={activePreset === loadout.id ? "true" : "false"}
                onPress={() => onApplyLoadout?.(loadout)}
              >
                {loadout.name}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                isIconOnly
                aria-label={`${translate(locale, "quickset.deleteButton")}: ${loadout.name}`}
                onPress={() => handleDeleteLoadout(loadout.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </Button>
            </span>
          ))}
        </fieldset>

        <Button
          size="sm"
          variant="outline"
          aria-label={translate(locale, "quickset.createTitle")}
          onPress={() => setCreateOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>QuickSet</span>
        </Button>

        <Button
          size="sm"
          variant="ghost"
          aria-label="QuickSet JSON"
          onPress={() => {
            setJsonError(null);
            setJsonText(exportQuickSetLoadoutsJson(effectiveLoadouts));
            setJsonOpen(true);
          }}
        >
          <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
          <span>JSON</span>
        </Button>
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

      {quickSetModals}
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
 * powered purely by React Aria + Tailwind v4 Card/Surface/Input/Button/Chip components.
 */
export function LockedModulePreviewCard({
  locale,
  moduleId,
  onBackToDevices,
  dualSenseTelemetry = null,
  dualSenseCalibration = null,
}: {
  readonly locale: Locale;
  readonly moduleId: "sonar" | "moments" | "aimTools";
  readonly onBackToDevices: () => void;
  readonly dualSenseTelemetry?: DualSenseInputTelemetry | null | undefined;
  readonly dualSenseCalibration?: DualSenseCalibrationData | null | undefined;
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

            <DualSenseGyroAimArena
              locale={locale}
              telemetry={dualSenseTelemetry}
              calibration={dualSenseCalibration}
            />
          </div>
        )}
      </Card.Content>
    </Card>
  );
}

export interface WebGGNotificationItem {
  readonly id: string;
  readonly text: string;
  readonly timeLabel: string;
}

interface CockpitShellProps {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly activeNav: CockpitNavSection;
  readonly focusedLogicalId: string | null;
  readonly searchQuery?: string | undefined;
  readonly onSearchChange?: ((value: string) => void) | undefined;
  readonly onSelectNav: (section: CockpitNavSection) => void;
  readonly onSelectDevice: (logicalId: string) => void;
  readonly onBack?: (() => void) | undefined;
  readonly onOpenDrawer: () => void;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly notifications?: readonly WebGGNotificationItem[] | undefined;
  readonly unreadNotificationCount?: number | undefined;
  readonly onMarkNotificationsRead?: (() => void) | undefined;
  readonly onClearNotifications?: (() => void) | undefined;
  readonly detailStatusStrip?: ReactNode | undefined;
  readonly headingLabel: string;
  readonly children: ReactNode;
}

function CockpitShell({
  locale,
  theme,
  devices,
  activeNav,
  focusedLogicalId,
  searchQuery,
  onSearchChange,
  onSelectNav,
  onSelectDevice,
  onBack,
  onOpenDrawer,
  onLocaleChange,
  onThemeChange,
  notifications = [],
  unreadNotificationCount = 0,
  onMarkNotificationsRead,
  onClearNotifications,
  detailStatusStrip,
  headingLabel,
  children,
}: CockpitShellProps) {
  const focusedDevice = focusedLogicalId
    ? devices.find((d) => d.logicalId === focusedLogicalId)
    : null;

  const isDetailScreen = activeNav !== "overview" || focusedDevice !== null;

  const breadcrumb =
    activeNav === "settings"
      ? locale === "tr"
        ? "Ayarlar"
        : "Settings"
      : activeNav === "pairing"
        ? locale === "tr"
          ? "WebHID"
          : "WebHID"
        : activeNav === "controllerPreview"
          ? "DualSense"
          : activeNav === "prism"
            ? "Prism"
            : activeNav === "sonar"
              ? "Sonar"
              : activeNav === "aimTools"
                ? "Aim Tools"
                : activeNav === "moments"
                  ? "Moments"
                  : focusedDevice
                    ? focusedDevice.displayName
                    : locale === "tr"
                      ? "Donanım"
                      : "Hardware";

  const titleIcon =
    activeNav === "sonar" ? (
      <AudioWaveform className="h-4 w-4" aria-hidden="true" />
    ) : activeNav === "prism" ? (
      <Palette className="h-4 w-4" aria-hidden="true" />
    ) : activeNav === "settings" ? (
      <Settings className="h-4 w-4" aria-hidden="true" />
    ) : activeNav === "pairing" ? (
      <Usb className="h-4 w-4" aria-hidden="true" />
    ) : activeNav === "aimTools" ? (
      <Crosshair className="h-4 w-4" aria-hidden="true" />
    ) : activeNav === "moments" ? (
      <Film className="h-4 w-4" aria-hidden="true" />
    ) : undefined;

  const navTabs: readonly {
    readonly id: CockpitNavSection;
    readonly label: string;
    readonly icon: ReactNode;
    readonly active: boolean;
  }[] = [
    {
      id: "overview",
      label: locale === "tr" ? "Donanım" : "Hardware",
      icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
      active: activeNav === "overview" || activeNav === "devices" || activeNav === "pairing",
    },
    {
      id: "prism",
      label: "Prism",
      icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
      active: activeNav === "prism",
    },
    {
      id: "sonar",
      label: "Sonar",
      icon: <AudioWaveform className="h-3.5 w-3.5" aria-hidden="true" />,
      active: activeNav === "sonar",
    },
    {
      id: "settings",
      label: locale === "tr" ? "Ayarlar" : "Settings",
      icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
      active: activeNav === "settings",
    },
  ];

  // Trailing Shape 2: Strictly Icon-Only Liquid Glass Pill (ZERO text labels mixed with icons!)
  const iconUtilityGroup = (
    <>
      <LiquidGlassPopoverMenu
        placement="bottom end"
        ariaLabel={locale === "tr" ? "Bildirimler" : "Notifications"}
        className="w-[21rem] max-w-[calc(100vw-2rem)] p-2.5"
        trigger={
          <Button
            variant="ghost"
            size="sm"
            aria-label={locale === "tr" ? "Bildirimler" : "Notifications"}
            onPress={() => onMarkNotificationsRead?.()}
            className="relative h-8! w-8! min-h-8! min-w-8! p-0! rounded-full inline-flex items-center justify-center text-foreground/80 hover:text-foreground hover:bg-white/[0.08] bg-transparent border-0"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF5200] ring-2 ring-[#0E121A]"
              />
            )}
          </Button>
        }
      >
        {(close) => (
          <div data-testid="webgg-notifications-panel" className="space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
              <span className="text-[11px] font-bold uppercase tracking-[0.07em] text-foreground">
                {locale === "tr" ? "Bildirimler" : "Notifications"}
                {notifications.length > 0 ? ` (${notifications.length})` : ""}
              </span>
              {notifications.length > 0 && onClearNotifications && (
                <button
                  type="button"
                  onClick={() => {
                    onClearNotifications();
                    close();
                  }}
                  className="text-[11px] font-medium text-muted hover:text-foreground bg-transparent border-0 cursor-pointer"
                >
                  {locale === "tr" ? "Tümünü Temizle" : "Clear All"}
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                {locale === "tr" ? "Yeni bildirim yok." : "No notifications yet."}
              </p>
            ) : (
              <ul className="max-h-64 overflow-y-auto divide-y divide-white/[0.06] list-none m-0 p-0">
                {notifications.map((item) => (
                  <li key={item.id} className="py-2 first:pt-0.5 last:pb-0.5 space-y-0.5">
                    <p className="text-xs text-foreground leading-snug">{item.text}</p>
                    <p className="text-[10px] font-mono text-muted">{item.timeLabel}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </LiquidGlassPopoverMenu>
      <span className="h-4 w-px bg-white/10" aria-hidden="true" />
      <button
        type="button"
        aria-label={locale === "tr" ? "Yardım" : "Help"}
        onClick={() => onSelectNav("pairing")}
        className="h-8 w-8 rounded-full inline-flex items-center justify-center text-foreground/80 hover:text-foreground hover:bg-white/[0.08] bg-transparent border-0 transition-colors cursor-pointer"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );

  // Trailing Shape 3: Status & Identity Capsule with Anchored `.regular` Liquid Glass Popover
  const statusProfileGroup = (
    <LiquidGlassPopoverMenu
      placement="bottom end"
      ariaLabel={locale === "tr" ? "Profil ve Hızlı Araçlar" : "Profile & Quick Utilities"}
      className="min-w-[15rem] p-2"
      trigger={
        <Button
          variant="ghost"
          size="sm"
          aria-label={locale === "tr" ? "Profil ve Hızlı Araçlar" : "Profile & Quick Utilities"}
          className="h-8! min-h-8! px-0! gap-2.5 text-xs font-medium text-foreground hover:bg-transparent! rounded-full"
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-[#30D158]" aria-hidden="true" />
            <span className="tabular-nums">
              {devices.length} {locale === "tr" ? "Cihaz" : "Devices"}
            </span>
            <span className="sr-only">
              {translate(locale, "device.connectedCount", { count: devices.length })}
            </span>
          </span>
          <span className="h-4 w-px bg-white/14" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Revor</span>
            <span className="h-6 w-6 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold text-foreground inline-flex items-center justify-center">
              R
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          </span>
        </Button>
      }
    >
      {(close) => (
        <div className="space-y-2 p-1 text-xs">
          <div className="px-2 py-1 flex items-center justify-between text-[11px] text-muted border-b border-white/10">
            <span>WebHID • WebGPU</span>
            <span className="font-mono">FW v2.4.1</span>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectNav("aimTools");
                close();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-foreground/90 hover:bg-white/[0.08] bg-transparent border-0 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Aim Tools</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectNav("moments");
                close();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-foreground/90 hover:bg-white/[0.08] bg-transparent border-0 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Moments</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenDrawer();
                close();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-foreground/90 hover:bg-white/[0.08] bg-transparent border-0 cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>{translate(locale, "web.drawerToggle")}</span>
            </button>
          </div>

          <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 px-1">
            <ThemeAndLocaleToolbar
              locale={locale}
              theme={theme}
              onLocaleChange={onLocaleChange}
              onThemeChange={onThemeChange}
            />
          </div>
        </div>
      )}
    </LiquidGlassPopoverMenu>
  );

  return (
    <div className="min-h-dvh w-full flex flex-col text-foreground">
      <h1 className="sr-only">{headingLabel}</h1>
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 pt-3 sticky top-0 z-30">
        <TopDoubleRowCapsule
          breadcrumbRoot={activeNav === "devices" ? "Devices /" : "Engine /"}
          titleIcon={titleIcon}
          showBackButton={isDetailScreen}
          backLabel={translate(locale, "web.navAllDevices")}
          onBack={onBack ?? (() => onSelectNav("overview"))}
          breadcrumbTitle={
            activeNav === "devices" && focusedLogicalId && devices.length > 1 ? (
              <select
                aria-label={locale === "tr" ? "Cihaz Değiştir" : "Switch Device"}
                value={focusedLogicalId}
                onChange={(e) => onSelectDevice(e.target.value)}
                className="max-w-[230px] xl:max-w-[260px] truncate bg-transparent border-0 p-0 text-xs sm:text-[13px] font-semibold text-foreground cursor-pointer focus:outline-none"
              >
                {devices.map((d) => (
                  <option key={d.logicalId} value={d.logicalId} className="bg-[#13161f] text-white">
                    {d.displayName}
                    {d.batteryPercent !== null ? ` (%${d.batteryPercent})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              breadcrumb
            )
          }
          searchValue={searchQuery ?? ""}
          searchPlaceholder={
            locale === "tr" ? "Cihaz veya ayar ara..." : "Search devices or settings..."
          }
          onSearchChange={onSearchChange}
          iconUtilityGroup={iconUtilityGroup}
          statusProfileGroup={statusProfileGroup}
          tabs={navTabs.map((t) => ({
            id: t.id,
            label: t.label,
            icon: t.icon,
            active: t.active,
            onSelect: () => onSelectNav(t.id),
          }))}
          onLogoClick={() => onSelectNav("overview")}
        />
      </div>

      <main className="flex-1 px-4 sm:px-6 py-2.5 space-y-3 max-w-[1600px] w-full mx-auto">
        <h2 className="sr-only">
          {locale === "tr" ? "Donanım Kontrol Paneli" : "Hardware Control Workspace"}
        </h2>
        {detailStatusStrip}
        {children}
      </main>
    </div>
  );
}

type PairingFilterId = "all" | "mouse" | "keyboard" | "headset" | "speaker";

interface PairingDeviceRow {
  readonly id: string;
  readonly logicalId: string | null;
  readonly name: string;
  readonly transportLabel: string;
  readonly category: "mouse" | "keyboard" | "headset" | "speaker";
}

function readPairingPref(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "1" || raw === "true") return true;
    if (raw === "0" || raw === "false") return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writePairingPref(key: string, value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

export function WebHidPairingView({
  locale,
  devices,
  searchQuery = "",
  onConnectPrimary,
  onScanGranted,
  onOpenFocus,
  onOpenSettings,
  autoReconnect: controlledAutoReconnect,
  onToggleAutoReconnect,
  virtualMode: controlledVirtualMode,
  onToggleVirtualMode,
}: {
  readonly locale: Locale;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly searchQuery?: string | undefined;
  readonly onConnectPrimary: () => void;
  readonly onScanGranted: () => void;
  readonly onOpenFocus: (logicalId: string) => void;
  readonly onOpenSettings?: (() => void) | undefined;
  readonly autoReconnect?: boolean | undefined;
  readonly onToggleAutoReconnect?: ((next: boolean) => void) | undefined;
  readonly virtualMode?: boolean | undefined;
  readonly onToggleVirtualMode?: ((next: boolean) => void) | undefined;
}) {
  const [filter, setFilter] = useState<PairingFilterId>("all");
  const [directFlashWrite, setDirectFlashWrite] = useState<boolean>(() =>
    readPairingPref("webgg.pairing.directFlashWrite", true),
  );
  const [localAutoReconnect, setLocalAutoReconnect] = useState<boolean>(() =>
    readPairingPref("webgg.settings.autoWebHid", true),
  );
  const [localVirtualMode, setLocalVirtualMode] = useState<boolean>(() =>
    readPairingPref("webgg.pairing.virtualMode", false),
  );
  const autoReconnect = controlledAutoReconnect ?? localAutoReconnect;
  const virtualMode = controlledVirtualMode ?? localVirtualMode;

  const PAIRING_ORDER: readonly string[] = [
    ...REFERENCE_ORDER.slice(0, 4),
    "mouse-aerox5-wireless",
  ];

  const detectedRows: readonly PairingDeviceRow[] = [...devices]
    .filter((d) => d.family !== "controller-dualsense" && d.family !== "mousemat-qck-prism")
    .sort((a, b) => {
      const ia = PAIRING_ORDER.indexOf(a.family ?? "");
      const ib = PAIRING_ORDER.indexOf(b.family ?? "");
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .slice(0, 6)
    .map((d) => {
      const cat = resolveDeviceCategory(d.family, d.category);
      const mappedCat: PairingDeviceRow["category"] =
        cat === "keyboard"
          ? "keyboard"
          : cat === "headset"
            ? "headset"
            : cat === "speaker"
              ? "speaker"
              : "mouse";
      return {
        id: d.logicalId,
        logicalId: d.logicalId,
        name: d.displayName,
        transportLabel:
          d.family === "headset-nova-pro"
            ? "OLED DAC"
            : d.family === "audio-arena-9"
              ? "5.1 USB"
              : d.activeMode === "wired"
                ? "USB-C"
                : "2.4GHz Alıcı",
        category: mappedCat,
      };
    });

  const filteredRows = detectedRows.filter((row) => {
    if (filter !== "all" && row.category !== filter) return false;
    if (searchQuery.trim() && !row.name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const filterPills: readonly { readonly id: PairingFilterId; readonly label: string }[] = [
    { id: "all", label: locale === "tr" ? "Tümü" : "All" },
    { id: "mouse", label: "Mouse" },
    { id: "keyboard", label: locale === "tr" ? "Klavye" : "Keyboard" },
    { id: "headset", label: locale === "tr" ? "Kulaklık & DAC" : "Headset & DAC" },
    { id: "speaker", label: locale === "tr" ? "Hoparlör" : "Speaker" },
  ];

  return (
    <section
      aria-label={locale === "tr" ? "WebHID Eşleştirme" : "WebHID Pairing"}
      className="space-y-3 pb-2"
    >
      <SecondaryContextCapsule
        leftBadge={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <Usb className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
            <span className="text-muted">{locale === "tr" ? "PROTOKOL:" : "PROTOCOL:"}</span>
            <span>USB-C & Quantum 2.0 (0x1038)</span>
          </span>
        }
        centerPills={
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
              {locale === "tr" ? "AYGIT FİLTRESİ" : "DEVICE FILTER"}
            </span>
            {filterPills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === pill.id
                    ? "border-white/30 bg-white/[0.1] text-foreground"
                    : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground hover:bg-white/[0.08]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        }
        rightAction={
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-3 text-[11px] border-white/15 bg-white/[0.05]"
            onPress={() => {
              const next = !virtualMode;
              setLocalVirtualMode(next);
              writePairingPref("webgg.pairing.virtualMode", next);
              onToggleVirtualMode?.(next);
              onScanGranted();
            }}
          >
            {locale === "tr" ? "3D SİMÜLASYON TESTİ" : "3D SIMULATION TEST"}
          </Button>
        }
      />

      <SpatialHardwareStage
        leaders={<SpatialLeaderOverlay variant="pairing" />}
        leftColumn={
          <div className="card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
              <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                {locale === "tr"
                  ? "ALGILANAN WEBHID AYGITLARI (0x1038)"
                  : "DETECTED WEBHID DEVICES (0x1038)"}
              </h3>
            </div>

            <div className="divide-y divide-white/[0.07]">
              {filteredRows.length === 0 && (
                <p className="py-4 text-xs text-muted leading-relaxed">
                  {locale === "tr"
                    ? "Henüz WebHID izni verilmiş veya bağlı cihaz yok. Aşağıdaki butondan tarayıcı eşleştirme iznini açın."
                    : "No WebHID-authorized devices connected yet. Click the button below to grant browser HID access."}
                </p>
              )}
              {filteredRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => {
                    if (row.logicalId) onOpenFocus(row.logicalId);
                    else onConnectPrimary();
                  }}
                  className="w-full py-2.5 px-1 flex items-center justify-between gap-2 text-left bg-transparent border-0 hover:bg-white/[0.04] rounded-lg transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-7 w-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-muted shrink-0">
                      {row.category === "mouse" ? (
                        <Mouse className="h-4 w-4" aria-hidden="true" />
                      ) : row.category === "keyboard" ? (
                        <Keyboard className="h-4 w-4" aria-hidden="true" />
                      ) : row.category === "headset" ? (
                        <Headphones className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Speaker className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">
                        {row.name}
                      </div>
                      <div className="text-[10px] text-muted">• {row.transportLabel}</div>
                    </div>
                  </div>
                  <span
                    className="h-2.5 w-2.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981] shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>

            <Button size="md" variant="primary" fullWidth onPress={onConnectPrimary}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {locale === "tr"
                  ? "Tarayıcı Eşleştirme İznini Aç"
                  : "Open Browser Pairing Permission"}
              </span>
            </Button>

            <p className="text-[10px] text-center text-muted pt-0.5">
              {locale === "tr"
                ? "WebHID API • Chromium v131+ Uyumlu"
                : "WebHID API • Chromium v131+ Compatible"}
            </p>
          </div>
        }
        centerStage={
          <div className="relative w-full h-[440px] flex items-center justify-center pointer-events-none select-none">
            {/* Concentric cyan radar rings + RF arcs */}
            <svg viewBox="0 0 560 400" className="w-[520px] h-[380px]" aria-hidden="true">
              <circle
                cx="275"
                cy="200"
                r="172"
                fill="none"
                stroke="rgba(34, 211, 238, 0.14)"
                strokeWidth="1"
              />
              <circle
                cx="275"
                cy="200"
                r="132"
                fill="none"
                stroke="rgba(34, 211, 238, 0.22)"
                strokeWidth="1"
              />
              <circle
                cx="275"
                cy="200"
                r="92"
                fill="none"
                stroke="rgba(34, 211, 238, 0.28)"
                strokeWidth="1"
              />
              {/* RF wireless signal waves */}
              <path
                d="M 285 95 A 55 55 0 0 1 345 140"
                fill="none"
                stroke="rgba(108, 99, 255, 0.55)"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M 292 75 A 78 78 0 0 1 372 135"
                fill="none"
                stroke="rgba(108, 99, 255, 0.35)"
                strokeWidth="4"
                strokeLinecap="round"
              />
              {/* Braided USB-C cable extending under right card */}
              <path
                d="M 350 265 C 405 220, 455 150, 545 80"
                fill="none"
                stroke="#1e2430"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M 350 265 C 405 220, 455 150, 545 80"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
              {/* USB-C Plug */}
              <g transform="translate(335, 258) rotate(-32)">
                <rect x="-42" y="-12" width="26" height="24" rx="5" fill="#94a3b8" />
                <rect
                  x="-18"
                  y="-18"
                  width="54"
                  height="36"
                  rx="8"
                  fill="#191e28"
                  stroke="rgba(255,255,255,0.18)"
                />
              </g>
              {/* Diagonal SteelSeries 2.4GHz USB-C Dongle */}
              <g transform="translate(245, 195) rotate(-34)">
                <rect x="-20" y="-58" width="40" height="32" rx="4" fill="#cbd5e1" />
                <rect
                  x="-76"
                  y="-30"
                  width="152"
                  height="72"
                  rx="18"
                  fill="#171b24"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.5"
                />
                <text
                  x="0"
                  y="11"
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.52)"
                  fontSize="16"
                  fontWeight="700"
                  letterSpacing="0.5"
                >
                  steelseries
                </text>
              </g>
            </svg>
          </div>
        }
        rightColumn={
          <>
            <div className="card p-3.5 space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr" ? "ONBOARD BELLEK & PROTOKOL" : "ONBOARD MEMORY & PROTOCOL"}
                </h3>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-[10px] font-medium text-[#6C63FF] hover:text-foreground transition-colors cursor-pointer"
                  >
                    {locale === "tr" ? "Ayarlar" : "Settings"}
                  </button>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.06]">
                  <span className="text-foreground/90">
                    {locale === "tr"
                      ? `Doğrudan Flash Yazma: ${directFlashWrite ? "Etkin" : "Kapalı"}`
                      : `Direct Flash Write: ${directFlashWrite ? "Enabled" : "Off"}`}
                  </span>
                  <HeroSwitch
                    label=""
                    ariaLabel={locale === "tr" ? "Doğrudan Flash Yazma" : "Direct Flash Write"}
                    checked={directFlashWrite}
                    onChange={(next) => {
                      setDirectFlashWrite(next);
                      writePairingPref("webgg.pairing.directFlashWrite", next);
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.06]">
                  <span className="text-foreground/90">
                    {locale === "tr"
                      ? `Otomatik Yeniden Bağlanma: ${autoReconnect ? "Açık" : "Kapalı"}`
                      : `Auto Reconnect: ${autoReconnect ? "On" : "Off"}`}
                  </span>
                  <HeroSwitch
                    label=""
                    ariaLabel={locale === "tr" ? "Otomatik Yeniden Bağlanma" : "Auto Reconnect"}
                    checked={autoReconnect}
                    onChange={(next) => {
                      setLocalAutoReconnect(next);
                      writePairingPref("webgg.settings.autoWebHid", next);
                      onToggleAutoReconnect?.(next);
                      if (next) onScanGranted();
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.06]">
                  <span className="text-foreground/90">
                    {locale === "tr"
                      ? "Quantum 2.0 4000 Hz Eşleyici"
                      : "Quantum 2.0 4000 Hz Pairing"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md border border-white/15 bg-white/[0.05] text-[10px] font-semibold text-foreground">
                    {locale === "tr" ? "Aktif" : "Active"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 py-0.5">
                  <span className="text-foreground/90">
                    {locale === "tr" ? "Yoklama Frekansı" : "Polling Rate"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md border border-white/15 bg-white/[0.05] text-[10px] font-mono font-semibold text-foreground">
                    1000 Hz
                  </span>
                </div>
              </div>
            </div>

            <div className="card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr" ? "3D SİMÜLASYON MODU" : "3D SIMULATION MODE"}
                </h3>
              </div>

              <p className="text-[11px] text-muted leading-relaxed">
                {locale === "tr"
                  ? "Fiziksel Cihaz Olmadan Sanal Stüdyoyu Dene"
                  : "Try the Virtual Studio Without Physical Hardware"}
              </p>

              <div className="flex items-center justify-between gap-2">
                <HeroSwitch
                  label={locale === "tr" ? "Sanal Mod" : "Virtual Mode"}
                  checked={virtualMode}
                  onChange={(next) => {
                    setLocalVirtualMode(next);
                    writePairingPref("webgg.pairing.virtualMode", next);
                    onToggleVirtualMode?.(next);
                    onScanGranted();
                  }}
                />
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-muted pt-0.5">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                <span>{locale === "tr" ? "Demo Cihazlar Hazır" : "Demo Devices Ready"}</span>
              </div>
            </div>
          </>
        }
      />

      <BottomActionCapsule
        leftContent={
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
              <span>
                {locale === "tr" ? "USB Kapısı Dinleniyor: Aktif" : "USB Port Listening: Active"}
              </span>
            </span>
            <span className="text-muted">•</span>
            <span className="text-muted">
              {locale === "tr"
                ? `Demo Modu: ${virtualMode ? "Açık" : "Kapalı"}`
                : `Demo Mode: ${virtualMode ? "On" : "Off"}`}
            </span>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-[11px] border-white/15 bg-white/[0.05]"
              onPress={onScanGranted}
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>{locale === "tr" ? "Yenile" : "Refresh"}</span>
            </Button>
          </div>
        }
        primaryLabel={locale === "tr" ? "Cihaz Eşleştir" : "Pair Device"}
        onPrimaryAction={onConnectPrimary}
      />
    </section>
  );
}

export interface StudioSlotProps {
  readonly customSonarStudio?: ReactNode | undefined;
  readonly customPrismStudio?: ReactNode | undefined;
  readonly customMomentsStudio?: ReactNode | undefined;
  readonly customAimStudio?: ReactNode | undefined;
  readonly sonarConnectedDevices?: readonly SonarConnectedAudioDevice[] | undefined;
  readonly onApplySonarDacEq?:
    | ((logicalId: string, bands10Db: readonly number[], presetName: string) => void)
    | undefined;
  readonly prismTemplateId?: PrismTemplateId | undefined;
  readonly prismPlacements?: readonly DeviceDeskPlacement[] | undefined;
  readonly prismStreamingActive?: boolean | undefined;
  readonly onSelectPrismTemplate?: ((templateId: PrismTemplateId) => void) | undefined;
  readonly onUpdatePrismPlacements?:
    | ((placements: readonly DeviceDeskPlacement[]) => void)
    | undefined;
  readonly onPushPrismSpatialFrame?:
    | ((colorsByLogicalId: ReadonlyMap<string, RgbTriplet>) => void)
    | undefined;
  readonly onTogglePrismStreaming?: ((active: boolean) => void) | undefined;
  readonly aimConnectedMice?: readonly AimConnectedMouse[] | undefined;
  readonly onApplyDpiToMouse?: ((logicalId: string, dpi: number) => void) | undefined;
  readonly batteryHistory?: readonly BatteryHealthSampleRecord[] | undefined;
  readonly byosDirectoryName?: string | null | undefined;
  readonly byosLastSyncedAt?: string | null | undefined;
  readonly googleDriveClientId?: string | undefined;
  readonly googleDriveConnected?: boolean | undefined;
  readonly googleDriveLastSyncedAt?: string | null | undefined;
  readonly googleDriveMediaFiles?:
    | readonly import("@webgg/core").GoogleDriveMediaFileRecord[]
    | undefined;
  readonly onRecordBatterySnapshot?: (() => Promise<void> | void) | undefined;
  readonly onClearBatteryHistory?: (() => Promise<void> | void) | undefined;
  readonly onConnectByosDirectory?: (() => Promise<void> | void) | undefined;
  readonly onPushByosSnapshot?: (() => Promise<void> | void) | undefined;
  readonly onPullByosSnapshot?: (() => Promise<void> | void) | undefined;
  readonly onSetGoogleDriveClientId?: ((clientId: string) => void) | undefined;
  readonly onConnectGoogleDrive?: (() => Promise<void> | void) | undefined;
  readonly onDisconnectGoogleDrive?: (() => void) | undefined;
  readonly onPushGoogleDriveSnapshot?: (() => Promise<void> | void) | undefined;
  readonly onPullGoogleDriveSnapshot?: (() => Promise<void> | void) | undefined;
  readonly onUploadGoogleDriveMediaFile?:
    | ((file: File, folder: "Moments" | "Media") => Promise<void> | void)
    | undefined;
  readonly onUploadClipToGoogleDrive?:
    | ((blob: Blob, fileName: string) => Promise<void> | void)
    | undefined;
  readonly notifications?: readonly WebGGNotificationItem[] | undefined;
  readonly unreadNotificationCount?: number | undefined;
  readonly onMarkNotificationsRead?: (() => void) | undefined;
  readonly onClearNotifications?: (() => void) | undefined;
}

function deriveConnectedMice(devices: readonly BentoDeviceCardItem[]): AimConnectedMouse[] {
  const out: AimConnectedMouse[] = [];
  for (const dev of devices) {
    if (
      dev.family === "mouse-aerox3-gen2" ||
      dev.family === "mouse-aerox5-wireless" ||
      dev.family === "mouse-sensei-pro" ||
      dev.family === "mouse-rival-pro"
    ) {
      out.push({
        logicalId: dev.logicalId,
        displayName: dev.displayName,
        maxDpi:
          dev.family === "mouse-sensei-pro" || dev.family === "mouse-rival-pro"
            ? 65000
            : dev.family === "mouse-aerox3-gen2"
              ? 26000
              : 18000,
        currentDpi: 1600,
      });
    }
  }
  return out;
}

function deriveConnectedAudioDevices(
  devices: readonly BentoDeviceCardItem[],
): SonarConnectedAudioDevice[] {
  const out: SonarConnectedAudioDevice[] = [];
  for (const dev of devices) {
    if (dev.family === "headset-nova-pro" || dev.family === "audio-arena-9") {
      out.push({
        logicalId: dev.logicalId,
        displayName: dev.displayName,
        family: dev.family,
        currentBands10Db: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      });
    }
  }
  return out;
}

function StudioNavModuleView({
  locale,
  activeNav,
  devices,
  streamingPolicy = "smartBattery",
  onStreamingPolicyChange,
  onBackToDevices,
  dualSenseTelemetry,
  dualSenseCalibration,
  studioProps,
}: {
  readonly locale: Locale;
  readonly activeNav: CockpitNavSection;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onBackToDevices: () => void;
  readonly dualSenseTelemetry: DualSenseInputTelemetry | null;
  readonly dualSenseCalibration: DualSenseCalibrationData | null;
  readonly studioProps: StudioSlotProps;
}) {
  const [fallbackTemplate, setFallbackTemplate] = useState<PrismTemplateId>("rainbow_wave");
  const [fallbackPlacements, setFallbackPlacements] = useState<DeviceDeskPlacement[]>(() =>
    buildDefaultDeskPlacementsFallback(devices),
  );
  const [fallbackStreamingActive, setFallbackStreamingActive] = useState(false);

  if (activeNav === "sonar") {
    if (studioProps.customSonarStudio) return <>{studioProps.customSonarStudio}</>;
    const audioDevices = studioProps.sonarConnectedDevices ?? deriveConnectedAudioDevices(devices);
    return (
      <Suspense fallback={<StudioLoadingFallback locale={locale} />}>
        <LazySonarStudioView
          locale={locale}
          connectedAudioDevices={audioDevices}
          onApplyToHardwareDac={studioProps.onApplySonarDacEq ?? (() => undefined)}
          onBackToDevices={onBackToDevices}
        />
      </Suspense>
    );
  }

  if (activeNav === "prism") {
    if (studioProps.customPrismStudio) return <>{studioProps.customPrismStudio}</>;
    return (
      <Suspense fallback={<StudioLoadingFallback locale={locale} />}>
        <LazyPrismSyncStudioView
          locale={locale}
          devices={devices}
          activeTemplateId={studioProps.prismTemplateId ?? fallbackTemplate}
          placements={studioProps.prismPlacements ?? fallbackPlacements}
          streamingPolicy={streamingPolicy}
          streamingActive={studioProps.prismStreamingActive ?? fallbackStreamingActive}
          onSelectTemplate={(tpl) => {
            setFallbackTemplate(tpl);
            studioProps.onSelectPrismTemplate?.(tpl);
          }}
          onUpdatePlacements={(next) => {
            setFallbackPlacements([...next]);
            studioProps.onUpdatePrismPlacements?.(next);
          }}
          onPushSpatialRgbFrame={studioProps.onPushPrismSpatialFrame}
          onChangeStreamingPolicy={onStreamingPolicyChange ?? (() => undefined)}
          onToggleStreaming={(active) => {
            setFallbackStreamingActive(active);
            studioProps.onTogglePrismStreaming?.(active);
          }}
          onBackToDevices={onBackToDevices}
        />
      </Suspense>
    );
  }

  if (activeNav === "moments") {
    if (studioProps.customMomentsStudio) return <>{studioProps.customMomentsStudio}</>;
    return (
      <Suspense fallback={<StudioLoadingFallback locale={locale} />}>
        <LazyMomentsStudioView
          locale={locale}
          onBackToDevices={onBackToDevices}
          googleDriveConnected={studioProps.googleDriveConnected}
          onUploadClipToGoogleDrive={studioProps.onUploadClipToGoogleDrive}
        />
      </Suspense>
    );
  }

  if (activeNav === "aimTools") {
    if (studioProps.customAimStudio) return <>{studioProps.customAimStudio}</>;
    const connectedMice = studioProps.aimConnectedMice ?? deriveConnectedMice(devices);
    return (
      <Suspense fallback={<StudioLoadingFallback locale={locale} />}>
        <LazyAimAndSensorStudioView
          locale={locale}
          connectedMice={connectedMice}
          onApplyDpiToMouse={studioProps.onApplyDpiToMouse ?? (() => undefined)}
          dualSenseTelemetry={dualSenseTelemetry}
          dualSenseCalibration={dualSenseCalibration}
          onBackToDevices={onBackToDevices}
        />
      </Suspense>
    );
  }

  return null;
}

const REFERENCE_ORDER: readonly string[] = [
  "mouse-aerox3-gen2",
  "keyboard-apex-pro-gen3",
  "headset-nova-pro",
  "audio-arena-9",
  "mousemat-qck-prism",
];

function cardTitleUppercase(dev: BentoDeviceCardItem): string {
  if (dev.family === "keyboard-apex-pro-gen3") return "APEX PRO TKL WIRELESS";
  return dev.displayName.toLocaleUpperCase("en-US");
}

function cardSubtitleForDevice(dev: BentoDeviceCardItem, locale: Locale): string {
  switch (dev.family) {
    case "mouse-aerox3-gen2":
      return "3000 DPI • 4000 Hz";
    case "mouse-aerox5-wireless":
      return locale === "tr" ? "1200 DPI • 9 Düğme" : "1200 DPI • 9 Buttons";
    case "mouse-sensei-pro":
    case "mouse-rival-pro":
      return "65K CPI • 8000 Hz UWB";
    case "keyboard-apex-pro-gen3":
      return "0.9 mm • Rapid Trigger";
    case "audio-arena-9":
      return locale === "tr" ? "5.1 Surround • Aktif" : "5.1 Surround • Active";
    case "mousemat-qck-prism":
      return locale === "tr" ? "2 Bölgeli Prism RGB" : "2-Zone Prism RGB";
    default:
      return dev.firmware ? `FW ${dev.firmware}` : "WebHID • Ready";
  }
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
  customLoadouts,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onApplyScenePreset,
  onApplyLoadout,
  onCreateLoadout,
  onDeleteLoadout,
  onImportLoadouts,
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
  onConnectDualSense,
  dualSenseTelemetry = null,
  dualSenseCalibration = null,
  customSonarStudio,
  customPrismStudio,
  customMomentsStudio,
  customAimStudio,
  sonarConnectedDevices,
  onApplySonarDacEq,
  prismTemplateId,
  prismPlacements,
  prismStreamingActive,
  onSelectPrismTemplate,
  onUpdatePrismPlacements,
  onPushPrismSpatialFrame,
  onTogglePrismStreaming,
  aimConnectedMice,
  onApplyDpiToMouse,
  batteryHistory,
  byosDirectoryName,
  byosLastSyncedAt,
  googleDriveClientId,
  googleDriveConnected,
  googleDriveLastSyncedAt,
  googleDriveMediaFiles,
  onRecordBatterySnapshot,
  onClearBatteryHistory,
  onConnectByosDirectory,
  onPushByosSnapshot,
  onPullByosSnapshot,
  onSetGoogleDriveClientId,
  onConnectGoogleDrive,
  onDisconnectGoogleDrive,
  onPushGoogleDriveSnapshot,
  onPullGoogleDriveSnapshot,
  onUploadGoogleDriveMediaFile,
  onUploadClipToGoogleDrive,
  notifications,
  unreadNotificationCount,
  onMarkNotificationsRead,
  onClearNotifications,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly allDevices?: readonly BentoDeviceCardItem[] | undefined;
  readonly activeNav?: CockpitNavSection | undefined;
  readonly activeScenePreset?: ScenePresetId | string | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly customLoadouts?: readonly QuickSetLoadoutRecord[] | undefined;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onApplyScenePreset?: ((presetId: ScenePresetId) => void) | undefined;
  readonly onApplyLoadout?: ((loadout: QuickSetLoadoutRecord) => void) | undefined;
  readonly onCreateLoadout?: ((loadout: QuickSetLoadoutRecord) => void) | undefined;
  readonly onDeleteLoadout?: ((loadoutId: string) => void) | undefined;
  readonly onImportLoadouts?: ((loadouts: readonly QuickSetLoadoutRecord[]) => void) | undefined;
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
  readonly onConnectDualSense?: (() => void) | undefined;
  readonly dualSenseTelemetry?: DualSenseInputTelemetry | null | undefined;
  readonly dualSenseCalibration?: DualSenseCalibrationData | null | undefined;
} & StudioSlotProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const sidebarDevices = allDevices ?? devices;
  const isStudioNav =
    activeNav === "prism" ||
    activeNav === "sonar" ||
    activeNav === "moments" ||
    activeNav === "aimTools";

  const dualSenseDevice = devices.find((d) => d.family === "controller-dualsense") ?? null;
  const nonControllerDevices = devices.filter((d) => d.family !== "controller-dualsense");
  const aerox5Device =
    nonControllerDevices.find((d) => d.family === "mouse-aerox5-wireless") ?? null;
  const keepAerox5InBottomCapsule = nonControllerDevices.length >= 6 && aerox5Device !== null;

  const baseGridDevices = keepAerox5InBottomCapsule
    ? nonControllerDevices.filter((d) => d.family !== "mouse-aerox5-wireless")
    : nonControllerDevices;

  const hasAllFiveCore = REFERENCE_ORDER.every((fam) =>
    baseGridDevices.some((d) => d.family === fam),
  );
  const orderedGridDevices = hasAllFiveCore
    ? [...baseGridDevices].sort((a, b) => {
        const ia = REFERENCE_ORDER.indexOf(a.family ?? "");
        const ib = REFERENCE_ORDER.indexOf(b.family ?? "");
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
    : baseGridDevices;

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const visibleGridDevices = trimmedQuery
    ? orderedGridDevices.filter((d) => d.displayName.toLowerCase().includes(trimmedQuery))
    : orderedGridDevices;

  return (
    <CockpitShell
      locale={locale}
      theme={theme}
      devices={sidebarDevices}
      activeNav={activeNav}
      focusedLogicalId={null}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onSelectNav={onSelectNav ?? (() => undefined)}
      onSelectDevice={onSelectDevice ?? onOpenFocus}
      onOpenDrawer={onOpenDrawer}
      onLocaleChange={onLocaleChange}
      onThemeChange={onThemeChange}
      notifications={notifications}
      unreadNotificationCount={unreadNotificationCount}
      onMarkNotificationsRead={onMarkNotificationsRead}
      onClearNotifications={onClearNotifications}
      headingLabel={translate(locale, "web.brandTitle")}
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
          activeScenePreset={
            activeScenePreset === "fps" ||
            activeScenePreset === "productivity" ||
            activeScenePreset === "silent"
              ? activeScenePreset
              : null
          }
          streamingPolicy={streamingPolicy}
          batteryHistory={batteryHistory}
          byosDirectoryName={byosDirectoryName}
          byosLastSyncedAt={byosLastSyncedAt}
          googleDriveClientId={googleDriveClientId}
          googleDriveConnected={googleDriveConnected}
          googleDriveLastSyncedAt={googleDriveLastSyncedAt}
          googleDriveMediaFiles={googleDriveMediaFiles}
          onRecordBatterySnapshot={onRecordBatterySnapshot}
          onClearBatteryHistory={onClearBatteryHistory}
          onConnectByosDirectory={onConnectByosDirectory}
          onPushByosSnapshot={onPushByosSnapshot}
          onPullByosSnapshot={onPullByosSnapshot}
          onSetGoogleDriveClientId={onSetGoogleDriveClientId}
          onConnectGoogleDrive={onConnectGoogleDrive}
          onDisconnectGoogleDrive={onDisconnectGoogleDrive}
          onPushGoogleDriveSnapshot={onPushGoogleDriveSnapshot}
          onPullGoogleDriveSnapshot={onPullGoogleDriveSnapshot}
          onUploadGoogleDriveMediaFile={onUploadGoogleDriveMediaFile}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
          onApplyScenePreset={onApplyScenePreset}
          onStreamingPolicyChange={onStreamingPolicyChange}
          onOpenDrawer={onOpenDrawer}
        />
      ) : activeNav === "pairing" ? (
        <WebHidPairingView
          locale={locale}
          devices={sidebarDevices}
          searchQuery={searchQuery}
          onConnectPrimary={onConnectPrimary}
          onScanGranted={onScanGranted}
          onOpenFocus={onOpenFocus}
          onOpenSettings={onSelectNav ? () => onSelectNav("settings") : undefined}
        />
      ) : activeNav === "controllerPreview" ? (
        <DualSensePreviewPanel
          locale={locale}
          onBackToDevices={() => onSelectNav?.("overview")}
          onConnectDualSense={onConnectDualSense}
        />
      ) : isStudioNav ? (
        <StudioNavModuleView
          locale={locale}
          activeNav={activeNav}
          devices={sidebarDevices}
          streamingPolicy={streamingPolicy}
          onStreamingPolicyChange={onStreamingPolicyChange}
          onBackToDevices={() => onSelectNav?.("overview")}
          dualSenseTelemetry={dualSenseTelemetry}
          dualSenseCalibration={dualSenseCalibration}
          studioProps={{
            customSonarStudio,
            customPrismStudio,
            customMomentsStudio,
            customAimStudio,
            sonarConnectedDevices,
            onApplySonarDacEq,
            prismTemplateId,
            prismPlacements,
            prismStreamingActive,
            onSelectPrismTemplate,
            onUpdatePrismPlacements,
            onPushPrismSpatialFrame,
            onTogglePrismStreaming,
            aimConnectedMice,
            onApplyDpiToMouse,
            googleDriveConnected,
            onUploadClipToGoogleDrive,
          }}
        />
      ) : (
        <section aria-label={translate(locale, "web.bentoTitle")} className="space-y-3 pb-2">
          <div className="webgg-ov-grid">
            <div className="space-y-3 min-w-0">
              {onApplyScenePreset && (
                <ScenePresetsBar
                  locale={locale}
                  variant="capsule"
                  activePreset={activeScenePreset}
                  customLoadouts={customLoadouts}
                  onApplyScenePreset={onApplyScenePreset}
                  onApplyLoadout={onApplyLoadout}
                  onCreateLoadout={onCreateLoadout}
                  onDeleteLoadout={onDeleteLoadout}
                  onImportLoadouts={onImportLoadouts}
                  onConnectPrimary={onConnectPrimary}
                  onOpenPairing={onSelectNav ? () => onSelectNav("pairing") : onConnectPrimary}
                />
              )}

              {devices.length === 0 ? (
                <Card className="p-6">
                  <Card.Content>
                    <p className="text-sm text-muted">{translate(locale, "web.bentoEmpty")}</p>
                  </Card.Content>
                </Card>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {visibleGridDevices.map((dev) => {
                      const novaHeadsetOff =
                        dev.family === "headset-nova-pro" &&
                        dev.sleeping &&
                        (dev.batteryPercent === null || dev.batteryPercent === 0);
                      const lowBat =
                        !novaHeadsetOff &&
                        dev.batteryPercent !== null &&
                        dev.batteryPercent < 15 &&
                        !dev.isCharging;
                      const amberBat =
                        !lowBat &&
                        dev.batteryPercent !== null &&
                        dev.batteryPercent <= 40 &&
                        !dev.isCharging;
                      const category = resolveDeviceCategory(dev.family, dev.category);
                      const isNova = dev.family === "headset-nova-pro";
                      const isApex = dev.family === "keyboard-apex-pro-gen3";

                      return (
                        <article key={dev.logicalId} className="webgg-ov-card gap-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <h3
                                lang="en"
                                className="text-[13px] font-bold tracking-[0.04em] leading-tight truncate text-foreground"
                              >
                                {cardTitleUppercase(dev)}
                              </h3>
                              {isNova ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-muted">
                                    <span
                                      className="h-1.5 w-1.5 rounded-full bg-slate-400"
                                      aria-hidden="true"
                                    />
                                    <span>ENGINE: {locale === "tr" ? "Düz" : "Flat"}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                    <span
                                      className="h-1.5 w-1.5 rounded-full bg-[#10B981]"
                                      aria-hidden="true"
                                    />
                                    <span>SONAR: {locale === "tr" ? "Aktif" : "Active"}</span>
                                  </span>
                                </div>
                              ) : (
                                <p className="text-[11px] font-medium text-muted tabular-nums">
                                  {cardSubtitleForDevice(dev, locale)}
                                </p>
                              )}
                            </div>

                            <div className="shrink-0 flex items-center gap-1.5">
                              {dev.ungrantedSiblingMode && onPairSibling && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-2 text-[10px] border border-white/12 bg-white/[0.04]"
                                  aria-label={`${translate(
                                    locale,
                                    dev.ungrantedSiblingMode === "wired"
                                      ? "web.pairSiblingWired"
                                      : "web.pairSiblingWireless",
                                  )} — ${dev.displayName}`}
                                  onPress={() => onPairSibling(dev.logicalId)}
                                >
                                  {dev.ungrantedSiblingMode === "wired" ? "+ USB-C" : "+ 2.4 GHz"}
                                </Button>
                              )}
                              {novaHeadsetOff ? (
                                <StatusPill tone="warn">
                                  {locale === "tr" ? "Kulaklık Kapalı" : "Headset Off"}
                                </StatusPill>
                              ) : dev.batteryPercent !== null ? (
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                    lowBat
                                      ? "border-danger/45 bg-danger/10 text-danger"
                                      : amberBat
                                        ? "border-[#F59E0B]/45 bg-[#F59E0B]/10 text-[#F59E0B]"
                                        : "border-[#10B981]/35 bg-[#10B981]/10 text-emerald-300"
                                  }`}
                                >
                                  <span
                                    className={`h-2 w-3 rounded-[2px] border ${
                                      lowBat
                                        ? "border-danger bg-danger/70"
                                        : amberBat
                                          ? "border-[#F59E0B] bg-[#F59E0B]/70"
                                          : "border-[#10B981] bg-[#10B981]/80"
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    %{dev.batteryPercent}
                                    {dev.isCharging ? " ⚡" : ""}
                                  </span>
                                </span>
                              ) : dev.isCharging ? (
                                <StatusPill tone="ok">
                                  {translate(locale, "web.chargingLabel")} ⚡
                                </StatusPill>
                              ) : category === "speaker" ? (
                                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-muted">
                                  5.1 USB
                                </span>
                              ) : category === "mousepad" ? (
                                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-muted">
                                  USB
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={`${dev.displayName} — ${translate(locale, "web.openFocus")}`}
                            onClick={() => onOpenFocus(dev.logicalId)}
                            className={`webgg-ov-media pointer-events-auto! bg-transparent border-0 cursor-pointer transition-transform duration-200 hover:scale-[1.03] ${isNova ? "translate-x-4 scale-110" : ""}`}
                          >
                            <DeviceProductImage
                              family={dev.family}
                              category={category}
                              imagePath={dev.imagePath}
                              displayName={dev.displayName}
                              sizeClass={
                                category === "mousepad"
                                  ? "h-36 w-full drop-shadow-[0_0_20px_rgba(56,189,248,0.45)]"
                                  : "h-40 w-full"
                              }
                              variant="floating"
                            />
                          </button>

                          <div className="space-y-1.5">
                            {dev.requiresFirstWriteConfirm === false && (
                              <span className="sr-only">
                                {translate(locale, "web.hardwareReadBadge")}
                              </span>
                            )}
                            {(dev.dirtyRam ||
                              dev.sleeping ||
                              dev.availableModes.length > 1 ||
                              dev.isWave3ReadOnly ||
                              dev.isUniversalReadOnly ||
                              dev.family === null) && (
                              <div className="flex flex-wrap items-center justify-start gap-1 text-[10px] text-muted">
                                {dev.availableModes.length > 1 && (
                                  <TransportSwitchPill
                                    locale={locale}
                                    activeMode={dev.activeMode}
                                    availableModes={dev.availableModes}
                                    onSelectMode={(mode) =>
                                      onSelectTransportMode(dev.logicalId, mode)
                                    }
                                  />
                                )}
                                {dev.dirtyRam && <StatusPill tone="warn">RAM Unsaved</StatusPill>}
                                {dev.sleeping && (
                                  <StatusPill tone="warn">
                                    {translate(locale, "web.sleepQueueBadge", {
                                      count: dev.queuedCount,
                                    })}
                                  </StatusPill>
                                )}
                                {dev.isWave3ReadOnly && (
                                  <StatusPill tone="warn">
                                    {translate(locale, "web.wave3PreviewBadge")}
                                  </StatusPill>
                                )}
                                {(dev.isUniversalReadOnly || dev.family === null) && (
                                  <StatusPill tone="neutral">
                                    {translate(locale, "catalog.readOnlyMetaBadge")}
                                    {dev.usbPidHex ? ` · ${dev.usbPidHex}` : ""}
                                  </StatusPill>
                                )}
                              </div>
                            )}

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

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <LiquidGlassPopoverMenu
                                placement="bottom start"
                                ariaLabel={`${dev.displayName} ${locale === "tr" ? "Yapılandırma Menüsü" : "Config Menu"}`}
                                trigger={
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="h-8! min-h-8! px-3! rounded-full! border-white/12! bg-white/[0.06]! hover:bg-white/[0.11]! text-xs text-foreground gap-1.5"
                                  >
                                    <span className="text-muted">
                                      {locale === "tr" ? "Yapılandırma:" : "Config:"}
                                    </span>
                                    <span className="font-semibold">
                                      {activeScenePreset
                                        ? activeScenePreset.toLocaleUpperCase("en-US")
                                        : isApex
                                          ? "Default 1"
                                          : "Default"}
                                    </span>
                                    <ChevronDown
                                      className="h-3.5 w-3.5 text-muted shrink-0"
                                      aria-hidden="true"
                                    />
                                  </Button>
                                }
                                items={[
                                  {
                                    id: "default",
                                    label: isApex ? "Default 1" : "Default",
                                    selected:
                                      !activeScenePreset || activeScenePreset === "productivity",
                                    onSelect: () => onApplyScenePreset?.("productivity"),
                                  },
                                  {
                                    id: "fps",
                                    label: "CS2 / Valorant (FPS)",
                                    selected: activeScenePreset === "fps",
                                    onSelect: () => onApplyScenePreset?.("fps"),
                                  },
                                  {
                                    id: "silent",
                                    label: "Apex Legends / Silent",
                                    selected: activeScenePreset === "silent",
                                    onSelect: () => onApplyScenePreset?.("silent"),
                                  },
                                  {
                                    id: "open-studio",
                                    label:
                                      locale === "tr" ? "Stüdyoda Düzenle →" : "Open in Studio →",
                                    onSelect: () => onOpenFocus(dev.logicalId),
                                  },
                                ]}
                              />

                              {dev.sleeping && dev.queuedCount > 0 && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="h-8 px-2.5 text-[11px] shrink-0"
                                  onPress={() => onFlushQueue(dev.logicalId)}
                                >
                                  {translate(locale, "web.flushQueue")}
                                </Button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}

                    {/* 6th Card: PRISM AYDINLATMA (always rendered when devices exist) */}
                    {(!trimmedQuery || "prism".includes(trimmedQuery)) && (
                      <article className="webgg-ov-card gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-[13px] font-bold tracking-[0.04em] leading-tight truncate text-foreground">
                              {locale === "tr" ? "PRISM AYDINLATMA" : "PRISM LIGHTING"}
                            </h3>
                            <p className="text-[11px] font-medium text-muted">
                              {locale === "tr" ? "Uzamsal RGB Senkronizasyon" : "Spatial RGB Sync"}
                            </p>
                          </div>

                          <span className="shrink-0 inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-muted">
                            {locale === "tr"
                              ? `${visibleGridDevices.length} Cihaz Senkron`
                              : `${visibleGridDevices.length} Devices Synced`}
                          </span>
                        </div>

                        <div className="webgg-ov-media">
                          <svg
                            viewBox="0 0 180 140"
                            className="h-36 w-40 drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient
                                id="webggDarkPrismL"
                                x1="0%"
                                y1="0%"
                                x2="100%"
                                y2="100%"
                              >
                                <stop offset="0%" stopColor="#1e293b" />
                                <stop offset="55%" stopColor="#0f172a" />
                                <stop offset="100%" stopColor="#0891b2" stopOpacity="0.65" />
                              </linearGradient>
                              <linearGradient
                                id="webggDarkPrismR"
                                x1="0%"
                                y1="0%"
                                x2="100%"
                                y2="100%"
                              >
                                <stop offset="0%" stopColor="#334155" />
                                <stop offset="55%" stopColor="#111827" />
                                <stop offset="100%" stopColor="#ea580c" stopOpacity="0.65" />
                              </linearGradient>
                              <linearGradient
                                id="webggDarkPrismB"
                                x1="0%"
                                y1="0%"
                                x2="100%"
                                y2="0%"
                              >
                                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
                                <stop offset="50%" stopColor="#0f172a" />
                                <stop offset="100%" stopColor="#ff5200" stopOpacity="0.55" />
                              </linearGradient>
                            </defs>
                            <ellipse
                              cx="90"
                              cy="122"
                              rx="64"
                              ry="12"
                              fill="rgba(56,189,248,0.12)"
                            />
                            <polygon
                              points="90,14 26,120 90,94"
                              fill="url(#webggDarkPrismL)"
                              stroke="rgba(56,189,248,0.45)"
                              strokeWidth="1"
                            />
                            <polygon
                              points="90,14 154,120 90,94"
                              fill="url(#webggDarkPrismR)"
                              stroke="rgba(255,140,66,0.45)"
                              strokeWidth="1"
                            />
                            <polygon
                              points="26,120 154,120 90,94"
                              fill="url(#webggDarkPrismB)"
                              stroke="rgba(255,255,255,0.2)"
                              strokeWidth="1"
                            />
                            <line
                              x1="90"
                              y1="14"
                              x2="90"
                              y2="94"
                              stroke="rgba(255,255,255,0.35)"
                              strokeWidth="1"
                            />
                          </svg>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectNav) {
                                onSelectNav("prism");
                              } else {
                                const rgbDev =
                                  devices.find((d) => d.family === "mousemat-qck-prism") ??
                                  devices[0];
                                if (rgbDev) onOpenFocus(rgbDev.logicalId);
                              }
                            }}
                            className="h-8 px-3 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.11] hover:border-white/30 transition-colors inline-flex items-center gap-2 text-xs text-foreground cursor-pointer"
                          >
                            <span className="text-muted">
                              {locale === "tr" ? "Yapılandırma:" : "Config:"}
                            </span>
                            <span className="font-semibold">Default</span>
                            <ChevronDown
                              className="h-3.5 w-3.5 text-muted shrink-0"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </article>
                    )}
                  </div>

                  {/* Compact Secondary Controller Strip for DualSense when attached */}
                  {dualSenseDevice && (
                    <div className="webgg-secondary-capsule px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full bg-[#10B981] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-foreground truncate">
                          {dualSenseDevice.displayName}
                        </span>
                        {dualSenseDevice.batteryPercent !== null && (
                          <span className="text-muted tabular-nums">
                            %{dualSenseDevice.batteryPercent}
                            {dualSenseDevice.isCharging ? " ⚡" : ""}
                          </span>
                        )}
                        {dualSenseDevice.requiresFirstWriteConfirm === false && (
                          <span className="sr-only">
                            {translate(locale, "web.hardwareReadBadge")}
                          </span>
                        )}
                        {dualSenseDevice.batteryPercent !== null &&
                          dualSenseDevice.batteryPercent < 15 &&
                          !dualSenseDevice.isCharging && (
                            <span className="sr-only">
                              {translate(locale, "web.lowBatteryAlert")}
                            </span>
                          )}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 px-3 text-[11px]"
                        aria-label={`${dualSenseDevice.displayName} — ${translate(locale, "web.openFocus")}`}
                        onPress={() => onOpenFocus(dualSenseDevice.logicalId)}
                      >
                        {translate(locale, "web.openFocus")}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            <BottomActionCapsule
              leftContent={
                <div className="flex flex-wrap items-center gap-2.5">
                  {keepAerox5InBottomCapsule && aerox5Device && (
                    <button
                      type="button"
                      aria-label={`${aerox5Device.displayName} — ${translate(locale, "web.openFocus")}`}
                      onClick={() => onOpenFocus(aerox5Device.logicalId)}
                      className="h-8 px-3 rounded-full border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-muted hover:text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Mouse className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-foreground">{aerox5Device.displayName}</strong>
                      </span>
                    </button>
                  )}

                  <span className="text-[11px] text-muted">
                    {locale === "tr" ? "Otomatik WebHID:" : "Auto WebHID:"}{" "}
                    <strong className="text-foreground">{locale === "tr" ? "Açık" : "On"}</strong>
                  </span>

                  <button
                    type="button"
                    aria-label={translate(locale, "web.scanGranted")}
                    onClick={onScanGranted}
                    className="h-8 w-8 rounded-full border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] text-muted hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              }
              primaryLabel={locale === "tr" ? "Yeni Cihaz Bağla" : "Connect New Device"}
              onPrimaryAction={() => {
                if (onSelectNav) onSelectNav("pairing");
                else onConnectPrimary();
              }}
            />
          </div>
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
  streamingPolicy,
  onStreamingPolicyChange,
  dirtyRam,
  activeSlot,
  canUndo = false,
  hideDefaultDock = false,
  bottomDock,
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
  onConnectPrimary,
  onScanGranted,
  onConnectDualSense,
  dualSenseTelemetry = null,
  dualSenseCalibration = null,
  customSonarStudio,
  customPrismStudio,
  customMomentsStudio,
  customAimStudio,
  sonarConnectedDevices,
  onApplySonarDacEq,
  prismTemplateId,
  prismPlacements,
  prismStreamingActive,
  onSelectPrismTemplate,
  onUpdatePrismPlacements,
  onPushPrismSpatialFrame,
  onTogglePrismStreaming,
  aimConnectedMice,
  onApplyDpiToMouse,
  batteryHistory,
  byosDirectoryName,
  byosLastSyncedAt,
  googleDriveClientId,
  googleDriveConnected,
  googleDriveLastSyncedAt,
  googleDriveMediaFiles,
  onRecordBatterySnapshot,
  onClearBatteryHistory,
  onConnectByosDirectory,
  onPushByosSnapshot,
  onPullByosSnapshot,
  onSetGoogleDriveClientId,
  onConnectGoogleDrive,
  onDisconnectGoogleDrive,
  onPushGoogleDriveSnapshot,
  onPullGoogleDriveSnapshot,
  onUploadGoogleDriveMediaFile,
  onUploadClipToGoogleDrive,
  notifications,
  unreadNotificationCount,
  onMarkNotificationsRead,
  onClearNotifications,
  children,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly device: BentoDeviceCardItem;
  readonly allDevices?: readonly BentoDeviceCardItem[] | undefined;
  readonly activeNav?: CockpitNavSection | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly dirtyRam: boolean;
  readonly activeSlot: number;
  readonly canUndo?: boolean | undefined;
  readonly hideDefaultDock?: boolean | undefined;
  readonly bottomDock?: ReactNode | undefined;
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
  readonly onConnectPrimary?: (() => void) | undefined;
  readonly onScanGranted?: (() => void) | undefined;
  readonly onConnectDualSense?: (() => void) | undefined;
  readonly dualSenseTelemetry?: DualSenseInputTelemetry | null | undefined;
  readonly dualSenseCalibration?: DualSenseCalibrationData | null | undefined;
  readonly children: ReactNode;
} & StudioSlotProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const sidebarDevices = allDevices ?? [device];
  const isStudioNav =
    activeNav === "prism" ||
    activeNav === "sonar" ||
    activeNav === "moments" ||
    activeNav === "aimTools";
  const detailStatusStrip =
    activeNav === "devices" &&
    (device.availableModes.length > 1 ||
      device.ungrantedSiblingMode ||
      device.sleeping ||
      device.batteryPercent !== null ||
      device.isCharging) ? (
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
        <div className="flex flex-wrap items-center gap-2">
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
        <div className="flex items-center gap-2">
          {device.firmware && (
            <span className="font-mono text-[11px] tabular-nums text-muted">
              FW {device.firmware}
            </span>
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
        </div>
      </div>
    ) : null;

  return (
    <CockpitShell
      locale={locale}
      theme={theme}
      devices={sidebarDevices}
      activeNav={activeNav}
      focusedLogicalId={device.logicalId}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onBack={onBackToBento}
      onOpenDrawer={onOpenDrawer}
      onLocaleChange={onLocaleChange}
      onThemeChange={onThemeChange}
      notifications={notifications}
      unreadNotificationCount={unreadNotificationCount}
      onMarkNotificationsRead={onMarkNotificationsRead}
      onClearNotifications={onClearNotifications}
      detailStatusStrip={detailStatusStrip}
      headingLabel={device.displayName}
      onSelectNav={
        onSelectNav ??
        ((sec) => {
          if (sec === "overview") onBackToBento();
        })
      }
      onSelectDevice={onSelectDevice ?? (() => undefined)}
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
          batteryHistory={batteryHistory}
          byosDirectoryName={byosDirectoryName}
          byosLastSyncedAt={byosLastSyncedAt}
          googleDriveClientId={googleDriveClientId}
          googleDriveConnected={googleDriveConnected}
          googleDriveLastSyncedAt={googleDriveLastSyncedAt}
          googleDriveMediaFiles={googleDriveMediaFiles}
          onRecordBatterySnapshot={onRecordBatterySnapshot}
          onClearBatteryHistory={onClearBatteryHistory}
          onConnectByosDirectory={onConnectByosDirectory}
          onPushByosSnapshot={onPushByosSnapshot}
          onPullByosSnapshot={onPullByosSnapshot}
          onSetGoogleDriveClientId={onSetGoogleDriveClientId}
          onConnectGoogleDrive={onConnectGoogleDrive}
          onDisconnectGoogleDrive={onDisconnectGoogleDrive}
          onPushGoogleDriveSnapshot={onPushGoogleDriveSnapshot}
          onPullGoogleDriveSnapshot={onPullGoogleDriveSnapshot}
          onUploadGoogleDriveMediaFile={onUploadGoogleDriveMediaFile}
          onLocaleChange={onLocaleChange}
          onThemeChange={onThemeChange}
          onAccentChange={onAccentChange}
          onOpenDrawer={onOpenDrawer}
        />
      ) : activeNav === "pairing" ? (
        <WebHidPairingView
          locale={locale}
          devices={sidebarDevices}
          searchQuery={searchQuery}
          onConnectPrimary={onConnectPrimary ?? (() => onSelectNav?.("overview"))}
          onScanGranted={onScanGranted ?? (() => onSelectNav?.("overview"))}
          onOpenFocus={(id) => onSelectDevice?.(id)}
          onOpenSettings={onSelectNav ? () => onSelectNav("settings") : undefined}
        />
      ) : activeNav === "controllerPreview" ? (
        <DualSensePreviewPanel
          locale={locale}
          onBackToDevices={() => onSelectNav?.("devices")}
          onConnectDualSense={onConnectDualSense}
        />
      ) : isStudioNav ? (
        <StudioNavModuleView
          locale={locale}
          activeNav={activeNav}
          devices={sidebarDevices}
          streamingPolicy={streamingPolicy}
          onStreamingPolicyChange={onStreamingPolicyChange}
          onBackToDevices={() => onSelectNav?.("devices")}
          dualSenseTelemetry={dualSenseTelemetry}
          dualSenseCalibration={dualSenseCalibration}
          studioProps={{
            customSonarStudio,
            customPrismStudio,
            customMomentsStudio,
            customAimStudio,
            sonarConnectedDevices,
            onApplySonarDacEq,
            prismTemplateId,
            prismPlacements,
            prismStreamingActive,
            onSelectPrismTemplate,
            onUpdatePrismPlacements,
            onPushPrismSpatialFrame,
            onTogglePrismStreaming,
            aimConnectedMice,
            onApplyDpiToMouse,
            googleDriveConnected,
            onUploadClipToGoogleDrive,
          }}
        />
      ) : (
        <div className="space-y-4 pb-8">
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

          {!hideDefaultDock &&
            (bottomDock ?? (
              <BottomActionCapsule
                leftContent={<span className="font-mono text-muted">Slot {activeSlot}</span>}
                livePreviewLabel={
                  locale === "tr"
                    ? dirtyRam
                      ? "Canlı Önizleme: Değişiklik Var"
                      : "Canlı Önizleme: Açık"
                    : dirtyRam
                      ? "Live Preview: Unsaved RAM"
                      : "Live Preview: On"
                }
                livePreviewActive={!dirtyRam}
                onUndo={onUndo}
                undoDisabled={!canUndo}
                undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
                primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
                onPrimaryAction={onCommitFlash}
              />
            ))}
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
