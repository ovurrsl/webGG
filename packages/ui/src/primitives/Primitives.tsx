import { type ConnectionMode, type Locale, translate } from "@webgg/core";
import type { StreamingPolicyMode } from "@webgg/effects";
import { type ReactNode, useEffect, useId, useRef } from "react";
import type { StudioQualityTier } from "../studio3d/types.js";
import { LiquidGlassDefs } from "./LiquidGlassDefs.js";

export type WebGGThemeMode = "dark" | "light";
export type WebGGAccent = "amber" | "cyan" | "emerald" | "crimson" | "violet" | "ice";
export type WebGGMotionProfile = "smooth" | "snappy" | "reduced";
export type WebGGTypographyMode = "t1" | "t2";
export type StatusTone = "ok" | "warn" | "local" | "danger" | "neutral";

export interface WebGGStageProps {
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly motion?: WebGGMotionProfile | undefined;
  readonly typography?: WebGGTypographyMode | undefined;
  readonly quality?: StudioQualityTier | undefined;
  readonly children: ReactNode;
}

export function WebGGStage({
  theme,
  accent,
  motion = "smooth",
  typography = "t1",
  quality = "balanced",
  children,
}: WebGGStageProps) {
  return (
    <div
      className="webgg-stage p-4 sm:p-6"
      data-theme={theme}
      data-accent={accent}
      data-motion={motion}
      data-typo={typography}
      data-quality={quality}
    >
      <LiquidGlassDefs />
      <div className="max-w-7xl mx-auto space-y-5">{children}</div>
    </div>
  );
}

export function GlassCard({
  children,
  className = "",
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return <section className={`webgg-glass-card p-4 sm:p-5 ${className}`}>{children}</section>;
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  readonly tone?: StatusTone | undefined;
  readonly children: ReactNode;
}) {
  return (
    <span className="webgg-pill" data-tone={tone}>
      {children}
    </span>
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
    <section
      aria-label={translate(locale, "web.ramDirtyBanner")}
      className="webgg-glass-card webgg-ram-banner px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="space-y-0.5">
        <div className="font-semibold">
          {dirty
            ? translate(locale, "web.ramDirtyBanner")
            : locale === "tr"
              ? `Slot ${activeSlot} Flash ile %100 senkron`
              : `Synced with Slot ${activeSlot} Flash`}
        </div>
        {variant === "C" && dirty && (
          <div className="webgg-muted font-mono tabular-nums">
            {locale === "tr"
              ? `Durum Farkı: Flash Slot ${activeSlot} -> Canlı RAM Önizleme (Kaydedilmedi)`
              : `State Diff: Flash Slot ${activeSlot} -> Live RAM Preview (Uncommitted)`}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {variant === "B" && onToggleAutoFlash && (
          <label className="flex items-center gap-1.5 cursor-pointer font-semibold mr-2">
            <input
              type="checkbox"
              checked={autoFlashEnabled}
              onChange={(e) => onToggleAutoFlash(e.target.checked)}
            />
            <span>Auto-Flash</span>
          </label>
        )}

        {onUndo && (
          <button
            type="button"
            className="webgg-btn px-3 py-1.5"
            disabled={!canUndo || busy}
            onClick={onUndo}
          >
            {translate(locale, "web.undoStep")}
          </button>
        )}

        {dirty && (
          <>
            <button
              type="button"
              className="webgg-btn px-3 py-1.5"
              disabled={busy}
              onClick={onRevert}
            >
              {translate(locale, "web.ramRevert")}
            </button>
            <button
              type="button"
              className="webgg-btn px-3.5 py-1.5"
              data-variant="primary"
              disabled={busy}
              onClick={onCommitFlash}
            >
              {translate(locale, "web.ramCommitFlash", { slot: activeSlot })}
            </button>
          </>
        )}
      </div>
    </section>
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      if (typeof el.showModal === "function" && !el.open) {
        el.showModal();
      } else {
        el.setAttribute("open", "true");
      }
    } else if (typeof el.close === "function" && el.open) {
      el.close();
    } else {
      el.removeAttribute("open");
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="webgg-confirm-title"
      className="webgg-dialog space-y-4 text-xs mx-auto my-auto"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h2 id="webgg-confirm-title" className="text-base font-bold">
        {title}
      </h2>
      <p className="webgg-muted text-sm">{body}</p>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="webgg-btn px-3.5 py-2" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="webgg-btn px-4 py-2"
          data-variant="primary"
          onClick={onApprove}
        >
          {approveLabel}
        </button>
      </div>
    </dialog>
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
      <button
        type="button"
        className="webgg-btn px-2 py-1"
        aria-label={siblingAriaLabel}
        title={siblingAriaLabel}
        onClick={onPairSibling}
      >
        {pairLabel}
      </button>
    ) : null;

  if (availableModes.length <= 1) {
    if (!pairButton) {
      return <StatusPill tone="neutral">{labelFor(activeMode)}</StatusPill>;
    }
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
          <button
            key={mode}
            type="button"
            className="webgg-btn px-2.5 py-1"
            data-active={activeMode === mode ? "true" : "false"}
            onClick={() => onSelectMode(mode)}
          >
            {labelFor(mode)}
          </button>
        ))}
      </fieldset>
      {pairButton}
    </div>
  );
}

