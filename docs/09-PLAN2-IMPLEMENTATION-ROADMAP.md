# 09 — Plan #2 Uygulama Yol Haritası (`packages/drivers`, `packages/effects`, `packages/ui`, `apps/web`)

**Ön Koşul:** Faz 0 tamamlandı (`main` dalında `184744e` itibarıyla 8/8 kalite kapısı yeşil).  
**Temel Spesifikasyonlar:** [08-UI-UX-DESIGN-SYSTEM.md](./08-UI-UX-DESIGN-SYSTEM.md), [03-PROTOCOL-BYTE-SPEC.md](./03-PROTOCOL-BYTE-SPEC.md), [04-THREAT-MODEL-AND-TRANSPORT-SPEC.md](./04-THREAT-MODEL-AND-TRANSPORT-SPEC.md)

---

## Faz 1A — Dalga 1 Başlangıcı: Ertelenmiş Kontrollü Donanım Testleri

Kod yazımına başlamadan hemen önce Windows Chrome üzerinde Faz 0'dan devredilen son canlı donanım kontrolleri tamamlanır:
1. **`A3-04b` + SteelSeries GG Kara-Kutu Analizi (`Aerox 3 Gen 2` `0x1890`/`0x1892`):**
   - `0xAD` (kablolu) / `0xED` (kablosuz) salt-okunur DPI okuma yoklaması *(canlı fiziksel müdahale son adıma ayrılmıştır)*.
   - **GG Kara-Kutu Bulgusu (Salt-Okunur Doğrulandı):** `C:\ProgramData\SteelSeries\GG\apps\engine\db\database.db` (`devices` id `366` / `237` + `configurations.settings`) üzerinde resmi GG'nin `batch_xy_resolution` / `batch_resolution`, `button_mappings`, `lighting_settings`, `polling_rate` ayarlarını kendi yerel SQLite gölge deposunda saklayıp cihaza uyguladığı doğrulandı (`Karar 3/8 Seçenek A` güvenliğini teyit eder).
2. **`A3-05..07` Kontrollü Yazma Doğrulaması (`Aerox 3 Gen 2`):**
   - Yalnızca geri alınabilir 1 kademe CPI / polling / RGB test paketi ve canlı geri okuma/davranış doğrulaması.
3. **`AP-04..06` Kontrollü Yazma Doğrulaması (`Apex Pro TKL Gen 3` `0x1644`/`0x1646`):**
   - Slot 2 yedeği alındıktan sonra tek tuş (`W`) geçici RAM Actuation (`0x6F`/`0x2F`), geçici OLED test (`0x4A/0x0A`) ve `0x4B/0x0B` geri yükleme testi + `0x1646` USB-C kablo çift bağlantı (`W0-05`) parity kontrolü.

---

## Faz 1B — `packages/drivers` (Capability Tabanlı Temiz-Oda Sürücüler)

- **Ortak Sözleşme (`DeviceDriver`):** `HasBattery`, `HasXyDpi`, `HasPollingRate`, `HasPerKeyAnalog`, `HasRapidTrigger`, `HasOledDisplay`, `HasAudioControls`, `HasSleepQueue`.
- **Dalga 1 Sürücüleri:**
  - `Aerox3Gen2Driver` (`0x1890`/`0x1892`): Dinamik `512 B` feature / `64 B` output hizalaması, `0x92/0xD2` pil + `0xFFC1` unsolicited push, `0xAB/0xEB` ayrık polling, IndexedDB Gölge Durum entegrasyonu, `40 FF` uyku NACK kuyruğu.
  - `ApexProGen3Driver` (`0x1644`/`0x1646`): `AP-03` ISO UK 100-tuş JSON haritası (`idx40=0x32`, `idx43=0x64`), Schema 19 okuma/checksum doğrulama (`0x83`), RAM önizleme (`0x6F`/`0x2F` Actuation, `0x76`/`0x36` & `0x77`/`0x37` Rapid Trigger), slot commit (`0x42`/`0x43` + `0xE6` ve `0x02`/`0x03` + `0xE6` / kablolu `0xA6` + tam 12.288 B readback), `BC=0x00 / 40 0F` uyku kuyruğu, geçici OLED yazma/geri yükleme (`0x4A`/`0x0A` -> `0x4B`/`0x0B`).
- **Dalga 2 Sürücüleri (Temel mimari kurulumunun ardından):**
  - `Aerox5Driver` (`0x1852`/`0x1854`): `0x40` wireless bayrağı + 9+2 buton haritası.
  - `NovaProDriver` (`0x12E0`): `COL01 0x06` + `COL02 0x07` (`Karar 4/8 Geçici Seçenek B`), `0xB0` çift pil, `0x33` 10-bant EQ, `0x39` Sidetone, `0xBD/0xB9` ANC/Şeffaf. *`0x8D 0x01` / `0x49 0x01` Sonar komutları `SafetyFirewall` içinde kalıcı yasaklı kalır.*
