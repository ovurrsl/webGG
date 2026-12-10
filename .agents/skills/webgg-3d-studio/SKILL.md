---
name: webgg-3d-studio
description: Heavy 3D Hardware Studio rules for webGG using pure Three.js (three@^0.187.0), strict zero-inline-style CSP compliance, custom StudioOrbitController, procedural RoomEnvironment PMREM, 3 quality tiers (ultra/balanced/eco), lifecycle & RAF gating, full GPU disposal, and 6-device SteelSeries PBR + X-Ray + local .glb override specs.
---

# webGG Heavy 3D Hardware Studio Skill

Use this skill for all 3D hardware studio, WebGL PBR rendering, camera/orbit interaction, X-Ray switch cutaway, and `.glb` override work in `packages/ui` and `apps/web`. Always pair with `.agents/skills/webgg-quality-gates/SKILL.md` and `.agents/skills/webgg-hid-protocol/SKILL.md`.

## 1. Allowed & Prohibited 3D Packages (Supply-Chain + CSP Gate)

- **Allowed Runtime Package:** `three@^0.187.0` (`MIT`) and `@types/three` (`devDependencies`, `MIT`), plus official `three/addons/*` modules:
  - Post-processing: `three/addons/postprocessing/EffectComposer.js`, `RenderPass.js`, `SAOPass.js`, `UnrealBloomPass.js`, `OutputPass.js`
  - Environment & Geometry: `three/addons/environments/RoomEnvironment.js`, `three/addons/geometries/RoundedBoxGeometry.js`
  - Loaders: `three/addons/loaders/GLTFLoader.js`
