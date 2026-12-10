---
name: webgg-hid-protocol
description: SteelSeries WebHID protocol, VID/PID catalog, usagePages, battery/DPI codecs, 0xFFC1 async events, 4-topology hot-plug state machine, SafetyFirewall, and ChannelGate serialization rules for webGG.
---

# webGG SteelSeries WebHID Protocol Skill

Use this skill for all driver, codec, transport, registry, and hardware-safety work in `webGG`. Studying, adapting, or porting code from `references/` and auditing `C:\Program Files\SteelSeries\GG` (static REA + live read-only protocol capture) are permitted per `AGENTS.md`, while the physical anti-brick boundary (zero bootloader writes and zero firmware version modification across all vendors, plus factory-reset and Nova Pro Sonar-hijack blocks) remains non-negotiable.

## 1. Vendor & Dual-PID Hardware Catalog (`VID = 0x1038`)

| Device | Family ID | Wireless / Base PID | Wired PID | Control (`0xFFC0`) | Secondary Channel | Bootloader PIDs (Blocked) |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **Aerox 3 Wireless Gen 2** | `mouse-aerox3-gen2` | `0x1890` *(2.4 GHz)* | `0x1892` *(USB-C)* | `ID 0x00` (64 / 64 / 512 B) | `0xFFC1` (In 64 B) | `0x1891`, `0x1893` |
| **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `keyboard-apex-pro-gen3` | `0x1644` *(2.4 GHz)* | `0x1646` *(USB-C)* | `ID 0x00` (64 / 64 / 641 B) | `0xFFC1` (In 64 B) | `0x1645`, `0x1647` |
| **Aerox 5 Wireless** | `mouse-aerox5-wireless` | `0x1852` *(2.4 GHz)* | `0x1854` *(USB-C)* | `ID 0x00` (64 / 64 / 512 B) | `0xFFC1` (In 64 B) | `0x1853`, `0x1855` |
| **Arctis Nova Pro Wireless (PC/PS)** | `headset-nova-pro` | `0x12E0` *(Base Station)* | — | `ID 0x06` (63 / 63 / 1023 B) | `0xFF00` `ID 0x07` (63 / 63 / 63 B) | `0x12E1` |
| **SteelSeries Arena 9** | `audio-arena-9` | `0x1A05` *(USB Base Station)* | `0x1A02` *(Secondary USB)* | `ID 0x06` (63 / 63 / 520 B) | `0xFF00` `ID 0x07` (63 / 63 / none) | `0x1A06` |
| **SteelSeries QcK Prism Cloth XL** | `mousemat-qck-prism` | — | `0x150D` *(USB)* | `ID 0x00` (64 / 64 / 524 B) | None | `0x150E` |

### Usage Pages & Channel Resolution
- `0xFFC0` (`usage = 0x0001`): Primary `control` channel (commands, ACK replies, feature reports).
- `0xFFC1` (`usage = 0x0001`): `asyncEvent` input-only push channel (mice & keyboards).
- `0xFF00` (any vendor usage): `novaSync` secondary channel (`ReportID 0x07` on `0x12E0` Nova Pro and `0x1A05` Arena 9).
- Always pad outbound payloads to the exact descriptor report byte length (`padPayload`), because Windows `hid.dll` silently drops under/oversized reports.

## 2. Verified Battery Decoding (`classifyBatteryReply`)

- **Apex Pro TKL Gen 3 (`0x1644` / `0x1646`):**
  - Wireless connection check `0xBC`: `[0xBC, 0x01]` = awake/connected; `[0xBC, 0x00]` = sleeping/disconnected (short-circuit before sending `0xD2`).
  - Battery query `0xD2` (wireless) / `0x92` (wired):
    - Sleep NACKs: `[0x40, 0x0F, ...]` (Gen 3 wireless sleep/transport NACK) or `[0x40, 0xFF, ...]` or `rawByte === 0xFF` -> `{ kind: "sleeping" }`.
    - Payload `rawByte = (b0 === 0xD2 || b0 === 0x92) ? b1 : b0`.
    - `isCharging = Boolean(rawByte & 0x80)`, `step = rawByte & 0x7F`.
    - Valid steps `1..21`: **`percent = Math.min(100, (step - 1) * 5)`** (hardware-verified against OLED: `0x05 == 20%`, `0x85 == 20% charging`, `0x15 == 100%`, `0x01 == 0%`). Step `0` or `> 21` is invalid.
    - Note: trailing bytes `2..5` (e.g. `32 34 2e 31` `"24.1"`) are stale firmware buffer tail and MUST be ignored.
- **Aerox 3 Wireless Gen 2 (`0x1890` / `0x1892`):**
  - Query `0xD2` (wireless) / `0x92` (wired); sleep NACK `[0x40, 0xFF, ...]` or `[0xD2, 0xFF, ...]` or `0xFF` -> `{ kind: "sleeping" }`.
  - Echoed reply `[0xD2|0x92, status, level, ...]` (or un-echoed `[status, level]`): `level` is direct percent (`0..100`, or `level & 0x7F` if `0x80` charging bit is set in `level`), `rawStatus` encodes charge state (`0x01` charging on USB-C, `0x00` discharging on 2.4 GHz; `isCharging = rawStatus === 0x01 || Boolean(rawStatus & 0x80) || Boolean(rawLevel & 0x80)`).
- **Aerox 5 Wireless (`0x1852` / `0x1854`):**
  - `0xD2`/`0x92`: 5%-step encoding `((byte & 0x7F) - 1) * 5` + `0x80` charging bit; `[0x40, 0xFF, ...]` is sleep NACK.
