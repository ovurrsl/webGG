# 01 — Ürün Gereksinimleri (PRD) ve Teslimat Yol Haritası

**Proje:** webGG  
**Model:** Hibrit — Önce Kişisel MVP, Uzun Vadede Ölçeklenebilir Kapalı Platform  
**Platform Kuralı:** Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) — *sıra: önce Windows, ardından Linux ve macOS*; Safari/Firefox'ta sade uyarı ekranı (Demo Modu yok)  
**Arayüz Dili:** TR + EN Çift Dilli (Hafif tip-güvenli TypeScript i18n sözlüğü — `packages/core/src/i18n/messages.ts`, varsayılan Türkçe)  
**Veri Politikası (İlk Aşama):** %100 Yerel (`IndexedDB`, `navigator.storage.persist()`, versiyonlu göç, kalıcı yerel Audit Log); sıfır sunucu, sıfır çerez, sıfır telemetri, ilk aşamada içe/dışa aktarma ve bulut senkronu YOK  
**Planlama Sınırı:** İki Aşamalı / Faz 0 Kapılı *(Plan #1: Faz 0 + `apps/lab` salt-okunur doğrulamaları + 8/8 kalite kapısı TAMAMLANDI → `feat/phase0-foundation` `main` birleştirmesine ve **Plan #2 Kapsamlı UI/UX & Tasarım Sistemi** mülakatına hazır)*

---

## 1. Ürün Vizyonu ve Hedef Kullanıcı

- **Kısa Vade (Dalga 1–2):** Kullanıcının masasındaki 4 ana SteelSeries cihazını (**Aerox 3 Wireless Gen 2**, **Apex Pro TKL Wireless Gen 3 ISO UK**, **Aerox 5 Wireless**, **Arctis Nova Pro Wireless**) arka plan servisi olmadan doğrudan Chrome üzerinden yönetmek.
  - *UI/UX Tasarım Kuralı:* Faz 0 (`apps/lab`) sade, işlevsel ve erişilebilir tutulur (erken görsel cila yapılmaz). **Plan #2 (`apps/web` + `packages/ui` + Storybook)** başlangıcında mimari planlama kadar kapsamlı, adım adım kullanıcı onaylı ayrı bir **UI/UX & Tasarım Sistemi Planlama** fazı yürütülür.
- **Orta Vade (Dalga 3):** Masadaki ek cihazları (**Arena 9**, **QcK Prism Cloth XL**) aynı Capability tabanlı arayüze eklemek ve Linux Chrome doğrulamasını tamamlamak.
- **Uzun Vade (GG Ötesi Faz):** Çoklu cihaz senkron 60 FPS RGB/ses-reaktif efekt motoru, gelişmiş 128×40 + 128×64 OLED GIF/widget stüdyosu, görsel profil diff, pil sağlık geçmişi ve opsiyonel yerel köprü eklentisi (pencereye göre oto-profil, CPU/GPU sıcaklık akışı).

---

## 2. MoSCoW Önceliklendirme Matrisi

Kapasite enflasyonunu önlemek için her dalgada **Must Have** kapsamı temel çalışan değerle sınırlanmıştır:

### Dalga 0 — Keşif ve Donanım Doğrulama (Faz 0 / Plan #1 — Windows Chrome)
| Öncelik | Madde | Kabul Kriteri |
| :--- | :--- | :--- |
| **Must** | Monorepo + `packages/transport` + `packages/core` + `apps/lab` (TR/EN i18n) | Chrome'da 4+ bağlı cihazın `0xFFC0`/`0xFFC1`/`0xFF00` kanalları, `reportId` ve payload boyutları hatasız okunur; `SafetyFirewall`, `ChannelGate`, `LogicalDeviceManager`, versiyonlu `IndexedDB` (`persist()` + 1000 kayıtlık Audit Log + geri yükleme tatbikatı), OWASP başlıkları, `pnpm verify` (SCA/secret dahil) ve `axe-core` testleri yeşil |
| **Must** | **Aerox 3 Wireless Gen 2 (`0x1890`/`0x1892`)** ilk donanım protokol doğrulaması | **%100 Kablolu + Kablosuz Salt-Okunur Eşlik PASS (`W0-01/02`, `A3-01..04`):** USB-C (`0x1892`) ve 2.4 GHz dongle (`0x1890`) üzerinde Firmware (`0x90`/`0xD0` → `"1.1.6"`), Pil (`0x92` şarj `rawStatus=0x01` + `0xFFC1` unsolicited push; `0xD2` deşarj `rawStatus=0x00` %83), Polling (`0xAB`/`0xEB` → 4000/1000 Hz) ve 8×5 B Tuş Haritası (`0xAA`/`0xEA`) canlı doğrulandı. **Karar 3/8 Seçenek A (Kilitlendi):** IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti. Deneysel salt-okunur DPI okuma yoklaması (`A3-04b`: `0xAD`/`0xED`), kontrollü yazma testleri (`A3-05..07`) ve GG kara-kutu analizi **Dalga 1 başlangıcına** planlandı |
| **Must** | **Apex Pro TKL Gen 3 (`0x1644`/`0x1646`, ISO UK)** WebHID doğrulaması | **`AP-01..03` Salt-Okunur PASS:** `0x1644` üzerinde `BC=01` + `D2` (`d2 05 ...`), **uykuda/kapalı `BC=00` & `D2 → 40 0f` Gen 3 NACK**, `AP-02` PASS (`"Default 1"`, Schema 19, IEEE CRC-32 `0xD62CC281`, SHA-256 `aa27dd8f...`, `storage.persist=Korumalı`) ve **`AP-03` ISO UK 100-Tuş Matrisi %100 DOĞRULANDI** (`idx0=0x35 Grave/~`, `idx27=0x31 ANSI \`, **`idx40=0x32 Non-US #~` [ofset `248`]**, `idx41=0x28 Enter`, **`idx43=0x64 Non-US \|` [ofset `263`]`; `idx0..67` 68 analog, `idx68..69` dolgu, `idx70..92` 23 dijital, `idx93..99` medya+OLED). **Karar 1/8 Geçici Tercih: Seçenek C** (`0xFFC0` + `0xFFC1` iki adımlı canlı senkron — kullanıcı nihai kararını daha sonra tekrar değerlendirecek). Kontrollü yazma testleri (`AP-04..06`) **Dalga 1 başlangıcına** planlandı |
| **Should** | Kablolu `0x1646`/`0x1892` eşliği, çift bağlantı ve Nova Pro `COL02` testi | Nova Pro (`0x12E0`) `COL01 0xFFC0` (`ID 0x06`: `0xB0` & `0x20` + 10-bant EQ PASS) ve **`COL02 0xFF00` (`ID 0x07`, 63/63/63 B) Windows Chrome'da temiz açıldı** — **Karar 4/8 Geçici Tercih: Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron; kullanıcı nihai kararını daha sonra tekrar değerlendirecek; Sonar hijack kalıcı yasaklı). Aerox 5 (`0x1852` `SLEEPING 0x40 0xFF`, `ok: true`) ve Arena 9 (`0x1A05` `Baz İstasyonu` rozeti) canlı tekrar doğrulandı; `0x1646` USB-C + çift bağlantı (`W0-05`) Dalga 1 başlangıcına planlandı |

### Dalga 1 — İlk 2 Cihaz MVP (Plan #2 — `Aerox 3 Wireless Gen 2` + `Apex Pro TKL Gen 3 ISO UK`)
| Öncelik | Cihaz / Modül | Kapsam |
| :--- | :--- | :--- |
| **Must** | **Ortak Çekirdek, `packages/ui` & `apps/web`** | TR/EN dil seçici (varsayılan Türkçe), **Karar 1/8 Geçici Tercih: Seçenek C** (`0xFFC0` + `0xFFC1` iki adımlı canlı senkron — açık gözden geçirme notuyla), otomatik yeniden bağlanma (`getDevices`), `LogicalDevice` tek kart + manuel `[USB-C / 2.4 GHz]` geçiş anahtarı (Karar 2/8), `ChannelGate`, aile bazlı `SafetyFirewall`, `GG çalışıyor` çakışma uyarısı, Safari/Firefox sade uyarı ekranı (Demo yok), versiyonlu IndexedDB + kalıcı yerel Audit Log, izole Storybook + Playwright/Lighthouse kapısı |
| **Must** | **Aerox 3 Wireless Gen 2** | Pil & bağlantı durumu (`0x1890`/`0x1892` %100 okuma eşliği), **Karar 3/8 Seçenek A (Kilitlendi)** akışlı (IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti) 5 kademeli bağımsız **X/Y DPI + Lift-Off** (100–26.000), ayrık **Kablosuz (4000 Hz'e kadar) / Kablolu (1000 Hz)** Polling Rate, flash kaydetme (`0x11`/`0x51`) *(Dalga 1 başlangıcında `A3-04b` `0xAD`/`0xED`, `A3-05..07` ve GG kara-kutu analizi)* |
| **Must** | **Apex Pro TKL Gen 3 (ISO UK)** | %100 doğrulanmış **ISO UK 100-tuş matrisi** (`AP-03` PASS: `idx40=0x32`, `idx43=0x64`) tabanlı 88 tuşlu interaktif harita, 5 profil slotu (1–5) okuma/aktifleştirme/yedekleme/flash commit, tuş bazlı **Actuation (0.1–4.0 mm)**, tuş bazlı **Rapid Trigger** aç/kapa ve hassasiyet *(Dalga 1 başlangıcında `AP-04..06` kontrollü yazma doğrulaması)* |
| **Should** *(Feature Flag)* | **Dalga 1 Genişleme** | Gen 3 **Protection Mode**, **Rapid Tap (SOCD)** 10 çift, **128×40 OLED `<canvas>` editörü** (geçici `0x4A`/`0x0A` + arka plan geri yükleme `0x4B`/`0x0B`), **Per-Key RGB** (`0x61`/`0x21` + `0x62`/`0x22` kapısı), Aerox 3 Gen 2 **6+2 buton atama (`0x2A`)** ve **3 bölge RGB (`0x21`/`0x23`)** |
| **Won't** *(Dalga 1'de yok)* | Kapsam Dışı | Dosya içe/dışa aktarma, bulut senkronu (BYOS), Demo Modu, Dalga 2/3 cihazları, firmware güncelleme, makro derleyici, Linux/macOS fiziksel testi |

### Dalga 2 — Masaüstündeki Diğer 2 Ana Cihaz (`Aerox 5 Wireless` + `Arctis Nova Pro Wireless`)
| Öncelik | Cihaz | Kapsam |
| :--- | :--- | :--- |
| **Must** | **Aerox 5 Wireless (`0x1852`/`0x1854`)** | Pil + şarj bayrağı (`0x92`/`0xD2`, `0x40 0xFF` uyku NACK canlı doğrulandı), **Karar 3/8 Seçenek A** (IndexedDB Gölge Durum + tek seferlik eşitleme onayı + *"Yerel kayıt"* rozeti; GG kara-kutu analizi Dalga 1 başlangıcında) 5 kademeli TrueMove Air CPI (`0x2D`/`0x6D`, 100–18.000), Polling (`0x2B`/`0x6B`), 3 bölge RGB + reactive/rainbow + başlangıç modu, uyku/karartma süresi (`0x29`/`0x23`), 9+2 buton (yan rocker dahil, `0x2A`), flash kaydetme (`0x11 0x00`) |
| **Must** | **Arctis Nova Pro Wireless (`0x12E0`)** | `ReportID 0x06` taşıma (`0xFFC0`), Page Visibility uyumlu `0x06 0xB0` **çift pil** + güç durumu sorgusu ve **Karar 4/8 Geçici Tercih: Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron; *kullanıcı nihai kararını daha sonra tekrar değerlendirecek — açık gözden geçirme notu*), **Sidetone (`0x39`)**, **ANC (`0xBD`) / Transparency (`0xB9`)**, **10-bant Özel EQ (`0x33`) + ön ayarlar (`0x2E`)**, **Otomatik Kapanma (`0xC1`)**, **Mikrofon Ses (`0x37`) & LED (`0xBF`)**, **Gain (`0x27`)**; Sonar kilidi (`0x8D 0x01`/`0x49 0x01`) kalıcı yasaklı olduğu için yerel DAC tekerleği korunur |
| **Should** | **Nova Pro Genişleme** | Baz istasyonu **128×64 OLED** görsel gönderimi (`ggoled` protokol referansıyla clean-room) |

### Dalga 3 — Linux Doğrulama + Gelecek Cihazlar + GG Ötesi Özellikler
| Öncelik | Alan | Kapsam |
| :--- | :--- | :--- |
| **Must** | **Linux & macOS Chromium Doğrulama** | Native Linux Chrome (`.deb`/`.rpm`), `99-steelseries-webgg.rules` (`TAG+="uaccess"`), `hid-steelseries` paralel çalışma testi ve macOS Chromium doğrulaması |
| **Should** | **Arena 9 (`0x1A05`/`0x1A02`) & QcK Prism (`0x150D`)** | QcK Prism 2 bölgeli RGB kontrolü; Arena 9 `0x06` HID protokol keşfi + temel kontroller |
| **Could** | **GG Ötesi Platform & BYOS Senkron Kararı** | Dosya içe/dışa aktarma & BYOS senkron (`06-BYOS-STORAGE-RESEARCH.md`), `packages/effects` Web Worker 60 FPS çoklu cihaz senkron RGB motoru, WebAudio ses-reaktif mod, OLED GIF/widget stüdyosu, görsel profil diff, pil sağlık grafiği, opsiyonel yerel köprü (`BridgeTransport`) |

---

## 3. SDLC Teslimat Akışı ve Kalite Kapıları (Definition of Done)

Kurumsal web uygulaması geliştirme SDLC standartları tek kişilik + AI destekli geliştirme ritmine uyarlanmıştır:

1. **Faz Akışı & Dallanma:** Trunk-Based Git (`main` + kısa ömürlü dallar + Feature Flags), Keşif (Faz 0) → Tasarım & Evrak Onayı → Plan #1 (Faz 0) → TDD Uygulama → Canlı Windows Doğrulama → Plan #2 (Dalga 1). Her döngüde ~%15–20 teknik borç ve bakım payı gözetilir.
2. **Ortam İzolasyonu:**
   - **Development:** Yerel `pnpm dev:lab` (sabit `http://localhost:5173`, WebHID Secure Context, OWASP başlıkları — dev HTTP'de HSTS hariç).
   - **Lab / Verification:** `apps/lab` üzerinde gerçek donanım + `MockTransport` sözleşme testleri + birleşik `pnpm verify` kapısı.
   - **Production (İleride):** Statik PWA derlemesi (`pnpm build` / `vite build`), HTTPS + tam OWASP `_headers` (`style-src 'self'` ve `HSTS` dahil), deneysel özellikler Feature Flag arkasında.
3. **Definition of Done (DoD — Karar 8/8 Aşamalı B Paketi, 6 Zorunlu Kapı & 8/8 Kalite Kapısı):** *(Faz 0 Plan #1 kapanışı 2026-12-10 itibarıyla TAMAMLANDI: 8/8 kalite kapısı ve Faz 0 salt-okunur Windows Chrome donanım doğrulamaları yeşil; `feat/phase0-foundation` → `main` birleştirmeye ve **Plan #2 Kapsamlı UI/UX & Tasarım Sistemi** mülakatına hazır.)*
   - [x] `pnpm typecheck` (`tsc --noEmit`) sıfır hata.
   - [x] `pnpm lint` (`biome check .`) sıfır hata.
   - [x] `pnpm test` (`vitest` birim + `MockTransport` sözleşme + `axe-core` erişilebilirlik + IndexedDB yedek geri yükleme tatbikatı) yeşil.
   - [x] `pnpm security:licenses`, `pnpm security:audit`, `pnpm security:secrets`, `pnpm security:sbom` (ve birleşik `pnpm verify`: `typecheck`, `lint`, `test`, `build`, `security:licenses`, `security:secrets`) + AI paket doğrulama kontrolü temiz. *(SPDX politikası: prod çalışma zamanı `--prod` sıkı 5 token `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`; değiştirilmemiş dev/test araçları `--dev` ör. `axe-core` `MPL-2.0`, `MIT-0`, `0BSD`, `CC0-1.0` prod'a girmeden izinli; `UNLICENSED` yalnızca dahili `@webgg/*` workspace paketleri için; `GPL/AGPL/LGPL/SSPL/EUPL` kesin yasak.)*
   - [x] OWASP HTTP güvenlik başlıkları (`config/security-headers.mjs` + `apps/lab/public/_headers`) tanımlı: prod'da `CSP` (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`), prod-only `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (dev `localhost:5173`'te gönderilmez), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: hid=(self), usb=(), camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` *(dev Vite HMR için `script-src`/`style-src 'unsafe-inline'` ve `connect-src ws: wss:` yalnızca `isDev: true` modunda)*.
   - [x] Faz 0 salt-okunur Windows Chrome donanım doğrulama günlüğü eksiksiz doldurulmuş ([05-PHASE0-WINDOWS-VERIFICATION-PLAN.md](./05-PHASE0-WINDOWS-VERIFICATION-PLAN.md): `W0-01..03`, `A3-01..04` %100 okuma eşliği, `AP-01..03` ISO UK 100-tuş %100 + uyku NACK, Faz 0-B envanteri). *(Kontrollü yazmalar `A3-05..07`, `AP-04..06` ve `A3-04b` Dalga 1 başlangıcına; izole Storybook + Playwright + Lighthouse kapısı Plan #2'ye; Linux/macOS Chromium doğrulaması Dalga 3'e planlıdır.)*
4. **Hata ve Olay Yönetimi (Blameless Post-Mortem & Runbook):** Donanımda beklenmeyen NACK, zaman aşımı veya profil uyuşmazlığı görüldüğünde [07-HARDWARE-RECOVERY-RUNBOOK.md](./07-HARDWARE-RECOVERY-RUNBOOK.md) şablonuyla ham paket günlüğü + kök neden + kalıcı regresyon testi eklenmeden konu kapatılmaz.
