import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");

const DEFAULT_BRAIN_DIR = join(
  homedir(),
  ".gemini",
  "antigravity",
  "brain",
  "bfa2c86b-0123-443c-a919-35e759f675be",
);
const BRAIN_DIR = process.argv[2] ?? DEFAULT_BRAIN_DIR;

const CATALOGS_DIR = join(BRAIN_DIR, "catalogs");
const DB_SNAPSHOTS_DIR = join(
  BRAIN_DIR,
  "scratch",
  "swarm-out",
  "system-data-runtime",
  "db-snapshots",
  "ProgramData_SteelSeries",
  "GG",
  "apps",
);

const PROTOCOLS_CATALOG_PATH = join(CATALOGS_DIR, "device-connection-protocols-catalog.json");
const TEMPLATES_CATALOG_PATH = join(
  CATALOGS_DIR,
  "electron-renderer-and-296-device-templates-catalog.json",
);
const SONAR_CATALOG_PATH = join(
  CATALOGS_DIR,
  "sonar-413-eq-presets-licenses-and-installer-catalog.json",
);
const SONAR_DB_PATH = join(DB_SNAPSHOTS_DIR, "sonar", "db", "database.db");
const ENGINE_DB_PATH = join(DB_SNAPSHOTS_DIR, "engine", "db", "database.db");

const OUT_DEVICES_DATA_PATH = join(
  REPO_ROOT,
  "packages",
  "core",
  "src",
  "catalog",
  "gg-universal-devices.data.ts",
);
const OUT_EQ_DATA_PATH = join(
  REPO_ROOT,
  "packages",
  "core",
  "src",
  "audio",
  "gg-eq-catalog.data.ts",
);

const TEMPLATE_FEATURE_KEYS = [
  "oled_display",
  "per_key_rgb_lighting",
  "hall_effect_omnipoint_actuation",
  "rapid_trigger",
  "rapid_tap_snap_tap",
  "macro_and_bindings",
  "mouse_cpi_sensor",
  "audio_eq_sidetone_chatmix",
  "wireless_power_polling",
  "haptics_tactile",
  "controller_gamepad",
  "eye_tracker_sentry",
];

const GRAPHIC_EQ_KEY_TO_HZ = [
  ["31Hz", 31.25],
  ["62Hz", 62.5],
  ["125Hz", 125],
  ["250Hz", 250],
  ["500Hz", 500],
  ["1000Hz", 1000],
  ["2000Hz", 2000],
  ["4000Hz", 4000],
  ["8000Hz", 8000],
  ["16000Hz", 16000],
];

/**
 * Pure lexical JSON5 -> RFC 8259 JSON parser (zero eval / zero new Function).
 * Normalizes unquoted object keys, single-quoted strings, comments, and trailing commas
 * found in SteelSeries Sonar VAD 4 (Media) and VAD 5 (Aux) factory seed configs.
 */
function parseJsonOrJson5(rawText) {
  try {
    return JSON.parse(rawText);
  } catch {
    let out = "";
    let i = 0;
    const len = rawText.length;
    while (i < len) {
      const ch = rawText[i];
      if (ch === '"') {
        let str = '"';
        i++;
        while (i < len) {
          const cur = rawText[i];
          str += cur;
          i++;
          if (cur === "\\") {
            if (i < len) {
              str += rawText[i];
              i++;
            }
          } else if (cur === '"') {
            break;
          }
        }
        out += str;
        continue;
      }
      if (ch === "'") {
        let str = '"';
        i++;
        while (i < len) {
          const cur = rawText[i];
          i++;
          if (cur === "\\") {
            const next = rawText[i] ?? "";
            i++;
            str += next === "'" ? "'" : `\\${next}`;
          } else if (cur === '"') {
            str += '\\"';
          } else if (cur === "'") {
            break;
          } else {
            str += cur;
          }
        }
        str += '"';
        out += str;
        continue;
      }
      if (ch === "/" && rawText[i + 1] === "/") {
        i += 2;
        while (i < len && rawText[i] !== "\n") {
          i++;
        }
        continue;
      }
      if (ch === "/" && rawText[i + 1] === "*") {
        i += 2;
        while (i < len && !(rawText[i] === "*" && rawText[i + 1] === "/")) {
          i++;
        }
        i += 2;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let ident = "";
        while (i < len && /[A-Za-z0-9_$]/.test(rawText[i])) {
          ident += rawText[i];
          i++;
        }
        let lookahead = i;
        while (lookahead < len && /\s/.test(rawText[lookahead])) {
          lookahead++;
        }
        out += rawText[lookahead] === ":" ? JSON.stringify(ident) : ident;
        continue;
      }
      out += ch;
      i++;
    }
    const cleaned = out.replace(/,(\s*[}\]])/g, "$1");
    return JSON.parse(cleaned);
  }
}

