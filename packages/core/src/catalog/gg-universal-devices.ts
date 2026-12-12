import { BOOTLOADER_PIDS, DEVICE_CATALOG, isBootloaderPid } from "../registry/device-catalog.js";

export interface GgUniversalPidEntry {
  readonly productId: number;
  readonly name: string;
  readonly fullName: string;
  readonly category: string;
  readonly isBootloader: boolean;
  readonly templateSlug: string | null;
  readonly features: readonly string[];
  readonly hasActiveWebGGDriver: boolean;
  readonly vendorId?: number;
  readonly bootloaderProductId?: number | null;
}

export interface GgDeviceTemplateEntry {
  readonly slug: string;
  readonly category: string;
  readonly features: readonly string[];
}

interface HydratedUniversalCatalog {
  readonly physicalDevices: readonly GgUniversalPidEntry[];
  readonly templates: readonly GgDeviceTemplateEntry[];
  readonly bySteelSeriesPid: ReadonlyMap<number, GgUniversalPidEntry>;
  readonly byBootloaderPid: ReadonlyMap<number, GgUniversalPidEntry>;
  readonly bySecondaryVidPid: ReadonlyMap<number, GgUniversalPidEntry>;
  readonly byCompositeVidPid: ReadonlyMap<number, GgUniversalPidEntry>;
}

const STEELSERIES_USB_VID = 0x1038;

let memoizedCatalogPromise: Promise<HydratedUniversalCatalog> | null = null;

function buildActiveSteelSeriesDriverPidSet(): ReadonlySet<number> {
  const pids = new Set<number>();
  for (const entry of DEVICE_CATALOG) {
    if (entry.vendor !== "steelseries") continue;
    for (const pid of Object.values(entry.pids)) {
      if (typeof pid === "number") {
        pids.add(pid);
      }
    }
  }
  return pids;
}

function decodeFeatureMask(
  mask: number,
  featureNames: readonly string[],
  cache: Map<number, readonly string[]>,
): readonly string[] {
  const existing = cache.get(mask);
  if (existing !== undefined) return existing;
  const list: string[] = [];
  for (let bit = 0; bit < featureNames.length; bit++) {
    if ((mask & (1 << bit)) !== 0) {
      const name = featureNames[bit];
      if (name !== undefined) {
        list.push(name);
      }
    }
  }
  const frozen = Object.freeze(list);
  cache.set(mask, frozen);
  return frozen;
}

