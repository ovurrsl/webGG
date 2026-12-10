# 09 — Heavy 3D Hardware Studio Specification

**Status:** Stage 1 Architecture & Clean-Room Specification  
**Target Packages:** `packages/ui`, `packages/core`, `packages/transport`, `packages/drivers`, `apps/web`  
**Authoritative Skill:** `.agents/skills/webgg-3d-studio/SKILL.md`  
**Related Specs:** [03-PROTOCOL-BYTE-SPEC.md](./03-PROTOCOL-BYTE-SPEC.md), [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](./04-THREAT-MODEL-AND-TRANSPORT-SPEC.md), [08-UI-UX-DESIGN-SYSTEM.md](./08-UI-UX-DESIGN-SYSTEM.md)

---

## 1. Clean-Room 3D Architecture & Strict CSP Compliance

`webGG` renders an interactive, zero-network, hardware-synchronized 3D studio directly inside Chromium without background services, external CDNs, or inline styles.

### 1.1 Dependency & Supply-Chain Boundary
- **Approved Engine (`MIT`):** `three@^0.187.0` in `@webgg/ui` `dependencies` and matching `@types/three` in `devDependencies`.
- **Approved `three/addons/*` Modules:**
  - `EffectComposer`, `RenderPass`, `SAOPass`, `UnrealBloomPass`, `OutputPass`
  - `RoomEnvironment` (procedural IBL via `PMREMGenerator`)
  - `RoundedBoxGeometry` (beveled keycaps, chassis plates, earcup shells, base station)
  - `GLTFLoader` (optional same-origin `/models/<family>.glb` mesh overrides)
- **Prohibited Libraries:**
  - `postprocessing` / `@react-three/postprocessing` — banned (`Zlib` license outside the 5-license prod allowlist: `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`).
  - `@react-three/drei` — banned (pulls remote HDRI / Troika font assets incompatible with `connect-src 'self'` / `'none'`).
  - `@react-three/fiber` — banned (writes inline `style=` attributes and obscures deterministic WebGL teardown).
  - `three/addons/controls/OrbitControls.js` — banned (mutates `domElement.style.touchAction = 'none'`, violating strict `style-src 'self'`).

### 1.2 Zero-Inline-Style Canvas & `StudioOrbitController`
- **No `style=` Mutation:** Every `WebGLRenderer` resize call MUST pass `updateStyle = false`:
  ```ts
  renderer.setPixelRatio(effectiveDpr);
  renderer.setSize(width, height, false);
  ```
- **CSS Sizing & Pointer Discipline:** Canvas dimensions (`width: 100%; height: 100%; display: block; touch-action: none;`) live exclusively in `.webgg-3d-canvas` inside `packages/ui/src/styles/webgg-theme.css`.
- **Custom `StudioOrbitController`:**
  - Handles spherical orbit (`azimuth`, `polar`, `distance`, `target`) via pointer events (`setPointerCapture`), damped interpolation, wheel zoom, and keyboard shortcuts (`Arrow` keys, `+`/`-`, `0` reset).
  - Animates smooth transitions between 4 canonical camera presets:
    1. `overview` — **Studio Overview** (`Genel Stüdyo`)
    2. `xray` — **X-Ray Switch Cutaway** (`X-Ray Switch Kesiti`)
    3. `oled` — **OLED Macro** (`OLED Makro`)
    4. `underside` — **RGB & Underside Sensor** (`RGB & Alt Sensör`)

### 1.3 Offline Procedural Environment & Textures
- **IBL Lighting:** Built locally via `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)` — zero `.hdr`/`.exr` network requests.
- **Offscreen `<canvas>` Textures:** Honeycomb shell perforations, PBT keycap sub-legends, TrueMove Air underside sensor badge, micro-woven cloth bump/roughness, and live 128×40 OLED displays are synthesized deterministically into `THREE.CanvasTexture`.
- **Same-Origin `.glb` Override Pipeline:** `GLTFLoader` optionally fetches `/models/<family>.glb` from `self` origin. `apps/web/vite.config.ts` includes `glb` in `VitePWA` `workbox.globPatterns` (`**/*.{js,css,html,svg,webmanifest,glb}`) so overrides work offline. If no `.glb` exists (404 or absent), the studio cleanly uses the procedural PBR assembly with zero console/UX breakage.

