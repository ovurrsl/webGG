# 12 — Sony DualSense (`VID 0x054C / PID 0x0CE6`) Protokol ve İkili Bayt Spesifikasyonu

Bu doküman, kullanıcının bilgisayarına canlı bağlı **DualSense (`054C:0CE6`)** donanımından okunan gerçek HID raporları ile `references/sony-dualsense/` altındaki birincil açık kaynak kaynaklarının (`linux-hid-playstation.c`, `nondebug/dualsense`, `dualsense-tester`, `dualshock-tools`, `Nielk1/ExtendInput`, `dualsensectl`, `dualsense-ts`) ve **DSX v3.2.0.13** REA bulgularının çapraz doğrulanmasından üretilmiştir.

> **KRİTİK İNDEKS KURALI (`Wire` vs `WebHID`):**  
> WebHID API (`event.data`, `device.sendReport(reportId, data)`, `device.sendFeatureReport(reportId, data)`) **Report ID (Bayt 0) önekini ayırır**. Bu nedenle aşağıdaki tüm tablolarda **hem `Wire` (kablo/hidapi tam çerçeve indeksi) hem `WebHID` (`event.data` / payload indeksi = `Wire - 1`)** yan yana verilmiştir.

---

## 0. Canlı Bağlı Donanım Referans Çıktısı (Salt-Okunur Yakalama)

- **Cihaz Yolu:** `\\?\hid#vid_054c&pid_0ce6&mi_03#7&36d88584&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}`
- **HID Caps (USB):** `UsagePage = 0x0001` (Generic Desktop), `Usage = 0x0005` (Game Pad), `In = 64 B`, `Out = 48 B`, `Feat = 64 B`
- **Ses Arayüzü (USB):** `USB\VID_054C&PID_0CE6&MI_00` (4-kanal ses/haptik + mikrofon)
- **Bluetooth Eşlemesi:** `BTHENUM\DEV_101849F6504D` (`MAC: 10:18:49:F6:50:4D`)
- **Feature `0x20` (64 B Wire):**
  `20-4A-75-6C-20-20-34-20-32-30-32-35-31-30-3A-31-30-3A-33-32-02-00-04-00-21-06-00-00-2A-00-10-01-00-B8-00-00-00-00-00-00-00-00-00-00-30-06-00-00-3C-00-01-00-0A-00-02-00-06-00-00-00-00-00-00-00`
  - Build Date/Time: `Jul  4 2025 10:10:32`
  - `fw_type = 0x0002`, `sw_series = 0x0004`
  - `hardware_info = 0x00000621` → `(hwInfo >> 8) & 0xFF = 0x06` → **Anakart Revizyonu: `BDM-040`**
  - `main_fw_version = 0x0110002A` (`1.16.42`), `update_version = 0x0630`
- **Feature `0x09` (20 B Wire):**
  `09-4D-50-F6-49-18-10-08-25-00-A4-97-22-4C-8F-E0-00-00-00-00` (`Controller MAC = 10:18:49:F6:50:4D`, `Host MAC = E0:8F:4C:22:97:A4`)
- **Feature `0x0B` (42 B Wire — 4-Slot BT Eşleme Tablosu):**
  `0B-4D-50-F6-49-18-10-08-25-00-01-F2-38-2E-93-D7-F0-00-A4-97-22-4C-8F-E0-02-31-27-F3-DD-50-4C-03-23-97-E8-CD-B5-14-00-00-00-00`
  - Slot `0x01`: `F0:D7:93:2E:38:F2` | Slot `0x00` (Aktif Host): `E0:8F:4C:22:97:A4` | Slot `0x02`: `4C:50:DD:F3:27:31` | Slot `0x03`: `14:B5:CD:E8:97:23`
- **Feature `0x22` (64 B Wire):**
  `22-02-00-21-06-00-00-2A-00-10-01-00-00-00-00-00-00-4D-50-F6-49-18-10-0A-00-02-00-06-00-00-00-19-00-00-00-21-28-01-00-04-00-02-02-00-00-7A-5F-32-08-1C-1B-0B-00-3C-00-01-00-02-04-00-00-00-00-00`
