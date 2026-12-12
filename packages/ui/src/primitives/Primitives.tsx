import {
  type ConnectionMode,
  type DeviceCategory,
  getDeviceCatalogEntryByFamily,
  type Locale,
  translate,
} from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import {
  Check,
  ChevronLeft,
  Cpu,
  Gamepad2,
  Headphones,
  Keyboard,
  Lightbulb,
  Mouse,
  Search,
  Sparkles,
  Speaker,
  X,
} from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Chip,
  DialogTrigger,
  GlassPopover,
  Label,
  Modal,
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
          <span className="inline-flex items-center justify-center text-muted shrink-0">
            {icon}
          </span>
        )}
        <HeadingTag className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-foreground/90">
          {title}
        </HeadingTag>
        {subtitle && (
          <span className="text-[11px] font-medium text-muted whitespace-nowrap">{subtitle}</span>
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

export interface LiquidGlassPopoverItem {
  readonly id: string;
  readonly label: string;
  readonly selected?: boolean | undefined;
  readonly icon?: ReactNode | undefined;
  readonly onSelect: () => void;
}

export interface LiquidGlassPopoverMenuProps {
  readonly trigger: ReactNode;
  readonly ariaLabel: string;
  readonly items?: readonly LiquidGlassPopoverItem[] | undefined;
  readonly children?: ((close: () => void) => ReactNode) | undefined;
  readonly placement?: "bottom start" | "bottom end" | "bottom" | undefined;
  readonly className?: string | undefined;
}

/**
 * Anchored `.regular` Liquid Glass Popover (WWDC25 Rule 2), built on headless React Aria.
 */
export function LiquidGlassPopoverMenu({
  trigger,
  ariaLabel,
  items,
  children,
  placement = "bottom start",
  className = "",
}: LiquidGlassPopoverMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      {trigger}
      <GlassPopover placement={placement} offset={8} className={className} aria-label={ariaLabel}>
        <div role="dialog" aria-label={ariaLabel} className="space-y-0.5 text-xs outline-none">
          {items?.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.onSelect();
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl text-left transition-colors cursor-pointer border-0 ${
                item.selected
                  ? "bg-white/[0.14] text-foreground font-semibold"
                  : "bg-transparent text-foreground/85 hover:bg-white/[0.08] hover:text-foreground"
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.selected && (
                <Check className="h-3.5 w-3.5 text-foreground shrink-0" aria-hidden="true" />
              )}
            </button>
          ))}
          {children?.(() => setOpen(false))}
        </div>
      </GlassPopover>
    </DialogTrigger>
  );
}

export interface TopDoubleRowCapsuleProps {
  readonly breadcrumbRoot: string; // e.g. "Engine /" | "Devices /"
  readonly breadcrumbTitle: ReactNode; // text or device-switcher <select>
  readonly titleIcon?: ReactNode | undefined;
  readonly showBackButton?: boolean | undefined;
  readonly backLabel?: string | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly contextAction?: ReactNode | undefined;
  readonly searchValue?: string | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly onSearchChange?: ((value: string) => void) | undefined;
  readonly iconUtilityGroup?: ReactNode | undefined;
  readonly statusProfileGroup?: ReactNode | undefined;
  readonly statusBadges?: ReactNode | undefined;
  readonly utilityActions?: ReactNode | undefined;
  readonly tabs: readonly {
    readonly id: string;
    readonly label: string;
    readonly icon?: ReactNode | undefined;
    readonly active: boolean;
    readonly onSelect: () => void;
  }[];
  readonly onLogoClick?: (() => void) | undefined;
}

/**
 * WWDC25 Liquid Glass v3.0 Floating Toolbar:
 * - Leading: optional isolated 1:1 circular Back (`<`) button + Brand/Title capsule (12px gap)
 * - Center: monochromatic floating Tab Bar capsule with sliding rim-lens active pill
 * - Trailing: 3 separate floating Liquid Glass shapes (Morphing Search Circle | Icon-Only Capsule | Status & Profile Capsule)
 */
