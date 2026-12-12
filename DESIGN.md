# webGG Design System (`DESIGN.md`) — Apple WWDC25 Liquid Glass v3.0

**Aesthetic Direction:** **Apple WWDC25 Liquid Glass (Sessions 219, 323 & 356)** fused with **SteelSeries Spatial Hardware Precision** (`#080B11` micro-grid obsidian canvas, `#13161F` matte `28px` squircle content cards, monochromatic Liquid Glass floating chrome, and single-CTA `.glassProminent` `#FF5200` accent discipline).

---

## 1. Conflict-Free Skill Ownership Matrix

Each installed workspace skill owns **one non-overlapping layer**:

| Layer                              | Authoritative Source                                        | Responsibility                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Visual Contract & Tokens**       | `DESIGN.md` (this file)                                     | WWDC25 v3.0 5-rule architecture, `#080B11` / `#13161F` / `#FF5200` tokens, single-CTA color budget                 |
| **Apple HIG Grammar**              | `.agents/skills/apple-design`                               | Official Apple HIG toolbar grouping (`ToolbarSpacer`), isolated circular Back, Tab Bars, Popovers, Sliders         |
| **Liquid Glass Web Material**      | `.agents/skills/apple-liquid-glass`                         | Two-layer content/chrome rule, optical rim refraction (`feDisplacementMap`), specular bevels, a11y fallbacks       |
| **Accessible Headless Primitives** | `.agents/skills/react-aria`                                 | Headless `react-aria-components` (`Popover`, `Menu`, `Slider` with `fillOffset`/`data-dragging`, `Switch`, `Tabs`) |
| **Layout & Responsive Rhythm**     | `.agents/skills/tailwind-design-system`                     | Tailwind CSS v4 tokens, 4px/8px rhythm, responsive 3×2 desktop / 2-col tablet / 1-col mobile grids                 |
| **Tactile Feel & Spring Motion**   | `.agents/skills/emil-design-eng`                            | `linear()` spring physics, metaball morphing, trigger-origin popover scaling, `:active` scale press                |
| **Accessibility & Semantics**      | `.agents/skills/web-design-guidelines`                      | WCAG AA contrast (`>= 4.5:1`), `h1 -> h2 -> h3` hierarchy, `:focus-visible`, Reduced Transparency & Motion         |
| **WebHID Safety & Quality**        | `.agents/skills/webgg-hid-protocol` & `webgg-quality-gates` | Anti-brick `SafetyFirewall`, `ChannelGate`, strict CSP, Playwright E2E, visual & Lighthouse gates                  |

---

## 2. The 5 WWDC25 Liquid Glass v3.0 Architectural Rules

### Rule 1 — `ToolbarSpacer` Separation & Isolated Circular Back Button

- **Never mix text-labeled controls and icon-only buttons inside the same Liquid Glass capsule.**
- **Top-Right Trailing Group — 3 Independent Floating Liquid Glass Shapes:**
  1. Collapsed `1:1` circular Search button (`40px × 40px` circle)
  2. Icon-only utility capsule (`[Bell | Help]`)
  3. Status & identity capsule (`[● N Cihaz | Revor ▾]`)
- **Isolated Back Button on All Detail Screens:** Top-left Back (`<`) button MUST sit to the left of the view/device title capsule as an independent `1:1` circular Liquid Glass button separated by a `12px` gap.
- **Floating Center Tab Bar Pill:** Filled symbols paired with single-word labels (`Donanım`, `Prism`, `Sonar`, `Ayarlar`; sub-studios `Mikser`, `Oyun`, `Sohbet`, `Mikrofon`; device tabs `Tuşlar`, `Aktivasyon`, `Çift Basış`, `Meta`, `OLED`), with the active tab highlighted by a **translucent rim-lens sliding glass capsule** (monochromatic silver/white — never an orange underline).

### Rule 2 — `GlassEffectContainer` Fluid Gel Morphing & Anchored Popovers

- **Morphing Search Capsule:** Clicking the circular Search button elongates the capsule smoothly with viscous spring tension (`linear()` spring curve) into an expanded Liquid Glass search bar (`Search devices or settings...`), collapsing seamlessly back to a circle when dismissed.
- **Anchored `.regular` Liquid Glass Popovers:** All dropdowns (`Yapılandırma: Default`, Sonar `CS2` presets, Profile/Utilities menu) anchor directly beneath their trigger capsule (`React Aria Popover` + CSS Anchor Positioning) and scale smoothly from the trigger edge (`transform-origin: top center`).

### Rule 3 — Transient Lens Sliders, Oblong Thumbs, `SliderTick` & `neutralValue`

- **Oblong Pill Thumbs Only:** Slider and Switch thumbs MUST use Apple-standard rounded oblong pills (`28px × 16px` / `22px × 14px`) — never pointed teardrops.
- **Transient Lens Elevation:** Thumbs rest as crisp matte white pills; ONLY on active press/drag (`[data-dragging="true"]` / `:active`) do they scale `1.15x` into a transparent rim-lens Liquid Glass capsule refracting/magnifying the track underneath.
- **`SliderTick` Marks:** Stepped hardware sliders (`0.1 mm – 4.0 mm` OmniPoint actuation, release sensitivity, polling rate, CPI/DPI) render subtle tick notches along the track.
- **Bipolar `neutralValue` Center-Origin Fill:** Bipolar audio/angle controls (`-12 dB .. +12 dB` Bass/Voice/Treble, `-45° .. +45°` sensor rotation, `ChatMix`) display a `0` neutral anchor tick and fill strictly outward from the center neutral anchor (never from the left edge).

### Rule 4 — Scale-Dependent Glass Thickness & Dynamic Ambient RGB Color Spill

- **Small Pills & Circular Buttons:** Thin agile glass (`20px` blur, `1px` specular bevel, soft tight shadow).
- **Large `28px` Squircle Inspector Panels:** Thicker optical lens bevel (`28px` blur, deeper multi-stop `inset` specular rim, optional Chromium `feDisplacementMap` rim refraction, deep floating shadow).
- **Ambient RGB Color Spill (`--webgg-ambient-rgb`):** Centered hardware's active RGB color casts a subtle dynamic ambient light spill onto the hardware-facing inner edge of left/right Inspector panels.

### Rule 5 — Layer & Color Discipline

- **Home 3×2 Device Grid (`Donanım`):** Content layer uses matte `#13161F` `Standard Dark Material` (`#FFFFFF` in Light mode) `28px` squircle cards — **NO glass backdrop blur on content cards**.
- **No Glass-on-Glass Inside Inspectors:** Inside Inspector glass sheets, separate logical groups strictly with `1px` `hairline` dividers (`rgba(255,255,255,0.08)`), never nested glass boxes.
- **Monochromatic Chrome & Single-CTA `.glassProminent` Accent:** All toolbars, tabs, and secondary controls stay monochromatic white/silver. `#FF5200` orange is rationed strictly to **one primary confirmation button per screen** (`Kaydet` or `Yeni Cihaz Bağla`) rendered as `.glassProminent` translucent tinted orange Liquid Glass.

---

## 3. Accessibility & Progressive Fallbacks

- Always honor `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)` with crisp opaque fills (`#13161F` dark / `#FFFFFF` light).
- Always honor `@media (prefers-reduced-motion: reduce)` by disabling spring morphing and scale transitions.
- Maintain WCAG AA contrast (`>= 4.5:1`) and `>= 3:1` `:focus-visible` outlines across Dark and Light themes.
