# 05 — Faz 0 Donanım Doğrulama Planı (Önce Windows Chrome → Sonra Linux / macOS Chromium)

Bu test planı, ürün kodunun temel yazma modüllerini açmadan önce gerçek donanımlar üzerindeki **tüm kritik bilinmeyenleri** sıfır riskle (önce salt-okunur, ardından kontrollü tek-parametre doğrulama) kapatmak için hazırlanmıştır.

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
| **W0-01** | Aerox 3 Wireless Gen 2 — Dongle (`0x1890`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / Feat 512 B) + `0xFFC1` (In 64 B) Chrome'da hatasız açılır | [ ] |
| **W0-02** | Aerox 3 Wireless Gen 2 — USB-C Kablo (`0x1892`) | Kablo takıldığında PID `0x1892` görünür; `0xFFC0` ve `0xFFC1` boyutları kaydedilir | [x] PASS (`0xFFC0` ID `0x00` 64/64/512 B + `0xFFC1` ID `0x00` 64 B) |
| **W0-03** | Apex Pro TKL Gen 3 — Dongle (`0x1644`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / **Feat 641 B**) + `0xFFC1` (In 64 B) hatasız açılır | [x] PASS (`0xFFC0` ID `0x00` 64/64/641 B + `0xFFC1` ID `0x00` 64 B) |
| **W0-04** | Apex Pro TKL Gen 3 — USB-C Kablo (`0x1646`) | Kablo takıldığında PID `0x1646` görünür; `Feat` boyutunun `641 B` olduğu doğrulanır | [ ] |
| **W0-05** | Çift Bağlantı Birleştirme (`LogicalDeviceManager` — Karar 2/8) | Kablo + Dongle aynı anda takılıyken (`1892`+`1890` veya `1646`+`1644`) `LogicalDeviceManager` + `DEVICE_CATALOG` tek kart sunar, varsayılan USB-C'yi seçer ve manuel `[USB-C / 2.4 GHz]` geçişini destekler | [ ] |
| **W0-06** | `0xFFC1` Olay Kanalı Gözlemi (Karar 1/8 Kanıtı) | `apps/lab`'daki ayrı *"Olay Hattı Dinle (`0xFFC1`)"* butonuyla fare DPI tuşuna ve klavye OLED/profil tuşuna basılır; gelen ham paketler kaydedilerek Plan #2 için Seçenek A vs B kullanıcı `/grill-me` onayıyla kararlaştırılır | [ ] *(Kısmi kanıt: `0xFFC1` `0x1892`/`0x1644`/`0x1852`'de açıldı ve `0x1892` sıfır polling ile unsolicited `92 01 34` → `92 01 37` [%52→%55] itti; DPI/OLED manuel tuş basımı bekleniyor)* |

### Test Grubu 2: Aerox 3 Wireless Gen 2 (`0x1890` / `0x1892`) — İlk Donanım Protokol Doğrulaması
> **Canlı Durum (`0x1892` USB-C PASS):** `0x1892` USB-C üzerinde **`0x90`, `0x92`, `0xAB` (polling) ve `0xAA` (8×5 B tuş haritası) OKUNABİLİR olduğu canlı doğrulanmıştır!** Aerox 3 Gen 2'de yalnızca `2D`/`6D` (DPI) yazma-yalnız kalmıştır. Dongle (`0x1890`, `| 0x40`) readback eşliği (`D0`/`D2`/`EB`/`EA`) ve RAM/Flash yazma testleri (`A3-05..07`) tamamlandıktan sonra Karar 3/8 kullanıcı `/grill-me` onayına sunulacaktır.

| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :--- |
| **A3-01** | Firmware Oku *(salt-okunur)* | Kablo: `90 00` · Dongle: `D0 00` | 12 B ASCII firmware sürümü döner | `0x1892`: [x] PASS (`"1.1.6"`) · `0x1890`: [ ] |
| **A3-02** | Pil Oku *(salt-okunur)* | Kablo: `92` · Dongle: `D2` | Echo'lu yanıt **`[0x92\|0xD2, status, level, ...]`** (`level` doğrudan %); `rawStatus`, `0xFFC1` itişi ve uyku NACK (`[0x40, 0xFF]`/`[0xD2, 0xFF]`) kaydedilir | `0x1892`: [x] PASS (`92 01 34` → `92 01 37`, %52→%55, `rawStatus=0x01` şarjda + `0xFFC1` unsolicited push) · `0x1890`: [ ] *(deşarj & uyku NACK bekleniyor)* |
| **A3-03** | Polling Rate Oku *(salt-okunur)* | Kablo: `AB` · Dongle: `EB` | Mevcut `wirelessRate`/`wiredRate` kodları (`00=4000`..`05=125 Hz`) okunur ve çözülür (`parseAerox3PollingReply`) | `0x1892`: [x] PASS (`ab 00 02 ...`: kablosuz 4000 Hz, kablolu 1000 Hz) · `0x1890` (`0xEB`): [ ] |
| **A3-04** | Tuş Haritası Oku *(salt-okunur)* | Kablo: `AA` · Dongle: `EA` | Tam 41 B (`[CMD, 8 × 5 B]`) buton haritası okunur ve 8 slot çözülür (`parseAerox3ButtonMapReply`) | `0x1892`: [x] PASS (tam 8×5 B harita: `aa 01 00 00 00 00 02 ... 30 ... 31 ...`) · `0x1890` (`0xEA`): [ ] |
| **A3-05** | Canlı DPI Yazma *(RAM, Save YOK)* | `2D`/`6D` ile 5 bilinen preset (ör. 400/800/1600/2400/3200) | İmleç hızı anında değişir; yeniden başlatmada eski haline döndüğü (uçucu olduğu) gözlenir | [ ] |
| **A3-06** | Polling Rate Yazma + 300 ms bekleme | `2B`/`6B` + `AB`/`EB` readback | Yeni rate uygulanır ve readback ile doğrulanır; 300 ms gecikme yeterliliği teyit edilir | [ ] |
| **A3-07** | Flash Kayıt (Save) | `11 00` / `51 00` (≥50 ms sonra) | Fare kapatılıp açıldığında ayar kalıcı kalır | [ ] |

