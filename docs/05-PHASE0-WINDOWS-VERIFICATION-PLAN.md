# 05 — Faz 0 Donanım Doğrulama Planı (Önce Windows Chrome → Sonra Linux Chrome)

Bu test planı, ürün kodunun temel yazma modüllerini açmadan önce gerçek donanımlar üzerindeki **tüm kritik bilinmeyenleri** sıfır riskle (önce salt-okunur, ardından kontrollü tek-parametre doğrulama) kapatmak için hazırlanmıştır.

---

## 1. Test Öncesi Hazırlık (Windows Chrome — Zorunlu Adımlar)

1. **SteelSeries GG Süreçlerini Kapatma:**
   - Sistem tepsisinden SteelSeries GG'den tamamen çıkın ve `SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe` süreçlerinin durduğunu doğrulayın (`Get-Process SteelSeries*` boş dönmeli).
   - *(İsteğe bağlı — yalnızca yeni/bilinmeyen bir opcode yakalanacaksa GG geçici açılıp Wireshark + USBPcap ile pasif yakalama yapılır, canlı WebHID testinde tekrar kapatılır.)*
2. **Chrome Ortamı:** Kurulu Google Chrome (`v158+`) üzerinde ayrı bir sekmede `chrome://device-log` açık tutulur (yalnızca **HID** filtresi seçili).
3. **Güvenlik Kuralı:** `apps/lab` açıldığında varsayılan olarak **Salt-Okunur (Read-Only) Mod** etkindir; yazma testleri tek tek açık onayla ve öncesinde ham profil/ayar yedeği alınarak yürütülür.

---

## 2. Faz 0-A: Windows Chrome — Dalga 1 Cihazları (İlk Başlangıç)

### Test Grubu 1: Pasif HID Descriptor & Bağlantı Doğrulaması (Sıfır Yazma)
| Test ID | Cihaz & Mod | Beklenen Sonuç | Doğrulama Kaydı |
| :--- | :--- | :--- | :--- |
| **W0-01** | Aerox 3 Wireless Gen 2 — Dongle (`0x1890`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / Feat 512 B) + `0xFFC1` (In 64 B) Chrome'da hatasız açılır | [ ] |
| **W0-02** | Aerox 3 Wireless Gen 2 — USB-C Kablo (`0x1892`) | Kablo takıldığında PID `0x1892` görünür; `0xFFC0` boyutları kaydedilir | [ ] |
| **W0-03** | Apex Pro TKL Gen 3 — Dongle (`0x1644`) | `0xFFC0` (ReportID `0x00`, In 64 / Out 64 / **Feat 641 B**) + `0xFFC1` (In 64 B) hatasız açılır | [ ] |
| **W0-04** | Apex Pro TKL Gen 3 — USB-C Kablo (`0x1646`) | Kablo takıldığında PID `0x1646` görünür; `Feat` boyutunun `641 B` olduğu doğrulanır | [ ] |
| **W0-05** | Çift Bağlantı Birleştirme (`LogicalDevice` — Karar 2/8) | Kablo + Dongle aynı anda takılıyken (`1892`+`1890` veya `1646`+`1644`) `DeviceRegistry` tek kart sunar, varsayılan USB-C'yi seçer ve manuel `[USB-C / 2.4 GHz]` geçişini destekler | [ ] |
| **W0-06** | `0xFFC1` Olay Kanalı Gözlemi (Karar 1/8 Kanıtı) | `apps/lab`'daki ayrı *"Olay Hattı Dinle (`0xFFC1`)"* butonuyla fare DPI tuşuna ve klavye OLED/profil tuşuna basılır; gelen ham paketler kaydedilerek Plan #2 için Seçenek A vs B kararlaştırılır | [ ] |

