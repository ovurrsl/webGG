# 02 — Mimari Karar Kayıtları (ADR — Architecture Decision Records)

Bu belge, `webGG` projesindeki kritik teknik ve hukuki kararları, değerlendirilen alternatifleri ve sonuçlarını kalıcı olarak kayıt altına alır.

---

## ADR-001: Çalışan Backend Olmadan Saf WebHID + `ITransport` Soyutlaması

- **Durum:** Kabul Edildi
- **Bağlam:** Uygulama ana işletim sistemine arka plan servisi/sürücü kurmadan doğrudan Chrome üzerinden çalışmalı; ancak ileride SteelSeries GG'nin bile sunmadığı işletim sistemi seviyesinde otomasyonlar (aktif pencereye göre oyun profili geçişi, CPU/GPU sıcaklığını OLED'e yansıtma) eklenmek istenebilir.
- **Karar:** Çalışma zamanında sıfır backend kullanılır (tamamen statik WebHID + PWA). Tüm protokol ve sürücü kodları doğrudan `navigator.hid` API'sine değil, `packages/transport` içindeki soyut `ITransport` arayüzüne konuşur.
- **Alternatifler:**
  - *Doğrudan `navigator.hid` kullanımı:* Birim testini zorlaştırır ve ileride yerel köprü / masaüstü kabuk eklenmesini engeller.
  - *Baştan Rust/Node yerel köprü veya Electron/Tauri:* "Sıfır kurulum, saf web" kuralını ihlal eder.
- **Sonuç:** Bugün sıfır kurulumla Chrome'da çalışır; `MockTransport` ile donanım olmadan %100 deterministik test edilir; yarın opsiyonel `BridgeTransport` (WebSocket ↔ yerel ajan) veya `Tauri` kabuğu tek satır sürücü kodu bozmadan eklenebilir.

---

## ADR-002: Kapalı Lisans (All Rights Reserved) ve Katı Clean-Room Politikası

- **Durum:** Kabul Edildi
- **Bağlam:** İncelenen 11 açık kaynak referans deponun büyük çoğunluğu copyleft veya ticari kısıtlı lisanslar taşır (`OpenMouse`: AGPL-3.0, `HeadsetControl`/`Arctis-Sound-Manager`/`ggoled`: GPL-3.0, `OpenRGB`/`vialite`: GPL-2.0, `OpenGG`: Non-Commercial). Proje sahibi `webGG`'nin lisansının tamamen **kapalı (All Rights Reserved)** olmasını kararlaştırmıştır.
- **Karar:**
  1. `references/` dizini `.gitignore` ile sürüm kontrolü dışında tutulur. Geliştiriciler protokol gerçeklerini (VID/PID, opcode, ofset, lookup tabloları, durum makineleri, donanım tuhaflıkları) öğrenmek için `references/` altındaki doküman ve kaynak kodları **serbestçe okuyabilir**.
  2. Referans depolardan **hiçbir kaynak kod dosyası veya fonksiyonu birebir kopyalanmaz**; öğrenilen protokol ve mimari fikirler `webGG`'nin kendi tasarımına göre sıfırdan (**clean-room**) yeniden yazılır ve geliştirilir.
  3. Projeye eklenen tüm npm bağımlılıkları yalnızca izinli (**MIT, Apache-2.0, BSD, ISC**) lisanslarla sınırlandırılır ve CI/SCA adımında denetlenir.
- **Sonuç:** Tam fikri mülkiyet bağımsızlığı sağlanır; gelecekte ticari, kapalı veya seçici lisanslama önünde hiçbir hukuki engel kalmaz.

---

## ADR-003: `pnpm` + `Turborepo` Monorepo Mimarisi (Yaklaşım C2)

- **Durum:** Kabul Edildi
- **Bağlam:** 6 cihazlık sürücü ekosistemi, ayrı Faz 0 donanım test tezgahı (`apps/lab`), ana kullanıcı uygulaması (`apps/web`) ve Web Worker efekt motorunun birbirinden katı sınırlarla ayrılması gerekiyor.
- **Karar:** `pnpm` workspaces (yerelde `v12.23.0` kurulu) + `Turborepo` (`turbo.json`) kullanılır. Paket yerleşimi: `packages/{transport,core,drivers,effects,ui}` ve `apps/{lab,web}`.
- **Alternatifler:**
  - *Tek repo SPA (Yaklaşım A):* Paket sınırlarını derleyici düzeyinde zorlamaz, Lab kodunu izole etmez.
  - *`Bun` workspaces:* Windows + Vite/Vitest üzerinde path/mocking/worker ve symlink kenar sorunları çıkarabilir; yerleşik task cache grafiği yoktur.
  - *`Nx` (Yaklaşım C3):* React + Vite yığını için gereksiz eklenti ve migration bağlılığı (lock-in) getirir.
