# 04 — Tehdit Modeli, Taşıma Kuyruğu ve Windows/Linux Chrome Spesifikasyonu

Bu doküman, doğrudan USB donanımına yazabilen saf WebHID uygulaması için **güvenlik sınırlarını (Threat Model)**, **paket kuyruk/demuxer mimarisini** ve **Windows + Linux Google Chrome çapraz platform kurallarını** belirler.

---

## 1. Tehdit Modellemesi (STRIDE — Donanım & WebHID Odaklı)

| Tehdit Kategorisi | Somut Risk Senaryosu | Mimari Önlem (Zorunlu) |
| :--- | :--- | :--- |
| **Donanım Hasarı / Brick** | Yanlışlıkla Bootloader/DFU, firmware yazma, yanlış flash namespace/fileId, yanlış kablolu/kablosuz mod opcode'u veya fabrika sıfırlama (`0x91`/`0xD1` Gen 2 fare, `0x41`/`0x01` Gen 3 klavye) komutu gitmesi | **Cihaz Ailesi Bazlı `SafetyFirewall`** (`packages/core/src/safety/safety-firewall.ts`): Global bootloader PID kara listesi + aile bazlı yasak opcode'lar + kablolu/kablosuz PID mod doğrulaması + Gen 3 `(opcode, namespace, fileId)` bağlaması ve blok-0 Schema 19 koruması `ITransport`'a ulaşmadan **`SafetyViolationError`** fırlatarak engeller; birim testlerle kilidi doğrulanır. |
| **Flash Profil Bozulması** | Apex Pro Gen 3'te kısmi blok yazma, yanlış şema (Schema != 19), bozuk CRC, yanlış `fileId` (`0x12` yerine ondalık `10+slot`) veya kablo/dongle kopması | 1) Yazmadan önce mevcut 12.288 B profil mutlaka okunur ve Schema 19 + CRC-32 doğrulanır. 2) Ham yedek IndexedDB'ye (timestamp + SHA-256) kaydedilir. 3) Bilinmeyen alanlar (GUID, makro konteyneri, gizli tuşlar) dokunulmadan korunur. 4) Yazma sonrası `E6`/`A6` doğrulama + bayt-bayt readback zorunludur; hata durumunda otomatik retry yapılmaz. |
| **Yazma-Yalnız Ayar Ezilmesi** | Aerox 3 Gen 2 / Aerox 5 gibi DPI readback sunmayan farelerde mevcut ayarların varsayılanlarla habersiz ezilmesi | **Karar 3/8 Seçenek A (Kilitlendi):** `apps/web` üzerinde **IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti** uygulanır (`apps/lab` açık RAM/Flash ayrımıyla test eder). Ek olarak Dalga 1 başlangıcında Aerox 3 Gen 2 `0xAD`/`0xED` (`A3-04b`) salt-okunur DPI okuma yoklaması ve GG kara-kutu analizi yürütülür. |
| **Kablosuz Tampon Taşması / Kilitlenme** | Slider sürüklerken veya 60 FPS RGB akışında 2.4 GHz alıcıya paralel paket basılması | Tek cihaz başına tek serileştirilmiş **`ChannelGate`** kuyruğu + hız sınırlama (Gen 3 ≥ 31 ms, Nova Pro ≥ 50 ms, Aerox 3 Gen 2 polling sonrası 300 ms) + UI slider'larında debounce/coalescing (yalnızca son durum gönderilir). |
| **Eşzamanlı Süreç Çakışması** | Windows'ta `SteelSeriesGG`/`Engine`/`Prism`, Linux'ta çekirdek `hid-steelseries` modülünün aynı uca paket göndermesi | 1) Gelen her yanıt `PacketDemuxer` ile beklenen opcode'a göre eşleştirilir; ilgisiz/arka plan paketleri güvenle atılır. 2) Windows kullanım akışında GG kapatma kontrol listesi ve çakışma/zaman aşımı algılayıcısı yer alır. |
| **Yerel Veri Kaybı / Bozuk Şema** | Tarayıcı disk baskısıyla IndexedDB'nin silinmesi veya sürüm güncellemesinde eski 12 KB yedeklerin bozulması | `navigator.storage.persist()` + Expand-Contract versiyonlu IndexedDB şema göçü (UUID + UTC ISO-8601 + SHA-256) + kalıcı yerel donanım Audit Log'u + CI otomatik yedek geri yükleme tatbikatı (Karar 6/8). |
| **XSS / Clickjacking / Yetkisiz WebHID** | Üçüncü parti betik, iframe gömme veya XSS açığı üzerinden açık WebHID oturumuna yetkisiz komut enjekte edilmesi | Tam **OWASP HTTP Güvenlik Başlıkları** (`config/security-headers.mjs` + `apps/lab/public/_headers`): prod'da `CSP: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, prod-only `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` *(dev HTTP `localhost:5173`'te gönderilmez)*, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, **`Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`**, `Cross-Origin-Opener-Policy: same-origin-allow-popups` *(dev Vite HMR için `script-src`/`style-src 'unsafe-inline'` ve `connect-src 'self' ws: wss:` yalnızca `isDev: true` modunda)*; sıfır harici CDN/analitik, `innerHTML` yasağı (Karar 8/8). |
| **Lisans / Tedarik Zinciri & AI Paket Riski** | Kapalı lisanslı projeye AGPL/GPL npm paketi, zafiyetli/uydurma paket, gizli anahtar (`.env`) veya `references/`'tan kopya kod girmesi | `references/` `.gitignore`'da; CI/DoD kapısında `pnpm security:licenses` (prod `--prod`: sıkı 5 SPDX token `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`; dev `--dev`: değiştirilmemiş dev/test araçlarında ek izinli lisanslar ör. `axe-core` `MPL-2.0`, `MIT-0`, `0BSD`, `CC0-1.0` vb. prod'a girmeden; `UNLICENSED` yalnızca dahili `@webgg/*` workspace paketleri için; `GPL/AGPL/LGPL/SSPL/EUPL` kesin yasak; onaylı SPDX `WITH` istisnaları), `pnpm security:audit` (`--audit-level=high`), `pnpm security:secrets` (fail-closed), `pnpm security:sbom` (CycloneDX), birleşik `pnpm verify` ve AI paket doğrulaması (Karar 8/8). |

### 1.1 `SafetyFirewall` Politikası (Cihaz Ailesi Bazlı — Global Çakışma Yok)
> **Neden Aile Bazlı?** Örneğin `0x91`/`0xD1` Aerox 3 Gen 2'de tehlikeli `restore_factory_default` komutu iken, başka Arctis serilerinde `0x91` mikrofon sesi veya `0xD1` OLED ofset komutudur. Bu nedenle `SafetyFirewall` her cihaz ailesi için kesin politika uygular:

| Kapsam / Aile | Engellenenler (Hard Deny) | Zorunlu İzin / Sınır Kuralları (Allowlist) |
| :--- | :--- | :--- |
| **Global (Tüm Cihazlar)** | Bootloader/DFU PID'leri (`0x1891`, `0x1893`, `0x1645`, `0x1647`, `0x1853`, `0x1855`, `0x12E1`, `0x1A06`, `0x150E` — GG `physical_devices` tablosundan doğrulanan tüm 9 bootloader PID'si) | Kayıtsız/bilinmeyen PID'lere `apps/web` içinde yazma kapalıdır; `apps/lab`'da salt-okunur varsayılandır |
| **`mouse-aerox3-gen2` (`0x1890`/`0x1892`)** | `0x91` (kablo) / `0xD1` (dongle) — `restore_factory_default`; çapraz mod opcode'ları (`0xED` kabloluda, `0xAD` kablosuzda reddedilir) | `reportId === 0x00`, `reportType === "output"`, **kablolu vs kablosuz PID modu zorlaması**: kablolu `0x1892` yalnızca kablolu opcode'lar (`90`, `92`, `2D`, `AD` *(deneysel salt-okunur DPI yoklaması `A3-04b`)*, `2B`, `AB`, `2A`, `AA`, `11`, `21`, `23`, `A3`, `24`, `25`, `28`, `A8`, `15`, `95`), dongle `0x1890` yalnızca kablosuz `| 0x40` opcode'lar (`D0`, `D2`, `6D`, `ED` *(deneysel salt-okunur DPI yoklaması `A3-04b`)*, `6B`, `EB`, `6A`, `EA`, `51`, `61`, `63`, `E3`, `64`, `65`, `68`, `E8`, `55`, `D5`); DPI `100..26000` (100 adım, tam 5 preset, `activeIdx 0..4`, `>=28 B`), kablosuz polling `0x00..0x05`, kablolu polling `0x02..0x05` (`<= 1000 Hz`) |
| **`mouse-aerox5-wireless` (`0x1852`/`0x1854`)** | Belgelenmemiş tüm opcode'lar; çapraz mod opcode'ları | `reportId === 0x00`, `reportType === "output"`, **kablolu vs kablosuz PID modu zorlaması**: kablolu `0x1854` yalnızca (`2D`, `2B`, `21`, `26`, `22`, `27`, `29`, `23`, `2A`, `92`, `11`), dongle `0x1852` yalnızca (`6D`, `6B`, `61`, `66`, `62`, `67`, `69`, `63`, `6A`, `D2`, `51`) |
| **`keyboard-apex-pro-gen3` (`0x1644`/`0x1646`)** | `0x41` / `0x01` (cihaz reset), bilinmeyen tüm flash/DFU opcode'ları; çapraz mod ve eşleşmeyen `(opcode, ns, fileId)` kombinasyonları | `SafetyFirewall` paket düzeyinde: `reportId === 0x00`, Output vs Feature ayrımı, **kablolu/kablosuz PID modu + `(opcode, ns, fileId)` bağlaması** (kablolu `0x1646` yalnızca kablolu opcode'lar + `(ns=0x03, fileId 1..5)`; kablosuz `0x1644` yalnızca kablosuz opcode'lar + `0x42`/`0x43` → `(ns=0x03, 1..5)`, `0x02`/`0x03` → `(ns=0x01, 11..15 [0x0B..0x0F])`, `0x83` → `(ns=0x01, 11..15)`), blok geometrisi (`blockLength === 512`, `offset % 512 === 0`, `offset <= 11776`), flash yazma (`0x43`/`0x03`) için **`payload.byteLength <= 641`** ve **`offset === 0` blok-0 `schema === 19` (`payload[13..16]` `u32LE`) koruması**, 0-tabanlı slot `0..4` (`E6/A6/53/13`). Tam 12.288 B / `Schema === 19` / IEEE CRC-32 doğrulaması ise `validateSchema19Profile` (`crc32-ieee.ts`) ve `WebGGLocalStore` tarafından uygulanır |
| **`headset-nova-pro` (`0x12E0`)** | `0x12E1` PID (`BOOTLOADER_PID_BLOCKED`); Sonar kilidi (`0x8D 0x01`, `0x49 0x01` → `SONAR_HIJACK_BLOCKED`) | Yalnızca `ReportID 0x06` (`reportType === "output"`) üzerinde doğrulanmış ses/durum komutları (`B0`, `20`, `39`, `BD`, `B9`, `2E`, `33`, `C1`, `37`, `BF`, `27`, `C3`, `43`, `49 00`, `8D 00`) |
| **Dalga 3+ Cihazlar (`audio-arena-9` `0x1A05`/`0x1A02`, `mousemat-qck-prism` `0x150D`)** | Faz 0'da tüm komut yazımları **`SafetyFirewall` tarafından koşulsuz `WAVE3_WRITE_LOCKED` ile engellenir** (`Lab Write Unlock` ile dahi açılamaz) | `apps/lab`'da yalnızca pasif HID bağlantı ve descriptor keşfi; komut izin listesi Dalga 3 protokol doğrulamasında tanımlanacaktır |

