import { type ConnectionMode, translate } from "@webgg/core";
import { useLabStore } from "../store/lab-store.js";

function modeLabel(locale: "tr" | "en", mode: ConnectionMode): string {
  if (mode === "wired") return translate(locale, "device.modeWired");
  if (mode === "wireless") return translate(locale, "device.modeWireless");
  return translate(locale, "device.modeBaseStation");
}

function formatReport(layout: { reportId: number; byteLength: number } | null): string {
  if (!layout) return "—";
  return `ID 0x${layout.reportId.toString(16).padStart(2, "0")} · ${layout.byteLength} B`;
}

export function DeviceInventoryPanel() {
  const locale = useLabStore((s) => s.locale);
  const logicalDevices = useLabStore((s) => s.logicalDevices);
  const rawTransportIds = useLabStore((s) => s.rawTransportIds);
  const cacheWarningLogicalIds = useLabStore((s) => s.cacheWarningLogicalIds);
  const switchTransportMode = useLabStore((s) => s.switchTransportMode);
  const getRawTransport = useLabStore((s) => s.getRawTransport);

  return (
    <section className="rounded-lg border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--color-lab-ink)]">
          {translate(locale, "device.descriptorHeading")}
        </h2>
        <div className="flex gap-3 text-xs font-mono text-[var(--color-lab-muted)]">
          <span>
            {translate(locale, "device.connectedCount", { count: logicalDevices.length })}
          </span>
          <span>·</span>
          <span>
            {translate(locale, "device.rawHandleCount", { count: rawTransportIds.length })}
          </span>
        </div>
      </div>

      {rawTransportIds.length === 0 ? (
        <p className="text-sm text-[var(--color-lab-muted)]">
          {translate(locale, "connect.empty")}
        </p>
      ) : (
        <div className="space-y-4">
          {logicalDevices.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {logicalDevices.map((dev) => {
                const summary = dev.activeTransport.getSummary();
                const hasCacheWarning = cacheWarningLogicalIds.includes(dev.logicalId);
                return (
                  <article
                    key={dev.logicalId}
                    className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--color-lab-ink)]">
                          {dev.displayName}
                        </h3>
                        <p className="text-xs font-mono text-[var(--color-lab-muted)]">
                          VID 0x{summary.vendorId.toString(16)} · PID 0x
                          {summary.productId.toString(16).toUpperCase()} · UP 0x
                          {summary.usagePage.toString(16).toUpperCase()}
                        </p>
                      </div>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-mono text-[var(--color-lab-ok)]">
                        {modeLabel(locale, dev.activeMode)}
                      </span>
                    </div>

                    {dev.availableModes.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--color-lab-muted)]">
                          {translate(locale, "device.activeTransport")}:
                        </span>
                        <fieldset
                          aria-label={`${dev.displayName} ${translate(locale, "device.activeTransport")}`}
                          className="inline-flex rounded border border-[var(--color-lab-border)] overflow-hidden p-0 m-0"
                        >
                          {dev.availableModes.map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={dev.activeMode === mode}
                              onClick={() => switchTransportMode(dev.logicalId, mode)}
                              className={`px-2.5 py-1 text-xs font-medium ${
                                dev.activeMode === mode
                                  ? "bg-[var(--color-lab-accent)] text-slate-950"
                                  : "bg-[var(--color-lab-surface)] text-[var(--color-lab-muted)]"
                              }`}
                            >
                              {modeLabel(locale, mode)}
                            </button>
                          ))}
                        </fieldset>
                      </div>
                    )}

                    {hasCacheWarning && (
                      <p role="status" className="text-xs text-[var(--color-lab-warn)]">
                        {translate(locale, "device.cacheWarning")}
                      </p>
                    )}

                    <dl className="grid grid-cols-3 gap-2 text-xs font-mono border-t border-[var(--color-lab-border)] pt-2">
                      <div>
                        <dt className="text-[var(--color-lab-muted)]">IN</dt>
                        <dd>{formatReport(summary.input)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--color-lab-muted)]">OUT</dt>
                        <dd>{formatReport(summary.output)}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--color-lab-muted)]">FEAT</dt>
                        <dd>{formatReport(summary.feature)}</dd>
                      </div>
                    </dl>
                  </article>
                );
              })}
            </div>
          )}

          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: WCAG scrollable-region-focusable requires keyboard focus for overflow:auto table wrapper
            tabIndex={0}
            aria-label={translate(locale, "device.rawHandlesRegionLabel")}
            className="table-wrapper rounded border border-[var(--color-lab-border)]"
          >
            <table className="w-full text-left text-xs font-mono">
              <caption
                id="raw-handles-caption"
                className="px-3 py-2 text-left text-xs font-sans font-semibold text-[var(--color-lab-muted)] bg-[var(--color-lab-surface-alt)]"
              >
                {translate(locale, "device.rawHandleCount", { count: rawTransportIds.length })}
              </caption>
              <thead>
                <tr className="border-b border-[var(--color-lab-border)] text-[var(--color-lab-muted)]">
                  <th scope="col" className="px-3 py-2">
                    PID
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Channel
                  </th>
                  <th scope="col" className="px-3 py-2">
                    UsagePage
                  </th>
                  <th scope="col" className="px-3 py-2">
                    IN
                  </th>
                  <th scope="col" className="px-3 py-2">
                    OUT
                  </th>
                  <th scope="col" className="px-3 py-2">
                    FEAT
                  </th>
                </tr>
              </thead>
              <tbody>
                {rawTransportIds.map((id) => {
                  const t = getRawTransport(id);
                  if (!t) return null;
                  const s = t.getSummary();
                  return (
                    <tr key={id} className="border-b border-[var(--color-lab-border)]/60">
                      <td className="px-3 py-2">0x{s.productId.toString(16).toUpperCase()}</td>
                      <td className="px-3 py-2">{s.channel}</td>
                      <td className="px-3 py-2">0x{s.usagePage.toString(16).toUpperCase()}</td>
                      <td className="px-3 py-2">{formatReport(s.input)}</td>
                      <td className="px-3 py-2">{formatReport(s.output)}</td>
                      <td className="px-3 py-2">{formatReport(s.feature)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </section>
  );
}