### Test Grubu 2: Aerox 3 Wireless Gen 2 (`0x1890` / `0x1892`) — İlk Donanım Protokol Doğrulaması
> **Önemli:** Bu cihazın komut seti henüz hiçbir açık kaynak projede gerçek donanımda doğrulanmamıştır. `2D`/`6D` DPI yazma-yalnızdır; `AB`/`EB` ve `AA`/`EA` readback'leri üretici tanımında yer alır ancak donanımda test edilmemiştir (yanıt gelmezse gölge durum fallback'i teyit edilir). Her adım önce kablolu (`0x1892`), ardından dongle (`0x1890`, `| 0x40`) ile test edilir.

| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :---: |
| **A3-01** | Firmware Oku *(salt-okunur)* | Kablo: `90 00` · Dongle: `D0 00` | 12 B ASCII firmware sürümü döner | [ ] |
| **A3-02** | Pil Oku *(salt-okunur)* | Kablo: `92` · Dongle: `D2` | 2 B yanıt `[status, level]` (`level` doğrudan %); `status` ham değeri ve uyku NACK (`0xFF`) davranışı kaydedilir | [ ] |
| **A3-03** | Polling Rate Oku *(yoklama)* | Kablo: `AB` · Dongle: `EB` | Yanıt verirse mevcut `wirelessRate`/`wiredRate` kodları (0=4K..5=125 Hz) doğrulanır; yanıt yoksa write-only kaydedilir | [ ] |
| **A3-04** | Tuş Haritası Oku *(yoklama)* | Kablo: `AA` · Dongle: `EA` | Yanıt verirse 8 × 5 B harita yedeklenir; yanıt yoksa write-only + ilk eşitleme onayı kaydedilir | [ ] |
| **A3-05** | Canlı DPI Yazma *(RAM, Save YOK)* | `2D`/`6D` ile 5 bilinen preset (ör. 400/800/1600/2400/3200) | İmleç hızı anında değişir; yeniden başlatmada eski haline döndüğü (uçucu olduğu) gözlenir | [ ] |
| **A3-06** | Polling Rate Yazma + 300 ms bekleme | `2B`/`6B` + (varsa `AB`/`EB` readback veya tarayıcı polling ölçümü) | Yeni rate uygulanır; 300 ms gecikme yeterliliği teyit edilir | [ ] |
| **A3-07** | Flash Kayıt (Save) | `11 00` / `51 00` (≥50 ms sonra) | Fare kapatılıp açıldığında ayar kalıcı kalır | [ ] |

