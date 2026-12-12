import {
  type GgDeviceTemplateEntry,
  type GgUniversalPidEntry,
  type Locale,
  loadGgDeviceTemplates,
  loadGgUniversalCatalog,
  translate,
} from "@webgg/core";
import { ArrowDownUp, Cpu, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { GlassBandHeader, StatusPill } from "../primitives/Primitives.js";
import { Alert, Button, Card, Chip, Input, Label, Surface } from "../primitives/ui-kit.js";

export interface UniversalDeviceExplorerCardProps {
  readonly locale: Locale;
  readonly initialCatalog?: readonly GgUniversalPidEntry[] | undefined;
  readonly initialTemplates?: readonly GgDeviceTemplateEntry[] | undefined;
}

type StatusFilter = "all" | "activeDriver" | "readOnly" | "bootloader";
type SortColumn = "name" | "pid" | "category" | "status";
type SortDirection = "ascending" | "descending";

const PAGE_SIZE = 25;
const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function formatHexPid(pid: number): string {
  return `0x${pid.toString(16).toUpperCase().padStart(4, "0")}`;
}

function getStatusRank(entry: GgUniversalPidEntry): number {
  if (entry.isBootloader) return 2;
  if (entry.hasActiveWebGGDriver) return 0;
  return 1;
}

export function UniversalDeviceExplorerCard({
  locale,
  initialCatalog,
  initialTemplates,
}: UniversalDeviceExplorerCardProps) {
  const captionId = useId();
  const [catalog, setCatalog] = useState<readonly GgUniversalPidEntry[]>(initialCatalog ?? []);
  const [templates, setTemplates] = useState<readonly GgDeviceTemplateEntry[]>(
    initialTemplates ?? [],
  );
  const [loading, setLoading] = useState(!initialCatalog);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortCol, setSortCol] = useState<SortColumn>("pid");
  const [sortDir, setSortDir] = useState<SortDirection>("ascending");
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (initialCatalog && initialTemplates) return;
    let active = true;
    Promise.all([loadGgUniversalCatalog(), loadGgDeviceTemplates()])
      .then(([devices, tpls]) => {
        if (!active) return;
        setCatalog(devices);
        setTemplates(tpls);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCatalog, initialTemplates]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalog) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set).sort((a, b) => COLLATOR.compare(a, b));
  }, [catalog]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = catalog.filter((entry) => {
      if (statusFilter === "activeDriver" && !entry.hasActiveWebGGDriver) return false;
      if (statusFilter === "bootloader" && !entry.isBootloader) return false;
      if (statusFilter === "readOnly" && (entry.hasActiveWebGGDriver || entry.isBootloader)) {
        return false;
      }
      if (categoryFilter !== "all" && entry.category !== categoryFilter) return false;

      if (q.length === 0) return true;
      const hexLower = formatHexPid(entry.productId).toLowerCase();
      const rawHex = entry.productId.toString(16).toLowerCase();
      return (
        entry.fullName.toLowerCase().includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        hexLower.includes(q) ||
        rawHex.includes(q) ||
        (entry.templateSlug?.toLowerCase().includes(q) ?? false)
      );
    });

    const factor = sortDir === "ascending" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortCol) {
        case "pid":
          return factor * (a.productId - b.productId);
        case "name":
          return factor * COLLATOR.compare(a.fullName || a.name, b.fullName || b.name);
        case "category":
          return factor * COLLATOR.compare(a.category, b.category);
        case "status":
          return factor * (getStatusRank(a) - getStatusRank(b));
        default:
          return 0;
      }
    });
  }, [catalog, searchQuery, statusFilter, categoryFilter, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = useMemo(
    () => filteredAndSorted.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredAndSorted, safePage],
  );

  const toggleSort = (col: SortColumn) => {
    setPage(0);
    if (sortCol === col) {
      setSortDir((prev) => (prev === "ascending" ? "descending" : "ascending"));
    } else {
      setSortCol(col);
      setSortDir("ascending");
    }
  };

  const bootloaderCount = useMemo(() => catalog.filter((d) => d.isBootloader).length, [catalog]);
  const activeDriverCount = useMemo(
    () => catalog.filter((d) => d.hasActiveWebGGDriver).length,
    [catalog],
  );

  return (
    <Card className="p-2" aria-label={translate(locale, "catalog.title")}>
      <GlassBandHeader
        as="h3"
        tone="indigo"
        icon={<Cpu className="h-4 w-4" aria-hidden="true" />}
        title={translate(locale, "catalog.title")}
        subtitle={translate(locale, "catalog.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip size="sm" variant="soft" color="accent">
              <Chip.Label>
                {translate(locale, "catalog.totalDevicesCount", { count: catalog.length })}
              </Chip.Label>
            </Chip>
            <Chip size="sm" variant="soft" color="default">
              <Chip.Label>
                {templates.length} {locale === "tr" ? "GG Şablonu" : "GG Templates"}
              </Chip.Label>
            </Chip>
          </div>
        }
      />

      <Card.Content className="space-y-3 pt-3">
        <Alert status="default">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs leading-relaxed">
              {locale === "tr"
                ? `SafetyFirewall yalnızca aktif WebGG sürücüsü olan (${activeDriverCount}) PID'lere yazmaya izin verir; ${bootloaderCount} bootloader PID kalıcı olarak engellidir ve geri kalanlar salt-okunur katalog meta verisidir.`
                : `SafetyFirewall permits writes only to PIDs with an active WebGG driver (${activeDriverCount}); ${bootloaderCount} bootloader PIDs remain permanently blocked, and all others are read-only metadata.`}
            </Alert.Description>
          </Alert.Content>
        </Alert>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
            <Label className="sr-only">{translate(locale, "catalog.searchPlaceholder")}</Label>
            <Input
              type="search"
              fullWidth
              variant="secondary"
              aria-label={translate(locale, "catalog.searchPlaceholder")}
              placeholder={translate(locale, "catalog.searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              className={
                statusFilter === "all"
                  ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  : ""
              }
              onPress={() => {
                setStatusFilter("all");
                setPage(0);
              }}
            >
              {locale === "tr" ? "Tümü" : "All"} ({catalog.length})
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className={
                statusFilter === "activeDriver"
                  ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  : ""
              }
              onPress={() => {
                setStatusFilter("activeDriver");
                setPage(0);
              }}
            >
              {translate(locale, "catalog.activeDriverBadge")} ({activeDriverCount})
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className={
                statusFilter === "readOnly"
                  ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                  : ""
              }
              onPress={() => {
                setStatusFilter("readOnly");
                setPage(0);
              }}
            >
              {translate(locale, "catalog.readOnlyMetaBadge")}
            </Button>
            <Button
              size="sm"
              variant={statusFilter === "bootloader" ? "danger" : "secondary"}
              onPress={() => {
                setStatusFilter("bootloader");
                setPage(0);
              }}
            >
              {locale === "tr" ? "Bootloader" : "Bootloader"} ({bootloaderCount})
            </Button>
          </div>
        </div>

        {/* Category quick pills */}
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("all");
                setPage(0);
              }}
              className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                categoryFilter === "all"
                  ? "border-accent bg-accent/15 text-foreground"
                  : "border-border bg-surface-secondary text-muted"
              }`}
            >
              {locale === "tr" ? "Tüm Kategoriler" : "All Categories"}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setPage(0);
                }}
                className={`px-2 py-0.5 rounded-full border cursor-pointer ${
                  categoryFilter === cat
                    ? "border-accent bg-accent/15 text-foreground"
                    : "border-border bg-surface-secondary text-muted"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <div role="status" className="text-xs text-muted flex flex-wrap justify-between gap-2">
          <span>
            {locale === "tr"
              ? `${filteredAndSorted.length} cihaz listeleniyor (${sortCol}, ${sortDir})`
              : `Showing ${filteredAndSorted.length} devices (sorted by ${sortCol}, ${sortDir})`}
          </span>
          <span>
            {locale === "tr"
              ? `Sayfa ${safePage + 1} / ${totalPages}`
              : `Page ${safePage + 1} of ${totalPages}`}
          </span>
        </div>

        {loadError && (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description className="text-xs">{loadError}</Alert.Description>
            </Alert.Content>
          </Alert>
        )}

        {loading ? (
          <p className="text-xs text-muted py-6 text-center">
            {locale === "tr"
              ? "401 USB PID cihaz kataloğu yükleniyor..."
              : "Loading 401 USB PID universal catalog..."}
          </p>
        ) : (
          <Surface variant="secondary" className="rounded-2xl border border-border overflow-hidden">
            <section
              aria-labelledby={captionId}
              className="overflow-x-auto max-h-[380px] overflow-y-auto"
            >
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <caption id={captionId} className="sr-only">
                  {translate(locale, "catalog.title")}
                </caption>
                <thead className="sticky top-0 z-10 bg-surface-secondary border-b border-border">
                  <tr>
                    <th
                      scope="col"
                      {...(sortCol === "name" ? { "aria-sort": sortDir } : {})}
                      className="p-0"
                    >
                      <button
                        type="button"
                        aria-description={locale === "tr" ? "Sıralanabilir" : "Sortable"}
                        onClick={() => toggleSort("name")}
                        className="w-full px-3 py-2.5 text-left font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:text-accent"
                      >
                        <span>{locale === "tr" ? "Ürün Adı" : "Product Name"}</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      {...(sortCol === "pid" ? { "aria-sort": sortDir } : {})}
                      className="p-0"
                    >
                      <button
                        type="button"
                        aria-description={locale === "tr" ? "Sıralanabilir" : "Sortable"}
                        onClick={() => toggleSort("pid")}
                        className="w-full px-3 py-2.5 text-left font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:text-accent"
                      >
                        <span>USB PID</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </button>
                    </th>
                    <th
                      scope="col"
                      {...(sortCol === "category" ? { "aria-sort": sortDir } : {})}
                      className="p-0"
                    >
                      <button
                        type="button"
                        aria-description={locale === "tr" ? "Sıralanabilir" : "Sortable"}
                        onClick={() => toggleSort("category")}
                        className="w-full px-3 py-2.5 text-left font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:text-accent"
                      >
                        <span>{locale === "tr" ? "Kategori" : "Category"}</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </button>
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {locale === "tr" ? "GG Yetenek Şablonu" : "GG Capability Template"}
                    </th>
                    <th
                      scope="col"
                      {...(sortCol === "status" ? { "aria-sort": sortDir } : {})}
                      className="p-0"
                    >
                      <button
                        type="button"
                        aria-description={locale === "tr" ? "Sıralanabilir" : "Sortable"}
                        onClick={() => toggleSort("status")}
                        className="w-full px-3 py-2.5 text-left font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:text-accent"
                      >
                        <span>{locale === "tr" ? "Güvenlik Durumu" : "Safety Status"}</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-separator">
                  {pageRows.map((entry) => {
                    const pidHex = formatHexPid(entry.productId);
                    const vidHex = entry.vendorId ? formatHexPid(entry.vendorId) : "0x1038";
                    return (
                      <tr
                        key={`${vidHex}-${pidHex}-${entry.name}`}
                        className="hover:bg-surface/50 transition-colors"
                      >
                        <th scope="row" className="px-3 py-2 font-medium text-foreground">
                          <div className="truncate max-w-[240px]">
                            {entry.fullName || entry.name}
                          </div>
                          <div className="text-[10px] font-mono text-muted truncate max-w-[240px]">
                            {entry.name}
                          </div>
                        </th>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {pidHex}
                          <span className="block text-[10px] text-muted">VID {vidHex}</span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{entry.category}</td>
                        <td className="px-3 py-2">
                          <div className="text-[11px] font-mono text-muted truncate max-w-[200px]">
                            {entry.templateSlug ?? "—"}
                          </div>
                          {entry.features.length > 0 && (
                            <div className="text-[10px] text-muted truncate max-w-[200px]">
                              {entry.features.slice(0, 3).join(" · ")}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {entry.isBootloader ? (
                            <StatusPill tone="danger">
                              <span className="inline-flex items-center gap-1">
                                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                {translate(locale, "catalog.bootloaderBlockedBadge")}
                              </span>
                            </StatusPill>
                          ) : entry.hasActiveWebGGDriver ? (
                            <StatusPill tone="ok">
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                {translate(locale, "catalog.activeDriverBadge")}
                              </span>
                            </StatusPill>
                          ) : (
                            <StatusPill tone="neutral">
                              {translate(locale, "catalog.readOnlyMetaBadge")}
                            </StatusPill>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </Surface>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <Button
              size="sm"
              variant="secondary"
              isDisabled={safePage === 0}
              onPress={() => setPage((p) => Math.max(0, p - 1))}
            >
              {locale === "tr" ? "Önceki" : "Previous"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              isDisabled={safePage >= totalPages - 1}
              onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              {locale === "tr" ? "Sonraki" : "Next"}
            </Button>
          </div>
        )}
      </Card.Content>
    </Card>
  );
}
