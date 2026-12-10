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
import { type ReactNode, useState } from "react";
import {
  GlassCard,
  RamDirtyBanner,
  StatusPill,
  ThemeAndLocaleToolbar,
  TransportSwitchPill,
  type WebGGAccent,
  type WebGGThemeMode,
} from "../primitives/Primitives.js";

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
      <div className="space-y-0.5 text-left">
        <div className="flex flex-wrap items-center gap-2 font-semibold">
          <span>{title}</span>
          <StatusPill tone="local">
            {deviceName} · {pidHex}
          </StatusPill>
        </div>
        <p className="webgg-muted">{body}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="webgg-btn px-3.5 py-1.5"
          data-variant="primary"
          onClick={onAuthorize}
        >
          {actionLabel}
        </button>
        <button type="button" className="webgg-btn px-3 py-1.5" onClick={onDismiss}>
          {translate(locale, "web.cablePromptDismiss")}
        </button>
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
    <div className="space-y-6">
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
          <button
            type="button"
            className="webgg-btn px-5 py-2.5 text-sm"
            data-variant="primary"
            onClick={onConnectPrimary}
          >
            {translate(locale, "web.connectPrimary")}
          </button>
          <button type="button" className="webgg-btn px-4 py-2.5" onClick={onScanGranted}>
            {translate(locale, "web.scanGranted")}
          </button>
          {onConnectAsync && (
            <button type="button" className="webgg-btn px-3.5 py-2.5" onClick={onConnectAsync}>
              {translate(locale, "web.syncAsync")}
            </button>
          )}
          {onConnectNovaSync && (
            <button type="button" className="webgg-btn px-3.5 py-2.5" onClick={onConnectNovaSync}>
              {translate(locale, "web.syncNova")}
            </button>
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
  readonly activeMode: ConnectionMode;
  readonly availableModes: readonly ConnectionMode[];
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly sleeping: boolean;
  readonly queuedCount: number;
  readonly dirtyRam: boolean;
  readonly firstWriteConfirmed: boolean;
  readonly requiresFirstWriteConfirm?: boolean | undefined;
}

export function BentoOverviewGrid({
  locale,
  theme,
  accent,
  devices,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onConnectPrimary,
  onScanGranted,
  onSelectTransportMode,
  onOpenFocus,
  onOpenDrawer,
  onFlushQueue,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onConnectPrimary: () => void;
  readonly onScanGranted: () => void;
  readonly onSelectTransportMode: (logicalId: string, mode: ConnectionMode) => void;
  readonly onOpenFocus: (logicalId: string) => void;
  readonly onOpenDrawer: () => void;
  readonly onFlushQueue: (logicalId: string) => void;
}) {
  return (
    <div className="space-y-5">
      <header className="webgg-glass-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-sm">{translate(locale, "web.brandTitle")}</div>
          <div className="text-xs webgg-muted">
            {translate(locale, "device.connectedCount", { count: devices.length })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onConnectPrimary}>
            {translate(locale, "web.connectPrimary")}
          </button>
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onScanGranted}>
            {translate(locale, "web.scanGranted")}
          </button>
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onOpenDrawer}>
            {translate(locale, "web.drawerToggle")}
          </button>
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {devices.map((dev) => {
          const lowBat = isLowBatteryWarning(dev.batteryPercent, dev.isCharging);
          return (
            <GlassCard key={dev.logicalId} className="flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold">{dev.displayName}</h2>
                  {dev.sleeping ? (
                    <StatusPill tone="warn">
                      {translate(locale, "web.sleepQueueBadge", { count: dev.queuedCount })}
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
                  {(dev.family === "mouse-aerox3-gen2" || dev.family === "mouse-aerox5-wireless") &&
                    (dev.requiresFirstWriteConfirm === false ? (
                      <StatusPill tone="ok">
                        {translate(locale, "web.hardwareReadBadge")}
                      </StatusPill>
                    ) : (
                      <StatusPill tone={dev.firstWriteConfirmed ? "local" : "warn"}>
                        {dev.firstWriteConfirmed
                          ? translate(locale, "web.localShadowBadge")
                          : translate(locale, "web.needsConfirmBadge")}
                      </StatusPill>
                    ))}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-current/10">
                <TransportSwitchPill
                  locale={locale}
                  activeMode={dev.activeMode}
                  availableModes={dev.availableModes}
                  onSelectMode={(mode) => onSelectTransportMode(dev.logicalId, mode)}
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
          );
        })}
      </div>
    </div>
  );
}

export function DeviceFocusLayout({
  locale,
  theme,
  accent,
  device,
  dirtyRam,
  activeSlot,
  canUndo,
  pendingSiblingPrompt,
  onAuthorizeSibling,
  onDismissSibling,
  onLocaleChange,
  onThemeChange,
  onAccentChange,
  onBackToBento,
  onSelectTransportMode,
  onOpenDrawer,
  onUndo,
  onRevertRam,
  onCommitFlash,
  onFlushQueue,
  children,
}: {
  readonly locale: Locale;
  readonly theme: WebGGThemeMode;
  readonly accent: WebGGAccent;
  readonly device: BentoDeviceCardItem;
  readonly dirtyRam: boolean;
  readonly activeSlot: number;
  readonly canUndo: boolean;
  readonly pendingSiblingPrompt?: PendingSiblingBannerPayload | null | undefined;
  readonly onAuthorizeSibling?: (() => void) | undefined;
  readonly onDismissSibling?: (() => void) | undefined;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onThemeChange: (theme: WebGGThemeMode) => void;
  readonly onAccentChange: (accent: WebGGAccent) => void;
  readonly onBackToBento: () => void;
  readonly onSelectTransportMode: (mode: ConnectionMode) => void;
  readonly onOpenDrawer: () => void;
  readonly onUndo?: (() => void) | undefined;
  readonly onRevertRam: () => void;
  readonly onCommitFlash: () => void;
  readonly onFlushQueue: () => void;
  readonly children: ReactNode;
}) {
  const lowBat = isLowBatteryWarning(device.batteryPercent, device.isCharging);

  return (
    <div className="space-y-4">
      <header className="webgg-glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onBackToBento}>
            ← {translate(locale, "web.navAllDevices")}
          </button>
          <span className="font-bold text-sm">{device.displayName}</span>
          <TransportSwitchPill
            locale={locale}
            activeMode={device.activeMode}
            availableModes={device.availableModes}
            onSelectMode={onSelectTransportMode}
          />
          {device.sleeping ? (
            <StatusPill tone="warn">
              {translate(locale, "web.sleepQueueBadge", { count: device.queuedCount })}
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
          {device.queuedCount > 0 && (
            <button type="button" className="webgg-btn px-2.5 py-1" onClick={onFlushQueue}>
              {translate(locale, "web.flushQueue")}
            </button>
          )}
          {lowBat && (
            <StatusPill tone="danger">{translate(locale, "web.lowBatteryAlert")}</StatusPill>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="webgg-btn px-3 py-1.5" onClick={onOpenDrawer}>
            {translate(locale, "web.drawerToggle")}
          </button>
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

      <RamDirtyBanner
        locale={locale}
        dirty={dirtyRam}
        activeSlot={activeSlot}
        canUndo={canUndo}
        onUndo={onUndo}
        onRevert={onRevertRam}
        onCommitFlash={onCommitFlash}
      />

      {children}
    </div>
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
