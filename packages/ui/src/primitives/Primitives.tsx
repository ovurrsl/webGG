import {
  type ConnectionMode,
  type DeviceCategory,
  getDeviceCatalogEntryByFamily,
  type Locale,
  translate,
} from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import { Check, Cpu, Gamepad2, Headphones, Keyboard, Mouse, Sparkles, Speaker } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import {
  Alert,
  Button,
  Card,
  Chip,
  Label,
  ListBox,
  Modal,
  Select,
  Separator,
  Slider,
  Surface,
  Switch,
  Tabs,
} from "./ui-kit.js";

export type WebGGThemeMode = "dark" | "light";
export type WebGGAccent = "amber" | "cyan" | "emerald" | "crimson" | "violet" | "ice";
export type StatusTone = "ok" | "warn" | "local" | "danger" | "neutral";

function toneToChipColor(
  tone: StatusTone,
): "success" | "warning" | "accent" | "danger" | "default" {
  switch (tone) {
    case "ok":
      return "success";
    case "warn":
      return "warning";
    case "local":
      return "accent";
    case "danger":
      return "danger";
    case "neutral":
      return "default";
  }
}

export function resolveDeviceCategory(
  family: string | null | undefined,
  explicitCategory?: DeviceCategory | null,
): DeviceCategory {
  if (explicitCategory) return explicitCategory;
  const entry = getDeviceCatalogEntryByFamily(family);
  if (entry) return entry.category;
  if (family?.includes("keyboard")) return "keyboard";
  if (family?.includes("mousemat")) return "mousepad";
  if (family?.includes("mouse")) return "mouse";
  if (family?.includes("headset")) return "headset";
  if (family?.includes("audio") || family?.includes("speaker")) return "speaker";
  return "controller";
}

export function deviceCategoryLabel(locale: Locale, category: DeviceCategory): string {
  if (locale === "tr") {
    switch (category) {
      case "headset":
        return "Kulaklık";
      case "keyboard":
        return "Klavye";
      case "mouse":
        return "Fare";
      case "mousepad":
        return "Mousepad";
      case "speaker":
        return "5.1 Hoparlör";
      case "controller":
        return "Oyun Kumandası";
    }
  }
  switch (category) {
    case "headset":
      return "Headset";
    case "keyboard":
      return "Keyboard";
    case "mouse":
      return "Mouse";
    case "mousepad":
      return "Mousepad";
    case "speaker":
      return "5.1 Speakers";
    case "controller":
      return "Controller";
  }
}

export function DeviceCategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  readonly category: DeviceCategory;
  readonly className?: string;
}) {
  switch (category) {
    case "keyboard":
      return <Keyboard className={className} aria-hidden="true" />;
    case "mouse":
      return <Mouse className={className} aria-hidden="true" />;
    case "headset":
      return <Headphones className={className} aria-hidden="true" />;
    case "speaker":
      return <Speaker className={className} aria-hidden="true" />;
    case "mousepad":
      return <Sparkles className={className} aria-hidden="true" />;
    case "controller":
      return <Gamepad2 className={className} aria-hidden="true" />;
    default:
      return <Cpu className={className} aria-hidden="true" />;
  }
}

export function DeviceProductImage({
  family,
  category,
  imagePath,
  displayName,
  sizeClass = "h-28 w-28",
  variant = "framed",
}: {
  readonly family: string | null | undefined;
  readonly category?: DeviceCategory | null | undefined;
  readonly imagePath?: string | null | undefined;
  readonly displayName: string;
  readonly sizeClass?: string;
  readonly variant?: "framed" | "floating";
}) {
  const entry = getDeviceCatalogEntryByFamily(family);
  const resolvedCategory = resolveDeviceCategory(family, category);
  const src = imagePath ?? entry?.imagePath ?? null;

  if (variant === "floating") {
    return (
      <div className={`${sizeClass} shrink-0 flex items-center justify-center p-1 webgg-hero-prod`}>
        {src ? (
          <img src={src} alt={displayName} className="h-full w-full object-contain" />
        ) : (
          <DeviceCategoryIcon category={resolvedCategory} className="h-12 w-12 text-muted" />
        )}
      </div>
    );
  }

  return (
    <Surface
      variant="secondary"
      className={`${sizeClass} shrink-0 rounded-2xl border border-border overflow-hidden flex items-center justify-center p-2`}
    >
      {src ? (
        <img src={src} alt={displayName} className="h-full w-full object-contain" />
      ) : (
        <DeviceCategoryIcon category={resolvedCategory} className="h-10 w-10 text-muted" />
      )}
    </Surface>
  );
}