---

## 2. Taşıma (Transport), Kanal Kapısı (`ChannelGate`) ve Demuxer Mimarisi

```text
[UI / Effect Worker]
        │  (debounced / coalesced intent)
        ▼
[Device Driver (Capability API)]
        │  (pure typed codec -> raw command)
        ▼
[SafetyFirewall] ──(blocked PID / opcode / mode / bounds)──► [SafetyViolationError]
        │
        ▼
[ChannelGate (Per-Device Serial Queue)]
   • Tek seferde tek işlem (mutex + sızan session kilidi + monotonic clock)
   • Gen 3 RGB aktifse: önce 0x62/0x22 + ≥31ms bekle, sonra komut
   • Pacing: Gen 3 ≥31ms | Nova Pro ≥50ms | Gen 2 Polling settle 300ms
   • Zero-padding: descriptor'dan okunan tam payload uzunluğuna (64/63/512/641/1023 B)
        │
        ▼
[ITransport (WebHidTransport | MockTransport | Future BridgeTransport)]
        │                                       ▲
        ▼ (sendReport / sendFeatureReport)      │ (inputreport: 0xFFC0; Lab: +0xFFC1, +0xFF00)
   [USB HID] ───────────────────────────────────┘
                                                ▼
                                        [PacketDemuxer]
                                          • Bekleyen ACK / yanıtı opcode/matcher ile eşleştir
                                          • Uyku NACK ([0x40, 0xFF], [0xD2, 0xFF] ve Gen 3 [0x40, 0x0F]) ayıkla -> status: "connected_sleeping"
                                          • Asenkron/eşleşmeyen olayları (0xFFC1 / COL02 0xFF00 ID 0x07) PacketDemuxer.onUnsolicited'a ilet
```

