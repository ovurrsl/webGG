# webGG Design System (`DESIGN.md`)

**Aesthetic Direction:** Apple Liquid Glass Hardware Studio (macOS Tahoe / iOS 26 HIG) — translucent frosted surfaces (`blur(12px–16px) saturate(180%)`), top-left directional specular rims (`inset 0 1px`), depth-producing ambient mesh canvas (`#05070B` dark / `#E9EEF6` light), crisp tabular numbers, and `prefers-reduced-transparency` solid fallbacks without visual kit clutter.

---

## 1. Conflict-Free Skill Ownership Matrix

Each installed project skill owns **one non-overlapping layer**. Never mix competing visual rules across layers:

| Layer                          | Authoritative Source                                           | Responsibility                                                                                                     |
| ------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Visual Contract & Tokens**   | `DESIGN.md` (this file)                                        | Neutral graphite/light palette, accent discipline, spacing/radius rules, and explicit AI-slop bans                 |
| **Components & Accessibility** | Tailwind CSS v4 + Headless React Aria                          | Unopinionated Tailwind v4 primitives with full WCAG AA keyboard/ARIA behavior — zero opinionated UI kit styling    |
| **Layout & Responsive Rhythm** | `.agents/skills/tailwind-design-system`                        | Tailwind v4 4px/8px grid, responsive studio breakpoints (`1080px+`, `1360px+`, `1536px+`), non-clipping grids      |
| **Hierarchy & De-Cluttering**  | `.agents/skills/frontend-design` + `.agents/skills/impeccable` | Information priority, removing nested cards/chips (`distill`, `quieter`, `critique`, `polish`)                     |
| **Tactile Feel & Motion**      | `.agents/skills/emil-design-eng`                               | Custom `ease-out` curves (`cubic-bezier(0.23, 1, 0.32, 1)`), 100–200ms property transitions, `:active` scale press |
| **Accessibility & Semantics**  | `.agents/skills/web-design-guidelines`                         | WCAG AA contrast (`>= 4.5:1`), strict `h1 -> h2 -> h3` heading order, focus-visible rings, reduced-motion          |

---

## 2. Color & Surface Elevation Architecture

Use layered neutral tonal grays separated by hairline `1px` borders instead of purple washes, blurred glass blobs, or heavy drop shadows.

### Dark Theme (Default — Apple Pro Apps)

- **Canvas (`--background`):** `#000000`
- **Primary Panel (`--surface`):** `#141416`
- **Raised Control (`--surface-secondary`):** `#1C1C1E`
- **Hover / Tertiary Surface (`--surface-tertiary`):** `#2C2C2E`
- **Hairline Border (`--border`):** `rgba(255, 255, 255, 0.07)`
- **Separator (`--separator`):** `rgba(255, 255, 255, 0.05)`
- **Primary Text (`--foreground`):** `#F5F5F7`
- **Secondary Text (`--muted`):** `#8E8E93`

### Light Theme (Apple Store / macOS Daylight)

- **Canvas (`--background`):** `#F5F5F7`
- **Primary Panel (`--surface`):** `#FFFFFF`
- **Raised Control (`--surface-secondary`):** `#F2F2F7`
- **Hover / Tertiary Surface (`--surface-tertiary`):** `#E5E5EA`
- **Hairline Border (`--border`):** `rgba(0, 0, 0, 0.06)`
- **Separator (`--separator`):** `rgba(0, 0, 0, 0.05)`
- **Primary Text (`--foreground`):** `#1D1D1F`
- **Secondary Text (`--muted`):** `#6E6E73`

### Accent Discipline

- Reserve the active `--accent` strictly for **primary CTAs**, **active tab/slot states**, and **selected keys**.
- Default accent: **Apple System Blue** `#0A84FF` (dark) / `#0071E3` (light).

---

## 3. Typography & Radii

- **UI Font:** Self-hosted `Archivo Variable` (`font-variant-numeric: tabular-nums` globally on `.webgg-cam-stage`).
- **Telemetry / Firmware / Keycaps:** Crisp monospace (`ui-monospace`, `Cascadia Mono`, `Consolas`) with `tabular-nums`.
- **Consistent Radii:**
  - Panels / Device Cards: `1rem` (`16px`)
  - Inner Controls / Recessed Groups: `0.625rem`–`0.75rem` (`10px–12px`)
  - Small Keycaps / Callout Tags: `0.5rem` (`8px`)

---

## 4. Explicit Anti-Patterns (Strict Bans)

1. **NO Neon / Purple Backdrop Haze:** Never paint purple/magenta conic rings, diagonal glow beams, or glowing card mask gradients behind workspaces.
2. **NO Painted Colored Gradient Header Bands:** Panel headers (`.webgg-glass-band`) use crisp typography + hairline bottom dividers + a quiet tinted icon pill — never full-width saturated rainbow/indigo/green banner fills.
3. **NO Card-in-Card Nesting:** Do not wrap cards inside rounded bordered cards (e.g., separate `.webgg-ov-dock` floating glass boxes inside `.webgg-ov-card`). Use a single card container divided cleanly by `1px` hairlines.
4. **NO Double Top Headers:** Desktop application chrome uses a flush sidebar (`border-r`) and flush sticky top bar (`border-b`); do not stack floating rounded headers above floating studio headers.
5. **NO Pill / Chip Overload:** Limit per-card status badges to essential live hardware state; render secondary specs (category, firmware) as calm muted mono metadata lines.
6. **NO Heavy Blur Tax or Layout Thrashing Animations:** Prefer solid tonal surfaces, targeted `150ms cubic-bezier(0.23, 1, 0.32, 1)` property transitions (`transform`, `background-color`, `border-color`), `:active` press scale (`0.98`), and `prefers-reduced-motion` compliance.
