# 05 — Faz 0 Donanım Doğrulama Planı (Önce Windows Chrome → Sonra Linux / macOS Chromium)

Bu test planı, ürün kodunun temel yazma modüllerini açmadan önce gerçek donanımlar üzerindeki **tüm kritik bilinmeyenleri** sıfır riskle (önce salt-okunur, ardından kontrollü tek-parametre doğrulama) kapatmak için hazırlanmıştır.

> **Faz 0 + Dalga 1 Canlı Donanım Doğrulama Durumu (2026-12-10):**
> - **Aerox 3 Wireless Gen 2 (`0x1890`):** `A3-01..04`, **yeni keşif `A3-04b` (`0xED` DPI okuma gerçekten çalışıyor! — `[1000 / 1600* / 2400 / 3000]` → post-RAM `[400 / 800* / 1600 / 2400 / 3200]`)**, **`A3-07` (`51 00` Flash Kayıt)**, **`A3-06` (`6B`/`EB` 4000→1000→4000 Hz kendiliğinden geri yüklemeli roundtrip)** ve **`A3-05` (`6D` geçici RAM DPI)** **Windows Chrome'da canlı PASS**.
> - **Apex Pro TKL Wireless Gen 3 (`0x1644` 2.4 GHz Dongle):** `AP-01`, `AP-02/03` (ISO UK 100-tuş + Backup `fe90303d`), **`AP-04` (`4A`/`4B` OLED RAM + `62` RGB release)**, **`AP-05` (`6F` canlı 68-tuş Actuation + `53`/`68` Slot 2 reload)** ve **`AP-06` (`E6` Slot 5 çift-ad-uzayı no-op Flash doğrulama, 12.288 B bayt-bayt birebir + Backup `407b6605`)** **Windows Chrome'da canlı PASS**.
> - **Kalan Fiziksel Adımlar:** `Apex Pro Gen 3` USB-C kablosu takılıp `W0-04` (`0x1646`) & `W0-05` çift bağlantı testi, `Aerox 3` güç anahtarı kapat/aç ile RAM uçuculuk gözlemi, `Aerox 5` (`0x1852` şu an uykuda `0x40 0xFF`) uyanık pil testi ve yeni `http://localhost:5174/` uygulamasında tek seferlik Chrome cihaz seçimi.

---

## 1. Test Öncesi Hazırlık (Windows Chrome — Zorunlu Adımlar)

1. **SteelSeries GG Süreçlerini Kapatma:**
   - Sistem tepsisinden SteelSeries GG'den tamamen çıkın ve `SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe`, `SteelSeriesGGClient.exe` süreçlerinin durduğunu doğrulayın (`Get-Process SteelSeries* -ErrorAction SilentlyContinue` boş dönmeli).
   - *(İsteğe bağlı — yalnızca yeni/bilinmeyen bir opcode yakalanacaksa GG geçici açılıp Wireshark + USBPcap ile pasif yakalama yapılır, canlı WebHID testinde tekrar kapatılır.)*
2. **Chrome Ortamı:** Kurulu Google Chrome (`v158+`) üzerinde ayrı bir sekmede `chrome://device-log` açık tutulur (yalnızca **HID** filtresi seçili).
3. **Güvenlik Kuralı:** `apps/lab` açıldığında varsayılan olarak **Salt-Okunur (Read-Only) Mod** etkindir; yazma testleri tek tek açık onayla ve öncesinde ham profil/ayar yedeği alınarak yürütülür.

---

## 2. Faz 0-A: Windows Chrome — Dalga 1 Cihazları (İlk Başlangıç)

