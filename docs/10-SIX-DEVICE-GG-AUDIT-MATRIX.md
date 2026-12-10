# Six-Device SteelSeries GG & Open-Source Protocol Audit Matrix

**Audit Date:** 2026-12-10  
**Scope:** Static REA audit of local SteelSeries GG (`C:\Program Files\SteelSeries\GG`), read-only inspection of `engine_database.db` (`physical_devices`), extracted `app.asar` `settings.html` templates, open-source reference corpus (`references/steelseries-protocols/`, `references/webhid-apps/mouse-protocol`), and current `webGG` drivers (`packages/drivers`, `packages/core/src/safety/safety-firewall.ts`).

---

## Status Legend

- `VERIFIED_IMPLEMENTED`: Byte layout verified against GG/OSS sources, implemented in `webGG` driver, and allowlisted in `SafetyFirewall`.
- `BUG_OR_MISMATCH_FOUND`: Implemented in `webGG`, but static cross-check uncovered a byte/offset/range discrepancy that must be fixed and hardware/GG-verified in Phase 2.
- `STATIC_VERIFIED_MISSING`: Exact command bytes verified from OSS specs (`Arctis-Sound-Manager`, `mouse-protocol`, `steelseriesgg-rs`, `rivalcfg`) — ready for Phase 2 implementation + `SafetyFirewall` allowlisting + test coverage.
- `NEEDS_LIVE_GG_CAPTURE`: UI control present in official GG `settings.html` / migrations, but exact wire opcodes or payload offsets are missing/incomplete in static sources; queued for Phase 2 Frida `hid.dll` live capture against `SteelSeriesEngine.exe`.
- `BLOCKED_BY_SAFETY`: Permanently forbidden under the physical anti-brick boundary (bootloader PIDs, firmware writes/downgrades, factory reset opcodes, Nova Pro Sonar hijack opcodes).

---

## Permanent Anti-Brick Safety Boundaries (`BLOCKED_BY_SAFETY`)

1. **Blocked SteelSeries Bootloader PIDs (`SafetyFirewall` `BOOTLOADER_PID_BLOCKED`):**
   `0x12E1` (Nova Pro Wireless), `0x150E` (QcK Prism Cloth XL), `0x1645` / `0x1647` (Apex Pro TKL Wireless Gen 3 Dongle / Wired), `0x1853` / `0x1855` (Aerox 5 Wireless Dongle / Mouse), `0x1891` / `0x1893` (Aerox 3 Wireless Gen 2 Dongle / Mouse), `0x1A06` (Arena 9).
2. **Firmware Modification Prohibited Across All Vendors:** Zero firmware update/downgrade/version-changing commands. Note: GG's local SQLite catalog currently records `fw_incompatible=1` on `arena_9` — Arena 9 firmware/recovery must NEVER be touched.
3. **Factory Reset Opcodes Permanently Denied:** `0x91` / `0xD1` (`mouse-aerox3-gen2`), `0x41` / `0x01` (`keyboard-apex-pro-gen3`).
4. **Arctis Nova Pro Wireless Sonar Hijack Permanently Blocked:** `0x8D 0x01` and `0x49 0x01` (`SONAR_HIJACK_BLOCKED`) — keeps hardware volume/DAC control intact and avoids leaving Base Station stranded in software-ChatMix mode.
5. **Static Audit Hygiene:** Zero `.edevice` decryption and zero file mutations under `C:\Program Files\SteelSeries\GG` or `C:\ProgramData\SteelSeries`.

---

## 1. Apex Pro TKL Wireless Gen 3 (ISO UK)

- **PIDs:** `0x1644` (2.4 GHz Dongle) / `0x1646` (Wired USB)
- **Local Installed FW (GG DB):** `3.24.1/3.24.1` (Keyboard), `3.24.1/3.24.1/3.24.1` (Dongle)
- **Bootloaders (`BLOCKED_BY_SAFETY`):** `0x1645` (Dongle), `0x1647` (Keyboard)
- **Driver / Codec:** `packages/drivers/src/apex-pro-gen3/apex-pro-gen3-driver.ts`, `schema19-codec.ts`

