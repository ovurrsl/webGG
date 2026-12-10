import type { Locale } from "@webgg/core";
import {
  type DecodedSchema19KeyState,
  ISO_UK_KEY_PRESETS,
  ISO_UK_TKL_88_KEYS,
  type IsoKeyDescriptor,
} from "@webgg/drivers";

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
}

export function IsoUkKeyboardMap({
  locale,
  selectedKeyIds,
  keyStates,
  onSelectKeys,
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-semibold">
          {locale === "tr"
            ? `ISO UK 88-Tuş Haritası (Seçili: ${selectedKeyIds.length})`
            : `ISO UK 88-Key Map (Selected: ${selectedKeyIds.length})`}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className="webgg-btn px-2.5 py-1"
            onClick={() => onSelectKeys([...ISO_UK_KEY_PRESETS.WASD])}
          >
            WASD
          </button>
          <button
            type="button"
            className="webgg-btn px-2.5 py-1"
            onClick={() => onSelectKeys([...ISO_UK_KEY_PRESETS.QWER_ASDF])}
          >
            QWER + ASDF
          </button>
          <button
            type="button"
            className="webgg-btn px-2.5 py-1"
            onClick={() => onSelectKeys([...ISO_UK_KEY_PRESETS.ALL_ANALOG])}
          >
            {locale === "tr" ? "Tüm Analog (68)" : "All Analog (68)"}
          </button>
        </div>
      </div>

      <section
        className="webgg-kbd-board"
        aria-label={
          locale === "tr" ? "ISO UK Etkileşimli Klavye Haritası" : "ISO UK Interactive Keyboard Map"
        }
      >
        {ROWS_ORDERED.map((rowTokens) => {
          const rowKey = rowTokens.find((t) => t.type === "key")?.id ?? "empty-row";
          return (
            <div key={`row-${rowKey}`} className="webgg-kbd-row">
              {rowTokens.map((tok) => {
                if (tok.type === "gap") {
                  return (
                    <div key={tok.id} className={tok.gapClass ?? "gap-u-05"} aria-hidden="true" />
                  );
                }
                const k = tok.key;
                if (!k) return null;
                const selected = selectedKeyIds.includes(k.id);
                const kState = k.isAnalog ? keyStates[k.physicalIndex] : undefined;
                const mmText = kState ? `${(kState.actuationTenthsMm / 10).toFixed(1)}` : "";
                return (
                  <button
                    key={k.id}
                    type="button"
                    disabled={!k.isAnalog}
                    aria-pressed={selected}
                    data-selected={selected ? "true" : "false"}
                    data-rt={kState?.rtEnabled ? "true" : "false"}
                    className={`webgg-keycap px-1 py-1 flex flex-col items-center justify-between ${widthClassForKey(k.widthUnits)}`}
                    onClick={(e) => toggleKey(k, e.shiftKey || e.ctrlKey || e.metaKey)}
                  >
                    <span className="truncate max-w-full font-bold">
                      {k.label}
                      {k.secondaryLabel ? k.secondaryLabel : ""}
                    </span>
                    {k.isAnalog && (
                      <span className="webgg-muted text-xs leading-none tabular-nums">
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