function roundClean(num) {
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num * 10000) / 10000;
  return rounded === 0 ? 0 : rounded;
}

function mapFilterTypeIndex(rawType) {
  switch (rawType) {
    case "peakingEQ":
    case "notchFilter":
      return 0; // "peaking"
    case "lowShelving":
      return 1; // "lowshelf"
    case "highShelving":
      return 2; // "highshelf"
    case "lowPass":
      return 3; // "lowpass"
    case "highPass":
      return 4; // "highpass"
    default:
      throw new Error(`Unsupported GG biquad filter type: ${String(rawType)}`);
  }
}

function extractParametricBands(filterContainer) {
  const entries = [];
  for (let idx = 1; idx <= 16; idx++) {
    const filter = filterContainer[`filter${idx}`];
    if (!filter || typeof filter !== "object") continue;
    if (!filter.enabled) continue;
    const freqHz = roundClean(Number(filter.frequency));
    const q = roundClean(Number(filter.qFactor) > 0 ? Number(filter.qFactor) : Math.SQRT1_2);
    const rawGain = Number(filter.gain);
    const gainDb = roundClean(
      filter.type === "notchFilter" && rawGain === 0 ? -18 : Number.isFinite(rawGain) ? rawGain : 0,
    );
    const typeIdx = mapFilterTypeIndex(filter.type);
    if (freqHz <= 0 || q <= 0) continue;
    entries.push([freqHz, gainDb, q, typeIdx]);
  }
  return entries;
}

function extractGraphicEqualizerBands(equalizerObj) {
  const entries = [];
  for (const [key, freqHz] of GRAPHIC_EQ_KEY_TO_HZ) {
    const rawVal = Number(equalizerObj[key] ?? 0);
    const gainDb = roundClean(rawVal);
    entries.push([freqHz, gainDb, roundClean(Math.SQRT2), 0]);
  }
  return entries;
}

function formatNumericToken(val) {
  if (Math.abs(val - Math.SQRT1_2) < 0.001) return "Q_INV_SQRT2";
  if (Math.abs(val - Math.SQRT2) < 0.001) return "Q_SQRT2";
  if (Math.abs(val - Math.PI) < 0.001) return "Math.PI";
  if (Math.abs(val - Math.E) < 0.001) return "Math.E";
  return String(val);
}

function extractBoostValue(stateObj) {
  if (!stateObj || typeof stateObj !== "object" || !stateObj.enabled) {
    return 0;
  }
  return roundClean(Number(stateObj.value ?? 0));
}

function findTemplateIndex(physRow, tplIndexBySlug, linksByPhys, devByPid) {
  const candidates = [physRow.name, physRow.name.replace(/-/g, "_")];
  const linkedMainPids = linksByPhys.get(physRow.product_id) ?? [];
  for (const mainPid of linkedMainPids) {
    const mainDev = devByPid.get(mainPid);
    if (mainDev) {
      candidates.push(mainDev.name, mainDev.name.replace(/-/g, "_"));
    }
  }
  for (const baseName of [...candidates]) {
    candidates.push(
      baseName.replace(/_rx$/, "_tx"),
      baseName.replace(/_(dongle|tx|rx|bt|bluetooth|wired|usb|headset|mouse|keyboard)$/, ""),
      baseName.replace(/_2024_dongle$/, "_2024"),
      baseName.replace(/_2024_bluetooth$/, "_2024"),
      baseName.replace(/_wireless_bluetooth$/, "_wireless"),
      baseName.replace(/_wireless_bt$/, "_wireless"),
      baseName.replace(/_wireless_dongle$/, "_wireless"),
      baseName.replace(/_gen2_dongle$/, "_gen2"),
      baseName.replace(/_gen2_bluetooth$/, "_gen2"),
    );
  }
  for (const slug of candidates) {
    const idx = tplIndexBySlug.get(slug);
    if (idx !== undefined) return idx;
  }
  return -1;
}

