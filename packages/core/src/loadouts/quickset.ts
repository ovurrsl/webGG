export type BuiltInQuickSetLoadoutId = "fps" | "productivity" | "silent";

export const BUILTIN_QUICKSET_LOADOUT_IDS: readonly BuiltInQuickSetLoadoutId[] = Object.freeze([
  "fps",
  "productivity",
  "silent",
]);

const BUILTIN_QUICKSET_ID_SET: ReadonlySet<string> = new Set(BUILTIN_QUICKSET_LOADOUT_IDS);

export function isBuiltInQuickSetLoadoutId(id: string): id is BuiltInQuickSetLoadoutId {
  return BUILTIN_QUICKSET_ID_SET.has(id.trim());
}

export interface QuickSetLoadoutRecord {
  readonly id: string;
  readonly name: string;
  readonly gameTitle: string;
  readonly builtIn: boolean;
  readonly mouseDpi: number | null;
  readonly mousePollingHz: number | null;
  readonly apexSlot: number | null;
  readonly apexActuationTenthsMm: number | null;
  readonly apexRapidTap: boolean | null;
  readonly dacEqPresetId: string | null;
  readonly prismTemplateId: string | null;
  readonly oledBadgeText: string | null;
  readonly updatedAtUtc: string;
}

export interface WebGGQuickSetExportV1 {
  readonly format: "webgg-quickset-v1";
  readonly exportedAtUtc: string;
  readonly loadouts: readonly QuickSetLoadoutRecord[];
}