### Test Grubu 3: Apex Pro TKL Wireless Gen 3 ISO UK (`0x1644` / `0x1646`) — WebHID & ISO UK Doğrulaması
| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :--- |
| **AP-01** | Bağlantı & Pil *(salt-okunur)* | Dongle: `BC`, ardından `D2` · Kablo: `92` | `BC` yanıtı `[0xBC, 0x01]`; `D2` `payload[1]` ham pil değeri okunur (bayt `2..5` eski FW kuyruğu ayrıştırılır) | `0x1644`: [x] `BC=01` PASS; `D2` = `d2 05 32 34 2e 31 ...` (`payload[1]=0x05`, bayt 2..5 eski FW `"24.1"` kuyruğu; % vs bar ölçeği kullanıcı OLED teyidine açık) · `0x1646`: [ ] |
| **AP-02** | Tam Profil Readback *(salt-okunur)* | Dongle (Slot 2, ondalık `10+2=12=0x0C`): **`83 01 0C 00 02 <offsetLE32>`** · Kablo: **`83 03 02 00 02 <offsetLE32>`** | Chrome `receiveFeatureReport(0x00)` 641 B başlık (`[0x83, 0x00, data512]`, `slice(2,514)`) doğrulanır; 24 × 512 B = **12.288 B**, `Schema === 19`, **CRC-32 IEEE == stored CRC**, IndexedDB SHA-256 + `storage.persist()` doğrulanır | `0x1644`: [x] PASS (`"Default 1"`, Schema 19, IEEE CRC `0xd62cc281`, `storage.persist=Korumalı`, IndexedDB SHA-256 doğrulandı) · `0x1646`: [ ] |
| **AP-03** | **ISO UK Tuş Eşlemesi (`0x32`, `0x64`, 100-tuş tarama)** | Okunan Schema 19 profilinin `48..547` (100×5 B) ana atama tablosu tam taranır (`AP-02/03` + `apps/lab` Çevrimdışı Yedek İnceleyici) | `\|` (`0x64` → `idx43`), Enter (`0x28` → `idx41`) ve `0x32` (`#~`) kesin fiziksel indeksi gerçek ISO UK dökümüyle teyit edilir | `0x1644`: [ ] *(Kısmi uyuşmazlık: `idx43=0x64` & `idx41=0x28` PASS; **`idx0=0x35` (`Grave/~`), `0x32` DEĞİL** — 100-giriş tarama ile `0x32` indeksi saptanacak)* |
| **AP-04** | Kanal Kapısı & Geçici OLED *(RAM)* | `62`/`22` (RGB release) + 31 ms → `4A`/`0A` (128×40 dikey-sayfa test deseni) → `4B`/`0B` (geri yükle) | 641 B Feature paketi ACK (`data[1] === 0x00`) döner, OLED'de desen doğru yönelimde görünür ve `4B`/`0B` ile eski ekran geri gelir | [ ] |
| **AP-05** | Canlı Actuation *(RAM, Save YOK)* | `62`/`22` + 31 ms → `6F`/`2F` (tam 68 tuş, tek tuş değişmiş) | ACK (`data[1] === 0x00`) döner; slot yeniden yüklenince (`53`/`68` veya `13`/`28`) orijinal değer geri gelir | [ ] |
| **AP-06** | Güvenli Flash Commit *(yalnızca boş/yedek Slot 5)* | Slot 5 yedeğini al → aynı baytları (no-op) yaz (kablosuzda `42`/`43` `ns 3 file 5` + `02`/`03` `ns 1 file 0x0F`, USB'de `02`/`03` `ns 3 file 5`) → `E6`/`A6 04` doğrula → readback SHA-256 karşılaştır *(önce [07-HARDWARE-RECOVERY-RUNBOOK.md](./07-HARDWARE-RECOVERY-RUNBOOK.md) Faz 0 manuel kurtarma notunu okuyun)* | Bayt-bayt birebir eşleşme; Slot 2 değişmemiş kalır | [ ] |

---

## 3. Faz 0-B: Windows Chrome — Dalga 2 & 3 Pasif Envanter Kontrolleri

- **Aerox 5 Wireless (`0x1852` / `0x1854`):**
  - [x] `0x1852` HID descriptor PASS (`0xFFC0` ID `0x00` 64/64/512 B + `0xFFC1` ID `0x00` 64 B).
  - [x] `0x1852` uyku NACK doğrulandı: fare uykudayken `0xD2` isteğine **`40 ff 31 31 2e 34 ...`** (`[0x40, 0xFF]` öneki + bayt `2..5` eski FW `"11.4"` kuyruğu) döndü (`isWirelessSleepNackFrame` ile `connected_sleeping` olarak işlenir).
  - [ ] `0x1852` uyanık pil sorgusu & `0x1854` USB-C eşliği bekleniyor.
- **Arctis Nova Pro Wireless (`0x12E0` — Karar 4/8 Kanıtı):**
  - [x] **`COL01 0xFFC0` (`ReportID 0x06`, 63/63/1023 B) ve `COL02 0xFF00` (`ReportID 0x07`, 63/63/63 B) HER İKİSİ DE Windows Chrome'da temiz açıldı!**
  - [x] `0x06 B0` PASS (`headsetBat=0`, `dockBat=8`, `power=0x01` — WebHID Report ID hariç `-1` ofset kayması canlı teyit edildi).
  - [x] `0x06 20` PASS (`wheelVolumeByte=40` + devam baytlarında **10-bant EQ değerleri** okundu).
  - *(Karar 4/8 kullanıcı `/grill-me` onayına hazırdır: isteğe bağlı kısa bir canlı `0x07` çerçeve kontrolü sonrası Seçenek A yalnızca `0x06` polling vs Seçenek B iki aşamalı opsiyonel `0x07` dinleyici seçilebilir.)*
- **SteelSeries QcK Prism Cloth XL (`0x150D`, yalnızca USB kablolu):**
  - [x] HID descriptor PASS (`MI_00`, `0xFFC0`, `ReportID 0x00`, 64/64/524 B; yazma Dalga 3'te).
- **SteelSeries Arena 9 (`0x1A05` USB kablolu/baz hoparlör [`baseStation`, 2.4 GHz dongle DEĞİL] / `0x1A02`):**
  - [x] HID descriptor PASS — **`COL01 0xFFC0` (`ReportID 0x06`, 63/63/520 B) ve `COL02 0xFF00` (`ReportID 0x07`, 63/63/yok) HER İKİSİ DE Windows Chrome'da temiz açıldı** (yazma Dalga 3'te).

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
