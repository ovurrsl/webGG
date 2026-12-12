# webGG Phase 3 — Full GG Feature Studios, Universal 401-PID Catalog & ONNX Deep AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver all six zero-install browser-native SteelSeries GG v125.0.0 feature studios (`Sonar 831 Game EQ + DAC Fitter + ONNX ClearCast Mic AI`, `PrismSync 2D + Ambilight + Audio FFT`, `QuickSet Game Loadouts`, `OLED Unifont TR + GIF89a + Widgets`, `Aim Tools 3D Arena + 4000 Hz Sensor Lab`, `Moments Replay Buffer + Trimmer + ONNX CRNN Highlight AI`) plus the `401-PID / 296-Template Universal Read-Only Device Explorer` inside `C:\Users\ovurr\Desktop\webGG`.

**Architecture:** Preserve strict package isolation (`@webgg/core` and `@webgg/effects` zero-DOM/React; new `@webgg/media-ai` encapsulating `WebAudio`, `getDisplayMedia`/`MediaRecorder`, and lazy same-origin `onnxruntime-web` WASM/WebGPU inference; `@webgg/ui` Liquid Glass Spatial HUD studios; `@webgg/web` `React.lazy` code-splitted tabs). Update CSP strictly with `'wasm-unsafe-eval'` and `media-src 'self' blob: data:`, keeping `connect-src 'self'`, physical anti-brick `SafetyFirewall` blocks, all existing E2E flows, and `Lighthouse >= 90` intact.

**Tech Stack:** TypeScript 7 (`strict`), React 19, Zustand 5, Tailwind CSS v4, Headless React Aria, WebHID, WebAudio (`AudioWorklet`), `getDisplayMedia` / `MediaRecorder`, PointerLock / `getCoalescedEvents`, `onnxruntime-web`, `idb` (IndexedDB v3), Vite 8 + `VitePWA`, Vitest 5, Biome 2, Playwright, Lighthouse 13.

**Spec:** `C:\Users\ovurr\Desktop\webGG\docs\superpowers\specs\2026-12-12-webgg-gg-feature-parity-design.md`

## Global Constraints