- **Salt-Okunur `0x80 -> 0x81` Donanım Sorguları (NVS Açmadan):**
  - `[0x03, 0x03]` → `81-03-03-02-01` (NVS kilitli `0x01`)
  - `[0x01, 0x13]` → `81-01-13-02-...` → Seri No: **`E442080CM10342049`** (`08` = **Sterling Silver**)
  - `[0x04, 0x03]` → `81-04-03-02-FB-0C-DF-08` → Pil Gerilimi: **`3323 mV`** (`0x0CFB`)
- **Feature `0x05` (41 B Wire):**
  `05-FE-FF-00-00-02-00-31-22-CB-DD-B5-22-43-DD-01-23-FA-DC-1C-02-1C-02-E1-1F-F3-DF-CA-1F-AF-DF-34-20-37-E0-04-00-00-00-00-00`
- **Input `0x01` (64 B Wire — Masaüstü Boşta Durum):**
  `01-82-80-81-7C-00-00-A2-08-00-00-00-BA-C9-5C-02-FF-FF-01-00-FD-FF-CB-FD-0E-1F-49-05-25-04-6B-FD-09-85-46-72-18-80-00-00-00-16-09-09-00-00-00-00-00-16-17-6B-FD-11-08-00-14-13-F6-26-75-D9-B1-A4`
  - Çubuklar: `LX=0x82 (130)`, `LY=0x80 (128)`, `RX=0x81 (129)`, `RY=0x7C (124)`
  - Tetikler: `L2=0x00`, `R2=0x00`, `AT_Status R2=0x09 / L2=0x09` (Durum `0`, Stop `9`)
  - Pil/Durum: `status[0]=0x11` (Şarj oluyor `0x1`, Seviye `1` ≈ `%15`), `status[1]=0x08` (USB Veri/Güç bağlı)

---

## 1. Taşıma Ayırımı (USB vs Bluetooth — Aynı PID `0x0CE6`)

DualSense hem USB hem Bluetooth üzerinden **`VID = 0x054C, PID = 0x0CE6`** kullanır; PID tek başına bağlantıyı ayırt edemez. Tanımlayıcı (`HIDCollectionInfo`) üzerinden kesin ayrım:

| Özellik | USB Kablo | Bluetooth |
| :--- | :--- | :--- |
| **UsagePage / Usage** | `0x0001 / 0x0005` | `0x0001 / 0x0005` |
| **Giriş Raporları (`inputReports`)** | `0x01` → **63 B** payload (`504 bit`) | Başlangıç: `0x01` (**9 B**); `Feature 0x05` okunduktan sonra: `0x31` → **77 B** payload (`616 bit`) |
| **Çıkış Raporları (`outputReports`)** | `0x02` → **47 B** payload (48 B wire) | `0x31` → **77 B** payload (78 B wire); `0x32..0x39` (141..546 B haptik/ses) |
| **CRC-32 Koruması** | Gerekmez | **Zorunlu** (IEEE `0xEDB88320`, son 4 bayt Little-Endian) |

### 1.1 Bluetooth CRC-32 Seed Kuralları
Polinom: standart IEEE 802.3 (`0xEDB88320`, başlangıç `0xFFFFFFFF`, çıkış `^ 0xFFFFFFFF`).
Hesaplama tamponu: `[seedByte, reportId, ...payloadWithoutTrailing4CrcBytes]`

| Yön / Rapor Türü | `seedByte` | Kapsam |
| :--- | :---: | :--- |
| **BT Input (`0x31`)** *(Cihaz → Host)* | **`0xA1`** | `[0xA1, 0x31, ...data[0..72]]` → doğrulama `data[73..76]` LE |
| **BT Output (`0x31`, `0x32..0x39`)** *(Host → Cihaz)* | **`0xA2`** | `[0xA2, reportId, ...payload[0..len-5]]` → son 4 bayta LE yazılır |
| **BT Feature Get** *(Cihaz → Host)* | **`0xA3`** | `[0xA3, reportId, ...payload[0..len-5]]` |
| **BT Feature Set** *(Host → Cihaz)* | **`0x53`** | `[0x53, reportId, ...payload[0..len-5]]` |