function inferDeviceCategory(physRow, templateObj, linksByPhys, devByPid, devByName) {
  const lower = `${physRow.name} ${physRow.full_name}`.toLowerCase();
  if (
    physRow.name === "generic_bootloader" ||
    physRow.name === "avnera_lightx_bootloader" ||
    lower.includes("bootloader")
  ) {
    return "bootloader";
  }
  if (templateObj) {
    switch (templateObj.category) {
      case "mouse":
        return "mouse";
      case "keyboard":
      case "msi_laptop_keyboard":
        return "keyboard";
      case "headset_audio":
      case "wireless_dongle_audio":
        return "headset";
      case "speaker":
        return "speaker";
      case "mousepad_surface":
        return "mousepad";
      case "controller":
        return "controller";
      case "microphone":
        return "microphone";
      case "eye_tracker":
        return "eye_tracker";
      case "msi_monitor":
        return "monitor";
      case "msi_motherboard":
        return "lighting";
      default:
        break;
    }
  }
  const linkedMainPids = linksByPhys.get(physRow.product_id) ?? [];
  const linkedDev =
    linkedMainPids.map((mp) => devByPid.get(mp)).find(Boolean) ?? devByName.get(physRow.name);
  if (linkedDev) {
    switch (linkedDev.type) {
      case 0:
        return "keyboard";
      case 1:
        return "mouse";
      case 3:
        return "headset";
      case 4:
        return "controller";
      case 7:
        return "mousepad";
      case 8:
      case 10:
        return "lighting";
      case 11:
        return "speaker";
      case 12:
        return "microphone";
      default:
        break;
    }
  }
  if (lower.includes("nimbus") || lower.includes("stratus") || lower.includes("controller")) {
    return "controller";
  }
  if (
    lower.includes("arctis") ||
    lower.includes("siberia") ||
    lower.includes("headset") ||
    lower.includes("tusq") ||
    lower.includes("flux")
  ) {
    return "headset";
  }
  if (
    lower.includes("rival") ||
    lower.includes("aerox") ||
    lower.includes("sensei") ||
    lower.includes("prime") ||
    lower.includes("kinzu") ||
    lower.includes("kana") ||
    lower.includes("mouse")
  ) {
    return "mouse";
  }
  if (
    lower.includes("apex") ||
    lower.includes("merc") ||
    lower.includes("keyboard") ||
    lower.includes("klc")
  ) {
    return "keyboard";
  }
  if (lower.includes("qck") || lower.includes("prism")) return "mousepad";
  if (lower.includes("arena")) return "speaker";
  if (lower.includes("alias")) return "microphone";
  if (lower.includes("msi")) return "lighting";
  return "accessory";
}

