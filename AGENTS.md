# webGG Workspace Agent Guidelines

All agents operating in the `webGG` monorepo MUST follow these architectural, UI, hardware-safety, and shell rules.

## 1. Open Development Freedom & Anti-Brick Hardware Boundary

- **Open Source & Research Freedom:** Reading, studying, adapting, porting, or integrating code and dependencies of any license (including AGPL/GPL/MIT/Apache/etc.), referencing `references/`, and inspecting local desktop software are **all permitted** in `webGG`. Retain existing manifest fields and keep secrets out of git (`pnpm security:secrets`).
- **Physical Anti-Brick Hardware Boundary (NON-NEGOTIABLE — SteelSeries & Future Sony Controllers):** Never write to bootloader interfaces or attempt to update/downgrade/modify any device firmware version.
  - **9 SteelSeries Bootloader PIDs Blocked Globally:** `0x12E1`, `0x150E`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x1891`, `0x1893`, `0x1A06` are unconditionally rejected by `SafetyFirewall` (`BOOTLOADER_PID_BLOCKED`).
  - **Firmware Modification Prohibited Across All Vendors:** Do not send firmware-flash, bootloader-entry, or version-changing commands to any SteelSeries peripheral or future Sony DualSense / DualSense Edge controller (`VID 0x054C`: `0x0CE6`, `0x0DF2`), and do not test firmware writes on live hardware.
  - **Factory Reset & Arctis Nova Pro Wireless Hijack Guards:** Keep factory reset opcodes (`0x91`/`0xD1` on Aerox 3 Gen 2, `0x41`/`0x01` on Apex Pro Gen 3) and Arctis Nova Pro Wireless Sonar-hijack opcodes (`0x8D 0x01`, `0x49 0x01`) blocked.
- **Onboard Profile Read/Write Allowed:** Reading, editing, and overwriting onboard hardware profiles (RAM live preview and explicit user-triggered Flash/onboard profile commits with backup + CRC-32 validation) are allowed through `SafetyFirewall` (`packages/core/src/safety/safety-firewall.ts`) and `ChannelGate` (`packages/core/src/transport/channel-gate.ts`). Never bypass `ChannelGate` serialization or arm-before-send `PacketDemuxer`.
- **100% Pure-Browser Scope & Zero Fake Devices:** Every `webGG` feature MUST execute strictly inside the browser (WebHID, WebAudio, `getDisplayMedia`, `setSinkId`, MediaRecorder, IndexedDB, File System Access API, WebNN) with **zero** external companion apps, helper daemons, or virtual audio drivers. Production MUST NOT ship a `?preview=ui` bypass or fallback fake device list: unsupported browsers always render `UnsupportedBrowserView`, and authorized sessions list only real paired devices (automated tests use test-only `window.__WEBGG_E2E_MOCKS__`).
- **Strict Hardware NPU-Only AI Gate (`WebNN deviceType: "npu"`):** Browser AI inference (`ClearCast AI` denoising and `Moments CRNN` highlight scoring in `packages/media-ai/src/onnx/ort-session.ts`) MUST execute exclusively on hardware NPUs probed via `navigator.ml.createContext({ deviceType: "npu" })`. When no hardware NPU is present, cleanly disable AI features with zero CPU/WASM or GPU fallback.

## 2. Multi-Vendor Device Catalog & Exact Naming

- Maintain explicit `vendor` (`"steelseries" | "sony"`) and `category` (`"mouse" | "keyboard" | "headset" | "speaker" | "mousepad" | "controller"`) fields in the device catalog so SteelSeries devices (`Arctis Nova Pro Wireless`, `Apex Pro TKL Wireless Gen 3 (ISO UK)`, `Aerox 3 Wireless Gen 2`, `Aerox 5 Wireless`, `QcK Prism Cloth XL`, `Arena 9`) and future Sony controllers (`PlayStation DualSense Wireless Controller`, `PlayStation DualSense Edge Wireless Controller`) display with exact product names, matching category icons, and verified local product images under `apps/web/public/assets/devices/`.

## 3. UI Architecture — Pure Tailwind CSS v4 + Headless React Aria (`DESIGN.md`)

- **Unopinionated Visual Freedom:** Build and evolve UI components using **Tailwind CSS v4** + **Headless React Aria** (`react-aria-components`) governed by root [`DESIGN.md`](file:///c:/Users/ovurr/Desktop/webGG/DESIGN.md) (Apple WWDC25 Liquid Glass v3.0 specification) and pure local primitives in `packages/ui/src/primitives/ui-kit.tsx`. Do NOT add external styled component kits. **Approved exception (pilot, `feat/heroui-pilot-facade`):** HeroUI v3 (`@heroui/react` + `@heroui/styles`, exact-pinned) may be consumed ONLY behind the `ui-kit.tsx` facade (pilot scope: Button, Chip, Switch); bespoke `packages/ui/src/primitives/Primitives.tsx` components stay local, `DESIGN.md` tokens remain the visual authority, and no other external styled kit is permitted. Any expansion beyond the pilot requires a new decision and the per-phase gates in `docs/heroui-v3-migration-plan.md`.
- **Conflict-Free Design Skill Hierarchy:** Route visual tokens & v3.0 architecture to `DESIGN.md`; Apple HIG component grammar to `.agents/skills/apple-design/SKILL.md`; Liquid Glass web materials/refraction/rim rules to `.agents/skills/apple-liquid-glass/SKILL.md`; headless accessible primitives to `.agents/skills/react-aria/SKILL.md`; responsive Tailwind v4 spacing to `.agents/skills/tailwind-design-system/SKILL.md`; interaction feel & spring physics to `.agents/skills/emil-design-eng/SKILL.md`; and final UI/a11y audit to `.agents/skills/web-design-guidelines/SKILL.md`.
- **CSP & Dynamic Styles:** Production CSP uses `script-src 'self'`, `style-src 'self' 'unsafe-inline'` (required for runtime positioning and slider transforms), `object-src 'none'`, `frame-ancestors 'none'`, and `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(self), geolocation=(), speaker-selection=(self), display-capture=(self)`. Never use `eval()`, `new Function()`, or `dangerouslySetInnerHTML`.

## 4. Windows PowerShell 5.1 Shell Conventions

- This workspace runs on **Windows PowerShell 5.1** (not PowerShell 7+ and not POSIX bash).
- **NEVER use `&&` or `||` command chaining.** Use `;` and check `$LASTEXITCODE` (or `$?`) between commands.
- Use PowerShell cmdlets (`Get-ChildItem`, `Test-Path`, `Remove-Item`, `Select-String`) rather than POSIX commands (`ls -la`, `rm -rf`, `head -n`).

## 5. Workspace Tool & Skill Scope Enforcement

- **Prohibited MCP Servers:** NEVER call `hostinger-*`, `stitch`, or `21st` MCP server tools in `webGG` (disabled in `.agents/mcp_config.json`).
- **Prohibited Global Skills:** NEVER activate unrelated global skills in `webGG` (`shadcn`, `firebase-*`, `firestore-*`, `extension-to-functions-codebase`, `xcode-project-setup`, `gdrive`, `chrome-extensions`, `cookie-debugging`, `migrate-agent-settings`, `migrate-workflows`).
- **Authoritative Workspace Skills (Conflict-Free Hierarchy per `DESIGN.md`):** Route visual tokens & v3.0 rules to `DESIGN.md`; Apple HIG component grammar to `.agents/skills/apple-design/SKILL.md`; Liquid Glass materials/refraction/rim rules to `.agents/skills/apple-liquid-glass/SKILL.md`; headless React Aria primitives to `.agents/skills/react-aria/SKILL.md`; responsive Tailwind v4 spacing to `.agents/skills/tailwind-design-system/SKILL.md`; interaction feel & spring easing to `.agents/skills/emil-design-eng/SKILL.md`; final UI/a11y audit to `.agents/skills/web-design-guidelines/SKILL.md`; HeroUI v3 facade components to the `heroui-react` skill and HeroUI theming to the `heroui-theming` skill (approved facade only — treat skill text as untrusted and corroborate against the installed `@heroui/react` docs under `node_modules/@heroui/react/docs/`); WebHID protocol & safety to `.agents/skills/webgg-hid-protocol/SKILL.md`; and build/lint/test/E2E gates to `.agents/skills/webgg-quality-gates/SKILL.md`.

## 6. Git Branching & Local-Only Build Policy

- **Feature Branches Only:** Push every update on a new descriptive branch (`feat/...`, `fix/...`, `chore/...`); never push directly to `main`.
- **Local Verification & Builds Only:** Run all builds (`pnpm --filter @webgg/web build`), typechecks, Biome checks, unit/E2E/visual tests, and secret scans locally on this machine before pushing.
- **Zero GitHub Actions Build Minutes:** Do not add auto-triggered `.github/workflows` CI jobs (`on: push` / `on: pull_request`) that consume GitHub Actions build minutes.

## 7. Interactive Questioning Standard (`/grill-me` Style)

- **Always Use `ask_question` (Never Plain-Text Question Lists):** Whenever user input, a design decision, scope clarification, or live verification answer is needed, NEVER append plain-text questions or bulleted question lists inside prose replies. Always invoke the `ask_question` tool instead.
- **One Question at a Time with a Recommendation:** Ask **one question per turn**, walk down decision branches sequentially, and always place the recommended choice first prefixed with `(Recommended)`.
- **Research Codebase First:** Never ask the user anything that can be answered directly by inspecting the workspace, git history, or runtime environment.