| Feature / GG Control | Current Wire / Codec Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Connection & battery / sleep detection | `0xBC`, `0xD2` (wireless), `0x92` (wired) + NACK handling | `VERIFIED_IMPLEMENTED` | Keep; verify live against GG idle transitions |
| Schema 19 onboard slot read (`1..5`) | `0x83` feature (`ns=0x03 file 1..5` wired, `ns=0x01 file 11..15` wireless), 12,288 B + CRC-32 IEEE | `VERIFIED_IMPLEMENTED` | Keep |
| Onboard slot commit & readback | Backup -> `0x02`/`0x42` erase, `0x03`/`0x43` 512 B blocks, `0xA6`/`0xE6` validate -> byte-for-byte readback | `VERIFIED_IMPLEMENTED` | Keep |
| Active profile slot switch + persist | `0x53`/`0x13` select + `0x68`/`0x28` persist (`0..4` zero-based) | `VERIFIED_IMPLEMENTED` | Keep |
| Live per-key primary & secondary actuation | `0x6F`/`0x2F` layer `0` & `1`, 40-step table (`0.1..4.0 mm`) matching FW `>= 3.22.0` migration | `VERIFIED_IMPLEMENTED` | Keep |
| Live per-key Rapid Trigger & sensitivity | `0x76`/`0x36` toggle, `0x77`/`0x37` sensitivity (`1..40`) | `VERIFIED_IMPLEMENTED` | Keep |
| Live Protection Mode & Rapid Tap (SOCD) | `0x54` protection toggle; `0x57` + `0x58` pairs (`<= 10`) | `VERIFIED_IMPLEMENTED` | Keep |
| Temporary live RGB & release | `0x61`/`0x21` feature + `0x62`/`0x22` output release | `VERIFIED_IMPLEMENTED` | Keep |
| Temporary OLED draw (128x40, 640 B) & restore | `0x4A`/`0x0A` feature + `0x4B`/`0x0B` feature restore | `VERIFIED_IMPLEMENTED` | Keep |
| Schema 19 fields (`pollingByte`, `protectionDurationMs`, `primaryBindings`, `fnMetaBindings`, `dualActuation <= 8`, `oledBitmap640`, `rapidTapPairs`) | Decoded & patched cleanly in `schema19-codec.ts` while preserving `0x71` macro bindings | `VERIFIED_IMPLEMENTED` | Keep |
| Physical layout & region query | `0xF2` (layout: US/EU/JP) and `0xF5` (region) documented in `steelseriesgg-rs` for 2022/2023 Apex | `STATIC_VERIFIED_MISSING` | Confirm wireless/Gen 3 support in live GG init capture; add read-only ISO UK verification |
| Persistent default OLED write (`0x4C` / `0x0C`) | Mentioned in `OpenGG` / GG templates (`oled` persistent vs temp) | `NEEDS_LIVE_GG_CAPTURE` | Capture OLED save flow in GG via Frida (`WriteFile` / `HidD_SetFeature`) |
| Sleep timer (`sleepTimer`) | Present in GG `settings.html`; not yet decoded in `schema19-codec.ts` or live opcodes | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Sleep Timer change via Frida |
| Illumination Smart Mode (`illuminationSmartMode`) | Present in GG `settings.html` | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Smart Illumination toggle via Frida |
| Low Battery Lighting Mode (`lowBatteryLightingMode`) | Present in GG `settings.html` | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Low Battery Lighting setting via Frida |
| Onboard RGB / Lock-key brightness inside Schema 19 | Noted in `steelseriesgg-rs/src/commands/gen3_profile.rs` (`lighting.lock_keys_brightness`); unknown offsets inside Gen 3 Schema 19 | `NEEDS_LIVE_GG_CAPTURE` | Capture GG profile save changing lighting effects & lock-key brightness |
| Device factory reset (`0x41` / `0x01`) | Denied by `APEX_GEN3_DENY` | `BLOCKED_BY_SAFETY` | Never allow |

