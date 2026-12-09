# 04 — Tehdit Modeli, Taşıma Kuyruğu ve Windows/Linux Chrome Spesifikasyonu

Bu doküman, doğrudan USB donanımına yazabilen saf WebHID uygulaması için **güvenlik sınırlarını (Threat Model)**, **paket kuyruk/demuxer mimarisini** ve **Windows + Linux Google Chrome çapraz platform kurallarını** belirler.

---

## 1. Tehdit Modellemesi (STRIDE — Donanım & WebHID Odaklı)

| Tehdit Kategorisi | Somut Risk Senaryosu | Mimari Önlem (Zorunlu) |
| :--- | :--- | :--- |
| **Donanım Hasarı / Brick** | Yanlışlıkla Bootloader/DFU, firmware yazma, yanlış flash namespace/fileId veya fabrika sıfırlama (`0x91`/`0xD1` Gen 2 fare, `0x41`/`0x01` Gen 3 klavye) komutu gitmesi | **Cihaz Ailesi Bazlı `SafetyFirewall`** (`packages/core`): Global bootloader PID kara listesi + aile bazlı yasak opcode'lar + Gen 3 flash çok baytlı `(namespace, fileId)` izin listesi `ITransport`'a ulaşmadan `SafetyError` fırlatarak engeller; birim testlerle kilidi doğrulanır. |
| **Flash Profil Bozulması** | Apex Pro Gen 3'te kısmi blok yazma, yanlış şema (Schema != 19), bozuk CRC, yanlış `fileId` (`0x12` yerine ondalık `10+slot`) veya kablo/dongle kopması | 1) Yazmadan önce mevcut 12.288 B profil mutlaka okunur ve Schema 19 + CRC-32 doğrulanır. 2) Ham yedek IndexedDB'ye (timestamp + SHA-256) kaydedilir. 3) Bilinmeyen alanlar (GUID, makro konteyneri, gizli tuşlar) dokunulmadan korunur. 4) Yazma sonrası `E6`/`A6` doğrulama + bayt-bayt readback zorunludur; hata durumunda otomatik retry yapılmaz. |
| **Yazma-Yalnız Ayar Ezilmesi** | Aerox 3 Gen 2 / Aerox 5 gibi DPI readback sunmayan farelerde mevcut ayarların varsayılanlarla habersiz ezilmesi | Faz 0'da `apps/lab` üzerinde tüm yazmalar açık buton + RAM/Flash ayrımıyla test edilir; ana uygulama (`apps/web`) koruma akışı Faz 0 kanıtıyla Plan #2 öncesinde kilitlenir (Karar 3/8). |
| **Kablosuz Tampon Taşması / Kilitlenme** | Slider sürüklerken veya 60 FPS RGB akışında 2.4 GHz alıcıya paralel paket basılması | Tek cihaz başına tek serileştirilmiş **`ChannelGate`** kuyruğu + hız sınırlama (Gen 3 ≥ 31 ms, Nova Pro ≥ 50 ms, Aerox 3 Gen 2 polling sonrası 300 ms) + UI slider'larında debounce/coalescing (yalnızca son durum gönderilir). |
| **Eşzamanlı Süreç Çakışması** | Windows'ta `SteelSeriesGG`/`Engine`/`Prism`, Linux'ta çekirdek `hid-steelseries` modülünün aynı uca paket göndermesi | 1) Gelen her yanıt `PacketDemuxer` ile beklenen opcode'a göre eşleştirilir; ilgisiz/arka plan paketleri güvenle atılır. 2) Windows kullanım akışında GG kapatma kontrol listesi ve çakışma/zaman aşımı algılayıcısı yer alır. |
| **Yerel Veri Kaybı / Bozuk Şema** | Tarayıcı disk baskısıyla IndexedDB'nin silinmesi veya sürüm güncellemesinde eski 12 KB yedeklerin bozulması | `navigator.storage.persist()` + Expand-Contract versiyonlu IndexedDB şema göçü (UUID + UTC ISO-8601 + SHA-256) + kalıcı yerel donanım Audit Log'u + CI otomatik yedek geri yükleme tatbikatı (Karar 6/8). |
| **XSS / Clickjacking / Yetkisiz WebHID** | Üçüncü parti betik, iframe gömme veya XSS açığı üzerinden açık WebHID oturumuna yetkisiz komut enjekte edilmesi | Tam **OWASP HTTP Güvenlik Başlıkları** (`CSP: default-src 'self'; script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'`, `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, **`Permissions-Policy: hid=(self)`**, `Cross-Origin-Opener-Policy: same-origin-allow-popups`), sıfır harici CDN/analitik, `innerHTML` yasağı (Karar 8/8). |
| **Lisans / Tedarik Zinciri & AI Paket Riski** | Kapalı lisanslı projeye AGPL/GPL npm paketi, zafiyetli/uydurma paket, gizli anahtar (`.env`) veya `references/`'tan kopya kod girmesi | `references/` `.gitignore`'da; CI/DoD kapısında `pnpm licenses list` (yalnızca MIT/Apache-2.0/BSD/ISC) + `pnpm audit --audit-level=high` + SBOM + Secret Scanning + AI paket varlık/bakım doğrulaması (Karar 8/8). |

### 1.1 `SafetyFirewall` Politikası (Cihaz Ailesi Bazlı — Global Çakışma Yok)
> **Neden Aile Bazlı?** Örneğin `0x91`/`0xD1` Aerox 3 Gen 2'de tehlikeli `restore_factory_default` komutu iken, başka Arctis serilerinde `0x91` mikrofon sesi veya `0xD1` OLED ofset komutudur. Bu nedenle `SafetyFirewall` her cihaz ailesi için kesin politika uygular:

| Kapsam / Aile | Engellenenler (Hard Deny) | Zorunlu İzin / Sınır Kuralları (Allowlist) |
| :--- | :--- | :--- |
| **Global (Tüm Cihazlar)** | Bootloader/DFU PID'leri (`0x12E1` Nova Pro Bootloader ve kayıt dışı bootloader PID'leri) | Kayıtsız/bilinmeyen PID'lere `apps/web` içinde yazma kapalıdır; `apps/lab`'da salt-okunur varsayılandır |
| **`mouse-aerox3-gen2` (`0x1890`/`0x1892`)** | `0x91` (kablo) / `0xD1` (dongle) — `restore_factory_default` | Yalnızca belgelenmiş komut ailesi (`90/D0`, `92/D2`, `2D/6D`, `2B/6B`, `AB/EB`, `2A/6A`, `AA/EA`, `11/51`, Feature-Flag RGB `21/23/24/25`); DPI `100..26000` (100 adım, tam 5 preset), kablolu polling `<= 1000 Hz` |
| **`mouse-aerox5-wireless` (`0x1852`/`0x1854`)** | Belgelenmemiş tüm opcode'lar | Yalnızca Quantum 2.0 izin listesi (`2D/6D`, `2B/6B`, `21/61`, `26/66`, `22/62`, `27/67`, `29/69`, `23/63`, `2A/6A`, `92/D2`, `11/51`) |
| **`keyboard-apex-pro-gen3` (`0x1644`/`0x1646`)** | `0x41` / `0x01` (cihaz reset), bilinmeyen tüm flash/DFU opcode'ları | **Çok Baytlı Flash İzin Listesi:** `0x83`, `0x42`/`0x43`, `0x02`/`0x03` yalnızca `(ns=0x03, fileId ∈ 1..5)` veya `(ns=0x01, fileId ∈ 11..15 [0x0B..0x0F])` çiftlerine izin verir; diğer tüm namespace/fileId çiftleri **SERT RED**! Yazma blob'u `len===12288`, `schema===19`, geçerli IEEE CRC-32 şartını sağlamalıdır |
| **`headset-nova-pro` (`0x12E0`)** | `0x12E1` PID; Sonar kilidi (`0x8D 0x01`, `0x49 0x01`) varsayılan engelli | Yalnızca `ReportID 0x06` üzerinde doğrulanmış ses/durum komutları (`B0`, `20`, `39`, `BD`, `B9`, `2E`, `33`, `C1`, `37`, `BF`, `27`, `C3`, `43`, `49 00`, `8D 00`) |
| **Gelecek Cihazlar (`0x1A05`, `0x150D`)** | Dalga 3 doğrulaması tamamlanana kadar `apps/web` yazması kapalı | `apps/lab`'da salt-okunur keşif; yazma testleri açık "Lab Write Unlock" gerektirir |

---

## 2. Taşıma (Transport), Kanal Kapısı (`ChannelGate`) ve Demuxer Mimarisi

```text
[UI / Effect Worker]
        │  (debounced / coalesced intent)
        ▼
[Device Driver (Capability API)]
        │  (pure typed codec -> raw command)
        ▼
[SafetyFirewall] ──(blocked PID / opcode / bounds)──► [SafetyError]
        │
        ▼
[ChannelGate (Per-Device Serial Queue)]
   • Tek seferde tek işlem (mutex)
   • Gen 3 RGB aktifse: önce 0x62/0x22 + ≥31ms bekle, sonra komut
   • Pacing: Gen 3 ≥31ms | Nova Pro ≥50ms | Gen 2 Polling settle 300ms
   • Zero-padding: descriptor'dan okunan tam payload uzunluğuna (64/63/512/641/1023 B)
        │
        ▼
[ITransport (WebHidTransport | MockTransport | Future BridgeTransport)]
        │                                       ▲
        ▼ (sendReport / sendFeatureReport)      │ (inputreport: 0xFFC0; Lab: +0xFFC1)
   [USB HID] ───────────────────────────────────┘
                                                ▼
                                        [PacketDemuxer]
                                          • Bekleyen ACK / yanıtı opcode ile eşleştir
                                          • Uyku NACK ([D2, FF, ...]) ayıkla -> status: "sleeping"
                                          • Asenkron olayları (Lab 0xFFC1 / Linux 0x07) EventBus'a ilet
```

### 2.1 Kritik Kuyruk, Bağlantı ve Durum Makinesi Kuralları
1. **Önce Dinle, Sonra Gönder (Arm-Before-Send):** Yanıt bekleyen her komutta `PacketDemuxer` vaat (Promise) dinleyicisi `sendReport` çağrısından **önce** kaydedilir; hızlı yanıtların kaçırılması engellenir.
2. **Uyku & NACK Ayrıştırması:** Kablosuz fare (`0xD2`) uyuduğunda dönen `0xFF` NACK yanıtı asla `%100 şarj` olarak gösterilmez; cihaz durumu `connected_sleeping` olarak işaretlenir ve son geçerli pil yüzdesi soluk gösterilir.
3. **Page Visibility Duyarlı Telemetri:** Chrome arka plandaki sekmelerde `setInterval`'ı kıstığı için pil/bağlantı sorguları `document.visibilityState === "visible"` iken normal aralıkta (ör. 10–30 sn), sekme gizliyken duraklatılmış modda çalışır; sekme öne gelince tek tazeleme sorgusu atılır.
4. **Hata Durumunda Yarıda Kesme:** Çok bloklu profil yazımında (24 blok) herhangi bir blok NACK veya 5000 ms timeout alırsa işlem derhal durdurulur, yeni `E6`/`A6` doğrulama gönderilmez, otomatik retry/rollback yapılmaz ve kullanıcıya yedek kimliği ile yeniden okuma yönlendirmesi gösterilir.
5. **`LogicalDevice` Çift Bağlantı Birleştirme *(Karar 2/8 — Seçenek B)*:** Aynı fiziksel cihazın hem USB-C hem 2.4 GHz dongle PID'si bağlıysa (`0x1892`+`0x1890`, `0x1646`+`0x1644`, `0x1854`+`0x1852`), `apps/web` tek cihaz kartı gösterir, varsayılan USB-C kablolu taşıyıcıyı seçer ve kart üstünde **manuel `[USB-C / 2.4 GHz]` geçiş anahtarı** sunar (`apps/lab` ham kimlikleri ayrı gösterir). Gen 3'te USB → dongle geçişinde önbellek farkı uyarısı gösterilip aktif taşıyıcıdan profil yeniden okunur.
6. **Yazma-Yalnız Fare Ayarları *(Karar 3/8 — Faz 0 Sonrası)*:** Faz 0'da Aerox 3 Gen 2 readback (`AB`/`AA`) ve RAM uçuculuğu doğrulandıktan sonra Plan #2 öncesinde nihai koruma/kaydetme akışı kilitlenir.
7. **Eşleştirme Kanalı & Nova Pro `0x07` *(Karar 1/8 & Karar 4/8)*:** Faz 0'da (`apps/lab`) `0xFFC0` ve `0xFFC1` ayrı butonlarla, Nova Pro `COL02` (`0xFF00`/`0x07`) ise salt-okunur tanı olarak ölçülür; gerçek donanım kanıtına göre Plan #2 ve Dalga 2 davranışları kilitlenir.
8. **Kalıcı Yerel Audit Log *(Karar 6/8)*:** Her flash yazma, kaydetme, `SafetyFirewall` engeli, NACK ve bağlantı kopması `IndexedDB` içindeki döngüsel (son 500–1000 olay) Audit Log'a UTC zaman damgasıyla yazılır.

---

## 3. Windows, Linux ve macOS Chromium Çapraz Platform Kuralları

> **Uygulama Sırası (Karar 7/8):** Hedef tüm **Chromium tabanlı tarayıcılar** (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome); Safari/Firefox'ta sade uyarı ekranı gösterilir, Demo Modu yoktur. Fiziksel doğrulama **önce Windows'ta tamamlanır**, ardından **Linux ve macOS** fazları yürütülür.

| Katman | Windows Chrome (`hid.dll` — Öncelikli Faz) | Linux Chrome (`/dev/hidraw*` — Windows Sonrası Faz) | Ortak Kod Standardı |
| :--- | :--- | :--- | :--- |
| **Cihaz Numaralandırma** | Her Top-Level Collection ayrı `HIDDevice` nesnesi olarak görünür (`MI_03`, `MI_04` ayrı nesneler). | Fiziksel USB arayüzü başına tek `hidraw` düğümü ve içinde çoklu `collections` dizisi gelir. | Asla `devices[0]` kullanılmaz; `vendorId === 0x1038 && productId === target && collections.some(c => c.usagePage === 0xFFC0 && c.usage === 0x0001)` ile seçilir. |
| **Sürücü / İzin** | Yerleşik `hidclass.sys` yeterlidir (Zadig/WinUSB **gerekmez**). `0xFF00` yazmaya kapalıdır, `0xFFC0` açıktır. | `/dev/hidraw*` varsayılan `root:root (0600)` açılır → `udev` kuralı şarttır. Snap/Flatpak yerine **native `.deb`/`.rpm` Google Chrome** kullanılır. | `docs/` içinde hazır `99-steelseries-webgg.rules` (`SUBSYSTEM=="hidraw", ATTRS{idVendor}=="1038", MODE="0660", TAG+="uaccess"`) sağlanır. |
| **Tampon Hizalama** | Eksik veya 1 bayt fazla tampon sessizce düşürülür (örn. `0x1644` tam 641 B Feat, `0x12E0` tam 63 B Out). | Kısmi paketleri bazen tolere etse de standart boyut en kararlısıdır. | `WebHidTransport` descriptor'dan hesapladığı kesin uzunluğa zorunlu zero-padding uygular. |
| **Arka Plan Çakışması** | `SteelSeriesGG` / `Engine` / `Prism` aktifse `0xFFC0` uç noktasında paket yarışı oluşur. | Çekirdek `hid-steelseries` modülü paralel pil sorgusu gönderir; yanıtlar Chrome `inputreport`'a da düşer. | `PacketDemuxer` yalnızca beklenen opcode yanıtını tüketir; Windows'ta GG çakışma uyarısı gösterilir. |
| **Güvenli Bağlam (HTTPS)** | `http://localhost` veya `https://` zorunlu (`file://` engelli). | Aynı (`http://localhost` veya `https://`). | Geliştirmede Vite `localhost`; yayında HTTPS + PWA. |
| **Tanılama Aracı** | `chrome://device-log` (HID filtresi) | `chrome://device-log` + `lsusb -d 1038:` | `apps/lab` içinde JSON tanılama raporu dışa aktarımı. |
