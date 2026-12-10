# webGG

**webGG**, SteelSeries donanımlarını ana işletim sistemine arka plan servisi veya sürücü kurmadan doğrudan Chromium tabanlı tarayıcılar (Chrome, Edge, Brave, Opera; öncelikli test Google Chrome) üzerinden **WebHID API** ile yönetmek için geliştirilen, sıfır sunuculu (statik + PWA) donanım kontrol platformudur.

- **Durum (2026-12-10 — Faz 0 Kapanışı):** `Plan #1` (Faz 0 temel altyapı + `apps/lab` tanı tezgahı), **Faz 0 salt-okunur Windows Chrome donanım doğrulamaları** (Aerox 3 Wireless Gen 2 `0x1890`/`0x1892` %100 kablolu+kablosuz okuma eşliği, Apex Pro TKL Gen 3 ISO UK 100-tuş matrisi %100 doğrulaması + uyku NACK, Aerox 5 / Nova Pro / Arena 9 / QcK Prism doğrulamaları) ve **8/8 kalite kapısı** tamamlandı. `feat/phase0-foundation` dalı `main` birleştirmesine ve **Plan #2 Kapsamlı UI/UX & Tasarım Sistemi** mülakatına hazır _(kontrollü yazma testleri `A3-05..07`, `AP-04..06` ve deneysel salt-okunur `A3-04b` DPI okuma yoklaması Dalga 1 başlangıcına planlandı)_.
- **Faz 0 Kayıtlı Mimari Kararlar (Özet):**
  - **Karar 1/8 (`0xFFC0` vs `0xFFC1`):** Geçici Tercih **Seçenek C** (`0xFFC0` + `0xFFC1` iki adımlı canlı senkron — kullanıcı nihai kararını daha sonra tekrar değerlendirecek).
  - **Karar 3/8 (Yazma-Yalnız Fare UX):** **Seçenek A (Kilitlendi)** — IndexedDB Gölge Durum + ilk yazmada tek seferlik eşitleme onayı + _"Yerel kayıt"_ rozeti _(ek araştırma: Dalga 1 başında `A3-04b` `0xAD`/`0xED` DPI okuma yoklaması ve GG kara-kutu analizi)_.
  - **Karar 4/8 (Nova Pro `COL01` vs `COL02`):** Geçici Tercih **Seçenek B** (`COL01 0x06` + `COL02 0xFF00 / 0x07` iki adımlı canlı senkron — kullanıcı nihai kararını daha sonra tekrar değerlendirecek; Sonar hijack `0x8D 0x01`/`0x49 0x01` kalıcı yasaklı).
- **Lisans & Fikri Mülkiyet:** Kapalı Lisans (**All Rights Reserved / Proprietary**), `"private": true`, %100 **Clean-Room** geliştirme. `references/` dizini `.gitignore` ile sürüm kontrolü dışında tutulur; yalnızca protokol gerçeklerini doğrulamak için salt-okunur incelenir, hiçbir kaynak kod kopyalanmaz.
- **Arayüz Dili & Veri Politikası:** Varsayılan **Türkçe** olmak üzere TR + EN çift dilli (`packages/core/src/i18n/messages.ts`). İlk aşamada veriler **%100 yerel** (`IndexedDB` + `navigator.storage.persist()` + 1000 kayıtlık yerel Audit Log) tutulur; sıfır sunucu, sıfır çerez, sıfır telemetri, ilk aşamada dosya içe/dışa aktarma ve bulut senkronu yoktur.

---

## Hedef Cihaz Yol Haritası (`VID = 0x1038`)

| Dalga  | Cihaz                                    | PID (Bağlantı Modu)                          | Kontrol Kanalı (`0xFFC0`)                                                 |
| :----: | :--------------------------------------- | :------------------------------------------- | :------------------------------------------------------------------------ |
| **1**  | **Aerox 3 Wireless Gen 2**               | `0x1890` (2.4 GHz) / `0x1892` (USB-C)        | `ReportID 0x00` · 64 / 64 / 512 B (+ `0xFFC1` 64 B)                       |
| **1**  | **Apex Pro TKL Wireless Gen 3 (ISO UK)** | `0x1644` (2.4 GHz) / `0x1646` (USB-C)        | `ReportID 0x00` · 64 / 64 / **641 B** (+ `0xFFC1` 64 B)                   |
| **2**  | **Aerox 5 Wireless**                     | `0x1852` (2.4 GHz) / `0x1854` (USB-C)        | `ReportID 0x00` · 64 / 64 / 512 B (+ `0xFFC1` 64 B)                       |
| **2**  | **Arctis Nova Pro Wireless (PC/PS)**     | `0x12E0` (USB Baz İstasyonu)                 | `ReportID 0x06` · 63 / 63 / 1023 B (+ `COL02 0xFF00` / `0x07` 63/63/63 B) |
| **3+** | **SteelSeries Arena 9**                  | `0x1A05` (USB Baz Hoparlör) / `0x1A02` (USB) | `ReportID 0x06` · 63 / 63 / 520 B (+ `COL02 0xFF00` / `0x07` 63/63/yok)   |
| **3+** | **SteelSeries QcK Prism Cloth XL**       | `0x150D` (USB Kablo)                         | `ReportID 0x00` · 64 / 64 / 524 B                                         |

---

## Monorepo Yapısı

