# 03 — Doğrulanmış Protokol ve İkili Bayt Spesifikasyonu (6 Cihaz)

Bu doküman, kullanıcının gerçek Windows PC'sinden okunan HID tanımlayıcıları ile [references](file:///c:/Users/ovurr/Desktop/webGG/references) arşivindeki açık kaynak belgelerin karşılaştırmalı doğrulamasından üretilmiş **clean-room protokol referansıdır**.

> **Önemli Gösterim Kuralı:**  
> WebHID çağrılarında `reportId` ilk parametre olarak ayrı verilir (`device.sendReport(reportId, payload)`). Aşağıdaki payload baytları **`reportId` HARİÇ** veri dizisi indeksleridir (Windows `HIDP_CAPS` "wire" uzunluğu `1 + payload` şeklindedir).

---

## 0. Donanımdan Doğrulanmış HID Kanal Matrisi (`VID = 0x1038`)

| Dalga | Cihaz | 2.4 GHz PID | Kablo PID | Kontrol (`0xFFC0`, `U=0x0001`) | ReportID | Payload (In / Out / Feat) | Async (`0xFFC1`) |
| :---: | :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| 1 | **Aerox 3 Wireless Gen 2** | `0x1890` | `0x1892` | `MI_03` | `0x00` | 64 B / 64 B / 512 B | `MI_04` (In 64 B) |
| 1 | **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `0x1644` | `0x1646` | `MI_03` | `0x00` | 64 B / 64 B / **641 B** | `MI_04` (In 64 B) |
| 2 | **Aerox 5 Wireless** | `0x1852` | `0x1854` | `MI_03` | `0x00` | 64 B / 64 B / 512 B | `MI_04` (In 64 B) |
| 2 | **Arctis Nova Pro Wireless (PC/PS)** | `0x12E0` | *(Base)* | `MI_04&COL01` | **`0x06` ONLY** | 63 B / 63 B / 1023 B | Yok *(`COL02` `0xFF00` / `ReportID 0x07` ayrı)* |
| 3+ | **SteelSeries Arena 9** | `0x1A05` | `0x1A02` | `MI_04&COL01` | **`0x06`** | 63 B / 63 B / 520 B | Yok *(COL02 `0xFF00`/`0x07` hariç)* |
| 3+ | **SteelSeries QcK Prism Cloth XL** | `0x150D` | *(Kablo)* | `MI_00` | `0x00` | 64 B / 64 B / 524 B | Yok |

---

## 1. Dalga 1 — Aerox 3 Wireless Gen 2 (`0x1890` Dongle / `0x1892` Kablo)

> **Kritik Uyarı:** Bu cihaz eski Aerox 3 Wireless 2022 (`0x1838`/`0x183A`) protokolünü **KULLANMAZ**. Aşağıdaki komutlar üretici spesifikasyonlarından belgelenmiştir ancak açık kaynakta **henüz fiziksel donanımda doğrulanmamıştır** — Faz 0'da bu cihaz üzerinde bizzat doğrulanacaktır.

- **Taşıma:** `0xFFC0`, `ReportID = 0x00`, Output/Input = **64 B** (zero-padded).
- **Kablosuz Bayrak (`WIRELESS_FLAG = 0x40`):** Kablolu (`0x1892`) komutun `Byte 0` değerine `| 0x40` uygulanarak 2.4 GHz dongle (`0x1890`) komutu elde edilir.

### Komut Tablosu
> **Yazma-Yalnız (Write-Only) Notu (Karar 3/8):** `0x2D`/`0x6D` (DPI) için bilinen donanım readback komutu **yoktur**. `0xAB`/`0xEB` (polling okuma) ve `0xAA`/`0xEA` (buton okuma) üretici tanımında geçer ancak donanımda henüz test edilmemiştir; Faz 0'da `apps/lab` ile canlı yoklanacaktır. Ana uygulamada (`apps/web`) fare yazma/koruma kullanıcı deneyimi Faz 0 donanım kanıtından sonra Plan #2 öncesinde seçilecektir.

