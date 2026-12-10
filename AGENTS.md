# webGG Workspace Agent Guidelines

All agents operating in the `webGG` monorepo MUST follow these mandatory architectural, legal, security, hardware-safety, and tooling rules.

## 1. Closed Proprietary License & Clean-Room Boundary

- **License:** `webGG` is closed-source proprietary software (**All Rights Reserved**). Every package and workspace manifest MUST retain `"private": true` and `"license": "UNLICENSED"`.
- **100% Clean-Room Implementation:** NEVER copy, translate verbatim, or paste source code from `references/` (which is strictly `.gitignore`d and excluded from Biome/builds). Read protocol concepts and byte specifications cleanly and author original TypeScript/React implementations.
- **No Binary/Install Inspection:** NEVER inspect `C:\Program Files\SteelSeries\GG` or disassemble proprietary SteelSeries binaries.
- **Supply-Chain Hygiene:** Production runtime dependencies (`--prod`) are restricted to the 5 approved permissive licenses (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`). Copyleft licenses (`GPL`, `AGPL`, `LGPL`, `SSPL`, `EUPL`) are strictly banned across both prod and dev dependencies. Verify with `pnpm security:licenses` and `pnpm security:secrets`.

## 2. Strict Production CSP & Browser Security

- **Production Content Security Policy:** Target strict zero-inline, offline-first CSP:
  - `script-src 'self'`
  - `style-src 'self'`
  - `connect-src 'none'` (strict zero external/telemetry network calls in production builds; dev HMR only permits local Vite WebSocket during `isDev: true`)
  - `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`
- **Zero Inline Styles & Dynamic Code:**
  - NEVER use inline `style={{ ... }}` attributes in React/JSX components (use Tailwind CSS classes, CSS custom properties in stylesheets, or CSS classes instead).
  - NEVER use `eval()`, `new Function()`, string-based `setTimeout`/`setInterval`, `innerHTML`, or `dangerouslySetInnerHTML`.
- **WebHID Scope:** `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`. Never bundle external analytics, CDNs, or telemetry SDKs.
- **Heavy 3D Studio WebGL & CSP Rules:**
  - Use ONLY `three@^0.187.0` (`MIT`) and `three/addons/*` (`EffectComposer`, `RenderPass`, `SAOPass`, `UnrealBloomPass`, `OutputPass`, `RoomEnvironment`, `RoundedBoxGeometry`, `GLTFLoader`). NEVER install or import `postprocessing` (`Zlib`), `@react-three/drei` (CDN HDRI/fonts), `@react-three/fiber` (inline styles), or `OrbitControls` (`domElement.style.touchAction`).
  - ALWAYS call `renderer.setSize(w, h, false)` with `.webgg-3d-canvas` stylesheet sizing and use the custom `StudioOrbitController` so zero inline `style=` attributes are emitted.
  - Use procedural `RoomEnvironment` PMREM + offscreen `<canvas>` textures and same-origin `/models/*.glb` overrides only (no remote network fetches; `connect-src 'self'` / `'none'`).
  - Pause WebGL `requestAnimationFrame` on `document.hidden`, `contentvisibilityautostatechange` (`event.skipped`), and `prefers-reduced-motion: reduce`, and call full GPU `dispose()` on unmount/device switch.

## 3. Windows PowerShell 5.1 Shell Conventions

- This workspace runs on **Windows PowerShell 5.1** (not PowerShell 7+ and not POSIX bash).
- **NEVER use `&&` or `||` command chaining.** Use `;` and inspect `$LASTEXITCODE` (or `$?`) between commands.
- Use PowerShell cmdlets (`Get-ChildItem`, `Test-Path`, `Remove-Item`, `Select-String`) rather than assuming GNU/POSIX flags (`ls -la`, `rm -rf`, `head -n`).

## 4. Hardware Safety (`SafetyFirewall` & `ChannelGate`)

All HID writes MUST pass through `SafetyFirewall` (`packages/core/src/safety/safety-firewall.ts`) and `ChannelGate` (`packages/core/src/transport/channel-gate.ts`) before reaching `ITransport`:

- **9 Bootloader PIDs Blocked Globally:** `0x12E1`, `0x150E`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x1891`, `0x1893`, `0x1A06` are unconditionally rejected with `BOOTLOADER_PID_BLOCKED`.
- **Nova Pro Sonar-Hijack Opcodes Banned:** `0x8D 0x01` and `0x49 0x01` on `headset-nova-pro` (`0x12E0`) are unconditionally blocked (`SONAR_HIJACK_BLOCKED`) so the base station volume wheel remains in local hardware mode.
- **Factory Reset Opcodes Banned:** `0x91`/`0xD1` (`mouse-aerox3-gen2`) and `0x41`/`0x01` (`keyboard-apex-pro-gen3`) are blocked (`FORBIDDEN_OPCODE`).
- **Explicit Manual Flash Commits Only:** NEVER auto-save to device Flash on a timer, slider drag, or unmount. Flash writes (`0x11 0x00`/`0x51 0x00` on mice; `0x42`/`0x43`/`0x02`/`0x03` + `0xE6`/`0xA6` on Apex Pro Gen 3) MUST require an explicit user commit action, pre-write IndexedDB backup, Schema 19 + IEEE CRC-32 validation, and byte-for-byte readback verification with zero automatic retries on failure.
- **Channel Serialization & Arm-Before-Send:** Never send parallel HID commands to a device; serialize every transaction via `ChannelGate` and arm `PacketDemuxer` before `sendOutput`/`sendFeature`.

## 5. Workspace Tool & Skill Scope Enforcement

- **Prohibited MCP Servers:** NEVER call any `hostinger-*` MCP server tool in `webGG` (`hostinger-hosting`, `hostinger-wordpress`, `hostinger-wordpress-sites`, `hostinger-agency-hosting`, `hostinger-agent-readiness`, `hostinger-domains`, `hostinger-dns`, `hostinger-billing`, `hostinger-reach`, `hostinger-ecommerce`, `hostinger-vps` are disabled in `.agents/mcp_config.json`).
- **Prohibited Global Skills:** NEVER activate irrelevant global skills in `webGG`, including `firebase-*`, `firestore-*`, `extension-to-functions-codebase`, `xcode-project-setup`, `gdrive`, `chrome-extensions`, `cookie-debugging`, `migrate-agent-settings`, and `migrate-workflows`.
- **Authoritative Workspace Skills:** Route all SteelSeries WebHID protocol, hardware topology, safety, and transport tasks to `.agents/skills/webgg-hid-protocol/SKILL.md`, all Heavy 3D Hardware Studio (Three.js PBR, X-Ray, CSP, quality tiers, `.glb` overrides) tasks to `.agents/skills/webgg-3d-studio/SKILL.md` (alongside the curated `threejs-*`, `three-best-practices`, `frontend-design`, `web-design-guidelines`, and `vercel-*` workspace skills; never use R3F), and all monorepo build, lint, CSP, Playwright E2E, security, and commit verification tasks to `.agents/skills/webgg-quality-gates/SKILL.md`.
