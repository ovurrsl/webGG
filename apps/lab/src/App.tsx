import { translate } from "@webgg/core";
import { isWebHidSupported } from "@webgg/transport";
import { useEffect } from "react";
import { AuditAndPacketConsole } from "./components/AuditAndPacketConsole.js";
import { ChannelConnectorBar } from "./components/ChannelConnectorBar.js";
import { DeviceInventoryPanel } from "./components/DeviceInventoryPanel.js";
import { GuidedTestBench } from "./components/GuidedTestBench.js";
import { UnsupportedBrowserScreen } from "./components/UnsupportedBrowserScreen.js";
import { useLabStore } from "./store/lab-store.js";

export interface AppProps {
  readonly webHidSupportedOverride?: boolean;
}

export function App({ webHidSupportedOverride }: AppProps = {}) {
  const locale = useLabStore((s) => s.locale);
  const flags = useLabStore((s) => s.flags);
  const statusAnnouncement = useLabStore((s) => s.statusAnnouncement);
  const setLocale = useLabStore((s) => s.setLocale);
  const initStorage = useLabStore((s) => s.initStorage);

  const webHidSupported = webHidSupportedOverride ?? isWebHidSupported();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translate(locale, "app.title");
  }, [locale]);

  useEffect(() => {
    if (webHidSupported) {
      void initStorage();
    }
  }, [webHidSupported, initStorage]);

  if (!webHidSupported) {
    return <UnsupportedBrowserScreen />;
  }

  return (
    <div className="min-h-screen bg-[var(--color-lab-bg)] text-[var(--color-lab-ink)] flex flex-col">
      <a
        href="#main-content"
        className="visually-hidden fixed top-2 left-2 z-50 rounded bg-[var(--color-lab-accent)] px-3 py-2 text-xs font-semibold text-slate-950"
      >
        {locale === "tr" ? "Ana içeriğe atla" : "Skip to main content"}
      </a>

      <header className="border-b border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--color-lab-ink)]">
              {translate(locale, "app.title")}
            </h1>
            <p className="text-xs text-[var(--color-lab-muted)]">
              {translate(locale, "app.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                flags.labWriteUnlock
                  ? "border-amber-500/60 bg-amber-950/40 text-[var(--color-lab-warn)]"
                  : "border-emerald-500/40 bg-emerald-950/30 text-[var(--color-lab-ok)]"
              }`}
            >
              {flags.labWriteUnlock
                ? translate(locale, "app.writeUnlockedBadge")
                : translate(locale, "app.readOnlyBadge")}
            </span>

            <fieldset
              aria-label={translate(locale, "app.languageToggle")}
              className="flex gap-1 border-0 p-0 m-0"
            >
              <button
                type="button"
                aria-pressed={locale === "tr"}
                onClick={() => setLocale("tr")}
                className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                  locale === "tr"
                    ? "bg-[var(--color-lab-accent)] text-slate-950 border-[var(--color-lab-accent)]"
                    : "border-[var(--color-lab-border)] text-[var(--color-lab-muted)]"
                }`}
              >
                TR
              </button>
              <button
                type="button"
                aria-pressed={locale === "en"}
                onClick={() => setLocale("en")}
                className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                  locale === "en"
                    ? "bg-[var(--color-lab-accent)] text-slate-950 border-[var(--color-lab-accent)]"
                    : "border-[var(--color-lab-border)] text-[var(--color-lab-muted)]"
                }`}
              >
                EN
              </button>
            </fieldset>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6"
      >
        <ChannelConnectorBar />
        <DeviceInventoryPanel />
        <GuidedTestBench />
        <AuditAndPacketConsole />
      </main>

      <div aria-live="polite" className="visually-hidden">
        {statusAnnouncement}
      </div>

      <footer className="border-t border-[var(--color-lab-border)] px-6 py-3 text-center text-xs font-mono text-[var(--color-lab-muted)]">
        webGG · Proprietary All Rights Reserved · Clean-Room Phase 0 Lab
      </footer>
    </div>
  );
}
