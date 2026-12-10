# 03 — Doğrulanmış Protokol ve İkili Bayt Spesifikasyonu (6 Cihaz)

Bu doküman, kullanıcının gerçek Windows PC'sinden okunan HID tanımlayıcıları ile `references/` arşivindeki açık kaynak belgelerin karşılaştırmalı doğrulamasından üretilmiş **clean-room protokol referansıdır**.

> **Önemli Gösterim Kuralı:**  
> WebHID çağrılarında `reportId` ilk parametre olarak ayrı verilir (`device.sendReport(reportId, payload)`). Aşağıdaki payload baytları **`reportId` HARİÇ** veri dizisi indeksleridir (Windows `HIDP_CAPS` "wire" uzunluğu `1 + payload` şeklindedir).

---

## 0. Donanımdan Doğrulanmış HID Kanal Matrisi (`VID = 0x1038`)

| Dalga | Cihaz | Kablosuz / Baz PID | USB-C / Kablo PID | Kontrol (`0xFFC0`, `U=0x0001`) | ReportID | Payload (In / Out / Feat) | Ek Kanal (`0xFFC1` / `0xFF00`) |
| :---: | :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| 1 | **Aerox 3 Wireless Gen 2** | `0x1890` *(2.4 GHz)* | `0x1892` *(USB-C)* | `MI_03` | `0x00` | 64 B / 64 B / 512 B | `MI_04` `0xFFC1` (In 64 B — `0x1892`'de unsolicited pil itişi PASS; `0x1890`+`0x1892` %100 okuma eşliği PASS) |
| 1 | **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `0x1644` *(2.4 GHz)* | `0x1646` *(USB-C)* | `MI_03` | `0x00` | 64 B / 64 B / **641 B** | `MI_04` `0xFFC1` (In 64 B) |
| 2 | **Aerox 5 Wireless** | `0x1852` *(2.4 GHz)* | `0x1854` *(USB-C)* | `MI_03` | `0x00` | 64 B / 64 B / 512 B | `MI_04` `0xFFC1` (In 64 B) |
| 2 | **Arctis Nova Pro Wireless (PC/PS)** | `0x12E0` *(USB Baz İstasyonu)* | — | `MI_04&COL01` | **`0x06` ONLY** | 63 B / 63 B / 1023 B | `COL02` `0xFF00` / `ReportID 0x07` (63/63/63 B — **Windows Chrome'da temiz açıldı**) |
| 3+ | **SteelSeries Arena 9** | `0x1A05` *(USB Baz Hoparlör — `baseStation`, 2.4 GHz dongle DEĞİL)* | `0x1A02` *(ikincil USB)* | `MI_04&COL01` | **`0x06`** | 63 B / 63 B / 520 B | `COL02` `0xFF00` / `ReportID 0x07` (63/63/yok — **Windows Chrome'da temiz açıldı**) |
| 2 | **SteelSeries QcK Prism Cloth XL** | — *(yalnızca kablolu)* | `0x150D` *(USB Kablo)* | `MI_00` | `0x00` | 64 B / 64 B / 524 B | Yok (2-Bölgeli Canlı RGB: `0x0E` 524 B Feature + `0x0D` 64 B Output) |

---

## 1. Dalga 1 — Aerox 3 Wireless Gen 2 (`0x1890` Dongle / `0x1892` Kablo)

> **Doğrulama Durumu (2026-12-10 — Kablolu+Kablosuz Okuma Eşliği & `0x1890` Yazma/DPI Readback PASS):** Bu cihaz eski Aerox 3 Wireless 2022 (`0x1838`/`0x183A`) protokolünü **KULLANMAZ**. Hem USB-C (`0x1892`: `0x90`, `0x92`, `0xAB`, `0xAA` + `0xFFC1`) hem de 2.4 GHz dongle (`0x1890`: `0xD0`, `0xD2`, `0xEB`, `0xEA` + **`0xED` DPI readback** + `0x51`/`0x6B`/`0x6D`) üzerinde komutlar Windows Chrome'da canlı doğrulanmıştır. **Yeni keşif (`A3-04b`):** `0xED` komutu gerçek donanımda **aktif kademe + 5×(X,Y,LOD) DPI tablosunu doğrudan geri döndürmektedir**.

- **Taşıma:** `0xFFC0`, `ReportID = 0x00`, Output/Input = **64 B** (zero-padded).
- **Kablosuz Bayrak (`WIRELESS_FLAG = 0x40`):** Kablolu (`0x1892`) komutun `Byte 0` değerine `| 0x40` uygulanarak 2.4 GHz dongle (`0x1890`) komutu elde edilir.

### Komut Tablosu
> **Gölge Durum & Readback Notu (2026-12-10 Güncellemesi):** Canlı `0x1890` doğrulaması **`0xEB` (polling), `0xEA` (tuş haritası) ve `0xED` (X/Y DPI)** komutlarının tamamının donanımdan okunabildiğini kanıtlamıştır (`[CMD, count(1..5), activeIdx(0..count-1), ...5B×count]`). Bu bulguyla **`Aerox3Gen2Driver.writeOnlyDpi = false`** olarak güncellenmiştir (`1..5` kademe `parseAerox3DpiReply` ile canlı okunur). RGB ayarları ve kablolu `0xAD` doğrulaması ile kullanıcıya tutarlı yerel yedek sunmak amacıyla **Karar 3/8 Seçenek A** (`IndexedDB Gölge Durum` + GG SQLite kara-kutu uyumu + *"Yerel kayıt"* rozeti) korunmaktadır; ayrıca `physical_devices` tablosundan 6 cihazımızın 9 bootloader PID'si (`0x1891, 0x1893, 0x1645, 0x1647, 0x1853, 0x1855, 0x12e1, 0x1a06, 0x150e`) teyit edilip `SafetyFirewall`'a işlenmiştir.

| İşlev | Kablo (`0x1892`) | Dongle (`0x1890`) | Payload Yapısı (ReportID hariç) | Notlar & Doğrulama Durumu |
| :--- | :---: | :---: | :--- | :--- |
| **Firmware Sorgusu** | `90 00` | `D0 00` | `[CMD, 0x00]` → Yanıt: 12 B NUL-sonlandırmalı ASCII | **`0x1892` & `0x1890` PASS** (`"1.1.6"` — %100 okuma eşliği) |
| **Pil Sorgusu** | `92` | `D2` | `[CMD]` → Echo'lu yanıt **`[0x92\|0xD2, status, level, ...]`** (`level` doğrudan % `0..100`) | **`0x1892` PASS** (`92 01 34` → `92 01 37`, %52 → %55, **`rawStatus=0x01` USB-C şarjda** + `0xFFC1` unsolicited push) & **`0x1890` PASS** (`d2 00 53 ...` %83, `d2 00 49 ...` **%73**, **`rawStatus=0x00` deşarjda**). Kablosuz uyku NACK'ı (`[0x40, 0xFF]` / `[0xD2, 0xFF]`) `isWirelessSleepNackFrame` ile ayrıştırılır |
| **X/Y DPI + Lift-Off (Yazma)** | `2D` | `6D` | `[CMD, count(1..5), activeIdx, N × (x_u16LE, y_u16LE, lod_u8)]` | 100–26.000 DPI; **`0x1890` `A3-05` PASS** (`6d 05 01 ...` → `6d 00` RAM ACK, Save olmadan uçucu yazım) |
| **X/Y DPI + Lift-Off (Oku — `A3-04b` PASS!)** | `AD` | `ED` | `[CMD]` → Yanıt: **`[CMD, count(1..5), activeIdx(0..count-1), count × (x_u16LE, y_u16LE, lod_u8)]`** | **`writeOnlyDpi = false`** · **`0x1890` (`0xED`) PASS (CANLI KEŞİF!):** `parseAerox3DpiReply` ile 1–5 kademe (100–26.000 DPI) okunur. Başlangıçta `ed 04 01 ...` (`[1000 / 1600* / 2400 / 3000]`), `0x6D` RAM yazımından hemen sonra `ed 05 01 ...` (`[400 / 800* / 1600 / 2400 / 3200]`) döndü! (`0x1892` `0xAD` kablo testi beklemede) |
| **Polling Rate (Yaz)** | `2B` | `6B` | `[CMD, wirelessRate, wiredRate]` | **`0x1890` `A3-06` PASS:** `6b 02 02` (`1000Hz`) → `0xEB` doğrulandı → `6b 00 02` (`4000/1000Hz`) geri yüklendi; **300 ms** bekleme doğrulandı |
| **Polling Rate (Oku)** | `AB` | `EB` | `[CMD]` → Yanıt: **`[0xAB\|0xEB, wirelessRate, wiredRate, ...]`** | **`0x1892` & `0x1890` PASS** (`ab 00 02 ...` & `eb 00 02 ...` → kablosuz **4000 Hz**, kablolu **1000 Hz**; `parseAerox3PollingReply` — %100 okuma eşliği) |
| **Tuş Haritası (Yaz / Oku)** | `2A` / `AA` | `6A` / `EA` | `[CMD, 8 × 5 B]` (6 fiziksel tuş + ScrollUp `0x31` + ScrollDown `0x32`) | **`0x1892` (`0xAA`) & `0x1890` (`0xEA`) PASS** (`ea 01 00 00 00 00 02 ... 30 ... 31 ... 32 ...` → tam 8-slot harita: `S1:Left Click..S6:DPI Cycle, S7:Scroll Up, S8:Scroll Down`; `parseAerox3ButtonMapReply` — %100 okuma eşliği). Eylem byte 0: `0x00` kapalı, `0x01..0x06`/`0x31..0x32` fare, `0x30` DPI, `0x51 <hid>` klavye, `0x61 <code>` medya |
| **3 Bölge RGB** | `21`, `23`/`A3`, `24`, `25` | `| 0x40` | `direct_write (0x21)`, `lighting_settings (0x23/0xA3)`, `restart/disable (0x24)`, `idle (0x25)` | Faz 0 / Dalga 1 Should-Have (Feature Flag) |
| **Yüksek Verimlilik / Kararlılık** | `28`/`A8`, `15`/`95` | `| 0x40` | Güç tasarrufu (`mode, rate, timeout, auto, battLimit`) & RF kararlılık | Faz 1+ (Feature Flag) |
| **Flash Kayıt (Save)** | `11 00` | `51 00` | `[CMD, 0x00]` | RAM'deki değişiklikleri kalıcı flash'a yazar (`write` sonrası ≥50 ms bekle); **`0x1890` `A3-07` PASS (`51 00` ACK)** |
| **YASAK (Aile Kara Listesi)** | `91` | `D1` | `restore_factory_default` | **`SafetyFirewall` (`mouse-aerox3-gen2` politikası) tarafından KESİNLİKLE BLOKLANIR** |

### 1.1 `0xFFC1` Asenkron Donanım Olayları (`parseAsyncHardwareEvent`)

| Opcode | Olay Türü (`kind`) | Payload Düzeni | Açıklama |
| :---: | :--- | :--- | :--- |
| **`0x12`** | `battery` | `[0x12, status, percent]` | Polling olmadan pil güncellemesi (`percent <= 100`, `isCharging = status === 0x01 \|\| Boolean(status & 0x80)`). *(Not: `0x1892` USB-C üzerinde `0x92` önekli unsolicited pil çerçeveleri de gözlemlenmiştir.)* |
| **`0x2E`** | `dpiStageChanged` | `[0x2E, activeIndex]` | Donanım DPI döngü tuşuna basıldığında yeni aktif kademe indeksi |
| **`0x2F`** | `pollingChanged` | `[0x2F, profileIndex]` | Donanım üzerinden polling rate değiştiğinde yeni profil indeksi |
| **`0x3C`** | `wirelessConnection` | `[0x3C, state]` | 2.4 GHz bağlantı durumu (`state === 0x01` bağlı, aksi halde bağlı değil) |

---

## 2. Dalga 1 — Apex Pro TKL Wireless Gen 3 — ISO UK (`0x1644` Dongle / `0x1646` Kablo)

> **Doğrulama Durumu:** Donanım protokolü `1038:1644` (2.4 GHz) ve `1038:1646` (USB-C), firmware `3.24.1`, **Profile Schema 19** üzerinde donanımda doğrulanmıştır. `0x1642` (yalnızca kablolu model) ve eski `0x1628` (2023) komutları (`0x38 0x61`, `1F 81`, 644 B Feature) **BU MODELDE KULLANILMAZ**.

- **Taşıma:** `0xFFC0`, `ReportID = 0x00`
  - **Output / Input:** **64 B** payload (`65` wire)
  - **Feature:** **641 B** payload (`642` wire) — gerçek PC taramamızla %100 teyit edildi!
- **Kanal Kapısı ve Zamanlama Kuralı:**
  - Konfigürasyon/dosya komutlarında yanıt `Byte 1 == 0x00` (ReportID hariç dizide `[opcode, 0x00, ...]`) ACK demektir.
  - Her komut gönderilmeden önce bekleyen yanıt dinleyicisi kurulur; minimum komut aralığı **31 ms** (zaman aşımı: silme/flash için **5000 ms**).
  - **Geçici RGB Çakışma Kuralı:** `0x61`/`0x21` ile geçici RGB açıkken gelişmiş feature komutları (`0x6F`, `0x76`, `0x77`) yanıtsız kalabilir. Her gelişmiş komut grubundan önce **aynı kanal kilidi içinde** `0x62` (dongle) / `0x22` (USB) gönderilip ≥31 ms beklenir.
  - **Dikkat:** Kablolu ↔ kablosuz dönüşümü tüm opcode'larda körü körüne `0x40` biti silerek yapılmaz (`0x83` gibi sabit kalan opcode'lar vardır); açık dönüşüm tablosu kullanılır.

### 2.1 Komut Tablosu (Dongle `0x1644` vs USB-C `0x1646`)
| İşlev | Dongle (`0x1644`) | USB (`0x1646`) | Kanal | Payload (ReportID `0x00` hariç) & Davranış |
| :--- | :---: | :---: | :--- | :--- |
| **Kablosuz Bağlantı Sorgusu** | `BC` | *(yok)* | Output (64 B) | **`0x1644` PASS:** Yanıt `[0xBC, 0x01, ...]` klavye alıcıya bağlı; **`[0xBC, 0x00, ...]` klavye uykuda/kapalı** (canlı `0x1644` doğrulandı — Byte 1 veridir; `0x00` geldiğinde `0xD2` gönderilmeden `connected_sleeping` / disconnected olarak kısa devre yapılır) |
| **Pil Sorgusu** | `D2` | `92` | Output (64 B) | Dongle'da `BC=0x01` sonrası sorgulanır. **`0x1644` uyanık kanıt (`AP-01` — Fiziksel OLED doğrulandı!):** `d2 05 32 34 2e 31 ...` → `payload[1] = 0x05` değerinin **fiziksel OLED ekranında `%20` karşılığı** olduğu doğrulanmıştır. Çözümleme (`classifyBatteryReply("keyboard-apex-pro-gen3", data)`): `rawByte = (b0 === 0xD2 \|\| b0 === 0x92) ? b1 : b0`, `isCharging = Boolean(rawByte & 0x80)`, `step = rawByte & 0x7F` (`1..21` arası), **`percent = Math.min(100, (step - 1) * 5)`** (örn. `0x01` = `%0`, `0x05` = `%20`, `0x85` = `%20 şarjda`, `0x15` = `%100`; `step === 0` ise `percent: null`). Bayt `2..5` (`32 34 2e 31` = ASCII `"24.1"`) önceki firmware tamponunun **eski artık kuyruğudur** (veri olarak okunmaz). **`0x1644` uykuda/kapalı NACK kanıtı (2026-12-10):** Klavye uykudayken/kapalıyken `0xD2` isteğine **`[0x40, 0x0F, ...]` (`40 0f ...`)** Gen 3 kablosuz taşıma/uyku NACK'ı döner (Aerox 5'in `40 ff ...` NACK'ından ayrık alt bayt; `isApexWirelessSleepNackFrame` hem `0x40 0x0F` hem `0x40 0xFF` çerçevelerini ve `0xFF` baytını sıfır timeout ile `connected_sleeping` olarak yakalar) |
| **Canlı Actuation (Ana & İkincil)** | `6F` | `2F` | Feature (641 B) + ACK | `[CMD, layer(0=ana,1=ikincil / 2-in-1 Dual), count(1..68), {usage, A, B} × count]` — tam 68 tuş tek pakette (`layer = 1` canlı ikincil eşik için `applyLiveSecondaryActuation`) |
| **Canlı Rapid Trigger Aç/Kapa** | `76` | `36` | Feature (641 B) + ACK | `[CMD, count, {usage, enabled} ...]` |
| **Canlı RT Hassasiyet** | `77` | `37` | Feature (641 B) + ACK | `[CMD, count, {usage, tenths_of_mm} ...]` (RT kapalıyken gönderilmez) |
| **Protection Seçimi** | `54` | *(profil)* | Feature (641 B) + ACK | `[0x54, count, {usage, enabled} ...]` (hassasiyet sadece profil kaydıyla) |
| **Rapid Tap (SOCD) Aç/Kapa & Çiftler** | `57` / `58` | *(profil)* | Output (64 B) + ACK | `57 <0\|1>`; `58 <count> [idx, hid1, hid2, modeAndFlag, 0, 0]...` (maks. 10 çift) |
| **Geçici Per-Key RGB / Serbest Bırak** | `61` / `62` | `21` / `22` | `61/21` Feat (no ACK), `62/22` Out (no ACK) | `[CMD, count, {usage, R, G, B} ...]` |
| **OLED 128×40 Geçici / Geri Yükle** | `4A` / `4B` | `0A` / `0B` | Feature (641 B) + ACK | `[CMD, 640 B bitmap]` = tam **641 B**! Dikey sayfa sırası (5 sayfa × 128 B, LSB-first). `4B`/`0B` dahili arka planı geri yükler |
| **Profil Slotu Aktifleştir / Kalıcı Kullan** | `53` / `68` | `13` / `28` | Output (64 B) + ACK | İki sıralı komut: `[0x53\|0x13, slot-1]` (ACK) → `[0x68\|0x28, 0x00]` (ACK); aktivasyon indeksi **0–4** (`slot - 1`) |
| **Profil Oku (12.288 B)** | `83` (ns `0x01`, file **ondalık `10+slot`** = `0x0B..0x0F`) | `83` (ns `0x03`, file `slot` = `0x01..0x05`) | Feature (641 B) + ACK + `receiveFeatureReport(0x00)` | İstek: `[0x83, ns, fileId, 0x00, 0x02, offset_u32LE]`. **24 × 512 B = 12.288 B** (`slot = 1..5`; Slot 2 alıcıda **`0x0C`**, hex `0x12` DEĞİL!). Yanıt: WebHID 641 B payload'da `[0x83, 0x00, data512...]`, yani **`slice(2, 514)`** alınır. **`0x1644` `AP-02` PASS:** `"Default 1"`, Schema `19`, IEEE CRC-32 **`0xd62cc281`**, `storage.persist=Korumalı`, IndexedDB SHA-256 doğrulandı (`0x1646` kablolu bekleniyor). |
| **Profil Sil / Yaz / Doğrula** | `42`/`43` (ns `0x03`, file `slot`) ardından `02`/`03` (ns `0x01`, file `10+slot`), her geçişte `E6` | `02`/`03` (ns `0x03`, file `slot`), `A6` | Sil/Doğrula: Out; Yaz: Feat | Aşağıdaki §2.1.1 Çift Hedefli Flash İşlem Sırasına uyulur; tam 12.288 B readback karşılaştırması zorunlu |
| **YASAK (Aile Kara Listesi)** | `41` | `01` | Cihaz sıfırlama (reset) | **`SafetyFirewall` (`keyboard-apex-pro-gen3`) tarafından BLOKLANIR**; asla temizlik için gönderilmez |

#### 2.1.1 Yedekli Flash Yazma Sırası (Kablosuz `0x1644` vs USB-C `0x1646`)
> **Kritik Atomiklik & Önbellek Kuralı:** Kablosuz modda iki hedef (**klavye `ns 0x03`** ve **alıcı önbelleği `ns 0x01`**) **atomik değildir**. Herhangi bir adımda NACK veya 5000 ms timeout olursa işlem derhal durdurulur, otomatik retry veya istenmemiş rollback yapılmaz ve IndexedDB yedek kimliği kullanıcıya bildirilir. USB-C (`0x1646`) yazımı yalnızca klavyeyi (`ns 0x03`) günceller, **alıcı önbelleğini (`ns 0x01`) güncellemez** — USB'den dongle'a geçildiğinde sürücü aktif taşıyıcıdan yeniden okuma yapar ve önbellek farkı konusunda kullanıcıyı uyarır.

- **Kablosuz (`0x1644`, `slot ∈ 1..5`, `rxFile = 10 + slot` ondalık `0x0B..0x0F`):**
  1. Mevcut 24 bloğu alıcıdan (`0x83, 0x01, rxFile`) oku → Schema 19 + IEEE CRC-32 doğrula → ham 12.288 B yedeği IndexedDB'ye kaydet (baseline eşleşmezse dur!).
  2. **Geçiş 1 — Klavye (`ns 0x03, file slot`):** `[0x42, 0x03, slot]` (Out+ACK) → 24× `[0x43, 0x03, slot, 0x00, 0x02, offset_u32LE, data512]` (Feat+ACK) → `[0xE6, slot-1]` (Out+ACK).
  3. **Geçiş 2 — Alıcı Önbelleği (`ns 0x01, file rxFile`):** `[0x02, 0x01, rxFile]` (Out+ACK) → 24× `[0x03, 0x01, rxFile, 0x00, 0x02, offset_u32LE, data512]` (Feat+ACK) → `[0xE6, slot-1]` (Out+ACK).
  4. Alıcıdan 24 bloğu yeniden oku (`0x83, 0x01, rxFile`) ve 12.288 baytın tamamını birebir karşılaştır.
- **USB-C Kablo (`0x1646`, `slot ∈ 1..5`):**
  1. Mevcut 24 bloğu klavyeden (`0x83, 0x03, slot`) oku → Schema 19 + CRC-32 doğrula → yedeği IndexedDB'ye kaydet.
  2. **Tek Geçiş — Klavye (`ns 0x03, file slot`):** `[0x02, 0x03, slot]` (Out+ACK) → 24× `[0x03, 0x03, slot, 0x00, 0x02, offset_u32LE, data512]` (Feat+ACK) → `[0xA6, slot-1]` (Out+ACK).
  3. Klavyeden 24 bloğu yeniden oku (`0x83, 0x03, slot`) ve 12.288 baytın tamamını birebir karşılaştır.

#### 2.1.2 128×40 OLED Piksel Paketleme (Canlı `4A`/`0A` ve Profil Ofset `11415`)
- 128×40 monokrom görüntü **5 dikey sayfa × 128 bayt = 640 bayt**, **LSB-first** düzendedir (hem canlı `0x4A`/`0x0A` hem de profil içi `11415..12054` için birebir aynı):
  - `byteIndex = (y >> 3) * 128 + x`  (`x ∈ 0..127`, `y ∈ 0..39`)
  - `bitMask = 1 << (y & 7)` (`1` = piksel açık, `0` = kapalı)

### 2.2 Profile Schema 19 Bellek Haritası (12.288 Byte) ve CRC-32
- **Bütünlük Kuralı:** Standart **CRC-32 IEEE** (yansıtmalı polinom `0xEDB88320`, init `0xFFFFFFFF`, xorout `0xFFFFFFFF`), **`blob[8 .. 12279]`** aralığı üzerinden hesaplanır ve `blob[0..3]` (`uint32 LE`) ile eşleşmelidir. `blob[4..7]` (`uint32 LE`) mutlaka **`19`** olmalıdır; farklı şema reddedilir! `blob[12280..12287]` CRC dışı `0xFF` dolgusudur.
- **Kritik Ofsetler:**
  - `0..3`: CRC-32 IEEE (`u32LE`) | `4..7`: Schema (`19`) | `8`: Meta fiziksel indeksi | `9`: Profil indeksi | `10..31`: Ad (21 ASCII + NUL) | `32..47`: GUID (16 B)
  - `48..547`: Ana tuş atamaları (`100 × 5 B`) | `548..1047`: Meta atamaları (`100 × 5 B`) | `1048..1397`: İkincil actuation atamaları (`70 × 5 B`) | `1398..10997`: Makro konteyneri (`9.600 B` — dokunulmadan korunur!)
  - `10998..11137`: Ana actuation/release çiftleri (`70 × 2 B`) | `11138..11277`: İkincil actuation çiftleri (`70 × 2 B`)
  - `11278`: Global actuation bayrağı | `11279`: Global seviye (`1..20`, özel 20'li tablo; tek tuş düzenlerken global bayrak sıfırlanmadan önce etkin çift tüm 70 fiziksel konuma işlenir!)
  - `11280..11292`: İkincil eylem bitmask (13 B) | `11293..11300`: Çift-actuation fiziksel indeks listesi (maks. 8 adet, boş `0xFF`) | `11301..11313`: Consume-first bitmask (13 B)
  - `11414`: Polling rate | `11415..12054`: **Dahili OLED bitmap (640 B, dikey sayfa / vertical page sırası)**
  - `12055..12067`: Rapid Trigger bitmask (13 B) | `12068..12137`: RT hassasiyeti (`70 B`, 0.1 mm katları)
  - `12138..12150`: Protection bitmask (13 B) | `12152..12155`: Protection süresi (`u32LE ms`, GG varsayılan 500) | `12156..12225`: Ham Protection hassasiyeti (`70 B`, 0–255, GG varsayılan 20)
  - `12226..12275`: Rapid Tap çiftleri (`10 × 5 B`) | `12276`: Rapid Tap etkin bayrağı

### 2.3 Non-Lineer Actuation Eşik Tablosu (0.1 – 4.0 mm, A/B Ondalık Çiftleri)
Doğrusal enterpolasyon **YAPILMAZ**; her 0.1 mm adım donanımın kesin `(actuation, release)` çiftine çevrilir:
- `0.1`: 4/4 · `0.2`: 3/4 · `0.3`: 4/5 · `0.4`: 5/7 · `0.5`: 7/8 · `0.6`: 8/10 · `0.7`: 10/12 · `0.8`: 12/14 · `0.9`: 14/16 · `1.0`: 16/18
- `1.1`: 18/20 · `1.2`: 20/22 · `1.3`: 22/25 · `1.4`: 25/28 · `1.5`: 28/31 · `1.6`: 31/34 · `1.7`: 34/38 · `1.8`: 38/41 · `1.9`: 41/45 · `2.0`: 45/49
- `2.1`: 49/54 · `2.2`: 54/59 · `2.3`: 59/65 · `2.4`: 65/71 · `2.5`: 71/78 · `2.6`: 78/85 · `2.7`: 85/93 · `2.8`: 93/102 · `2.9`: 102/112 · `3.0`: 112/122
- `3.1`: 122/134 · `3.2`: 134/147 · `3.3`: 147/162 · `3.4`: 162/177 · `3.5`: 177/186 · `3.6`: 186/196 · `3.7`: 196/206 · `3.8`: 206/216 · `3.9`: 208/216 · `4.0`: 210/216

**20 Kademeli Global Actuation Tablosu (`offset 11278 != 0`, `offset 11279 = 1..20`):**
- `1`: 4/4 · `2`: 3/4 · `3`: 5/7 · `4`: 8/10 · `5`: 12/14 · `6`: 16/18 · `7`: 20/22 · `8`: 25/28 · `9`: 31/34 · `10`: 38/41
- `11`: 45/49 *(2.0 mm)* · `12`: 54/59 · `13`: 65/71 · `14`: 78/85 · `15`: 93/102 · `16`: 112/122 · `17`: 134/147 · `18`: 162/162 · `19`: 196/206 · `20`: 210/216
- *(Kural: Global mod açıkken tek bir ana tuş düzenleneceğinde önce etkin global çift 70 fiziksel analog konuma kopyalanır, ardından hedef tuş yamalanır ve `offset 11278 = 0` yapılır.)*

### 2.4 ISO UK (88 Tuş) Koordinat Uzayı ve %100 Doğrulanmış 100-Tuş Matrisi (`AP-03` PASS)
- Gen 3 donanımı 3 ayrı uzay kullanır: **88 görsel ISO UK tuşu** ≠ **68 canlı HID usage** ≠ **100 firmware fiziksel profil konumu** (`offset 48..547`, her giriş 5 B: `offset = 48 + idx * 5`).
- **Gerçek Slot 2 `"Default 1"` Çevrimdışı Döküm Kanıtı (2026-12-10 — %100 DOĞRULANDI):** IEEE CRC-32 **`0xD62CC281`**, SHA-256 **`aa27dd8f85c8540ce9dfe6421e87109cfadfdad81a9c6a05c4b208a846a6fccb`** yedek dökümü üzerinde tam 100-tuş taraması (`extractIsoUkKeyMappingInspection`) tamamlanmış, `OpenGG` referansındaki `0x32 (#~) → idx0` varsayımı kesin olarak çürütülmüş ve tüm kritik ISO UK indeksleri doğrulanmıştır:
  - **`Grave / ~ (0x35)`** = **`idx0`** *(Analog, ofset `48`)*
  - **`ANSI \ (0x31)`** = **`idx27`** *(Analog, ofset `183` — ISO UK'de fiziksel olarak kullanılmayan yuva)*
  - **`Non-US #~ (0x32)`** = **`idx40`** *(Analog, ofset `248` — `'` `0x34` [`idx39`] ile `Enter` `0x28` [`idx41`] arasında)*
  - **`Enter (0x28)`** = **`idx41`** *(Analog, ofset `253`)*
  - **`Non-US \| (0x64)`** = **`idx43`** *(Analog, ofset `263` — Left Shift `0xE1` [`idx42`] ile `Z` `0x1D` [`idx44`] arasında)*
- **Tam 100-Giriş Bölge Haritası (`offset 48..547`):**
  - **`idx0..67`** (**68 aktif analog tuş**): Tüm ana alfanümerik, ISO UK özel tuşları (`idx40 = 0x32`, `idx43 = 0x64`) ve düzenleyiciler (`idx67 = Backspace 0x2A`).
  - **`idx68..69`** (**2 kullanılmayan analog dolgu yuvası**): `0x00` padding (70-elemanlı analog tabloda boş bırakılır).
  - **`idx70..92`** (**23 dijital tuş**): `Esc`, `F1..F12`, `Ins/Home/PgUp/Del/End/PgDn`, `Arrows`.
  - **`idx93..99`** (**7 özel kontrol**): Medya (`fn=0x61`) ve OLED/Menü tekerleği (`idx96`, `fn=0x62, key=0x0D`).

---

## 3. Dalga 2 — Aerox 5 Wireless (`0x1852` Dongle / `0x1854` Kablo)

- **Taşıma:** `0xFFC0`, `ReportID = 0x00`, Output/Input = **64 B**, Kablosuz Bayrak = `Byte 0 | 0x40`. *(CPI/polling/RGB/buton ayarları yazma-yalnızdır — **Karar 3/8 Seçenek A kilitlendi**: IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + **"Yerel kayıt"** rozeti; ayrıca SteelSeries GG'nin fare ayarlarını donanımdan mı yoksa yerel gölge veritabanından mı okuduğunun kara-kutu analizi Dalga 1 başlangıcına planlanmıştır; pil `0x92`/`0xD2` geri okunur.)*
- **Doğrulanmış Komutlar (`rivalcfg` WTFPL referansından teyit edildi + `2026-12-10` canlı `0x1852` RAM doğrulaması PASS):**
  - **CPI/DPI (1–5 kademe, 100–18.000, TrueMove Air 180-girişli 1-bayt LUT `0x00..0xD6`, 0-tabanlı `activeIndex`):** `0x2D` / `0x6D` (`[cmd, count(1..5), activeIdx(0..count-1), ...cpiCodes]`) — örn. `100 -> 0x00`, `400 -> 0x04`, `800 -> 0x09`, `1600 -> 0x12`, `3200 -> 0x26`, `18000 -> 0xD6`. LOD desteklenmez (UI'da gizli).
  - **Polling Rate:** `0x2B` / `0x6B` (`1000=0x00`, `500=0x01`, `250=0x02`, `125=0x03`)
  - **Firmware Sorgusu:** `0x90` (kablolu) / `0xD0` (dongle) `SafetyFirewall` izinli; canlı `0x1852` dongle sorgusu boş/`null` yanıt döndüğünde uyku NACK kontrolü sonrası güvenli biçimde `null` olarak işlenir.
  - **3 Bölge RGB:** `0x21 0x01 <0x00|0x01|0x02> R G B` / `0x61 ...` · **Reactive:** `[0x26|0x66, 0x01, 0x00, R, G, B]` (kapalı `[cmd, 0x00, 0x00, 0x00, 0x00, 0x00]`) · **Rainbow:** `0x22 0xFF`/`0x62 0xFF` · **Açılış Modu:** `0x27`/`0x67` (`00 00` off, `00 01` reactive, `01 00` rainbow, `01 01` reactive-rainbow — UI `0..3` dörtlü mod) · **Asenkron Olaylar:** `MI_04 0xFFC1` `subscribeAsyncEvents` desteklenir.
  - **Uyku Süresi (0–20 dk, 3 B ms):** `0x29`/`0x69` · **Karartma Süresi (0–1200 sn, 3 B ms):** `0x23 0x0F 0x01 0x00 0x00 <3 B ms>` / `0x63 ...`
  - **Buton Atama (11 slot × 5 B: 9 fiziksel + ScrollUp/Down):** `0x2A`/`0x6A` (Sol yan rocker + sniper dahil 9 buton + Sol Tık `0x01` zorunlu koruması)
  - **Pil Sorgusu:** `0x92`/`0xD2` → Yanıt 2 B: `isCharging = Boolean(data[1] & 0x80)`, `percent = ((data[1] & 0x7F) - 1) * 5`. **Canlı `0x1852` Uyku NACK + Uyanık RAM Doğrulaması (2026-12-10 PASS):** Uykudayken `0xD2` isteğine `[0x40, 0xFF, ...]` (`40 ff 31 31 2e 34 ...`) NACK döner (`connected_sleeping`); uyanıkken `%70` pil okundu ve `#3 · 1600` $\rightarrow$ `500 Hz` $\rightarrow$ `1000 Hz` $\rightarrow$ `#2 · 800`, 11 tuş + `0x01` Sol Tık koruması, `0x61`/`0x62`/`0x66`/`0x67`/`0x63`/`0x69` RGB/güç ile Tek Kare akış testi Flash Commit (`0x51 0x00`) olmadan doğrulandı.
  - **Flash Kayıt:** `0x11 0x00` / `0x51 0x00` *(canlı doğrulama sırasında kasıtlı atlandı)*

---

## 4. Dalga 2 — Arctis Nova Pro Wireless (`0x12E0` PC/PS Base Station)

- **Taşıma (`MI_04&COL01` vs `MI_04&COL02` Ayrımı):**
  - **`MI_04&COL01` (`0xFFC0`, Kontrol Kanalı):** Yalnızca **`ReportID = 0x06`** taşır (In 63 B / Out 63 B / Feat 1023 B; wire = 64 B). WebHID'de `sendReport(0x06, payload63)` çağrılır, payload başına tekrar `0x06` KONULMAZ.
  - **`MI_04&COL02` (`0xFF00`, Olay/Sync Kanalı):** **`ReportID = 0x07`** (In 63 B / Out 63 B / Feat 63 B; `0x07 0xB7` asenkron pil itişi, `0x07 0x25` ses tekerleği) bu ayrı koleksiyonda yaşar; **`0x07` raporları Windows Chrome'da `COL01` (`0xFFC0`) üzerinden GELMEZ**. **Faz 0-B Canlı Kanıtı & Karar 4/8:** `0x12E0` üzerinde hem `COL01 0xFFC0` (`ID 0x06`) hem de **`COL02 0xFF00` (`ID 0x07`, 63/63/63 B) Windows Chrome'da temiz biçimde açılmıştır**. **Karar 4/8 Geçici Tercih: Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron ile ilerlenecek; *kullanıcı nihai kararını daha sonra tekrar değerlendirecektir — açık gözden geçirme notu*). Sonar kilidi (`0x8D 0x01` / `0x49 0x01`) kalıcı olarak yasaklıdır.
- **Zamanlama:** Komutlar arası minimum **50 ms**; USB ilk bağlantı sonrası baz istasyonu açılışı için 5000 ms bekleme toleransı; kablosuz kulaklık uyandığında 100 ms aralıklı yeniden sorgulama.
- **Bootloader Kara Listesi:** `0x12E1` Base Station Bootloader PID'sidir — `SafetyFirewall` tarafından kesinlikle bloklanır.
- **Doğrulanmış Komutlar (Payload `Byte 0` = Alt Komut, `ReportID = 0x06`):**
  - **Durum & Çift Pil Sorgusu:** `B0` → Yanıt (`ReportID 0x06`, `Byte 0 = 0xB0`):
    - `payload[1]` BT güç açılış | `payload[2]` BT oto-susturma | `payload[3]` BT güç | `payload[4]` BT bağlantı
    - **`payload[5]` Kulaklık pili** | **`payload[6]` Şarj yuvası yedek pil** | `payload[7]` Transparency seviyesi | `payload[8]` Mikrofon durumu | `payload[9]` ANC | `payload[10]` Mic LED parlaklığı | `payload[11]` Otomatik kapanma (dk) | **`payload[12]` 2.4G kablosuz hız modu** (`0x00` Hız / Speed, `0x01` Menzil / Range) | `payload[13]` Eşleşme | **`payload[14]` Kulaklık güç durumu** (`0x01` kapalı / `Headset Off`, `0x02` kabloda, `0x08` açık)
    - *(Yazma-yalnız `sidetoneLevel`, `micVolume`, `gainMode`, `lineOutMode`, `oledBrightness` ayarları IndexedDB `deviceShadows.novaSettings` altında kalıcı olarak saklanır ve 10 sn kalp atışında korunur.)*
    - **Faz 0-B `0x12E0` PASS:** `headsetBat=0`, `dockBat=8`, `power=0x01` okunarak `nova_pro_wireless.yaml`'a göre WebHID'de Report ID hariç **`-1` ofset kayması canlı doğrulanmıştır**.
  - **Ses Tekerleği & 10-Bant EQ Okuma:** `20` → Yanıt (`ReportID 0x06`, `Byte 0 = 0x20`): `payload[2]` baz istasyonu ses seviyesi (`0..56`, Report ID hariç ofset) ve devam eden baytlarda **aktif 10-bant EQ değerleri** döner. **Faz 0-B `0x12E0` PASS:** `wheelVolumeByte=40` + 10-bant EQ baytları canlı doğrulandı (`apps/lab` hex çıktısı 20 bayt korur).
  - **Ayarlar (`ReportID 0x06`):**
    - `39 <0..3>`: Sidetone (0=Kapalı, 1=Düşük, 2=Orta, 3=Yüksek)
    - `BD <val>`: ANC / `B9 <val>`: Transparency seviyesi
    - `2E <presetIdx>`: EQ ön ayarı | `33 <10 × byte>`: 10-bant Özel EQ (her bant `0..40`, formül `2 × (10 + dB)`, `20 = 0 dB`)
    - `C1 <val>`: Otomatik kapanma süresi | `37 <0x01..0xA0>`: Mikrofon ses seviyesi | `BF <0..10>`: Mikrofon susturma LED parlaklığı | `27 <0x01|0x02>`: Gain (Low/High) | `C3 <0x00|0x01>`: 2.4G hız/menzil modu | `43 <val>`: Line-Out modu
  - **Sonar Kilidi Koruması:** `0x49 0x01` / `0x8D 0x01` (Sonar/ChatMix yazılım modu) webGG tarafından **HİÇ GÖNDERİLMEZ** (`SafetyFirewall` varsayılan engelli); böylece baz istasyonu tekerleği kesintisiz olarak yerel donanım ses modunda kalır. (Yalnızca gelecekte bilinçli test edilirse çıkışta `0x49 0x00` ve `0x8D 0x00` gönderilmesi zorunludur.)
  - **Base Station 128×64 OLED (`ReportID 0x06`):**
    - `0x93 <dstX> <dstY> <w> <paddedH> <...data>` (Feature raporu, `w ∈ 1..64`, `paddedH ∈ 8..64` ve 8'in katı, `dstX + w <= 128`, `dstY + paddedH <= 64`): Sütun-öncelikli LSB-first piksel paketleme; tam ekran için iki adet 517 B şerit gönderilir (`[0x93, 0, 0, 64, 64, ...512B]` ve `[0x93, 64, 0, 64, 64, ...512B]`).
    - `0x85 <level>` (Output raporu): OLED parlaklığı (`1..10`).
    - `0x95` (Output raporu): Baz istasyonu dahili OLED arayüzünü geri yükler.

---

## 4b. Dalga 2 — SteelSeries QcK Prism Cloth XL (`0x150D`, USB Kablolu)

- **Taşıma:** `MI_00`, `0xFFC0`, `ReportID = 0x00`, Feature **524 B** (wire 525 B -> WebHID'de ReportID hariç `-1` ofset), Output/Input **64 B** (`0x150E` bootloader PID'si `SafetyFirewall` tarafından bloklanır).
- **Doğrulanmış 2-Bölgeli RGB Protokolü (`OpenRGB` clean-room bayt düzeni, `-1` WebHID ofseti):**
  - **Özellik Çerçevesi (`0x0E`, Feature 524 B):** `feat[0x00]=0x0E`, `feat[0x02]=0x02`, **Bölge 0 (Sol/Üst)** `feat[0x04..0x06]=R,G,B`, `[0x07..0x09]=0xFF 0x32 0xC8`, `[0x0D]=0x01`; **Bölge 1 (Sağ/Alt)** `feat[0x10..0x12]=R,G,B`, `[0x13..0x15]=0xFF 0x32 0xC8`, `[0x18]=0x01`, `[0x19]=0x01`, `[0x1B]=0x01`.
  - **Uygulama Tetikleyici (`0x0D`, Output 64 B):** `[0x0D, 0x00, ...]` gönderilerek renkler donanımda aktif edilir; `applyScenePreset` PrismSync kapsamındadır.

---

## 5. Dalga 3+ — Gelecek Kayıtlı Donanımlar

- **SteelSeries Arena 9 (`0x1A05` USB kablolu/baz hoparlör [`baseStation`, 2.4 GHz dongle DEĞİL] / `0x1A02` ikincil USB):** Faz 0-B Windows Chrome descriptor **PASS** & 2026-12-10 canlı tekrar doğrulaması **PASS** (`apps/lab` üzerinde **`Baz İstasyonu`** rozeti temiz görüntülendi) — hem `MI_04&COL01` (`0xFFC0`, `ReportID 0x06`, In/Out 63 B, Feat 520 B) hem de **`MI_04&COL02` (`0xFF00`, `ReportID 0x07`, In/Out 63 B, Feat yok) Windows Chrome'da temiz açılmıştır** (`WAVE3_WRITE_LOCKED` ile salt-okunur 3B önizlemede tutulur).

---

## 6. Çift-PID Hot-Plug Durum Makinesi (4 Topoloji — Tüm Çift-PID Cihazlar)

Çift PID'li tüm cihazlarda (**Aerox 3 Gen 2** `0x1890`/`0x1892`, **Apex Pro TKL Gen 3** `0x1644`/`0x1646`, **Aerox 5 Wireless** `0x1852`/`0x1854`, **Arena 9** `0x1A05`/`0x1A02`), `LogicalDeviceManager`, `resolveSiblingModePid` ve `subscribeWebHidHotplug` (`navigator.hid` `connect`/`disconnect`, `VID = 0x1038`) 4 fiziksel bağlantı topolojisini tek bir mantıksal cihaz (`logicalId = entry.family`, öncelik `["wired", "baseStation", "wireless"]`) altında yönetir:

1. **Topoloji 1 — Yalnızca Kablolu (`wired`):** Sadece USB-C / ikincil kablolu PID bağlıdır (`activeMode = "wired"`). Doğrudan cihaz belleğine yazar/okur; alıcı önbellek uyarısı tetiklenmez.
2. **Topoloji 2 — Yalnızca Kablosuz / Baz İstasyonu (`wireless` / `baseStation`):** Sadece 2.4 GHz alıcı veya baz istasyonu PID bağlıdır. Kablosuz uyku NACK çerçeveleri (`BC=0x00`, `0x40 0x0F`, `0x40 0xFF`, `0xD2 0xFF`) zaman aşımı üretmeden `connected_sleeping` durumuna ayrıştırılır.
3. **Topoloji 3 — Eşzamanlı Çift Bağlantı (`wired` + `wireless`):** Aynı cihazın hem kablo hem dongle PID'si aynı anda bağlıysa tek cihaz kartında birleştirilir ve kullanıcı manuel geçiş yapmadıkça (`!manuallySelected`) varsayılan `"wired"` seçilir. Manuel `[USB-C / 2.4 GHz]` anahtarıyla `hasReceiverCacheWarning: true` cihazlarda (`keyboard-apex-pro-gen3`) **`"wired" -> "wireless"`** geçişi yapıldığında `cacheSyncWarning: true` üretilir (USB-C yazımı `ns 0x03` alıcı önbelleğini `ns 0x01` güncellemediğinden aktif taşıyıcıdan profil yeniden okunur).
4. **Topoloji 4 — Hot-Plug Tak/Çıkar Geçişleri (`connect` / `disconnect`):**
   - Kablosuz bağlıyken USB-C takıldığında (`!manuallySelected`) otomatik `"wired"` moduna yükselir; kullanıcı açıkça `"wireless"` modunu sabitlediyse (`manuallySelected = true`) aktif taşıyıcı korunur.
   - Aktif taşıyıcı fiziksel olarak çıkarıldığında `manuallySelected = false` sıfırlanır ve bağlı kalan kardeş PID moduna (`pickDefaultMode`) otomatik düşülür; bağlı başka PID kalmadıysa mantıksal cihaz kaydı listeden kaldırılır.