---

## 2. Giriş Raporu Ofset Tablosu (USB `0x01` & BT `0x31` / `0x01`)

- **USB `0x01`:** `WebHID event.data` boyutu `63 B`.
- **BT `0x31`:** `event.data[0]` = `seq_tag / bt_header` baytı olduğundan tüm ortak alanlar **`USB WebHID + 1`** ofsetindedir (`event.data` boyutu `77 B`).
- **BT Temel `0x01` (`9 B`):** `Feature 0x05` okunana kadar gönderilir (`0:LX, 1:LY, 2:RX, 3:RY, 4:DPad+Face, 5:L1/R1/L2/R2/Create/Opt/L3/R3, 6:PS/TP, 7:L2Analog, 8:R2Analog`).

| Alan | USB `Wire` | USB `WebHID` | BT `0x31` `WebHID` | Tip / Kodlama |
| :--- | :---: | :---: | :---: | :--- |
| **Report ID** | `0` (`0x01`) | *(ayrı)* | *(ayrı `0x31`)* | `u8` (`event.reportId`) |
| **BT Header (`seq_tag`)** | — | — | `0` | Üst 4-bit seq |
| **Sol Çubuk X / Y** | `1..2` | **`0..1`** | **`1..2`** | `u8` (`0x00`..`0xFF`, merkez `0x80`) |
| **Sağ Çubuk X / Y** | `3..4` | **`2..3`** | **`3..4`** | `u8` (`0x00`..`0xFF`, merkez `0x80`) |
| **L2 / R2 Analog** | `5..6` | **`4..5`** | **`5..6`** | `u8` (`0x00` = bırakıldı .. `0xFF` = tam basılı) |
| **Rapor Sıra No** | `7` | `6` | `7` | `u8` |
| **Tuşlar `[0]` (D-Pad + Yüz)** | `8` | **`7`** | **`8`** | Bit `0..3`: Hat (`0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW, 8=Merkez`); `0x10=Square`, `0x20=Cross`, `0x40=Circle`, `0x80=Triangle` |
| **Tuşlar `[1]` (Omuz + Sistem)** | `9` | **`8`** | **`9`** | `0x01=L1`, `0x02=R1`, `0x04=L2`, `0x08=R2`, `0x10=Create`, `0x20=Options`, `0x40=L3`, `0x80=R3` |
| **Tuşlar `[2]` (PS / Touch / Mute)** | `10` | **`9`** | **`10`** | `0x01=PS`, `0x02=Touchpad Click`, `0x04=Mute` |
| **Jiroskop (X / Y / Z)** | `16..21` | **`15..20`** | **`16..21`** | `3 × i16 LE` (Ham açısal hız) |
| **İvmeölçer (X / Y / Z)** | `22..27` | **`21..26`** | **`22..27`** | `3 × i16 LE` (Ham ivme) |
| **Sensör Zaman Damgası** | `28..31` | `27..30` | `28..31` | `u32 LE` (`0.33 µs` birimi) |
| **Sıcaklık / Sayaç** | `32` | `31` | `32` | `i8` / `u8` |
| **Dokunmatik Parmak 0 (`4 B`)** | `33..36` | **`32..35`** | **`33..36`** | `b0`: Bit7=`1` pasif / `0` aktif, Bit0..6=`id`; `X = b1 \| ((b2 & 0x0F) << 8)` (`0..1919`); `Y = (b3 << 4) \| (b2 >> 4)` (`0..1079`) |
| **Dokunmatik Parmak 1 (`4 B`)** | `37..40` | **`36..39`** | **`37..40`** | Aynı `4 B` paketleme |
| **Adaptive Trigger Durumu (R2 / L2)** | `42..43` | **`41..42`** | **`42..43`** | Üst 4-bit: efekt durumu (`0=yok, 1=aktif, 2=kırılma sonrası`); Alt 4-bit: durdurucu konumu (`0..9`) |
| **Pil & Şarj (`status[0]`)** | `53` | **`52`** | **`53`** | Alt 4-bit (`& 0x0F`): kapasite `0..10` (`min(val*10+5, 100)`); Üst 4-bit (`>> 4`): `0=deşarj, 1=şarjda, 2=dolu, 0xA/0xB/0xF=hata` |
| **Ses Jakı & USB (`status[1]`)** | `54` | **`53`** | **`54`** | `0x01=Kulaklık`, `0x02=Mikrofon`, `0x04=MicMuted`, `0x08=USB Veri/Güç` |
| **BT CRC-32** | — | — | `73..76` | `u32 LE` (`0xA1` seed) |