### Test Grubu 3: Apex Pro TKL Wireless Gen 3 ISO UK (`0x1644` / `0x1646`) — WebHID & ISO UK Doğrulaması
| Test ID | İşlem | Gönderilecek Paket (Payload) | Beklenen Doğrulama | Durum |
| :--- | :--- | :--- | :--- | :---: |
| **AP-01** | Bağlantı & Pil *(salt-okunur)* | Dongle: `BC`, ardından `D2` · Kablo: `92` | `BC` yanıtı `[0xBC, 0x01]`; pil baytı okunur | [ ] |
| **AP-02** | Tam Profil Readback *(salt-okunur)* | Dongle (Slot 2, ondalık `10+2=12=0x0C`): **`83 01 0C 00 02 <offsetLE32>`** · Kablo: **`83 03 02 00 02 <offsetLE32>`** | Chrome `receiveFeatureReport(0x00)` 641 B başlık (`[0x83, 0x00, data512]`, `slice(2,514)`) doğrulanır; 24 × 512 B = **12.288 B**, `Schema === 19`, **CRC-32 IEEE == stored CRC**! Ham yedek saklanır. | [ ] |
| **AP-03** | **ISO UK Tuş Eşlemesi (`0x32`, `0x64`)** | Okunan Schema 19 profilinin `48..547` (100×5 B) ana atama tablosu incelenir | Beklenen analog fiziksel indeksler (`#~` `0x32` → `0`, `\|` `0x64` → `43`) ve büyük Enter (`0x28`) gerçek ISO UK dökümüyle teyit edilir | [ ] |
| **AP-04** | Kanal Kapısı & Geçici OLED *(RAM)* | `62`/`22` (RGB release) + 31 ms → `4A`/`0A` (128×40 dikey-sayfa test deseni) → `4B`/`0B` (geri yükle) | 641 B Feature paketi ACK (`0x00`) döner, OLED'de desen doğru yönelimde görünür ve `4B`/`0B` ile eski ekran geri gelir | [ ] |
| **AP-05** | Canlı Actuation *(RAM, Save YOK)* | `62`/`22` + 31 ms → `6F`/`2F` (tam 68 tuş, tek tuş değişmiş) | ACK (`0x00`) döner; slot yeniden yüklenince (`53`/`68` veya `13`/`28`) orijinal değer geri gelir | [ ] |
| **AP-06** | Güvenli Flash Commit *(yalnızca boş/yedek Slot 5)* | Slot 5 yedeğini al → aynı baytları (no-op) yaz (kablosuzda `42`/`43` `ns 3 file 5` + `02`/`03` `ns 1 file 0x0F`, USB'de `02`/`03` `ns 3 file 5`) → `E6`/`A6 04` doğrula → readback SHA-256 karşılaştır | Bayt-bayt birebir eşleşme; Slot 2 değişmemiş kalır | [ ] |

---

## 3. Faz 0-B: Windows Chrome — Dalga 2 & 3 Pasif Envanter Kontrolleri
- **Aerox 5 Wireless (`0x1852`/`0x1854`):** `0xD2` pil ve `0x40` bayrağı readback testi.
- **Arctis Nova Pro Wireless (`0x12E0` — Karar 4/8 Kanıtı):** `MI_04&COL01` (`0xFFC0`) üzerinden `sendReport(0x06, [0xB0, ...])` (tam **63 B**) ile çift pil + güç durumu ofsetlerinin (`payload[5]`, `payload[6]`, `payload[14]`) ve `0x06 0x20` tekerlek sesinin doğrulanması. Ayrıca `apps/lab`'da ayrı bir test butonuyla Windows Chrome'un `COL02` (`0xFF00` / `ReportID 0x07`) koleksiyonunu salt-okunur dinleyip dinleyemediği ölçülür; bu sonuç Dalga 2 öncesinde Karar 4/8 (A vs B) seçimini kesinleştirir.
- **QcK Prism (`0x150D`) & Arena 9 (`0x1A05`):** Yalnızca Chrome WebHID açılış ve descriptor teyidi (yazma Dalga 3'te).

---

## 4. Faz 0-Linux: Linux Chrome Doğrulama Planı *(Windows Tamamlandıktan Sonra)*

Windows Chrome üzerindeki Dalga 1–2 testleri ve sürücüleri tamamlandıktan sonra Linux ortamında şu adımlar yürütülür:

1. **Tarayıcı Doğrulaması:** Native `.deb` / `.rpm` Google Chrome kurulu olduğu doğrulanır (Snap/Flatpak değil).
2. **`udev` Kuralı Kurulumu:**
   ```bash
   # /etc/udev/rules.d/99-steelseries-webgg.rules
   SUBSYSTEM=="hidraw", ATTRS{idVendor}=="1038", MODE="0660", TAG+="uaccess"
   ```
   Ardından `sudo udevadm control --reload-rules && sudo udevadm trigger` ve cihazları yeniden takma.
3. **Çapraz Platform Parity Testi:**
   - `chrome://device-log` üzerinde sıfır `Permission denied` hatası.
   - `WebHidTransport`'un Linux'ta çoklu koleksiyonlu tek `HIDDevice` nesnesinden doğru `0xFFC0` ve `0xFFC1` koleksiyonlarını Windows ile birebir aynı şekilde seçmesi.
   - Çekirdek `hid-steelseries` modülü aktifken Nova Pro (`0x12E0`) ve farelerde `PacketDemuxer`'ın çekirdek arka plan yanıtlarını sessizce ayıklaması.
   - Test grupları `W0`, `A3`, `AP` ve Dalga 2 okuma/yazma testlerinin Linux Chrome'da yeniden koşulup onaylanması.