- **Sonuç:** Windows ve Linux'ta kaya gibi kararlı monorepo, artımlı önbellekleme, sıfır lock-in ve `packages/*` katmanında garantili UI bağımsızlığı.

---

## ADR-004: Frontend Yığını — React 19 + Vite + Zustand + Tailwind CSS v4 + Biome + Vitest

- **Durum:** Kabul Edildi
- **Bağlam:** Uygulama hem karmaşık etkileşimli donanım arayüzlerine (88 tuş ISO UK harita, çoklu sürükle-seçme, profil diff, renk seçici, 10-bant EQ) hem de 60 FPS akıcı canvas/OLED/RGB efektlerine ev sahipliği yapacak ve uzun vadede GG ötesi özelliklerle büyüyecektir.
- **Karar:** `apps/web` ve `apps/lab` için **React 19 + Strict TypeScript + Vite + Zustand + Tailwind CSS v4 + Radix/Base UI** seçildi. Linting/format için **Biome**, birim test için **Vitest**, E2E için **Playwright**, yerel depolama için **IndexedDB (`idb`) + PWA**, şema doğrulama için **Zod** kullanılır.
- **Alternatifler:**
  - *Vue 3.5+ / Svelte 5:* Fine-grained reaktivite güçlü; ancak 3. parti karmaşık bileşen ekosistemi React'tan dar ve Biome desteği `.vue`/`.svelte` için hâlâ deneysel.
  - *Angular 19/20 (Zoneless):* Kurumsal yapı güçlü ama özel oyuncu donanımı UI'ında yüksek boilerplate, daha ağır bundle, Biome uyumsuzluğu ve Nx bağımlılığı getiriyor.
- **Performans Önlemi:** React'ın VDOM maliyeti, 60 FPS OLED/RGB döngülerinin `packages/effects` (Web Worker + `<canvas>`) içinde tutulması ve yüksek frekanslı WebHID telemetrisinin React render ağacını tetiklemeden `Zustand` dış abonelikleriyle yönetilmesiyle sıfırlanır.

---

## ADR-005: Dinamik Descriptor Okuyucu (`0xFFC0`/`0xFFC1` ve `ReportID 0x00` vs `0x06`)

- **Durum:** Kabul Edildi
- **Bağlam:** Kullanıcının gerçek Windows PC'sinden okunan HID tanımlayıcıları, önceki açık kaynak özetlerindeki varsayımları çürütmüştür:
  - `0x1644` (Apex Pro Gen 3 dongle): `ReportID 0x00`, In/Out **64 B**, **Feat 641 B** (`642` wire — 644 B değil!).
  - `0x1890` / `0x1852` (Aerox 3 Gen 2 & Aerox 5): `ReportID 0x00`, In/Out **64 B**, **Feat 512 B**, ayrıca `0xFFC1` (In 64 B).
  - `0x12E0` / `0x1A05` (Nova Pro & Arena 9): **`ReportID 0x06`**, In/Out **63 B**, Feat **1023 B / 520 B** (ayrıca `0xFF00` / `0x07` koleksiyonu Windows tarafından yazmaya kapalı).
