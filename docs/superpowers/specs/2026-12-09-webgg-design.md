# webGG — Master Tasarım Dokümanı

**Tarih:** 2026-12-09  
**Durum:** 8/8 Mimari & Süreç Kararı Kullanıcı Tarafından Onaylandı — Faz 0 Uygulama Planı (Plan #1) İnceleme Bekliyor  
**Lisans & Fikri Mülkiyet:** Kapalı Lisans (**All Rights Reserved / Proprietary**), `"private": true`, %100 Clean-Room  
**Hedef Platform:** Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) — *sıra: önce Windows, ardından Linux ve macOS*; Safari/Firefox'ta sade uyarı ekranı (Demo Modu yok)  
**Arayüz Dili:** TR + EN Çift Dilli (Hafif tip-güvenli JSON i18n, varsayılan Türkçe)  
**Veri & Gizlilik (İlk Aşama):** %100 Yerel (`IndexedDB`, `navigator.storage.persist()`), sıfır sunucu, sıfır çerez, sıfır telemetri, ilk aşamada içe/dışa aktarma ve bulut senkronu YOK  
**Planlama Stratejisi:** İki Aşamalı / Faz 0 Kapılı *(Plan #1: Monorepo + Core + `apps/lab` donanım doğrulaması → Plan #2: Kanıtlanmış baytlarla Dalga 1 `apps/web` + sürücüler + izole Storybook)*

---

## 1. Amaç ve Neden (`Intent & Why`)

Resmi SteelSeries GG masaüstü yazılımı arka planda birden fazla kalıcı süreç (`SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe`, `Sonar` vb.) çalıştırır, Linux desteği sunmaz ve yeni yayınlanan `gg.steelseries.com` web aracı yalnızca sınırlı sayıda yeni fare modelini (Sensei Pro / Rival Pro) destekler.

**webGG**, SteelSeries donanımlarını ana işletim sistemine hiçbir arka plan servisi veya sürücü kurmadan doğrudan Google Chrome (WebHID API) üzerinden yapılandırmak için tasarlanan, sıfır sunuculu (statik + PWA) bir donanım kontrol platformudur. Kısa vadede eldeki fiziksel cihazlar için güvenilir, hızlı ve donanıma zarar vermeyen bir kişisel MVP hedeflenir; uzun vadede ise SteelSeries GG'de dahi bulunmayan gelişmiş özelliklere (60 FPS çoklu cihaz RGB/ses-reaktif senkronizasyon, gelişmiş OLED GIF/widget stüdyosu, görsel profil diff, pil sağlık geçmişi, opsiyonel yerel köprü eklentisi) kilitlenmeden ölçeklenebilecek kurumsal kalitede bir temel kurulur.

---

## 2. Kapsam: Hedefler, Kapsam Dışı (Non-Goals) ve Anti-Hedefler

### 2.1 Hedefler (Goals)
- **Kurulumsuz Saf WebHID:** Çalışan bir backend sunucusu olmadan, Chrome üzerinden doğrudan USB HID (`0xFFC0` / `0xFFC1`) haberleşmesi.
- **Gerçek Donanımda Doğrulanmış 6 Cihazlık Yol Haritası:**
  - **Dalga 1 (MVP Başlangıç):**
    1. **Aerox 3 Wireless Gen 2** (`0x1890` 2.4 GHz dongle / `0x1892` USB-C kablo)
    2. **Apex Pro TKL Wireless Gen 3 — ISO UK (88 tuş)** (`0x1644` 2.4 GHz dongle / `0x1646` USB-C kablo)
  - **Dalga 2 (Masaüstünde Fiziksel Olarak Hazır):**
    3. **Aerox 5 Wireless** (`0x1852` 2.4 GHz dongle / `0x1854` USB-C kablo)
    4. **Arctis Nova Pro Wireless — PC/PS Base Station** (`0x12E0`)
  - **Dalga 3+ (Gelecek Kayıtlı Donanımlar):**
    5. **SteelSeries Arena 9** (`0x1A05` / `0x1A02`)
    6. **SteelSeries QcK Prism Cloth XL** (`0x150D`)
- **Chromium Çapraz Platform & Test Sırası (Karar 7/8):** WebHID destekleyen tüm Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) hedeflenir. Uygulama ve fiziksel doğrulama sırası **önce Windows**, ardından **Linux ve macOS** şeklindedir. Safari/Firefox'ta sade uyarı ekranı gösterilir; ilk aşamada Demo Modu yoktur (`MockTransport` yalnızca otomatik testlerde kullanılır).
- **TR + EN Çift Dilli Arayüz (Hafif i18n):** Hem `apps/lab` hem `apps/web` ilk günden varsayılan Türkçe, tek tıkla İngilizce geçişli hafif JSON sözlük altyapısıyla kurulur (`Actuation`, `Rapid Trigger`, `Polling Rate`, `DPI/CPI`, `OLED`, `WebHID` gibi evrensel donanım terimleri korunur).
- **İlk Aşamada %100 Yerel Veri & Tam Kurumsal Yerel Koruma (Karar 5/8 & 6/8):** Sıfır sunucu, sıfır çerez, sıfır telemetri, ilk aşamada içe/dışa aktarma ve bulut senkronu yok; ancak `IndexedDB` üzerinde `navigator.storage.persist()`, Expand-Contract versiyonlu şema göçü (UUID + UTC ISO-8601 + SHA-256), kalıcı yerel donanım Audit Log'u (son 500–1000 olay), [07-HARDWARE-RECOVERY-RUNBOOK.md](file:///c:/Users/ovurr/Desktop/webGG/docs/07-HARDWARE-RECOVERY-RUNBOOK.md) ve CI geri yükleme tatbikatı ilk günden kurulur. İlerideki BYOS seçenekleri (Google Drive `drive.appdata`/`drive.file`, Chrome File System Access API) [06-BYOS-STORAGE-RESEARCH.md](file:///c:/Users/ovurr/Desktop/webGG/docs/06-BYOS-STORAGE-RESEARCH.md) içinde belgelenmiştir.
- **İki Aşamalı Planlama (Faz 0 Kapısı):** İlk uygulama planı (**Plan #1**) yalnızca Faz 0 altyapısını (monorepo, `packages/transport`, `packages/core`, `apps/lab`) kurar ve Windows Chrome'da gerçek cihaz baytlarını doğrular. Kanıtlanmış protokol verileriyle **Plan #2** (Dalga 1 sürücüleri + `packages/ui` + `apps/web`) açılır; böylece tahmine dayalı kod yeniden yazımı sıfırlanır.
- **GG Ötesi Geleceğe Hazır Mimari:** Transport-agnostic protokol çekirdeği (`ITransport`), Capability (yetenek) tabanlı sürücüler ve Web Worker tabanlı efekt/OLED çalışma zamanı.
- **Kurumsal Web SDLC & Aşamalı Kalite Kapısı (Karar 8/8):** Yeni web rehberine ([bir_yaz_l_m_irketi_web_uygulamas_geli_tirme_s_recini_nas_l_planlar_ve_y_netir.html](file:///c:/Users/ovurr/Desktop/webGG/bir_yaz_l_m_irketi_web_uygulamas_geli_tirme_s_recini_nas_l_planlar_ve_y_netir.html)) tam uyumlu: Faz 0'da OWASP güvenlik başlıkları (`CSP` + `worker-src 'self' blob:` + `HSTS` + `nosniff` + `DENY` + `Permissions-Policy: hid=(self)` + `COOP: same-origin-allow-popups`), `pnpm` yerleşik SCA lisans/zafiyet taraması + SBOM, Secret Scanning, AI paket doğrulama kontrolü, Trunk-Based Git + Feature Flag, Testing Trophy (`Vitest` + `MockTransport` sözleşme testi + `axe-core`); Plan #2'de (`packages/ui` ile) izole **Storybook** + **Playwright** + **Lighthouse** (çalışan uygulamada %0 hız kaybı).

### 2.2 Kapsam Dışı (Non-Goals) ve Resmen Uygulanmaz (N/A) Olan Kurumsal Başlıklar
- **Firmware güncelleme / DFU / Bootloader yazma:** Donanımı kalıcı olarak tuğlaya çevirme (brick) riski nedeniyle kesinlikle kapsam dışıdır.
- **SteelSeries Sonar / ChatMix sanal ses sürücüsü:** İşletim sistemi düzeyinde sanal ses aygıtı gerektirdiğinden saf WebHID kapsamı dışındadır (yalnızca baz istasyonunun kendi donanım ayarları yönetilir).
- **Safari / Firefox USB desteği & Demo Modu:** WebHID API yalnızca Chromium tabanlı tarayıcılarda desteklenir (Safari/Firefox resmi olarak reddeder); bu tarayıcılarda yalnızca sade uyarı ekranı gösterilir, ilk aşamada Demo Modu yoktur.
- **Bluetooth yapılandırması:** Yalnızca USB-C kablolu ve 2.4 GHz USB alıcı (dongle) bağlantıları hedeflenir.
- **Sunucu/SaaS Katmanları *(İlk Aşamada N/A — Karar 5/8)*:** Backend veritabanı (`PostgreSQL`/`PgBouncer`/`RLS`/`Redis`/`Kafka`/`DLQ`), kullanıcı hesapları (`Auth`/`Session`/`MFA`), e-posta (`SPF/DKIM/DMARC`), ödeme (`iyzico/PayTR/Stripe`/`PCI-DSS`), `KVKK/Çerez Paneli/İYS` (sıfır kişisel veri işleme & sıfır çerez), ilk aşamada dosya içe/dışa aktarma ve bulut senkronu, 6–12 kişilik Squad / L1-L2-L3 destek yapısı kapsam dışıdır.

### 2.3 Anti-Hedefler (Teknik Olarak Çalışsa Bile Başarısızlık Sayılacaklar)
- **Donanım profili bozma veya sessiz veri kaybı:** Mevcut flash profilini yedeklemeden ve CRC/readback doğrulamadan kalıcı yazma yapmak; ayrıca donanımdan geri okunamayan (write-only) fare DPI/buton tablolarını kullanıcı onayı almadan varsayılanlarla sessizce ezmek.
- **Lisans kirlenmesi:** AGPL/GPL/Non-Commercial referans depolardan birebir kod kopyalamak veya kapalı projeye uyumsuz copyleft npm bağımlılığı sokmak.
- **Sabit bayt varsayımları:** Descriptor'dan okumak yerine sabit Report ID (`0x00`) veya sabit Feature boyutu (`644 B`) varsayarak Windows `hid.dll`'de sessiz paket düşürmek.
- **UI donması:** 60 FPS RGB/OLED efektlerini veya yoğun HID kuyruğunu React'ın ana render döngüsüne bağlayıp arayüzü kilitlemek.

---

## 3. Kısıtlar ve Değişmez Kurallar

1. **Lisans & Clean-Room Kuralı:** `webGG` kapalı lisanslı (**All Rights Reserved**) bir projedir. [references](file:///c:/Users/ovurr/Desktop/webGG/references) dizini `.gitignore` ile sürüm kontrolü dışında tutulur. Geliştiriciler protokol gerçeklerini, lookup tablolarını, durum makinelerini ve donanım tuhaflıklarını öğrenmek için `references/` içindeki doküman ve kodları **okuyabilir**; ancak hiçbir kaynak dosya veya fonksiyon birebir kopyalanmaz, tüm uygulama kodları `webGG` mimarisine göre sıfırdan yeniden tasarlanıp yazılır (**clean-room**). Projeye eklenen tüm 3. parti npm bağımlılıkları yalnızca izinli (**MIT, Apache-2.0, BSD-2/3-Clause, ISC**) lisanslardan seçilir.
2. **Çapraz Platform WebHID Kuralları (Windows & Linux Chrome):**
   - Cihaz hedefleme asla dizi indeksi (`devices[0]`) veya USB arayüz numarasıyla değil, `vendorId (0x1038) + productId + usagePage (0xFFC0) + usage (0x0001)` eşleşmesiyle yapılır.
   - Her raporun `reportId` (`0x00` vs `0x06`) ve tam payload uzunluğu (`64 B`, `63 B`, `512 B`, `641 B`, `1023 B`) açılan `HIDDevice.collections` üzerinden dinamik okunur ve gönderim öncesi tam uzunluğa `0x00` ile doldurulur (zero-padding).
   - Windows'ta test sırasında `SteelSeriesEngine.exe` / `SteelSeriesPrism.exe` kapalı olmalıdır (aksi halde aynı `0xFFC0` ucunda yarış durumu oluşur); uygulama bağlantı ekranında ve hata durumunda bunu kullanıcıya açıkça hatırlatır.
   - Linux doğrulama fazında native Chrome (`.deb`/`.rpm`, Snap/Flatpak değil) ve tüm `1038` `/dev/hidraw*` düğümlerini kapsayan `udev` (`TAG+="uaccess"`) kuralı zorunludur; çekirdek `hid-steelseries` paketlerini elemek için gelen tüm `inputreport` yanıtları komut başlığına göre demux edilir.
3. **Cihaz Ailesi Bazlı Donanım Güvenlik Duvarı (`SafetyFirewall`):** Global sabit opcode listesi yerine her cihaz ailesi için ayrı güvenlik politikası uygulanır (ör. `0x91`/`0xD1` Aerox 3 Gen 2'de fabrika sıfırlama olup bloklanırken başka Arctis serilerinde normal komut olabilir). Bootloader/DFU PID'leri (`0x12E1` vb.), aile içi sıfırlama/DFU opcode'ları (`0x91`/`0xD1` Gen 2 fare; `0x41`/`0x01` Gen 3 klavye), Gen 3 flash'ta izin listesi dışındaki `(namespace, fileId)` hedefleri ve `Schema != 19` profilleri gönderim öncesi sert biçimde engellenir.

---

## 4. Değerlendirilen Mimari Yaklaşımlar ve Seçilen Karar

Tasarım aşamasında dört mimari seçenek ve dört frontend yığını karşılaştırıldı:

| Yaklaşım | Özet | Ödünleşim | Durum |
| :--- | :--- | :--- | :--- |
| **A — Tek Repo Modüler Vite SPA** | Tek `package.json`, `src/core` + `src/drivers` + `src/ui` + gömülü Lab sekmesi | Kurulumu sade ama fiziksel paket sınırı yok; Lab kodu son kullanıcı bundle'ına yaklaşır | Elendi |
| **B — Sıfır-Derleme Vanilla JS** | Bundler/TS yok, tarayıcıda saf ES modülleri | Başlangıç eforu sıfır ama 68/88 tuş matrisi, 12.288 B binary profil ve 6 cihazda tip/test güvenliği erken tavan yapar | Elendi |
| **C1 — Yalın `pnpm` Monorepo** | Ayrı paketler ama görev önbelleği ve orkestratör yok | 5+ pakette build/test hızı ve görev sırası manuel kalır | C2'ye evrildi |
| **C3 — `pnpm` + `Nx` Monorepo** | Kurumsal Nx platformu, eklentiler ve jeneratörler | Angular için ideal; React/Vite yığınında yüksek lock-in ve konfigürasyon ağırlığı yaratır | Elendi |
| **C4 — Baştan Tauri/Electron Masaüstü** | Yerel kabuk + web arayüzü | "Kurulumsuz saf web" temel kuralını bozar | C2'de opsiyonel gelecek paketine bırakıldı |
| **C2 — `pnpm` + `Turborepo` Transport-Agnostic & Capability-Driven Monorepo ("C+")** | `packages/transport`, `core`, `drivers`, `effects`, `ui` + `apps/lab`, `apps/web` | Tek `turbo.json` ile düşük sürtünme, fiziksel paket izolasyonu (`core` DOM'a erişemez), ayrı Faz 0 Lab, ileride opsiyonel yerel köprü (`BridgeTransport`) veya Tauri masaüstü sarmalayıcıya sıfır yeniden yazımla geçiş | **SEÇİLDİ** |

**Seçilen Teknoloji Yığını (Seçenek R — React 19 Yığını):**
- **Paket Yöneticisi & Monorepo:** `pnpm` (kurulu: `v12.23.0`) + `Turborepo` (`turbo.json`), Node.js `v22.14.0` (yalnızca dev/build/test; çalışan backend yok).
- **Çekirdek Paketler (`packages/transport`, `core`, `drivers`, `effects`):** Strict TypeScript + `@types/w3c-web-hid`, sıfır DOM/React bağımlılığı.
- **Uygulama Kabuğu (`apps/web`, `apps/lab`):** Vite + React 19 + Strict TypeScript + Zustand (yüksek frekanslı WebHID olayları için React dışı abonelik + undo/redo) + Tailwind CSS v4 + Radix UI / Base UI primitifleri.
- **Grafik & Efekt:** 88 tuş ISO UK klavye ve fare haritası için saf **SVG/DOM**; 128×40 / 128×64 OLED editörü ve 60 FPS RGB önizleme/akışı için **HTML5 `<canvas>` + Web Worker (`OffscreenCanvas`)**.
- **Veri, Güvenlik & Offline:** `Zod` (JSON profil doğrulama) + `IndexedDB` (`idb` — 12 KB profil snapshot yedekleri, OLED kütüphanesi, pil geçmişi) + PWA (`vite-plugin-pwa`).
- **Kalite Kapısı (DevSecOps / DoD):** `Biome` (tek Rust tabanlı linter/formatter), `Vitest` (workspace modunda mock WebHID + codec/CRC/NACK/güvenlik testleri), `Playwright` (Chromium E2E), SCA lisans kontrolü.

---

## 5. Sistem Mimarisi ve Monorepo Paket Sınırları

```text
webGG/
├── docs/                          # Geliştirme öncesi kurumsal evrak ve protokol spesifikasyonları
│   ├── superpowers/specs/         # Master tasarım dokümanı
│   ├── 01-PRD-AND-ROADMAP.md
│   ├── 02-ADR-DECISIONS.md
│   ├── 03-PROTOCOL-BYTE-SPEC.md
│   ├── 04-THREAT-MODEL-AND-TRANSPORT-SPEC.md
│   └── 05-PHASE0-WINDOWS-VERIFICATION-PLAN.md
├── packages/
│   ├── transport/                 # ITransport arayüzü, WebHidTransport, MockTransport, descriptor çözücü
│   ├── core/                      # DeviceRegistry, ChannelGate (rate-limited queue), Demuxer, SafetyFirewall, EventBus, ProfileStore/Diff
│   ├── drivers/                   # Clean-room cihaz aile sürücüleri + Capability arayüzleri + ISO UK/ANSI layout şemaları
│   ├── effects/                   # Saf TS (WASM-ready) OLED 1-bit dithering, çoklu cihaz RGB efekt/senkron motoru, Web Worker runner
│   └── ui/                        # Ortak headless bileşenler, SVG klavye/fare şablonları, tema token'ları
├── apps/
│   ├── lab/                       # Faz 0 WebHID Discovery, canlı descriptor/telemetri inceleyici ve kontrollü test tezgahı
│   └── web/                       # Ana kullanıcı uygulaması (React 19 + Vite + PWA + IndexedDB)
├── references/                    # (.gitignore) Salt-okunur açık kaynak protokol arşivi
├── pnpm-workspace.yaml
├── turbo.json
└── biome.json
```

### 5.1 Katmanlar Arası Bağımlılık Kuralı (Tek Yönlü)
`apps/web` ve `apps/lab` → `packages/ui`, `packages/effects`, `packages/drivers`, `packages/core`, `packages/transport`  
`packages/drivers` → `packages/core`, `packages/transport` *(UI veya DOM bağımlılığı YASAK)*  
`packages/effects` → saf TypeScript / Web Worker API *(DOM bağımlılığı YASAK)*  
`packages/core` → `packages/transport` *(cihaza özel opcode bağımlılığı YASAK)*  
`packages/transport` → sıfır iç bağımlılık (yalnızca standart WebHID / `ITransport` sözleşmesi).

### 5.2 Transport Soyutlaması (`ITransport`) ve Bağlantı Politikası
`packages/transport`, her cihaz bağlantısını iki mantıksal kanalla modeller:
1. **Control Channel (`0xFFC0`, `usage: 0x0001`):** `sendOutputReport`, `sendFeatureReport`, `receiveFeatureReport`, `onInputReport`. Açılışta `HIDDevice.collections` incelenerek gerçek `reportId` (`0x00` veya `0x06`) ve tam payload uzunlukları (`inLength`, `outLength`, `featureLength`) otomatik hesaplanır.
2. **Async Event Channel (`0xFFC1`, `usage: 0x0001` — yalnızca `apps/lab` tanılama kanalı):** Fare ve Gen 3 klavyedeki `MI_04` salt-okunur olay kanalını (64 B) isteğe bağlı dinler.

**Kullanıcı Tarafından Kesinleştirilen Bağlantı Kararları (Karar 1–4):**
- **`0xFFC0` vs `0xFFC1` Eşleştirme Kanalı *(Karar 1/8 — Seçenek D)*:** Plan #1'deki `apps/lab` içinde iki hat için iki ayrı buton (*"Kontrol Hattı Bağla `0xFFC0`"* ve *"Olay Hattı Dinle `0xFFC1`"*) bulunur. Gerçek cihazlarda `0xFFC1` trafiği gözlendikten sonra Plan #2'de (`apps/web`) ya yalnızca `0xFFC0` (Seçenek A) ya da iki aşamalı bağlantı (Seçenek B) kilitlenir.
- **Eşzamanlı Kablo + Dongle Birleştirme (`LogicalDevice`) *(Karar 2/8 — Seçenek B)*:** Aynı fiziksel cihaz hem USB-C hem 2.4 GHz dongle ile aynı anda bağlıysa (`0x1892`+`0x1890`, `0x1646`+`0x1644`, `0x1854`+`0x1852`), `apps/web` bunları tek cihaz kartında birleştirir, varsayılan olarak **USB-C kablolu hattı** seçer ve kart üstünde kullanıcıya **manuel `[USB-C / 2.4 GHz]` geçiş anahtarı** sunar (`apps/lab` ham USB kimliklerini ayrı göstermeye devam eder).
- **Yazma-Yalnız Fare Ayarları (Aerox 3 Gen 2 / Aerox 5) *(Karar 3/8 — Faz 0 Kanıtına Ertelendi)*:** Plan #1'de (`apps/lab`) gerçek Aerox 3 Gen 2 üzerinde `AB`/`AA` readback yoklaması ve `2D` RAM uçuculuğu / `11 00` flash kalıcılığı doğrulandıktan sonra, Plan #2 (`apps/web`) öncesinde son kullanıcı koruma/kaydetme akışı kesinleştirilecektir.
- **Arctis Nova Pro `0x06` vs `0x07` Kanalı *(Karar 4/8 — Seçenek C)*:** Faz 0-B'de (`apps/lab`) Windows Chrome'un `COL02` (`0xFF00`/`0x07`) hattını salt-okunur dinleyip dinleyemediği canlı ölçülecektir; Dalga 2 öncesinde gerçek kanıta göre yalnızca `0x06 0xB0` polling (A) veya iki aşamalı dinleme (B) seçilecektir. webGG, Sonar kilidini (`0x8D 0x01`/`0x49 0x01`) hiçbir zaman açmaz.

Aynı `ITransport` arayüzünü testlerde `MockTransport` uygular; ileride GG ötesi sistem otomasyonları (aktif oyuna göre profil geçişi, CPU/GPU sıcaklığı) istenirse `BridgeTransport` (WebSocket ↔ yerel Rust/Tauri köprüsü) sıfır protokol değişikliğiyle takılabilir.

### 5.3 Capability (Yetenek) Tabanlı Sürücü Modeli
UI, "bu cihaz Aerox 3 mü?" diye sabit dallanma yapmak yerine sürücünün ilan ettiği yeteneklere göre panelleri açar:
- `HasBattery` (tek pil veya çift pil + uyku/NACK durumu)
- `HasFirmwareInfo`
- `HasXyDpi` (bağımsız X/Y + Lift-Off — Aerox 3 Gen 2) vs `HasCpiPresets` (tek değer LUT — Aerox 5)
- `HasPollingRate` (tek veya kablolu/kablosuz ayrık 4000 Hz)
- `HasButtonRemap` (6+2 slot vs 9+2 slot)
- `HasPerKeyAnalog` (Actuation, Rapid Trigger, Protection Mode, Rapid Tap / SOCD, Dual Actuation)
- `HasOnboardProfiles` (readback, CRC doğrulama, yedekleme, diff, explicit commit)
- `HasOledDisplay` (128×40 klavye / 128×64 Nova Pro baz istasyonu)
- `HasZonesRgb` (3 bölge fare / QcK Prism) vs `HasPerKeyRgb` (TKL matris)
- `HasAudioControls` (Sidetone, ANC/Transparency, 10-band EQ, Auto-Off, Mic LED — Nova Pro & gelecekte Arena 9)

### 5.4 Gerçek Donanımdan Doğrulanmış Cihaz Kayıt Defteri (Özet)
Tüm detaylar [03-PROTOCOL-BYTE-SPEC.md](file:///c:/Users/ovurr/Desktop/webGG/docs/03-PROTOCOL-BYTE-SPEC.md) içinde belgelenmiştir:

| Dalga | Cihaz | PID (2.4 GHz / Kablo) | `0xFFC0` ReportID & Payload | `0xFFC1` | Doğrulama Durumu |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Aerox 3 Wireless Gen 2** | `0x1890` / `0x1892` | `0x00` · In 64 / Out 64 / Feat 512 B | Var (64 B) | HID descriptor doğrulandı; komutlar Faz 0'da **ilk kez donanımda** doğrulanacak |
| **1** | **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `0x1644` / `0x1646` | `0x00` · In 64 / Out 64 / **Feat 641 B** | Var (64 B) | HID descriptor + protokol (Schema 19, 12.288 B, IEEE CRC-32) doğrulandı; ISO UK (`0x32`, `0x64`) + WebHID akışı Faz 0'da teyit edilecek |
| **2** | **Aerox 5 Wireless** | `0x1852` / `0x1854` | `0x00` · In 64 / Out 64 / Feat 512 B | Var (64 B) | HID descriptor + Quantum 2.0 komutları doğrulandı |
| **2** | **Arctis Nova Pro Wireless (PC/PS)** | `0x12E0` | **`0x06` ONLY** · In 63 / Out 63 / Feat 1023 B | Yok *(COL02 `0xFF00`/`0x07` ayrı)* | HID descriptor + `0x06` (`0xB0` polling) doğrulandı |
| **3+** | **SteelSeries Arena 9** | `0x1A05` / `0x1A02` | **`0x06`** · In 63 / Out 63 / Feat 520 B | Yok (`0xFF00` hariç) | Gelecek kayıtlı (descriptor yakalandı; protokol keşfi Dalga 3) |
| **3+** | **SteelSeries QcK Prism Cloth XL** | `0x150D` | `0x00` · In 64 / Out 64 / Feat 524 B | Yok | Gelecek kayıtlı (descriptor yakalandı; RGB protokolü Dalga 3) |

---

## 6. Güvenlik, Risk Yönetimi ve Kalite Standartları

Ayrıntılı tehdit modeli ve kuyruk kuralları [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](file:///c:/Users/ovurr/Desktop/webGG/docs/04-THREAT-MODEL-AND-TRANSPORT-SPEC.md) içindedir. Temel ilkeler:
- **Cihaz Ailesi Bazlı Güvenlik Duvarı (`SafetyFirewall`):** Bootloader PID'leri (`0x12E1` vb.), aile bazlı sıfırlama opcode'ları (`0x91`/`0xD1` Aerox 3 Gen 2; `0x41`/`0x01` Gen 3 klavye), Gen 3 flash'ta izin listesi dışındaki `(namespace, fileId)` hedefleri (`ns 3: 1..5` ve `ns 1: 11..15` dışı) gönderim öncesi sert biçimde reddedilir.
- **Yazma Öncesi Zorunlu Yedek + Readback Doğrulama:** Apex Pro Gen 3 flash slot yazımında mevcut 12.288 B profil mutlaka okunur, Schema 19 + CRC-32 doğrulanır, IndexedDB'ye yedeklenir, yalnızca hedef alan yamalanır, yeni CRC-32 hesaplanır, yazılır (kablosuzda iki hedefli non-atomic `ns 3` + `ns 1` `10+slot` ondalık; USB'de tek hedefli `ns 3`) ve readback ile bayt-bayt karşılaştırılır. USB yazımının alıcı önbelleğini güncellemediği taşıyıcı geçişinde kullanıcıya bildirilir.
- **Kanal Kapısı (`ChannelGate`):** Tek bir serileştirilmiş kuyruk her cihaz bağlantısında eşzamanlı paket çarpışmasını önler. Gen 3'te geçici RGB (`0x61`/`0x21`) açıkken gelişmiş komut öncesi mutlaka **`0x62`/`0x22` serbest bırakma + minimum 31 ms bekleme** uygulanır; Nova Pro'da komutlar arası **50 ms** bekleme uygulanır ve webGG Sonar kilidini (`0x8D 0x01`/`0x49 0x01`) hiç açmadığı için baz istasyonu tekerleği doğal donanım modunda kalır; Aerox 3 Gen 2 polling değişikliği sonrası **300 ms** oturma süresi tanınır.
- **Feature Flags:** Donanımda henüz %100 doğrulanmamış her yazma özelliği (özellikle Aerox 3 Gen 2 deneysel yazmaları, Gen 3 kalıcı OLED `0x4C`, makro konteyneri yazma) varsayılan olarak kapalı Feature Flag arkasında durur ve açık kullanıcı onayı gerektirir.
- **Definition of Done (DoD — Karar 8/8, Aşamalı B Paketi):** Bir görev ancak şu 6 kapıdan geçince "tamamlandı" sayılır: (1) `pnpm typecheck` (`tsc --noEmit`) sıfır hata, (2) `pnpm lint` (`biome check`) sıfır hata, (3) `pnpm test` (`vitest` birim + `MockTransport` sözleşme + `axe-core` erişilebilirlik + yedek geri yükleme tatbikatı) yeşil, (4) `pnpm licenses list` & `pnpm audit` SCA + SBOM + Secret Scanning + AI paket doğrulama temiz, (5) OWASP HTTP güvenlik başlıkları (`CSP`, `Permissions-Policy: hid=(self)`, `nosniff`, `DENY`, `COOP: same-origin-allow-popups`) tanımlı, (6) ilgili donanım fazı için gerçek cihazda (önce Windows Chrome) doğrulama kaydı alınmış. *(Plan #2'de `packages/ui` ile izole Storybook + Playwright + Lighthouse kapısı eklenir — çalışan uygulamada %0 hız kaybı.)*

---

## 7. Builder'a Bırakılan Detaylar ve Planlama Sınırı

### 7.1 Planlama Sınırı (Kullanıcı Kararı)
- **Plan #1 (Faz 0 Kapısı):** Onay sonrası hazırlanacak ilk uygulama planı yalnızca monorepo kurulumunu (`pnpm` + `Turborepo` + `Biome` + `Vitest` + SCA), `packages/transport`, `packages/core` (`DeviceRegistry`, `ChannelGate`, `PacketDemuxer`, `SafetyFirewall`, hafif TR/EN i18n sözlük temeli) ve `apps/lab` donanım doğrulama aracını kapsar.
- **Plan #2 (Dalga 1 MVP):** Faz 0 Windows Chrome doğrulaması Aerox 3 Gen 2 (`0x1890`/`0x1892`) ve Apex Pro TKL Gen 3 ISO UK (`0x1644`/`0x1646`) üzerinde geçildikten sonra kanıtlanmış baytlarla `packages/drivers`, `packages/effects`, `packages/ui` ve `apps/web` inşa edilir.

### 7.2 Builder'a Bırakılan Detaylar (`What's Left to the Builder`)
Uygulama planlaması ve kodlama aşamasında teknik mühendisin serbestçe kararlaştırabileceği alt detaylar:
- `apps/web` ve `apps/lab` görsel tasarım dili, koyu tema renk paleti, bileşen dosya hiyerarşisi ve Tailwind v4 tasarım token'ları.
- React 19 içinde 88 tuşluk klavye haritasının state granülaritesi (saf Zustand selector'ları mı yoksa tuş bazlı Jotai atomları mı).
- `IndexedDB` şema versiyonlaması ve `idb` wrapper soyutlamasının iç detayları.
- `Vitest` mock fixture formatları ve `Playwright` WebHID enjeksiyon yardımcılarının iç yapısı.
- `apps/lab` içindeki hex konsol ve descriptor döküm arayüzünün tam ekran yerleşimi.
- Hafif TR/EN i18n sözlüğünün dosya/namespace yerleşimi (`tr.json` / `en.json` + tip-güvenli `t()` yardımcısı).

---

## 8. İlişkili Geliştirme Öncesi Teknik Evrak Seti

1. [01-PRD-AND-ROADMAP.md](file:///c:/Users/ovurr/Desktop/webGG/docs/01-PRD-AND-ROADMAP.md) — Ürün gereksinimleri, MoSCoW kapsamı, dalga planı ve DoD.
2. [02-ADR-DECISIONS.md](file:///c:/Users/ovurr/Desktop/webGG/docs/02-ADR-DECISIONS.md) — Mimari karar kayıtları (ADR-001 .. ADR-009).
3. [03-PROTOCOL-BYTE-SPEC.md](file:///c:/Users/ovurr/Desktop/webGG/docs/03-PROTOCOL-BYTE-SPEC.md) — 6 cihaz için doğrulanmış ikili protokol ve bayt ofset tabloları.
4. [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](file:///c:/Users/ovurr/Desktop/webGG/docs/04-THREAT-MODEL-AND-TRANSPORT-SPEC.md) — Tehdit modeli, OWASP başlıkları, cihaz ailesi bazlı `SafetyFirewall`, kuyruk/NACK kuralları, Windows & Linux/macOS Chromium spesifikasyonu.
5. [05-PHASE0-WINDOWS-VERIFICATION-PLAN.md](file:///c:/Users/ovurr/Desktop/webGG/docs/05-PHASE0-WINDOWS-VERIFICATION-PLAN.md) — Önce Windows Chrome, ardından Linux/macOS Chromium adım adım fiziksel doğrulama test planı.
6. [06-BYOS-STORAGE-RESEARCH.md](file:///c:/Users/ovurr/Desktop/webGG/docs/06-BYOS-STORAGE-RESEARCH.md) — Gelecek karar için BYOS (Google Drive `drive.appdata`/`drive.file`, File System Access API, GitHub Gist) & `storage.persist()` araştırma raporu.
7. [07-HARDWARE-RECOVERY-RUNBOOK.md](file:///c:/Users/ovurr/Desktop/webGG/docs/07-HARDWARE-RECOVERY-RUNBOOK.md) — Yarım kalan flash, GG süreç çakışması, RAM reset ve Linux `udev` için 5 dakikalık kurtarma kılavuzu ve Post-Mortem şablonu.
