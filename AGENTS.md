# webGG Workspace Agent Guidelines

All agents operating in the `webGG` monorepo MUST follow these architectural, UI, hardware-safety, and shell rules.

## 1. Open Development Freedom & Anti-Brick Hardware Boundary

- **Open Source & Research Freedom:** Reading, studying, adapting, porting, or integrating code and dependencies of any license (including AGPL/GPL/MIT/Apache/etc.), referencing `references/`, and inspecting local desktop software are **all permitted** in `webGG`. Retain existing manifest fields and keep secrets out of git (`pnpm security:secrets`).
- **Physical Anti-Brick Hardware Boundary (NON-NEGOTIABLE — SteelSeries & Future Sony Controllers):** Never write to bootloader interfaces or attempt to update/downgrade/modify any device firmware version.
  - **9 SteelSeries Bootloader PIDs Blocked Globally:** `0x12E1`, `0x150E`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x1891`, `0x1893`, `0x1A06` are unconditionally rejected by `SafetyFirewall` (`BOOTLOADER_PID_BLOCKED`).
  - **Firmware Modification Prohibited Across All Vendors:** Do not send firmware-flash, bootloader-entry, or version-changing commands to any SteelSeries peripheral or future Sony DualSense / DualSense Edge controller (`VID 0x054C`: `0x0CE6`, `0x0DF2`), and do not test firmware writes on live hardware.
  - **Factory Reset & Arctis Nova Pro Wireless Hijack Guards:** Keep factory reset opcodes (`0x91`/`0xD1` on Aerox 3 Gen 2, `0x41`/`0x01` on Apex Pro Gen 3) and Arctis Nova Pro Wireless Sonar-hijack opcodes (`0x8D 0x01`, `0x49 0x01`) blocked.
- **Onboard Profile Read/Write Allowed:** Reading, editing, and overwriting onboard hardware profiles (RAM live preview and explicit user-triggered Flash/onboard profile commits with backup + CRC-32 validation) are allowed through `SafetyFirewall` (`packages/core/src/safety/safety-firewall.ts`) and `ChannelGate` (`packages/core/src/transport/channel-gate.ts`). Never bypass `ChannelGate` serialization or arm-before-send `PacketDemuxer`.

## 2. Multi-Vendor Device Catalog & Exact Naming

- Maintain explicit `vendor` (`"steelseries" | "sony"`) and `category` (`"mouse" | "keyboard" | "headset" | "speaker" | "mousepad" | "controller"`) fields in the device catalog so SteelSeries devices (`Arctis Nova Pro Wireless`, `Apex Pro TKL Wireless Gen 3 (ISO UK)`, `Aerox 3 Wireless Gen 2`, `Aerox 5 Wireless`, `QcK Prism Cloth XL`, `Arena 9`) and future Sony controllers (`PlayStation DualSense Wireless Controller`, `PlayStation DualSense Edge Wireless Controller`) display with exact product names, matching category icons, and verified local product images under `apps/web/public/assets/devices/`.

## 3. Exclusive UI Kit — HeroUI v3 (`@heroui/react` + `@heroui/styles`)

- **Single UI System Only:** ALL UI components, typography, surfaces, navigation, tabs, sliders, switches, modals, drawers, alerts, and dark/light theming MUST use **HeroUI v3** (`@heroui/react`, `@heroui/styles`, compound component patterns, Tailwind CSS v4, and React Aria built into HeroUI v3).
- **Mandatory Tooling:** Consult the `heroui-react` skill (`.agents/skills/heroui-react/SKILL.md`), `heroui-theming` (`.agents/skills/heroui-theming/SKILL.md`), and the `heroui-react` MCP server (`@heroui/react-mcp`) for authoritative HeroUI v3 docs, component anatomy, CSS classes, and theme variables before building or modifying UI.
- **Forbidden Legacy Patterns:** NEVER reintroduce competing UI kits (`shadcn/ui`, `@base-ui/react`, `class-variance-authority`, Radix, MUI, AntD) or removed styling systems (Liquid Glass SVG filters, DFUX custom shells/sliders, Three.js 3D Studio).
- **CSP & Dynamic Styles:** Production CSP uses `script-src 'self'`, `style-src 'self' 'unsafe-inline'` (required for HeroUI v3 / React Aria runtime positioning and slider transforms), `object-src 'none'`, `frame-ancestors 'none'`, and `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`. Never use `eval()`, `new Function()`, or `dangerouslySetInnerHTML`.

## 4. Windows PowerShell 5.1 Shell Conventions

- This workspace runs on **Windows PowerShell 5.1** (not PowerShell 7+ and not POSIX bash).
- **NEVER use `&&` or `||` command chaining.** Use `;` and check `$LASTEXITCODE` (or `$?`) between commands.
- Use PowerShell cmdlets (`Get-ChildItem`, `Test-Path`, `Remove-Item`, `Select-String`) rather than POSIX commands (`ls -la`, `rm -rf`, `head -n`).

## 5. Workspace Tool & Skill Scope Enforcement

- **Prohibited MCP Servers:** NEVER call any `hostinger-*` MCP server tool in `webGG` (disabled in `.agents/mcp_config.json`).
- **Prohibited Global Skills:** NEVER activate unrelated global skills in `webGG` (`firebase-*`, `firestore-*`, `extension-to-functions-codebase`, `xcode-project-setup`, `gdrive`, `chrome-extensions`, `cookie-debugging`, `migrate-agent-settings`, `migrate-workflows`).
- **Authoritative Workspace Skills:** Route UI architecture and HeroUI v3 component implementation to `.agents/skills/heroui-react/SKILL.md`, `.agents/skills/heroui-theming/SKILL.md`, and the `heroui-react` MCP server (`@heroui/react-mcp`); route visual direction, typography, anti-slop critique, and UI polish to `.agents/skills/frontend-design/SKILL.md`, `.agents/skills/impeccable/SKILL.md` (including `critique`, `polish`, `distill`, `clarify`, `quieter`), `.agents/skills/web-design-guidelines/SKILL.md`, and `.agents/skills/tailwind-design-system/SKILL.md` (plus the Mobbin plugin for real shipped app UI patterns); route WebHID protocol and hardware safety to `.agents/skills/webgg-hid-protocol/SKILL.md`; and route build/lint/test/E2E gates to `.agents/skills/webgg-quality-gates/SKILL.md`.
