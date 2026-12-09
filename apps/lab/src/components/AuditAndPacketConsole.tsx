import {
  type Locale,
  type PrimaryKeyMappingEntry,
  SCHEMA19_PRIMARY_MAP_OFFSET,
  translate,
} from "@webgg/core";
import { useLabStore } from "../store/lab-store.js";

function hex2(value: number): string {
  return `0x${value.toString(16).padStart(2, "0")}`;
}

function zoneLabel(locale: Locale, isAnalog: boolean): string {
  return translate(
    locale,
    isAnalog ? "storage.inspectorZoneAnalog" : "storage.inspectorZoneDigital",
  );
}

function formatEntryBadge(locale: Locale, entry: PrimaryKeyMappingEntry): string {
  return `idx${entry.physicalIndex} (${zoneLabel(locale, entry.isAnalog)}, fn=${hex2(entry.fnCode)}, key=${hex2(entry.primaryKey)})`;
}

function keyUsageTag(entry: PrimaryKeyMappingEntry): string | null {
  if (entry.primaryKey === 0x32) return "#~ (Non-US Hash)";
  if (entry.primaryKey === 0x64) return "\\| (Non-US Backslash)";
  if (entry.physicalIndex === 41 && entry.primaryKey === 0x28) return "Enter";
  if (entry.physicalIndex === 0 && entry.primaryKey === 0x35) return "Grave/~";
  return null;
}

