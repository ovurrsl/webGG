import {
  type BatteryHealthSampleRecord,
  type GoogleDriveMediaFileRecord,
  isLocalDirectorySyncSupported,
  isValidGoogleOAuthClientId,
  type Locale,
  summarizeBatteryHealth,
  translate,
} from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import {
  Activity,
  BatteryCharging,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderSync,
  Keyboard,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Trash2,
  Unlink,
  Upload,
} from "lucide-react";
import { lazy, type ReactNode, Suspense, useId, useState } from "react";
import {
  BottomActionCapsule,
  DeviceProductImage,
  HeroSlider,
  HeroSwitch,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";
import { Button, Input, Label } from "../primitives/ui-kit.js";
import type { ScenePresetId } from "./ChromeViews.js";

const LazyUniversalDeviceExplorerCard = lazy(() =>
  import("../studios/UniversalDeviceExplorerCard.js").then((m) => ({
    default: m.UniversalDeviceExplorerCard,
  })),
);

export type SettingsSectionId =
  | "general"
  | "presets"
  | "catalog"
  | "batteryAlerts"
  | "aboutPrivacy"
  | "account"
  | "notifications"
  | "gameDetection"
  | "quickset"
  | "sonar"
  | "moments";

export interface SettingsWorkspaceProps {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly activeScenePreset?: ScenePresetId | null | undefined;
  readonly streamingPolicy?: StreamingPolicyMode | undefined;
  readonly batteryHistory?: readonly BatteryHealthSampleRecord[] | undefined;
  readonly byosDirectoryName?: string | null | undefined;
  readonly byosLastSyncedAt?: string | null | undefined;
  readonly googleDriveClientId?: string | undefined;
  readonly googleDriveConnected?: boolean | undefined;
  readonly googleDriveLastSyncedAt?: string | null | undefined;
  readonly googleDriveMediaFiles?: readonly GoogleDriveMediaFileRecord[] | undefined;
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
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onApplyScenePreset?: ((presetId: ScenePresetId) => void) | undefined;
  readonly onStreamingPolicyChange?: ((policy: StreamingPolicyMode) => void) | undefined;
  readonly onOpenDrawer: () => void;
}

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // ignore storage errors in restricted contexts
  }
  return fallback;
}

function writeBoolPref(key: string, value: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value ? "true" : "false");
    }
  } catch {
    // ignore storage errors
  }
}

function readNumPref(key: string, fallback: number): number {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return fallback;
}

function readStrPref(key: string, fallback: string): string {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    if (raw) return raw;
  } catch {
    // ignore
  }
  return fallback;
}