---

## 2. Aerox 3 Wireless Gen 2

- **PIDs:** `0x1890` (2.4 GHz Dongle) / `0x1892` (Wired USB)
- **Local Installed FW (GG DB):** `1.1.6` (Mouse), `1.1.6/1.1.6/1.1.6` (Dongle)
- **Bootloaders (`BLOCKED_BY_SAFETY`):** `0x1891` (Dongle), `0x1893` (Mouse)
- **Driver:** `packages/drivers/src/aerox3-gen2/aerox3-gen2-driver.ts`

| Feature / GG Control | Current Wire / Codec Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Firmware & Battery read + async updates | `0x90`/`0xD0` firmware; `0x92`/`0xD2` battery + sleep NACK | `VERIFIED_IMPLEMENTED` | Keep |
| Polling rate read & write (`125..4000 Hz`) | `0xAB`/`0xEB` read; `0x2B`/`0x6B` write (wired capped `1000 Hz`) | `VERIFIED_IMPLEMENTED` | Keep |
| Button map read & write (8 slots) | `0xAA`/`0xEA` read; `0x2A`/`0x6A` write with Left Click `0x01` guard | `VERIFIED_IMPLEMENTED` | Keep |
| DPI read & write (5 stages X/Y + LOD) | `0xAD`/`0xED` read; `0x2D`/`0x6D` write (`100..26000` step `100`) | `VERIFIED_IMPLEMENTED` | Keep |
| Static 3-zone RGB | `0x21`/`0x61` `0x01 <zone 0..2> <r> <g> <b>` | `VERIFIED_IMPLEMENTED` | Keep |
| Dim timer (`0..1200 s`) | `0x23`/`0x63 0x0F 0x01 0x00 0x00 <ms LE24>` | `VERIFIED_IMPLEMENTED` | Keep |
| High efficiency mode toggle | `0x28`/`0x68 <0\|1>` | `VERIFIED_IMPLEMENTED` | Keep |
| Onboard Flash Commit | `0x11`/`0x51 0x00` | `VERIFIED_IMPLEMENTED` | Keep |
| Readback ops in `SafetyFirewall` allowlist (`0xA8`/`0xE8` high efficiency implemented; `0xA3`/`0xE3`, `0x95`/`0xD5` pending live reply verification) | `readHighEfficiencyMode()` (`0xE8`/`0xA8`) implemented in `Aerox3Gen2Driver`; `0xA3`/`0xE3`, `0x95`/`0xD5` allowlisted in `SafetyFirewall` | `STATIC_VERIFIED_MISSING` / `VERIFIED_IMPLEMENTED` | Verify `0xA3`/`0xE3` and `0x95`/`0xD5` reply layouts via elevated GG capture before wiring UI |
| Wireless stability (`0x15` / `0x55`) | Allowlisted in `SafetyFirewall`; `0x15` documented in `mouse-protocol/aerox-3-wireless-gen2.ts`, payload params unverified | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Connection Optimization / Wireless Stability payload via Frida |
| Global Illumination Brightness & Smart Mode (`0x23`? / `0x25` / `0x65`) | GG `settings.html` shows Global Brightness & Smart Mode; `mouse-protocol` notes `0x23`/`0xA3` and idle `0x25` | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Brightness, Dim, Sleep, and Smart Mode toggles via Frida |
| Sleep timer | Present in GG `settings.html`; separate payload from `0x23` (`0x25` / `0x29`?) unconfirmed on Gen 2 | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Sleep Timer change via Frida |
| Prism effect (`0x24`) & Color spin read (`0xBE`) | Listed in `mouse-protocol`; `0x24`/`0x64` already allowlisted in `SafetyFirewall`, byte format unverified | `NEEDS_LIVE_GG_CAPTURE` | Capture GG multi-zone/reactive/breathing RGB effects via Frida |
| Angle snapping, mouse rotation, scroll jump, accel/decel (`0x16`/`0x17`, reads `0x96`/`0x97`) | Documented by opcode family in `mouse-protocol` and present in GG `settings.html`; exact sensor bytes needed | `NEEDS_LIVE_GG_CAPTURE` | Toggle Angle Snapping, Accel/Decel, Scroll Jump, Rotation in GG under Frida |
| Factory reset (`0x91` / `0xD1`) | Denied by `AEROX3_GEN2_DENY` | `BLOCKED_BY_SAFETY` | Never allow |