const ACCENT_LIST: readonly { readonly id: WebGGAccent; readonly label: string }[] = [
  { id: "amber", label: "Amber" },
  { id: "cyan", label: "Cyan" },
  { id: "emerald", label: "Fosfor" },
  { id: "crimson", label: "Kızıl" },
  { id: "violet", label: "Menekşe" },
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
        className="inline-flex gap-1 border-0 p-0 m-0"
        aria-label={translate(locale, "app.languageToggle")}
      >
        <button
          type="button"
          className="webgg-btn px-2.5 py-1"
          data-active={locale === "tr" ? "true" : "false"}
          onClick={() => onLocaleChange("tr")}
        >
          TR
        </button>
        <button
          type="button"
          className="webgg-btn px-2.5 py-1"
          data-active={locale === "en" ? "true" : "false"}
          onClick={() => onLocaleChange("en")}
        >
          EN
        </button>
      </fieldset>

      <fieldset className="inline-flex gap-1 border-0 p-0 m-0" aria-label="Tema">
        <button
          type="button"
          className="webgg-btn px-2.5 py-1"
          data-active={theme === "dark" ? "true" : "false"}
          onClick={() => onThemeChange("dark")}
        >
          {translate(locale, "web.themeDark")}
        </button>
        <button
          type="button"
          className="webgg-btn px-2.5 py-1"
          data-active={theme === "light" ? "true" : "false"}
          onClick={() => onThemeChange("light")}
        >
          {translate(locale, "web.themeLight")}
        </button>
      </fieldset>

      <label className="inline-flex items-center gap-1.5">
        <span className="webgg-muted font-semibold">{translate(locale, "web.accentLabel")}:</span>
        <select
          aria-label={translate(locale, "web.accentLabel")}
          className="webgg-btn px-2 py-1"
          value={accent}
          onChange={(e) => onAccentChange(e.target.value as WebGGAccent)}
        >
          {ACCENT_LIST.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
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
 * Accessible WAI-ARIA tablist shared across multi-tab hardware studios (zero inline CSS).
 */
export function StudioTabBar<T extends string = string>({
  ariaLabel,
  tabs,
  activeTab,
  onChange,
  idPrefix,
}: StudioTabBarProps<T>) {
  const autoPrefix = useId();
  const prefix = idPrefix ?? autoPrefix;

  return (
    <div role="tablist" aria-label={ariaLabel} className="webgg-tablist">
      {tabs.map((tab, idx) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            id={`${prefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${prefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className="webgg-tab"
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                const next = tabs[(idx + 1) % tabs.length];
                if (next) onChange(next.id);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
                if (prev) onChange(prev.id);
              }
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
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

/**
 * Reusable CSP-clean live RGB/OLED streaming policy selector and hardware release bar.
 */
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
    <div className="webgg-policy-bar space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{translate(locale, "web.streamPolicyLabel")}:</span>
          <fieldset
            className="inline-flex flex-wrap items-center gap-1 border-0 p-0 m-0"
            aria-label={translate(locale, "web.streamPolicyLabel")}
          >
            {STREAMING_POLICIES.map((mode) => (
              <button
                key={mode}
                type="button"
                className="webgg-btn px-2.5 py-1"
                data-active={policy === mode ? "true" : "false"}
                onClick={() => onChangePolicy(mode)}
              >
                {streamPolicyLabel(locale, mode)}
              </button>
            ))}
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="webgg-btn px-3 py-1.5"
            data-variant={streamingActive ? undefined : "primary"}
            data-active={streamingActive ? "true" : "false"}
            onClick={() => onToggleStreaming(!streamingActive)}
          >
            {streamingActive
              ? locale === "tr"
                ? "Canlı Akışı Durdur"
                : "Stop Live Stream"
              : locale === "tr"
                ? "Canlı Akışı Başlat"
                : "Start Live Stream"}
          </button>
          {onReleaseToHardware && (
            <button type="button" className="webgg-btn px-3 py-1.5" onClick={onReleaseToHardware}>
              {releaseLabel ??
                (locale === "tr" ? "Donanıma Bırak (0x62/0x4B)" : "Release to Hardware")}
            </button>
          )}
        </div>
      </div>

      {paused && (
        <div className="flex items-center gap-2">
          <StatusPill tone="warn">{translate(locale, "web.streamPolicyPausedHint")}</StatusPill>
        </div>
      )}
    </div>
  );
}
