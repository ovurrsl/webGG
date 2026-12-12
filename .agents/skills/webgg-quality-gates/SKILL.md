---
name: webgg-quality-gates
description: Monorepo quality, TypeScript, Biome lint, CSP, Playwright E2E, Chromium WebHID hardware verification, secret-scan, and hardware anti-brick commit gates for webGG.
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
3. **End-to-End Tests (`Playwright`):**
   ```powershell
   pnpm test:e2e; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
4. **Dependency Audit (`pnpm security:licenses`):**
   ```powershell
   pnpm security:licenses; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
   - All open-source and commercial licenses (`MIT`, `Apache-2.0`, `AGPL-3.0`, `GPL`, `LGPL`, etc.) are permitted in `webGG`; `pnpm security:licenses` reports dependency counts without blocking development.
5. **Secret Scan Gate:**
   ```powershell
   pnpm security:secrets; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```

## 2. CSP & React Aria Runtime Style Rules

- **Production CSP (`config/security-headers.mjs`):**
  - `script-src 'self'` (strict — zero inline scripts, zero `eval()`, zero `new Function()`)
  - `style-src 'self' 'unsafe-inline'` (permits React Aria runtime style positioning and slider transforms while blocking remote stylesheets)
  - `img-src 'self' data: blob:`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`
  - `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(self), geolocation=(), speaker-selection=(self), display-capture=(self)`
- **Zero Dynamic Code:** Never introduce `eval()`, `new Function()`, or `dangerouslySetInnerHTML` (enforced by Biome `noDangerouslySetInnerHtml: "error"`).

## 3. Physical Anti-Brick Hardware & E2E Checklist

- **Hardware Anti-Brick Boundary:** NEVER write to bootloader interfaces or attempt to update/modify firmware versions on SteelSeries or Sony devices. Reading, editing, and committing onboard profiles is permitted through `SafetyFirewall` + `ChannelGate`.
- **Headless E2E (`e2e/web-app.spec.ts` / `playwright.config.ts`):** Verify all 6 flows + `axe-core` accessibility pass cleanly with `0` script/CSP violations.
- **Real Chromium WebHID:** Ensure SteelSeries background processes (`SteelSeriesGG*`, `SteelSeriesEngine*`) are stopped when testing live hardware.
- **Git Commit Policy:** Never push to remote unless explicitly requested by the user.