### Test Grubu 1: Pasif HID Descriptor & Bağlantı Doğrulaması (Sıfır Yazma)
| Test ID | Cihaz & Mod | Beklenen Sonuç | Doğrulama Kaydı |
| :--- | :--- | :--- | :--- |
| **W0-01** | Aerox 3 Wireless Gen 2 — Dongle (`0x1890`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / Feat 512 B) + `0xFFC1` (In 64 B) Chrome'da hatasız açılır | [x] PASS (`0xFFC0` ID `0x00`, In 64 B / Out 64 B / Feat 512 B + `0xFFC1` In 64 B) |
| **W0-02** | Aerox 3 Wireless Gen 2 — USB-C Kablo (`0x1892`) | Kablo takıldığında PID `0x1892` görünür; `0xFFC0` ve `0xFFC1` boyutları kaydedilir | [x] PASS (`0xFFC0` ID `0x00` 64/64/512 B + `0xFFC1` ID `0x00` 64 B) |
| **W0-03** | Apex Pro TKL Gen 3 — Dongle (`0x1644`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / **Feat 641 B**) + `0xFFC1` (In 64 B) hatasız açılır | [x] PASS (`0xFFC0` ID `0x00` 64/64/641 B + `0xFFC1` ID `0x00` 64 B) |
| **W0-04** | Apex Pro TKL Gen 3 — USB-C Kablo (`0x1646`) | Kablo takıldığında PID `0x1646` görünür; `Feat` boyutunun `641 B` olduğu doğrulanır | [ ] |
| **W0-05** | Çift Bağlantı Birleştirme & 4-Topoloji Hot-Plug (`LogicalDeviceManager` — Karar 2/8) | Tüm çift-PID cihazlar (`0x1890`/`0x1892`, `0x1644`/`0x1646`, `0x1852`/`0x1854`, `0x1A05`/`0x1A02`) 4 topolojide (yalnızca kablolu, yalnızca kablosuz, eşzamanlı çift bağlantı, `connect`/`disconnect` hot-plug düşüşü via `subscribeWebHidHotplug` + `resolveSiblingModePid`) tek kart sunar; varsayılan USB-C seçilir, manuel `[USB-C / 2.4 GHz]` geçişi (`Apex Pro` `wired->wireless` `cacheSyncWarning`) ve kablo sökülünce kardeş PID'ye düşüş doğrulanır | [ ] |
| **W0-06** | `0xFFC1` Olay Kanalı Gözlemi (Karar 1/8 Kanıtı) | `apps/lab`'daki ayrı *"Olay Hattı Dinle (`0xFFC1`)"* butonuyla fare DPI tuşuna ve klavye OLED/profil tuşuna basılır; `parseAsyncHardwareEvent` olayları (`0x12` pil, `0x2E` DPI kademesi, `0x2F` polling, `0x3C` kablosuz bağlantı) kaydedilir | [ ] *(Kısmi kanıt PASS: `0xFFC1` `0x1892`/`0x1644`/`0x1852`'de açıldı ve `0x1892` sıfır polling ile unsolicited `92 01 34` → `92 01 37` [%52→%55] itti; `0x12`/`0x2E`/`0x2F`/`0x3C` ayrıştırıcısı hazır. **Karar 1/8 Geçici Tercih: Seçenek C** [`0xFFC0` + `0xFFC1` iki adımlı canlı senkron — kullanıcı nihai kararını daha sonra tekrar değerlendirecek]; manuel DPI/OLED tuş gözlemi Dalga 1 başlangıcında tamamlanır)* |

### Test Grubu 2: Aerox 3 Wireless Gen 2 (`0x1890` / `0x1892`) — İlk Donanım Protokol Doğrulaması
> **Canlı Durum (2026-12-10 — `0x1890` & `0x1892` Okuma + `0x1890` Kontrollü Yazma PASS):** Hem USB-C (`0x1892`: `0x90`, `0x92`, `0xAB`, `0xAA` + `0xFFC1`) hem 2.4 GHz dongle (`0x1890`: `0xD0`, `0xD2`, `0xEB`, `0xEA` + **`0xED`**) üzerinde okuma komutları ve `0x1890` kontrollü yazma paketi (`A3-07`, `A3-06` roundtrip, `A3-05`) canlı doğrulanmıştır. **Kritik Bulgu:** `A3-04b` (`0xED`) canlı testte `write-only` sanılan `1..5` kademe DPI tablosunun **gerçekten geri okunabildiğini** kanıtlamıştır (`Aerox3Gen2Driver.writeOnlyDpi = false`, `parseAerox3DpiReply` + `0xFFC1` `0x12`/`0x2E`/`0x2F`/`0x3C` olayları). (GG yerel SQLite gölge deposu + RGB/bazı butonların koruyucu doğası nedeniyle **Karar 3/8 Seçenek A** yine de geçerli kalır; `A3-04b` (`0xAD`) USB-C doğrulaması ve fare kapat/aç RAM uçuculuk gözlemi kalan adımlardır.)

| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :--- |
| **A3-01** | Firmware Oku *(salt-okunur)* | Kablo: `90 00` · Dongle: `D0 00` | 12 B ASCII firmware sürümü döner | `0x1892`: [x] PASS (`"1.1.6"`) · `0x1890`: [x] PASS (`"1.1.6"`) |
| **A3-02** | Pil Oku *(salt-okunur)* | Kablo: `92` · Dongle: `D2` | Echo'lu yanıt **`[0x92\|0xD2, status, level, ...]`** (`level` doğrudan %); `rawStatus` (şarj/deşarj), `0xFFC1` itişi ve uyku NACK (`[0x40, 0xFF]`/`[0xD2, 0xFF]`) kaydedilir | `0x1892`: [x] PASS (`92 01 34` → `92 01 37`, %52→%55, **`rawStatus=0x01` şarjda** + `0xFFC1` unsolicited push) · `0x1890`: [x] PASS (`d2 00 53 ...` %83 ve `d2 00 49 ...` **%73**, **`rawStatus=0x00` deşarjda**) |
| **A3-03** | Polling Rate Oku *(salt-okunur)* | Kablo: `AB` · Dongle: `EB` | Mevcut `wirelessRate`/`wiredRate` kodları (`00=4000`..`05=125 Hz`) okunur ve çözülür (`parseAerox3PollingReply`) | `0x1892`: [x] PASS (`ab 00 02 ...`: kablosuz 4000 Hz, kablolu 1000 Hz) · `0x1890` (`0xEB`): [x] PASS (`eb 00 02 ...`: kablosuz 4000 Hz, kablolu 1000 Hz) |
| **A3-04** | Tuş Haritası Oku *(salt-okunur)* | Kablo: `AA` · Dongle: `EA` | Tam 41 B (`[CMD, 8 × 5 B]`) buton haritası okunur ve 8 slot çözülür (`parseAerox3ButtonMapReply`) | `0x1892`: [x] PASS (tam 8×5 B harita: `aa 01 00 00 00 00 02 ... 30 ... 31 ...`) · `0x1890` (`0xEA`): [x] PASS (`ea 01 00 00 00 00 02 ... 30 ... 31 ... 32 ...` → `S1:Left Click..S6:DPI Cycle, S7:Scroll Up, S8:Scroll Down`) |
| **A3-04b** | DPI Okuma Yoklaması *(salt-okunur, `writeOnlyDpi = false`)* | Kablo: `AD` · Dongle: `ED` (`write \| 0x80` simetrisi) | `1..5` kademe `(x, y, lod)` `parseAerox3DpiReply` ile ham DPI hex özeti ve çözülen kademeler döner (`[CMD, count(1..5), activeIdx, ...5B×count]`) | **`0x1890` [x] PASS (CANLI KEŞİF — `writeOnlyDpi = false`!):** İlk okuma `ed 04 01 e8 03 e8 03 00 40 06 40 06 00 60 09 60 09 00 b8 0b b8 0b ...` → **`active=#2, stages=[1000 / 1600* / 2400 / 3000]`**. `A3-05` sonrası `ed 05 01 90 01 ...` → **`[400 / 800* / 1600 / 2400 / 3200]`** ile RAM değişikliği anlık okundu (`0x1892` `0xAD` kablo testi beklemede) |
| **A3-05** | Canlı DPI Yazma *(RAM, Save YOK)* | `2D`/`6D` ile 5 bilinen preset (`400/800*/1600/2400/3200`) | İmleç hızı / `0xED` RAM değeri anında değişir; yeniden başlatmada eski haline döndüğü (uçucu olduğu) gözlenir | **`0x1890` [x] PASS (`6d 05 01 90 01 ...` → ACK `6d 00` + `0xED` readback teyidi; *güç kapat/aç ile kalıcı olmayan RAM uçuculuğu teyidi kullanıcıya bırakıldı*)** |
| **A3-06** | Polling Rate Yazma + 300 ms bekleme + Geri Yükleme | `2B`/`6B` + `AB`/`EB` readback | Yeni rate uygulanır, 300 ms sonra readback ile doğrulanır ve orijinal rate (`4000/1000Hz`) otomatik geri yüklenir | **`0x1890` [x] PASS:** `6b 02 02` (`1000/1000Hz`) → `eb 02 02` doğrulandı → `6b 00 02` (`4000/1000Hz`) → `eb 00 02` otomatik geri yüklendi! |
| **A3-07** | Flash Kayıt (Save) | `11 00` / `51 00` (`A3-05` ÖNCESİNDE temiz bellek üzerinde) | Komut `51 00` ACK döner (`A3-05` öncesi çalıştırılarak kayıtlı Flash DPI korundu) | **`0x1890` [x] PASS** (`51 00` gönderildi ve `51 00 ...` ACK alındı) |

