# webGG — Master Tasarım Dokümanı

**Tarih:** 2026-12-09 *(Son Güncelleme: 2026-12-10 — Faz 0 Kapanışı)*  
**Durum:** Plan #1 (Faz 0 Temel Altyapı + `apps/lab`), **Faz 0 salt-okunur Windows Chrome donanım doğrulamaları** ve **8/8 kalite kapısı** tamamlandı; `feat/phase0-foundation` → `main` birleştirmeye ve **Plan #2 Kapsamlı UI/UX & Tasarım Sistemi** mülakatına hazır *(Karar 2/8, 3/8, 5/8, 6/8, 7/8, 8/8 kilitli; Karar 1/8 [Seçenek C] ve Karar 4/8 [Seçenek B] geçici tercih + açık gözden geçirme notuyla kayıtlı; kontrollü yazmalar `A3-05..07`, `AP-04..06` ve deneysel `A3-04b` yoklaması Dalga 1 başlangıcına planlandı)*  
**Lisans & Fikri Mülkiyet:** Kapalı Lisans (**All Rights Reserved / Proprietary**), `"private": true`, %100 Clean-Room  
**Hedef Platform:** Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) — *sıra: önce Windows, ardından Linux ve macOS*; Safari/Firefox'ta sade uyarı ekranı (Demo Modu yok)  
**Arayüz Dili:** TR + EN Çift Dilli (Hafif tip-güvenli TypeScript i18n sözlüğü — `packages/core/src/i18n/messages.ts`, varsayılan Türkçe)  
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
- **TR + EN Çift Dilli Arayüz (Hafif i18n):** Hem `apps/lab` hem `apps/web` ilk günden varsayılan Türkçe, tek tıkla İngilizce geçişli tip-güvenli TypeScript sözlük altyapısıyla (`packages/core/src/i18n/messages.ts` + `translate()`) kurulur (`Actuation`, `Rapid Trigger`, `Polling Rate`, `DPI/CPI`, `OLED`, `WebHID` gibi evrensel donanım terimleri korunur).
- **İlk Aşamada %100 Yerel Veri & Tam Kurumsal Yerel Koruma (Karar 5/8 & 6/8):** Sıfır sunucu, sıfır çerez, sıfır telemetri, ilk aşamada içe/dışa aktarma ve bulut senkronu yok; ancak `IndexedDB` üzerinde `navigator.storage.persist()`, Expand-Contract versiyonlu şema göçü (UUID + UTC ISO-8601 + SHA-256), kalıcı yerel donanım Audit Log'u (son `1000` olay — `WebGGLocalStore.maxAuditEntries`), [07-HARDWARE-RECOVERY-RUNBOOK.md](../../07-HARDWARE-RECOVERY-RUNBOOK.md) ve CI geri yükleme tatbikatı ilk günden kurulur. İlerideki BYOS seçenekleri (Google Drive `drive.appdata`/`drive.file`, Chrome File System Access API) [06-BYOS-STORAGE-RESEARCH.md](../../06-BYOS-STORAGE-RESEARCH.md) içinde belgelenmiştir.
- **İki Aşamalı Planlama (Faz 0 Kapısı):** İlk uygulama planı (**Plan #1**) yalnızca Faz 0 altyapısını (monorepo, `packages/transport`, `packages/core`, `apps/lab`) kurar ve Windows Chrome'da gerçek cihaz baytlarını doğrular. Kanıtlanmış protokol verileriyle **Plan #2** (Dalga 1 sürücüleri + `packages/ui` + `apps/web`) açılır; böylece tahmine dayalı kod yeniden yazımı sıfırlanır.
- **GG Ötesi Geleceğe Hazır Mimari:** Transport-agnostic protokol çekirdeği (`ITransport`), Capability (yetenek) tabanlı sürücüler ve Web Worker tabanlı efekt/OLED çalışma zamanı.
- **Kurumsal Web SDLC & Aşamalı Kalite Kapısı (Karar 8/8):** Kurumsal web uygulaması geliştirme standartlarına tam uyumlu: Faz 0'da OWASP güvenlik başlıkları (`config/security-headers.mjs` + `apps/lab/public/_headers`: prod'da `CSP` `style-src 'self'` ve `worker-src 'self' blob:`, prod-only `HSTS` [dev `localhost:5173`'te hariç], `nosniff`, `DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`, `COOP: same-origin-allow-popups`), `pnpm verify` + `security:licenses` / `security:audit` / `security:secrets` / `security:sbom`, AI paket doğrulama kontrolü, Trunk-Based Git + Feature Flag, Testing Trophy (`Vitest` + `MockTransport` sözleşme testi + `axe-core`); Plan #2'de (`packages/ui` ile) izole **Storybook** + **Playwright** + **Lighthouse** (çalışan uygulamada %0 hız kaybı).

### 2.2 Kapsam Dışı (Non-Goals) ve Resmen Uygulanmaz (N/A) Olan Kurumsal Başlıklar
- **Firmware güncelleme / DFU / Bootloader yazma:** Donanımı kalıcı olarak tuğlaya çevirme (brick) riski nedeniyle kesinlikle kapsam dışıdır.
- **SteelSeries Sonar / ChatMix sanal ses sürücüsü:** İşletim sistemi düzeyinde sanal ses aygıtı gerektirdiğinden saf WebHID kapsamı dışındadır (yalnızca baz istasyonunun kendi donanım ayarları yönetilir).
- **Safari / Firefox USB desteği & Demo Modu:** WebHID API yalnızca Chromium tabanlı tarayıcılarda desteklenir (Safari/Firefox resmi olarak reddeder); bu tarayıcılarda yalnızca sade uyarı ekranı gösterilir, ilk aşamada Demo Modu yoktur.
- **Bluetooth yapılandırması:** Yalnızca USB-C kablolu ve 2.4 GHz USB alıcı (dongle) bağlantıları hedeflenir.
- **Sunucu/SaaS Katmanları *(İlk Aşamada N/A — Karar 5/8)*:** Backend veritabanı (`PostgreSQL`/`PgBouncer`/`RLS`/`Redis`/`Kafka`/`DLQ`), kullanıcı hesapları (`Auth`/`Session`/`MFA`), e-posta (`SPF/DKIM/DMARC`), ödeme (`iyzico/PayTR/Stripe`/`PCI-DSS`), `KVKK/Çerez Paneli/İYS` (sıfır kişisel veri işleme & sıfır çerez), ilk aşamada dosya içe/dışa aktarma ve bulut senkronu, 6–12 kişilik Squad / L1-L2-L3 destek yapısı kapsam dışıdır.

### 2.3 Anti-Hedefler (Teknik Olarak Çalışsa Bile Başarısızlık Sayılacaklar)
- **Donanım profili bozma veya sessiz veri kaybı:** Mevcut flash profilini yedeklemeden ve CRC/readback doğrulamadan kalıcı yazma yapmak; ayrıca donanımdan geri okunamayan (write-only) fare ayarlarını (Aerox 3 Gen 2'de DPI `0x2D`/`0x6D`; Aerox 5'te CPI/polling/buton/RGB tabloları) kullanıcı onayı almadan varsayılanlarla sessizce ezmek (**Karar 3/8 Seçenek A** ile IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti zorunludur).
- **Lisans kirlenmesi:** AGPL/GPL/Non-Commercial referans depolardan birebir kod kopyalamak veya kapalı projeye uyumsuz copyleft npm bağımlılığı sokmak.
- **Sabit bayt varsayımları:** Descriptor'dan okumak yerine sabit Report ID (`0x00`) veya sabit Feature boyutu (`644 B`) varsayarak Windows `hid.dll`'de sessiz paket düşürmek.
- **UI donması:** 60 FPS RGB/OLED efektlerini veya yoğun HID kuyruğunu React'ın ana render döngüsüne bağlayıp arayüzü kilitlemek.

---

## 3. Kısıtlar ve Değişmez Kurallar

1. **Lisans & Clean-Room Kuralı:** `webGG` kapalı lisanslı (**All Rights Reserved**) bir projedir. `references/` dizini `.gitignore` ile sürüm kontrolü dışında tutulur. Geliştiriciler protokol gerçeklerini, lookup tablolarını, durum makinelerini ve donanım tuhaflıklarını öğrenmek için `references/` içindeki doküman ve kodları **okuyabilir**; ancak hiçbir kaynak dosya veya fonksiyon birebir kopyalanmaz, tüm uygulama kodları `webGG` mimarisine göre sıfırdan yeniden tasarlanıp yazılır (**clean-room**). Projeye eklenen 3. parti **prod çalışma zamanı (`--prod`)** bağımlılıkları sıkı 5 izinli SPDX token'ı (**`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`**) ile sınırlandırılır; yalnızca değiştirilmemiş **dev/test araçları (`--dev`, ör. `axe-core` `MPL-2.0`, `MIT-0`, `0BSD`, `CC0-1.0` vb.)** prod paketine asla girmeden izinli listeye alınır (`UNLICENSED` yalnızca dahili `@webgg/*` workspace paketleri içindir; `GPL/AGPL/LGPL/SSPL/EUPL` tamamen yasaktır).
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
- **Uygulama Kabuğu (`apps/lab` Faz 0; `apps/web` Plan #2):** Vite + React 19 + Strict TypeScript + Zustand (yüksek frekanslı WebHID olayları için React dışı abonelik + undo/redo) + Tailwind CSS v4. Faz 0 `apps/lab` sade semantik HTML + `lucide-react` kullanır; **Radix UI / Base UI** primitifleri ve izole **Storybook** Plan #2'de (`packages/ui` + `apps/web`) devreye girer.
- **Grafik & Efekt (Plan #2+):** 88 tuş ISO UK klavye ve fare haritası için saf **SVG/DOM**; 128×40 / 128×64 OLED editörü ve 60 FPS RGB önizleme/akışı için **HTML5 `<canvas>` + Web Worker (`OffscreenCanvas`)**.
- **Veri, Güvenlik & Offline:** `Zod` (şema doğrulama) + `IndexedDB` (`idb` — 12 KB profil snapshot yedekleri, kalıcı yerel Audit Log) Faz 0'dan itibaren aktif; PWA (`vite-plugin-pwa`) Plan #2'de (`apps/web`) eklenir.
- **Kalite Kapısı (DevSecOps / DoD):** `Biome` (tek Rust tabanlı linter/formatter), `Vitest` (mock WebHID + codec/CRC/NACK/güvenlik + `axe-core` testleri), `pnpm security:*` SCA/secret/SBOM kontrolleri Faz 0'da aktif; `Playwright` (Chromium E2E) + `Lighthouse` Plan #2'de eklenir.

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
│   ├── 05-PHASE0-WINDOWS-VERIFICATION-PLAN.md
│   ├── 06-BYOS-STORAGE-RESEARCH.md
│   └── 07-HARDWARE-RECOVERY-RUNBOOK.md
├── config/
│   └── security-headers.mjs       # Paylaşılan OWASP HTTP güvenlik başlıkları (Vite dev/preview + _headers)
├── scripts/
│   ├── check-licenses.mjs         # SPDX boolean lisans SCA kapısı
│   └── check-secrets.mjs          # Sürüm kontrollü dosyalarda gizli anahtar taraması
├── packages/
│   ├── transport/                 # ITransport, WebHidTransport, MockTransport, dinamik descriptor çözücü (0xFFC0 / 0xFFC1 / 0xFF00)
│   ├── core/                      # DEVICE_CATALOG, LogicalDeviceManager, ChannelGate, PacketDemuxer (onUnsolicited), SafetyFirewall, crc32-ieee (Schema 19 & 100-tuş ISO UK), aerox3-codecs, WebGGLocalStore & migrations, feature-flags, i18n/messages.ts
│   ├── drivers/                   # (Plan #2 — Dalga 1+) Clean-room cihaz aile sürücüleri + Capability arayüzleri + ISO UK/ANSI layout şemaları
│   ├── effects/                   # (Plan #2 — Dalga 1+) Saf TS (WASM-ready) OLED 1-bit dithering, çoklu cihaz RGB efekt/senkron motoru, Web Worker runner
│   └── ui/                        # (Plan #2 — Dalga 1+) Ortak Radix/Base UI bileşenleri, SVG klavye/fare şablonları, Storybook, tema token'ları
├── apps/
│   ├── lab/                       # Faz 0 WebHID Discovery, canlı descriptor/paket konsolu, test tezgahı ve çevrimdışı Schema 19 yedek inceleyici
│   └── web/                       # (Plan #2 — Dalga 1+) Ana kullanıcı uygulaması (React 19 + Vite + PWA + Playwright)
├── references/                    # (.gitignore) Salt-okunur açık kaynak protokol arşivi
├── pnpm-workspace.yaml
├── turbo.json
└── biome.json
```

### 5.1 Katmanlar Arası Bağımlılık Kuralı (Tek Yönlü)
`apps/web` ve `apps/lab` → `packages/ui`, `packages/effects`, `packages/drivers`, `packages/core`, `packages/transport`  
`packages/drivers` → `packages/core`, `packages/transport` *(UI veya DOM bağımlılığı YASAK)*  
`packages/effects` → saf TypeScript / Web Worker API *(DOM bağımlılığı YASAK)*  
`packages/core` → `packages/transport` *(DOM/UI bağımlılığı ve cihaz sürücü iş mantığı YASAK; aile bazlı `SafetyFirewall` politikaları, `DEVICE_CATALOG`, Schema 19/CRC/codec doğrulama, taşıma kuyruğu ve yerel depolama primitifleri bu katmanda yer alır)*  
`packages/transport` → sıfır iç bağımlılık (yalnızca standart WebHID / `ITransport` sözleşmesi).

### 5.2 Transport Soyutlaması (`ITransport`) ve Bağlantı Politikası
`packages/transport`, her cihaz bağlantısını üç mantıksal kanalla modeller:
1. **Control Channel (`control`, `0xFFC0`, `usage: 0x0001`):** `sendOutput`, `sendFeature`, `receiveFeature`, `onInputReport`. Açılışta `HIDDevice.collections` incelenerek gerçek `reportId` (`0x00` veya `0x06`) ve tam payload uzunlukları (`inLength`, `outLength`, `featureLength`) otomatik hesaplanır.
2. **Async Event Channel (`asyncEvent`, `0xFFC1`, `usage: 0x0001`):** Fare ve Gen 3 klavyedeki `MI_04` olay kanalını (64 B) dinler (`0x1892` USB-C üzerinde sıfır polling ile unsolicited pil itişi canlı doğrulanmıştır).
3. **Audio Sync / Event Channel (`novaSync`, `0xFF00`, `ReportID 0x07`):** Arctis Nova Pro (`0x12E0`, 63/63/63 B) ve Arena 9 (`0x1A05`, 63/63/yok) üzerindeki `COL02` kanalını dinler (her iki cihazda da Windows Chrome'da temiz açılmıştır).

**Bağlantı Kararları ve Faz 0 Kanıt Durumu (Karar 1–4):**
- **`0xFFC0` vs `0xFFC1` Eşleştirme Kanalı *(Karar 1/8 — Geçici Tercih: Seçenek C, Açık Gözden Geçirme Notuyla)*:** Plan #1'deki `apps/lab` içinde ayrı butonlarla doğrulanmış; `0xFFC1` `0x1892`, `0x1644` ve `0x1852` üzerinde açılmış ve `0x1892` üzerinde unsolicited pil itişi (`92 01 34` → `92 01 37`) kanıtlanmıştır. Karar 4/8 ile tutarlı olarak **`0xFFC0` + `0xFFC1` iki adımlı canlı senkron (Seçenek C)** ile ilerlenecektir; **kullanıcı nihai kararını daha sonra tekrar değerlendirecektir**.
- **Eşzamanlı Kablo + Dongle Birleştirme (`LogicalDeviceManager`) *(Karar 2/8 — Seçenek B, Kilitli)*:** Aynı fiziksel cihaz hem USB-C hem 2.4 GHz dongle ile aynı anda bağlıysa (`0x1892`+`0x1890`, `0x1646`+`0x1644`, `0x1854`+`0x1852`), `apps/web` bunları tek cihaz kartında birleştirir, varsayılan olarak **USB-C kablolu hattı** seçer ve kart üstünde kullanıcıya **manuel `[USB-C / 2.4 GHz]` geçiş anahtarı** sunar (`apps/lab` ham USB kimliklerini ayrı göstermeye devam eder).
- **Yazma-Yalnız Fare Ayarları (Aerox 3 Gen 2 / Aerox 5) *(Karar 3/8 — Seçenek A, Kilitlendi)*:** Hem `0x1892` (USB-C) hem `0x1890` (2.4 GHz dongle) canlı testleri **`0xAB`/`0xEB` (polling) ve `0xAA`/`0xEA` (8×5 B tuş haritası) komutlarının %100 okuma eşliğiyle OKUNABİLİR olduğunu** kanıtladı; Aerox 3 Gen 2'de bilinen tek write-only ayar DPI (`0x2D`/`0x6D`) olarak kalmıştır (Aerox 5 write-only). Ana uygulamada (`apps/web`) **IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti** uygulanır. Ek araştırma görevi olarak Dalga 1 başlangıcında Aerox 3 Gen 2 `0xAD`/`0xED` (`write | 0x80` simetrisi, `A3-04b`) salt-okunur DPI okuma yoklaması ve GG'nin fare ayarlarını donanımdan mı yoksa yerel gölge veritabanından mı okuduğunun kara-kutu analizi yürütülecektir.
- **Arctis Nova Pro `0x06` vs `0x07` Kanalı *(Karar 4/8 — Geçici Tercih: Seçenek B, Açık Gözden Geçirme Notuyla)*:** Faz 0-B'de Windows Chrome hem `COL01 0xFFC0` (`ID 0x06`, `0xB0` + `0x20` PASS) hem `COL02 0xFF00` (`ID 0x07`, 63/63/63 B) koleksiyonlarını temiz açmıştır. **`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron (Seçenek B)** ile ilerlenecektir; **kullanıcı nihai kararını daha sonra tekrar değerlendirecektir**. webGG, Sonar kilidini (`0x8D 0x01`/`0x49 0x01`) kalıcı olarak yasaklar (`SONAR_HIJACK_BLOCKED`).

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
Tüm detaylar [03-PROTOCOL-BYTE-SPEC.md](../../03-PROTOCOL-BYTE-SPEC.md) içinde belgelenmiştir:

| Dalga | Cihaz | PID (Bağlantı Modu) | `0xFFC0` ReportID & Payload | Ek Kanal (`0xFFC1` / `0xFF00`) | Doğrulama Durumu |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Aerox 3 Wireless Gen 2** | `0x1890` (2.4 GHz) / `0x1892` (USB-C) | `0x00` · In 64 / Out 64 / Feat 512 B | `0xFFC1` (In 64 B) | **`0x1892` + `0x1890` %100 salt-okunur eşlik PASS** (`W0-01/02`, `A3-01..04`: `"1.1.6"`, pil şarj `0x01` & deşarj `0x00` %83 + `0xFFC1` push, polling 4000/1000 Hz, 8×5 B buton haritası); Karar 3/8 Seçenek A kilitli; `A3-04b` (`0xAD`/`0xED`) & `A3-05..07` Dalga 1 başlangıcında |
| **1** | **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `0x1644` (2.4 GHz) / `0x1646` (USB-C) | `0x00` · In 64 / Out 64 / **Feat 641 B** | `0xFFC1` (In 64 B) | `0x1644` `AP-01..03` PASS: `BC=01` + `D2` (`0x05`), **uykuda `BC=00` & `D2 → 40 0f` Gen 3 NACK**, `AP-02` (Schema 19, CRC `0xD62CC281`, SHA-256 `aa27dd8f...`) ve **`AP-03` ISO UK 100-tuş matrisi %100 PASS** (`idx0=0x35`, `idx27=0x31`, `idx40=0x32 #~`, `idx41=0x28`, `idx43=0x64 \|`; `idx0..67` analog, `idx68..69` dolgu, `idx70..92` dijital, `idx93..99` medya+OLED); `AP-04..06` Dalga 1 başlangıcında |
| **2** | **Aerox 5 Wireless** | `0x1852` (2.4 GHz) / `0x1854` (USB-C) | `0x00` · In 64 / Out 64 / Feat 512 B | `0xFFC1` (In 64 B) | `0x1852` descriptor PASS + uyku NACK `[0x40, 0xFF]` canlı tekrar doğrulaması PASS (`ok: true`, sıfır timeout); GG kara-kutu analizi Dalga 1 başlangıcında |
| **2** | **Arctis Nova Pro Wireless (PC/PS)** | `0x12E0` (USB Baz İstasyonu) | **`0x06` ONLY** · In 63 / Out 63 / Feat 1023 B | `COL02 0xFF00` / `ID 0x07` (63/63/63 B) | `COL01 0xFFC0` (`0x06 B0` & `0x06 20` + 10-bant EQ PASS) + `COL02 0xFF00` (`0x07`) PASS; **Karar 4/8 Geçici Tercih Seçenek B** (açık gözden geçirme notuyla) |
| **3+** | **SteelSeries Arena 9** | `0x1A05` (USB Baz Hoparlör — `baseStation`) / `0x1A02` (USB) | **`0x06`** · In 63 / Out 63 / Feat 520 B | `COL02 0xFF00` / `ID 0x07` (63/63/yok) | `COL01 0xFFC0` + `COL02 0xFF00` (`0x07`) PASS; 2026-12-10 canlı tekrar doğrulamada `Baz İstasyonu` rozeti teyit edildi; protokol keşfi Dalga 3 |
| **3+** | **SteelSeries QcK Prism Cloth XL** | `0x150D` (yalnızca USB kablolu) | `0x00` · In 64 / Out 64 / Feat 524 B | Yok | Descriptor Windows Chrome'da PASS; RGB protokolü Dalga 3 |

---

## 6. Güvenlik, Risk Yönetimi ve Kalite Standartları

Ayrıntılı tehdit modeli ve kuyruk kuralları [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](../../04-THREAT-MODEL-AND-TRANSPORT-SPEC.md) içindedir. Temel ilkeler:
- **Cihaz Ailesi Bazlı Güvenlik Duvarı (`SafetyFirewall` → `SafetyViolationError`):** Bootloader PID'leri (`0x12E1` vb.), aile bazlı sıfırlama opcode'ları (`0x91`/`0xD1` Aerox 3 Gen 2; `0x41`/`0x01` Gen 3 klavye), kablolu vs kablosuz PID mod uyumsuzlukları (`0xAD`/`0xED` deneysel salt-okunur DPI yoklaması dahil), Gen 3 flash'ta `(opcode, namespace, fileId)` bağlaması + blok-0 `Schema === 19` (`<= 641 B`) koruması ve Faz 0 Dalga 3+ yazma kilidi (`WAVE3_WRITE_LOCKED`) gönderim öncesi sert biçimde uygulanır.
- **Yazma Öncesi Zorunlu Yedek + Readback Doğrulama:** Apex Pro Gen 3 flash slot yazımında mevcut 12.288 B profil mutlaka okunur, Schema 19 + CRC-32 doğrulanır, IndexedDB'ye yedeklenir, yalnızca hedef alan yamalanır, yeni CRC-32 hesaplanır, yazılır (kablosuzda iki hedefli non-atomic `ns 3` + `ns 1` `10+slot` ondalık; USB'de tek hedefli `ns 3`) ve readback ile bayt-bayt karşılaştırılır. USB yazımının alıcı önbelleğini güncellemediği taşıyıcı geçişinde kullanıcıya bildirilir.
- **Kanal Kapısı (`ChannelGate`) & Uyku NACK Demuxer:** Tek bir serileştirilmiş kuyruk her cihaz bağlantısında eşzamanlı paket çarpışmasını önler. Gen 3'te geçici RGB (`0x61`/`0x21`) açıkken gelişmiş komut öncesi mutlaka **`0x62`/`0x22` serbest bırakma + minimum 31 ms bekleme** uygulanır; kablosuz uykuda/kapalıda `BC=0x00` kısa devresi ve `isApexWirelessSleepNackFrame` (`0x40 0x0F` / `0x40 0xFF`) ile `isWirelessSleepNackFrame` (`0x40 0xFF` / `0xD2 0xFF`) zaman aşımı olmadan temiz ayıklanır. Nova Pro'da komutlar arası **50 ms** bekleme uygulanır ve webGG Sonar kilidini (`0x8D 0x01`/`0x49 0x01`) kalıcı olarak yasakladığı için baz istasyonu tekerleği doğal donanım modunda kalır; Aerox 3 Gen 2 polling değişikliği sonrası **300 ms** oturma süresi tanınır.
- **Feature Flags:** Donanımda henüz %100 doğrulanmamış her yazma özelliği (özellikle Aerox 3 Gen 2 deneysel yazmaları, Gen 3 kalıcı OLED [Schema 19 ofset `11415..12054` flash yazımı], makro konteyneri yazma) varsayılan olarak kapalı Feature Flag arkasında durur ve açık kullanıcı onayı gerektirir.
- **Definition of Done (DoD — Karar 8/8, Aşamalı B Paketi & 8/8 Kalite Kapısı):** Bir görev ancak şu 6 kapıdan geçince "tamamlandı" sayılır (**Faz 0 Plan #1 kapanışı 2026-12-10 itibarıyla tamamlandı — 8/8 kalite kapısı ve Faz 0 salt-okunur Windows Chrome doğrulamaları yeşil; `feat/phase0-foundation` → `main` birleştirmeye hazır**): (1) `pnpm typecheck` (`tsc --noEmit`) sıfır hata, (2) `pnpm lint` (`biome check .`) sıfır hata, (3) `pnpm test` (`vitest` birim + `MockTransport` sözleşme + `axe-core` erişilebilirlik + yedek geri yükleme tatbikatı) yeşil, (4) `pnpm security:licenses`, `pnpm security:audit`, `pnpm security:secrets`, `pnpm security:sbom` (ve birleşik `pnpm verify`) + AI paket doğrulama temiz, (5) OWASP HTTP güvenlik başlıkları (`config/security-headers.mjs` + `apps/lab/public/_headers`: prod `CSP` `style-src 'self'`, prod-only `HSTS`, `nosniff`, `DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`, `COOP: same-origin-allow-popups`) tanımlı, (6) Faz 0 salt-okunur Windows Chrome donanım doğrulama kaydı eksiksiz alınmış. *(Kontrollü yazmalar `A3-05..07`, `AP-04..06` ve `A3-04b` Dalga 1 başlangıcına; Plan #2'de `packages/ui` ile izole Storybook + Playwright + Lighthouse kapısı eklenir — çalışan uygulamada %0 hız kaybı.)*

---

## 7. Builder'a Bırakılan Detaylar ve Planlama Sınırı

### 7.1 Planlama Sınırı (Kullanıcı Kararı)
- **Plan #1 (Faz 0 Kapısı — TAMAMLANDI, 2026-12-10):** Monorepo kurulumu (`pnpm` + `Turborepo` + `Biome` + `Vitest` + SCA), `packages/transport`, `packages/core` (`DEVICE_CATALOG`, `LogicalDeviceManager`, `ChannelGate`, `PacketDemuxer`, `SafetyFirewall`, `WebGGLocalStore`, `packages/core/src/i18n/messages.ts`), `apps/lab` tanı aracı, Faz 0 salt-okunur Windows Chrome donanım doğrulamaları ve **8/8 kalite kapısı** tamamlanmıştır. `feat/phase0-foundation` dalı `main` birleştirmesine hazırdır.
- **Plan #2 (Kapsamlı UI/UX & Tasarım Sistemi → Dalga 1 MVP):** Önce ayrı bir **Plan #2 Kapsamlı UI/UX & Tasarım Sistemi** mülakatı yürütülür; ardından kanıtlanmış baytlarla `packages/drivers`, `packages/effects`, `packages/ui` ve `apps/web` inşa edilir (kontrollü yazma testleri `A3-05..07`, `AP-04..06`, deneysel `A3-04b` yoklaması ve GG kara-kutu analizi Dalga 1 başlangıcına planlanmıştır).

### 7.2 Builder'a Bırakılan Detaylar (`What's Left to the Builder`)
Uygulama planlaması ve kodlama aşamasında teknik mühendisin serbestçe kararlaştırabileceği alt detaylar:
- `apps/lab` bileşen dosya hiyerarşisi ve Tailwind v4 yardımcı sınıfları *(not: `apps/web` görsel tasarım dili, koyu tema renk paleti ve tasarım token'ları Plan #2 Kapsamlı UI/UX & Tasarım Sistemi mülakatında kullanıcı onayıyla belirlenecektir)*.
- React 19 içinde 88 tuşluk klavye haritasının state granülaritesi (saf Zustand selector'ları mı yoksa tuş bazlı Jotai atomları mı).
- `IndexedDB` şema versiyonlaması ve `idb` wrapper soyutlamasının iç detayları.
- `Vitest` mock fixture formatları ve `Playwright` WebHID enjeksiyon yardımcılarının iç yapısı.
- `apps/lab` içindeki hex konsol ve descriptor döküm arayüzünün tam ekran yerleşimi.
- Hafif TR/EN i18n sözlüğünün yerleşimi (Faz 0'da `packages/core/src/i18n/messages.ts` + tip-güvenli `translate()` yardımcısı olarak uygulandı).

---

## 8. İlişkili Geliştirme Öncesi Teknik Evrak Seti

1. [01-PRD-AND-ROADMAP.md](../../01-PRD-AND-ROADMAP.md) — Ürün gereksinimleri, MoSCoW kapsamı, dalga planı ve DoD.
2. [02-ADR-DECISIONS.md](../../02-ADR-DECISIONS.md) — Mimari karar kayıtları (ADR-001 .. ADR-009).
3. [03-PROTOCOL-BYTE-SPEC.md](../../03-PROTOCOL-BYTE-SPEC.md) — 6 cihaz için doğrulanmış ikili protokol ve bayt ofset tabloları.
4. [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](../../04-THREAT-MODEL-AND-TRANSPORT-SPEC.md) — Tehdit modeli, OWASP başlıkları, cihaz ailesi bazlı `SafetyFirewall`, kuyruk/NACK kuralları, Windows & Linux/macOS Chromium spesifikasyonu.
5. [05-PHASE0-WINDOWS-VERIFICATION-PLAN.md](../../05-PHASE0-WINDOWS-VERIFICATION-PLAN.md) — Önce Windows Chrome, ardından Linux/macOS Chromium adım adım fiziksel doğrulama test planı.
6. [06-BYOS-STORAGE-RESEARCH.md](../../06-BYOS-STORAGE-RESEARCH.md) — Gelecek karar için BYOS (Google Drive `drive.appdata`/`drive.file`, File System Access API, GitHub Gist) & `storage.persist()` araştırma raporu.
7. [07-HARDWARE-RECOVERY-RUNBOOK.md](../../07-HARDWARE-RECOVERY-RUNBOOK.md) — Yarım kalan flash, GG süreç çakışması, RAM reset ve Linux `udev` için kurtarma kılavuzu ve Post-Mortem şablonu.
