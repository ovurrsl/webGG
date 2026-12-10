---
name: webgg-quality-gates
description: Monorepo quality, TypeScript, Biome lint, CSP zero-inline-style, Playwright E2E, Chromium WebHID hardware verification, supply-chain security, and clean-room commit gates for webGG.
---

# webGG Quality, Security & Release Gates Skill

Use this skill before claiming any implementation, refactor, or documentation change is complete. All shell commands assume **Windows PowerShell 5.1** (use `;` and check `$LASTEXITCODE`, never `&&` or `||`).

## 1. Mandatory Monorepo Quality Gates

Run and verify every gate returns exit code `0` with zero errors or warnings:

1. **Full Turbo Pipeline (Typecheck + Unit Tests + Build):**
   ```powershell
   pnpm turbo run typecheck test build --force; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   *(Or individually: `pnpm typecheck`, `pnpm test`, `pnpm build`.)*
2. **Formatter & Linter (`Biome`):**
   ```powershell
   pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   *(Auto-format with `pnpm format` when needed; `references/` and `docs/` are excluded by `biome.json`.)*
3. **End-to-End Tests (`Playwright`):**
   ```powershell
   pnpm test:e2e; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
4. **Supply-Chain License Gate:**
   ```powershell
   pnpm security:licenses; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   - Production (`--prod`): strictly limited to `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`.
   - `UNLICENSED` is allowed ONLY for internal `@webgg/*` workspace packages.
   - Copyleft licenses (`GPL`, `AGPL`, `LGPL`, `SSPL`, `EUPL`) are hard-banned across both `--prod` and `--dev`.
5. **Secret Scan Gate:**
   ```powershell
   pnpm security:secrets; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
6. **Combined Gate:** `pnpm verify` (runs `typecheck`, `lint`, `test`, `build`, `security:licenses`, `security:secrets`).

## 2. Zero Inline `style={{}}` & Strict CSP Rules

- **Zero Inline Styles:** NEVER write `style={{ ... }}` in React/JSX components or inline `<style>` tags in production output. Use Tailwind CSS v4 utility classes, semantic CSS classes, or stylesheet CSS custom properties.
- **Strict Production CSP (`config/security-headers.mjs`):**
  - Production targets `script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, zero external `connect-src` endpoints (`connect-src 'none'` / offline-first `'self'`).
  - NEVER introduce `eval()`, `new Function()`, `innerHTML`, `dangerouslySetInnerHTML` (enforced by Biome `noDangerouslySetInnerHtml: "error"`), or third-party CDNs/analytics.
  - `Permissions-Policy` MUST lock WebHID to self origin: `hid=(self), usb=(), camera=(), microphone=(), geolocation=()`.

## 3. Playwright Headless Mock & Chromium WebHID Verification

- **Headless E2E (`e2e/web-app.spec.ts` / `playwright.config.ts`):**
  - Runs headless Chrome (`channel: "chrome"`, `headless: true`) against `pnpm --filter @webgg/web preview` (`http://localhost:4174`).
  - Uses synthetic/mocked HID devices (`MockTransport` / injected `navigator.hid` mock) so UI flows, device cards, dual-PID mode toggles, and error states are verified deterministically in CI without physical USB hardware.
  - Ensure `axe-core` accessibility tests (`0` violations) remain green for all UI changes.
- **Real Chromium WebHID Hardware Verification:**
  - Verify on Windows Chrome first, then Linux Chrome (native `.deb`/`.rpm` + `udev` rule, never Snap/Flatpak) and macOS Chromium.
  - Before any real-hardware run on Windows, verify all SteelSeries background processes (`SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe`, `SteelSeriesGGClient.exe`) are stopped:
    ```powershell
    Get-Process SteelSeries* -ErrorAction SilentlyContinue
    ```
  - Keep `chrome://device-log` open with only **HID** checked to confirm zero descriptor or permission errors.

## 4. Git & Clean-Room Commit Checklist

Before committing on a branch:
- [ ] All packages maintain `"private": true` and `"license": "UNLICENSED"`.
- [ ] Zero verbatim code copied from `references/`; zero files from `references/` or `C:\Program Files\SteelSeries\GG` staged or referenced.
- [ ] Zero `hostinger-*` MCP tools or unrelated global skills used.
- [ ] Zero inline `style={{}}` in JSX, zero `any` types (`noExplicitAny: "error"`), zero leaked secrets.
- [ ] `pnpm turbo run typecheck test build --force`, `pnpm lint`, `pnpm security:licenses`, `pnpm security:secrets` (and `pnpm test:e2e` when `apps/web` / `packages/ui` / `e2e` are touched) all pass with exit code `0`.
- [ ] Never push to remote unless explicitly requested by the user/coordinator.
