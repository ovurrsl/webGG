import { translate } from "@webgg/core";
import { useLabStore } from "../store/lab-store.js";

export function AuditAndPacketConsole() {
  const locale = useLabStore((s) => s.locale);
  const storageStatus = useLabStore((s) => s.storageStatus);
  const backups = useLabStore((s) => s.backups);
  const auditLogs = useLabStore((s) => s.auditLogs);
  const livePackets = useLabStore((s) => s.livePackets);
  const clearLivePackets = useLabStore((s) => s.clearLivePackets);
  const verifyBackupById = useLabStore((s) => s.verifyBackupById);

  return (
    <section className="rounded-lg border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--color-lab-ink)]">
          {translate(locale, "storage.title")}
        </h2>
        <div className="text-xs font-mono text-[var(--color-lab-muted)]">
          {translate(locale, "storage.persistStatus")}:{" "}
          <span
            className={
              storageStatus?.persisted
                ? "text-[var(--color-lab-ok)]"
                : "text-[var(--color-lab-warn)]"
            }
          >
            {storageStatus?.persisted
              ? translate(locale, "storage.persistedYes")
              : translate(locale, "storage.persistedNo")}
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{translate(locale, "storage.backupsHeading")}</h3>
          {backups.length === 0 ? (
            <p className="text-xs text-[var(--color-lab-muted)]">
              {translate(locale, "storage.noBackups")}
            </p>
          ) : (
            <ul className="space-y-2">
              {backups.map((b) => (
                <li
                  key={b.id}
                  className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-3 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="space-y-0.5">
                    <div>
                      Slot {b.slot} · {b.profileName || b.deviceFamily}
                    </div>
                    <div className="text-[var(--color-lab-muted)]">
                      {b.createdAtUtc} · SHA {b.sha256Hex.slice(0, 12)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void verifyBackupById(b.id)}
                    className="rounded border border-[var(--color-lab-border)] px-2.5 py-1 text-xs font-sans hover:border-[var(--color-lab-accent)]"
                  >
                    {translate(locale, "storage.verifyBackup")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{translate(locale, "storage.packetsHeading")}</h3>
            <button
              type="button"
              onClick={clearLivePackets}
              className="text-xs text-[var(--color-lab-muted)] hover:text-[var(--color-lab-ink)]"
            >
              {translate(locale, "storage.clearPackets")}
            </button>
          </div>
          <div className="h-44 overflow-auto rounded border border-[var(--color-lab-border)] bg-slate-950 p-2 font-mono text-xs space-y-1">
            {livePackets.length === 0 ? (
              <span className="text-[var(--color-lab-muted)]">—</span>
            ) : (
              livePackets.map((p) => (
                <div key={p.id} className="break-all">
                  <span className="text-[var(--color-lab-muted)]">
                    [{p.timestampUtc.slice(11, 23)}]
                  </span>{" "}
                  <span
                    className={
                      p.direction === "ERROR"
                        ? "text-[var(--color-lab-danger)]"
                        : p.direction === "IN"
                          ? "text-[var(--color-lab-accent)]"
                          : "text-[var(--color-lab-ok)]"
                    }
                  >
                    {p.direction}
                  </span>{" "}
                  ({p.channel} ID 0x{p.reportId.toString(16)}): {p.text}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{translate(locale, "storage.auditHeading")}</h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--color-lab-muted)]">
            {translate(locale, "storage.noAudit")}
          </p>
        ) : (
          <section
            aria-labelledby="audit-log-caption"
            className="table-wrapper rounded border border-[var(--color-lab-border)]"
          >
            <table className="w-full text-left text-xs font-mono">
              <caption id="audit-log-caption" className="visually-hidden">
                {translate(locale, "storage.auditHeading")}
              </caption>
              <thead>
                <tr className="border-b border-[var(--color-lab-border)] text-[var(--color-lab-muted)]">
                  <th scope="col" className="px-3 py-1.5">
                    UTC
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    Category
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    Summary
                  </th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 25).map((entry) => (
                  <tr key={entry.id} className="border-b border-[var(--color-lab-border)]/50">
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {entry.timestampUtc.slice(0, 19)}Z
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{entry.category}</td>
                    <td className="px-3 py-1.5">{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>

      <p className="text-xs text-[var(--color-lab-muted)] border-t border-[var(--color-lab-border)] pt-3">
        {translate(locale, "storage.runbookHint")}
      </p>
    </section>
  );
}