---

## 3. Aerox 5 Wireless

- **PIDs:** `0x1852` (2.4 GHz Dongle) / `0x1854` (Wired USB)
- **Local Installed FW (GG DB):** `0.0.0/1.11.4` (Mouse), `1.11.4/1.11.4` (Dongle)
- **Bootloaders (`BLOCKED_BY_SAFETY`):** `0x1853` (Dongle), `0x1855` (Mouse)
- **Driver:** `packages/drivers/src/aerox5/aerox5-driver.ts`

| Feature / GG Control | Current Wire / Codec Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Firmware & Battery read + async events | `0x90`/`0xD0` firmware; `0x92`/`0xD2` coarse 5% battery + charging bit | `VERIFIED_IMPLEMENTED` | Keep |
| Polling rate write (`125..1000 Hz`, write-only) | `0x2B`/`0x6B` `{1000:0, 500:1, 250:2, 125:3}` | `VERIFIED_IMPLEMENTED` | Keep |
| DPI stage write (`1..5` stages, `100..18000`) | `0x2D`/`0x6D` TrueMove Air LUT | `VERIFIED_IMPLEMENTED` | Keep |
| 3-zone RGB + Rainbow + Reactive + Startup lighting | `0x21`/`0x61`, `0x22`/`0x62 0xFF`, `0x26`/`0x66`, `0x27`/`0x67` | `VERIFIED_IMPLEMENTED` | Keep |
| Button mapping (11 slots) | `0x2A`/`0x6A` (55 B) with Left Click `0x01` guard | `VERIFIED_IMPLEMENTED` | Keep |
| Dim timer (`0..1200 s`) & Sleep timer (`0..20 m`) | `0x23`/`0x63` & `0x29`/`0x69` (LE24 ms) | `VERIFIED_IMPLEMENTED` | Keep |
| Onboard Flash Commit | `0x11`/`0x51 0x00` | `VERIFIED_IMPLEMENTED` | Keep |
| Global Illumination Brightness (`global_brightness`) | Present in GG `settings.html` (`aerox_5_wireless`); absent from `rivalcfg` Aerox 5 Wireless profile | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Global Brightness slider via Frida |
| Battery Performance V4 / Low Power Game Mode (LPGM) & Illumination Smart Mode | Present in GG `settings.html` (`highEfficiency` / LPGM / Smart Mode) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG High Efficiency / LPGM & Smart Mode toggles via Frida |
| Angle Snapping (`0..10`), Acceleration / Deceleration (`exact_accel`, `exact_aim`) | Present in GG `settings.html`; not yet decoded in `mouse-protocol` or `rivalcfg` for `0x1852`/`0x1854` | `NEEDS_LIVE_GG_CAPTURE` | Capture GG sensor sliders (`Angle Snapping`, `Acceleration`, `Deceleration`) via Frida |
| Reactive Color Randomization | Present in GG `settings.html`; static color `0x26`/`0x66` only in `rivalcfg` | `NEEDS_LIVE_GG_CAPTURE` | Capture GG randomized reactive color packet via Frida |
| Check for undocumented readbacks on FW `1.11.4` | Currently treated as write-only except battery/FW | `NEEDS_LIVE_GG_CAPTURE` | Observe GG startup sync packets on `0x1852`/`0x1854` via Frida |

---

## 4. Arctis Nova Pro Wireless

