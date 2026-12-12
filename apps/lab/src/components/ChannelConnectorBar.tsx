import { translate } from "@webgg/core";
import { AlertTriangle, Gamepad2, Plug, Radio, RefreshCw, Waves } from "lucide-react";
import { useLabStore } from "../store/lab-store.js";

export function ChannelConnectorBar() {
  const locale = useLabStore((s) => s.locale);
  const connectChannel = useLabStore((s) => s.connectChannel);
  const refreshGrantedDevices = useLabStore((s) => s.refreshGrantedDevices);

  return (
    <section className="space-y-4">
      <div
        role="note"
        className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 flex items-start gap-3"
      >
        <AlertTriangle
          aria-hidden="true"
          className="w-5 h-5 text-[var(--color-lab-warn)] shrink-0 mt-0.5"
        />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[var(--color-lab-warn)]">
            {translate(locale, "ggWarning.title")}
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-lab-muted)]">
            {translate(locale, "ggWarning.body")}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void connectChannel("control")}
          className="inline-flex items-center gap-2 rounded bg-[var(--color-lab-accent)] px-4 py-2 text-sm font-semibold text-slate-950 hover:opacity-90"
        >
          <Plug aria-hidden="true" className="w-4 h-4" />
          {translate(locale, "connect.controlButton")}
        </button>

        <button
          type="button"
          onClick={() => void connectChannel("asyncEvent")}
          className="inline-flex items-center gap-2 rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] px-4 py-2 text-sm font-medium text-[var(--color-lab-ink)] hover:border-[var(--color-lab-accent)]"
        >
          <Radio aria-hidden="true" className="w-4 h-4" />
          {translate(locale, "connect.asyncButton")}
        </button>

        <button
          type="button"
          onClick={() => void connectChannel("novaSync")}
          className="inline-flex items-center gap-2 rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] px-4 py-2 text-sm font-medium text-[var(--color-lab-ink)] hover:border-[var(--color-lab-accent)]"
        >
          <Waves aria-hidden="true" className="w-4 h-4" />
          {translate(locale, "connect.novaSyncButton")}
        </button>

        <button
          type="button"
          onClick={() => void connectChannel("gamepad")}
          className="inline-flex items-center gap-2 rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] px-4 py-2 text-sm font-medium text-[var(--color-lab-ink)] hover:border-[var(--color-lab-accent)]"
        >
          <Gamepad2 aria-hidden="true" className="w-4 h-4" />
          {locale === "tr" ? "Sony DualSense (0x0CE6)" : "Sony DualSense (0x0CE6)"}
        </button>

        <button
          type="button"
          onClick={() => void refreshGrantedDevices()}
          className="inline-flex items-center gap-2 rounded border border-[var(--color-lab-border)] px-3 py-2 text-sm text-[var(--color-lab-muted)] hover:text-[var(--color-lab-ink)]"
        >
          <RefreshCw aria-hidden="true" className="w-4 h-4" />
          {translate(locale, "connect.refreshGranted")}
        </button>
      </div>
    </section>
  );
}