function buildUniversalDevicesModule() {
  const protocolsCatalog = JSON.parse(readFileSync(PROTOCOLS_CATALOG_PATH, "utf8"));
  const templatesCatalog = JSON.parse(readFileSync(TEMPLATES_CATALOG_PATH, "utf8"));
  const engineDb = new DatabaseSync(ENGINE_DB_PATH, { open: true, readOnly: true });

  const templates = [...templatesCatalog.device_templates_296.devices].sort((a, b) =>
    a.slug.localeCompare(b.slug),
  );
  if (templates.length !== 296) {
    throw new Error(`Expected 296 templates, got ${templates.length}`);
  }

  const tplIndexBySlug = new Map();
  const rawTemplates = templates.map((tpl, idx) => {
    tplIndexBySlug.set(tpl.slug, idx);
    let mask = 0;
    for (let bit = 0; bit < TEMPLATE_FEATURE_KEYS.length; bit++) {
      const key = TEMPLATE_FEATURE_KEYS[bit];
      if (tpl.features?.[key]) {
        mask |= 1 << bit;
      }
    }
    return [tpl.slug, tpl.category, mask];
  });

  const physRows = engineDb
    .prepare("SELECT rowid AS _rowid, * FROM physical_devices ORDER BY product_id ASC, _rowid ASC")
    .all();
  const devRows = engineDb.prepare("SELECT * FROM devices ORDER BY id ASC").all();
  const linkRows = engineDb
    .prepare(
      "SELECT * FROM devices_to_physical_devices ORDER BY physical_device_product_id ASC, main_device_product_id ASC",
    )
    .all();
  engineDb.close();

  if (physRows.length !== 401) {
    throw new Error(`Expected 401 physical_devices rows, got ${physRows.length}`);
  }
  if (protocolsCatalog.summary.physical_devices_count !== 401) {
    throw new Error("Protocol catalog physical_devices_count mismatch.");
  }

  const devByPid = new Map(devRows.map((d) => [d.product_id, d]));
  const devByName = new Map(devRows.map((d) => [d.name, d]));
  const linksByPhys = new Map();
  for (const row of linkRows) {
    const existing = linksByPhys.get(row.physical_device_product_id) ?? [];
    existing.push(row.main_device_product_id);
    linksByPhys.set(row.physical_device_product_id, existing);
  }

  let bootloaderTransitionCount = 0;
  const bootloaderTargetsByKey = new Map();

  const rawPhysicalDevices = physRows.map((row) => {
    const vendorId = row.product_id >>> 16;
    const productId = row.product_id & 0xffff;
    const tplIdx = findTemplateIndex(row, tplIndexBySlug, linksByPhys, devByPid);
    const tplObj = tplIdx >= 0 ? templates[tplIdx] : null;
    const category = inferDeviceCategory(row, tplObj, linksByPhys, devByPid, devByName);
    const isSelfBootloader = category === "bootloader" ? 1 : 0;

    let bootloaderPid = null;
    if (row.bootloader_product_id !== 0 && row.bootloader_product_id !== row.product_id) {
      bootloaderTransitionCount++;
      const blVid = row.bootloader_product_id >>> 16;
      const blPid = row.bootloader_product_id & 0xffff;
      bootloaderPid = blPid;
      const blKey = `${blVid}:${blPid}`;
      if (!bootloaderTargetsByKey.has(blKey)) {
        bootloaderTargetsByKey.set(blKey, [
          blVid,
          blPid,
          `${row.name}_bootloader`,
          `${row.full_name} (Bootloader)`,
          category === "bootloader" ? "bootloader" : category,
          tplIdx,
        ]);
      }
    }

    return [
      vendorId,
      productId,
      row.name,
      row.full_name,
      category,
      isSelfBootloader,
      bootloaderPid,
      tplIdx,
    ];
  });

  if (bootloaderTransitionCount !== 310) {
    throw new Error(`Expected 310 bootloader transitions, got ${bootloaderTransitionCount}`);
  }

  const rawBootloaderTargets = [...bootloaderTargetsByKey.values()].sort(
    (a, b) => a[0] - b[0] || a[1] - b[1],
  );

  const lines = [
    "// AUTO-GENERATED by scripts/extract-gg-catalogs.mjs — DO NOT EDIT MANUALLY.",
    "",
    "export const GG_TEMPLATE_FEATURE_NAMES = [",
    ...TEMPLATE_FEATURE_KEYS.map((k) => `  ${JSON.stringify(k)},`),
    "] as const;",
    "",
    "export type RawGgDeviceTemplateTuple = readonly [",
    "  slug: string,",
    "  category: string,",
    "  featureMask: number,",
    "];",
    "",
    "export type RawGgPhysicalDeviceTuple = readonly [",
    "  vendorId: number,",
    "  productId: number,",
    "  name: string,",
    "  fullName: string,",
    "  category: string,",
    "  isSelfBootloader: 0 | 1,",
    "  bootloaderProductId: number | null,",
    "  templateIndex: number,",
    "];",
    "",
    "export type RawGgBootloaderTargetTuple = readonly [",
    "  vendorId: number,",
    "  productId: number,",
    "  name: string,",
    "  fullName: string,",
    "  category: string,",
    "  templateIndex: number,",
    "];",
    "",
    "export const RAW_GG_TEMPLATES_296: readonly RawGgDeviceTemplateTuple[] = [",
    ...rawTemplates.map((t) => `  [${JSON.stringify(t[0])}, ${JSON.stringify(t[1])}, ${t[2]}],`),
    "];",
    "",
    "export const RAW_GG_PHYSICAL_DEVICES_401: readonly RawGgPhysicalDeviceTuple[] = [",
    ...rawPhysicalDevices.map(
      (d) =>
        `  [${d[0]}, ${d[1]}, ${JSON.stringify(d[2])}, ${JSON.stringify(d[3])}, ${JSON.stringify(d[4])}, ${d[5]}, ${d[6] === null ? "null" : d[6]}, ${d[7]}],`,
    ),
    "];",
    "",
    "export const RAW_GG_BOOTLOADER_TARGETS: readonly RawGgBootloaderTargetTuple[] = [",
    ...rawBootloaderTargets.map(
      (b) =>
        `  [${b[0]}, ${b[1]}, ${JSON.stringify(b[2])}, ${JSON.stringify(b[3])}, ${JSON.stringify(b[4])}, ${b[5]}],`,
    ),
    "];",
    "",
  ];

  mkdirSync(dirname(OUT_DEVICES_DATA_PATH), { recursive: true });
  writeFileSync(OUT_DEVICES_DATA_PATH, lines.join("\n"), "utf8");
  return {
    physicalDevicesCount: rawPhysicalDevices.length,
    bootloaderTransitionCount,
    distinctBootloaderTargetCount: rawBootloaderTargets.length,
    templatesCount: rawTemplates.length,
  };
}

