import { translate } from "@webgg/core";
import { ShieldAlert } from "lucide-react";
import { useLabStore } from "../store/lab-store.js";

export function UnsupportedBrowserScreen() {
  const locale = useLabStore((s) => s.locale);
  const setLocale = useLabStore((s) => s.setLocale);

  return (
    <div className="min-h-screen bg-[var(--color-lab-bg)] text-[var(--color-lab-ink)] flex flex-col">
      <header className="border-b border-[var(--color-lab-border)] px-6 py-4 flex items-center justify-between">
        <span className="font-mono text-sm font-semibold tracking-wide text-[var(--color-lab-accent)]">
          webGG · Phase 0
        </span>
        <fieldset
          aria-label={translate(locale, "app.languageToggle")}
          className="flex gap-2 border-0 p-0 m-0"
        >
          <button
            type="button"
            aria-pressed={locale === "tr"}
            onClick={() => setLocale("tr")}
            className={`px-3 py-1 text-xs font-semibold rounded border ${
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
            className={`px-3 py-1 text-xs font-semibold rounded border ${
              locale === "en"
                ? "bg-[var(--color-lab-accent)] text-slate-950 border-[var(--color-lab-accent)]"
                : "border-[var(--color-lab-border)] text-[var(--color-lab-muted)]"
            }`}
          >
            EN
          </button>
        </fieldset>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-xl w-full rounded-lg border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-6 space-y-4">
          <div className="flex items-center gap-3 text-[var(--color-lab-warn)]">
            <ShieldAlert aria-hidden="true" className="w-6 h-6 shrink-0" />
            <h1 className="text-xl font-bold text-[var(--color-lab-ink)]">
              {translate(locale, "unsupported.title")}
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-[var(--color-lab-muted)]">
            {translate(locale, "unsupported.body")}
          </p>
          <p className="text-xs font-mono text-[var(--color-lab-muted)] border-t border-[var(--color-lab-border)] pt-3">
            {translate(locale, "unsupported.note")}
          </p>
        </div>
      </main>
    </div>
  );
}