export const BUILTIN_QUICKSET_LOADOUTS: readonly QuickSetLoadoutRecord[] = Object.freeze([
  Object.freeze({
    id: "fps",
    name: "FPS Competitive",
    gameTitle: "Counter-Strike 2 / Valorant",
    builtIn: true,
    mouseDpi: 1600,
    mousePollingHz: 1000,
    apexSlot: null,
    apexActuationTenthsMm: 4,
    apexRapidTap: true,
    dacEqPresetId: null,
    prismTemplateId: "fps-competitive",
    oledBadgeText: "FPS",
    updatedAtUtc: "2026-01-01T00:00:00.000Z",
  }),
  Object.freeze({
    id: "productivity",
    name: "Productivity & Typing",
    gameTitle: "Desktop / Coding",
    builtIn: true,
    mouseDpi: 1200,
    mousePollingHz: 1000,
    apexSlot: null,
    apexActuationTenthsMm: 20,
    apexRapidTap: false,
    dacEqPresetId: null,
    prismTemplateId: "productivity-warm",
    oledBadgeText: "WORK",
    updatedAtUtc: "2026-01-01T00:00:00.000Z",
  }),
  Object.freeze({
    id: "silent",
    name: "Silent Night",
    gameTitle: "Late Night / Quiet",
    builtIn: true,
    mouseDpi: 800,
    mousePollingHz: 500,
    apexSlot: null,
    apexActuationTenthsMm: 20,
    apexRapidTap: false,
    dacEqPresetId: null,
    prismTemplateId: "silent-dim",
    oledBadgeText: "NIGHT",
    updatedAtUtc: "2026-01-01T00:00:00.000Z",
  }),
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateNonEmptyString(value: unknown, maxLength: number, fieldLabel: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid ${fieldLabel}: expected string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    throw new Error(`Invalid ${fieldLabel}: expected non-empty string up to ${maxLength} chars.`);
  }
  return trimmed;
}

function validateNullableNonEmptyString(
  value: unknown,
  maxLength: number,
  fieldLabel: string,
): string | null {
  if (value === null) {
    return null;
  }
  return validateNonEmptyString(value, maxLength, fieldLabel);
}

function validateNullableIntInRange(
  value: unknown,
  min: number,
  max: number,
  fieldLabel: string,
): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${fieldLabel}: expected integer in ${min}..${max} or null.`);
  }
  return value;
}

export function validateQuickSetLoadoutRecord(
  raw: unknown,
  contextLabel = "QuickSetLoadoutRecord",
): QuickSetLoadoutRecord {
  if (!isRecord(raw)) {
    throw new Error(`Invalid ${contextLabel}: expected object.`);
  }

  const id = validateNonEmptyString(raw.id, 128, `${contextLabel}.id`);
  const name = validateNonEmptyString(raw.name, 120, `${contextLabel}.name`);

  if (typeof raw.gameTitle !== "string") {
    throw new Error(`Invalid ${contextLabel}.gameTitle: expected string.`);
  }
  const gameTitle = raw.gameTitle.trim();
  if (gameTitle.length > 120) {
    throw new Error(`Invalid ${contextLabel}.gameTitle: maximum length is 120 chars.`);
  }

  if (typeof raw.builtIn !== "boolean") {
    throw new Error(`Invalid ${contextLabel}.builtIn: expected boolean.`);
  }
  const builtIn = isBuiltInQuickSetLoadoutId(id);

  const mouseDpi = validateNullableIntInRange(
    raw.mouseDpi,
    100,
    26000,
    `${contextLabel}.mouseDpi (DPI)`,
  );
  const mousePollingHz = validateNullableIntInRange(
    raw.mousePollingHz,
    125,
    8000,
    `${contextLabel}.mousePollingHz`,
  );
  const apexSlot = validateNullableIntInRange(raw.apexSlot, 1, 5, `${contextLabel}.apexSlot`);
  const apexActuationTenthsMm = validateNullableIntInRange(
    raw.apexActuationTenthsMm,
    1,
    40,
    `${contextLabel}.apexActuationTenthsMm (actuation)`,
  );

  if (raw.apexRapidTap !== null && typeof raw.apexRapidTap !== "boolean") {
    throw new Error(`Invalid ${contextLabel}.apexRapidTap: expected boolean or null.`);
  }
  const apexRapidTap = raw.apexRapidTap;

  const dacEqPresetId = validateNullableNonEmptyString(
    raw.dacEqPresetId,
    128,
    `${contextLabel}.dacEqPresetId`,
  );
  const prismTemplateId = validateNullableNonEmptyString(
    raw.prismTemplateId,
    128,
    `${contextLabel}.prismTemplateId`,
  );
  const oledBadgeText = validateNullableNonEmptyString(
    raw.oledBadgeText,
    64,
    `${contextLabel}.oledBadgeText`,
  );

  const updatedAtUtc = validateNonEmptyString(raw.updatedAtUtc, 64, `${contextLabel}.updatedAtUtc`);
  if (Number.isNaN(Date.parse(updatedAtUtc))) {
    throw new Error(`Invalid ${contextLabel}.updatedAtUtc: expected valid ISO-8601 timestamp.`);
  }

  return {
    id,
    name,
    gameTitle,
    builtIn,
    mouseDpi,
    mousePollingHz,
    apexSlot,
    apexActuationTenthsMm,
    apexRapidTap,
    dacEqPresetId,
    prismTemplateId,
    oledBadgeText,
    updatedAtUtc,
  };
}

export function exportQuickSetLoadoutsJson(loadouts: readonly QuickSetLoadoutRecord[]): string {
  if (!Array.isArray(loadouts)) {
    throw new Error("Invalid QuickSet loadouts list: expected array.");
  }
  const validated = loadouts.map((item, idx) =>
    validateQuickSetLoadoutRecord(item, `loadouts[${idx}]`),
  );
  const payload: WebGGQuickSetExportV1 = {
    format: "webgg-quickset-v1",
    exportedAtUtc: new Date().toISOString(),
    loadouts: validated,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseQuickSetLoadoutsJson(rawJson: string): QuickSetLoadoutRecord[] {
  if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
    throw new Error("Invalid QuickSet JSON: input string is empty.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid QuickSet JSON syntax: ${detail}`);
  }

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (isRecord(parsed)) {
    if (parsed.format !== "webgg-quickset-v1") {
      throw new Error(
        `Unsupported QuickSet JSON format "${String(parsed.format)}"; expected "webgg-quickset-v1".`,
      );
    }
    if (!Array.isArray(parsed.loadouts)) {
      throw new Error("Invalid QuickSet JSON: expected loadouts array.");
    }
    rawList = parsed.loadouts;
  } else {
    throw new Error("Invalid QuickSet JSON root: expected webgg-quickset-v1 object or array.");
  }

  return rawList.map((item, idx) => validateQuickSetLoadoutRecord(item, `loadouts[${idx}]`));
}