- **PID:** `0x12E0` (PC/PS Base Station TX; `ReportID 0x06` commands, `ReportID 0x07` async events)
- **Local Installed FW (GG DB):** `0.3.82/1.29.27/0.0.0/0.0.0`
- **Bootloader (`BLOCKED_BY_SAFETY`):** `0x12E1`
- **Driver:** `packages/drivers/src/nova-pro/nova-pro-driver.ts`

### 4.1 Feature Audit Table

| Feature / GG Control | Current Wire / Codec Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Status query (`0x06 0xB0`), `0x20` readback, `0x80` UX readback, & async events (`0x07 0xB7`, `0x07 0x25`) | Full decode of `0xB0` (BT startup/call/mode + battery + auto-off enum), `0x20` (`volume`, `gain`, `eqPreset`, `eqBandsDb[6..15]`, `micVolume`, `sidetone`, `lineOutMode`, `streamMix`), and optional `0x80` UX readback (`oledBrightness`, `oledDimTimer`, `homeScreenType`) | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware + elevated GG capture |
| Audio gain (`0x06 0x27`: `0x01` low, `0x02` high) | Implemented (`setGainMode`) | `VERIFIED_IMPLEMENTED` | Keep |
| Wireless 2.4G mode (`0x06 0xC3`: `0x00` speed, `0x01` range) | Implemented (`setWirelessSpeedMode`) | `VERIFIED_IMPLEMENTED` | Keep |
| ANC / Transparency (`0x06 0xBD`, `0x06 0xB9`) & Sidetone (`0x06 0x39`) | Implemented (`setAncMode`, `setSidetone`) | `VERIFIED_IMPLEMENTED` | Keep |
| Muted Mic LED Brightness (`0x06 0xBF`, `1..10`) & OLED Brightness (`0x06 0x85`, `1..10`) | Implemented (`setMicLedBrightness`, `setOledBrightness`) | `VERIFIED_IMPLEMENTED` | Note: verify `0xBF` vs `SafetyFirewall` |
| Base Station OLED 128x64 draw (`0x93` feature strips) & restore (`0x95` output) | Implemented (`drawBaseStationOled`, `restoreBaseStationOled`) | `VERIFIED_IMPLEMENTED` | Keep |
| Line-Out mode (`0x06 0x43`) | **Fixed (Stage 2B):** Now sends `0x01` (speaker) / `0x02` (stream) and enforces `1..2` in `SafetyFirewall` | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Auto-off inactivity timer (`0x06 0xC1`) | **Fixed (Stage 2B):** Now encodes/decodes discrete Base Station enum (`0..6` -> `[0, 1, 5, 10, 15, 30, 60]` min) with HeroUI discrete buttons & `SafetyFirewall` bounds `0..6` | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Mic volume (`0x06 0x37`) | **Fixed (Stage 2B):** Now clamps `1..10` (`0x01..0x0A`) in driver, `SafetyFirewall`, and HeroUI slider | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Custom 10-band EQ (`0x06 0x33`) & Preset (`0x06 0x2E`) | **Fixed (Stage 2B):** `setEqPreset` supports `0..4` (`4 = Custom`); `setCustomEq` switches preset to `0x2E 0x04` inside `gate.runExclusive` so DAC audio reflects curve | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Audio readback `0x06 0x20` EQ band offset & full readback | **Fixed (Stage 2B):** Reads `eqBandsDb` from `eqReply.data[6..15]` plus `gainMode`, `eqPreset`, `micVolume`, `sidetoneLevel`, `lineOutMode`, `lineOutStreamMix` | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Bluetooth Default Power-up (`0x06 0xB2 <0\|1>`) | **Implemented (Stage 2B):** `setBluetoothStartup`, `SafetyFirewall` `0..1`, HeroUI v3 toggle | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Bluetooth Call Auto-Mute (`0x06 0xB3 <0\|1\|2>`) | **Implemented (Stage 2B):** `setBluetoothCallAutoMode` (`none`/`attenuate12db`/`mute`), `SafetyFirewall` `0..2`, HeroUI v3 selector | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Base Station Home Screen Type (`0x06 0x89 <0\|1>`) | **Implemented (Stage 2B):** `setHomeScreenType` (`detailed`/`simple`), `SafetyFirewall` `0..1`, HeroUI v3 toggle | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| Line-Out Stream Mix Volumes (`0x06 0x47 <L> <R> <aux> <mic>`) | **Implemented (Stage 2B):** `setLineOutStreamMix`, `SafetyFirewall` `0..100`, HeroUI v3 sliders when `line_out == stream` | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| UX Settings Readback (`0x06 0x80`) | **Implemented (Stage 2B):** `readStatus()` queries `0x80` (`oledDimTimer`, `oledBrightness`, `homeScreenType`), `SafetyFirewall` allowlisted | `VERIFIED_IMPLEMENTED` | Live-confirm on hardware |
| OLED Screen Idle Dim Timeout write opcode | Visible in GG `settings.html` (`screenIdleProps`) and `0x80` readback byte `1`, write opcode not in ASM settings list | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Screen Idle Timeout change via Frida |
| Save/commit opcode (`0x06 0x09` if used) & Sonar off | Ensure DAC stays in hardware mode without triggering Sonar hijack | `NEEDS_LIVE_GG_CAPTURE` | Confirm via Frida whether `0x06 0x09` is sent by GG on setting changes |
| Sonar / ChatMix Hijack (`0x8D 0x01`, `0x49 0x01`) | Denied by `SafetyFirewall` (`SONAR_HIJACK_BLOCKED`) | `BLOCKED_BY_SAFETY` | Never allow |

