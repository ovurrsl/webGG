# webGG Design System (`DESIGN.md`)

**Aesthetic Direction:** Precision Hardware Studio — grounded in **Linear**, **Wootility (Wooting)**, and **Apple Dark Mode HIG** craft. Calm neutral graphite/daylight surfaces, `1px` structural hairline borders, crisp tabular numbers, and immediate direct-manipulation hardware feedback without decorative noise.

---

## 1. Conflict-Free Skill Ownership Matrix

Each installed project skill owns **one non-overlapping layer**. Never mix competing visual rules across layers:

| Layer                            | Authoritative Source                                                                  | Responsibility                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Visual Contract & Tokens**     | `DESIGN.md` (this file)                                                               | Neutral graphite/light palette, accent discipline, spacing/radius rules, and explicit AI-slop bans                 |
| **Components & OKLCH Variables** | `.agents/skills/heroui-react` + `.agents/skills/heroui-theming` + `@heroui/react-mcp` | Strictly HeroUI v3 (`@heroui/react`, `@heroui/styles`) compound anatomy, BEM classes, and theme tokens             |
| **Layout & Responsive Rhythm**   | `.agents/skills/tailwind-design-system`                                               | Tailwind v4 4px/8px grid, responsive studio breakpoints (`1080px+`, `1360px+`, `1536px+`), non-clipping grids      |
| **Hierarchy & De-Cluttering**    | `.agents/skills/frontend-design` + `.agents/skills/impeccable`                        | Information priority, removing nested cards/chips (`distill`, `quieter`, `critique`, `polish`)                     |
| **Tactile Feel & Motion**        | `.agents/skills/emil-design-eng`                                                      | Custom `ease-out` curves (`cubic-bezier(0.23, 1, 0.32, 1)`), 100–200ms property transitions, `:active` scale press |
| **Accessibility & Semantics**    | `.agents/skills/web-design-guidelines`                                                | WCAG AA contrast (`>= 4.5:1`), strict `h1 -> h2 -> h3` heading order, focus-visible rings, reduced-motion          |

---

## 2. Color & Surface Elevation Architecture

Use layered neutral tonal grays separated by hairline `1px` borders instead of purple washes, blurred glass blobs, or heavy drop shadows.

### Dark Theme (Default)

- **Canvas (`--background`):** `#0A0B0E`
- **Primary Panel / Sidebar (`--surface`):** `#111318`
- **Raised Control / Pedestal (`--surface-secondary`):** `#171A21`
- **Hover / Tertiary Surface (`--surface-tertiary`):** `#1E222B`
- **Hairline Border (`--border`):** `rgba(255, 255, 255, 0.08)`
- **Separator (`--separator`):** `rgba(255, 255, 255, 0.06)`
- **Primary Text (`--foreground`):** `oklch(0.96 0.005 260)`
- **Secondary Text (`--muted`):** `oklch(0.71 0.012 260)`

### Light Theme

- **Canvas (`--background`):** `#F5F6F8`
- **Primary Panel / Sidebar (`--surface`):** `#FFFFFF`
- **Raised Control / Pedestal (`--surface-secondary`):** `#F0F2F5`
- **Hover / Tertiary Surface (`--surface-tertiary`):** `#E6E9EF`
- **Hairline Border (`--border`):** `rgba(15, 23, 42, 0.09)`
- **Separator (`--separator`):** `rgba(15, 23, 42, 0.07)`
- **Primary Text (`--foreground`):** `oklch(0.18 0.015 260)`
- **Secondary Text (`--muted`):** `oklch(0.45 0.015 260)`

### Accent Discipline

- Reserve the active `--accent` strictly for **primary CTAs**, **active sidebar/tab/slot states**, and **selected keys/callout pills**.
- Default accent (`violet` / **İndigo**): `oklch(0.62 0.17 265)` (dark) / `oklch(0.52 0.19 265)` (light) — calm studio indigo, never neon magenta/cyan gradients.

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