- **Hard-Banned Packages (NEVER install or import):**
  - `postprocessing` / `@react-three/postprocessing` — `Zlib` license violates the 5-license prod allowlist (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`).
  - `@react-three/drei` — injects external CDN HDRI / Troika font URLs that fail strict offline CSP (`connect-src 'self'`).
  - `@react-three/fiber` — mutates canvas inline styles (`style=...`) and bypasses deterministic Three.js lifecycle control.
  - `three/addons/controls/OrbitControls.js` — mutates `domElement.style.touchAction = 'none'` at runtime, violating strict zero-inline-style CSP (`style-src 'self'`).

## 2. Strict CSP, Zero Inline Styles & `StudioOrbitController`

- **Canvas Sizing (`renderer.setSize(width, height, false)`):**
  - ALWAYS pass `updateStyle = false` (`renderer.setSize(w, h, false)`) so Three.js NEVER writes `canvas.style.width` or `canvas.style.height`.
  - Apply layout and `touch-action: none` strictly via CSS class `.webgg-3d-canvas` in `packages/ui/src/styles/webgg-theme.css`.
- **Custom `StudioOrbitController`:**
  - Implement pointer drag (`pointerdown`/`pointermove`/`pointerup` with `setPointerCapture`), wheel zoom (`passive: false` with `preventDefault()`), keyboard orbit/zoom accessibility, spherical damping, and smooth camera preset interpolation without touching `element.style`.
  - Support camera presets:
    - `overview` (`Studio Overview` / `Genel Stüdyo`)
    - `xray` (`X-Ray Switch Cutaway` / `X-Ray Switch Kesiti`)
    - `oled` (`OLED Macro` / `OLED Makro`)
    - `underside` (`RGB & Underside Sensor` / `RGB & Alt Sensör`)
- **Zero External Assets:**
  - Production CSP sets `style-src 'self'`, `script-src 'self'`, `connect-src 'self'` (or `'none'`).
  - Environment lighting MUST use procedural `PMREMGenerator` + `RoomEnvironment` (no `.hdr`/`.exr` CDN downloads).
  - Surface textures (honeycomb perforations, PBT keycap legends, TrueMove Air underside sticker, cloth weave, OLED 128×40 canvas) MUST be generated via offscreen `<canvas>` `CanvasTexture` or loaded exclusively from same-origin `/models/*.glb`.
  - VitePWA `workbox.globPatterns` includes `glb` (`**/*.{js,css,html,svg,webmanifest,glb}`) for full offline operation.

## 3. Three Quality Tiers (`ultra`, `balanced`, `eco`)

| Tier | DPR Cap | Lighting & Shadow | Post-Processing (`EffectComposer`) | Render Loop |
| :--- | :---: | :--- | :--- | :--- |
| **`ultra`** | `Math.min(devicePixelRatio, 2)` | PMREM `RoomEnvironment` + directional soft shadow map (`2048`) + subtle key/rim lights | `RenderPass` → `SAOPass` → `UnrealBloomPass` → `OutputPass` (`ACESFilmicToneMapping`) | Continuous gated RAF |
| **`balanced`** *(default)* | `Math.min(devicePixelRatio, 1.5)` | PMREM `RoomEnvironment` + directional shadow (`1024`) | `RenderPass` → `UnrealBloomPass` (low threshold/strength for RGB LEDs) → `OutputPass` | Continuous gated RAF (or damped settle) |
| **`eco`** | `1` | PMREM `RoomEnvironment` + key/fill lights (shadows off) | Direct `renderer.render(scene, camera)` (no `EffectComposer`) | **On-demand `invalidate()` only** (renders on pointer/camera/telemetry/resize change) |

- Automatically support fallback to `eco` when WebGL context capabilities are constrained or when `prefers-reduced-motion: reduce` is active.

## 4. Lifecycle, Visibility Gating & GPU Disposal

- **Pause RAF Immediately When Inactive:**
  - Listen to `document` `visibilitychange` (`document.hidden === true` → pause loop).
  - Listen to `contentvisibilityautostatechange` on the host container (`event.skipped === true` → pause loop).
  - Listen to `window.matchMedia('(prefers-reduced-motion: reduce)')` → disable continuous idle turntable/breathing animation and render on-demand via `invalidate()`.
  - Cancel pending `requestAnimationFrame` IDs cleanly on unmount or view switch (`Bento` ↔ `Desk 3D` ↔ `Focus`).
- **Full GPU Resource `dispose()`:**
  - On unmount or device switch, traverse the entire `scene` and dispose every `BufferGeometry`, `Material` (and its texture maps: `map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap`), `PMREMGenerator` + `WebGLRenderTarget`, `EffectComposer` + passes/render targets, and call `renderer.dispose()` without leaking WebGL contexts.

## 5. Six-Device PBR, X-Ray Switch & Local `.glb` Override Specs

All 6 devices from `DEVICE_CATALOG` share a clean-room procedural baseline + optional local `/models/<family>.glb` override (`GLTFLoader` with graceful fallback to procedural mesh if no `.glb` is present):

1. **`keyboard-apex-pro-gen3`** (`0x1644` / `0x1646` — Apex Pro TKL Wireless Gen 3 ISO UK):
   - **Procedural Geometry & PBR:** Brushed dark anodized aluminum top plate (`metalness: 0.85, roughness: 0.28`), matte PBT double-shot ISO UK 88-keycap matrix (`ISO_UK_TKL_88_KEYS`, `idx40=0x32`, `idx41=0x28` big ISO Enter, `idx43=0x64`), per-key emissive RGB underglow, magnetic wrist-rest option, USB-C port & 2.4 GHz dongle receiver visual.
   - **Live OLED Texture:** 128×40 monochrome `CanvasTexture` (`NearestFilter`, `NoToneMapping` emissive) mirrored directly from the OLED bitmap state (`640 B`, 5 pages × 128 B LSB-first).
   - **X-Ray Switch Cutaway (`xray` preset):** Translucent housing shell reveals the **OmniPoint 3.0 Hall-Effect adjustable magnetic switch** (stem travel `0.1–4.0 mm` linked live to selected key's actuation depth, dual-rail stem, magnet + Hall sensor PCB pad).
   - **Optional Override:** `/models/keyboard-apex-pro-gen3.glb`.

2. **`mouse-aerox3-gen2`** (`0x1890` / `0x1892` — Aerox 3 Wireless Gen 2):
   - **Procedural Geometry & PBR:** Ultra-light `68g` perforated honeycomb shell (procedural alpha/normal offscreen `CanvasTexture` cutouts exposing internal matte PCB + diffuser), 3-zone underglow RGB strip, PTFE skates, underside **TrueMove Air** optical sensor lens (`underside` preset), scroll wheel + 6 buttons.
   - **X-Ray Switch Cutaway:** Translucent shell revealing internal PCB, **Golden Micro IP54 switches**, battery pouch (live % fill/color), and TrueMove Air optical lens assembly.
   - **Optional Override:** `/models/mouse-aerox3-gen2.glb`.

3. **`mouse-aerox5-wireless`** (`0x1852` / `0x1854` — Aerox 5 Wireless):
   - **Procedural Geometry & PBR:** Extended multi-genre honeycomb shell with 9+2 programmable side buttons (including silver/anodized thumb sniper/flick paddle), 3-zone RGB diffuser, PTFE skates, underside TrueMove Air sensor.
   - **X-Ray Switch Cutaway:** Translucent shell exposing 9-button side microswitch cluster, main L/R microswitches, and internal battery cell.
   - **Optional Override:** `/models/mouse-aerox5-wireless.glb`.

4. **`headset-nova-pro`** (`0x12E0` — Arctis Nova Pro Wireless PC/PS):
   - **Procedural Geometry & PBR:** Dual-model studio scene: headset (gunmetal PVD spring-steel headband, matte acoustic earcups, removable magnetic speaker plates, retractable ClearCast Gen 2 boom mic with live mute LED) + **Wireless Base Station** (anodized aluminum wheel, touch mute/back zones, and **live OLED `CanvasTexture`** showing dual-battery bars, volume/sidetone, EQ/ANC state).
   - **X-Ray Cutaway:** Translucent earcup revealing 40mm Neodymium driver diaphragm, hot-swappable battery bay, and ANC feedback mic capsule.
   - **Optional Override:** `/models/headset-nova-pro.glb`.

5. **`audio-arena-9`** (`0x1A05` / `0x1A02` — SteelSeries Arena 9 — **Wave 3 Read-Only 3D Preview**):
   - **Procedural Geometry & PBR:** 5.1 surround desk arrangement (2 front satellites, center channel, wireless rear pair, down-firing 6.5" subwoofer, desktop control pod with OLED dial & reactive PrismSync ambient rear halo).
   - **Safety Badge:** Always rendered with the **Wave 3 Read-Only 3D Preview** badge; HID writes remain locked by `SafetyFirewall` (`WAVE3_WRITE_LOCKED`).
   - **Optional Override:** `/models/audio-arena-9.glb`.

6. **`mousemat-qck-prism`** (`0x150D` — SteelSeries QcK Prism Cloth XL — **Wave 3 Read-Only 3D Preview**):
   - **Procedural Geometry & PBR:** Micro-woven dark cloth mat (`CanvasTexture` anisotropic weave bump/roughness) with continuous 2-zone edge fiber-optic RGB diffuser tube and top-left USB cable junction box.
   - **Safety Badge:** Always rendered with the **Wave 3 Read-Only 3D Preview** badge (`WAVE3_WRITE_LOCKED`).
   - **Optional Override:** `/models/mousemat-qck-prism.glb`.
