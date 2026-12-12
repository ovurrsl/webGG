# Sensei Pro & Rival Pro (8K UWB) — Tersine Mühendislik (REA) Protokol Referansı ve `WebGG` Devir Dokümanı

**Tarih:** 2026-12-12  
**Durum:** Kalıcı Arşiv + `feat/sensei-rival-pro-8k` Dalında Üretime Hazır Entegrasyon  
**Kalıcı RE Arşivi (Bu Sohbet Silinse Bile Korunur):** `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re`  
- Master Rapor: `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\docs\00-MASTER-RAPOR.md`  
- WebHID Protokol & Cihaz Matrisi: `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\docs\02-webhid-protokol-ve-cihaz-matrisi\README.md`  
- Makine-Okunur Spesifikasyonlar:  
  - `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\specs\protocol\devices.json`  
  - `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\specs\protocol\hid-descriptors.json`  
  - `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\specs\protocol\commands.json`  
- Üretim Paket & WebP / FW Arşivi: `C:\Users\ovurr\.gemini\antigravity\scratch\steelseries-gg-web-re\artifacts\bundles`

---

## 1. `WebGG` Sohbeti (`9fcaa6d8-52ff-48a6-8685-5112cdbfa3b1`) İçin Hızlı Entegrasyon Özeti

Tüm Sensei Pro / Sensei Pro Mini / Rival Pro / Rival Pro Mini desteği izole worktree **`C:\Users\ovurr\Desktop\webGG-sensei-rival`** içindeki **`feat/sensei-rival-pro-8k`** dalına temiz şekilde işlenmiş ve commitlenmiştir.  
Tüm `pnpm lint`, `pnpm turbo run typecheck test build --force`, `pnpm security:licenses`, `pnpm security:secrets` ve `pnpm test:e2e` (7/7 Playwright E2E) kapılarından sıfır hatayla geçmiştir.

### `C:\Users\ovurr\Desktop\webGG` İçine Birleştirme Komutları

`WebGG` sohbetinde açık uncommitted değişiklikler güvenle tamamlandıktan/commitlendikten sonra:

```powershell
Set-Location "C:\Users\ovurr\Desktop\webGG"
git merge feat/sensei-rival-pro-8k
pnpm install
pnpm turbo run typecheck test build --force; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
pnpm test:e2e; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

*(İş bittikten sonra worktree temizliği için: `git worktree remove C:\Users\ovurr\Desktop\webGG-sensei-rival`)*

---

## 2. USB VID/PID Kataloğu & Anti-Brick Bootloader Sınırı (`VID = 0x1038`)

| Rol | PID (Hex / Dec) | Taşıyıcı Modu | Not |
| :--- | :---: | :--- | :--- |
| **8K UWB Base Station** | `0x1880` (`6272`) | `baseStation` | Şarj yuvası yedek pil okuması destekler (`0x92 Byte[4]`) |
| **Base Station Bootloader** | `0x1881` (`6273`) | **BLOKLU** | `BOOTLOADER_PIDS` içinde küresel engelli (`BOOTLOADER_PID_BLOCKED`) |
| **8K UWB Travel Dongle** | `0x1882` (`6274`) | `wireless` | `chargerBatteryPercent = null` (`255`) |
| **Travel Dongle Bootloader** | `0x1883` (`6275`) | **BLOKLU** | `BOOTLOADER_PIDS` içinde küresel engelli (`BOOTLOADER_PID_BLOCKED`) |
| **Doğrudan USB-C Kablolu Fare** | `0x1884` (`6276`) | `wired` | Firmware HID tanımlayıcılarında mevcut; resmi GG Web filtresinde yok, `webGG` destekler |

### Paylaşımlı PID Otomatik Model ve Renk Çözümü (`0xC4` & `0xC3`)

- Dört model aynı 3 USB PID'yi paylaşır ve bağlantı sonrası `0xC4` / `0xC3` sorgularıyla ayırt edilir:
  - `0xC4` `Byte[2]`: `0 = Sensei Pro`, `1 = Sensei Pro Mini`, `2 = Rival Pro`, `3 = Rival Pro Mini`
  - `0xC3` `Byte[2]`: `0 = Black (Siyah)`, `1 = White (Beyaz)`
- `?preview=ui` modunda `Donanım` (`Overview`) vitrininde hem **Sensei Pro** (`0x1880` Base Station) hem **Rival Pro** (`0x1882` 8K Dongle) ayrı kartlar hâlinde sergilenir (`mouse-sensei-pro` ve `mouse-rival-pro`).

---

## 3. HID Koleksiyonları ve 64-Bayt Çerçeveleme (Framing)

- **`MAIN` Kontrol Kanalı (`0xFFC0 / 0x0001`, `Report ID = 0x00`):**
  - 64 Bayt Input (`0xF0`), 64 Bayt Output (`0xF1`), 512 Bayt Feature (`0xF2` — kullanılmaz, `SafetyFirewall` tarafından engellidir).
  - İstek (`Output`): `Byte[0] = opcode`, `Byte[1..63] = payload` (64 bayta sıfır dolgulu).
  - Yanıt (`Input`): `Byte[0] = echoedOpcode`, `Byte[1] = status (0x00)`, **`Byte[2..63] = payload`** *(Aerox 3'teki `Byte[1..]` yapısından kritik fark)*.
  - Kablolu / 8K Dongle / Base Station arasında `+0x40` kablosuz opcode kayması **YOKTUR**; tüm taşıyıcılarda aynı opcode'lar kullanılır.
- **`SYNC` Asenkron Olay Kanalı (`0xFFC1 / 0x0001`, `Report ID = 0x00`, 64 Bayt Input):**
  - Olaylarda veri **`Byte[1..63]`** ofsetinden başlar:
    - `0x12`: Pil olayı -> `Byte[1] = mouse% (255=uyku)`, `Byte[2] = isCharging (0|1)`, `Byte[3] = charger/dock% (255=yok)`
    - `0x2E`: Donanım DPI kademesi değişimi -> `Byte[1] = activeIndex (0..4)`
    - `0x2F`: Donanım Performans profili değişimi -> `Byte[1] = activeIndex (0..4)`
    - `0x3C`: Kablosuz link durumu -> `Byte[1] = isConnected (0=uyku/bağlantısız, 1=bağlı)`

---

## 4. Tam Opcode Tablosu (17 Okuma, 12 Yazma, 7 Yasaklı Anti-Brick Komut)

### A. Yasaklı Anti-Brick Opcode'lar (`SafetyFirewall` -> `FORBIDDEN_OPCODE`)

Aşağıdaki komutlar cihazlara firmware/DFU atmayı ve fabrika sıfırlamasını önlemek için `0x1880`, `0x1882`, `0x1884` üzerinde koşulsuz engellenmiştir:
- `0x01`: `fw_reset` (DFU)
- `0x02`: `fw_erase` (DFU)
- `0x03`: `fw_write_block` (DFU)
- `0x2C`: `polling_rate_highest` (DFU hazırlık komutu)
- `0x3D`: `fallback_mode` (DFU)
- `0x84`: `fw_crc` (DFU)
- `0xFD`: `factory_reset`
- Ek DFU-hazırlık kuralı: `0x19` (High Efficiency) komutu `battLimit < 5` veya `rateCode < 3` (örn. `[0x19, 0x00, 0x00, 0x00]`) değerleriyle reddedilir.

### B. İzinli Okuma Opcode'ları (`Bit 7 = 1`)

| Opcode | İsim | Yanıt Düzeni (`Byte[2..]`) |
| :---: | :--- | :--- |
| `0x90` | `read_fw_versions` | `[2..31]` Endpoint ASCII FW, `[32..61]` Mouse ASCII FW |
| `0xB0` | `read_serial_number` | İstek `[0xB0, fsId]` (`0`=endpoint, `1`=mouse); `[2..20]` ASCII SN |
| `0xC4` | `read_device_model` | `[2]` `0..3` (Sensei Pro / Mini / Rival Pro / Mini) |
| `0xC3` | `read_color_spin` | `[2]` `0=Black`, `1=White` |
| `0xBC` | `read_connection_status` | `[2]` `0=uyku/çevrimdışı`, `1=bağlı` |
| `0x92` | `read_battery_status` | `[2]` mouse% (`0..100` veya `255`), `[3]` charging (`0|1`), `[4]` dock% (`0..100` veya `255`) |
| `0xB4` | `read_batch_xy_resolution` | `[2]` numLevels (`1..5`), `[3]` activeIdx (`0..4`), `[4..33]` `5 × 6B [x:u16le, y:u16le, lodRaw:u8, ladRaw:u8]` |
| `0xAD` | `read_batch_polling_and_report_rate` | `[2]` numLevels (`1..5`), `[3]` activeIdx (`0..4`), `[4..13]` `5 × 2B [reportCode:u8, pollingCode:u8]` |
| `0xAA` | `read_button_mappings` | `[2..41]` `8 × 5B [fnCode:u8, key0, key1, key2, key3]` |
| `0x98` | `read_motion_sync` | `[2]` `0|1` |
| `0x9A` | `read_lan_mode` | `[2]` `0|1` |
| `0x9B` | `read_max_performance` | `[2]` `0|1` |
| `0xA5` | `read_led_indicator` | `[2]` `0=Polling×Report`, `1=Battery`, `2=Off` |
| `0x99` | `read_high_efficiency_mode` | `[2]=0x00`, `[3]=battLimit (5..20)`, `[4]=rateCode (3..7)` |
| `0xA9` | `read_sleep_timer` | `[2..5]` `u32le` ms (`60000..1200000`) |
| `0x96` | `read_scroll_jump` | `[2]=0x00`, `[3]=enabled (0|1)`, `[4..5]` `u16le` ms (`100..1500`) |
| `0x9C` | `read_click_response` | `[2..5]` `u32le` ms (`0..20`) |

### C. İzinli Yazma Opcode'ları & Parametre Kuralları (`Bit 7 = 0`)

| Opcode | İsim | İstek Düzeni (`Byte[1..]`) | Kritik Sınır / Zamanlama |
| :---: | :--- | :--- | :--- |
| `0x34` | `write_batch_xy_resolution` | `[1]=numLevels (1..5)`, `[2]=activeIdx (0..4)`, `[3..32]=5×6B` | DPI `1..65000` (`>42000` Overdrive); LOD/LAD raw `0..10` (`mm = 0.7 + raw*0.1`) |
| `0x2D` | `write_batch_polling_and_report_rate` | `[1]=numLevels (1..5)`, `[2]=activeIdx (0..4)`, `[3..12]=5×2B [report, polling]` | `0=8000, 1=4000, 2=2000, 3=1000, 4=500, 5=250, 6=125 Hz`; **`reportHz <= pollingHz`**; **100 ms yerleşme** |
| `0x2A` | `write_button_mappings` | `[1..40]=8×5B [fnCode, key0, key1, key2, key3]` | En az 1 slot `0x01` (Sol Tık) kalmalı; `81` (`0x51`) çoklu-tuş chord destekler (`keyCodes[0..3]`) |
| `0x18` | `write_motion_sync` | `[1]=0|1` | — |
| `0x1A` | `write_lan_mode` | `[1]=0|1` | **100 ms yerleşme** |
| `0x1B` | `write_max_performance` | `[1]=0|1` | — |
| `0x25` | `write_led_indicator` | `[1]=0..2` | Base Station durum LED'i |
| `0x19` | `write_high_efficiency_mode` | `[1]=0x00`, `[2]=5..20`, `[3]=3..7` | `3=1000Hz..6=125Hz, 7=LED uyarı`; **100 ms yerleşme** |
| `0x29` | `write_sleep_timer` | `[1..4]=u32le` (`60000..1200000`) | `1..20 dk` (`min * 60000`) |
| `0x16` | `write_scroll_jump` | `[1]=0|1`, `[2..3]=u16le` (`100..1500`) | Tekerlek sıçrama bastırma penceresi |
| `0x1C` | `write_click_response` | `[1..4]=u32le` (`0..20`) | Tıklama debounce süresi (ms) |
| `0x09` | `save_to_flash` | `[0x09]` | **Yalnızca açık kullanıcı onayında** gönderilir; otomatik DPI/Smart DPI geçişlerinde **asla** çağrılmaz (Flash aşınma koruması) |

### D. Resmi GG Web Arayüzünde Gizli Olup Açığa Çıkarılan Firmware Yetenekleri

1. **4-Tuş Donanım Chord (`keyCodes[0..3]`):** Resmi GG Web tek HID klavye tuşuna izin verirken `0x2A` 5-baytlık yuvada `[0x51, k0, k1, k2, k3]` ile 4 eşzamanlı tuş destekler.
2. **Gizli Tuş İşlevleri:** `0` (`Disabled`), `7`/`8` (`Mouse Button 7/8`), `51`/`52` (`Pan Left` / `Pan Right`).
3. **`0x1884` Doğrudan USB-C Kablolu Desteği:** Firmware tanımlayıcılarında aktif olup resmi web filtresinde listelenmeyen kablolu PID `webGG`'de doğrudan aktiftir.
4. **65.000 CPI (Overdrive) & Bağımsız LOD/LAD (`0.7–1.7 mm`):** Kalkış (`lod`) ve iniş (`lad`) mesafeleri kademe bazında ayrı ayrı ayarlanabilir.
5. **Saf-Tarayıcı Pro Laboratuvarları (`SenseiRivalProLabsTab.tsx`):** Raw-Input `Sensitivity Matcher`, Flash-aşınmasız `Smart / Game Menu DPI`, `Angle Snapping / Rotasyon / İvme` karşılaştırma tuvali ve `getCoalescedEvents` tabanlı `8000 Hz Polling / Jitter / Debounce` ölçümü.