- **Karar:**
  1. Hiçbir sürücü kendi paket boyutunu veya Report ID'sini donanım descriptor'ını yoksayarak sabit kodlamaz. `WebHidTransport`, açılan `HIDDevice.collections` yapısından `usagePage === 0xFFC0 && usage === 0x0001` koleksiyonunu seçer, tanımlanan `reportId` ve bit toplamından kesin bayt uzunluklarını hesaplar ve her giden tamponu o tam uzunluğa `0x00` ile hizalar.
  2. **`0xFFC0` vs `0xFFC1` Politikası (Karar 1/8 — Seçenek D):** Plan #1'de (`apps/lab`) iki hat ayrı butonlarla gözlemlenir; Faz 0 kanıtına göre Plan #2'de (`apps/web`) yalnızca `0xFFC0` veya iki aşamalı bağlantı kilitlenir.
  3. **Nova Pro `0x07` (`COL02` / `0xFF00`) Testi (Karar 4/8 — Seçenek C):** Faz 0-B'de Windows Chrome'un `COL02` salt-okunur erişimi ölçülür; Dalga 2 öncesinde gerçek kanıta göre `0x06 0xB0` polling (A) veya iki aşamalı dinleme (B) seçilir.
  4. **`LogicalDevice` Çift Bağlantı Birleştirme (Karar 2/8 — Seçenek B):** Aynı cihazın USB-C ve 2.4 GHz dongle PID'leri birlikte bağlıysa `apps/web` tek cihaz kartı sunar, varsayılan USB-C seçer ve kart üstünde kullanıcıya **manuel `[USB-C / 2.4 GHz]` geçiş anahtarı** sağlar (`apps/lab` ham kimlikleri ayrı gösterir).
- **Sonuç:** Windows `hid.dll`'deki sessiz paket reddi hataları, çift eşleştirme karmaşası, kablo+dongle yazma yarışı ve Linux `/dev/hidraw*` boyut farkları mimari düzeyde ortadan kaldırılır.

---

## ADR-006: Capability (Yetenek) Tabanlı Sürücü ve Veri Tabanlı Klavye Düzeni

- **Durum:** Kabul Edildi
- **Bağlam:** 6 farklı SteelSeries cihazı (2 fare nesli, ISO UK analog klavye, OLED baz istasyonlu kulaklık, 5.1 hoparlör, RGB mousepad) farklı protokol aileleri kullanır; klavye ayrıca ANSI değil **ISO UK (88 tuş)** düzenindedir.
- **Karar:** Sürücüler ortak `DeviceDriver` temelinden türeyip yalnızca destekledikleri yetenek arayüzlerini (`HasBattery`, `HasXyDpi`, `HasPerKeyAnalog`, `HasOledDisplay`, `HasAudioControls` vb.) uygular. Klavye fiziksel dizilimleri (`iso-uk-tkl.json`, ileride `ansi-us-tkl.json`, `iso-tr-tkl.json`) sürücü kodundan ayrılmış veri dosyaları olarak tanımlanır ve üç koordinat uzayını (görsel UI tuşları, 68 canlı HID usage, 100 firmware fiziksel indeksi) açık eşleme tablolarıyla birbirinden izole eder.
- **Sonuç:** Yeni cihaz, yeni revizyon PID'si veya yeni klavye dizilimi eklemek mevcut UI veya çekirdek kodunu bozmaz.

---

## ADR-007: İki Aşamalı Planlama (Faz 0 Kapısı) ve Hafif TR/EN Çift Dilli i18n