- **Arctis Nova Pro (`0x12E0`):**
  - `ReportID 0x06`, opcode `0xB0`: `payload[5]` headset battery, `payload[6]` dock battery, `payload[14]` power state (`0x01` off, `0x02` cable, `0x08` on).

## 3. Aerox 3 Gen 2 `0xED` / `0xAD` DPI Readback (`writeOnlyDpi = false`)

- Aerox 3 Gen 2 supports live `1..5` stage DPI readback via `0xED` (wireless `0x1890`) and `0xAD` (wired `0x1892`):
  - Reply format: `[0xAD|0xED, count, activeIndex, ...count × 5 B]`
  - `count` in `1..5`, `activeIndex` in `0..count - 1`, payload length `>= 3 + count * 5`.
  - Each 5-byte stage: `x` (`uint16 LE`), `y` (`uint16 LE`), `lod` (`uint8`), with `100 <= x, y <= 26000`.
- Polling readback (`0xAB`/`0xEB`) and 8×5 B button map readback (`0xAA`/`0xEA`) are also 100% readable across wired and wireless.

## 4. `0xFFC1` Async Hardware Events (`parseAsyncHardwareEvent`)

| Opcode | Event Kind | Payload & Semantics |
| :---: | :--- | :--- |
| `0x12` | `battery` | `[0x12, status, percent]` — unsolicited battery level (`percent <= 100`) & charging state (`status === 0x01` or `status & 0x80`) |
| `0x2E` | `dpiStageChanged` | `[0x2E, activeIndex]` — hardware DPI button stage change |
| `0x2F` | `pollingChanged` | `[0x2F, profileIndex]` — hardware polling rate change |
| `0x3C` | `wirelessConnection` | `[0x3C, state]` — wireless link state (`state === 0x01` connected) |

*(Note: `0x92` battery push frames may also arrive on `0xFFC1` when polling-free updates emit from `0x1892`.)*

## 5. 4-Topology Dual-PID Hot-Plug Rules (`LogicalDeviceManager`)

Dual-PID devices (`0x1890`/`0x1892`, `0x1644`/`0x1646`, `0x1852`/`0x1854`, `0x1A05`/`0x1A02`) map to one logical device (`logicalId = entry.family`) with priority `["wired", "baseStation", "wireless"]`:

1. **Topology 1 — Wired Only:** Only the USB-C/wired PID is attached (`activeMode = "wired"`).
2. **Topology 2 — Wireless / Base Only:** Only the 2.4 GHz dongle or base station PID is attached (`activeMode = "wireless"` or `"baseStation"`). Handle sleep NACKs cleanly without timeouts.
3. **Topology 3 — Dual-Connected (Wired + Wireless Simultaneously):** `LogicalDeviceManager` merges both transports into one card and defaults to `"wired"` unless `manuallySelected` is set. Manual `[USB-C / 2.4 GHz]` switching from `"wired"` to `"wireless"` on `hasReceiverCacheWarning: true` (`keyboard-apex-pro-gen3`) triggers `cacheSyncWarning: true` because wired writes (`ns 0x03`) do NOT update the dongle cache (`ns 0x01`) — re-read from the active transport!
4. **Topology 4 — Hot-Plug Connect / Disconnect Transitions:**
   - Subscribe to `navigator.hid` `connect` / `disconnect` events filtered by `VID = 0x1038` (`subscribeWebHidHotplug`), and map sibling PIDs via `resolveSiblingModePid`.
   - Attaching `"wired"` while `"wireless"` is active auto-promotes `"wired"` unless the user manually pinned `"wireless"`.
   - Detaching the active mode resets `manuallySelected = false` and falls back to the remaining connected sibling mode (`pickDefaultMode`), or removes the logical device when zero transports remain.

## 6. `SafetyFirewall` & `ChannelGate` Serialization

- **`SafetyFirewall` (`packages/core/src/safety/safety-firewall.ts`):**
  - Blocks all 9 bootloader PIDs globally (`BOOTLOADER_PID_BLOCKED`).
  - Blocks unregistered PIDs (`UNREGISTERED_DEVICE`) and locks Wave 3+ devices (`WAVE3_WRITE_LOCKED`).
  - Enforces wired vs wireless opcode mode separation (e.g., rejects `0xED` on `0x1892` and `0xAD` on `0x1890`).
  - Blocks factory reset (`0x91`/`0xD1`, `0x41`/`0x01`) and Nova Pro Sonar hijack (`0x8D 0x01`, `0x49 0x01`).
  - Enforces Apex Pro Gen 3 flash namespace/fileId binding (`0x1646` wired -> `ns=0x03, file 1..5`; `0x1644` wireless -> `0x42/0x43` on `ns=0x03, file 1..5`, `0x02/0x03/0x83` on `ns=0x01, file 11..15 [0x0B..0x0F]`, block geometry `512 B`, block-0 `Schema === 19`).
- **`ChannelGate` + `PacketDemuxer`:**
  - Serializes all commands per device (`runExclusive` mutex + monotonic clock).
  - Runs `SafetyFirewall` **before** any RGB release (`0x62`/`0x22` + `>=31 ms`) or transport call.
  - Enforces inter-command pacing (`>=31 ms` Gen 3, `>=50 ms` Nova Pro, `300 ms` settle after Aerox 3 polling write).
  - Arms `PacketDemuxer` matcher **before** `sendOutput`/`sendFeature`, routing unmatched frames to `onUnsolicited`.
  - Flash commits MUST be triggered strictly by explicit manual user confirmation after IndexedDB backup + Schema 19 / CRC-32 validation + byte-for-byte readback verification.