- **Birim Testleri:** Her sürücü için `MockTransport` tabanlı %100 deterministik paket & sınır değeri sözleşme testleri (`Vitest`).

---

## Faz 1C — `packages/effects` (Web Worker + OLED Canvas Motoru)

- **React VDOM İzolasyonu (ADR-004):** Yüksek frekanslı `requestAnimationFrame` / Worker zamanlayıcıları React state'ini tetiklemez; WebHID yazma hızı `ChannelGate` üzerinden donanım tamponuna göre hız sınırlanır (throttling).
- **OLED 128×40 İşleyici:** HTML5 `<canvas>` -> 1-bit eşikleme & Floyd-Steinberg dithering -> **5 dikey sayfa × 128 B LSB-first** `640 B` bitmap kodlayıcı (`byteIndex = (y >> 3) * 128 + x`, `bitMask = 1 << (y & 7)`).

---

## Faz 1D — `packages/ui` & Storybook Vitrini (Saf Stil B)

- **Kurulum:** `packages/ui` altında React 19 + Tailwind CSS v4 + erişilebilir primitifler (`devDependencies` içinde `Storybook`, `@storybook/addon-a11y`). Prod lisans denetimi (`pnpm security:licenses`) `MIT`/`Apache-2.0`/`BSD-2-Clause`/`BSD-3-Clause`/`ISC` kuralını katı biçimde sürdürür.
- **Bileşen Katmanları:** [08-UI-UX-DESIGN-SYSTEM.md](./08-UI-UX-DESIGN-SYSTEM.md) Bölüm 6'daki `tokens/`, `primitives/`, `hardware/` (`IsoUkKeycapMatrix`, `RangeActuationControl`, `FiveStageDpiGrid`, `TenBandEqSliders`, `DualBatteryGauge`) ve `chrome/` katmanları.
- **Karşılaştırmalı İnceleme Story'leri:** Kullanıcının sonradan tekrar değerlendirmek istediği **Tasarım 5/8 (`A vs B vs C`)** ve **Tasarım 6/8 (`T1 vs T2 vs T3`)** varyantları Storybook'ta etkileşimli args ile sunulur.

---

## Faz 1E — `apps/web` (Ana Kullanıcı Uygulaması + PWA)

- **Yönlendirme & Kabuk:** `Onboarding C` + Chromium Guard (Demo Modu yok) -> `Kabuk B` Bento cihaz kartları + %100 genişlik Odak Modu + `LogicalDevice` tek kart (`[USB-C / 2.4 GHz]` geçişi).
- **Kalıcılık & Güvenlik:** `IndexedDB` (`WebGGLocalStore`), `navigator.storage.persist()`, TR/EN sözlük (`varsayılan TR`), OWASP başlıkları parity (`apps/web/public/_headers` + `config/security-headers.mjs`), `vite-plugin-pwa` offline/statik önbellekleme.
- **GG Ötesi Özellikler (`Tasarım 8/8` Çekirdek Üçlü):** JSON Profil Dışa/İçe Aktarma öncesi **Görsel Diff**, **Zaman Çizelgesi Undo + 1000 Kayıt Audit Çekmecesi**, **Canlı Pil %15 Uyarısı + Uyku/NACK Kuyruğu**.

---

## Faz 1F — Doğrulama ve Yayın Kapıları (Definition of Done)

Her Dalga sonunda aşağıdaki kapıların tamamı önbelleksiz (`--force` / temiz çalışma) yeşil olmak zorundadır:
1. `pnpm typecheck` & `pnpm lint` (Biome 0 hata)
2. `pnpm test` (`Vitest` + `MockTransport` + `axe-core` WCAG AA erişilebilirlik)
3. `pnpm build` (`apps/lab` + `apps/web` + Storybook statik derleme)
4. `pnpm security:licenses`, `pnpm security:audit`, `pnpm security:secrets`, `pnpm security:sbom`
5. **Playwright E2E + Klavye Gezinme Testi:** Chromium içinde Onboarding Guard, Bento -> Odak Modu geçişi, Mock cihazla RAM -> Flash akışı, Fare ilk onay modalı ve JSON Diff önizlemesi.
6. **Lighthouse Denetimi (`apps/web`):** Performance & Accessibility `>= 90` (Reduced Motion ve Dark/Light kontrast doğrulamalı).