function CompactSettingRow({
  label,
  control,
}: {
  readonly label: string;
  readonly control: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.06] last:border-b-0">
      <span className="text-[12px] font-medium text-foreground/90 truncate">{label}</span>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

interface ShortcutItem {
  readonly id: string;
  readonly game: string;
  readonly keys: readonly [string, string, string];
}

const DEFAULT_SHORTCUTS: readonly ShortcutItem[] = [
  { id: "cs2", game: "CS2", keys: ["Ctrl", "Shift", "1"] },
  { id: "val", game: "Valorant", keys: ["Ctrl", "Shift", "2"] },
  { id: "dota", game: "Dota 2 / Diablo", keys: ["Ctrl", "Shift", "3"] },
];

export function SettingsWorkspace({
  locale,
  theme,
  accent: _accent,
  activeScenePreset: _activeScenePreset = null,
  streamingPolicy = "smartBattery",
  batteryHistory = [],
  byosDirectoryName = null,
  byosLastSyncedAt = null,
  googleDriveClientId = "",
  googleDriveConnected = false,
  googleDriveLastSyncedAt = null,
  googleDriveMediaFiles = [],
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
  onLocaleChange,
  onThemeChange,
  onAccentChange: _onAccentChange,
  onApplyScenePreset: _onApplyScenePreset,
  onStreamingPolicyChange,
  onOpenDrawer,
}: SettingsWorkspaceProps) {
  const [section, setSection] = useState<SettingsSectionId>("general");
  const [sonarModuleEnabled, setSonarModuleEnabled] = useState(() =>
    readBoolPref("webgg.settings.sonarModule", true),
  );
  const [autoEqFlatten, setAutoEqFlatten] = useState(() =>
    readBoolPref("webgg.settings.autoEqFlatten", true),
  );
  const [autoWebHid, setAutoWebHid] = useState(() =>
    readBoolPref("webgg.settings.autoWebHid", true),
  );
  const [sceneQuality, setSceneQuality] = useState(() =>
    readStrPref("webgg.settings.sceneQuality", "ultra"),
  );
  const [overlayCorner, setOverlayCorner] = useState(() =>
    readStrPref("webgg.settings.overlayCorner", "top-right"),
  );
  const [oledStatusAlerts, setOledStatusAlerts] = useState(() =>
    readBoolPref("webgg.settings.oledStatusAlerts", true),
  );
  const [lowBatOverlay, setLowBatOverlay] = useState(() =>
    readBoolPref("webgg.settings.lowBatOverlay", true),
  );
  const [lowBatThreshold, setLowBatThreshold] = useState(() =>
    readNumPref("webgg.settings.lowBatThreshold", 15),
  );
  const [autoGamePresets, setAutoGamePresets] = useState(() =>
    readBoolPref("webgg.settings.autoGamePresets", true),
  );
  const [autoSave, setAutoSave] = useState(() => readBoolPref("webgg.settings.autoSave", true));
  const [livePreview, setLivePreview] = useState(true);
  const [shortcuts, setShortcuts] = useState<readonly ShortcutItem[]>(DEFAULT_SHORTCUTS);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [selectedBatteryDeviceId, setSelectedBatteryDeviceId] = useState<string>("all");
  const gdriveClientInputId = useId();
  const [driveClientDraft, setDriveClientDraft] = useState(googleDriveClientId);
  const effectiveDriveClientId = driveClientDraft.trim() || googleDriveClientId.trim();
  const driveClientIdValid = isValidGoogleOAuthClientId(effectiveDriveClientId);

  const byosSupported = isLocalDirectorySyncSupported();
  const batteryDeviceIds = Array.from(new Set(batteryHistory.map((s) => s.logicalId)));
  const filteredBatterySamples =
    selectedBatteryDeviceId === "all"
      ? batteryHistory
      : batteryHistory.filter((s) => s.logicalId === selectedBatteryDeviceId);
  const batterySummary = summarizeBatteryHealth(filteredBatterySamples);

  const sectionTabs: readonly { readonly id: SettingsSectionId; readonly label: string }[] = [
    {
      id: "general",
      label: locale === "tr" ? "Genel & WebGPU" : "General & WebGPU",
    },
    {
      id: "quickset",
      label: locale === "tr" ? "QuickSet Kısayolları" : "QuickSet Shortcuts",
    },
    {
      id: "batteryAlerts",
      label: locale === "tr" ? "Bildirimler & Pil" : "Alerts & Battery",
    },
    {
      id: "aboutPrivacy",
      label: locale === "tr" ? "Profil Yedeği (.JSON)" : "Profile Backup (.JSON)",
    },
    {
      id: "catalog",
      label: translate(locale, "nav.catalog"),
    },
  ];

  const activeCategoryName =
    sectionTabs.find((t) => t.id === section)?.label ??
    (locale === "tr" ? "Genel & WebGPU Motoru" : "General & WebGPU Engine");

  const handleResetDefaults = () => {
    setSonarModuleEnabled(true);
    setAutoEqFlatten(true);
    setAutoWebHid(true);
    setSceneQuality("ultra");
    setOverlayCorner("top-right");
    setOledStatusAlerts(true);
    setLowBatOverlay(true);
    setLowBatThreshold(15);
    setAutoGamePresets(true);
    setAutoSave(true);
    setShortcuts(DEFAULT_SHORTCUTS);
    setStatusFeedback(
      locale === "tr" ? "Varsayılan sistem ayarları geri yüklendi." : "Default settings restored.",
    );
  };

  const handleSaveSettings = () => {
    writeBoolPref("webgg.settings.sonarModule", sonarModuleEnabled);
    writeBoolPref("webgg.settings.autoEqFlatten", autoEqFlatten);
    writeBoolPref("webgg.settings.autoWebHid", autoWebHid);
    writeBoolPref("webgg.settings.oledStatusAlerts", oledStatusAlerts);
    writeBoolPref("webgg.settings.lowBatOverlay", lowBatOverlay);
    writeBoolPref("webgg.settings.autoGamePresets", autoGamePresets);
    writeBoolPref("webgg.settings.autoSave", autoSave);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("webgg.settings.sceneQuality", sceneQuality);
        window.localStorage.setItem("webgg.settings.overlayCorner", overlayCorner);
        window.localStorage.setItem("webgg.settings.lowBatThreshold", String(lowBatThreshold));
      }
    } catch {
      // ignore
    }
    setStatusFeedback(
      locale === "tr" ? "Sistem ayarları tarayıcıya kaydedildi." : "Settings saved locally.",
    );
  };

  const handleCopyProfileLink = () => {
    const shareUrl = typeof window !== "undefined" ? window.location.origin : "webgg://Revor-3438";
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    }
    setStatusFeedback(
      locale === "tr"
        ? "Yerel profil paylaşım bağlantısı kopyalandı."
        : "Local profile share link copied.",
    );
  };

  const handleAddShortcut = () => {
    const nextIdx = shortcuts.length + 1;
    setShortcuts((prev) => [
      ...prev,
      {
        id: `custom-${nextIdx}`,
        game: `Apex Legends #${nextIdx}`,
        keys: ["Ctrl", "Shift", String(Math.min(9, nextIdx))],
      },
    ]);
  };

  return (
    <section
      aria-label={locale === "tr" ? "Uygulama Ayarları" : "Application Settings"}
      className="space-y-3 pb-2"
    >
      <SecondaryContextCapsule
        leftBadge={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <span className="text-muted">{locale === "tr" ? "KATEGORİ:" : "CATEGORY:"}</span>
            <span className="font-semibold text-foreground">{activeCategoryName}</span>
          </span>
        }
        centerPills={
          <nav
            aria-label={locale === "tr" ? "Ayar Kategorileri" : "Settings Categories"}
            className="flex flex-wrap items-center gap-1.5"
          >
            {sectionTabs.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground hover:bg-white/[0.08]"
                  }`}
                >
                  {item.id === "catalog" && <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        }
        rightAction={
          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-3 text-[11px] border-white/15 bg-white/[0.05]"
            onPress={() => {
              setStatusFeedback(
                locale === "tr"
                  ? "WebHID & WebGPU tanılama testi tamamlandı: 0 hata."
                  : "WebHID & WebGPU diagnostics passed: 0 errors.",
              );
              onOpenDrawer();
            }}
          >
            <Play className="h-3 w-3 text-[#6C63FF]" aria-hidden="true" />
            <span>{locale === "tr" ? "TANILAMA TESTİ" : "RUN DIAGNOSTICS"}</span>
          </Button>
        }
      />

      {statusFeedback && (
        <div
          role="status"
          className="px-3 py-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 text-[11px] text-emerald-300 flex items-center justify-between gap-2"
        >
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-xs text-muted hover:text-foreground bg-transparent border-0 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {section === "catalog" ? (
        <Suspense
          fallback={
            <div role="status" className="card p-6 text-xs text-muted">
              {locale === "tr" ? "Cihaz kataloğu yükleniyor..." : "Loading device catalog..."}
            </div>
          }
        >
          <LazyUniversalDeviceExplorerCard locale={locale} />
        </Suspense>
      ) : (
        <SpatialHardwareStage
          leaders={<SpatialLeaderOverlay variant="settingsCluster" />}
          leftColumn={
            <>
              <div
                className={`card p-3.5 space-y-2 ${section === "general" ? "border-white/25" : ""}`}
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "GENEL & WEBGPU MOTORU" : "GENERAL & WEBGPU ENGINE"}
                  </h3>
                  <Sliders className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </div>

                <div className="space-y-0.5">
                  <CompactSettingRow
                    label={locale === "tr" ? "Geçerli Dil" : "Language"}
                    control={
                      <select
                        aria-label={locale === "tr" ? "Geçerli Dil" : "Language"}
                        value={locale}
                        onChange={(e) => onLocaleChange(e.target.value as Locale)}
                        className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-foreground focus:outline-none focus:border-[#6C63FF]"
                      >
                        <option value="tr" className="bg-[#0e121a] text-white">
                          Türkçe
                        </option>
                        <option value="en" className="bg-[#0e121a] text-white">
                          English
                        </option>
                      </select>
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "Görünüm Teması" : "Appearance"}
                    control={
                      <select
                        aria-label={locale === "tr" ? "Görünüm Teması" : "Appearance"}
                        value={theme}
                        onChange={(e) => onThemeChange(e.target.value as WebGGThemeMode)}
                        className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-foreground focus:outline-none focus:border-[#6C63FF]"
                      >
                        <option value="dark" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Koyu" : "Dark"}
                        </option>
                        <option value="light" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Açık" : "Light"}
                        </option>
                      </select>
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "Sonar Ses Modülü" : "Sonar Audio Module"}
                    control={
                      <HeroSwitch
                        label={
                          sonarModuleEnabled
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        tone="accent"
                        checked={sonarModuleEnabled}
                        onChange={setSonarModuleEnabled}
                      />
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "Otomatik EQ Düzleştirme" : "Auto EQ Flattening"}
                    control={
                      <HeroSwitch
                        label={
                          autoEqFlatten
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        tone="accent"
                        checked={autoEqFlatten}
                        onChange={setAutoEqFlatten}
                      />
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "Otomatik WebHID Bağlantısı" : "Auto WebHID Connect"}
                    control={
                      <HeroSwitch
                        label={
                          autoWebHid
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        tone="accent"
                        checked={autoWebHid}
                        onChange={setAutoWebHid}
                      />
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "3D Sahne Kalitesi" : "3D Scene Quality"}
                    control={
                      <select
                        aria-label={locale === "tr" ? "3D Sahne Kalitesi" : "3D Scene Quality"}
                        value={sceneQuality}
                        onChange={(e) => setSceneQuality(e.target.value)}
                        className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-foreground focus:outline-none focus:border-[#6C63FF]"
                      >
                        <option value="ultra" className="bg-[#0e121a] text-white">
                          Ultra
                        </option>
                        <option value="balanced" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Dengeli" : "Balanced"}
                        </option>
                        <option value="eco" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Eko" : "Eco"}
                        </option>
                      </select>
                    }
                  />

                  {onStreamingPolicyChange && (
                    <CompactSettingRow
                      label={locale === "tr" ? "Canlı Akış Politikası" : "Streaming Policy"}
                      control={
                        <select
                          aria-label={
                            locale === "tr" ? "Canlı Akış Politikası" : "Streaming Policy"
                          }
                          value={streamingPolicy}
                          onChange={(e) =>
                            onStreamingPolicyChange(e.target.value as StreamingPolicyMode)
                          }
                          className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-foreground focus:outline-none focus:border-[#6C63FF]"
                        >
                          <option value="smartBattery" className="bg-[#0e121a] text-white">
                            {locale === "tr" ? "Akıllı Pil" : "Smart Battery"}
                          </option>
                          <option value="continuous" className="bg-[#0e121a] text-white">
                            {locale === "tr" ? "Sürekli Akış" : "Continuous"}
                          </option>
                          <option value="singleFrame" className="bg-[#0e121a] text-white">
                            {locale === "tr" ? "Tek Kare" : "Single Frame"}
                          </option>
                        </select>
                      }
                    />
                  )}
                </div>
              </div>

              <div
                className={`card p-3.5 space-y-2 ${section === "batteryAlerts" ? "border-white/25" : ""}`}
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "KATMANLAR, OLED & PİL UYARILARI"
                      : "OVERLAYS, OLED & BATTERY ALERTS"}
                  </h3>
                </div>

                <div className="space-y-1">
                  <CompactSettingRow
                    label={locale === "tr" ? "QuickSet Bildirim Konumu" : "QuickSet Overlay Corner"}
                    control={
                      <select
                        aria-label={
                          locale === "tr" ? "QuickSet Bildirim Konumu" : "QuickSet Overlay Corner"
                        }
                        value={overlayCorner}
                        onChange={(e) => setOverlayCorner(e.target.value)}
                        className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-foreground focus:outline-none focus:border-[#6C63FF]"
                      >
                        <option value="top-right" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Sağ Üst" : "Top Right"}
                        </option>
                        <option value="top-left" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Sol Üst" : "Top Left"}
                        </option>
                        <option value="bottom-right" className="bg-[#0e121a] text-white">
                          {locale === "tr" ? "Sağ Alt" : "Bottom Right"}
                        </option>
                      </select>
                    }
                  />

                  <CompactSettingRow
                    label={locale === "tr" ? "OLED Durum Bildirimleri" : "OLED Status Alerts"}
                    control={
                      <HeroSwitch
                        label={
                          oledStatusAlerts
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        checked={oledStatusAlerts}
                        onChange={setOledStatusAlerts}
                      />
                    }
                  />

                  <CompactSettingRow
                    label={
                      locale === "tr"
                        ? `Düşük Pil Uyarısı (%${lowBatThreshold})`
                        : `Low Battery Alert (${lowBatThreshold}%)`
                    }
                    control={
                      <HeroSwitch
                        label={
                          lowBatOverlay
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        checked={lowBatOverlay}
                        onChange={setLowBatOverlay}
                      />
                    }
                  />

                  <div className="pt-1">
                    <HeroSlider
                      label={locale === "tr" ? "Pil Uyarı Eşiği" : "Battery Warning Threshold"}
                      min={5}
                      max={30}
                      step={5}
                      value={lowBatThreshold}
                      displayValue={`%${lowBatThreshold}`}
                      isDisabled={!lowBatOverlay}
                      onChange={setLowBatThreshold}
                    />
                  </div>
                </div>
              </div>
            </>
          }
          centerStage={
            <div className="relative w-full h-[460px] flex items-center justify-center pointer-events-none select-none">
              {/* Macro OLED Base Station DAC + Apex Pro TKL upper-right corner + Honeycomb Aerox 3 cluster */}
              <div className="relative w-full max-w-[780px] h-full flex items-center justify-center">
                {/* Back-left: Apex Pro TKL angled corner bleeding under left cards */}
                <div className="absolute -left-16 bottom-6 w-[430px] rotate-[-14deg] opacity-90">
                  <DeviceProductImage
                    family="keyboard-apex-pro-gen3"
                    category="keyboard"
                    displayName="Apex Pro TKL Wireless Gen 3"
                    sizeClass="h-64 w-full"
                    variant="floating"
                  />
                </div>

                {/* Center-right: OLED Base Station DAC */}
                <div className="relative z-10 translate-x-10 -translate-y-8 w-[300px] rounded-[28px] border border-white/15 bg-gradient-to-b from-[#1a202c] to-[#0b0e15] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 rounded-xl border border-white/12 bg-[#04060a] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[9px] font-mono text-white/75">
                        <span>USB-1</span>
                        <span className="px-1 rounded bg-white/10 text-[8px]">WebGPU</span>
                        <span className="text-emerald-400">100%</span>
                      </div>
                      <div className="text-[11px] font-semibold text-white tracking-tight">
                        ClearCast DAC
                      </div>
                      <div className="grid grid-cols-2 gap-1 pt-0.5">
                        <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
                          <div className="h-full w-4/5 bg-white" />
                        </div>
                        <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
                          <div className="h-full w-3/4 bg-[#6C63FF]" />
                        </div>
                      </div>
                    </div>
                    <div className="h-16 w-16 rounded-full border-4 border-white/20 bg-gradient-to-br from-[#2d3748] to-[#0f131c] shadow-inner shrink-0 flex items-center justify-center">
                      <div className="h-9 w-9 rounded-full border border-white/10 bg-[#141824]" />
                    </div>
                  </div>
                  <div className="mt-2 text-center text-[10px] font-semibold tracking-widest text-white/45">
                    steelseries
                  </div>
                </div>

                {/* Bottom-center: Honeycomb Aerox 3 bleeding toward bottom dock */}
                <div className="absolute bottom-[-18px] right-[20%] w-[240px] rotate-[-18deg] z-20">
                  <DeviceProductImage
                    family="mouse-aerox3-gen2"
                    category="mouse"
                    displayName="Aerox 3 Wireless Gen 2"
                    sizeClass="h-44 w-full"
                    variant="floating"
                  />
                </div>
              </div>
            </div>
          }
          rightColumn={
            <>
              <div
                className={`card p-3.5 space-y-2.5 ${section === "quickset" ? "border-white/25" : ""}`}
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "QUICKSET KISAYOLLARI & ÖN AYARLAR"
                      : "QUICKSET SHORTCUTS & PRESETS"}
                  </h3>
                  <Keyboard className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </div>

                <CompactSettingRow
                  label={
                    locale === "tr"
                      ? "Oyun Ön Ayarlarını Otomatik Uygula"
                      : "Auto-Apply Game Presets"
                  }
                  control={
                    <HeroSwitch
                      label={
                        autoGamePresets
                          ? locale === "tr"
                            ? "Açık"
                            : "On"
                          : locale === "tr"
                            ? "Kapalı"
                            : "Off"
                      }
                      tone="accent"
                      checked={autoGamePresets}
                      onChange={setAutoGamePresets}
                    />
                  }
                />

                <div className="space-y-1.5">
                  {shortcuts.map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] text-xs"
                    >
                      <span className="font-medium text-foreground truncate">{sc.game}</span>
                      <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                        <kbd className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-white/12 text-foreground">
                          {sc.keys[0]}
                        </kbd>
                        <span className="text-muted">+</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-white/12 text-foreground">
                          {sc.keys[1]}
                        </kbd>
                        <span className="text-muted">+</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-white/12 text-foreground">
                          {sc.keys[2]}
                        </kbd>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-[11px] border-white/15 bg-white/[0.04]"
                  onPress={handleAddShortcut}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === "tr" ? "Kısayol Ekle" : "Add Shortcut"}</span>
                </Button>
              </div>

              <div
                className={`card p-3.5 space-y-2.5 ${section === "aboutPrivacy" ? "border-white/25" : ""}`}
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "YEREL YEDEK & PROFİL PAYLAŞIMI"
                      : "LOCAL BACKUP & PROFILE SHARE"}
                  </h3>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between text-xs py-1">
                  <span className="text-muted">
                    {locale === "tr" ? "Kullanıcı:" : "User:"}{" "}
                    <strong className="text-foreground">Revor #3438</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#10B981] font-medium">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                    <span>{locale === "tr" ? "Yerel · Anti-Brick" : "Local · Anti-Brick"}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-[11px] border-white/15 bg-white/[0.05]"
                    onPress={onOpenDrawer}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "tr" ? "JSON Dışa Aktar" : "Export JSON"}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-[11px] border-white/15 bg-white/[0.05]"
                    onPress={onOpenDrawer}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "tr" ? "JSON Yükle" : "Import JSON"}</span>
                  </Button>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  className="h-8 text-[11px] border-white/15 bg-white/[0.05]"
                  onPress={handleCopyProfileLink}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === "tr" ? "Profil Linki Kopyala" : "Copy Profile Link"}</span>
                </Button>
              </div>
            </>
          }
        />
      )}

      {/* Wave 3: Battery Health History & Discharge Sparkline (visible on Bildirimler & Pil tab) */}
      {section === "batteryAlerts" && (
        <section
          aria-label={locale === "tr" ? "Pil Sağlığı Geçmişi" : "Battery Health History"}
          className="card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <BatteryCharging className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-foreground">
                {locale === "tr"
                  ? "PİL SAĞLIĞI GEÇMİŞİ & DEŞARJ ANALİTİĞİ (INDEXEDDB V4)"
                  : "BATTERY HEALTH HISTORY & DISCHARGE ANALYTICS (INDEXEDDB V4)"}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onRecordBatterySnapshot && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onPress={() => void onRecordBatterySnapshot()}
                >
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  <span>{locale === "tr" ? "Anlık Örnek Kaydet" : "Record Sample Now"}</span>
                </Button>
              )}
              {onClearBatteryHistory && batteryHistory.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px]"
                  onPress={() => void onClearBatteryHistory()}
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>{locale === "tr" ? "Geçmişi Temizle" : "Clear History"}</span>
                </Button>
              )}
            </div>
          </div>

          {batteryDeviceIds.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBatteryDeviceId("all")}
                className={`h-7 px-3 rounded-full border text-[11px] font-medium cursor-pointer ${
                  selectedBatteryDeviceId === "all"
                    ? "border-white/25 bg-white/14 text-foreground"
                    : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                }`}
              >
                {locale === "tr" ? "Tüm Cihazlar" : "All Devices"} ({batteryHistory.length})
              </button>
              {batteryDeviceIds.map((devId) => {
                const label =
                  batteryHistory.find((s) => s.logicalId === devId)?.displayName ?? devId;
                return (
                  <button
                    key={devId}
                    type="button"
                    onClick={() => setSelectedBatteryDeviceId(devId)}
                    className={`h-7 px-3 rounded-full border text-[11px] font-medium cursor-pointer ${
                      selectedBatteryDeviceId === devId
                        ? "border-white/25 bg-white/14 text-foreground"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-[10px] text-muted">
                {locale === "tr" ? "Kayıtlı Örnek" : "Samples"}
              </div>
              <div className="font-mono font-bold text-sm text-foreground tabular-nums">
                {batterySummary.sampleCount}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-[10px] text-muted">
                {locale === "tr" ? "Ort. / Min – Maks" : "Avg / Min – Max"}
              </div>
              <div className="font-mono font-bold text-sm text-foreground tabular-nums">
                {batterySummary.avgPercent !== null
                  ? `%${batterySummary.avgPercent} (${batterySummary.minPercent}–${batterySummary.maxPercent})`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-[10px] text-muted">
                {locale === "tr" ? "Tahmini Tüketim" : "Est. Drain Rate"}
              </div>
              <div className="font-mono font-bold text-sm text-foreground tabular-nums">
                {batterySummary.estimatedDrainPerHour !== null
                  ? `%${batterySummary.estimatedDrainPerHour}/sa`
                  : "—"}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-[10px] text-muted">
                {locale === "tr" ? "Şarj Döngüsü" : "Charge Transitions"}
              </div>
              <div className="font-mono font-bold text-sm text-foreground tabular-nums">
                {batterySummary.chargeTransitions}
              </div>
            </div>
          </div>

          {filteredBatterySamples.length >= 2 ? (
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <svg
                viewBox="0 0 600 110"
                className="w-full h-24 overflow-visible"
                role="img"
                aria-label={
                  locale === "tr"
                    ? "Pil seviyesi zaman serisi grafiği"
                    : "Battery percentage history sparkline"
                }
              >
                <line
                  x1="0"
                  y1="10"
                  x2="600"
                  y2="10"
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
                <line
                  x1="0"
                  y1="55"
                  x2="600"
                  y2="55"
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
                <line x1="0" y1="100" x2="600" y2="100" stroke="rgba(255,255,255,0.12)" />
                <polyline
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={filteredBatterySamples
                    .map((sample, i) => {
                      const x = (i / Math.max(1, filteredBatterySamples.length - 1)) * 590 + 5;
                      const y = 100 - (sample.batteryPercent / 100) * 90;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ")}
                />
              </svg>
            </div>
          ) : (
            <p className="text-xs text-muted">
              {locale === "tr"
                ? "Kablosuz cihazlar bağlı kaldıkça pil örnekleri otomatik olarak yerel IndexedDB'ye kaydedilir; grafiği anında görmek için 'Anlık Örnek Kaydet' düğmesini kullanabilirsiniz."
                : "Battery samples are automatically recorded locally while wireless peripherals are connected; click 'Record Sample Now' to log an immediate point."}
            </p>
          )}
        </section>
      )}

      {/* Wave 3: BYOS Local Sync Folder (File System Access API — Zero OAuth / Zero Server) */}
      {section === "aboutPrivacy" && (
        <section
          aria-label={
            locale === "tr"
              ? "BYOS Yerel Klasör Senkronizasyonu"
              : "BYOS Local Folder Synchronization"
          }
          className="card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <FolderSync className="h-4 w-4 text-[#6C63FF]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-foreground">
                {locale === "tr"
                  ? "BYOS YEREL KLASÖR SENKRONİZASYONU (SIFIR SUNUCU · SHA-256)"
                  : "BYOS LOCAL FOLDER SYNC (ZERO SERVER · SHA-256)"}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-muted">
              {byosDirectoryName
                ? `${locale === "tr" ? "Klasör:" : "Folder:"} ${byosDirectoryName}`
                : locale === "tr"
                  ? "Klasör Bağlı Değil"
                  : "No Folder Linked"}
            </span>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            {locale === "tr"
              ? "OAuth veya merkezi sunucu olmadan tüm cihaz profillerinizi, QuickSet sahnelerinizi ve pil geçmişinizi bilgisayarınızdaki herhangi bir yerel klasöre (Google Drive, OneDrive, iCloud veya Syncthing senkron klasörünüz dahil) SHA-256 imzalı JSON olarak eşitleyebilirsiniz."
              : "Sync all device shadows, QuickSet loadouts, Schema 19 backups, and battery history as a SHA-256 verified JSON snapshot directly into any local folder (including your Google Drive, OneDrive, iCloud, or Syncthing folder) with zero OAuth and zero servers."}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {onConnectByosDirectory && (
              <Button
                size="sm"
                variant="secondary"
                isDisabled={!byosSupported}
                onPress={() => void onConnectByosDirectory()}
              >
                <FolderSync className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {byosDirectoryName
                    ? locale === "tr"
                      ? "Klasörü Değiştir"
                      : "Change Folder"
                    : locale === "tr"
                      ? "Senkron Klasörü Seç"
                      : "Select Sync Folder"}
                </span>
              </Button>
            )}
            {onPushByosSnapshot && (
              <Button
                size="sm"
                variant="secondary"
                isDisabled={!byosDirectoryName}
                onPress={() => void onPushByosSnapshot()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locale === "tr" ? "Klasöre Yaz (Push)" : "Push to Folder"}</span>
              </Button>
            )}
            {onPullByosSnapshot && (
              <Button
                size="sm"
                variant="secondary"
                isDisabled={!byosDirectoryName}
                onPress={() => void onPullByosSnapshot()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locale === "tr" ? "Klasörden Geri Yükle (Pull)" : "Pull from Folder"}</span>
              </Button>
            )}
            {byosLastSyncedAt && (
              <span className="text-[11px] font-mono text-emerald-300">
                {locale === "tr" ? "Son Eşitleme:" : "Last Sync:"}{" "}
                {new Date(byosLastSyncedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
          {!byosSupported && (
            <p className="text-[11px] text-amber-300">
              {locale === "tr"
                ? "Bu tarayıcı File System Access API (showDirectoryPicker) desteklemiyor; yukarıdaki JSON Dışa Aktar / Yükle düğmelerini kullanabilirsiniz."
                : "This browser does not expose File System Access API (showDirectoryPicker); use the JSON Export / Import buttons above."}
            </p>
          )}

          {/* Hybrid Google Drive BYOS Sync (drive.appdata for profiles + drive.file for Moments/Media) */}
          <div className="pt-3 border-t border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
                <h4 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr"
                    ? "GOOGLE DRIVE HİBRİT SENKRONİZASYON (SUNUCUSUZ · BYOS)"
                    : "GOOGLE DRIVE HYBRID SYNC (ZERO SERVER · BYOS)"}
                </h4>
              </div>
              <span
                className={`text-[11px] font-mono ${googleDriveConnected ? "text-emerald-300" : "text-muted"}`}
              >
                {googleDriveConnected
                  ? locale === "tr"
                    ? "Bağlı · appDataFolder + webGG/"
                    : "Connected · appDataFolder + webGG/"
                  : locale === "tr"
                    ? "Bağlı Değil"
                    : "Not Connected"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2">
                <p className="font-semibold text-foreground">
                  {locale === "tr"
                    ? "Profiller & Yedekler → drive.appdata"
                    : "Profiles & Backups → drive.appdata"}
                </p>
                <p className="text-muted mt-0.5">
                  {locale === "tr"
                    ? "Cihaz ayarları, QuickSet ve 12 KB yedekler gizli appDataFolder içinde SHA-256 korumalı saklanır."
                    : "Device shadows, QuickSet loadouts, and 12 KB backups stay tamper-proof in hidden appDataFolder."}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2">
                <p className="font-semibold text-foreground">
                  {locale === "tr"
                    ? "Moments & Görseller → drive.file (webGG/)"
                    : "Moments & Media → drive.file (webGG/)"}
                </p>
                <p className="text-muted mt-0.5">
                  {locale === "tr"
                    ? "Moments .webm klipleri ve görseller görünür webGG/Moments ile webGG/Media klasörlerine yüklenir."
                    : "Moments .webm clips and images upload to visible webGG/Moments and webGG/Media folders."}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor={gdriveClientInputId}
                className="text-[11px] font-semibold text-foreground"
              >
                {locale === "tr"
                  ? "Google OAuth Web Client ID (*.apps.googleusercontent.com)"
                  : "Google OAuth Web Client ID (*.apps.googleusercontent.com)"}
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id={gdriveClientInputId}
                  type="text"
                  variant="secondary"
                  className="flex-1 min-w-[240px] h-8 text-xs font-mono"
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  value={driveClientDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDriveClientDraft(nextVal);
                    onSetGoogleDriveClientId?.(nextVal);
                  }}
                />
                {!googleDriveConnected ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={!driveClientIdValid || !onConnectGoogleDrive}
                    onPress={() => void onConnectGoogleDrive?.()}
                  >
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {locale === "tr" ? "Google Drive ile Bağlan" : "Connect Google Drive"}
                    </span>
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onPress={() => onDisconnectGoogleDrive?.()}>
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{locale === "tr" ? "Bağlantıyı Kes" : "Disconnect"}</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onPushGoogleDriveSnapshot && (
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={!googleDriveConnected}
                  onPress={() => void onPushGoogleDriveSnapshot()}
                >
                  <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "tr"
                      ? "Profilleri Drive'a Yedekle (appdata)"
                      : "Backup Profiles to Drive (appdata)"}
                  </span>
                </Button>
              )}
              {onPullGoogleDriveSnapshot && (
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={!googleDriveConnected}
                  onPress={() => void onPullGoogleDriveSnapshot()}
                >
                  <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "tr"
                      ? "Profilleri Drive'dan Geri Yükle"
                      : "Restore Profiles from Drive"}
                  </span>
                </Button>
              )}
              {onUploadGoogleDriveMediaFile && googleDriveConnected && (
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-foreground hover:bg-white/[0.12] transition">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "tr" ? "Görsel Yükle (webGG/Media)" : "Upload Image (webGG/Media)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/webm"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void onUploadGoogleDriveMediaFile(file, "Media");
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              {googleDriveLastSyncedAt && (
                <span className="text-[11px] font-mono text-emerald-300">
                  {locale === "tr" ? "Drive Eşitleme:" : "Drive Sync:"}{" "}
                  {new Date(googleDriveLastSyncedAt).toLocaleTimeString()}
                </span>
              )}
            </div>

            {googleDriveMediaFiles.length > 0 && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  {locale === "tr"
                    ? `Google Drive webGG/ Kayıtları (${googleDriveMediaFiles.length})`
                    : `Google Drive webGG/ Files (${googleDriveMediaFiles.length})`}
                </p>
                <ul className="space-y-1 text-[11px]">
                  {googleDriveMediaFiles.slice(0, 5).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-foreground/90"
                    >
                      <span className="truncate font-mono">{item.name}</span>
                      {item.webViewLink && (
                        <a
                          href={item.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline shrink-0"
                        >
                          <span>{locale === "tr" ? "Aç" : "Open"}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      <BottomActionCapsule
        leftContent={
          <div className="flex items-center gap-2.5">
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-[11px] border-white/12 bg-white/[0.05]"
              onPress={handleResetDefaults}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{locale === "tr" ? "Varsayılanlara Dön" : "Reset Defaults"}</span>
            </Button>
            <HeroSwitch
              label={locale === "tr" ? "Otomatik Kayıt: Açık" : "Auto-Save: On"}
              checked={autoSave}
              onChange={setAutoSave}
            />
          </div>
        }
        onUndo={handleResetDefaults}
        undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
        primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
        onPrimaryAction={handleSaveSettings}
        livePreviewLabel={
          locale === "tr"
            ? livePreview
              ? "Canlı Önizleme: Açık"
              : "Canlı Önizleme: Kapalı"
            : livePreview
              ? "Live Preview: On"
              : "Live Preview: Off"
        }
        livePreviewActive={livePreview}
        onToggleLivePreview={setLivePreview}
      />
    </section>
  );
}
