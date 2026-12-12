import type { Locale } from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import {
  AudioWaveform,
  BatteryWarning,
  Bell,
  Film,
  Gamepad2,
  Info,
  Keyboard,
  Lock,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  DeviceProductImage,
  GlassBandHeader,
  HeroSwitch,
  SpatialLeaderOverlay,
  StatusPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";
import { Alert, Button, Label, ListBox, Select } from "../primitives/ui-kit.js";
import type { ScenePresetId } from "./ChromeViews.js";

export type SettingsSectionId =
  | "general"
  | "presets"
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

function SettingsRow({
  title,
  description,
  control,
}: {
  readonly title: string;
  readonly description?: string | undefined;
  readonly control: ReactNode;
}) {
  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 py-3.5 border-b border-separator last:border-b-0">
      <div className="min-w-0 space-y-0.5">
        <div className="text-[13px] font-medium text-foreground">{title}</div>
        {description && <p className="text-xs text-muted leading-relaxed">{description}</p>}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function DesktopLockedNotice({ locale }: { readonly locale: Locale }) {
  return (
    <Alert status="default" className="text-xs">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title className="text-xs font-semibold">
          {locale === "tr"
            ? "Yalnızca Masaüstü · Tarayıcıda Salt Okunur"
            : "Desktop Only · Read-Only in Browser"}
        </Alert.Title>
        <Alert.Description className="text-xs text-muted">
          {locale === "tr"
            ? "Bu bölüm işletim sistemi sürücüsü, arka plan servisi veya yerel dosya sistemi gerektirir. webGG saf WebHID ile çalışır ve sıfır telemetri / sıfır hesap politikası uygular."
            : "This section requires an OS driver, background service, or local filesystem access. webGG runs purely over WebHID with zero telemetry and zero account requirements."}
        </Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

const ACCENT_OPTIONS: readonly {
  readonly id: WebGGAccent;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { id: "violet", labelTr: "Engine Turuncu", labelEn: "Engine Orange" },
  { id: "amber", labelTr: "Amber", labelEn: "Amber" },
  { id: "cyan", labelTr: "Camgöbeği", labelEn: "Cyan" },
  { id: "emerald", labelTr: "Zümrüt", labelEn: "Emerald" },
  { id: "crimson", labelTr: "Kızıl", labelEn: "Crimson" },
  { id: "ice", labelTr: "Buz", labelEn: "Ice" },
];

export function SettingsWorkspace({
  locale,
  theme,
  accent,
  activeScenePreset = null,
  streamingPolicy = "smartBattery",
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onApplyScenePreset,
  onStreamingPolicyChange,
  onOpenDrawer,
}: SettingsWorkspaceProps) {
  const [section, setSection] = useState<SettingsSectionId>("general");
  const [lowBatOverlay, setLowBatOverlay] = useState(() =>
    readBoolPref("webgg.settings.lowBatOverlay", true),
  );
  const [lowBatSound, setLowBatSound] = useState(() =>
    readBoolPref("webgg.settings.lowBatSound", false),
  );
  const [kbPresetAuto, setKbPresetAuto] = useState(() =>
    readBoolPref("webgg.settings.kbPresetAuto", false),
  );
  const [mousePresetAuto, setMousePresetAuto] = useState(() =>
    readBoolPref("webgg.settings.mousePresetAuto", false),
  );

  const webItems: readonly {
    readonly id: SettingsSectionId;
    readonly label: string;
    readonly icon: ReactNode;
  }[] = [
    {
      id: "general",
      label: locale === "tr" ? "Genel" : "General",
      icon: <Sliders className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "presets",
      label: locale === "tr" ? "Ön Ayarlar" : "Presets",
      icon: <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "batteryAlerts",
      label: locale === "tr" ? "Pil & Bildirimler" : "Battery & Alerts",
      icon: <BatteryWarning className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "aboutPrivacy",
      label: locale === "tr" ? "Hakkında ve Gizlilik" : "About & Privacy",
      icon: <Info className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
  ];

  const desktopItems: readonly {
    readonly id: SettingsSectionId;
    readonly label: string;
    readonly icon: ReactNode;
  }[] = [
    {
      id: "account",
      label: locale === "tr" ? "Hesabım" : "My Account",
      icon: <User className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "notifications",
      label: locale === "tr" ? "Bildirimler" : "Notifications",
      icon: <Bell className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "gameDetection",
      label: locale === "tr" ? "Oyun Algılama" : "Game Detection",
      icon: <Gamepad2 className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "quickset",
      label: "QuickSet",
      icon: <Keyboard className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "sonar",
      label: "Sonar",
      icon: <AudioWaveform className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
    {
      id: "moments",
      label: "Moments",
      icon: <Film className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />,
    },
  ];

  return (
    <section
      aria-label={locale === "tr" ? "Uygulama Ayarları" : "Application Settings"}
      className="space-y-3 pb-2"
    >
      <div className="webgg-liquid-chrome px-3 py-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <nav
          aria-label={locale === "tr" ? "Ayar Kategorileri" : "Settings Categories"}
          className="flex flex-wrap items-center gap-1 min-w-0"
        >
          <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-secondary/75 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground">
            <SlidersHorizontal className="h-3 w-3 text-accent" aria-hidden="true" />
            <span>{locale === "tr" ? "KATEGORİ" : "CATEGORY"}</span>
          </span>
          {webItems.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={section === item.id ? "primary" : "ghost"}
              className="h-7 px-2 text-[11px] font-medium"
              onPress={() => setSection(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </Button>
          ))}
          <span className="hidden xl:inline text-border px-0.5">|</span>
          {desktopItems.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={section === item.id ? "secondary" : "ghost"}
              className="h-7 px-1.5 text-[11px] font-medium opacity-80"
              onPress={() => setSection(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              <Lock className="h-2.5 w-2.5 text-muted shrink-0" aria-hidden="true" />
            </Button>
          ))}
        </nav>

        <Button
          size="sm"
          variant="secondary"
          className="h-7 px-2.5 text-[11px] shrink-0"
          onPress={onOpenDrawer}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
          {locale === "tr" ? "Audit · Yedek · Diff" : "Audit · Backup · Diff"}
        </Button>
      </div>

      <div className="webgg-studio-stage">
        <div className="webgg-stage-left">
          <div className="min-w-0 w-full space-y-3">
            {section === "general" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Genel" : "General"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "webGG'nin tamamını kapsayan görünüm, dil ve çalışma tercihlerini belirle."
                      : "Configure appearance, language, and runtime preferences across webGG."}
                  </p>
                </div>

                <div className="card px-5 py-1">
                  <SettingsRow
                    title={locale === "tr" ? "Geçerli Dil" : "Language"}
                    description={
                      locale === "tr"
                        ? "Arayüz ve donanım etiketlerinin görüntüleneceği dil."
                        : "Display language for UI and hardware labels."
                    }
                    control={
                      <div className="webgg-seg-group">
                        <Button
                          size="sm"
                          variant={locale === "tr" ? "primary" : "ghost"}
                          onPress={() => onLocaleChange("tr")}
                        >
                          Türkçe
                        </Button>
                        <Button
                          size="sm"
                          variant={locale === "en" ? "primary" : "ghost"}
                          onPress={() => onLocaleChange("en")}
                        >
                          English
                        </Button>
                      </div>
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Görünüm Teması" : "Appearance"}
                    description={
                      locale === "tr"
                        ? "Apple / macOS Pro Apps koyu veya gün ışığı açık tema."
                        : "Apple / macOS Pro Apps dark or daylight appearance."
                    }
                    control={
                      <div className="webgg-seg-group">
                        <Button
                          size="sm"
                          variant={theme === "dark" ? "primary" : "ghost"}
                          onPress={() => onThemeChange("dark")}
                        >
                          {locale === "tr" ? "Koyu" : "Dark"}
                        </Button>
                        <Button
                          size="sm"
                          variant={theme === "light" ? "primary" : "ghost"}
                          onPress={() => onThemeChange("light")}
                        >
                          {locale === "tr" ? "Açık" : "Light"}
                        </Button>
                      </div>
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Vurgu Rengi" : "Accent Color"}
                    description={
                      locale === "tr"
                        ? "Aktif kontroller, sürgüler ve seçim göstergelerinin vurgu tonu."
                        : "Highlight tone for active controls, sliders, and selection indicators."
                    }
                    control={
                      <Select
                        className="w-40"
                        aria-label={locale === "tr" ? "Vurgu Rengi" : "Accent Color"}
                        value={accent}
                        variant="secondary"
                        onChange={(next) => {
                          if (next) onAccentChange(String(next) as WebGGAccent);
                        }}
                      >
                        <Label className="sr-only">
                          {locale === "tr" ? "Vurgu Rengi" : "Accent Color"}
                        </Label>
                        <Select.Trigger className="h-8 text-xs">
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            {ACCENT_OPTIONS.map((opt) => (
                              <ListBox.Item
                                key={opt.id}
                                id={opt.id}
                                textValue={locale === "tr" ? opt.labelTr : opt.labelEn}
                              >
                                {locale === "tr" ? opt.labelTr : opt.labelEn}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            ))}
                          </ListBox>
                        </Select.Popover>
                      </Select>
                    }
                  />

                  {onStreamingPolicyChange && (
                    <SettingsRow
                      title={locale === "tr" ? "Canlı Akış Politikası" : "Live Streaming Policy"}
                      description={
                        locale === "tr"
                          ? "Kablosuz pil <%15 olduğunda canlı RGB/OLED akışını otomatik duraklatır."
                          : "Automatically pauses live RGB/OLED streaming when wireless battery drops below 15%."
                      }
                      control={
                        <Select
                          className="w-48"
                          aria-label={
                            locale === "tr" ? "Canlı Akış Politikası" : "Streaming Policy"
                          }
                          value={streamingPolicy}
                          variant="secondary"
                          onChange={(next) => {
                            if (next) onStreamingPolicyChange(String(next) as StreamingPolicyMode);
                          }}
                        >
                          <Label className="sr-only">
                            {locale === "tr" ? "Canlı Akış Politikası" : "Streaming Policy"}
                          </Label>
                          <Select.Trigger className="h-8 text-xs">
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="smartBattery" textValue="Smart Battery">
                                {locale === "tr" ? "Akıllı Pil (Smart Battery)" : "Smart Battery"}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                              <ListBox.Item id="continuous" textValue="Continuous">
                                {locale === "tr" ? "Sürekli Akış" : "Continuous"}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                              <ListBox.Item id="singleFrame" textValue="Single Frame">
                                {locale === "tr" ? "Tek Kare (1-Shot)" : "Single Frame"}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            </ListBox>
                          </Select.Popover>
                        </Select>
                      }
                    />
                  )}
                </div>
              </div>
            )}

            {section === "presets" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Ön Ayarlar" : "Presets"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Tüm bağlı cihazlara tek tıkla RAM önizleme sahnesi uygula ve otomatik ön ayar tercihlerini yönet."
                      : "Apply RAM-only cross-device scene presets and manage auto-apply preferences."}
                  </p>
                </div>

                <div className="card px-5 py-1">
                  {onApplyScenePreset && (
                    <SettingsRow
                      title={
                        locale === "tr"
                          ? "Çapraz Cihaz Sahne Ön Ayarları"
                          : "Cross-Device Scene Presets"
                      }
                      description={
                        locale === "tr"
                          ? "Yalnızca canlı RAM'e uygulanır; Flash belleği sessizce ezmez."
                          : "Applies to live RAM only; never triggers silent Flash commits."
                      }
                      control={
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: "fps", tr: "FPS Rekabetçi", en: "FPS Competitive" },
                              { id: "productivity", tr: "Üretkenlik", en: "Productivity" },
                              { id: "silent", tr: "Sessiz Gece", en: "Silent Night" },
                            ] as const
                          ).map((preset) => (
                            <Button
                              key={preset.id}
                              size="sm"
                              variant={activeScenePreset === preset.id ? "primary" : "secondary"}
                              onPress={() => onApplyScenePreset(preset.id)}
                            >
                              {locale === "tr" ? preset.tr : preset.en}
                            </Button>
                          ))}
                        </div>
                      }
                    />
                  )}

                  <SettingsRow
                    title={locale === "tr" ? "Klavye ön ayarları" : "Keyboard presets"}
                    description={
                      locale === "tr"
                        ? "Tuş başına yükseklik, Rapid Tap, Protection Mode ve Rapid Trigger için hazır başlangıç."
                        : "Starter presets for per-key actuation, Rapid Tap, Protection Mode, and Rapid Trigger."
                    }
                    control={
                      <HeroSwitch
                        label={
                          kbPresetAuto
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        checked={kbPresetAuto}
                        onChange={(next) => {
                          setKbPresetAuto(next);
                          writeBoolPref("webgg.settings.kbPresetAuto", next);
                        }}
                      />
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Mouse ön ayarları" : "Mouse presets"}
                    description={
                      locale === "tr"
                        ? "Tutarlı performans için DPI, yoklama hızı ve sensör davranışını optimize eder."
                        : "Optimizes DPI, polling rate, and sensor behavior for consistent tracking."
                    }
                    control={
                      <HeroSwitch
                        label={
                          mousePresetAuto
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        checked={mousePresetAuto}
                        onChange={(next) => {
                          setMousePresetAuto(next);
                          writeBoolPref("webgg.settings.mousePresetAuto", next);
                        }}
                      />
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Sonar oyun ön ayarları" : "Sonar game presets"}
                    description={
                      locale === "tr"
                        ? "Windows Sonar ses motoru gerektirir (tarayıcıda kilitli)."
                        : "Requires Windows Sonar audio engine (locked in browser)."
                    }
                    control={
                      <StatusPill tone="neutral">
                        {locale === "tr" ? "Masaüstü" : "Desktop"}
                      </StatusPill>
                    }
                  />
                </div>
              </div>
            )}

            {section === "batteryAlerts" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Pil & Bildirimler" : "Battery & Alerts"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Cihazların pilinin azaldığını (%15 altı) bildiren uyarı katmanlarını yönet."
                      : "Manage low-battery (<15%) visual alerts and notification sounds."}
                  </p>
                </div>

                <div className="card px-5 py-1">
                  <SettingsRow
                    title={locale === "tr" ? "Pil katmanlarını göster" : "Show battery alerts"}
                    description={
                      locale === "tr"
                        ? "Kablosuz cihazın pili %15 altına düştüğünde arayüzde uyarı gösterir."
                        : "Shows an inline alert whenever a wireless device drops below 15% battery."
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
                        onChange={(next) => {
                          setLowBatOverlay(next);
                          writeBoolPref("webgg.settings.lowBatOverlay", next);
                        }}
                      />
                    }
                  />

                  <SettingsRow
                    title={
                      locale === "tr" ? "Düşük pil bildirim sesleri" : "Low battery alert sound"
                    }
                    description={
                      locale === "tr"
                        ? "Düşük pil uyarısı tetiklendiğinde kısa bir tarayıcı uyarı sesi çalar."
                        : "Plays a subtle browser tone when a low-battery warning triggers."
                    }
                    control={
                      <HeroSwitch
                        label={
                          lowBatSound
                            ? locale === "tr"
                              ? "Açık"
                              : "On"
                            : locale === "tr"
                              ? "Kapalı"
                              : "Off"
                        }
                        checked={lowBatSound}
                        onChange={(next) => {
                          setLowBatSound(next);
                          writeBoolPref("webgg.settings.lowBatSound", next);
                        }}
                      />
                    }
                  />
                </div>
              </div>
            )}

            {section === "aboutPrivacy" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Hakkında ve Gizlilik" : "About & Privacy"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "webGG tamamen yerel tarayıcıda çalışır; sunucuya telemetri veya kişisel veri göndermez."
                      : "webGG runs 100% locally in your browser with zero telemetry and zero cloud tracking."}
                  </p>
                </div>

                <div className="card px-5 py-1">
                  <SettingsRow
                    title={locale === "tr" ? "webGG Sürümü" : "webGG Version"}
                    description="Pure WebHID · React Aria + Tailwind v4 · Strict CSP"
                    control={<span className="font-mono text-xs text-muted">v1.0.0-local</span>}
                  />

                  <SettingsRow
                    title={
                      locale === "tr"
                        ? "Anti-Brick Donanım Güvenliği"
                        : "Anti-Brick Hardware Safety"
                    }
                    description={
                      locale === "tr"
                        ? "9 bootloader PID engelli · firmware salt okunur · profil yazımı öncesi CRC-32 yedek."
                        : "9 bootloader PIDs blocked · firmware read-only · CRC-32 backup before commits."
                    }
                    control={
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        {locale === "tr" ? "Aktif" : "Active"}
                      </span>
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Yedekleme, Denetim ve Diff" : "Backup, Audit & Diff"}
                    description={
                      locale === "tr"
                        ? "Yerel IndexedDB profil yedeklerini ve son HID işlemlerini incele."
                        : "Inspect local IndexedDB profile backups and recent HID audit logs."
                    }
                    control={
                      <Button size="sm" variant="secondary" onPress={onOpenDrawer}>
                        {locale === "tr" ? "Audit · Yedek · Diff Aç" : "Open Audit · Backup · Diff"}
                      </Button>
                    }
                  />

                  <SettingsRow
                    title={locale === "tr" ? "Gizlilik ve Telemetri" : "Privacy & Telemetry"}
                    description={
                      locale === "tr"
                        ? "Hesap zorunluluğu yok, analitik yok, dış ağ çağrısı yok."
                        : "No account required, no analytics, zero external network telemetry."
                    }
                    control={
                      <StatusPill tone="ok">
                        {locale === "tr" ? "Sıfır Telemetri" : "Zero Telemetry"}
                      </StatusPill>
                    }
                  />
                </div>
              </div>
            )}

            {section === "account" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Hesabım" : "My Account"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "SteelSeries hesabı ve YouTube bağlantısı yalnızca masaüstü GG içindir."
                      : "SteelSeries account and YouTube linking are desktop GG features."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={locale === "tr" ? "Hesap Durumu" : "Account Status"}
                    description={
                      locale === "tr"
                        ? "webGG oturum açmadan çevrimdışı / yerel çalışır."
                        : "webGG operates offline/locally without sign-in."
                    }
                    control={
                      <StatusPill tone="neutral">
                        {locale === "tr" ? "Yerel Mod" : "Local Mode"}
                      </StatusPill>
                    }
                  />
                  <SettingsRow
                    title={locale === "tr" ? "YouTube Hesabını Bağla" : "Link YouTube Account"}
                    description={locale === "tr" ? "Bağlı hesap yok" : "No linked account"}
                    control={
                      <Button size="sm" variant="secondary" isDisabled>
                        {locale === "tr" ? "Masaüstü" : "Desktop"}
                      </Button>
                    }
                  />
                </div>
              </div>
            )}

            {section === "notifications" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Bildirimler" : "Notifications"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Masaüstü Engine bildirimleri ve Moments OLED uyarıları."
                      : "Desktop Engine notifications and Moments OLED alerts."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={
                      locale === "tr"
                        ? "Engine'den masaüstü bildirimlerine izin ver"
                        : "Allow desktop Engine notifications"
                    }
                    description={
                      locale === "tr"
                        ? "Cihaz güncellemeleri ve hatalarıyla ilgili masaüstü bildirimleri."
                        : "Desktop alerts for updates and device errors."
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                  <SettingsRow
                    title={
                      locale === "tr" ? "Moments OLED bildirimleri" : "Moments OLED notifications"
                    }
                    description={
                      locale === "tr"
                        ? "Yakalama başladı, Klip kaydedildi, Mikrofon sessize alındı."
                        : "Capture started, Clip saved, Mic muted."
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                </div>
              </div>
            )}

            {section === "gameDetection" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr" ? "Oyun Algılama" : "Game Detection"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Yüklü oyunları otomatik tarama yalnızca yerel işletim sistemi süreç erişimiyle mümkündür."
                      : "Automatic installed-game scanning requires native OS process access."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={
                      locale === "tr" ? "Oyunları otomatik olarak tara" : "Scan games automatically"
                    }
                    description={
                      locale === "tr"
                        ? "QuickSet ve Moments otomatik profil geçişi için."
                        : "Used for QuickSet and Moments auto-switching."
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                </div>
              </div>
            )}

            {section === "quickset" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr"
                      ? "QuickSet Kısayolları & Katmanlar"
                      : "QuickSet Shortcuts & Overlays"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Global klavye kısayolları ve oyun içi yer paylaşımları masaüstü servisi gerektirir."
                      : "Global hotkeys and in-game overlays require a desktop background service."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={
                      locale === "tr"
                        ? "QuickSet Profil Kısayolları (5 Slot)"
                        : "QuickSet Profile Shortcuts (5 Slots)"
                    }
                    description={
                      locale === "tr"
                        ? "Ctrl, Shift, Alt kombinasyonları ile profil geçişi."
                        : "Switch profiles with global Ctrl/Shift/Alt hotkeys."
                    }
                    control={
                      <StatusPill tone="neutral">
                        {locale === "tr" ? "Kilitli" : "Locked"}
                      </StatusPill>
                    }
                  />
                  <SettingsRow
                    title={locale === "tr" ? "Yer Paylaşımlarını Göster" : "Show Overlays"}
                    description={
                      locale === "tr"
                        ? "Konum: Sağ üst (Varsayılan)"
                        : "Position: Top Right (Default)"
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                </div>
              </div>
            )}

            {section === "sonar" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr"
                      ? "Sonar Kısayolları & Bindirmeler"
                      : "Sonar Shortcuts & Overlays"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Sanal ses kanalları (Oyun / Sohbet / Mikrofon) için global kısayollar ve bindirmeler."
                      : "Global hotkeys and overlays for virtual audio channels (Game / Chat / Mic)."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={
                      locale === "tr"
                        ? "Aygıt Değiştirme & Ses Seviyesi Kısayolları"
                        : "Device Switch & Volume Hotkeys"
                    }
                    description={
                      locale === "tr"
                        ? "Ana, Oyun, Sohbet ve Mikrofon kanalları."
                        : "Master, Game, Chat, and Mic channels."
                    }
                    control={
                      <StatusPill tone="neutral">
                        {locale === "tr" ? "Kilitli" : "Locked"}
                      </StatusPill>
                    }
                  />
                  <SettingsRow
                    title={locale === "tr" ? "Sonar Katmanlarını Göster" : "Show Sonar Overlays"}
                    description={
                      locale === "tr"
                        ? "Ses düzeyi, sessize al, aygıt değiştirme bindirmeleri."
                        : "Volume, mute, and device switch overlays."
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                </div>
              </div>
            )}

            {section === "moments" && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {locale === "tr"
                      ? "Moments · Yakalama, Klip ve Kısayollar"
                      : "Moments · Capture, Clips & Shortcuts"}
                  </h3>
                  <p className="text-xs text-muted">
                    {locale === "tr"
                      ? "Donanım hızlandırmalı video yakalama, sabit disk depolama ve otomatik oyun klibi."
                      : "Hardware-accelerated video capture, local disk storage, and auto-clipping."}
                  </p>
                </div>
                <DesktopLockedNotice locale={locale} />
                <div className="card px-5 py-1 opacity-70">
                  <SettingsRow
                    title={locale === "tr" ? "Klip Ayarları ve Bellek" : "Clip Settings & Storage"}
                    description={
                      locale === "tr"
                        ? "1 Dakika · Yüksek · 1080p · 30 FPS"
                        : "1 Minute · High · 1080p · 30 FPS"
                    }
                    control={
                      <StatusPill tone="neutral">
                        {locale === "tr" ? "Masaüstü" : "Desktop"}
                      </StatusPill>
                    }
                  />
                  <SettingsRow
                    title={
                      locale === "tr"
                        ? "Otomatik Klip & Oynanış Yakalama"
                        : "Auto-Clip & Gameplay Capture"
                    }
                    description={
                      locale === "tr"
                        ? "Alt+S (Klip kaydet) · Alt+M (Mikrofon) · Alt+P (Masaüstü)"
                        : "Alt+S (Save clip) · Alt+M (Mic) · Alt+P (Desktop)"
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                  <SettingsRow
                    title={
                      locale === "tr" ? "Oyun Bindirmeleri & Sesler" : "Game Overlays & Sounds"
                    }
                    description={
                      locale === "tr"
                        ? "Sağ üst bildirim katmanı ve dışa aktarılan klip bindirmesi."
                        : "Top-right overlay and exported clip watermark."
                    }
                    control={
                      <HeroSwitch label="" checked={false} isDisabled onChange={() => undefined} />
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="webgg-stage-center">
          <div className="webgg-hero-core" aria-hidden="true" />
          <div className="webgg-hero-ring" aria-hidden="true" />
          <SpatialLeaderOverlay variant="keyboard" />
          <div className="relative z-10 flex flex-col items-center justify-center gap-3 w-full">
            <div className="flex items-end justify-center gap-4">
              <DeviceProductImage
                family="headset-nova-pro"
                category="headset"
                displayName="Arctis Nova Pro Wireless"
                sizeClass="h-40 w-40"
                variant="floating"
              />
              <DeviceProductImage
                family="mouse-aerox5-wireless"
                category="mouse"
                displayName="Aerox 5 Wireless"
                sizeClass="h-36 w-36"
                variant="floating"
              />
            </div>
            <DeviceProductImage
              family="keyboard-apex-pro-gen3"
              category="keyboard"
              displayName="Apex Pro TKL Wireless Gen 3"
              sizeClass="h-44 w-full max-w-[380px]"
              variant="floating"
            />
          </div>
        </div>

        <aside className="webgg-stage-right">
          <div className="card p-1">
            <GlassBandHeader
              tone="indigo"
              icon={<Sliders className="h-4 w-4" aria-hidden="true" />}
              title={locale === "tr" ? "Sistem & Ekosistem Özeti" : "System & Ecosystem Status"}
            />
            <div className="p-3.5 space-y-3 text-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between py-1.5 border-b border-separator">
                  <span className="text-muted">{locale === "tr" ? "Tema" : "Theme"}</span>
                  <StatusPill tone="local">
                    {theme === "dark"
                      ? locale === "tr"
                        ? "Koyu · Liquid Glass"
                        : "Dark · Liquid Glass"
                      : locale === "tr"
                        ? "Açık"
                        : "Light"}
                  </StatusPill>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-separator">
                  <span className="text-muted">
                    {locale === "tr" ? "Canlı Akış" : "Live Policy"}
                  </span>
                  <span className="font-mono font-semibold text-foreground">{streamingPolicy}</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-muted">Anti-Brick</span>
                  <StatusPill tone="ok">
                    {locale === "tr" ? "9 Bootloader Engelli" : "9 Bootloaders Blocked"}
                  </StatusPill>
                </div>
              </div>

              <Button size="sm" variant="primary" fullWidth onPress={onOpenDrawer}>
                {locale === "tr" ? "Audit · Yedek · Diff Aç" : "Open Audit · Backup · Diff"}
              </Button>
            </div>
          </div>

          <div className="card p-1">
            <GlassBandHeader
              tone="cyan"
              icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              title={locale === "tr" ? "Yerel Yedek & Gizlilik" : "Local Backup & Privacy"}
            />
            <div className="p-3.5 space-y-2 text-xs text-muted">
              <p>
                {locale === "tr"
                  ? "Tüm cihaz profilleri, yedekler ve denetim kayıtları yalnızca tarayıcınızda yerel olarak saklanır."
                  : "All device profiles, backups, and audit logs stay strictly local in your browser."}
              </p>
              <div className="flex items-center justify-between pt-1 border-t border-separator">
                <span>{locale === "tr" ? "Telemetri & Bulut" : "Telemetry & Cloud"}</span>
                <StatusPill tone="ok">
                  {locale === "tr" ? "Kapalı (0 Byte)" : "Off (0 B)"}
                </StatusPill>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <div className="webgg-floating-dock">
        <div className="webgg-liquid-chrome px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            <span>
              {locale === "tr"
                ? "Anti-Brick Aktif · Canlı Önizleme: Açık"
                : "Anti-Brick Active · Live Preview: On"}
            </span>
          </span>
          <span className="hidden sm:inline text-border">|</span>
          <Button size="sm" variant="primary" onPress={onOpenDrawer}>
            {locale === "tr" ? "Audit · Yedek · Diff" : "Audit · Backup · Diff"}
          </Button>
        </div>
      </div>
    </section>
  );
}