export type GlassBandTone = "indigo" | "green" | "cyan" | "violet" | "mag";

export interface GlassBandHeaderProps {
  readonly tone?: GlassBandTone | undefined;
  readonly icon?: ReactNode | undefined;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly actions?: ReactNode | undefined;
  readonly as?: "div" | "h2" | "h3" | undefined;
}

/**
 * Clean studio card header with optional icon chip and hairline separator.
 */
export function GlassBandHeader({
  tone = "indigo",
  icon,
  title,
  subtitle,
  actions,
  as: HeadingTag = "div",
}: GlassBandHeaderProps) {
  return (
    <div className={`webgg-glass-band webgg-glass-band--${tone}`}>
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span className="webgg-glass-band__icon h-7 w-7 rounded-lg bg-surface-secondary border border-border flex items-center justify-center shrink-0">
            {icon}
          </span>
        )}
        <HeadingTag className="text-[13px] font-bold tracking-tight leading-snug text-foreground">
          {title}
        </HeadingTag>
        {subtitle && (
          <span className="text-xs font-medium text-muted whitespace-nowrap">{subtitle}</span>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export interface CompatGlassPillProps {
  readonly badge?: string | undefined;
  readonly label: string;
}

/**
 * Two-part frosted compatibility pill (`✓ UYUMLU | ...`).
 */
export function CompatGlassPill({ badge = "UYUMLU", label }: CompatGlassPillProps) {
  return (
    <div className="webgg-compat-pill">
      <span className="webgg-compat-pill__badge">
        <Check className="h-3 w-3 text-success shrink-0" aria-hidden="true" />
        <span>{badge}</span>
      </span>
      <span className="text-foreground truncate">{label}</span>
    </div>
  );
}

export type SpatialLeaderVariant = "keyboard" | "mouse" | "headset" | "speaker" | "mousepad";

export interface SpatialLeaderOverlayProps {
  readonly variant: SpatialLeaderVariant;
  readonly showMouseZones?: boolean | undefined;
}

/**
 * 90° orthogonal blueprint leader lines + glowing hardware anchor nodes matching
 * the Spatial HUD reference design language.
 */
export function SpatialLeaderOverlay({
  variant,
  showMouseZones = false,
}: SpatialLeaderOverlayProps) {
  const leftNodes =
    variant === "keyboard"
      ? [
          { path: "M 0 68 L 138 68 L 182 104", cx: 182, cy: 104 },
          { path: "M 0 212 L 154 212 L 198 172", cx: 198, cy: 172 },
        ]
      : variant === "mousepad"
        ? [
            { path: "M 0 84 L 116 84 L 154 110", cx: 154, cy: 110 },
            { path: "M 0 198 L 122 198 L 160 172", cx: 160, cy: 172 },
          ]
        : [
            { path: "M 0 68 L 168 68 L 222 106", cx: 222, cy: 106 },
            { path: "M 0 140 L 158 140 L 208 140", cx: 208, cy: 140 },
            { path: "M 0 212 L 172 212 L 226 176", cx: 226, cy: 176 },
          ];

  const rightNodes =
    variant === "keyboard"
      ? [
          { path: "M 640 68 L 502 68 L 458 104", cx: 458, cy: 104 },
          { path: "M 640 212 L 486 212 L 442 172", cx: 442, cy: 172 },
        ]
      : variant === "mousepad"
        ? [
            { path: "M 640 84 L 524 84 L 486 110", cx: 486, cy: 110 },
            { path: "M 640 198 L 518 198 L 480 172", cx: 480, cy: 172 },
          ]
        : [
            { path: "M 640 68 L 472 68 L 418 106", cx: 418, cy: 106 },
            { path: "M 640 140 L 482 140 L 432 140", cx: 432, cy: 140 },
            { path: "M 640 212 L 468 212 L 414 176", cx: 414, cy: 176 },
          ];

  return (
    <svg
      data-spatial-leaders="true"
      className="webgg-stage-contour"
      viewBox="0 0 640 280"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        cx="320"
        cy="140"
        rx="210"
        ry="88"
        stroke="rgba(129, 140, 248, 0.22)"
        strokeWidth="1"
        strokeDasharray="4 6"
      />
      <ellipse
        cx="320"
        cy="140"
        rx="148"
        ry="62"
        stroke="rgba(56, 189, 248, 0.22)"
        strokeWidth="1"
      />

      {showMouseZones && (
        <>
          <rect
            x="244"
            y="40"
            width="152"
            height="64"
            rx="6"
            stroke="rgba(129, 140, 248, 0.58)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <rect
            x="244"
            y="108"
            width="152"
            height="66"
            rx="6"
            stroke="rgba(129, 140, 248, 0.58)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <rect
            x="244"
            y="178"
            width="152"
            height="64"
            rx="6"
            stroke="rgba(129, 140, 248, 0.58)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
        </>
      )}

      {[...leftNodes, ...rightNodes].map((node) => (
        <g key={`${node.cx}-${node.cy}-${node.path}`}>
          <path
            d={node.path}
            stroke="rgba(129, 140, 248, 0.78)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={node.cx} cy={node.cy} r="8" fill="rgba(129, 140, 248, 0.3)" />
          <circle cx={node.cx} cy={node.cy} r="3.75" fill="#e0e7ff" />
        </g>
      ))}
    </svg>
  );
}

export interface HardwareHeroBannerProps {
  readonly family: string | null | undefined;
  readonly category?: DeviceCategory | null | undefined;
  readonly imagePath?: string | null | undefined;
  readonly displayName: string;
  readonly subtitle?: string | undefined;
  readonly tone?: GlassBandTone | undefined;
  readonly compatLabel?: string | undefined;
  readonly compatBadge?: string | undefined;
  readonly badges?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
}

/**
 * Backlit radial-core + halo showcase header for each hardware studio.
 */
export function HardwareHeroBanner({
  family,
  category,
  imagePath,
  displayName,
  subtitle,
  compatLabel,
  compatBadge,
  badges,
  actions,
  children,
}: HardwareHeroBannerProps) {
  return (
    <section
      className="webgg-hero-stage p-4 sm:p-5 flex flex-col lg:flex-row items-center justify-between gap-4"
      aria-label={displayName}
    >
      <div className="webgg-hero-core" aria-hidden="true" />
      <div className="webgg-hero-ring" aria-hidden="true" />

      <div className="relative z-10 flex items-center gap-4 min-w-0 flex-1 w-full">
        <DeviceProductImage
          family={family}
          category={category}
          imagePath={imagePath}
          displayName={displayName}
          sizeClass="h-24 w-24 sm:h-28 sm:w-28"
          variant="floating"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">{displayName}</h2>
            {compatLabel && <CompatGlassPill badge={compatBadge} label={compatLabel} />}
          </div>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          {badges && <div className="flex flex-wrap items-center gap-1.5">{badges}</div>}
          {children}
        </div>
      </div>

      {actions && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
          {actions}
        </div>
      )}
    </section>
  );
}

export interface WebGGStageProps {
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly children: ReactNode;
}

/**
 * Pure React Aria + Tailwind v4 Liquid Glass application stage synchronizing root dark/light class & `data-theme`,
 * layered over cosmic-indigo radial light beams and peripheral accent arcs (`v3 · Cam`).
 */
export function WebGGStage({ theme, accent, children }: WebGGStageProps) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.accent = accent;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
  }, [theme, accent]);

  return (
    <div
      className={`webgg-cam-stage min-h-dvh w-full text-foreground antialiased ${theme}`}
      data-theme={theme}
      data-accent={accent}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  readonly tone?: StatusTone | undefined;
  readonly children: ReactNode;
}) {
  return (
    <Chip size="sm" variant="soft" color={toneToChipColor(tone)}>
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}

export interface HeroSliderProps {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step?: number | undefined;
  readonly value: number;
  readonly displayValue?: string | undefined;
  readonly onChange: (value: number) => void;
  readonly isDisabled?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Pure React Aria + Tailwind v4 Slider wrapping Label, Slider.Output, Slider.Track, Slider.Fill, Slider.Thumb.
 */
export function HeroSlider({
  label,
  min,
  max,
  step = 1,
  value,
  displayValue,
  onChange,
  isDisabled = false,
  className = "w-full",
}: HeroSliderProps) {
  return (
    <Slider
      className={className}
      value={value}
      minValue={min}
      maxValue={max}
      step={step}
      isDisabled={isDisabled}
      onChange={(next) => {
        const numeric = typeof next === "number" ? next : (next[0] ?? min);
        onChange(numeric);
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <Label className="text-xs font-semibold">{label}</Label>
        <Slider.Output className="font-mono text-xs tabular-nums">
          {() => displayValue ?? String(value)}
        </Slider.Output>
      </div>
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb aria-label={label} />
      </Slider.Track>
    </Slider>
  );
}

export interface HeroSwitchProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly isDisabled?: boolean | undefined;
}

export function HeroSwitch({ label, checked, onChange, isDisabled = false }: HeroSwitchProps) {
  return (
    <Switch
      isSelected={checked}
      isDisabled={isDisabled}
      onChange={onChange}
      className="inline-flex flex-row items-center gap-2.5"
    >
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      <Switch.Content>
        <Label className="text-xs font-medium text-foreground">{label}</Label>
      </Switch.Content>
    </Switch>
  );
}

export interface RamDirtyBannerProps {
  readonly locale: Locale;
  readonly dirty: boolean;
  readonly activeSlot: number;
  readonly canUndo?: boolean | undefined;
  readonly variant?: "A" | "B" | "C" | undefined;
  readonly autoFlashEnabled?: boolean | undefined;
  readonly onToggleAutoFlash?: ((next: boolean) => void) | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly onRevert: () => void;
  readonly onCommitFlash: () => void;
  readonly busy?: boolean | undefined;
}

export function RamDirtyBanner({
  locale,
  dirty,
  activeSlot,
  canUndo = false,
  variant = "A",
  autoFlashEnabled = false,
  onToggleAutoFlash,
  onUndo,
  onRevert,
  onCommitFlash,
  busy = false,
}: RamDirtyBannerProps) {
  if (!dirty && variant === "A" && !canUndo) {
    return null;
  }

  return (
    <Alert
      status={dirty ? "warning" : "success"}
      aria-label={translate(locale, "web.ramDirtyBanner")}
    >
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title className="text-xs font-semibold">
          {dirty
            ? translate(locale, "web.ramDirtyBanner")
            : locale === "tr"
              ? `Slot ${activeSlot} Flash ile %100 senkron`
              : `Synced with Slot ${activeSlot} Flash`}
        </Alert.Title>
        {variant === "C" && dirty && (
          <Alert.Description className="font-mono text-xs tabular-nums">
            {locale === "tr"
              ? `Durum Farkı: Flash Slot ${activeSlot} -> Canlı RAM Önizleme (Kaydedilmedi)`
              : `State Diff: Flash Slot ${activeSlot} -> Live RAM Preview (Uncommitted)`}
          </Alert.Description>
        )}
      </Alert.Content>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onToggleAutoFlash && (
          <HeroSwitch
            label={locale === "tr" ? "Otomatik Kayıt" : "Auto-Save"}
            checked={autoFlashEnabled}
            onChange={onToggleAutoFlash}
          />
        )}
        {onUndo && (
          <Button size="sm" variant="secondary" isDisabled={busy || !canUndo} onPress={onUndo}>
            {locale === "tr" ? "Geri Al" : "Undo"}
          </Button>
        )}
        {dirty && (
          <>
            <Button size="sm" variant="tertiary" isDisabled={busy} onPress={onRevert}>
              {translate(locale, "web.ramRevert")}
            </Button>
            <Button size="sm" variant="primary" isDisabled={busy} onPress={onCommitFlash}>
              {translate(locale, "web.ramCommitFlash", { slot: activeSlot })}
            </Button>
          </>
        )}
      </div>
    </Alert>
  );
}

export interface NativeConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly body: string;
  readonly approveLabel: string;
  readonly cancelLabel: string;
  readonly onApprove: () => void;
  readonly onCancel: () => void;
}

export function NativeConfirmDialog({
  open,
  title,
  body,
  approveLabel,
  cancelLabel,
  onApprove,
  onCancel,
}: NativeConfirmDialogProps) {
  return (
    <Modal>
      <Modal.Backdrop
        isOpen={open}
        onOpenChange={(isOpen) => {
          if (!isOpen) onCancel();
        }}
      >
        <Modal.Container placement="center" size="sm">
          <Modal.Dialog aria-labelledby="webgg-confirm-title">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading id="webgg-confirm-title">{title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">{body}</p>
            </Modal.Body>
            <Modal.Footer className="gap-2">
              <Button size="sm" variant="tertiary" onPress={onCancel}>
                {cancelLabel}
              </Button>
              <Button size="sm" variant="primary" onPress={onApprove}>
                {approveLabel}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export interface TransportSwitchPillProps {
  readonly locale: Locale;
  readonly activeMode: ConnectionMode;
  readonly availableModes: readonly ConnectionMode[];
  readonly ungrantedSiblingMode?: ConnectionMode | null | undefined;
  readonly siblingAriaLabel?: string | undefined;
  readonly onSelectMode: (mode: ConnectionMode) => void;
  readonly onPairSibling?: (() => void) | undefined;
}

export function TransportSwitchPill({
  locale,
  activeMode,
  availableModes,
  ungrantedSiblingMode = null,
  siblingAriaLabel,
  onSelectMode,
  onPairSibling,
}: TransportSwitchPillProps) {
  const labelFor = (mode: ConnectionMode): string => {
    if (mode === "wired") return translate(locale, "device.modeWired");
    if (mode === "wireless") return translate(locale, "device.modeWireless");
    return translate(locale, "device.modeBaseStation");
  };

  const pairLabel =
    ungrantedSiblingMode === "wired"
      ? translate(locale, "web.pairSiblingWired")
      : ungrantedSiblingMode === "wireless"
        ? translate(locale, "web.pairSiblingWireless")
        : null;

  const pairButton =
    pairLabel && onPairSibling ? (
      <Button
        size="sm"
        variant="outline"
        {...(siblingAriaLabel ? { "aria-label": siblingAriaLabel } : {})}
        onPress={onPairSibling}
      >
        {pairLabel}
      </Button>
    ) : null;

  if (availableModes.length <= 1) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <StatusPill tone="neutral">{labelFor(activeMode)}</StatusPill>
        {pairButton}
      </div>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <fieldset
        className="inline-flex items-center gap-1 border-0 p-0 m-0"
        aria-label={translate(locale, "device.activeTransport")}
      >
        {availableModes.map((mode) => (
          <Button
            key={mode}
            size="sm"
            variant={activeMode === mode ? "primary" : "secondary"}
            data-active={activeMode === mode ? "true" : "false"}
            onPress={() => onSelectMode(mode)}
          >
            {labelFor(mode)}
          </Button>
        ))}
      </fieldset>
      {pairButton}
    </div>
  );
}

const ACCENT_LIST: readonly { readonly id: WebGGAccent; readonly label: string }[] = [
  { id: "violet", label: "Engine Turuncu" },
  { id: "amber", label: "Amber" },
  { id: "cyan", label: "Cyan" },
  { id: "emerald", label: "Fosfor" },
  { id: "crimson", label: "Kızıl" },
  { id: "ice", label: "Buz" },
];

export function ThemeAndLocaleToolbar({
  locale,
  theme,
  accent,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <fieldset
        className="webgg-seg-group m-0"
        aria-label={translate(locale, "app.languageToggle")}
      >
        <Button
          size="sm"
          variant={locale === "tr" ? "primary" : "ghost"}
          onPress={() => onLocaleChange("tr")}
        >
          TR
        </Button>
        <Button
          size="sm"
          variant={locale === "en" ? "primary" : "ghost"}
          onPress={() => onLocaleChange("en")}
        >
          EN
        </Button>
      </fieldset>

      <fieldset className="webgg-seg-group m-0" aria-label="Tema">
        <Button
          size="sm"
          variant={theme === "dark" ? "primary" : "ghost"}
          onPress={() => onThemeChange("dark")}
        >
          {translate(locale, "web.themeDark")}
        </Button>
        <Button
          size="sm"
          variant={theme === "light" ? "primary" : "ghost"}
          onPress={() => onThemeChange("light")}
        >
          {translate(locale, "web.themeLight")}
        </Button>
      </fieldset>

      <Select
        className="w-36"
        aria-label={translate(locale, "web.accentLabel")}
        value={accent}
        variant="secondary"
        onChange={(next) => {
          if (next) onAccentChange(String(next) as WebGGAccent);
        }}
      >
        <Label className="sr-only">{translate(locale, "web.accentLabel")}</Label>
        <Select.Trigger className="h-8 text-xs">
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {ACCENT_LIST.map((item) => (
              <ListBox.Item key={item.id} id={item.id} textValue={item.label}>
                {item.label}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
    </div>
  );
}

export interface StudioTabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

export interface StudioTabBarProps<T extends string = string> {
  readonly ariaLabel: string;
  readonly tabs: readonly StudioTabItem<T>[];
  readonly activeTab: T;
  readonly onChange: (tabId: T) => void;
  readonly idPrefix?: string | undefined;
}

/**
 * Pure React Aria + Tailwind v4 Tabs bar using underline (`secondary`) indicator.
 */
export function StudioTabBar<T extends string = string>({
  ariaLabel,
  tabs,
  activeTab,
  onChange,
}: StudioTabBarProps<T>) {
  return (
    <Tabs
      selectedKey={activeTab}
      onSelectionChange={(key) => onChange(String(key) as T)}
      variant="secondary"
      className="w-auto"
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label={ariaLabel}>
          {tabs.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id} className="whitespace-nowrap">
              {tab.label}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
      {tabs.map((tab) => (
        <Tabs.Panel key={tab.id} id={tab.id} className="sr-only">
          {tab.label}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}

export interface StreamingPolicyBarProps {
  readonly locale: Locale;
  readonly policy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly paused: boolean;
  readonly onChangePolicy: (next: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
  readonly onReleaseToHardware?: (() => void) | undefined;
  readonly releaseLabel?: string | undefined;
}

const STREAMING_POLICIES: readonly StreamingPolicyMode[] = [
  "smartBattery",
  "continuous",
  "singleFrame",
];

function streamPolicyLabel(locale: Locale, mode: StreamingPolicyMode): string {
  switch (mode) {
    case "smartBattery":
      return translate(locale, "web.streamPolicySmartBattery");
    case "continuous":
      return translate(locale, "web.streamPolicyContinuous");
    case "singleFrame":
      return translate(locale, "web.streamPolicySingleFrame");
  }
}

export function StreamingPolicyBar({
  locale,
  policy,
  streamingActive,
  paused,
  onChangePolicy,
  onToggleStreaming,
  onReleaseToHardware,
  releaseLabel,
}: StreamingPolicyBarProps) {
  return (
    <Surface variant="secondary" className="rounded-2xl p-3 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{translate(locale, "web.streamPolicyLabel")}:</span>
          <fieldset
            className="inline-flex flex-wrap items-center gap-1 border-0 p-0 m-0"
            aria-label={translate(locale, "web.streamPolicyLabel")}
          >
            {STREAMING_POLICIES.map((mode) => (
              <Button
                key={mode}
                size="sm"
                variant={policy === mode ? "primary" : "tertiary"}
                onPress={() => onChangePolicy(mode)}
              >
                {streamPolicyLabel(locale, mode)}
              </Button>
            ))}
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={streamingActive ? "secondary" : "primary"}
            onPress={() => onToggleStreaming(!streamingActive)}
          >
            {streamingActive
              ? locale === "tr"
                ? "Canlı Akışı Durdur"
                : "Stop Live Stream"
              : locale === "tr"
                ? "Canlı Akışı Başlat"
                : "Start Live Stream"}
          </Button>
          {onReleaseToHardware && (
            <Button size="sm" variant="outline" onPress={onReleaseToHardware}>
              {releaseLabel ??
                (locale === "tr" ? "Donanıma Bırak (0x62/0x4B)" : "Release to Hardware")}
            </Button>
          )}
        </div>
      </div>

      {paused && (
        <div className="flex items-center gap-2">
          <StatusPill tone="warn">{translate(locale, "web.streamPolicyPausedHint")}</StatusPill>
        </div>
      )}
    </Surface>
  );
}

export { Card, Separator, Surface };