export function TopDoubleRowCapsule({
  breadcrumbTitle,
  titleIcon,
  showBackButton = false,
  backLabel = "Geri",
  onBack,
  contextAction,
  searchValue,
  searchPlaceholder = "Cihaz veya ayar ara...",
  onSearchChange,
  iconUtilityGroup,
  statusProfileGroup,
  statusBadges,
  utilityActions,
  tabs,
  onLogoClick,
}: TopDoubleRowCapsuleProps) {
  const [searchExpanded, setSearchExpanded] = useState(Boolean(searchValue));
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const hasSearch = onSearchChange !== undefined || searchValue !== undefined;

  useEffect(() => {
    if (searchExpanded) {
      searchInputRef.current?.focus();
    }
  }, [searchExpanded]);

  return (
    <header
      data-liquid-toolbar="v3"
      className="webgg-top-capsule w-full min-h-[46px] flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 py-1"
    >
      {/* LEADING ZONE: Isolated 1:1 Circular Back Button (detail views) + Title/Brand Glass Pill */}
      <div className="flex items-center gap-3 shrink-0 min-w-0">
        {showBackButton && onBack && (
          <button
            type="button"
            data-isolated-back="true"
            aria-label={backLabel}
            onClick={onBack}
            className="webgg-glass-circle"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        <div className="webgg-glass-pill h-10 px-4 inline-flex items-center gap-2.5 shrink-0 min-w-0">
          {!showBackButton ? (
            <>
              <button
                type="button"
                onClick={onLogoClick}
                className="inline-flex items-center gap-2 text-left bg-transparent border-0 p-0 cursor-pointer shrink-0"
              >
                <svg
                  viewBox="0 0 28 28"
                  className="h-5 w-5 text-foreground shrink-0"
                  aria-hidden="true"
                  fill="none"
                >
                  <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeWidth="2.2" />
                  <circle cx="14" cy="14" r="3.4" fill="currentColor" />
                  <path
                    d="M14 2.5V5.5M14 22.5V25.5M2.5 14H5.5M22.5 14H25.5"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-[14px] font-bold tracking-tight text-foreground lowercase">
                  steelseries
                </span>
              </button>
              <span className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />
              <div className="text-[13px] font-medium text-muted whitespace-nowrap flex items-center gap-1.5">
                {breadcrumbTitle}
              </div>
            </>
          ) : (
            <div className="text-[13px] font-semibold text-foreground whitespace-nowrap flex items-center gap-2 min-w-0">
              {titleIcon && <span className="text-foreground/85 shrink-0">{titleIcon}</span>}
              {breadcrumbTitle}
            </div>
          )}
          {contextAction && (
            <div className="hidden md:flex items-center shrink-0">{contextAction}</div>
          )}
        </div>
      </div>

      {/* CENTER ZONE: Monochromatic Floating Liquid Glass Tab Bar Pill */}
      {tabs.length > 0 && (
        <nav
          aria-label="Ana Modüller"
          className="webgg-glass-pill webgg-top-tab-capsule order-3 lg:order-2 mx-auto"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-active={tab.active ? "true" : "false"}
              aria-current={tab.active ? "page" : undefined}
              onClick={tab.onSelect}
              className="webgg-top-tab"
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* TRAILING ZONE: 3 Strictly Separated Liquid Glass Shapes (Search Circle | Icon-Only Pill | Status & Profile Pill) */}
      <div className="flex items-center gap-2.5 shrink-0 order-2 lg:order-3">
        {/* Shape 1: GlassEffectContainer Metaball Morphing Circular Search */}
        {hasSearch && (
          <div
            data-morph-search="true"
            data-expanded={searchExpanded ? "true" : "false"}
            className="webgg-glass-pill webgg-morph-search shrink-0"
          >
            {searchExpanded ? (
              <>
                <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label={searchPlaceholder}
                  placeholder={searchPlaceholder}
                  value={searchValue ?? ""}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      onSearchChange?.("");
                      setSearchExpanded(false);
                    }
                  }}
                  onBlur={() => {
                    if (!(searchValue ?? "").trim()) {
                      setSearchExpanded(false);
                    }
                  }}
                  className="w-full min-w-0 bg-transparent border-0 text-xs text-foreground placeholder:text-muted/75 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Aramayı Kapat"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onSearchChange?.("");
                    setSearchExpanded(false);
                  }}
                  className="h-5 w-5 rounded-full inline-flex items-center justify-center text-muted hover:text-foreground bg-transparent border-0 cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                aria-label={searchPlaceholder}
                onClick={() => setSearchExpanded(true)}
                className="h-full w-full inline-flex items-center justify-center bg-transparent border-0 text-foreground/90 hover:text-foreground cursor-pointer"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Shape 2: Strictly Icon-Only Liquid Glass Capsule (ZERO mixed text labels) */}
        {iconUtilityGroup && (
          <div
            data-toolbar-group="icons"
            className="webgg-glass-pill h-10 px-1.5 inline-flex items-center gap-0.5 shrink-0"
          >
            {iconUtilityGroup}
          </div>
        )}

        {/* Shape 3: Status & Identity Liquid Glass Capsule */}
        {statusProfileGroup && (
          <div
            data-toolbar-group="identity"
            className="webgg-glass-pill h-10 px-3 inline-flex items-center gap-2.5 shrink-0"
          >
            {statusProfileGroup}
          </div>
        )}

        {/* Backward-compatible fallback if a caller passes legacy statusBadges/utilityActions */}
        {!iconUtilityGroup && !statusProfileGroup && (statusBadges || utilityActions) && (
          <div className="flex items-center gap-2 shrink-0">
            {statusBadges}
            {utilityActions}
          </div>
        )}
      </div>
    </header>
  );
}

export interface SecondaryContextCapsuleProps {
  readonly leftBadge: ReactNode;
  readonly centerPills?: ReactNode | undefined;
  readonly rightAction?: ReactNode | undefined;
  readonly className?: string | undefined;
}

export function SecondaryContextCapsule({
  leftBadge,
  centerPills,
  rightAction,
  className = "",
}: SecondaryContextCapsuleProps) {
  return (
    <div
      className={`webgg-secondary-capsule w-full min-h-[44px] px-3 sm:px-3.5 py-1.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 text-xs ${className}`.trim()}
    >
      <div className="flex items-center gap-2 min-w-0 shrink-0">{leftBadge}</div>
      {centerPills && (
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1 justify-start xl:justify-center">
          {centerPills}
        </div>
      )}
      {rightAction && <div className="flex items-center gap-2 shrink-0">{rightAction}</div>}
    </div>
  );
}

export interface BottomActionCapsuleProps {
  readonly leftContent?: ReactNode | undefined;
  readonly livePreviewLabel?: string | undefined;
  readonly livePreviewActive?: boolean | undefined;
  readonly onToggleLivePreview?: ((next: boolean) => void) | undefined;
  readonly onUndo?: (() => void) | undefined;
  readonly undoDisabled?: boolean | undefined;
  readonly undoLabel?: string | undefined;
  readonly primaryLabel?: string | undefined;
  readonly onPrimaryAction?: (() => void) | undefined;
  readonly primaryDisabled?: boolean | undefined;
  readonly extraActions?: ReactNode | undefined;
}

export function BottomActionCapsule({
  leftContent,
  livePreviewLabel,
  livePreviewActive = true,
  onToggleLivePreview,
  onUndo,
  undoDisabled = false,
  undoLabel = "Geri Al",
  primaryLabel,
  onPrimaryAction,
  primaryDisabled = false,
  extraActions,
}: BottomActionCapsuleProps) {
  return (
    <div className="webgg-floating-dock">
      <div className="webgg-bottom-capsule w-fit mx-auto px-3.5 py-2 flex flex-wrap items-center justify-center gap-2.5 text-xs">
        {leftContent}
        {leftContent && (livePreviewLabel || onUndo || primaryLabel || extraActions) && (
          <span className="hidden sm:inline h-4 w-px bg-white/12" aria-hidden="true" />
        )}
        {livePreviewLabel &&
          (onToggleLivePreview ? (
            <button
              type="button"
              onClick={() => onToggleLivePreview(!livePreviewActive)}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <span
                className={`h-2 w-2 rounded-full ${livePreviewActive ? "bg-[#10B981]" : "bg-[#F59E0B]"}`}
                aria-hidden="true"
              />
              <span>{livePreviewLabel}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span
                className={`h-2 w-2 rounded-full ${livePreviewActive ? "bg-[#10B981]" : "bg-[#F59E0B]"}`}
                aria-hidden="true"
              />
              <span>{livePreviewLabel}</span>
            </span>
          ))}
        {extraActions}
        {onUndo && (
          <Button size="sm" variant="secondary" isDisabled={undoDisabled} onPress={onUndo}>
            {undoLabel}
          </Button>
        )}
        {primaryLabel && onPrimaryAction && (
          <Button
            size="sm"
            variant="primary"
            isDisabled={primaryDisabled}
            onPress={onPrimaryAction}
          >
            {primaryLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

export interface SpatialHardwareStageProps {
  readonly leftColumn: ReactNode;
  readonly centerStage: ReactNode;
  readonly rightColumn: ReactNode;
  readonly leaders?: ReactNode | undefined;
  readonly ambientRgb?: string | undefined; // e.g. "255, 138, 44" for ambient RGB color spill (Rule 4)
  readonly className?: string | undefined;
}

export function SpatialHardwareStage({
  leftColumn,
  centerStage,
  rightColumn,
  leaders,
  ambientRgb,
  className = "",
}: SpatialHardwareStageProps) {
  const stageStyle = ambientRgb
    ? ({ "--webgg-ambient-rgb": ambientRgb } as CSSProperties)
    : undefined;
  return (
    <div
      data-ambient-spill={ambientRgb ? "true" : undefined}
      style={stageStyle}
      className={`webgg-spatial-workspace ${className}`.trim()}
    >
      <div className="webgg-spatial-col-left">{leftColumn}</div>
      <div className="webgg-spatial-center-stage">
        <div className="webgg-hero-core" aria-hidden="true" />
        {centerStage}
      </div>
      {leaders && <div className="webgg-spatial-leaders-layer hidden lg:block">{leaders}</div>}
      <div className="webgg-spatial-col-right">{rightColumn}</div>
    </div>
  );
}

export type SpatialLeaderVariant =
  | "keyboard"
  | "mouse"
  | "mouse8k"
  | "headset"
  | "speaker"
  | "mousepad"
  | "controller"
  | "pairing"
  | "prismDesk"
  | "settingsCluster"
  | "mouseButtonMap6"
  | "mouseUnderside"
  | "mouseButtonMap9"
  | "mouseZones3"
  | "apexMeta"
  | "apexOledCorner"
  | "novaBaseDac"
  | "arena9Lighting"
  | "qckTwoZone";

export interface SpatialLeaderOverlayProps {
  readonly variant: SpatialLeaderVariant;
  readonly showMouseZones?: boolean | undefined;
  readonly activeAnchors?: readonly string[] | undefined;
  readonly labels?:
    | readonly { readonly text: string; readonly x: number; readonly y: number }[]
    | undefined;
}

interface LeaderSegment {
  readonly id?: string;
  readonly d: string;
  readonly cx: number;
  readonly cy: number;
}

function getLeaderSegments(variant: SpatialLeaderVariant): readonly LeaderSegment[] {
  switch (variant) {
    case "pairing":
      return [
        { id: "dongle", d: "M 275 250 H 478", cx: 478, cy: 250 },
        { id: "usbc-tip", d: "M 925 178 H 760 V 218 H 696", cx: 696, cy: 218 },
        { id: "usbc-body", d: "M 925 252 H 712", cx: 712, cy: 252 },
        { id: "braided-cable", d: "M 925 336 H 782 V 280 H 718", cx: 718, cy: 280 },
      ];
    case "prismDesk":
      return [
        { id: "mouse-box", d: "M 925 152 H 756 V 222 H 716", cx: 716, cy: 222 },
        { id: "mousepad-edge", d: "M 925 384 H 770 V 336 H 714", cx: 714, cy: 336 },
      ];
    case "settingsCluster":
      return [
        { id: "kb-pcb", d: "M 275 118 H 502 V 172", cx: 502, cy: 172 },
        { id: "kb-oled", d: "M 275 394 H 510", cx: 510, cy: 394 },
        { id: "dac-top", d: "M 925 134 H 718 V 192", cx: 718, cy: 192 },
        { id: "mouse-wheel", d: "M 925 384 H 706 V 398", cx: 706, cy: 398 },
      ];
    case "mouseButtonMap6":
      return [
        { id: "B1", d: "M 275 112 H 498 V 154 H 554", cx: 554, cy: 154 },
        { id: "B2", d: "M 275 164 H 516 V 172 H 604", cx: 604, cy: 172 },
        { id: "B3", d: "M 275 214 H 506 V 206 H 578", cx: 578, cy: 206 },
        { id: "B4", d: "M 275 264 H 482 V 256 H 542", cx: 542, cy: 256 },
        { id: "B5", d: "M 275 312 H 490 V 292 H 548", cx: 548, cy: 292 },
        { id: "B6", d: "M 275 360 H 526 V 242 H 584", cx: 584, cy: 242 },
      ];
    case "mouseUnderside":
      return [
        { id: "sensor", d: "M 275 250 H 584", cx: 584, cy: 250 },
        { id: "angle", d: "M 925 178 H 694 V 230 H 632", cx: 632, cy: 230 },
        { id: "bounce", d: "M 925 344 H 712 V 290 H 644", cx: 644, cy: 290 },
      ];
    case "mouseButtonMap9":
      return [
        { id: "B1", d: "M 275 92 H 512 V 144 H 566", cx: 566, cy: 144 },
        { id: "B3", d: "M 275 154 H 520 V 182 H 586", cx: 586, cy: 182 },
        { id: "B7", d: "M 275 228 H 502 V 234 H 544", cx: 544, cy: 234 },
        { id: "B9", d: "M 275 298 H 488 V 274 H 532", cx: 532, cy: 274 },
        { id: "cpi", d: "M 925 152 H 686 V 196 H 628", cx: 628, cy: 196 },
      ];
    case "mouseZones3":
      return [
        { id: "zone1", d: "M 275 148 H 516 V 176 H 574", cx: 574, cy: 176 },
        { id: "zone2", d: "M 275 252 H 566", cx: 566, cy: 252 },
        { id: "zone3", d: "M 275 356 H 516 V 322 H 572", cx: 572, cy: 322 },
        { id: "smart", d: "M 925 252 H 646", cx: 646, cy: 252 },
      ];
    case "apexMeta":
      return [
        { id: "I", d: "M 275 124 H 516 V 184 H 566", cx: 566, cy: 184 },
        { id: "O", d: "M 275 186 H 532 V 202 H 592", cx: 592, cy: 202 },
        { id: "Q", d: "M 275 248 H 496 V 224 H 534", cx: 534, cy: 224 },
        { id: "T", d: "M 275 310 H 512 V 248 H 564", cx: 564, cy: 248 },
        { id: "Fn", d: "M 925 252 H 662", cx: 662, cy: 252 },
      ];
    case "apexOledCorner":
      return [
        { id: "region", d: "M 275 164 H 496 V 214", cx: 496, cy: 214 },
        { id: "oled", d: "M 925 214 H 674 V 182 H 628", cx: 628, cy: 182 },
      ];
    case "novaBaseDac":
      return [
        { id: "power", d: "M 275 156 H 518 V 212", cx: 518, cy: 212 },
        { id: "bt", d: "M 275 344 H 512 V 286", cx: 512, cy: 286 },
        { id: "oled-dac", d: "M 925 222 H 648 V 248", cx: 648, cy: 248 },
      ];
    case "arena9Lighting":
      return [
        { id: "z1", d: "M 275 148 H 512 V 164", cx: 512, cy: 164 },
        { id: "z3", d: "M 275 332 H 508 V 314", cx: 508, cy: 314 },
        { id: "z2", d: "M 925 148 H 692 V 164", cx: 692, cy: 164 },
        { id: "z4", d: "M 925 332 H 694 V 314", cx: 694, cy: 314 },
      ];
    case "qckTwoZone":
      return [
        { id: "top-edge", d: "M 275 154 H 462 V 192", cx: 462, cy: 192 },
        { id: "bottom-edge", d: "M 925 348 H 732 V 318", cx: 732, cy: 318 },
      ];
    case "keyboard":
      return [
        { id: "k1", d: "M 275 164 H 492 V 210", cx: 492, cy: 210 },
        { id: "k2", d: "M 275 342 H 506 V 296", cx: 506, cy: 296 },
        { id: "k3", d: "M 925 164 H 708 V 210", cx: 708, cy: 210 },
        { id: "k4", d: "M 925 342 H 694 V 296", cx: 694, cy: 296 },
      ];
    case "mousepad":
      return [
        { id: "m1", d: "M 275 176 H 504 V 218", cx: 504, cy: 218 },
        { id: "m2", d: "M 275 334 H 516 V 294", cx: 516, cy: 294 },
        { id: "m3", d: "M 925 176 H 696 V 218", cx: 696, cy: 218 },
        { id: "m4", d: "M 925 334 H 684 V 294", cx: 684, cy: 294 },
      ];
    case "mouse8k":
      return [
        { id: "m8k-left-click", d: "M 275 138 H 502 V 176 H 552", cx: 552, cy: 176 },
        { id: "m8k-side", d: "M 275 260 H 484 V 248 H 532", cx: 532, cy: 248 },
        { id: "m8k-sensor", d: "M 275 366 H 514 V 312 H 584", cx: 584, cy: 312 },
        { id: "m8k-uwb", d: "M 925 148 H 706 V 192 H 644", cx: 644, cy: 192 },
        { id: "m8k-scroll", d: "M 925 256 H 698 V 222 H 604", cx: 604, cy: 222 },
        { id: "m8k-base", d: "M 925 362 H 712 V 326 H 652", cx: 652, cy: 326 },
      ];
    case "controller":
      return [
        { id: "ds-l2", d: "M 275 122 H 462 V 144 H 516", cx: 516, cy: 144 },
        { id: "ds-lstick", d: "M 275 248 H 486 V 274 H 542", cx: 542, cy: 274 },
        { id: "ds-dpad", d: "M 275 352 H 458 V 236 H 498", cx: 498, cy: 236 },
        { id: "ds-r2", d: "M 925 122 H 738 V 144 H 684", cx: 684, cy: 144 },
        { id: "ds-touchbar", d: "M 925 234 H 714 V 188 H 600", cx: 600, cy: 188 },
        { id: "ds-rstick", d: "M 925 352 H 718 V 274 H 658", cx: 658, cy: 274 },
      ];
    default:
      return [
        { id: "d1", d: "M 275 148 H 504 V 198", cx: 504, cy: 198 },
        { id: "d2", d: "M 275 256 H 496", cx: 496, cy: 256 },
        { id: "d3", d: "M 275 362 H 512 V 312", cx: 512, cy: 312 },
        { id: "d4", d: "M 925 148 H 696 V 198", cx: 696, cy: 198 },
        { id: "d5", d: "M 925 256 H 704", cx: 704, cy: 256 },
        { id: "d6", d: "M 925 362 H 688 V 312", cx: 688, cy: 312 },
      ];
  }
}

/**
 * 1px #6C63FF strict 90° orthogonal blueprint leader lines + glowing hardware anchor dots
 * matching the Spatial HUD reference design language.
 */
export function SpatialLeaderOverlay({
  variant,
  showMouseZones = false,
  activeAnchors,
  labels,
}: SpatialLeaderOverlayProps) {
  const segments = getLeaderSegments(variant);
  const activeSet = activeAnchors ? new Set(activeAnchors) : null;

  return (
    <svg
      data-spatial-leaders="true"
      className="webgg-stage-contour"
      viewBox="0 0 1200 520"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      {showMouseZones && (
        <>
          <rect
            x="512"
            y="108"
            width="176"
            height="86"
            rx="6"
            stroke="rgba(34, 211, 238, 0.72)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <rect
            x="512"
            y="206"
            width="176"
            height="92"
            rx="6"
            stroke="rgba(34, 211, 238, 0.72)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <rect
            x="512"
            y="310"
            width="176"
            height="86"
            rx="6"
            stroke="rgba(34, 211, 238, 0.72)"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
        </>
      )}

      {segments.map((seg) => {
        const isHighlighted = !activeSet || (seg.id !== undefined && activeSet.has(seg.id));
        return (
          <g key={`${seg.cx}-${seg.cy}-${seg.d}`} opacity={isHighlighted ? 1 : 0.45}>
            <path
              d={seg.d}
              stroke="#6C63FF"
              strokeWidth="1"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <circle cx={seg.cx} cy={seg.cy} r="7" fill="rgba(108, 99, 255, 0.35)" />
            <circle cx={seg.cx} cy={seg.cy} r="3" fill="#E0E7FF" />
          </g>
        );
      })}

      {labels?.map((lbl, idx) => {
        const pillX = variant === "qckTwoZone" ? (idx === 0 ? 340 : 860) : lbl.x;
        const pillWidth = Math.max(46, lbl.text.length * 6.5 + 18);
        return (
          <g key={`${lbl.text}-${lbl.x}-${lbl.y}`}>
            <rect
              x={pillX - pillWidth / 2}
              y={lbl.y - 11}
              width={pillWidth}
              height="22"
              rx="6"
              fill="rgba(14, 18, 26, 0.92)"
              stroke="rgba(108, 99, 255, 0.78)"
              strokeWidth="1"
            />
            <text
              x={pillX}
              y={lbl.y + 3.5}
              textAnchor="middle"
              fill="#F5F5F7"
              fontSize="10"
              fontWeight="700"
            >
              {lbl.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface RotaryBrightnessDialProps {
  readonly locale: Locale;
  readonly valueByte: number; // 0x00 | 0x55 | 0xAA | 0xFF
  readonly onChange: (nextByte: number) => void;
}

const ROTARY_STOPS: readonly {
  readonly byte: number;
  readonly pctLabel: string;
  readonly labelTr: string;
  readonly labelEn: string;
  readonly angleDeg: number;
  readonly posClass: string;
}[] = [
  {
    byte: 0x00,
    pctLabel: "0%",
    labelTr: "Kapalı",
    labelEn: "Off",
    angleDeg: -135,
    posClass: "bottom-2 left-1 text-left",
  },
  {
    byte: 0x55,
    pctLabel: "33%",
    labelTr: "Düşük",
    labelEn: "Low",
    angleDeg: -45,
    posClass: "top-2 left-1 text-left",
  },
  {
    byte: 0xaa,
    pctLabel: "66%",
    labelTr: "Orta",
    labelEn: "Med",
    angleDeg: 45,
    posClass: "top-2 right-1 text-right",
  },
  {
    byte: 0xff,
    pctLabel: "100%",
    labelTr: "Yüksek (%100)",
    labelEn: "High (100%)",
    angleDeg: 135,
    posClass: "bottom-1 right-0 text-right",
  },
];

export function RotaryBrightnessDial({ locale, valueByte, onChange }: RotaryBrightnessDialProps) {
  const nearestStop = ROTARY_STOPS.reduce((best, cur) =>
    Math.abs(cur.byte - valueByte) < Math.abs(best.byte - valueByte) ? cur : best,
  );
  const pct = Math.round((Math.max(0, Math.min(255, valueByte)) / 255) * 100);
  const glowAlpha = Math.max(0.08, pct / 100);

  return (
    <div className="relative h-48 w-full max-w-[270px] mx-auto flex items-center justify-center">
      {/* Radial 4-stop labels around the circular dial */}
      {ROTARY_STOPS.map((stop) => {
        const active = nearestStop.byte === stop.byte;
        return (
          <button
            key={stop.byte}
            type="button"
            aria-label={stop.pctLabel}
            aria-pressed={active}
            onClick={() => onChange(stop.byte)}
            className={`absolute ${stop.posClass} z-10 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer bg-transparent border-0 ${
              active ? "text-foreground font-semibold" : "text-muted hover:text-foreground"
            }`}
          >
            {locale === "tr" ? stop.labelTr : stop.labelEn}
          </button>
        );
      })}

      {/* Glowing lightbulb dial */}
      <div className="relative h-32 w-32 flex items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-4 rounded-full pointer-events-none transition-opacity"
          style={{
            background: `radial-gradient(circle, rgba(253, 224, 71, ${glowAlpha * 0.45}) 0%, rgba(245, 158, 11, ${glowAlpha * 0.18}) 52%, transparent 74%)`,
          }}
        />
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="rgba(255,255,255,0.03)"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="4"
          />
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="#FDE68A"
            strokeOpacity={0.85}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${Math.round((pct / 100) * 216)} 300`}
            transform="rotate(135 60 60)"
          />
          {ROTARY_STOPS.map((stop) => (
            <g key={`dot-${stop.byte}`} transform={`rotate(${stop.angleDeg} 60 60)`}>
              <circle
                cx="60"
                cy="14"
                r={nearestStop.byte === stop.byte ? 4.5 : 2.5}
                fill={nearestStop.byte === stop.byte ? "#FDE047" : "rgba(255,255,255,0.45)"}
                stroke={nearestStop.byte === stop.byte ? "#ffffff" : "none"}
                strokeWidth="1"
              />
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <Lightbulb
            className="h-9 w-9 transition-all"
            style={{
              color: pct === 0 ? "#64748b" : "#FDE047",
              filter: pct > 0 ? `drop-shadow(0 0 10px rgba(253, 224, 71, ${glowAlpha}))` : "none",
            }}
            aria-hidden="true"
          />
          <span className="text-[10px] font-bold tabular-nums text-foreground/85 mt-0.5">
            %{pct}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface ParametricEqChartProps {
  readonly bandsDb: readonly number[]; // 10 bands (-12..+12 dB)
  readonly nodeColors?: readonly string[] | undefined;
  readonly showBandHeaders?: boolean | undefined;
  readonly onChangeBand?: ((index: number, nextDb: number) => void) | undefined;
  readonly ariaLabel?: string | undefined;
}

const DEFAULT_EQ_NODE_COLORS: readonly string[] = [
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#EAB308",
  "#84CC16",
  "#10B981",
  "#06B6D4",
  "#38BDF8",
  "#6C63FF",
  "#A855F7",
];

const EQ_BAND_HEADERS = ["Sub Bas", "Bas", "Alçak Mid", "Orta Mid", "Yüksek Mid", "Tizler"];

export function ParametricEqChart({
  bandsDb,
  nodeColors = DEFAULT_EQ_NODE_COLORS,
  showBandHeaders = false,
  onChangeBand,
  ariaLabel = "Parametric EQ Chart",
}: ParametricEqChartProps) {
  const safeBands = bandsDb.length > 0 ? bandsDb : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const width = 420;
  const height = 160;
  const padX = 24;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = safeBands.map((db, idx) => {
    const clamped = Math.max(-12, Math.min(12, db));
    const x = padX + (idx / Math.max(1, safeBands.length - 1)) * plotW;
    const y = padY + ((12 - clamped) / 24) * plotH;
    return { x, y, db: clamped, idx };
  });

  const linePath = points
    .map((pt, idx) => {
      if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      const prev = points[idx - 1];
      if (!prev) return "";
      const cx = (prev.x + pt.x) / 2;
      return `C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1]?.x.toFixed(1)} ${(padY + plotH / 2).toFixed(1)} L ${points[0]?.x.toFixed(1)} ${(padY + plotH / 2).toFixed(1)} Z`
      : "";

  return (
    <div className="space-y-1.5">
      {showBandHeaders && (
        <div className="grid grid-cols-6 gap-1 text-[10px] font-medium text-muted text-center">
          {EQ_BAND_HEADERS.map((hdr) => (
            <span key={hdr} className="truncate">
              {hdr}
            </span>
          ))}
        </div>
      )}
      <div className="relative w-full h-36 rounded-xl border border-white/10 bg-[#080B11]/85 overflow-hidden">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full"
        >
          <defs>
            <linearGradient id="webggEqFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#6C63FF" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#6C63FF" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[-12, -6, 0, 6, 12].map((db) => {
            const y = padY + ((12 - db) / 24) * plotH;
            return (
              <line
                key={db}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke={db === 0 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.07)"}
                strokeWidth="1"
              />
            );
          })}
          {points.map((pt) => (
            <line
              key={`v-${pt.idx}`}
              x1={pt.x}
              x2={pt.x}
              y1={padY}
              y2={height - padY}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
          ))}
          {areaPath && <path d={areaPath} fill="url(#webggEqFill)" />}
          {linePath && <path d={linePath} fill="none" stroke="#6C63FF" strokeWidth="2" />}
          {points.map((pt) => {
            const color = nodeColors[pt.idx % nodeColors.length] ?? "#6C63FF";
            return (
              <circle
                key={`node-${pt.idx}`}
                cx={pt.x}
                cy={pt.y}
                r="5"
                fill={color}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            );
          })}
        </svg>
        {onChangeBand &&
          points.map((pt) => (
            <button
              key={`btn-${pt.idx}`}
              type="button"
              aria-label={`Band ${pt.idx + 1}: ${pt.db} dB`}
              onClick={() => onChangeBand(pt.idx, pt.db === 0 ? 3 : 0)}
              style={{
                left: `${(pt.x / width) * 100}%`,
                top: `${(pt.y / height) * 100}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-transparent border-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5200]"
            />
          ))}
      </div>
    </div>
  );
}

export interface AngleProtractorWidgetProps {
  readonly angleDeg: number; // -45..+45
  readonly enabled: boolean;
  readonly onChangeAngle: (nextDeg: number) => void;
  readonly onToggleEnabled: (enabled: boolean) => void;
}

export function AngleProtractorWidget({
  angleDeg,
  enabled,
  onChangeAngle,
  onToggleEnabled,
}: AngleProtractorWidgetProps) {
  const clamped = Math.max(-45, Math.min(45, angleDeg));
  const rad = ((clamped - 90) * Math.PI) / 180;
  const nx = 90 + Math.cos(rad) * 56;
  const ny = 90 + Math.sin(rad) * 56;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <HeroSwitch label="Döndürme" checked={enabled} onChange={onToggleEnabled} />
        <span className="font-mono text-xs font-bold tabular-nums text-foreground">
          {clamped > 0 ? `+${clamped}°` : `${clamped}°`}
        </span>
      </div>
      <svg viewBox="0 0 180 104" className="w-full h-24" aria-hidden="true">
        <path
          d="M 22 90 A 68 68 0 0 1 158 90"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <line
          x1="90"
          y1="90"
          x2={nx}
          y2={ny}
          stroke={enabled ? "#6C63FF" : "rgba(255,255,255,0.35)"}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="90" cy="90" r="5" fill="#FF5200" />
        <text x="18" y="102" fill="#94a3b8" fontSize="9">
          -45°
        </text>
        <text x="85" y="16" fill="#94a3b8" fontSize="9">
          0°
        </text>
        <text x="148" y="102" fill="#94a3b8" fontSize="9">
          +45°
        </text>
      </svg>
      <HeroSlider
        label="Kavrama Açısı"
        min={-45}
        max={45}
        step={1}
        value={clamped}
        displayValue={`${clamped > 0 ? `+${clamped}` : clamped}°`}
        neutralValue={0}
        neutralLabel="0°"
        ticks={9}
        minLabel="-45°"
        maxLabel="+45°"
        isDisabled={!enabled}
        onChange={onChangeAngle}
      />
    </div>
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
  readonly ticks?: number | readonly number[] | undefined;
  readonly neutralValue?: number | undefined;
  readonly neutralLabel?: string | undefined;
  readonly minLabel?: string | undefined;
  readonly maxLabel?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * Pure React Aria + Tailwind v4 WWDC25 Liquid Glass Slider:
 * - Oblong pill thumb (matte white idle -> 1.15x transparent optical-lens Liquid Glass on active/drag)
 * - Optional discrete `SliderTick` notches (`ticks`)
 * - Optional bipolar `neutralValue` center-origin fill + neutral anchor caption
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
  ticks,
  neutralValue,
  neutralLabel,
  minLabel,
  maxLabel,
  className = "w-full",
}: HeroSliderProps) {
  const showFooterScale = Boolean(minLabel || maxLabel || neutralLabel);
  const neutralPct =
    neutralValue !== undefined && max > min
      ? Math.max(0, Math.min(100, ((neutralValue - min) / (max - min)) * 100))
      : 50;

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
        <Label className="text-xs font-medium text-foreground/90">{label}</Label>
        <Slider.Output className="font-mono text-xs font-semibold tabular-nums text-foreground">
          {() => displayValue ?? String(value)}
        </Slider.Output>
      </div>
      <Slider.Track>
        <Slider.Ticks ticks={ticks} neutralValue={neutralValue} />
        <Slider.Fill neutralValue={neutralValue} />
        <Slider.Thumb aria-label={label} />
      </Slider.Track>
      {showFooterScale && (
        <div
          className="relative flex items-center justify-between text-[10px] font-mono text-muted tabular-nums min-h-[14px]"
          aria-hidden="true"
        >
          <span>{minLabel ?? ""}</span>
          {neutralLabel && (
            <span className="absolute -translate-x-1/2" style={{ left: `${neutralPct}%` }}>
              {neutralLabel}
            </span>
          )}
          <span>{maxLabel ?? ""}</span>
        </div>
      )}
    </Slider>
  );
}

export interface HeroSwitchProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly isDisabled?: boolean | undefined;
  readonly tone?: "indigo" | "accent" | undefined;
  readonly ariaLabel?: string | undefined;
}

export function HeroSwitch({
  label,
  checked,
  onChange,
  isDisabled = false,
  tone = "indigo",
  ariaLabel,
}: HeroSwitchProps) {
  return (
    <Switch
      isSelected={checked}
      isDisabled={isDisabled}
      onChange={onChange}
      {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
      className={`inline-flex flex-row items-center gap-2.5 ${tone === "accent" ? "switch--accent" : ""}`.trim()}
    >
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      {label ? (
        <Switch.Content>
          <Label className="text-xs font-medium text-foreground">{label}</Label>
        </Switch.Content>
      ) : null}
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
            variant="secondary"
            className={
              activeMode === mode
                ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                : ""
            }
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

const _ACCENT_LIST: readonly { readonly id: WebGGAccent; readonly label: string }[] = [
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
  onLocaleChange,
  onThemeChange,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent?: WebGGAccent;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange?: (accent: WebGGAccent) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <fieldset
        className="webgg-seg-group m-0"
        aria-label={translate(locale, "app.languageToggle")}
      >
        <Button
          size="sm"
          variant={locale === "tr" ? "secondary" : "ghost"}
          className="h-7 px-2 text-[11px]"
          onPress={() => onLocaleChange("tr")}
        >
          TR
        </Button>
        <Button
          size="sm"
          variant={locale === "en" ? "secondary" : "ghost"}
          className="h-7 px-2 text-[11px]"
          onPress={() => onLocaleChange("en")}
        >
          EN
        </Button>
      </fieldset>

      <fieldset className="webgg-seg-group m-0" aria-label="Tema">
        <Button
          size="sm"
          variant={theme === "dark" ? "secondary" : "ghost"}
          className="h-7 px-2 text-[11px]"
          onPress={() => onThemeChange("dark")}
        >
          {translate(locale, "web.themeDark")}
        </Button>
        <Button
          size="sm"
          variant={theme === "light" ? "secondary" : "ghost"}
          className="h-7 px-2 text-[11px]"
          onPress={() => onThemeChange("light")}
        >
          {translate(locale, "web.themeLight")}
        </Button>
      </fieldset>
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
                variant="secondary"
                className={
                  policy === mode
                    ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : ""
                }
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
            variant="secondary"
            className={
              streamingActive
                ? ""
                : "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
            }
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