---

## 5. QcK Prism Cloth XL

- **PID:** `0x150D`
- **Local Installed FW (GG DB):** `1.2.0.0`
- **Bootloader (`BLOCKED_BY_SAFETY`):** `0x150E`
- **Driver:** `packages/drivers/src/qck-prism/qck-prism-driver.ts`

| Feature / GG Control | Current Wire / Codec Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Dual-zone RGB static & software animations | Sends 524 B `0x0E` feature packet (`zone1` + `zone2`) followed by `0x0D` output commit | `VERIFIED_IMPLEMENTED` | Keep |
| Global Brightness (`0..255`) | Present in GG `settings.html` (`global_brightness`); OpenRGB always writes full color without separate brightness field | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Global Brightness slider packets on `0x150D` via Frida |
| Native Onboard ColorShift / Gradient (`effect_0`, `effect_1`: `type`, `speed`, multi-stop `colors`, `positions`) | Present in GG `qck_prism_cloth.migration` & `settings.html`; `QckPrismDriver` currently simulates effects only in browser software scheduler | `NEEDS_LIVE_GG_CAPTURE` | Capture `0x0E` feature report diffs across ColorShift / Steady / Multi-color Gradient in GG via Frida and add hardware-native codec |
| Any opcode other than `0x0E` (feature) / `0x0D` (output) | Locked down in `SafetyFirewall` (`checkQckPrismWrite`) | `BLOCKED_BY_SAFETY` | Expand only after verified live GG capture |

---

## 6. Arena 9

- **PID:** `0x1A05` (Runtime USB, listed as `fw_incompatible=1` in GG DB snapshot!) / `0x1A02` (alt)
- **Local Installed FW (GG DB):** `2.7.11/2.2.17/2.0.76/2.0.35/0.0.0/2.16.3/0.0.0`
- **Bootloader (`BLOCKED_BY_SAFETY`):** `0x1A06`
- **Current Guard:** `WAVE3_WRITE_LOCKED` in `SafetyFirewall`; zero runtime protocol coverage in OSS repos.