```text
webGG/
├── apps/
│   ├── lab/                   # (@webgg/lab) Faz 0 WebHID keşif, canlı paket konsolu, test tezgahı ve çevrimdışı Schema 19 inceleyici
│   └── web/                   # (Plan #2 — Dalga 1+) Ana kullanıcı uygulaması (React 19 + PWA + Playwright)
├── packages/
│   ├── transport/             # (@webgg/transport) ITransport, WebHidTransport, MockTransport, dinamik descriptor çözücü (0xFFC0 / 0xFFC1 / 0xFF00)
│   ├── core/                  # (@webgg/core) DEVICE_CATALOG, LogicalDeviceManager, ChannelGate, PacketDemuxer, SafetyFirewall, Schema 19/CRC-32, Aerox 3 codec'leri, WebGGLocalStore, Feature Flags, TR/EN messages.ts
│   ├── drivers/               # (Plan #2 — Dalga 1+) Clean-room cihaz aile sürücüleri + ISO UK düzen şemaları
│   ├── effects/               # (Plan #2 — Dalga 1+) Web Worker 60 FPS RGB & OLED motoru
│   └── ui/                    # (Plan #2 — Dalga 1+) Radix/Base UI bileşenleri + izole Storybook
├── config/
│   └── security-headers.mjs   # Paylaşılan OWASP HTTP güvenlik başlıkları (Vite dev/preview + _headers)
├── scripts/
│   ├── check-licenses.mjs     # SPDX boolean lisans SCA kapısı (5 izinli prod token + unmodified dev araçları)
│   └── check-secrets.mjs      # Git-izlenen dosyalarda gizli anahtar taraması
└── docs/                      # Mimari, protokol, güvenlik, doğrulama ve kurtarma dokümantasyonu
```

---

## Windows Chrome Ön Koşulu (WebHID Testleri İçin Zorunlu)

Windows üzerinde `0xFFC0` ucunda paket yarışı oluşmaması için test öncesinde tüm SteelSeries GG süreçlerinin kapalı olması gerekir:

```powershell
Get-Process SteelSeries* -ErrorAction SilentlyContinue
```

Komut boş dönmelidir (`SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe`, `SteelSeriesGGClient.exe` çalışmamalıdır). Tanılama sırasında Google Chrome üzerinde ayrı bir sekmede `chrome://device-log` (yalnızca **HID** filtresi) açık tutulması önerilir.

---

## Geliştirme ve Doğrulama Komutları

**Gereksinimler:** Node.js `>=22.12.0` ve `pnpm@12.23.0` (`>=12.0.0`).

| Komut                    | Açıklama                                                                                                          |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `pnpm dev:lab`           | `apps/lab` geliştirme sunucusunu sabit `http://localhost:5173` adresinde başlatır (WebHID Secure Context)         |
| `pnpm verify`            | Tam kalite ve güvenlik kapısı: `typecheck && lint && test && build && security:licenses && security:secrets`      |
| `pnpm typecheck`         | Tüm workspace paketlerinde `tsc --noEmit` tip kontrolü                                                            |
| `pnpm lint`              | `biome check .` statik analiz ve biçim kontrolü                                                                   |
| `pnpm format`            | `biome format --write .` otomatik biçimlendirme                                                                   |
| `pnpm test`              | `vitest` birim, `MockTransport` sözleşme, `axe-core` erişilebilirlik ve IndexedDB geri yükleme testleri           |
| `pnpm build`             | `turbo run build` ile tüm paket ve `apps/lab` üretim derlemesi                                                    |
| `pnpm security:licenses` | Prod (`--prod`: `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`) ve dev (`--dev`) SPDX lisans denetimi |
| `pnpm security:audit`    | `pnpm audit --audit-level=high` bağımlılık zafiyet taraması                                                       |
| `pnpm security:secrets`  | Sürüm kontrollü dosyalarda sızmış anahtar/token taraması                                                          |
| `pnpm security:sbom`     | Lockfile tabanlı CycloneDX SBOM üretimi (`sbom.cdx.json`)                                                         |

---

## Teknik Dokümantasyon

1. [Master Tasarım Dokümanı](docs/superpowers/specs/2026-12-09-webgg-design.md) — Amaç, kapsam, teknoloji yığını, monorepo sınırları, taşıma modeli ve güvenlik ilkeleri.
2. [01 — PRD ve Teslimat Yol Haritası](docs/01-PRD-AND-ROADMAP.md) — Ürün gereksinimleri, MoSCoW dalga planı ve Definition of Done kapıları.
3. [02 — Mimari Karar Kayıtları (ADR)](docs/02-ADR-DECISIONS.md) — ADR-001 .. ADR-009 teknik ve hukuki karar kayıtları.
4. [03 — Protokol ve İkili Bayt Spesifikasyonu](docs/03-PROTOCOL-BYTE-SPEC.md) — 6 cihaz için doğrulanmış HID kanalları, opcode tabloları ve Schema 19 bellek haritası.
5. [04 — Tehdit Modeli ve Taşıma Spesifikasyonu](docs/04-THREAT-MODEL-AND-TRANSPORT-SPEC.md) — STRIDE tehdit modeli, `SafetyFirewall`, `ChannelGate`, `PacketDemuxer` ve çapraz platform Chromium kuralları.
6. [05 — Faz 0 Donanım Doğrulama Planı](docs/05-PHASE0-WINDOWS-VERIFICATION-PLAN.md) — Windows Chrome canlı donanım kanıt tablosu ve Linux/macOS parity planı.
7. [06 — BYOS ve Tarayıcı Depolama Araştırması](docs/06-BYOS-STORAGE-RESEARCH.md) — `IndexedDB`, `storage.persist()` ve gelecekteki sıfır-sunuculu senkron seçenekleri.
8. [07 — Donanım Kurtarma ve Operasyon Runbook'u](docs/07-HARDWARE-RECOVERY-RUNBOOK.md) — Yarım kalan flash, GG çakışması, RAM dönüşü, Linux `udev` ve Blameless Post-Mortem şablonu.