### 2.1 Kritik Kuyruk, Bağlantı ve Durum Makinesi Kuralları
1. **Önce Dinle, Sonra Gönder (Arm-Before-Send):** Yanıt bekleyen her komutta `PacketDemuxer` vaat (Promise) dinleyicisi `sendReport` çağrısından **önce** kaydedilir; hızlı yanıtların kaçırılması engellenir.
2. **Uyku & NACK Ayrıştırması:**
   - **Fareler (`0x1852` / `0x1890`):** Kablosuz fareler (`0xD2`) uyuduğunda dönen **`[0x40, 0xFF, ...]`** *(canlı Aerox 5 `0x1852` kanıtı & 2026-12-10 tekrar doğrulaması PASS: `40 ff 31 31 2e 34 ...`, `ok: true`, sıfır timeout)* ve **`[0xD2, 0xFF, ...]`** NACK yanıtları (`isWirelessSleepNackFrame`) asla timeout veya `%100 şarj` olarak gösterilmez; `connected_sleeping` olarak işlenir ve son geçerli pil yüzdesi soluk gösterilir.
   - **Apex Pro TKL Gen 3 (`0x1644`):** Canlı `0x1644` uyku/kapalı doğrulaması (2026-12-10) göstermiştir ki klavye uykudayken/kapalıyken `0xBC` doğrudan **`[0xBC, 0x00, ...]`** döner (bu durumda `0xD2` gönderilmeden hemen `SLEEPING / Disconnected` kısa devresi yapılır); `0xD2` gönderilirse cihaz **`[0x40, 0x0F, ...]`** (Gen 3 kablosuz taşıma/uyku NACK'ı — Aerox 5'in `0x40 0xFF` kodundan ayrık alt bayt) döner. `isApexWirelessSleepNackFrame` (`0x40 0x0F` ve `0x40 0xFF`) bu yanıtı zaman aşımı olmadan temiz ayıklar.