| Feature / GG Control (from GG `settings.html` & `arena_9.migration`) | Current Status | Tag | Phase 2 Action |
| --- | --- | --- | --- |
| Multi-zone Prism RGB Lighting (`lightingPalette`) | Locked (`WAVE3_WRITE_LOCKED`) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG RGB color/effect writes on `0x1A05` via Frida |
| 10-Band Hardware EQ | Locked (`WAVE3_WRITE_LOCKED`) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG EQ sliders + preset writes via Frida |
| Inactivity Lighting Timeout | Locked (`WAVE3_WRITE_LOCKED`) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG lighting idle timeout changes via Frida |
| OLED Screen Active Brightness & Idle Dim Timeout | Locked (`WAVE3_WRITE_LOCKED`) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG OLED brightness & screen dim sliders via Frida |
| Surround Upmix (`2.0` vs `5.1`) & Surround Channel Volumes | Locked (`WAVE3_WRITE_LOCKED`) | `NEEDS_LIVE_GG_CAPTURE` | Capture GG Surround Upmix toggle & channel volume sliders via Frida |
| Read-only status/init handshake | Not implemented | `NEEDS_LIVE_GG_CAPTURE` | Capture GG startup queries on `0x1A05` and selectively unlock safe allowlisted opcodes in `SafetyFirewall` |
| Bootloader (`0x1A06`) & firmware modification | Permanently blocked (`BOOTLOADER_PID_BLOCKED`, `fw_incompatible=1` observed) | `BLOCKED_BY_SAFETY` | Never allow |

---

## Phase 2 Live Frida `hid.dll` Capture Plan (`SteelSeriesEngine.exe`)

- **Tooling Ready:** `frida 17.31.1` / `frida-tools 14.13.2` installed (`--user`).
- **Hook Targets (`hid.dll` + `kernel32.dll` inside `SteelSeriesEngine.exe`):**
  1. `HidD_SetFeature` / `HidD_GetFeature` (capturing `HIDP_CAPS`/path-to-PID mapping + raw buffer bytes)
  2. `WriteFile` / `ReadFile` (filtering handles opened via `CreateFileW` on `\\?\hid#vid_1038&pid_<TARGET_PID>...`)
- **Capture Sequence (Device-by-Device with Controlled Single-Setting Toggles):**
  1. **Arctis Nova Pro Wireless (`0x12E0`)**: Startup readbacks (`0xB0`, `0x20`, `0x80`), Line-Out speaker/stream (`0x43`), Auto-off enum (`0xC1`), Mic vol (`0x37`), Custom EQ (`0x33` + `0x2E`), OLED Idle Dim Timeout, `0x09` save if present.
  2. **Apex Pro TKL Wireless Gen 3 (`0x1644`/`0x1646`)**: Startup `0xF2`/`0xF5`, Sleep Timer, Illumination Smart Mode, Low Battery Lighting Mode, Persistent OLED (`0x4C`), Lock-key brightness & onboard RGB save.
  3. **Aerox 3 Wireless Gen 2 (`0x1890`/`0x1892`)**: Global Brightness, Smart Mode, Sleep Timer, Connection Optimization (`0x15`), Prism RGB (`0x24`), Color Spin (`0xBE`), Angle Snapping / Rotation / Scroll Jump / Accel (`0x16`/`0x17`).
  4. **Aerox 5 Wireless (`0x1852`/`0x1854`)**: Global Brightness, LPGM / High Efficiency, Smart Mode, Angle Snapping, ExactAccel / ExactAim, Reactive Randomize.
  5. **QcK Prism Cloth XL (`0x150D`)**: Global Brightness & ColorShift / Multi-stop Gradient `0x0E` payloads.
  6. **Arena 9 (`0x1A05`)**: Startup handshake + RGB, 10-band EQ, Inactivity lighting timeout, OLED brightness/idle dim, Surround Upmix & channel volumes.
- **Anti-Contention Rule:** Before running `webGG` live hardware verification in Chromium after Frida capture completes, cleanly terminate/pause any active capture script and verify whether `SteelSeriesEngine.exe` must be stopped for exclusive HID access (note: WebHID and GG conflict rules apply per device).
