# webGG Design System (`DESIGN.md`)

**Aesthetic Direction:** **SteelSeries Engine Liquid Glass Spatial HUD** — grounded in **Apple Liquid Glass (macOS 26/27 HIG)**, **SteelSeries Engine Spatial HUD** (`#080B12` blueprint grid + aurora ribbons), and **Apple Fluid Interfaces** motion physics. Zero left sidebar: floating double-row glass top navigation with `#FF5100` orange active tab underlines, luminous frosted glass showcase cards, and a centered floating bottom action dock.

---

## 1. Conflict-Free Skill Ownership Matrix

Each installed project skill owns **one non-overlapping layer**. Never mix competing visual rules across layers:

| Layer                          | Authoritative Source                                             | Responsibility                                                                                           |
| ------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Visual Contract & Tokens**   | `DESIGN.md` (this file)                                          | Spatial HUD palette (`#080B12`, `#FF5100`), aurora + grid backdrop, radii, and layout architecture       |
| **Liquid Glass Surfaces**      | `.agents/skills/apple-liquid-glass`                              | Specular top-left rims, translucent tints, refraction contrast, `prefers-reduced-transparency` fallbacks |
| **Components & Accessibility** | Tailwind CSS v4 + Headless React Aria                            | Unopinionated primitives with full WCAG AA keyboard/ARIA behavior                                        |
| **Layout & Responsive Rhythm** | `.agents/skills/tailwind-design-system`                          | Tailwind v4 4px/8px grid, responsive 3×2 desktop / 2-col tablet / 1-col mobile grids                     |
| **Hierarchy & De-Cluttering**  | `.agents/skills/frontend-design` + `.agents/skills/impeccable`   | Information priority, removing nested cards/pill bloat                                                   |
| **Tactile Feel & Motion**      | `.agents/skills/emil-design-eng` + `.agents/skills/apple-design` | Interruptible transitions, `cubic-bezier(0.23, 1, 0.32, 1)`, instant pointer-down `:active` feedback     |
| **Accessibility & Semantics**  | `.agents/skills/web-design-guidelines`                           | WCAG AA contrast (`>= 4.5:1`), strict `h1 -> h2 -> h3` heading order, focus-visible rings                |

---

## 2. Color & Surface Elevation Architecture

### Dark Theme (Default — Spatial HUD)

- **Canvas (`--background`):** `#080B12` with `36px` blueprint hairline grid + prismatic cyan/violet/orange aurora ribbons
- **Floating Glass Chrome (`--surface`):** `rgba(14, 18, 28, 0.78)` + `blur(18px) saturate(180%)`
- **Liquid Glass Cards (`.card`, `.webgg-ov-card`):** `rgba(16, 20, 32, 0.72)` + `1px` luminous indigo-violet specular rim (`rgba(129, 140, 248, 0.28)`) and inset top-left rim light
- **Raised Control (`--surface-secondary`):** `#151A26`
- **Primary Text (`--foreground`):** `#F5F5F7`
- **Secondary Text (`--muted`):** `#94A3B8`

### Light Theme (Daylight Pearl Glass)

- **Canvas (`--background`):** `#E9EEF6` with subtle blueprint grid + sky/sapphire ambient radials
- **Floating Glass Chrome / Cards:** Crisp white translucent glass + `inset 0 1px 1px rgba(255,255,255,0.92)`
- **Primary Text (`--foreground`):** `#1D1D1F`
- **Secondary Text (`--muted`):** `#525B6B`

### Accent Discipline

- **Primary Signature Accent (`--accent`):** `#FF5100` (SteelSeries / Engine Signature Orange) reserved strictly for **primary CTAs** (`Cihaz Bağla`, `Kaydet`), **active navigation tab underlines**, and **selected key/DPI stages**.
- **Spatial Glass Rim / Info Glow:** Subtle indigo-violet (`rgba(129, 140, 248, 0.28)`) for structural glass rims, green `#22C55E` strictly for `WebHID Connected · Live` and healthy battery indicators.

---

## 3. Architecture Rules

1. **NO Left Sidebar (`<aside>`):** Navigation lives in a **floating double-row glass top bar** (Row 1: brand/breadcrumb + live WebHID/Battery badge + utilities; Row 2: centered horizontal tabs with `#FF5100` underline).
2. **Centered Floating Bottom Action Dock:** Key global actions (`Cihaz Bağla` / `Kaydet` / `Geri Al` / `Canlı Önizleme`) sit in a compact centered glass dock pill at the bottom edge of the workspace.
3. **3×2 Wide Showcase Home (`Donanım`):** Single QuickSet/Preset bar on top + 3×2 wide glass device cards featuring floating product renders, 1 concise subtitle line, single health/USB pill, transport switch, and crisp `Düzenle` trigger.
4. **WCAG AA & Solid Fallbacks:** Maintain crisp text legibility over all aurora backgrounds and honor `prefers-reduced-transparency: reduce` and `prefers-reduced-motion: reduce`.