### Test Grubu 3: Apex Pro TKL Wireless Gen 3 ISO UK (`0x1644` / `0x1646`) — WebHID & ISO UK Doğrulaması
| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :--- |
| **AP-01** | Bağlantı & Pil *(salt-okunur)* | Dongle: `BC`, ardından `D2` · Kablo: `92` | Uyanıkta `BC` yanıtı `[0xBC, 0x01]` ve `D2`/`92` pil değeri `((state & 0x7F) - 1) * 5` (`1..21` adımları) + `0x80` şarj biti ile çözülür (bayt `2..5` eski FW kuyruğu ayrıştırılır); uykuda/kapalıyken `BC=0x00` kısa devresi ve `D2` → `[0x40, 0x0F, ...]` Gen 3 uyku NACK'ı sıfır timeout ile yakalanır | `0x1644`: [x] PASS — uyanıkta `BC=01` & `D2` (`d2 05 32 34 2e 31 ...`, **`payload[1]=0x05 == %20` fiziksel OLED ekranıyla doğrulandı** → `((state & 0x7F) - 1) * 5` + `0x80` şarj bayrağı, eski FW `"24.1"` kuyruğu yoksayılır); **uykuda/kapalıyken `BC=00` (`bc 00 ...`) ve `D2` → `40 0f ...` Gen 3 uyku NACK'ı canlı doğrulandı** (`isApexWirelessSleepNackFrame`) · `0x1646`: [ ] |
| **AP-02** | Tam Profil Readback *(salt-okunur)* | Dongle (Slot 2, ondalık `10+2=12=0x0C`): **`83 01 0C 00 02 <offsetLE32>`** · Kablo: **`83 03 02 00 02 <offsetLE32>`** | Chrome `receiveFeatureReport(0x00)` 641 B başlık (`[0x83, 0x00, data512]`, `slice(2,514)`) doğrulanır; 24 × 512 B = **12.288 B**, `Schema === 19`, **CRC-32 IEEE == stored CRC**, IndexedDB SHA-256 + `storage.persist()` doğrulanır | `0x1644`: [x] PASS (`"Default 1"`, Schema 19, IEEE CRC `0xD62CC281`, SHA-256 `aa27dd8f85c8540ce9dfe6421e87109cfadfdad81a9c6a05c4b208a846a6fccb`, `storage.persist=Korumalı`) · `0x1646`: [ ] |
| **AP-03** | **ISO UK 100-Tuş Matrisi (`0x32`, `0x64`, tam bölge haritası)** | Gerçek Slot 2 `"Default 1"` Schema 19 profilinin `48..547` (100×5 B) ana atama tablosu çevrimdışı SHA-256 + CRC-32 `0xD62CC281` doğrulamasıyla taranır | Tüm ISO UK tuş indeksleri (`0x32`, `0x64`, `0x28`, `0x35`, `0x31`) ve 100-tuş bölgeleri (analog/dolgu/dijital/özel) kesinleştirilir | `0x1644`: [x] **PASS (%100 Doğrulandı — 2026-12-10):** `Grave/~ (0x35)=idx0` (ofset `48`), `ANSI \ (0x31)=idx27` (ofset `183`, ISO UK'de kullanılmayan yuva), **`Non-US #~ (0x32)=idx40`** (Analog, ofset `248`, `'` `0x34` `idx39` ↔ `Enter` `0x28` `idx41`), `Enter (0x28)=idx41` (ofset `253`), **`Non-US \| (0x64)=idx43`** (Analog, ofset `263`, Left Shift `0xE1` `idx42` ↔ `Z` `0x1D` `idx44`). Bölgeler: `idx0..67` = 68 aktif analog (`idx67=Backspace 0x2A`), `idx68..69` = 2 boş analog dolgu (`0x00`), `idx70..92` = 23 dijital (`Esc`, `F1..F12`, `Ins/Home/PgUp/Del/End/PgDn`, `Arrows`), `idx93..99` = Medya (`fn=0x61`) + OLED/Menü tekerleği (`idx96`, `fn=0x62, key=0x0D`) |
| **AP-04** | Kanal Kapısı & Geçici OLED *(RAM)* | `62`/`22` (RGB release) + 31 ms → `4A`/`0A` (128×40 dikey-sayfa test deseni) → `4B`/`0B` (geri yükle) | 641 B Feature paketi ACK (`data[1] === 0x00`) döner, OLED'de desen doğru yönelimde görünür ve `4B`/`0B` ile eski ekran geri gelir | **`0x1644` [x] PASS** (`62 00` + `4a 00` + `4b 00` ACK OK!) · `0x1646`: [ ] |
| **AP-05** | Canlı Actuation *(RAM, Save YOK)* | `62`/`22` + 31 ms → `6F`/`2F` (tam 68 tuş, tek tuş değişmiş) | ACK (`data[1] === 0x00`) döner; slot yeniden yüklenince (`53`/`68` veya `13`/`28`) orijinal değer geri gelir | **`0x1644` [x] PASS** (`6f 00` 68 tuş ACK + `53 00` / `68 00` Slot 2 reload ACK OK!) · `0x1646`: [ ] |
| **AP-06** | Güvenli Flash Commit *(yalnızca boş/yedek Slot 5)* | Slot 5 yedeğini al → aynı baytları (no-op) yaz (kablosuzda `42`/`43` `ns 3 file 5` + `02`/`03` `ns 1 file 0x0F`, USB'de `02`/`03` `ns 3 file 5`) → `E6`/`A6 04` doğrula → readback SHA-256 karşılaştır *(önce [07-HARDWARE-RECOVERY-RUNBOOK.md](./07-HARDWARE-RECOVERY-RUNBOOK.md) Faz 0 manuel kurtarma notunu okuyun)* | Bayt-bayt birebir eşleşme; Slot 2 değişmemiş kalır | **`0x1644` [x] PASS (Çift Ad-Uzayı `ns 0x03` + `ns 0x01` + `0xE6` 12.288 B bayt-bayt doğrulandı! Backup `407b6605`, SHA `3d3694468f86`)** · `0x1646`: [ ] |

---

## 3. Faz 0-B: Windows Chrome — Dalga 2 & 3 Pasif Envanter Kontrolleri

- **Aerox 5 Wireless (`0x1852` / `0x1854`):**
  - [x] `0x1852` HID descriptor PASS (`0xFFC0` ID `0x00` 64/64/512 B + `0xFFC1` ID `0x00` 64 B).
  - [x] `0x1852` uyku NACK doğrulandı + **2026-12-10 canlı tekrar doğrulaması PASS**: fare uykudayken `0xD2` isteğine **`40 ff 31 31 2e 34 ...`** (`[0x40, 0xFF]` öneki + bayt `2..5` eski FW `"11.4"` kuyruğu) döndü ve `apps/lab` `Aerox 5 Battery: SLEEPING (0x40 0xFF)` (`ok: true`, sıfır timeout) üretti.
  - [ ] `0x1852` uyanık pil sorgusu, `0x1854` USB-C eşliği ve **SteelSeries GG'nin fare ayarlarını donanımdan mı yoksa yerel gölge veritabanından mı okuduğunun kara-kutu analizi** *(Dalga 1 başlangıcı / Dalga 2 hazırlığına planlandı)*.
- **Arctis Nova Pro Wireless (`0x12E0` — Karar 4/8 Kanıtı):**
  - [x] **`COL01 0xFFC0` (`ReportID 0x06`, 63/63/1023 B) ve `COL02 0xFF00` (`ReportID 0x07`, 63/63/63 B) HER İKİSİ DE Windows Chrome'da temiz açıldı!**
  - [x] `0x06 B0` PASS (`headsetBat=0`, `dockBat=8`, `power=0x01` — WebHID Report ID hariç `-1` ofset kayması canlı teyit edildi).
  - [x] `0x06 20` PASS (`wheelVolumeByte=40` + devam baytlarında **10-bant EQ değerleri** okundu).
  - **Karar 4/8 Kaydı:** **Geçici Tercih: Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron ile ilerlenecek; *kullanıcı nihai kararını daha sonra tekrar değerlendirecektir — açık gözden geçirme notu*). Sonar hijack (`0x8D 0x01` / `0x49 0x01`) kalıcı yasaklıdır.
- **SteelSeries QcK Prism Cloth XL (`0x150D`, yalnızca USB kablolu):**
  - [x] HID descriptor PASS (`MI_00`, `0xFFC0`, `ReportID 0x00`, 64/64/524 B; yazma Dalga 3'te).
- **SteelSeries Arena 9 (`0x1A05` USB kablolu/baz hoparlör [`baseStation`, 2.4 GHz dongle DEĞİL] / `0x1A02`):**
  - [x] HID descriptor PASS + **2026-12-10 canlı tekrar doğrulaması PASS** (`apps/lab`'da **`Baz İstasyonu`** rozeti temiz görüntülendi) — **`COL01 0xFFC0` (`ReportID 0x06`, 63/63/520 B) ve `COL02 0xFF00` (`ReportID 0x07`, 63/63/yok) HER İKİSİ DE Windows Chrome'da temiz açıldı** (yazma Dalga 3'te).

---

## 4. Faz 0-Linux: Linux Chrome Doğrulama Planı *(Windows Tamamlandıktan Sonra)*

Windows Chrome üzerindeki Dalga 1–2 testleri ve sürücüleri tamamlandıktan sonra Linux ortamında şu adımlar yürütülür:

1. **Tarayıcı Doğrulaması:** Native `.deb` / `.rpm` Google Chrome kurulu olduğu doğrulanır (Snap/Flatpak değil).
2. **`udev` Kuralı Kurulumu:** *(Dalga 3 Linux fazında `docs/99-steelseries-webgg.rules` olarak depoya eklenecektir)*
   ```bash
   # /etc/udev/rules.d/99-steelseries-webgg.rules
   SUBSYSTEM=="hidraw", ATTRS{idVendor}=="1038", MODE="0660", TAG+="uaccess"
   ```
   Ardından `sudo udevadm control --reload-rules && sudo udevadm trigger` ve cihazları yeniden takma.
3. **Çapraz Platform Parity Testi:**
   - `chrome://device-log` üzerinde sıfır `Permission denied` hatası.
   - `WebHidTransport`'un Linux'ta çoklu koleksiyonlu tek `HIDDevice` nesnesinden doğru `0xFFC0`, `0xFFC1` ve `0xFF00` koleksiyonlarını Windows ile birebir aynı şekilde seçmesi (ve paylaşılan `HIDDevice` üzerinde bir kanal kapanırken diğerinin açık kalması).
   - Çekirdek `hid-steelseries` modülü aktifken Nova Pro (`0x12E0`) ve farelerde `PacketDemuxer`'ın çekirdek arka plan yanıtlarını sessizce ayıklaması.
   - Test grupları `W0`, `A3`, `AP` ve Dalga 2 okuma/yazma testlerinin Linux Chrome'da yeniden koşulup onaylanması.

---

## 5. Faz 0-macOS: macOS Chromium Doğrulama Notu *(Dalga 3 — Windows & Linux Sonrası)*

Dalga 3 çapraz platform doğrulaması kapsamında macOS üzerindeki Chromium tabanlı tarayıcılarda (`Chrome`, `Edge`, `Brave`, `Opera`) ek kernel sürücüsü veya `udev` kuralı gerekmeksizin:
- `IOHIDManager` üzerinden `0xFFC0`, `0xFFC1` ve `0xFF00` koleksiyonlarının açılışı ile dinamik `reportId` / payload boyutlarının Windows/Linux ile birebir eşleşmesi doğrulanır.
- Arka planda çalışan SteelSeries GG macOS süreçlerinin kapalı olduğu teyit edilerek `W0`, `A3`, `AP` ve Dalga 2 okuma/yazma parity testleri koşulur.
