import type { Locale } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_KEY_PRESETS,
  ISO_UK_TKL_88_KEYS,
  type IsoKeyDescriptor,
} from "@webgg/drivers";
import { Button } from "../primitives/ui-kit.js";

function widthClassForKey(w: number): string {
  if (w === 1.25) return "key-u-125";
  if (w === 1.5) return "key-u-15";
  if (w === 1.75) return "key-u-175";
  if (w === 2) return "key-u-2";
  if (w === 2.75) return "key-u-275";
  if (w === 6.25) return "key-u-625";
  return "key-u-1";
}

interface RowRenderToken {
  readonly type: "gap" | "key";
  readonly id: string;
  readonly gapClass?: string;
  readonly key?: IsoKeyDescriptor;
}

const ROWS_ORDERED: readonly (readonly RowRenderToken[])[] = (() => {
  const out: RowRenderToken[][] = [[], [], [], [], [], []];
  for (let rowIdx = 0; rowIdx < 6; rowIdx++) {
    const rowKeys = ISO_UK_TKL_88_KEYS.filter((k) => k.row === rowIdx).sort(
      (a, b) => a.xUnits - b.xUnits,
    );
    let cursor = 0;
    for (const k of rowKeys) {
      const diff = Number((k.xUnits - cursor).toFixed(2));
      if (diff >= 0.9) {
        out[rowIdx]?.push({ type: "gap", id: `g-${rowIdx}-${cursor}`, gapClass: "gap-u-10" });
      } else if (diff >= 0.45) {
        out[rowIdx]?.push({ type: "gap", id: `g-${rowIdx}-${cursor}`, gapClass: "gap-u-05" });
      } else if (diff >= 0.35) {
        out[rowIdx]?.push({ type: "gap", id: `g-${rowIdx}-${cursor}`, gapClass: "gap-u-04" });
      }
      out[rowIdx]?.push({ type: "key", id: k.id, key: k });
      cursor = k.xUnits + k.widthUnits;
    }
  }
  return out;
})();

export interface IsoUkKeyboardMapProps {
  readonly locale: Locale;
  readonly selectedKeyIds: readonly string[];
  readonly keyStates: readonly DecodedSchema19KeyState[];
  readonly onSelectKeys: (nextIds: readonly string[]) => void;
  readonly compact?: boolean | undefined;
}

export function IsoUkKeyboardMap({
  locale,
  selectedKeyIds,
  keyStates,
  onSelectKeys,
  compact = false,
}: IsoUkKeyboardMapProps) {
  const toggleKey = (key: IsoKeyDescriptor, multi: boolean) => {
    if (!key.isAnalog) return;
    if (!multi) {
      onSelectKeys([key.id]);
      return;
    }
    const exists = selectedKeyIds.includes(key.id);
    if (exists && selectedKeyIds.length > 1) {
      onSelectKeys(selectedKeyIds.filter((id) => id !== key.id));
    } else if (!exists) {
      onSelectKeys([...selectedKeyIds, key.id]);
    }
  };

  return (
    <div className={compact ? "space-y-1.5" : "space-y-2.5"}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-semibold text-foreground/90">
          {locale === "tr"
            ? `ISO UK 88-Tuş Haritası (Seçili: ${selectedKeyIds.length})`
            : `ISO UK 88-Key Map (Selected: ${selectedKeyIds.length})`}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            className={compact ? "h-6 min-h-6 px-2 text-[11px]" : ""}
            onPress={() => onSelectKeys([...ISO_UK_KEY_PRESETS.WASD])}
          >
            WASD
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className={compact ? "h-6 min-h-6 px-2 text-[11px]" : ""}
            onPress={() => onSelectKeys([...ISO_UK_KEY_PRESETS.QWER_ASDF])}
          >
            QWER + ASDF
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className={compact ? "h-6 min-h-6 px-2 text-[11px]" : ""}
            onPress={() => onSelectKeys([...ISO_UK_KEY_PRESETS.ALL_ANALOG])}
          >
            {locale === "tr" ? "Tüm Analog (68)" : "All Analog (68)"}
          </Button>
        </div>
      </div>

      <section
        className={`webgg-kbd-board rounded-xl border border-white/10 bg-[#080B11]/75 ${compact ? "p-1.5" : "p-2"}`}
        style={compact ? { gap: "3px" } : undefined}
        aria-label={
          locale === "tr" ? "ISO UK Etkileşimli Klavye Haritası" : "ISO UK Interactive Keyboard Map"
        }
      >
        {ROWS_ORDERED.map((rowTokens) => {
          const rowKey = rowTokens.find((t) => t.type === "key")?.id ?? "empty-row";
          return (
            <div
              key={`row-${rowKey}`}
              className="webgg-kbd-row"
              style={compact ? { minWidth: 0, gap: "3px" } : undefined}
            >
              {rowTokens.map((tok) => {
                if (tok.type === "gap") {
                  return (
                    <div
                      key={tok.id}
                      className={tok.gapClass ?? "gap-u-05"}
                      style={compact ? { minWidth: "4px" } : undefined}
                      aria-hidden="true"
                    />
                  );
                }
                const k = tok.key;
                if (!k) return null;
                const selected = selectedKeyIds.includes(k.id);
                const kState = k.isAnalog ? keyStates[k.physicalIndex] : undefined;
                const mmText = kState ? `${(kState.actuationTenthsMm / 10).toFixed(1)}` : "";
                const dualOn = Boolean(kState?.dualActuationEnabled);
                return (
                  <button
                    key={k.id}
                    type="button"
                    disabled={!k.isAnalog}
                    aria-pressed={selected}
                    data-selected={selected ? "true" : "false"}
                    data-rt={kState?.rtEnabled ? "true" : "false"}
                    data-dual={dualOn ? "true" : "false"}
                    style={
                      compact
                        ? {
                            minWidth: 0,
                            height: "25px",
                            fontSize: "9.5px",
                            lineHeight: "10px",
                          }
                        : undefined
                    }
                    className={`webgg-keycap px-1 ${compact ? "py-0.5" : "py-1"} flex flex-col items-center justify-between ${widthClassForKey(k.widthUnits)} ${
                      dualOn ? "border-cyan-400/70" : ""
                    }`}
                    onClick={(e) => toggleKey(k, e.shiftKey || e.ctrlKey || e.metaKey)}
                  >
                    <span className="truncate max-w-full font-bold">
                      {k.label}
                      {k.secondaryLabel ? k.secondaryLabel : ""}
                    </span>
                    {k.isAnalog && (
                      <span
                        className={`text-muted leading-none tabular-nums ${compact ? "text-[9px]" : "text-[10px]"}`}
                      >
                        {mmText}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </section>
    </div>
  );
}
