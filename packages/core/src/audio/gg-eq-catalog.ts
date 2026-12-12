export type GgEqBiquadFilterType = "peaking" | "lowshelf" | "highshelf" | "lowpass" | "highpass";

export interface GgEqBiquadBand {
  readonly freqHz: number;
  readonly gainDb: number;
  readonly q: number;
  readonly type: GgEqBiquadFilterType;
}

export type GgEqPresetChannel = "game" | "chatRender" | "chatCapture" | "media" | "aux" | "device";

export interface GgFactoryEqPreset {
  readonly id: string;
  readonly name: string;
  readonly source: "sonar" | "engine";
  readonly channel: GgEqPresetChannel;
  readonly bands: readonly GgEqBiquadBand[];
  readonly bassBoostDb: number;
  readonly trebleBoostDb: number;
  readonly voiceClarityDb: number;
}

let memoizedEqCatalogPromise: Promise<readonly GgFactoryEqPreset[]> | null = null;

export async function loadGgFactoryEqCatalog(): Promise<readonly GgFactoryEqPreset[]> {
  if (memoizedEqCatalogPromise !== null) {
    return memoizedEqCatalogPromise;
  }

  memoizedEqCatalogPromise = import("./gg-eq-catalog.data.js").then((dataModule) => {
    const emptyCurve: readonly GgEqBiquadBand[] = Object.freeze([]);

    const hydratedCurves: readonly (readonly GgEqBiquadBand[])[] =
      dataModule.RAW_UNIQUE_EQ_CURVES.map((rawCurve) =>
        Object.freeze(
          rawCurve.map(([freqHz, gainDb, q, typeIdx]) =>
            Object.freeze({
              freqHz,
              gainDb,
              q,
              type: dataModule.RAW_EQ_FILTER_TYPES[typeIdx],
            }),
          ),
        ),
      );

    const presets: GgFactoryEqPreset[] = dataModule.RAW_GG_FACTORY_EQ_PRESETS_831.map(
      ([id, name, sourceIdx, channelIdx, curveIdx, bassBoostDb, trebleBoostDb, voiceClarityDb]) =>
        Object.freeze({
          id,
          name,
          source: dataModule.RAW_EQ_SOURCES[sourceIdx],
          channel: dataModule.RAW_EQ_CHANNELS[channelIdx],
          bands: hydratedCurves[curveIdx] ?? emptyCurve,
          bassBoostDb,
          trebleBoostDb,
          voiceClarityDb,
        }),
    );

    return Object.freeze(presets);
  });

  memoizedEqCatalogPromise.catch(() => {
    memoizedEqCatalogPromise = null;
  });

  return memoizedEqCatalogPromise;
}