### 1.4 Lifecycle Gating & Full GPU Disposal
- **Visibility & Motion Pause:**
  - `document.visibilitychange` (`document.hidden === true`) immediately cancels/pauses the `requestAnimationFrame` loop.
  - `contentvisibilityautostatechange` (`event.skipped === true`) pauses rendering when the studio section is scrolled/occluded offscreen.
  - `window.matchMedia('(prefers-reduced-motion: reduce)')` stops ambient turntable/breathing motion and switches rendering to on-demand `invalidate()`.
- **Deterministic GPU `dispose()`:**
  - Unmounting the studio or switching devices traverses the scene graph and disposes every `BufferGeometry`, `Material`, `Texture` (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap`), `PMREMGenerator`, `WebGLRenderTarget`, `EffectComposer` pass targets, and `WebGLRenderer`.

---

## 2. Three Quality Tiers & Studio Views

### 2.1 Quality Tiers (`ultra` | `balanced` | `eco`)

| Tier | DPR Cap | Shadows & Lights | Post-Processing Pipeline | Scheduling Model |
| :--- | :---: | :--- | :--- | :--- |
| **`ultra`** | `2.0` | `RoomEnvironment` PMREM + soft `PCFSoftShadowMap` (`2048×2048`) + rim light | `EffectComposer`: `RenderPass` → `SAOPass` → `UnrealBloomPass` → `OutputPass` (`ACESFilmicToneMapping`) | Continuous gated RAF |
| **`balanced`** *(default)* | `1.5` | `RoomEnvironment` PMREM + directional shadow (`1024×1024`) | `EffectComposer`: `RenderPass` → `UnrealBloomPass` (subtle RGB LED glow) → `OutputPass` | Continuous gated RAF |
| **`eco`** | `1.0` | `RoomEnvironment` PMREM + key/fill lights (shadows disabled) | Direct `renderer.render(scene, camera)` (no `EffectComposer`) | **On-demand `invalidate()` only** (renders on orbit, resize, preset change, or HID telemetry update) |

### 2.2 Desk 3D vs. Bento Studio Views
- Users can toggle between **Desk 3D** (`viewDesk3d`) — showing connected/permitted SteelSeries peripherals arranged in a cohesive desk composition or focused studio stage — and **Bento** (`viewBento`) grid cards, preserving Dual-Glow Glassmorphism (`Saf Stil B`) and instant focus transitions.

---

## 3. Six-Device 3D PBR, X-Ray & Override Specifications

Every device registered in `DEVICE_CATALOG` (`packages/core/src/registry/device-catalog.ts`) has a dedicated clean-room 3D assembly:

| Family ID | Display Name | PIDs (`0x1038`) | Procedural PBR & Interactive Elements | X-Ray Cutaway Spec (`xray` preset) | Local `.glb` Override |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`keyboard-apex-pro-gen3`** | Apex Pro TKL Wireless Gen 3 (ISO UK) | `0x1644` *(2.4 GHz)*, `0x1646` *(USB-C)* | Brushed dark anodized aluminum top plate (`metalness 0.85, roughness 0.28`), 88-key ISO UK layout (`ISO_UK_TKL_88_KEYS` including `idx40=0x32`, `idx41=0x28` big ISO Enter, `idx43=0x64`), per-key emissive RGB underglow, clickable key selection synced to actuation inspector, live **128×40 OLED `CanvasTexture`** (`640 B` 5-page LSB-first bitmap). | Translucent top frame & keycap shell exposing the **OmniPoint 3.0 Hall-Effect adjustable magnetic switch** (stem travel `0.1–4.0 mm` bound live to selected key actuation depth, magnet core, Hall sensor PCB). | `/models/keyboard-apex-pro-gen3.glb` |
| **`mouse-aerox3-gen2`** | Aerox 3 Wireless Gen 2 | `0x1890` *(2.4 GHz)*, `0x1892` *(USB-C)* | Perforated `68g` honeycomb top shell (procedural alpha/normal `CanvasTexture`), matte internal diffuser, 3-zone RGB strip, PTFE skates, underside **TrueMove Air** optical lens & DPI indicator (`underside` preset), 6 clickable buttons + scroll wheel. | Translucent outer shell revealing internal PCB, **Golden Micro IP54 switches**, battery pouch (color/fill bound to live `0xD2`/`0x92` + `0xFFC1` state), and optical sensor optics. | `/models/mouse-aerox3-gen2.glb` |
| **`mouse-aerox5-wireless`** | Aerox 5 Wireless | `0x1852` *(2.4 GHz)*, `0x1854` *(USB-C)* | Multi-genre perforated honeycomb body, 9+2 side/top button cluster (including silver thumb sniper/flick paddle), 3-zone RGB underglow, PTFE skates, underside TrueMove Air sensor. | Translucent shell exposing the 9-button side microswitch array, primary L/R switches, and battery cell. | `/models/mouse-aerox5-wireless.glb` |
| **`headset-nova-pro`** | Arctis Nova Pro Wireless (PC/PS) | `0x12E0` *(Base Station)* | Dual-object studio rig: headset (gunmetal PVD spring-steel headband, matte earcups, magnetic outer speaker plates, ClearCast Gen 2 mic boom with mute LED) + **Wireless Base Station** (rotary volume wheel, capacitive touch pads, live **OLED `CanvasTexture`** showing dual battery bars, ANC/Transparent, sidetone, 10-band EQ). | Translucent earcup exposing 40mm Neodymium acoustic driver, swappable battery compartment, and ANC microphone capsule. | `/models/headset-nova-pro.glb` |
| **`audio-arena-9`** *(Wave 3 Read-Only)* | SteelSeries Arena 9 | `0x1A05` *(Base)*, `0x1A02` *(Wired)* | 5.1 desk surround layout (L/R front satellites, center channel, wireless rear speakers, 6.5" subwoofer, desktop OLED control pod + PrismSync rear glow). Rendered with **Wave 3 Read-Only 3D Preview** badge; writes remain blocked by `SafetyFirewall`. | Translucent satellite & control pod shell showing dual-driver acoustic chamber and rotary encoder. | `/models/audio-arena-9.glb` |
| **`mousemat-qck-prism`** *(Wave 3 Read-Only)* | SteelSeries QcK Prism Cloth XL | `0x150D` *(USB)* | Micro-woven cloth surface (`CanvasTexture` anisotropic bump/roughness), perimeter 2-zone fiber-optic RGB diffuser tube, top-left USB-A controller box. Rendered with **Wave 3 Read-Only 3D Preview** badge (`SafetyFirewall` write-locked). | Translucent controller housing exposing dual-zone LED emitter optics coupled to the edge light pipe. | `/models/mousemat-qck-prism.glb` |

---

## 4. Dual-Connection & Hardware Resilience Hardening

Real-world multi-peripheral Windows testing revealed four key edge cases addressed across Stage 1:

1. **Single-Picker Companion Channels (`requestSteelSeriesDevice`):**
   - When `channel === "control"`, `requestSteelSeriesDevice(channel, productId?, options?)` includes companion vendor filters (`usagePage: 0xFFC0, usage: 0x0001`, `usagePage: 0xFFC1, usage: 0x0001`, `usagePage: 0xFF00`) by default (`includeCompanionChannels = true`), attaching `productId` to each filter when supplied.
   - A single Chrome WebHID permission prompt therefore authorizes control (`0xFFC0`), hardware async push events (`0xFFC1`: `0x12` battery, `0x2E` DPI stage, `0x2F` polling, `0x3C` wireless link), and Nova sync (`0xFF00`) simultaneously.
2. **Aerox 3 Gen 2 `readFirmware()` Sleep-NACK Guard:**
   - When `wireless === true`, `Aerox3Gen2Driver.readFirmware()` checks `isWirelessSleepNackFrame(frame, expectedId)` and immediately throws `DeviceSleepError(this.family, ...)` rather than stalling for the full `1500 ms` timeout when the dongle is idle or the mouse is on USB-C.
3. **1-Click Sibling Pairing Pills (`+ USB-C` / `+ 2.4 GHz`):**
   - When a dual-PID device (`0x1890`/`0x1892`, `0x1644`/`0x1646`, `0x1852`/`0x1854`, `0x1A05`/`0x1A02`) is connected in only one mode, the UI surfaces an inline `+ USB-C` or `+ 2.4 GHz` pill pre-filtered to `resolveSiblingModePid(pid).siblingPid` with accessible `aria-label` attributes so Topology 3 (simultaneous wired + wireless) can be paired in one click.
   - Switching from `"wired"` to `"wireless"` on devices with `hasReceiverCacheWarning: true` (`keyboard-apex-pro-gen3`) displays the receiver cache notice and re-reads from the active transport.
4. **Windows USB 2.0 Hub / xHCI `Code 10 (0xC000009A)` Multi-Dongle Troubleshoot Hint:**
   - Plugging a high-bandwidth mouse USB-C cable into an already busy USB 2.0 hub alongside multiple 2.4 GHz receivers can cause the mouse to drop 2.4 GHz radio while Windows fails wired enumeration with `Code 10 (0xC000009A)` (insufficient USB controller/hub resources).
   - Both TR and EN i18n help surfaces recommend moving the cable or dongle to a direct motherboard USB 3.x / Type-C port or unplugging an idle dongle.

---

## 5. Clean-Room Neutral Apple Crystal Liquid Glass Surface Engine

- **Zero External Packages & Strict CSP Compliance:**
  - `packages/ui/src/primitives/LiquidGlassDefs.tsx` synthesizes deterministic, uncompressed RGBA PNG rounded-rect SDF meniscus displacement maps (`HUD_LENS_DATA_URI` & `DOCK_LENS_DATA_URI`) purely in TypeScript memory without calling `<canvas>` (so headless tests with `getContext() === null` pass) and without emitting any `style=` attribute (`img-src 'self' data: blob:` + `style-src 'self'`).
  - `WebGGStage` mounts `<LiquidGlassDefs />` (styled via `.webgg-liquid-svg-defs` in `packages/ui/src/styles/webgg-theme.css`) so `#webgg-liquid-refract-hud` and `#webgg-liquid-refract-dock` are always present across `apps/web`, `apps/lab`, and Storybook.
- **Neutral Optical Refraction & Double-Bevel Crystal Surfaces:**
  - **3D HUD & Dock (`.webgg-3d-hud-top`, `.webgg-3d-hud-bottom`, `.webgg-3d-dock`):** Apply Chromium hardware-accelerated `backdrop-filter: url(#webgg-liquid-refract-*) blur(...) saturate(155%)` with pure geometric SDF edge refraction (~18px equivalent outer bezel meniscus bend, zero RGB chromatic split, zero center distortion) and neutral white/silver double-bevel specular rim lighting.
  - **`GlassCard` Panels & Headers (`.webgg-glass-card`):** Apply permanent neutral Apple-crystal frosted glass (`backdrop-filter: blur(18px) saturate(150%)`, `--in-oklab` interpolated top surface sheen, and double-bevel `inset` crystal rim highlights) with zero accent-color tinting.
- **Automatic `Eko` & Reduced-Motion GPU Protection:**
  - When `data-quality="eco"`, `data-motion="reduced"`, or `@media (prefers-reduced-motion: reduce)` is active, SVG `url(#webgg-liquid-refract-*)` displacement automatically falls back to lightweight `backdrop-filter: blur(8px)` on 3D HUD/Dock elements and `blur(10px)` on `.webgg-glass-card` while preserving crisp CSS crystal bevel borders at zero shader overhead.