| İşlev | Kablo (`0x1892`) | Dongle (`0x1890`) | Payload Yapısı (ReportID hariç) | Notlar & Doğrulama Durumu |
| :--- | :---: | :---: | :--- | :--- |
| **Firmware Sorgusu** | `90 00` | `D0 00` | `[CMD, 0x00]` → Yanıt: 12 B NUL-sonlandırmalı ASCII | Faz 0 ilk okuma testi |
| **Pil Sorgusu** | `92` | `D2` | `[CMD]` → Yanıt: 2 B `[status, level]` (`level` doğrudan % `0..100`; `status` ham ve belgelenmemiş) | `status` baytı şarj bayrağı varsayılmaz; uyku NACK (`0xFF`) Faz 0'da teyit edilir |
| **X/Y DPI + Lift-Off (Yazma-Yalnız)** | `2D` | `6D` | `[CMD, count(5), activeIdx(0..4), 5 × (x_u16LE, y_u16LE, lod_u8)]` | 100–26.000 DPI (100 adım), her zaman **5 preset** birden gönderilir (28 B + zero pad); donanım readback yok |
| **Polling Rate (Yaz)** | `2B` | `6B` | `[CMD, wirelessRate, wiredRate]` | Kodlama (çıkarım — Faz 0'da doğrulanacak): `00=4000`, `01=2000`, `02=1000`, `03=500`, `04=250`, `05=125` Hz; kablolu en fazla `02` (1000 Hz). Yazma sonrası **300 ms** bekleme! |
| **Polling Rate (Oku — Yoklama)** | `AB` | `EB` *(test)* | `[CMD]` → Yanıt: `[..., wirelessRate, wiredRate]` | Üretici tanımında var, donanımda doğrulanmamış — Faz 0'da test edilecek |
| **Tuş Haritası (Yaz / Oku Yoklama)** | `2A` / `AA` | `6A` / `EA` | `[CMD, 8 × 5 B]` (6 fiziksel tuş + ScrollUp `0x31` + ScrollDown `0x32`) | Eylem byte 0: `0x00` kapalı, `0x01..0x06`/`0x31..0x32` fare, `0x30` DPI döngüsü, `0x51 <hid>` klavye, `0x61 <code>` medya; tüm 8 slot açıkça yazılır |
| **3 Bölge RGB** | `21`, `23`/`A3`, `24`, `25` | `| 0x40` | `direct_write (0x21)`, `lighting_settings (0x23/0xA3)`, `restart/disable (0x24)`, `idle (0x25)` | Faz 0 / Dalga 1 Should-Have (Feature Flag) |
| **Yüksek Verimlilik / Kararlılık** | `28`/`A8`, `15`/`95` | `| 0x40` | Güç tasarrufu (`mode, rate, timeout, auto, battLimit`) & RF kararlılık | Faz 1+ (Feature Flag) |
| **Flash Kayıt (Save)** | `11 00` | `51 00` | `[CMD, 0x00]` | RAM'deki değişiklikleri kalıcı flash'a yazar (`write` sonrası ≥50 ms bekle) |
| **YASAK (Aile Kara Listesi)** | `91` | `D1` | `restore_factory_default` | **`SafetyFirewall` (`mouse-aerox3-gen2` politikası) tarafından KESİNLİKLE BLOKLANIR** |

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
| **Kablosuz Bağlantı Sorgusu** | `BC` | *(yok)* | Output (64 B) | Yanıt `[0xBC, 0x01, ...]` → klavye alıcıya bağlı (Byte 1 veridir, status değil) |
| **Pil Sorgusu** | `D2` | `92` | Output (64 B) | Dongle'da `BC` sonrası sorgulanır; ham pil baytı döner |
| **Canlı Actuation** | `6F` | `2F` | Feature (641 B) + ACK | `[CMD, layer(0=ana,1=ikincil), count(68), {usage, A, B} × 68]` — tam 68 tuş tek pakette! |
| **Canlı Rapid Trigger Aç/Kapa** | `76` | `36` | Feature (641 B) + ACK | `[CMD, count, {usage, enabled} ...]` |
| **Canlı RT Hassasiyet** | `77` | `37` | Feature (641 B) + ACK | `[CMD, count, {usage, tenths_of_mm} ...]` (RT kapalıyken gönderilmez) |
| **Protection Seçimi** | `54` | *(profil)* | Feature (641 B) + ACK | `[0x54, count, {usage, enabled} ...]` (hassasiyet sadece profil kaydıyla) |
| **Rapid Tap (SOCD) Aç/Kapa & Çiftler** | `57` / `58` | *(profil)* | Output (64 B) + ACK | `57 <0\|1>`; `58 <count> [idx, hid1, hid2, modeAndFlag, 0, 0]...` (maks. 10 çift) |
| **Geçici Per-Key RGB / Serbest Bırak** | `61` / `62` | `21` / `22` | `61/21` Feat (no ACK), `62/22` Out (no ACK) | `[CMD, count, {usage, R, G, B} ...]` |
| **OLED 128×40 Geçici / Geri Yükle** | `4A` / `4B` | `0A` / `0B` | Feature (641 B) + ACK | `[CMD, 640 B bitmap]` = tam **641 B**! Dikey sayfa sırası (5 sayfa × 128 B, LSB-first). `4B`/`0B` dahili arka planı geri yükler |
| **Profil Slotu Aktifleştir / Kalıcı Kullan** | `53` / `68` | `13` / `28` | Output (64 B) + ACK | İki sıralı komut: `[0x53\|0x13, slot-1]` (ACK) → `[0x68\|0x28, 0x00]` (ACK); aktivasyon indeksi **0–4** (`slot - 1`) |
| **Profil Oku (12.288 B)** | `83` (ns `0x01`, file **ondalık `10+slot`** = `0x0B..0x0F`) | `83` (ns `0x03`, file `slot` = `0x01..0x05`) | Feature (641 B) + ACK + `receiveFeatureReport(0x00)` | İstek: `[0x83, ns, fileId, 0x00, 0x02, offset_u32LE]`. **24 × 512 B = 12.288 B** (`slot = 1..5`; Slot 2 alıcıda **`0x0C`**, hex `0x12` DEĞİL!). Yanıt: wire `[00, 83, 00, data512...]` → WebHID 641 B payload'da `[0x83, 0x00, data512...]`, yani **`slice(2, 514)`** alınır (Faz 0 `AP-02` başlık doğrulamalı). |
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

### 2.4 ISO UK (88 Tuş) Koordinat Uzayı Notu
- Gen 3 donanımı 3 ayrı uzay kullanır: **88 görsel ISO UK tuşu** ≠ **68 canlı HID usage** ≠ **100 firmware fiziksel profil konumu** (70 analog + 23 dijital + 7 özel).
- `OpenGG` `KEY_INDEX` referansına göre ISO UK'ya özgü iki ek tuşun beklenen analog profil indeksleri (`< 70`): **`0x32` (`50`, Non-US `#~`) → fiziksel indeks `0`** ve **`0x64` (`100`, Non-US `\|`) → fiziksel indeks `43`**. Bu eşlemeler Faz 0 `AP-03`'te gerçek ISO UK klavyeden okunan Schema 19 profil dökümüyle doğrudan doğrulanacaktır.

---

## 3. Dalga 2 — Aerox 5 Wireless (`0x1852` Dongle / `0x1854` Kablo)

- **Taşıma:** `0xFFC0`, `ReportID = 0x00`, Output/Input = **64 B**, Kablosuz Bayrak = `Byte 0 | 0x40`. *(CPI/polling/RGB/buton ayarları yazma-yalnızdır — koruma/kaydetme akışı Faz 0 sonrası Karar 3/8 ile belirlenecektir; pil `0x92`/`0xD2` geri okunur.)*
- **Doğrulanmış Komutlar (`rivalcfg` WTFPL referansından teyit edildi):**
  - **CPI/DPI (1–5 kademe, 100–18.000, TrueMove Air 1-bayt LUT):** `0x2D` / `0x6D`
  - **Polling Rate:** `0x2B` / `0x6B` (`1000=0x00`, `500=0x01`, `250=0x02`, `125=0x03`)
  - **3 Bölge RGB:** `0x21 0x01 <0x00|0x01|0x02> R G B` / `0x61 ...` · **Reactive:** `0x26`/`0x66` · **Rainbow:** `0x22 0xFF`/`0x62 0xFF` · **Açılış Modu:** `0x27`/`0x67` (`00 00` off, `00 01` reactive, `01 00` rainbow, `01 01` reactive-rainbow)
  - **Uyku Süresi (0–20 dk, 3 B ms):** `0x29`/`0x69` · **Karartma Süresi (0–1200 sn, 3 B ms):** `0x23 0x0F 0x01 0x00 0x00 <3 B ms>` / `0x63 ...`
  - **Buton Atama (11 slot × 5 B: 9 fiziksel + ScrollUp/Down):** `0x2A`/`0x6A` (Sol yan rocker + sniper dahil 9 buton)
  - **Pil Sorgusu:** `0x92`/`0xD2` → Yanıt 2 B: `isCharging = Boolean(data[1] & 0x80)`, `percent = ((data[1] & 0x7F) - 1) * 5` (Uyku NACK `0xFF` filtrelenir!)
  - **Flash Kayıt:** `0x11 0x00` / `0x51 0x00`

---

## 4. Dalga 2 — Arctis Nova Pro Wireless (`0x12E0` PC/PS Base Station)

- **Taşıma (`MI_04&COL01` vs `MI_04&COL02` Ayrımı):**
  - **`MI_04&COL01` (`0xFFC0`, Kontrol Kanalı):** Yalnızca **`ReportID = 0x06`** taşır (In 63 B / Out 63 B / Feat 1023 B; wire = 64 B). WebHID'de `sendReport(0x06, payload63)` çağrılır, payload başına tekrar `0x06` KONULMAZ.
  - **`MI_04&COL02` (`0xFF00`, Olay/Sync Kanalı):** **`ReportID = 0x07`** (`0x07 0xB7` asenkron pil itişi, `0x07 0x25` ses tekerleği) bu ayrı koleksiyonda yaşar ve Windows'ta yazmaya kapalıdır; **`0x07` raporları Windows Chrome'da `COL01` (`0xFFC0`) üzerinden GELMEZ**. Faz 0-B'de (`apps/lab`) Windows Chrome'un `COL02`'yi salt-okunur dinleyip dinleyemediği canlı ölçülecek, Dalga 2 öncesinde gerçek kanıta göre yalnızca `0x06 0xB0` polling veya iki aşamalı dinleme seçilecektir (Karar 4/8).
- **Zamanlama:** Komutlar arası minimum **50 ms**; USB ilk bağlantı sonrası baz istasyonu açılışı için 5000 ms bekleme toleransı; kablosuz kulaklık uyandığında 100 ms aralıklı yeniden sorgulama.
- **Bootloader Kara Listesi:** `0x12E1` Base Station Bootloader PID'sidir — `SafetyFirewall` tarafından kesinlikle bloklanır.
- **Doğrulanmış Komutlar (Payload `Byte 0` = Alt Komut, `ReportID = 0x06`):**
  - **Durum & Çift Pil Sorgusu:** `B0` → Yanıt (`ReportID 0x06`, `Byte 0 = 0xB0`):
    - `payload[1]` BT güç açılış | `payload[2]` BT oto-susturma | `payload[3]` BT güç | `payload[4]` BT bağlantı
    - **`payload[5]` Kulaklık pili** | **`payload[6]` Şarj yuvası yedek pil** | `payload[7]` Transparency seviyesi | `payload[8]` Mikrofon durumu | `payload[9]` ANC | `payload[10]` Mic LED parlaklığı | `payload[11]` Otomatik kapanma (dk) | `payload[12]` 2.4G modu | `payload[13]` Eşleşme | **`payload[14]` Kulaklık güç durumu** (`0x01` kapalı, `0x02` kabloda, `0x08` açık)
    - *(Not: `nova_pro_wireless.yaml`'daki ofsetler 0x06 Report ID dahil indekslerdir; WebHID'de `ReportID` ayrı geldiği için tüm indeksler **-1 kaydırılarak** yukarıdaki `payload[i]` konumlarına denk gelir — Faz 0-B'de `apps/lab` ile 1 saniyede teyit edilecektir!)*
  - **Ses Tekerleği Okuma:** `20` → Yanıt (`ReportID 0x06`, `Byte 0 = 0x20`): `payload[2]` baz istasyonu ses seviyesi (`0..56`, Report ID hariç ofset).
  - **Ayarlar (`ReportID 0x06`):**
    - `39 <0..3>`: Sidetone (0=Kapalı, 1=Düşük, 2=Orta, 3=Yüksek)
    - `BD <val>`: ANC / `B9 <val>`: Transparency seviyesi
    - `2E <presetIdx>`: EQ ön ayarı | `33 <10 × byte>`: 10-bant Özel EQ (her bant `0..40`, formül `2 × (10 + dB)`, `20 = 0 dB`)
    - `C1 <val>`: Otomatik kapanma süresi | `37 <0x01..0xA0>`: Mikrofon ses seviyesi | `BF <0..10>`: Mikrofon susturma LED parlaklığı | `27 <0x01|0x02>`: Gain (Low/High) | `C3 <0x00|0x01>`: 2.4G hız/menzil modu | `43 <val>`: Line-Out modu
  - **Sonar Kilidi Koruması:** `0x49 0x01` / `0x8D 0x01` (Sonar/ChatMix yazılım modu) webGG tarafından **HİÇ GÖNDERİLMEZ** (`SafetyFirewall` varsayılan engelli); böylece baz istasyonu tekerleği kesintisiz olarak yerel donanım ses modunda kalır. (Yalnızca gelecekte bilinçli test edilirse çıkışta `0x49 0x00` ve `0x8D 0x00` gönderilmesi zorunludur.)
  - **Base Station 128×64 OLED (Should-Have):** Dalga 2 genişleme aşamasında `ggoled` referansından clean-room olarak dokümante edilip eklenecektir.

---

## 5. Dalga 3+ — Gelecek Kayıtlı Donanımlar

- **SteelSeries QcK Prism Cloth XL (`0x150D`):** `MI_00`, `0xFFC0`, `ReportID 0x00`, In/Out 64 B, Feat 524 B. 2 bölgeli RGB kontrolü `OpenRGB` `SteelSeriesMousematController` referansından clean-room olarak Dalga 3'te eklenecektir.
- **SteelSeries Arena 9 (`0x1A05` / `0x1A02`):** `MI_04&COL01`, `0xFFC0`, `ReportID 0x06`, In/Out 63 B, Feat 520 B (Nova Pro ile aynı `0x06`/`0x07` ses baz istasyonu taşıma ailesinde!). Açık kaynakta tam komut seti henüz sınırlı olduğu için Dalga 3'te `apps/lab` üzerinden pasif keşifle çıkarılacaktır.