function mapVadToChannelIndex(vad) {
  switch (vad) {
    case 1:
      return 0; // "game"
    case 2:
      return 1; // "chatRender"
    case 3:
      return 2; // "chatCapture"
    case 4:
      return 3; // "media"
    case 5:
      return 4; // "aux"
    default:
      throw new Error(`Unexpected Sonar VAD channel integer: ${String(vad)}`);
  }
}

function buildEqCatalogModule() {
  const sonarCatalog = JSON.parse(readFileSync(SONAR_CATALOG_PATH, "utf8"));
  if (
    sonarCatalog.factory_sqlite_seed_catalogs.sonar_configs.is_preset_true_count !== 408 ||
    sonarCatalog.factory_sqlite_seed_catalogs.engine_seed_catalogs.device_game_eq_presets_count !==
      423
  ) {
    throw new Error("Sonar/Engine catalog expected preset counts mismatch.");
  }

  const sonarDb = new DatabaseSync(SONAR_DB_PATH, { open: true, readOnly: true });
  const engineDb = new DatabaseSync(ENGINE_DB_PATH, { open: true, readOnly: true });

  const sonarRows = sonarDb
    .prepare(
      "SELECT id, name, vad, data FROM configs WHERE is_preset = 1 ORDER BY vad ASC, name ASC, id ASC",
    )
    .all();
  const engineRows = engineDb
    .prepare(
      "SELECT id, display_name, eq_preset_data FROM device_game_eq_presets ORDER BY display_name ASC, id ASC",
    )
    .all();

  sonarDb.close();
  engineDb.close();

  if (sonarRows.length !== 408) {
    throw new Error(`Expected 408 Sonar factory presets, got ${sonarRows.length}`);
  }
  if (engineRows.length !== 423) {
    throw new Error(`Expected 423 Engine factory presets, got ${engineRows.length}`);
  }

  const uniqueCurves = [];
  const curveIndexBySignature = new Map();

  function internCurve(bands) {
    const signature = JSON.stringify(bands);
    const existing = curveIndexBySignature.get(signature);
    if (existing !== undefined) return existing;
    const nextIdx = uniqueCurves.length;
    uniqueCurves.push(bands);
    curveIndexBySignature.set(signature, nextIdx);
    return nextIdx;
  }

  const rawPresets = [];

  for (const row of sonarRows) {
    const parsed = parseJsonOrJson5(row.data);
    let bands = [];
    if (parsed.parametricEQ && parsed.parametricEQ.enabled !== false) {
      bands = extractParametricBands(parsed.parametricEQ);
    } else if (parsed.equalizer && parsed.equalizer.enabled !== false) {
      bands = extractGraphicEqualizerBands(parsed.equalizer);
    }
    const bassBoostDb = extractBoostValue(parsed.bassBoostState);
    const trebleBoostDb = extractBoostValue(parsed.trebleBoostState);
    const voiceClarityDb = extractBoostValue(parsed.voiceClarityState);
    const channelIdx = mapVadToChannelIndex(row.vad);
    const curveIdx = internCurve(bands);

    rawPresets.push([
      `sonar:${row.id}`,
      row.name,
      0,
      channelIdx,
      curveIdx,
      bassBoostDb,
      trebleBoostDb,
      voiceClarityDb,
    ]);
  }

  for (const row of engineRows) {
    const parsed = parseJsonOrJson5(row.eq_preset_data);
    const bands = extractParametricBands(parsed);
    const curveIdx = internCurve(bands);

    rawPresets.push([`engine:${row.id}`, row.display_name, 1, 5, curveIdx, 0, 0, 0]);
  }

  if (rawPresets.length !== 831) {
    throw new Error(`Expected 831 combined factory EQ presets, got ${rawPresets.length}`);
  }

  const lines = [
    "// AUTO-GENERATED by scripts/extract-gg-catalogs.mjs — DO NOT EDIT MANUALLY.",
    "",
    "const Q_INV_SQRT2 = Math.SQRT1_2;",
    "const Q_SQRT2 = Math.SQRT2;",
    "",
    'export const RAW_EQ_FILTER_TYPES = ["peaking", "lowshelf", "highshelf", "lowpass", "highpass"] as const;',
    'export const RAW_EQ_SOURCES = ["sonar", "engine"] as const;',
    'export const RAW_EQ_CHANNELS = ["game", "chatRender", "chatCapture", "media", "aux", "device"] as const;',
    "",
    "export type RawGgEqBandTuple = readonly [",
    "  freqHz: number,",
    "  gainDb: number,",
    "  q: number,",
    "  typeIdx: 0 | 1 | 2 | 3 | 4,",
    "];",
    "",
    "export type RawGgEqPresetTuple = readonly [",
    "  id: string,",
    "  name: string,",
    "  sourceIdx: 0 | 1,",
    "  channelIdx: 0 | 1 | 2 | 3 | 4 | 5,",
    "  curveIdx: number,",
    "  bassBoostDb: number,",
    "  trebleBoostDb: number,",
    "  voiceClarityDb: number,",
    "];",
    "",
    "export const RAW_UNIQUE_EQ_CURVES: readonly (readonly RawGgEqBandTuple[])[] = [",
    ...uniqueCurves.map(
      (curve) =>
        `  [${curve.map((b) => `[${formatNumericToken(b[0])}, ${formatNumericToken(b[1])}, ${formatNumericToken(b[2])}, ${b[3]}]`).join(", ")}],`,
    ),
    "];",
    "",
    "export const RAW_GG_FACTORY_EQ_PRESETS_831: readonly RawGgEqPresetTuple[] = [",
    ...rawPresets.map(
      (p) =>
        `  [${JSON.stringify(p[0])}, ${JSON.stringify(p[1])}, ${p[2]}, ${p[3]}, ${p[4]}, ${formatNumericToken(p[5])}, ${formatNumericToken(p[6])}, ${formatNumericToken(p[7])}],`,
    ),
    "];",
    "",
  ];

  mkdirSync(dirname(OUT_EQ_DATA_PATH), { recursive: true });
  writeFileSync(OUT_EQ_DATA_PATH, lines.join("\n"), "utf8");
  return {
    sonarCount: sonarRows.length,
    engineCount: engineRows.length,
    totalPresets: rawPresets.length,
    uniqueCurvesCount: uniqueCurves.length,
  };
}

const devicesResult = buildUniversalDevicesModule();
const eqResult = buildEqCatalogModule();

console.log("[extract-gg-catalogs] Generated deterministic catalog data modules:");
console.log("  Devices:", devicesResult);
console.log("  EQ Presets:", eqResult);