- **Durum:** Kabul Edildi
- **Bağlam:** Aerox 3 Wireless Gen 2 (`0x1890`/`0x1892`) komut seti henüz hiçbir açık kaynak projede fiziksel donanımda doğrulanmamıştır; Apex Pro TKL Wireless Gen 3'ün ISO UK (`0x32`, `0x64`) düzeni ve Chrome `receiveFeatureReport(0x00)` başlık davranışı da canlı cihazda teyit edilmelidir. Ayrıca uygulamanın hem Türkçe günlük kullanımda rahat hem de uzun vadede uluslararası yayına hazır olması istenmektedir.
- **Karar:**
  1. **İki Aşamalı Planlama (Faz 0 Kapısı):** İlk uygulama planı (**Plan #1**) yalnızca monorepo iskeleti + `packages/transport` + `packages/core` + `apps/lab` tanı aracını kapsar. Gerçek Windows Chrome donanım doğrulamaları tamamlandıktan sonra kanıtlanmış baytlarla **Plan #2** (Dalga 1 sürücüleri + `apps/web`) planlanır.
  2. **Hafif TR + EN i18n:** Ağır i18n çerçeveleri eklenmeden ilk günden tip-güvenli JSON sözlük tabanlı (`tr` varsayılan, tek tıkla `en`) dil desteği kurulur; `Actuation`, `Rapid Trigger`, `Polling Rate`, `DPI/CPI`, `OLED`, `WebHID` gibi evrensel donanım terimleri İngilizce standartlarında tutulur.
- **Sonuç:** Doğrulanmamış bayt varsayımları yüzünden UI/sürücü yeniden yazımı önlenir; ilk günden temiz çok-dilli metin mimarisi oturur.

---

## ADR-008: İlk Aşamada %100 Yerel Veri (`IndexedDB` + `storage.persist()` + Audit Log) ve Ertelenmiş BYOS / Export Kararı

- **Durum:** Kabul Edildi *(Karar 5/8 & Karar 6/8)*
- **Bağlam:** Yeni kurumsal web rehberi veritabanı göçü, yedek geri yükleme tatbikatı, Audit Log, KVKK/Çerez Paneli, Auth ve bulut depolama gereksinimlerini vurgular. Proje sahibi ilk aşamada sıfır sunucu, sıfır çerez, sıfır telemetri ve hatta sıfır içe/dışa aktarma ile tamamen yerel başlamak; ancak ilerisi için Google Drive BYOS (`drive.appdata` / `drive.file`) gibi sıfır-sunuculu seçenekleri araştırmada hazır tutmak istemektedir.
- **Karar:**
  1. İlk aşamada tüm veriler yalnızca yerel `IndexedDB`'de tutulur; sunucu, hesap, çerez, telemetri, dışa/içe aktarma ve bulut senkronu kapsam dışıdır (KVKK/Auth/Ödeme/E-posta resmen N/A).
  2. Yerel veri güvenliği için ilk günden `navigator.storage.persist()`, Expand-Contract versiyonlu şema göçü (UUID + UTC ISO-8601 + SHA-256), kalıcı yerel donanım Audit Log'u (son 500–1000 olay), [07-HARDWARE-RECOVERY-RUNBOOK.md](file:///c:/Users/ovurr/Desktop/webGG/docs/07-HARDWARE-RECOVERY-RUNBOOK.md) ve CI otomatik geri yükleme tatbikatı kurulur.
  3. Gelecekteki BYOS seçenekleri [06-BYOS-STORAGE-RESEARCH.md](file:///c:/Users/ovurr/Desktop/webGG/docs/06-BYOS-STORAGE-RESEARCH.md) içinde belgelenir; temel donanım çalıştıktan sonra karar verilir.
- **Sonuç:** Sıfır sunucu maliyeti, sıfır kişisel veri işleme riski ve kurumsal seviyede yerel veri güvenliği.

---

## ADR-009: Chromium Odaklı Tarayıcı Politikası ve Aşamalı DevSecOps Kalite Kapısı (Storybook Plan #2'de)

- **Durum:** Kabul Edildi *(Karar 7/8 & Karar 8/8)*
- **Bağlam:** Safari ve Firefox 2026 itibarıyla WebHID API'sini desteklememektedir. Ayrıca yeni rehberdeki OWASP başlıkları, SCA/SBOM, Trunk-Based Git, AI kodlama yönetişimi, erişilebilirlik (WCAG) ve Design System (Storybook) pratiklerinin çalışan uygulamayı yavaşlatmadan ve Faz 0'ı şişirmeden uygulanması gerekmektedir.
- **Karar:**
  1. **Tarayıcı & OS Politikası (Karar 7/8):** Tüm Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) desteklenir; Safari/Firefox'ta sade uyarı ekranı gösterilir, Demo Modu yoktur (`MockTransport` yalnızca otomatik testlerde kullanılır). Test sırası: önce Windows, ardından Linux ve macOS.
  2. **Aşamalı Kurumsal Kalite Paketi (Karar 8/8 — B-Aşamalı):**
     - **Faz 0 (Plan #1):** OWASP HTTP güvenlik başlıkları (`CSP` + `worker-src 'self' blob:` + `HSTS` + `nosniff` + `DENY` + `Permissions-Policy: hid=(self)` + `COOP: same-origin-allow-popups`), `pnpm` yerleşik SCA (`licenses list`, `audit`) + SBOM, Secret Scanning, AI paket doğrulama kontrolü, Trunk-Based Git + Feature Flag, Testing Trophy (`Vitest` + `MockTransport` sözleşme testi + `axe-core`).
     - **Dalga 1 (Plan #2 — `packages/ui` ile):** İzole **Storybook** vitrini + **Playwright** E2E + **Lighthouse** (yalnızca `devDependencies`; derlenmiş son uygulamada %0 hız ve boyut maliyeti).
- **Sonuç:** Shift-Left güvenlik ve büyük-şirket kalite standardı, Faz 0 hızını bozmadan ve runtime performansından tek bir milisaniye kaybetmeden kurulur.
