# Sensei Pro & Rival Pro (8K UWB) webGG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task inside `C:\Users\ovurr\Desktop\webGG-sensei-rival` (`feat/sensei-rival-pro-8k`).

**Goal:** Integrate full SteelSeries Sensei Pro, Sensei Pro Mini, Rival Pro, and Rival Pro Mini (`0x1880` Base Station, `0x1882` 8K Dongle, `0x1884` USB-C Wired) WebHID support, anti-brick `SafetyFirewall` rules (`0x1881`/`0x1883` bootloaders + DFU/Reset blocks), Liquid Glass Spatial HUD 8K Studio UI, pure-browser Pro Labs, twin `?preview=ui` virtual devices, and `@webgg/lab` runners into `webGG`.

**Architecture:** Clean-room TypeScript implementation across `@webgg/transport` (64B `0xFFC0`/`0xFFC1` fixtures), `@webgg/core` (catalog, codecs, `SafetyFirewall`, i18n, shadow/JSON backup support), `@webgg/drivers` (`SenseiRivalProDriver` handling `Byte[2..]` replies and `Byte[1..]` async events), `@webgg/ui` (`SenseiRivalProControlPanel` built strictly on `Primitives.tsx` & `ui-kit.tsx` React Aria + Tailwind v4), `@webgg/web` (Zustand store, twin `?preview=ui` responders, QuickSet scenes), and `@webgg/lab` (read-only & write-gated diagnostic runners).

**Tech Stack:** TypeScript 7, React 19, Tailwind CSS v4, React Aria Components, Zustand, Vitest, Biome, Playwright + `axe-core`.

---

## Task Breakdown

1. **`@webgg/transport` Fixtures & Tests:** Add `sensei-pro-base`, `sensei-pro-dongle`, `sensei-pro-wired`, `sensei-pro-async`, `rival-pro-base`, `rival-pro-dongle`, `rival-pro-wired` fixtures (`0x1880`, `0x1882`, `0x1884`) and contract tests.
2. **`@webgg/core` Registry, Codecs, `SafetyFirewall`, Storage & i18n:**
   - Add `0x1881` & `0x1883` to `BOOTLOADER_PIDS`; add `mouse-sensei-pro` and `mouse-rival-pro` to `DEVICE_CATALOG` + dynamic identity resolution in `LogicalDeviceManager`.
   - Implement `packages/core/src/profile/sensei-rival-pro-codecs.ts` (all 17 read opcodes, 12 write encoders, 4 async `0xFFC1` event decoders, 4-key chord `keyCodes[0..3]` helpers, SuperSync presets, JSON profile export/import schema).
   - Enforce `SafetyFirewall` rules for `0x1880/0x1882/0x1884` (block `0x01, 0x02, 0x03, 0x2C, 0x3D, 0x84, 0xFD`, block `feature` reports, validate bounds & Left-Click Guard).
   - Add persisted `senseiRivalSettings` to `DeviceShadowStateRecord`, feature flag `senseiRivalProWrites`, and TR + EN messages.
3. **`@webgg/drivers` (`SenseiRivalProDriver`):** Implement full read/write/async capabilities, `100 ms` settle pacing on `0x2D`/`0x19`/`0x1A`, wireless sleep (`0xBC === 0` / `0x92 === 255`) handling, RAM-only Smart DPI transitions (`0x34` without `0x09`), and driver unit tests.
4. **`@webgg/ui` (`SenseiRivalProControlPanel` & Pro Studios):** Build 5-tab Apple Liquid Glass Spatial HUD studio (`Hassasiyet & LOD/LAD`, `8K Performans & SuperSync`, `Tuş & 4-Tuş Donanım Kısayolu`, `Güç, Çift Pil & Baz LED`, `8K Pro Araçlar: Sensitivity Matcher, Smart Menu DPI, İzleme Tuvali & 8K Polling Lab`) + `ui-a11y.test.tsx` `axe-core` tests (Dark & Light, TR & EN).
5. **`@webgg/web` & `@webgg/lab` Integration:** Wire `web-store.ts`, `App.tsx`, `virtual-preview.ts` (stateful Sensei Pro Base Station + Rival Pro 8K Dongle virtual devices), QuickSet scenes, and `@webgg/lab` runners + unit tests.
6. **Monorepo Quality Gates, Playwright E2E & Visual Verification:** Run `pnpm turbo run typecheck test build --force`, `pnpm lint`, `pnpm test:e2e`, `pnpm security:licenses`, `pnpm security:secrets`, capture Dark/Light screenshots of `?preview=ui` Overview & 8K Studio tabs, inspect PNGs via `read_file`, and commit cleanly on `feat/sensei-rival-pro-8k`.