async function getHydratedUniversalCatalog(): Promise<HydratedUniversalCatalog> {
  if (memoizedCatalogPromise !== null) {
    return memoizedCatalogPromise;
  }

  memoizedCatalogPromise = import("./gg-universal-devices.data.js").then((dataModule) => {
    const activeDriverPids = buildActiveSteelSeriesDriverPidSet();
    const featureMaskCache = new Map<number, readonly string[]>();
    const emptyFeatures: readonly string[] = Object.freeze([]);

    const templates: GgDeviceTemplateEntry[] = dataModule.RAW_GG_TEMPLATES_296.map(
      ([slug, category, featureMask]) =>
        Object.freeze({
          slug,
          category,
          features: decodeFeatureMask(
            featureMask,
            dataModule.GG_TEMPLATE_FEATURE_NAMES,
            featureMaskCache,
          ),
        }),
    );

    const bySteelSeriesPid = new Map<number, GgUniversalPidEntry>();
    const byBootloaderPid = new Map<number, GgUniversalPidEntry>();
    const bySecondaryVidPid = new Map<number, GgUniversalPidEntry>();
    const byCompositeVidPid = new Map<number, GgUniversalPidEntry>();

    const physicalDevices: GgUniversalPidEntry[] = dataModule.RAW_GG_PHYSICAL_DEVICES_401.map(
      ([
        vendorId,
        productId,
        name,
        fullName,
        category,
        isSelfBootloader,
        bootloaderProductId,
        templateIndex,
      ]) => {
        const tpl = templateIndex >= 0 ? templates[templateIndex] : undefined;
        const isBootloader =
          isSelfBootloader === 1 ||
          (vendorId === STEELSERIES_USB_VID && isBootloaderPid(productId));
        const hasActiveWebGGDriver =
          !isBootloader && vendorId === STEELSERIES_USB_VID && activeDriverPids.has(productId);

        const entry: GgUniversalPidEntry = Object.freeze({
          productId,
          name,
          fullName,
          category,
          isBootloader,
          templateSlug: tpl ? tpl.slug : null,
          features: tpl ? tpl.features : emptyFeatures,
          hasActiveWebGGDriver,
          vendorId,
          bootloaderProductId,
        });

        const compositeKey = (vendorId & 0xffff) * 0x10000 + (productId & 0xffff);
        if (!byCompositeVidPid.has(compositeKey)) {
          byCompositeVidPid.set(compositeKey, entry);
        }

        if (vendorId === STEELSERIES_USB_VID) {
          if (!bySteelSeriesPid.has(productId)) {
            bySteelSeriesPid.set(productId, entry);
          }
        } else if (!bySecondaryVidPid.has(productId)) {
          bySecondaryVidPid.set(productId, entry);
        }

        return entry;
      },
    );

    for (const [
      vendorId,
      productId,
      name,
      fullName,
      category,
      templateIndex,
    ] of dataModule.RAW_GG_BOOTLOADER_TARGETS) {
      const tpl = templateIndex >= 0 ? templates[templateIndex] : undefined;
      const blEntry: GgUniversalPidEntry = Object.freeze({
        productId,
        name,
        fullName,
        category,
        isBootloader: true,
        templateSlug: tpl ? tpl.slug : null,
        features: tpl ? tpl.features : emptyFeatures,
        hasActiveWebGGDriver: false,
        vendorId,
        bootloaderProductId: null,
      });

      const compositeKey = (vendorId & 0xffff) * 0x10000 + (productId & 0xffff);
      if (!byCompositeVidPid.has(compositeKey)) {
        byCompositeVidPid.set(compositeKey, blEntry);
      }
      if (vendorId === STEELSERIES_USB_VID || !byBootloaderPid.has(productId)) {
        byBootloaderPid.set(productId, blEntry);
      }
    }

    // Ensure every globally guarded BOOTLOADER_PIDS entry is always present in byBootloaderPid
    for (const guardedPid of BOOTLOADER_PIDS) {
      if (!byBootloaderPid.has(guardedPid)) {
        byBootloaderPid.set(
          guardedPid,
          Object.freeze({
            productId: guardedPid,
            name: `steelseries_bootloader_0x${guardedPid.toString(16)}`,
            fullName: `SteelSeries Guarded Bootloader (0x${guardedPid.toString(16).toUpperCase()})`,
            category: "bootloader",
            isBootloader: true,
            templateSlug: null,
            features: emptyFeatures,
            hasActiveWebGGDriver: false,
            vendorId: STEELSERIES_USB_VID,
            bootloaderProductId: null,
          }),
        );
      }
    }

    return {
      physicalDevices: Object.freeze(physicalDevices),
      templates: Object.freeze(templates),
      bySteelSeriesPid,
      byBootloaderPid,
      bySecondaryVidPid,
      byCompositeVidPid,
    };
  });

  memoizedCatalogPromise.catch(() => {
    memoizedCatalogPromise = null;
  });

  return memoizedCatalogPromise;
}

export async function loadGgUniversalCatalog(): Promise<readonly GgUniversalPidEntry[]> {
  const hydrated = await getHydratedUniversalCatalog();
  return hydrated.physicalDevices;
}

export async function loadGgDeviceTemplates(): Promise<readonly GgDeviceTemplateEntry[]> {
  const hydrated = await getHydratedUniversalCatalog();
  return hydrated.templates;
}

export async function resolveUniversalSteelSeriesPid(
  productId: number,
): Promise<GgUniversalPidEntry | null> {
  if (!Number.isInteger(productId) || productId < 0) {
    return null;
  }
  const hydrated = await getHydratedUniversalCatalog();

  if (productId > 0xffff) {
    return hydrated.byCompositeVidPid.get(productId) ?? null;
  }

  if (BOOTLOADER_PIDS.has(productId)) {
    return hydrated.byBootloaderPid.get(productId) ?? null;
  }

  return (
    hydrated.bySteelSeriesPid.get(productId) ??
    hydrated.byBootloaderPid.get(productId) ??
    hydrated.bySecondaryVidPid.get(productId) ??
    null
  );
}