- **Shell:** Windows PowerShell 5.1 — NEVER use `&&` or `||`; chain with `;` and check `$LASTEXITCODE`.
- **Hardware Anti-Brick (`AGENTS.md`):** Never unblock the 9 bootloader PIDs (`0x12E1`, `0x150E`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x1891`, `0x1893`, `0x1A06`), factory reset (`0x91`/`0xD1`, `0x41`/`0x01`), Nova Pro Sonar hijack (`0x8D 0x01`, `0x49 0x01`), or Apex `Schema 19` `0x71` macro container (`1398..10997`). Universal 401-PID recognition is strictly read-only metadata; `SafetyFirewall` rejects writes to any unregistered PID.
- **Zero Silent Flash Commits:** QuickSet loadouts, Sonar DAC EQ pushes (`0x06 0x33` + `0x06 0x2E`), Aim Tools 1-click DPI writes (`0x2D`/`0x6D`), and PrismSync/OLED streaming MUST write to volatile RAM/DAC only — never invoke `0x11`/`0x51`, `0x03`/`0x43`, or `0x06 0x09` automatically.
- **CSP & Zero Dynamic Code:** `script-src 'self' 'wasm-unsafe-eval'`, `style-src 'self' 'unsafe-inline'`, `media-src 'self' blob: data:`, `connect-src 'self'`. Zero `eval()`, zero `new Function()`, zero `dangerouslySetInnerHTML`, zero external CDN fetches.
- **Design System & Backward E2E Compatibility (`DESIGN.md` & `e2e/web-app.spec.ts`):** Floating double-row glass top bar (`NO Left Sidebar`), TR + EN bilingual (`messages.ts`), Dark (`#080B12`) + Light (`#E9EEF6`) themes, preserve `FPS Rekabetçi` / `Üretkenlik` / `Sessiz Gece` buttons with `data-active`, and preserve `<DualSenseGyroAimArena />` (`data-testid="dualsense-gyro-aim-arena"`) inside `Aim Tools`.
- **Performance Budget:** Heavy catalogs (`831` EQ, `401` PID, `Unifont`, `onnxruntime-web`) MUST load via dynamic `import()` / `React.lazy` and Workbox `runtimeCaching` so `pnpm audit:lighthouse` passes `Performance >= 90` and `Accessibility >= 90`.

## Review Focus

1. **Sonar VAD 4 (`Media`) & VAD 5 (`Aux`) Non-RFC8259 JSON5 Seed Data:** GG's SQLite `configs.data` stores unquoted JS object keys and trailing commas for Media/Aux presets — `scripts/extract-gg-catalogs.mjs` must normalize all 408 Sonar rows into valid JSON and Task 1 tests must assert `Media` and `Aux` presets parse with finite numeric biquad bands.
2. **Extreme/Stacked Biquad Gains Clipping Hardware DAC Range:** Summing `BassBoost` + `TrebleBoost` + 10 peaking filters can exceed `+18 dB`, whereas Nova Pro / Arena 9 `0x06 0x33` accepts `-10..+10 dB` (`0..40`, `20 = 0 dB`) — Task 1 tests must assert `fitBiquadPresetTo10BandDac` clamps every band cleanly to `[-10, +10] dB` (`0.5 dB` steps) and `encodeNovaDacEqBytes` stays strictly within `0..40` with zero `NaN`.
3. **IndexedDB v2 -> v3 Upgrade Preserving User Backups & Shadow States:** Opening `WebGGLocalStore` on an existing v2 database must create the v3 `quicksetLoadouts` store without wiping `profileBackups`, `deviceShadows`, or `auditLogs` — pinned by Task 2 migration test.
4. **Malformed / Truncated GIF Uploads & Turkish UTF-8 Multi-Byte Codepoints on OLED:** Uploading a non-GIF or truncated LZW stream must return a structured error rather than infinite-looping, and Turkish characters (`ğüşiöçĞÜŞİÖÇ`) must render non-empty `8x16` glyph pixels rather than `?` fallback boxes — pinned by Task 3 tests.
5. **Same-Origin ONNX WASM Loading & VitePWA Precache Limit:** `onnxruntime-web` defaults to jsDelivr CDN if `env.wasm.wasmPaths` is unset (triggering `connect-src 'self'` CSP violation) and `.wasm` > 2 MB breaks `VitePWA` default precache — pinned by Task 4 unit test + Task 7 `vite build` & Playwright zero-CSP-violation E2E check.

---

### Task 1: `@webgg/core` — Universal 401-PID / 296-Template Catalog, 831 Factory EQ Catalog & Biquad-to-10-Band DAC Fitter

**Files:**
- Create: `scripts/extract-gg-catalogs.mjs`
- Create: `packages/core/src/catalog/gg-universal-devices.data.ts`
- Create: `packages/core/src/catalog/gg-universal-devices.ts`
- Create: `packages/core/src/audio/gg-eq-catalog.data.ts`
- Create: `packages/core/src/audio/gg-eq-catalog.ts`
- Create: `packages/core/src/audio/biquad-to-dac.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/__tests__/gg-catalogs-and-eq-fitter.test.ts`

**Interfaces:**
- Produces:
  - `GgUniversalPidEntry` (`{ productId: number; name: string; fullName: string; category: string; isBootloader: boolean; templateSlug: string | null; features: readonly string[]; hasActiveWebGGDriver: boolean }`)
  - `loadGgUniversalCatalog(): Promise<readonly GgUniversalPidEntry[]>`
  - `resolveUniversalSteelSeriesPid(productId: number): Promise<GgUniversalPidEntry | null>`
  - `GgEqBiquadBand` (`{ freqHz: number; gainDb: number; q: number; type: "peaking" | "lowshelf" | "highshelf" | "lowpass" | "highpass" }`)
  - `GgFactoryEqPreset` (`{ id: string; name: string; source: "sonar" | "engine"; channel: "game" | "chatRender" | "chatCapture" | "media" | "aux" | "device"; bands: readonly GgEqBiquadBand[]; bassBoostDb: number; trebleBoostDb: number; voiceClarityDb: number }`)
  - `loadGgFactoryEqCatalog(): Promise<readonly GgFactoryEqPreset[]>`
  - `DAC_10_BAND_FREQS_HZ: readonly [31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]`
  - `evaluateBiquadCascadeDb(preset: Pick<GgFactoryEqPreset, "bands" | "bassBoostDb" | "trebleBoostDb" | "voiceClarityDb">, freqsHz: readonly number[], sampleRate?: number): number[]`
  - `fitBiquadPresetTo10BandDac(preset: Pick<GgFactoryEqPreset, "bands" | "bassBoostDb" | "trebleBoostDb" | "voiceClarityDb">): number[]` (10 values in `[-10, 10]`, `0.5` step)
  - `encodeNovaDacEqBytes(bands10Db: readonly number[]): Uint8Array` (10 bytes `0..40`, `20 = 0 dB`)

- [ ] **Step 1: Generate deterministic `.data.ts` modules via `scripts/extract-gg-catalogs.mjs`**
  Read `C:\Users\ovurr\.gemini\antigravity\brain\bfa2c86b-0123-443c-a919-35e759f675be\catalogs\device-connection-protocols-catalog.json`, `electron-renderer-and-296-device-templates-catalog.json`, and `sonar-413-eq-presets-licenses-and-installer-catalog.json` (plus `C:\Users\ovurr\.gemini\antigravity\brain\bfa2c86b-0123-443c-a919-35e759f675be\scratch\swarm-out\system-data-runtime\db-snapshots\ProgramData_SteelSeries\GG\apps\sonar\db\database.db` & `engine\db\database.db` read-only via `node:sqlite` if full per-band coefficients are summarized in the catalog) to emit all `401` `physical_devices` (`310` bootloaders flagged), `296` device templates, `408` Sonar factory presets (`is_preset = 1`, normalizing JSON5 keys/trailing commas on VAD 4 & 5), and `423` Engine `device_game_eq_presets`.

- [ ] **Step 2: Write failing Vitest suite `packages/core/src/__tests__/gg-catalogs-and-eq-fitter.test.ts`**
  Assert: `401` PIDs loaded, `0x12e1` flagged `isBootloader: true`, `0x1644` flagged `hasActiveWebGGDriver: true`; `408` Sonar + `423` Engine = `831` factory EQ presets including finite bands on `media` & `aux` channels; flat 0 dB preset -> `fitBiquadPresetTo10BandDac` returns ten `0`s and `encodeNovaDacEqBytes` returns ten `20`s; `+24 dB` extreme boost clamps cleanly to `+10 dB` (`byte = 40`) with zero `NaN`.

- [ ] **Step 3: Implement `gg-universal-devices.ts`, `gg-eq-catalog.ts`, `biquad-to-dac.ts` and export from `packages/core/src/index.ts`**
  Use Robert Bristow-Johnson Audio EQ Cookbook digital biquad transfer function $|H(e^{j\omega})|$ at `sampleRate = 48000` for `evaluateBiquadCascadeDb`, and dynamic `import("./*.data.js")` with memoized promise inside `loadGgUniversalCatalog` and `loadGgFactoryEqCatalog`.

- [ ] **Step 4: Run `@webgg/core` tests and typecheck**
  Run: `pnpm --filter @webgg/core test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/core typecheck`
  Expected: PASS (`0` errors).

---

### Task 2: `@webgg/core` — QuickSet Game Loadouts, IndexedDB Schema v3 Migration & Bilingual `messages.ts`

**Files:**
- Create: `packages/core/src/loadouts/quickset.ts`
- Modify: `packages/core/src/storage/migrations.ts`
- Modify: `packages/core/src/storage/local-store.ts`
- Modify: `packages/core/src/i18n/messages.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/__tests__/quickset-and-v3-migration.test.ts`

**Interfaces:**
- Produces:
  - `QuickSetLoadoutRecord` (`{ id: string; name: string; gameTitle: string; builtIn: boolean; mouseDpi: number | null; mousePollingHz: number | null; apexSlot: number | null; apexActuationTenthsMm: number | null; apexRapidTap: boolean | null; dacEqPresetId: string | null; prismTemplateId: string | null; oledBadgeText: string | null; updatedAtUtc: string }`)
  - `BUILTIN_QUICKSET_LOADOUTS: readonly QuickSetLoadoutRecord[]` (`"fps"`, `"productivity"`, `"silent"`)
  - `exportQuickSetLoadoutsJson(loadouts: readonly QuickSetLoadoutRecord[]): string`
  - `parseQuickSetLoadoutsJson(rawJson: string): QuickSetLoadoutRecord[]`
  - `WebGGLocalStore` methods: `listQuickSetLoadouts()`, `putQuickSetLoadout(record)`, `deleteQuickSetLoadout(id)`

- [ ] **Step 1: Write failing test `packages/core/src/__tests__/quickset-and-v3-migration.test.ts`**
  Assert: opening a v2 IndexedDB database seeded with a `ProfileBackupRecord` and `DeviceShadowStateRecord` upgrades cleanly to `CURRENT_SCHEMA_VERSION === 3`, retains all v2 records intact, stores/deletes custom `QuickSetLoadoutRecord` items, prevents deleting built-in `"fps"`/`"productivity"`/`"silent"`, round-trips `exportQuickSetLoadoutsJson` -> `parseQuickSetLoadoutsJson`, and throws on invalid JSON/out-of-range actuation (`< 1` or `> 40`) or DPI (`< 100` or `> 26000`).

- [ ] **Step 2: Implement `quickset.ts`, bump `CURRENT_SCHEMA_VERSION = 3` in `migrations.ts`, add store methods in `local-store.ts`, and add TR/EN keys in `messages.ts`**
  Ensure every new `MessageKey` exists identically in both `MESSAGES.tr` and `MESSAGES.en`.

- [ ] **Step 3: Run `@webgg/core` full test suite**
  Run: `pnpm --filter @webgg/core test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/core typecheck`
  Expected: PASS (including existing `i18n-flags.test.ts` and `local-store-restore-drill.test.ts`).

---

### Task 3: `@webgg/effects` — GNU Unifont `15.1.04` TR/Unicode Font, GIF89a LZW Decoder, Extra OLED Widgets & 2D PrismSync Spatial RGB

**Files:**
- Create: `scripts/extract-unifont-subset.mjs`
- Create: `packages/effects/src/oled/unifont-glyphs.data.ts`
- Create: `packages/effects/src/oled/unifont-renderer.ts`
- Create: `packages/effects/src/oled/gif-lzw-decoder.ts`
- Create: `packages/effects/src/oled/oled-studio-widgets.ts`
- Create: `packages/effects/src/rgb/prism-spatial.ts`
- Modify: `packages/effects/src/index.ts`
- Test: `packages/effects/src/__tests__/oled-unifont-gif-and-prism.test.ts`

**Interfaces:**
- Produces:
  - `loadUnifontGlyphMap(): Promise<ReadonlyMap<number, Uint8Array>>` (`16 B` = `8x16` narrow, `32 B` = `16x16` wide)
  - `drawUnifontText(buf: MonochromeOledRaster, text: string, x: number, y: number, glyphMap: ReadonlyMap<number, Uint8Array>, on?: boolean): number`
  - `DecodedGifFrame` (`{ rgba: Uint8ClampedArray; width: number; height: number; delayMs: number }`)
  - `decodeAnimatedGif(bytes: Uint8Array, maxFrames?: number): readonly DecodedGifFrame[]`
  - `ditherGifFramesToOled(frames: readonly DecodedGifFrame[], target: "128x40" | "128x64", threshold?: number): readonly { packed: Uint8Array; delayMs: number }[]`
  - `renderPomodoroOledWidget`, `renderWpmOledWidget`, `renderSpectrumOledWidget`, `renderQuickSetBadgeOledWidget` (both `128x40` and `128x64` variants)
  - `PrismTemplateId` (`"rainbow_wave" | "disco_mode" | "vaporwave" | "aurora" | "solar" | "breathing" | "color_shift" | "reactive" | "cyberpunk" | "ember" | "ambilight" | "audio_spectrum"`)
  - `PRISM_TEMPLATES: readonly { id: PrismTemplateId; nameTr: string; nameEn: string; source: "prism" | "engine" | "reactive" }[]`
  - `DeviceDeskPlacement` (`{ logicalId: string; x: number; y: number; width: number; height: number }`)
  - `evaluatePrismSpatialPoint(templateId: PrismTemplateId, normX: number, normY: number, elapsedMs: number, baseColor: RgbTriplet, ambilightRgba32x18?: Uint8ClampedArray, fftBins?: Uint8Array): RgbTriplet`

- [ ] **Step 1: Generate `unifont-glyphs.data.ts` via `scripts/extract-unifont-subset.mjs`**
  Decompress `C:\Program Files\SteelSeries\GG\apps\engine\fonts\unifont_all-15.1.04.hex.gz` (`SIL OFL v1.1`) read-only with `node:zlib` and pack codepoints `U+0020..U+024F` (ASCII + Latin-1 + Latin Extended-A/B including full Turkish `ğüşiöçĞÜŞİÖÇ` `U+011E/011F`, `U+0130/0131`, `U+015E/015F`), Greek/math/arrows/geometric/gaming symbols (`U+2000..U+27BF`).

- [ ] **Step 2: Write failing test `packages/effects/src/__tests__/oled-unifont-gif-and-prism.test.ts`**
  Assert: `drawUnifontText` renders `"Şampiyon ğüşiöç ĞÜŞİÖÇ"` with distinct lit pixels for every Turkish char on both `Oled128x40Buffer` and `Oled128x64Buffer`; `decodeAnimatedGif` decodes a valid 2-frame binary GIF89a buffer (`GIF89a` header + LZW clear/EOI codes) and throws a descriptive `Error` on non-GIF/truncated bytes; `evaluatePrismSpatialPoint("ambilight", ...)` and `"audio_spectrum"` map RGBA/FFT inputs deterministically to valid `0..255` RGB triplets.

- [ ] **Step 3: Implement `unifont-renderer.ts`, `gif-lzw-decoder.ts`, `oled-studio-widgets.ts`, `prism-spatial.ts` and export from `packages/effects/src/index.ts`**
  Keep zero DOM/React imports inside `@webgg/effects` (pure `Uint8Array` / `Uint8ClampedArray` bilinear/box resampler for GIF -> `128x40` / `128x64`).

- [ ] **Step 4: Run `@webgg/effects` tests and typecheck**
  Run: `pnpm --filter @webgg/effects test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/effects typecheck`
  Expected: PASS.

---

### Task 4: `@webgg/media-ai`, Local `.onnx` Models, CSP `'wasm-unsafe-eval'` & VitePWA Runtime Caching

**Files:**
- Create: `packages/media-ai/package.json`
- Create: `packages/media-ai/tsconfig.json`
- Create: `packages/media-ai/vitest.config.ts`
- Create: `packages/media-ai/src/index.ts`
- Create: `packages/media-ai/src/onnx/ort-session.ts`
- Create: `packages/media-ai/src/audio/webaudio-sonar-engine.ts`
- Create: `packages/media-ai/src/moments/moments-engine.ts`
- Create: `scripts/build-onnx-models.mjs`
- Create: `apps/web/public/models/clearcast-denoiser.onnx`
- Create: `apps/web/public/models/moments-highlight-crnn.onnx`
- Modify: `config/security-headers.mjs`
- Modify: `apps/web/public/_headers`
- Modify: `apps/lab/public/_headers`
- Modify: `apps/web/vite.config.ts`
- Test: `packages/media-ai/src/__tests__/onnx-sonar-and-moments.test.ts`

**Interfaces:**
- Produces:
  - `runClearCastDenoiserFrame(spectrum64: Float32Array, options?: { modelUrlOrBuffer?: string | Uint8Array; wasmPath?: string }): Promise<{ gainMask64: Float32Array; vadProbability: number; backend: "webgpu" | "wasm" }>`
  - `MomentsHighlightClass` (`"ambient" | "voice_callout" | "combat_burst" | "victory_flash"`)
  - `runMomentsHighlightCrnn(featureFrames16x12: Float32Array, options?: { modelUrlOrBuffer?: string | Uint8Array; wasmPath?: string }): Promise<{ predictedClass: MomentsHighlightClass; probabilities: readonly [number, number, number, number]; confidence: number }>`
  - `RollingReplayBuffer` (`pushChunk(blob: Blob, durationMs: number, timestampMs: number): void`, `exportLastSeconds(seconds: number, mimeType?: string): Blob`, `clear(): void`)
  - `detectHybridFrameHighlight(rgbaSample: Uint8ClampedArray, prevRgbaSample: Uint8ClampedArray | null, audioRms: number): { triggered: boolean; reason: "hud_flash" | "audio_peak" | "none"; score: number }`
  - `WebAudioSonarEngine` (manages `AudioContext`, 10-band `BiquadFilterNode` + shelves + `DynamicsCompressorNode` + spatial delay/panner + `AnalyserNode` + `setSinkId` + ONNX ClearCast denoiser processor & 5s A/B mic recorder)

- [ ] **Step 1: Add `onnxruntime-web` to `packages/media-ai` and generate `.onnx` models + copy WASM files via `scripts/build-onnx-models.mjs`**
  Install `onnxruntime-web` into `packages/media-ai`. Author `scripts/build-onnx-models.mjs` writing valid protobuf ONNX `ModelProto` (`ir_version = 7`, opset `13`) binaries:
  1. `apps/web/public/models/clearcast-denoiser.onnx`: Input `spectrum` `[1, 64]` (`FLOAT`) -> `MatMul` + `Add` + `Relu` -> hidden `[1, 48]` -> dual heads: `gain_mask` `[1, 64]` (`Sigmoid`) and `vad_prob` `[1, 1]` (`Sigmoid`), initialized with calibrated speech-formant passband / fan-hum & key-click stopband weights.
  2. `apps/web/public/models/moments-highlight-crnn.onnx`: Input `features` `[1, 12, 16]` (`FLOAT`, 12 channels [8 mel-audio + 4 HUD ROI luminance/delta] over 16 frames) -> `Conv` (`kernel=3`) -> `Relu` -> `ReduceMean` / temporal pooling -> `MatMul` + `Add` + `Softmax` -> `probs` `[1, 4]` (`ambient`, `voice_callout`, `combat_burst`, `victory_flash`).
  Also copy `node_modules/onnxruntime-web/dist/ort-wasm*.{wasm,mjs}` into `apps/web/public/onnx/`.

- [ ] **Step 2: Update CSP headers & `apps/web/vite.config.ts`**
  In `config/security-headers.mjs`, `apps/web/public/_headers`, and `apps/lab/public/_headers`, set `script-src 'self' 'wasm-unsafe-eval'` (dev keeps `'unsafe-inline'`) and add `media-src 'self' blob: data:`. In `apps/web/vite.config.ts`, keep `workbox.globPatterns` excluding `.onnx` and `.wasm` (use `workbox.globIgnores: ["**/onnx/**", "**/models/**"]` and `workbox.runtimeCaching` `CacheFirst` for `/\/(onnx|models)\//`) so precache stays lean.

- [ ] **Step 3: Write failing test `packages/media-ai/src/__tests__/onnx-sonar-and-moments.test.ts` and implement `@webgg/media-ai`**
  In Vitest (Node runtime), pass raw `fs.readFileSync` `Uint8Array` buffers of `clearcast-denoiser.onnx` and `moments-highlight-crnn.onnx` directly to `runClearCastDenoiserFrame` and `runMomentsHighlightCrnn` via real `onnxruntime-web` WASM session! Assert `gainMask64.length === 64` with values in `(0, 1)`, `probabilities` sum to `~1.0` (`±1e-4`), speech-like input yields higher `vadProbability` than low-freq hum, combat burst input predicts `"combat_burst"`, and `RollingReplayBuffer.exportLastSeconds(30)` retains strictly the trailing `<= 30s` chunks.

- [ ] **Step 4: Run `@webgg/media-ai` tests and typecheck**
  Run: `pnpm --filter @webgg/media-ai test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/media-ai typecheck`
  Expected: PASS with real `onnxruntime-web` execution.

---

### Task 5: `@webgg/ui` — Sonar Studio, PrismSync 2D & Reactive RGB Studio, QuickSet Loadouts Bar & 401-PID Universal Explorer

**Files:**
- Create: `packages/ui/src/studios/SonarStudioView.tsx`
- Create: `packages/ui/src/studios/PrismSyncStudioView.tsx`
- Create: `packages/ui/src/studios/UniversalDeviceExplorerCard.tsx`
- Modify: `packages/ui/src/chrome/ChromeViews.tsx`
- Modify: `packages/ui/src/chrome/SettingsWorkspace.tsx`
- Modify: `packages/ui/src/index.ts`
- Test: `packages/ui/src/__tests__/sonar-prism-quickset-ui.test.tsx`

**Interfaces:**
- Consumes: Task 1–4 exports from `@webgg/core`, `@webgg/effects`, `@webgg/media-ai`
- Produces:
  - Updated `CockpitNavSection`: `"overview" | "devices" | "prism" | "sonar" | "moments" | "aimTools" | "controllerPreview" | "settings"`
  - `SonarStudioView` (`props`: `locale`, `connectedAudioDevices: readonly { logicalId: string; displayName: string; family: "headset-nova-pro" | "audio-arena-9"; currentBands10Db: readonly number[] }[]`, `onApplyToHardwareDac: (logicalId: string, bands10Db: readonly number[], presetName: string) => void`)
  - `PrismSyncStudioView` (`props`: `locale`, `devices`, `activeTemplateId`, `placements`, `streamingPolicy`, `streamingActive`, `onSelectTemplate`, `onUpdatePlacements`, `onPushSpatialRgbFrame`, `onChangeStreamingPolicy`, `onToggleStreaming`)
  - Upgraded `ScenePresetsBar` supporting both built-in `SCENE_PRESETS` (`FPS Rekabetçi`, `Üretkenlik`, `Sessiz Gece` with `data-active`) and custom `QuickSetLoadoutRecord` creation, application, deletion, and JSON import/export
  - `UniversalDeviceExplorerCard` integrated into `SettingsWorkspace` (searchable/filterable across all `401` PIDs & `296` GG capability templates) and read-only badge support in `BentoOverviewGrid`

- [ ] **Step 1: Query `modern-web-guidance` for accessible tabs/dialogs/sliders/tables before authoring UI**
  Run `npx.cmd -y modern-web-guidance@latest search "accessible data table"` and `search "modal dialog"` to confirm modern HTML/ARIA patterns, honoring `DESIGN.md` (`NO Left Sidebar`, `#FF5100` active underline, Liquid Glass surfaces, Tailwind v4 + React Aria).

- [ ] **Step 2: Write failing UI + `axe-core` test `packages/ui/src/__tests__/sonar-prism-quickset-ui.test.tsx`**
  Assert: `SonarStudioView` loads 831 presets, filters by `"Counter-Strike"` / `"Valorant"`, renders accessible SVG Bode plot, invokes `onApplyToHardwareDac` with 10 clamped dB bands when clicked, and runs ClearCast ONNX AI status test; `PrismSyncStudioView` renders 2D desk placements & 12 templates; `ScenePresetsBar` keeps `FPS Rekabetçi` `data-active` working while adding custom QuickSet loadout creation; `UniversalDeviceExplorerCard` searches `401` PIDs; `axe.run()` reports `0` violations in both `tr` and `en`.

- [ ] **Step 3: Implement `SonarStudioView.tsx`, `PrismSyncStudioView.tsx`, `UniversalDeviceExplorerCard.tsx`, and update `ChromeViews.tsx`, `SettingsWorkspace.tsx`, `packages/ui/src/index.ts`**

- [ ] **Step 4: Run `@webgg/ui` tests and typecheck**
  Run: `pnpm --filter @webgg/ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/ui typecheck`
  Expected: PASS (`0` `axe-core` violations).

---

### Task 6: `@webgg/ui` — Enhanced OLED Studio (Unifont TR + GIF89a + Widgets), Aim Tools 3D Arena & `4000 Hz` Sensor Lab, and Moments & ONNX Highlight Studio

**Files:**
- Create: `packages/ui/src/studios/AimAndSensorStudioView.tsx`
- Create: `packages/ui/src/studios/MomentsStudioView.tsx`
- Create: `packages/ui/src/hardware/OledAdvancedStudioControls.tsx`
- Modify: `packages/ui/src/hardware/ApexOledTab.tsx`
- Modify: `packages/ui/src/hardware/NovaProControlPanel.tsx`
- Modify: `packages/ui/src/chrome/ChromeViews.tsx`
- Modify: `packages/ui/src/index.ts`
- Test: `packages/ui/src/__tests__/aim-moments-oled-ui.test.tsx`

**Interfaces:**
- Produces:
  - `OledAdvancedStudioControls` (`target: "128x40" | "128x64"`, Unifont Turkish/Unicode text stamper, `.gif` multi-frame uploader & playback controller, Pomodoro/WPM/Audio-Spectrum/QuickSet-Badge widgets) embedded in both `ApexOledTab` and `NovaProControlPanel` Base Station OLED tab
  - `AimAndSensorStudioView` (`props`: `locale`, `connectedMice: readonly { logicalId: string; displayName: string; maxDpi: number; currentDpi: number }[]`, `onApplyDpiToMouse: (logicalId: string, dpi: number) => void` — renders 66-game `cm/360°` converter + 1-click Apply DPI to Mouse, PointerLock 3D/Canvas Aim Arena [`Gridshot`, `Tracking`, `Flick`, `Reflex`], `4000 Hz` `getCoalescedEvents()` Polling/Jitter/Angle-Snap/Double-Click Sensor Lab, AND `<DualSenseGyroAimArena locale={locale} />` preserving `data-testid="dualsense-gyro-aim-arena"`)
  - `MomentsStudioView` (`props`: `locale` — `getDisplayMedia` + synthetic HUD/audio demo stream generator so replay buffer, `moments-highlight-crnn.onnx` neural inference, timeline highlight markers, and In/Out video trimmer work both live and in automated E2E tests)

- [ ] **Step 1: Write failing UI + `axe-core` test `packages/ui/src/__tests__/aim-moments-oled-ui.test.tsx`**
  Assert: `ApexOledTab` stamps Unifont Turkish text `"ĞÜŞİÖÇ ğüşiöç"` and loads a multi-frame GIF89a; `AimAndSensorStudioView` converts sensitivity across 66 games, triggers `onApplyDpiToMouse`, runs PointerLock/canvas target arena & polling analyzer, and renders `data-testid="dualsense-gyro-aim-arena"`; `MomentsStudioView` runs synthetic/live capture into Replay Buffer, marks ONNX CRNN highlight events, and trims a clip; `axe.run()` reports `0` violations.

- [ ] **Step 2: Implement `OledAdvancedStudioControls.tsx`, `AimAndSensorStudioView.tsx`, `MomentsStudioView.tsx`, and wire into `ApexOledTab.tsx`, `NovaProControlPanel.tsx`, `ChromeViews.tsx`, `packages/ui/src/index.ts`**

- [ ] **Step 3: Run `@webgg/ui` tests and typecheck**
  Run: `pnpm --filter @webgg/ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm --filter @webgg/ui typecheck`
  Expected: PASS.

---

### Task 7: `@webgg/web` Lazy Studio Integration, Playwright E2E Expansion & Full Production Quality Gates (`Lighthouse >= 90`)

**Files:**
- Modify: `apps/web/package.json`
- Modify: `apps/web/src/store/web-store.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `e2e/web-app.spec.ts`
- Create: `docs/14-GG-TO-WEBGG-FEATURE-FEASIBILITY-MATRIX.md`

**Interfaces:**
- Wires `SonarStudioView`, `PrismSyncStudioView`, `AimAndSensorStudioView`, and `MomentsStudioView` via `React.lazy` + `<Suspense>` in `apps/web/src/App.tsx` and connects `web-store.ts` actions:
  - `applySonarEqToDac(logicalId, bands10Db)` -> dispatches `NovaProDriver.setCustomEq` / `Arena9Driver.setCustomEq` (`0x06 0x33` + `0x06 0x2E`) via `ChannelGate` (zero Flash `0x09` auto-commit)
  - `applyAimDpiToMouse(logicalId, dpi)` -> updates active stage in `Aerox3Gen2Driver` / `Aerox5Driver` (`0x2D`/`0x6D`, respecting `firstWriteConfirmed` guard on write-only mice, zero Flash `0x51` auto-commit)
  - `pushPrismSpatialFrame(...)` -> updates connected keyboard/mouse/QcK/Arena9 live RGB respecting `StreamingPolicyMode`
  - `saveCustomQuickSetLoadout` / `applyQuickSetLoadout` / `deleteCustomQuickSetLoadout` / `importQuickSetJson` / `exportQuickSetJson`
  - Universal `0x1038` read-only recognition via `resolveUniversalSteelSeriesPid` when an unsupported SteelSeries PID is granted

- [ ] **Step 1: Wire `@webgg/media-ai` and lazy studios in `apps/web/package.json`, `web-store.ts`, and `App.tsx`, plus save `docs/14-GG-TO-WEBGG-FEATURE-FEASIBILITY-MATRIX.md`**

- [ ] **Step 2: Expand `e2e/web-app.spec.ts` with comprehensive Chromium E2E tests for all new studios**
  Verify in headless Chromium (`/?preview=ui` and mocked WebHID transports):
  1. `QuickSet` custom loadout creation + existing `FPS Rekabetçi` `data-active="true"` & zero silent Flash ops.
  2. `PrismSync` top tab -> 2D desk canvas + template switch + reactive demo frame with zero errors.
  3. `Sonar` top tab -> search 831 Game EQ (`Counter-Strike 2` / `Valorant`) -> 1-click push to `Arctis Nova Pro` (`0x06 0x33` verified on mock transport) + ONNX `clearcast-denoiser.onnx` WebAssembly execution with **`0` CSP violations**.
  4. `Aim Tools` top tab -> 66-game converter -> 1-click DPI push to `Aerox 3 Gen 2` + Aim Arena + 4000 Hz Sensor Lab + `dualsense-gyro-aim-arena` visible.
  5. `Moments` top tab -> synthetic stream Replay Buffer + `moments-highlight-crnn.onnx` highlight detection + clip trim with **`0` CSP violations**.
  6. `Apex Pro` OLED tab -> Unifont Turkish `"ĞÜŞİÖÇ"` stamp & GIF89a animation + `Settings` 401-PID Universal Explorer search.

- [ ] **Step 3: Execute ALL mandatory `webgg-quality-gates` commands in Windows PowerShell 5.1**
  Run sequentially and verify exit code `0` on every single gate:
  1. `pnpm lint` (`biome check .`)
  2. `pnpm typecheck` (`turbo run typecheck`)
  3. `pnpm test` (`turbo run test`)
  4. `pnpm build` (`turbo run build` + `pnpm build:storybook`)
  5. `pnpm test:e2e` (`playwright test` — 100% green, `0` CSP violations)
  6. `pnpm audit:lighthouse` (`Performance >= 90` and `Accessibility >= 90`)
  7. `pnpm security:licenses` & `pnpm security:secrets`
