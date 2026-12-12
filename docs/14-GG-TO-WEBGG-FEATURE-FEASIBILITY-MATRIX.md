# SteelSeries GG v125.0.0 -> `webGG` Feature Feasibility Matrix

**Date:** 2026-12-12  
**Scope:** Static REA `7.0.0` audit of SteelSeries GG `v125.0.0` mapped against the pure-browser, zero-daemon `@webgg/*` WebHID + WebAudio + WebAssembly PWA implementation.  
**Source Spec:** [2026-12-12-webgg-gg-feature-parity-design.md](file:///C:/Users/ovurr/Desktop/webGG/docs/superpowers/specs/2026-12-12-webgg-gg-feature-parity-design.md)

---

## Architecture Summary

`webGG` runs 100% locally inside standard Chromium browsers without any background OS daemon, kernel driver, external CDN dependency, or telemetry (`connect-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `media-src 'self' blob: data:`). Heavy catalogs (`831` EQ presets, `401` USB PIDs, `Unifont 15.1.04`, `onnxruntime-web` WASM + `.onnx` weights) and full studios are lazy-loaded via `React.lazy`, dynamic `import()`, and Workbox `runtimeCaching` (`CacheFirst`).

---

## 4-Category Feasibility Matrix

### Category 1 — Pure WebHID Direct Hardware Control (`@webgg/drivers`, `@webgg/core`, `@webgg/web`)

| GG Subsystem | Desktop GG Mechanism | `webGG` Implementation | Package / UI Location |
| :--- | :--- | :--- | :--- |
| **Engine Hardware Tuning (6 SteelSeries + Sony DualSense)** | `SteelSeriesEngine.exe` + `SSEdevice.dll` (`0xFFC0`/`0xFFC1`/`0xFF00`) | Verified `WebHidTransport` + `ChannelGate` + `SafetyFirewall`: `Apex Pro Gen 3`, `Aerox 3 Gen 2`, `Aerox 5`, `Arctis Nova Pro`, `Arena 9`, `QcK Prism`, `DualSense / Edge` | `packages/drivers/src/*`, `Devices` tab |
| **Universal 401-PID / 296-Template Recognition** | `engine/db/database.db` (`401` `physical_devices`, `351` `devices`) & `296` `app.asar` templates | `resolveUniversalSteelSeriesPid` + `UniversalDeviceExplorerCard`: recognizes any `0x1038` device as strictly read-only metadata (`SafetyFirewall` locks writes) | `packages/core/src/catalog/gg-universal-devices.ts`, `Settings -> Device Catalog` |
| **Sonar & Engine 831-Preset Hardware DAC EQ** | `sonar/db/database.db` (`408` configs, VAD 4/5 JSON5 normalized) + `engine` (`423` presets) | `fitBiquadPresetTo10BandDac` (20 Hz..20 kHz cascade -> `[-10, +10] dB`, `0.5 dB` step) -> 1-click RAM DAC push (`0x06 0x33` + `0x06 0x2E`, zero `0x09` Flash) on Nova Pro & Arena 9 | `packages/core/src/audio/*`, `apps/web/src/store/web-store.ts` (`applySonarEqToDac`), `Sonar` tab |
| **QuickSet / Game Loadouts (`GGEZ_LOADOUTS`)** | `ggez.db` (`loadouts`) + `66` `known_game_integration_games` | Preserves built-in `FPS Rekabetçi` / `Üretkenlik` / `Sessiz Gece` + custom IndexedDB v3 `quicksetLoadouts` CRUD, JSON import/export, and volatile RAM/DAC apply (`applyQuickSetLoadout`) | `packages/core/src/loadouts/quickset.ts`, `packages/core/src/storage/*`, `Overview` top bar |

### Category 2 — Modern Web API & Same-Origin ONNX WASM Adaptations (`@webgg/effects`, `@webgg/media-ai`, `@webgg/ui`)

| GG Subsystem | Desktop GG Mechanism | `webGG` Browser Adaptation | Package / UI Location |
| :--- | :--- | :--- | :--- |
| **Sonar Live Audio DSP & ClearCast AI (NPU-Only)** | `Sonar.APO.dll` + `DnnProcessor.dll` (`onnxruntime`) | Pure-browser **Sonar Virtual Audio Bus**: `WebAudioSonarEngine` (`getDisplayMedia` system/tab audio capture -> 10-band `BiquadFilterNode`, bass/treble/clarity, `DynamicsCompressorNode`, HRTF pan, `setSinkId` output routing, 5s A/B mic bench) + **strict WebNN hardware NPU-only** `clearcast-denoiser.onnx` (`deviceType: "npu"`, zero CPU/GPU fallback when NPU is absent) | `packages/media-ai/src/audio/webaudio-sonar-engine.ts`, `packages/media-ai/src/onnx/ort-session.ts`, `Sonar` tab |
| **PrismSync V2 Multi-Device & Reactive RGB** | `SteelSeriesPrism.exe` (`27` presets) + `107` templates + `dxgi-lib` + `audio-sample-lib` | 2D Virtual Desk Canvas (`DeviceDeskPlacement`), `12` spatial templates, `getDisplayMedia` `32x18` Ambilight, `WebAudio AnalyserNode` FFT (`StreamingPolicyMode` & `ChannelGate` guarded) | `packages/effects/src/rgb/prism-spatial.ts`, `packages/ui/src/studios/PrismSyncStudioView.tsx`, `PrismSync` tab |
| **Advanced OLED Studio (`128x40` & `128x64`)** | `unifont_all-15.1.04.hex.gz` + `screen-editor` GIF/text | GNU Unifont `15.1.04` (`SIL OFL v1.1`) Turkish/Unicode `8x16`/`16x16` renderer (`ğüşiöçĞÜŞİÖÇ`), pure-TS GIF87a/89a LZW + Floyd-Steinberg dither player, Pomodoro/WPM/Spectrum/QuickSet widgets | `packages/effects/src/oled/*`, `packages/ui/src/hardware/OledAdvancedStudioControls.tsx`, `Apex Pro` & `Nova Pro` OLED tabs |
| **Aim Trainer & 4000 Hz Sensor Lab** | `threeDAT` (`React + Three.js`) + `AccelerationGraph` | `66`-game `cm/360°` & `eDPI` converter + 1-click volatile CPI write (`applyAimDpiToMouse`), `requestPointerLock({ unadjustedMovement: true })` Arena (`Gridshot`, `Tracking`, `Flick`, `Reflex`), `getCoalescedEvents()` `125..4000 Hz` jitter/angle-snap/double-click lab, plus `DualSenseGyroAimArena` | `packages/ui/src/studios/AimAndSensorStudioView.tsx`, `Aim Tools` tab |
| **Moments & CVGameSense Highlight AI (NPU-Only)** | `SteelSeriesMoments.exe` + `CaptureSvc` + PyTorch CRNN `.dynres` ONNX | `getDisplayMedia` + automatic window-title game detection (`detectGameFromWindowTitle` across 20 games) + optional mic, `RollingReplayBuffer` (`15/30/60s` WebM), lightweight Canvas ROI/RMS peak markers + **strict WebNN hardware NPU-only** `moments-highlight-crnn.onnx` scoring (zero CPU/GPU fallback), in-browser captureStream/EBML trimmer | `packages/media-ai/src/moments/moments-engine.ts`, `packages/ui/src/studios/MomentsStudioView.tsx`, `Moments` tab |

### Category 3 — Permanently Pure-Browser Boundary (Zero External Apps / Zero Daemons)

`webGG` is strictly a **100% in-browser application** with no external companion daemon, driver installer, or third-party virtual cable required or planned. Capabilities blocked by the browser security sandbox remain intentionally outside scope:
1. Unprompted OS-wide foreground process hooking (`GetForegroundWindow()` / `cs2.exe`) — replaced in-browser by explicit `getDisplayMedia()` window-title game recognition (`detectGameFromWindowTitle`) and manual/hotkey QuickSet profile switching.
2. OS-level virtual audio driver (`SteelSeries-Sonar-VAD.sys`) and per-process OS mixer interception — replaced in-browser by Sonar Virtual Audio Bus (`getDisplayMedia` system/tab audio + mic -> WebAudio DSP -> `setSinkId` output routing + WebHID hardware DAC EQ).
3. Kernel/WMI hardware telemetry (CPU/GPU temperature, VRAM, fan RPM) and unprompted DirectX fullscreen hooking (`pydxgicap`).
4. Loopback `127.0.0.1:63476` GameSense HTTP server and Windows SMTC (`NowPlaying.exe`) native service hooks.

### Category 4 — Permanently Out of Scope (Anti-Brick & Kernel Safety Boundary)

Enforced permanently by `SafetyFirewall` (`packages/core/src/safety/safety-firewall.ts`):
1. **Bootloader & Firmware Writes:** `9` bootloader PIDs (`0x12E1`, `0x150E`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x1891`, `0x1893`, `0x1A06`) and all `.edevice` / `EFORMAT.INI` ISP flashing are blocked (`BOOTLOADER_PID_BLOCKED`).
2. **Factory Reset & Nova Pro Sonar Hijack:** Reset opcodes (`0x91`/`0xD1`, `0x41`/`0x01`) and Nova Pro Sonar hijack commands (`0x8D 0x01`, `0x49 0x01`) are permanently blocked (`FORBIDDEN_OPCODE`, `SONAR_HIJACK_BLOCKED`).
3. **Kernel Audio / HID Filter Drivers:** `.sys` virtual audio devices (`SteelSeries-Sonar-VAD.sys`, `sshid.sys`) and system-wide `audiodg.exe` COM APOs cannot be installed from a browser.
4. **Apex `Schema 19` `0x71` Macro Binary Container:** `offset 1398..10997` remains read-only/preserved so existing desktop macros are never corrupted.
5. **Cloud Accounts, Giveaways & Telemetry:** Zero user accounts, zero analytics (`Segment`/`Sentry`), zero external network requests (`connect-src 'self'`).