3. **Page Visibility Duyarlı Telemetri:** Chrome arka plandaki sekmelerde `setInterval`'ı kıstığı için pil/bağlantı sorguları `document.visibilityState === "visible"` iken normal aralıkta (ör. 10–30 sn), sekme gizliyken duraklatılmış modda çalışır; sekme öne gelince tek tazeleme sorgusu atılır.
4. **Hata Durumunda Yarıda Kesme:** Çok bloklu profil yazımında (24 blok) herhangi bir blok NACK veya 5000 ms timeout alırsa işlem derhal durdurulur, yeni `E6`/`A6` doğrulama gönderilmez, otomatik retry/rollback yapılmaz ve kullanıcıya yedek kimliği ile yeniden okuma yönlendirmesi gösterilir.
5. **`LogicalDeviceManager` Çift Bağlantı Birleştirme *(Karar 2/8 — Seçenek B, Kilitli)*:** Aynı fiziksel cihazın hem USB-C hem 2.4 GHz dongle PID'si bağlıysa (`0x1892`+`0x1890`, `0x1646`+`0x1644`, `0x1854`+`0x1852`), `apps/web` tek cihaz kartı gösterir, varsayılan USB-C kablolu taşıyıcıyı seçer ve kart üstünde **manuel `[USB-C / 2.4 GHz]` geçiş anahtarı** sunar (`apps/lab` ham kimlikleri ayrı gösterir). Gen 3'te USB → dongle geçişinde önbellek farkı uyarısı gösterilip aktif taşıyıcıdan profil yeniden okunur.
6. **Yazma-Yalnız Fare Ayarları *(Karar 3/8 — Seçenek A, Kilitlendi)*:** Hem `0x1892` (USB-C) hem `0x1890` (2.4 GHz dongle) testleri `0xAB`/`0xEB` (polling) ve `0xAA`/`0xEA` (8×5 B tuş haritası) komutlarının **%100 okuma eşliğiyle okunabilir** olduğunu doğrulamıştır (Aerox 3 Gen 2'de bilinen tek write-only ayar `0x2D`/`0x6D` DPI; Aerox 5 write-only). Ana uygulamada (`apps/web`) **IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti** uygulanır. Ek araştırma görevi olarak Dalga 1 başlangıcında `A3-04b` (`0xAD`/`0xED` deneysel salt-okunur DPI okuma yoklaması) ve GG'nin fare ayarlarını donanımdan mı yoksa yerel gölge veritabanından mı okuduğunun kara-kutu analizi yürütülecektir.
7. **Eşleştirme Kanalı & Nova Pro `0x07` *(Karar 1/8 & Karar 4/8 — Geçici Tercihler Kayıtlı, Açık Gözden Geçirme Notuyla)*:** Faz 0'da (`apps/lab`) `0xFFC0`, `0xFFC1` ve `COL02 0xFF00` (`ReportID 0x07`) ayrı butonlarla doğrulanmış; `0xFFC1` üzerinde `0x1892` unsolicited pil itişi (`92 01 34` → `92 01 37`), Nova Pro `0x12E0` ve Arena 9 `0x1A05` üzerinde ise `COL02 0xFF00`/`0x07` temiz açılışı canlı kanıtlanmıştır.
   - **Karar 1/8 (`0xFFC0` vs `0xFFC1`):** **Geçici Tercih Seçenek C** (`0xFFC0` + `0xFFC1` iki adımlı canlı senkron — Karar 4/8 ile tutarlı; *kullanıcı nihai kararını daha sonra tekrar değerlendirecektir*).
   - **Karar 4/8 (Nova Pro `COL01` vs `COL02`):** **Geçici Tercih Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron; *kullanıcı nihai kararını daha sonra tekrar değerlendirecektir*; Sonar hijack `0x8D 0x01`/`0x49 0x01` kalıcı yasaklıdır).
   - *(Faz 0'da ayrı `EventBus` sınıfı yerine `PacketDemuxer.onUnsolicited` dinleyici mekanizması kullanılır.)*
8. **Kalıcı Yerel Audit Log *(Karar 6/8, Kilitli)*:** Her flash yazma, kaydetme, `SafetyFirewall` engeli, NACK ve bağlantı kopması `IndexedDB` içindeki döngüsel (varsayılan son **`1000`** olay — `WebGGLocalStore.maxAuditEntries`) Audit Log'a UTC zaman damgasıyla yazılır.

---

## 3. Windows, Linux ve macOS Chromium Çapraz Platform Kuralları

> **Uygulama Sırası (Karar 7/8):** Hedef tüm **Chromium tabanlı tarayıcılar** (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome); Safari/Firefox'ta sade uyarı ekranı gösterilir, Demo Modu yoktur. Fiziksel doğrulama **önce Windows'ta tamamlanır**, ardından **Linux ve macOS** fazları yürütülür.

| Katman | Windows Chrome (`hid.dll` — Öncelikli Faz) | Linux Chrome (`/dev/hidraw*` — Windows Sonrası Faz) | Ortak Kod Standardı |
| :--- | :--- | :--- | :--- |
| **Cihaz Numaralandırma** | Her Top-Level Collection ayrı `HIDDevice` nesnesi olarak görünür (`MI_03`, `MI_04` ayrı nesneler). | Fiziksel USB arayüzü başına tek `hidraw` düğümü ve içinde çoklu `collections` dizisi gelir. | Asla `devices[0]` kullanılmaz; `vendorId === 0x1038 && productId === target && collections.some(c => c.usagePage === 0xFFC0 && c.usage === 0x0001)` ile seçilir. |
| **Sürücü / İzin** | Yerleşik `hidclass.sys` yeterlidir (Zadig/WinUSB **gerekmez**). `0xFFC0`, `0xFFC1` ve Nova Pro/Arena 9 `COL02 0xFF00` (`ReportID 0x07`) Windows Chrome'da temiz açılır. | `/dev/hidraw*` varsayılan `root:root (0600)` açılır → `udev` kuralı şarttır. Snap/Flatpak yerine **native `.deb`/`.rpm` Google Chrome** kullanılır. | Dalga 3 Linux doğrulama fazında `docs/99-steelseries-webgg.rules` (`SUBSYSTEM=="hidraw", ATTRS{idVendor}=="1038", MODE="0660", TAG+="uaccess"`) dosyası eklenecektir (şablon kural `05` ve `07` dokümanlarında yer alır). |
| **Tampon Hizalama** | Eksik veya 1 bayt fazla tampon sessizce düşürülür (örn. `0x1644` tam 641 B Feat, `0x12E0` tam 63 B Out). | Kısmi paketleri bazen tolere etse de standart boyut en kararlısıdır. | `WebHidTransport` descriptor'dan hesapladığı kesin uzunluğa zorunlu zero-padding uygular. |
| **Arka Plan Çakışması** | `SteelSeriesGG` / `Engine` / `Prism` aktifse `0xFFC0` uç noktasında paket yarışı oluşur. | Çekirdek `hid-steelseries` modülü paralel pil sorgusu gönderir; yanıtlar Chrome `inputreport`'a da düşer. | `PacketDemuxer` yalnızca beklenen opcode yanıtını tüketir; Windows'ta GG çakışma uyarısı gösterilir. |
| **Güvenli Bağlam (HTTPS)** | `http://localhost` veya `https://` zorunlu (`file://` engelli). | Aynı (`http://localhost` veya `https://`). | Geliştirmede Vite `localhost:5173` (`pnpm dev:lab`); yayında HTTPS + PWA. |
| **Tanılama Aracı** | `chrome://device-log` (HID filtresi) | `chrome://device-log` + `lsusb -d 1038:` | `apps/lab` içinde ekran içi HID descriptor tablosu, RAM canlı paket akışı, kalıcı IndexedDB Audit Log ve çevrimdışı Schema 19 yedek inceleyici *(ilk aşamada dosya dışa aktarımı YOK — Karar 5/8)*. |