---

## 3. Çıkış Raporu Ofset Tablosu (Ortak 47 B Yapı — USB `0x02` & BT `0x31`)

- **USB `0x02`:** `WebHID sendReport(0x02, common47)` — `common47` doğrudan `0..46` indekslerindedir (`47 B`).
- **BT `0x31`:** `WebHID sendReport(0x31, bt77)`:
  - `bt77[0] = (outputSeq & 0x0F) << 4` (her pakette 0..15 döner)
  - `bt77[1] = 0x10` (`DS_OUTPUT_TAG`)
  - `bt77[2..48] = common47[0..46]`
  - `bt77[49..72] = 0x00`
  - `bt77[73..76] = CRC32_LE([0xA2, 0x31, ...bt77[0..72]])`

| Alan | `common47` Ofseti | BT `bt77` Ofseti | Değer / Bitmask Açıklaması |
| :--- | :---: | :---: | :--- |
| **`valid_flag0`** | `0` | `2` | `B0`: Rumble emülasyonu (`COMPATIBLE_VIBRATION`), `B1`: `HAPTICS_SELECT`, `B2`: R2 Tetik, `B3`: L2 Tetik, `B4`: Kulaklık ses, `B5`: Hoparlör ses, `B6`: Mic ses, `B7`: `AUDIO_CONTROL` |
| **`valid_flag1`** | `1` | `3` | `B0`: Mute LED, `B1`: PowerSave, `B2`: Lightbar RGB, `B3`: `RELEASE_LEDS`, `B4`: Player LEDs, `B5`: Haptic LPF, `B6`: Motor güç azaltma, `B7`: `AUDIO_CONTROL2` |
| **`motor_right` / `motor_left`** | `2` / `3` | `4` / `5` | `0..255` (Firmware 5 saniye sonra otomatik keser; klasik rumble'dan çıkmak için `B0|B1` bayraklarını düşüren paket gerekir) |
| **`headphone_volume`** | `4` | `6` | `0x00..0x7F` |
| **`speaker_volume`** | `5` | `7` | `0x00..0xFF` (etkin aralık `0x3D..0x64`) |
| **`mic_volume`** | `6` | `8` | `0x00..0x40` |
| **`audio_control`** | `7` | `9` | `B0`: İç mic, `B1`: Kulaklık mic, `B2`: Echo cancel, `B3`: Noise cancel, `B4..5`: Çıkış yolu (`0=HP Stereo, 1=HP Mono, 2=Split L-HP/R-SP, 3=Hoparlör`), `B6..7`: Mic modu (`0=Default, 1=Chat, 2=ASR`) |
| **`mute_button_led`** | `8` | `10` | `0=Kapalı`, `1=Sabit Turuncu`, `2=Nefes (Pulse)` |
| **`power_save_control`** | `9` | `11` | `B0=Touch`, `B1=Motion`, `B2=Haptics`, `B3=Audio`, `B4=MicMute`, `B5=SpeakerMute`, `B6=HeadphoneMute`, `B7=HapticsMute` |
| **R2 Adaptive Trigger (`11 B`)** | `10..20` | `12..22` | `[mode, param0..param9]` |
| **L2 Adaptive Trigger (`11 B`)** | `21..31` | `23..33` | `[mode, param0..param9]` |
| **`reduce_motor_power`** | `36` | `38` | Alt 3-bit: rumble zayıflatma (`0..7`), Üst 3-bit (`<< 4`): tetik zayıflatma (`0..7`) |
| **`audio_control2`** | `37` | `39` | Bit `0..2`: Speaker preamp gain (`0..7`), Bit `4`: Beam forming |
| **`valid_flag2`** | `38` | `40` | `B0`: LED parlaklık, `B1`: Lightbar Setup (`0x02`), `B2`: `COMPATIBLE_VIBRATION2` (yeni FW) |
| **`haptics_flags`** | `39` | `41` | `B0`: Haptic Low-Pass Filter |
| **`lightbar_setup`** | `41` | `43` | `0x01`: Light On, `0x02`: Light Out / BT başlangıç animasyonunu temizle |
| **`led_brightness`** | `42` | `44` | `0=Yüksek`, `1=Orta`, `2=Düşük` |
| **`player_leds`** | `43` | `45` | Bit `0..4`: 5 LED (`P1=0x04, P2=0x0A, P3=0x15, P4=0x1B, All=0x1F`), Bit `5` (`0x20`): Anlık geçiş (fade yok) |
| **`lightbar_r / g / b`** | `44..46` | `46..48` | `0..255` |

---

## 4. Adaptive Trigger 11-Baytlık DSP Efekt Kodlaması (`Nielk1/ExtendInput` & `dualsensectl`)

| Mod Adı | Opcode | Parametreler & Bit Paketleme |
| :--- | :---: | :--- |
| **Off** | `0x05` | `[0x05, 0,0,0,0,0,0,0,0,0,0]` (motor dişlisini nötr konuma bırakır) |
| **Feedback (10-Bölge)** | `0x21` | `strength[0..9]` her biri `0..8`. `strength[i] > 0` ise `activeZones \|= (1 << i)` (u16 LE → `p[0..1]`), `forceZones \|= ((strength[i]-1) & 7) << (3*i)` (u32 LE → `p[2..5]`) |
| **Weapon (Tek/Yarı Otomatik)** | `0x25` | `start ∈ [2..7]`, `end ∈ [start+1..8]`, `strength ∈ [1..8]`: `p[0..1] = (1<<start)\|(1<<end)` (u16 LE), `p[2] = strength - 1` |
| **Vibration (10-Bölge)** | `0x26` | `amplitude[0..9]` (`0..8`) + `frequency` (Hz, `> 0`): `p[0..5]` Feedback ile aynı bit-paketleme, **`p[8] = frequency`** |
| **Bow (Yay — Gayriresmî)** | `0x22` | `start ∈ [0..8]`, `end ∈ [start+1..8]`, `strength ∈ [1..8]`, `snapForce ∈ [1..8]`: `p[0..1] = (1<<start)\|(1<<end)`, `p[2] = ((strength-1)&7) \| (((snapForce-1)&7) << 3)` |
| **Galloping (Dörtnal — Gayriresmî)** | `0x23` | `start ∈ [0..8]`, `end ∈ [start+1..9]`, `firstFoot ∈ [0..6]`, `secondFoot ∈ [firstFoot+1..7]`, `freq > 0`: `p[0..1]`, `p[2] = (secondFoot&7) \| ((firstFoot&7)<<3)`, `p[3] = freq` |
| **Machine (Makine — Gayriresmî)** | `0x27` | `start ∈ [1..8]`, `end ∈ [start+1..9]`, `ampA ∈ [0..7]`, `ampB ∈ [0..7]`, `freq > 0`, `period`: `p[0..1]`, `p[2] = (ampA&7) \| ((ampB&7)<<3)`, `p[3] = freq`, `p[4] = period` |

*(Not: `0xFC..0xFE` debug kodları tetik durumunu bozabildiği için `SafetyFirewall` tarafından engellenir.)*

---

## 5. Özellik Raporları (Feature Reports) ve Güvenlik Sınırları

### 5.1 Salt-Okunur Sistem & Kalibrasyon Raporları
- **`0x05` (41 B Wire / 40 B WebHID):** Fabrika IMU (Gyro/Accel) kalibrasyonu. **Bluetooth üzerinde okunması ayrıca kolu `0x01` temel rapordan `0x31` tam rapora geçirir.**
  - Gyro (`1..22` wire): `pitch/yaw/roll bias (i16 LE)`, `plus/minus`, `speedPlus/speedMinus`; `sens_numer = (speedPlus + speedMinus) * 1024`, `sens_denom = |plus - bias| + |minus - bias|`.
  - Accel (`23..34` wire): `x/y/z plus/minus (i16 LE)`; `range_2g = plus - minus`, `bias = plus - range_2g / 2`, `sens_numer = 2 * 8192`.
- **`0x09` (20 B Wire):** `wire[1..6]` ters bayt sırasında Controller Bluetooth MAC adresi; `wire[10..15]` Host MAC.
- **`0x20` (64 B Wire):** Build date/time (`1..19`), `fw_type` (`20..21`), `sw_series` (`22..23`), `hardware_info` (`24..27` u32 LE), `main_fw` (`28..31`), `update_version` (`44..45`), `sbl/venom/spider` (`48..59`).
  - `boardGen = (hardware_info >> 8) & 0xFF`: `0x03→BDM-010`, `0x04→BDM-020`, `0x05→BDM-030`, `0x06→BDM-040`, `0x07/0x08→BDM-050`, `0x09/0x11/0x13→BDM-060R/M/X`.

### 5.2 Sistem & NVS Kalibrasyon Raporları (`0x80`–`0x83`, Yalnızca USB)
- **Salt-Okunur Sorgular (`0x80` → `0x81` bekle):**
  - `[0x03, 0x03]`: NVS kilit durumu (`0x03030201` kilitli/geçici, `0x03030200` açık/kalıcı, `0x15010100` yeniden başlatma bekliyor).
  - `[0x01, 0x13]`: Seri numarası (32 B ASCII/Shift-JIS; `[4..6]` renk kodu, `[1]` anakart revizyonu).
  - `[0x04, 0x03]`: Pil gerilimi (`u16 LE` mV).
- **Güvenlik Duvarlı Çubuk Kalibrasyonu (`dualsenseNvsCalibration` varsayılan `false`, USB zorunlu):**
  - Geçici (RAM) Merkez: `0x82 [1,1,1]` → `0x83 == 0x83010101`, örnek `0x82 [3,1,1]`, bitir `0x82 [2,1,1]` → `0x83 == 0x83010102`.
  - Geçici (RAM) Menzil: `0x82 [1,1,2]` → `0x83 == 0x83010201`, çubukları tam döndür, bitir `0x82 [2,1,2]` → `0x83 == 0x83010202`.
  - Kalıcı NVS Kayıt (Çift Onaylı): Başta `0x80 [3, 2, 0x65, 0x32, 0x40, 0x0C]` ile NVS kilidi açılır; işlem sonunda **`try/finally`** içinde mutlaka `0x80 [3, 1]` ile NVS yeniden kilitlenir.

### 5.3 Çoklu Bluetooth Eşleme (`0x0B`) & Kablosuz Ses/Haptik (`0x32..0x39`)
- **2025/2026 4-Slot BT Eşleme:** DSX REA bulgusu ile `SlotTableReport = 0x0B` (`4 slot`, `EntryLength = 7`, `FirstEntryOffset = 10`), `PairHostLength = 27`, `SlotWriteLength = 42` olarak tespit edilmiştir.
- **USB 4-Kanal Web Audio HD Haptik:** `AudioContext({ sampleRate: 48000, sinkId })` + `ChannelMergerNode(4)`: Ch 0–1 dahili hoparlör/kulaklık, **Ch 2–3 sol/sağ voice-coil HD haptik**.
- **BT HID Ses/Haptik (`0x32..0x39`):** Bluetooth'ta USB ses kartı yoktur; `0x32` (142 B) / `0x36` (398 B) / `0x39` (547 B) raporları Opus + 3 kHz int8 stereo PCM haptik çerçeveleri taşır.

### 5.4 Kesin Yasaklı (Anti-Brick) Komutlar
- **`0xF0`, `0xF1`, `0xF2`, `0xF4`, `0xF5`, `0xE0`, `0xA0`:** Firmware güncelleme / DFU / bootloader raporları — **`SafetyFirewall` tarafından koșulsuz engellenir**.
- **`0x80 [1, 1]`:** Fabrika sıfırlama / sert reset — **engellenir**.
- **Bluetooth üzerinden `0x80`..`0x83` NVS yazımları:** Yalnızca USB üzerinden izin verilir.

---

## 6. DualSense Edge (`PID 0x0DF2`) 4 Yerleşik Profil Slotu (`0x60..0x7B` & `0x68`)

DualSense Edge (`054C:0DF2`), 1 salt-okunur fabrika varsayılanı (`FN + △`) ve 3 özelleştirilebilir kullanıcı slotu (`FN + □`, `FN + ✕`, `FN + ○`) barındırır. Tüm profil okuma/yazma işlemleri **yalnızca kablolu USB** üzerinden 64 B (`1 B Report ID + 63 B WebHID payload`) Feature raporlarıyla yürütülür:

| Slot | Kısayol | Okuma (3 × 64 B Wire) | Yazma (`ReportID`) | Temizle (`0x68`, `payload[0]`) | `SafetyFirewall` Politikası |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`triangle`** | `FN + △` | `0x70`, `0x71`, `0x72` | `0x63` | — | **Salt-Okunur (`FORBIDDEN_OPCODE` yazma engeli)** |
| **`square`** | `FN + □` | `0x73`, `0x74`, `0x75` | `0x60` (3 parça: `0, 1, 2`) | `2` | Yalnızca `0x0DF2` + USB + `0xA3` CRC-32 doğrulamalı |
| **`cross`** | `FN + ✕` | `0x76`, `0x77`, `0x78` | `0x61` (3 parça: `0, 1, 2`) | `3` | Yalnızca `0x0DF2` + USB + `0xA3` CRC-32 doğrulamalı |
| **`circle`** | `FN + ○` | `0x79`, `0x7A`, `0x7B` | `0x62` (3 parça: `0, 1, 2`) | `4` | Yalnızca `0x0DF2` + USB + `0xA3` CRC-32 doğrulamalı |

### 6.1 3-Parçalı İkili Profil Yerleşimi (Wire 0..63 İndeksleri)
- **Part 0:** `wire[1] = 0` (`16` = boş slot), `wire[2] = 1`, `wire[6..59]` = UTF-16LE profil adı (ilk 27 karakter), `wire[60..63]` = Rapor CRC-32.
- **Part 1:** `wire[1] = 1`, `wire[2..27]` = UTF-16LE profil adı devamı (13 karakter, toplam 40), `wire[28..43]` = 16 B profil ID, `wire[44]` = Sol çubuk modifier, `wire[47..52]` = Sol çubuk 6 B eğri, `wire[53]` = Sağ çubuk modifier, `wire[56..59]` = Sağ çubuk eğri `[0..3]`, `wire[60..63]` = Rapor CRC-32.
- **Part 2:** `wire[1] = 2`, `wire[2..3]` = Sağ çubuk eğri `[4..5]`, `wire[4..5]` = L2 min/max, `wire[6..7]` = R2 min/max, `wire[10..25]` = 16 fiziksel tuş haritası (`14 = Sol Pedal`, `15 = Sağ Pedal`), `wire[30]` / `wire[32]` = Sol/Sağ eğri tipi (`0..5`: Default/Quick/Precise/Steady/Digital/Dynamic), `wire[34..39]` = 48-bit LE kayıt zaman damgası (ms), `wire[56..59]` = **170 B Profil CRC-32** (`part0[2..59] || part1[2..59] || part2[2..55]`), `wire[60..63]` = **Rapor CRC-32** (`CRC32([0xA3, ...wire64WithTrailing4Zeroed])`).
- **JSON Uyumluluğu:** `edge-config.com` dışa/içe aktarma şeması ile %100 uyumludur (`exportDualSenseEdgeProfileJson` / `parseDualSenseEdgeProfileJson`).