export function AuditAndPacketConsole() {
  const locale = useLabStore((s) => s.locale);
  const storageStatus = useLabStore((s) => s.storageStatus);
  const backups = useLabStore((s) => s.backups);
  const auditLogs = useLabStore((s) => s.auditLogs);
  const livePackets = useLabStore((s) => s.livePackets);
  const backupFeedback = useLabStore((s) => s.backupFeedback);
  const inspectedBackup = useLabStore((s) => s.inspectedBackup);
  const clearLivePackets = useLabStore((s) => s.clearLivePackets);
  const verifyBackupById = useLabStore((s) => s.verifyBackupById);
  const inspectBackupById = useLabStore((s) => s.inspectBackupById);
  const clearInspectedBackup = useLabStore((s) => s.clearInspectedBackup);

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
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void verifyBackupById(b.id)}
                      className="rounded border border-[var(--color-lab-border)] px-2.5 py-1 text-xs font-sans hover:border-[var(--color-lab-accent)]"
                    >
                      {translate(locale, "storage.verifyBackup")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void inspectBackupById(b.id)}
                      className="rounded border border-[var(--color-lab-accent)]/60 bg-sky-950/30 px-2.5 py-1 text-xs font-sans text-[var(--color-lab-accent)] hover:border-[var(--color-lab-accent)]"
                    >
                      {translate(locale, "storage.inspectBackup")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {backupFeedback && (
            <div
              role={backupFeedback.ok ? "status" : "alert"}
              className={
                backupFeedback.ok
                  ? "rounded border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 text-xs font-mono text-[var(--color-lab-ok)]"
                  : "rounded border border-red-500/50 bg-red-950/30 px-3 py-2 text-xs font-mono text-[var(--color-lab-danger)]"
              }
            >
              {!backupFeedback.ok && (
                <strong className="font-sans font-semibold">
                  {translate(locale, "storage.inspectorError")}:{" "}
                </strong>
              )}
              {backupFeedback.message}
            </div>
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
          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: WCAG scrollable-region-focusable requires keyboard focus for overflow:auto region
            tabIndex={0}
            aria-label={translate(locale, "storage.packetsRegionLabel")}
            className="h-44 overflow-auto rounded border border-[var(--color-lab-border)] bg-slate-950 p-2 font-mono text-xs space-y-1"
          >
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
          </section>
        </div>
      </div>

      {inspectedBackup && (
        <section
          aria-labelledby="offline-inspector-heading"
          className="rounded-lg border border-[var(--color-lab-accent)]/50 bg-[var(--color-lab-surface-alt)] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h3
                id="offline-inspector-heading"
                className="text-sm font-semibold text-[var(--color-lab-ink)]"
              >
                {translate(locale, "storage.inspectorTitle")}
              </h3>
              <p className="text-xs font-mono text-[var(--color-lab-ok)]">
                {translate(locale, "storage.inspectorVerified")}
              </p>
            </div>
            <button
              type="button"
              onClick={clearInspectedBackup}
              className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-2.5 py-1 text-xs font-sans text-[var(--color-lab-ink)] hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "storage.closeInspector")}
            </button>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-3 text-xs font-mono">
            <div>
              <dt className="text-[var(--color-lab-muted)] font-sans">Profile</dt>
              <dd className="text-[var(--color-lab-ink)]">
                {inspectedBackup.validation.profileName ||
                  inspectedBackup.backup.profileName ||
                  "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-lab-muted)] font-sans">Slot / Schema</dt>
              <dd className="text-[var(--color-lab-ink)]">
                Slot {inspectedBackup.backup.slot} · Schema {inspectedBackup.validation.schema}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-lab-muted)] font-sans">CRC-32 IEEE</dt>
              <dd className="text-[var(--color-lab-ok)]">
                0x
                {inspectedBackup.validation.computedCrc.toString(16).toUpperCase().padStart(8, "0")}
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <dt className="text-[var(--color-lab-muted)] font-sans">SHA-256</dt>
              <dd className="break-all text-[var(--color-lab-ink)]">
                {inspectedBackup.backup.sha256Hex}
              </dd>
            </div>
          </dl>

          <dl className="grid gap-3 sm:grid-cols-2 rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-3 text-xs font-mono">
            <div>
              <dt className="text-[var(--color-lab-accent)] font-sans font-semibold">
                {translate(locale, "storage.inspectorHashMatch")}
              </dt>
              <dd className="mt-1">
                {inspectedBackup.inspection.nonUsHashMatches.length === 0
                  ? translate(locale, "storage.inspectorNoMatch")
                  : inspectedBackup.inspection.nonUsHashMatches
                      .map((entry) => formatEntryBadge(locale, entry))
                      .join(" · ")}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-lab-accent)] font-sans font-semibold">
                {translate(locale, "storage.inspectorBackslashMatch")}
              </dt>
              <dd className="mt-1">
                {inspectedBackup.inspection.nonUsBackslashMatches.length === 0
                  ? translate(locale, "storage.inspectorNoMatch")
                  : inspectedBackup.inspection.nonUsBackslashMatches
                      .map((entry) => formatEntryBadge(locale, entry))
                      .join(" · ")}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-lab-muted)] font-sans font-semibold">
                Enter (0x28 · idx41)
              </dt>
              <dd className="mt-1">
                {formatEntryBadge(locale, inspectedBackup.inspection.enterIndex41)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--color-lab-muted)] font-sans font-semibold">
                Index 0 (idx0)
              </dt>
              <dd className="mt-1">
                {formatEntryBadge(locale, inspectedBackup.inspection.index0)}
              </dd>
            </div>
          </dl>

          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: WCAG scrollable-region-focusable requires keyboard focus for overflow:auto table wrapper
            tabIndex={0}
            aria-label={translate(locale, "storage.inspectorTableHeading")}
            className="table-wrapper rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)]"
          >
            <table className="w-full text-left text-xs font-mono">
              <caption className="px-3 py-2 text-left text-xs font-sans font-semibold text-[var(--color-lab-muted)] bg-[var(--color-lab-surface-alt)]">
                {translate(locale, "storage.inspectorTableHeading")}
              </caption>
              <thead>
                <tr className="border-b border-[var(--color-lab-border)] text-[var(--color-lab-muted)]">
                  <th scope="col" className="px-3 py-1.5">
                    Idx
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    Offset
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    Zone
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    fnCode
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    primaryKey
                  </th>
                  <th scope="col" className="px-3 py-1.5">
                    Extra (3B)
                  </th>
                </tr>
              </thead>
              <tbody>
                {inspectedBackup.inspection.allPrimaryMappings.map((entry) => {
                  const tag = keyUsageTag(entry);
                  const highlighted =
                    entry.primaryKey === 0x32 ||
                    entry.primaryKey === 0x64 ||
                    (entry.physicalIndex === 41 && entry.primaryKey === 0x28);
                  return (
                    <tr
                      key={entry.physicalIndex}
                      className={
                        highlighted
                          ? "border-b border-[var(--color-lab-accent)]/40 bg-sky-950/30"
                          : "border-b border-[var(--color-lab-border)]/50"
                      }
                    >
                      <td className="px-3 py-1">idx{entry.physicalIndex}</td>
                      <td className="px-3 py-1 text-[var(--color-lab-muted)]">
                        {SCHEMA19_PRIMARY_MAP_OFFSET + entry.physicalIndex * 5}
                      </td>
                      <td className="px-3 py-1 font-sans">{zoneLabel(locale, entry.isAnalog)}</td>
                      <td className="px-3 py-1">{hex2(entry.fnCode)}</td>
                      <td className="px-3 py-1">
                        <span>{hex2(entry.primaryKey)}</span>
                        {tag && (
                          <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-sans text-[var(--color-lab-accent)]">
                            {tag}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1 text-[var(--color-lab-muted)]">
                        {entry.extraBytes.map((b) => b.toString(16).padStart(2, "0")).join(" ")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </section>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{translate(locale, "storage.auditHeading")}</h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--color-lab-muted)]">
            {translate(locale, "storage.noAudit")}
          </p>
        ) : (
          <section
            // biome-ignore lint/a11y/noNoninteractiveTabindex: WCAG scrollable-region-focusable requires keyboard focus for overflow:auto table wrapper
            tabIndex={0}
            aria-label={translate(locale, "storage.auditRegionLabel")}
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
