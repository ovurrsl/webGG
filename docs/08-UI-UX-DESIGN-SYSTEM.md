# 08 — Plan #2 UI/UX ve Tasarım Sistemi Spesifikasyonu

**Durum:** Plan #2 Tasarım Mülakatı Tamamlandı (`Tasarım 1/8` – `8/8`)  
**Hedef Paketler:** `packages/ui`, `apps/web`, `packages/effects`  
**Temel İlke:** Sıfır arka plan servisi, %100 tarayıcı içi (`WebHID` + `IndexedDB`), **Saf Stil B (Dual-Glow Glassmorphism)** ana ve tek aktif vitrin, Dark + Light WCAG AA paritesi.

---

## 1. Onaylı Tasarım Kararları Özeti (`1/8` – `8/8`)

| Adım | Konu | Kilitlenen / Geçici Seçim | Durum |
| :--- | :--- | :--- | :--- |
| **Tasarım 1/8** | Görsel Kimlik & Tema | **Master Sentez (`A+B+C+D`)**: Sol Studio yapısı, **Zorunlu Dual-Glow Glassmorphism (`Saf Stil B`)**, Koyu/Açık tema paritesi, 6 vurgu rengi, üst ince canlı telemetri çubuğu, temiz tipografik boşluklar | **Kilitli** |
| **Tasarım 2/8** | Uygulama Kabuğu & Gezinme | **Kabuk B**: Tam ekran **Bento Genel Bakış** açılışı → cihaza tıklayınca sıfır kenar çubuklu %100 genişlik **Odak Modu** (`← Tüm Cihazlar`, üst canlı telemetri şeridi, satır içi `[USB-C / 2.4 GHz]` geçişi, Audit/Yedek çekmecesi). *Kabuk A/C isteğe bağlı düzen notu olarak saklandı.* | **Kilitli** |
| **Tasarım 3/8** | Onboarding & Tarayıcı Koruması | **Onboarding C**: Ultra-Minimal Dual-Glow Hero giriş ekranı, desteklenen cihaz etiketleri, birincil `[Cihaz Bağla]` + `[İzinli Cihazları Tara]` düğmeleri, 2 adımlı Chrome seçici ipucu, açılır/kapanır Windows GG / Linux udev yardım akordiyonu. Safari/Firefox için sade uyarı ekranı (Demo Modu yok). | **Kilitli** |
| **Tasarım 4/8** | Donanım Görselleştirme Motoru | **Yalnızca Saf Stil B** (vektörel/etkileşimli donanım haritası + standart kontroller). *Dot-Matrix & ASCII Hibrit (Motor 1/2/3) şimdilik aktif kapsamdan çıkarılarak Bölüm 8 Backlog notlarına taşındı.* | **Kilitli** *(Güncellendi)* |
| **Tasarım 5/8** | Kontrol Ergonomisi, RAM vs Flash & Fare UX | **Önerilen Yaklaşım A**: Üst yapışkan amber **RAM Önizleme -> Flash Kayıt** şeridi (`[Geri Al]` / `[Flash'a Yaz]`), hazır çoklu tuş grupları (`WASD`, `QWER+ASDF`, `Tümü`), write-only farelerde **tek seferlik onay modalı + `"Yerel kayıt"` rozeti**. | **Geçici Tercih** *(Storybook'ta B/C ile tekrar incelenecek)* |
| **Tasarım 6/8** | Tipografi, Tokenlar, Hareket & WCAG AA | **Önerilen T1 + Akıcı `180ms` + WCAG AA**: Sistem Sans gövde + `ui-monospace tabular-nums` sayısal/hex telemetri, min `12px`, semantik durum tokenları, `:focus-visible` odak halkası, `prefers-reduced-motion: reduce` desteği. | **Geçici Tercih** *(Storybook'ta T2/T3 ile tekrar incelenecek)* |
| **Tasarım 7/8** | Bileşen Kutusu (`packages/ui`) & Storybook | **Strateji A**: Atomik ortak bileşen kütüphanesi + **izole Storybook vitrini**. Aktif üretim yüzü yalnızca **Saf Stil B**; ertelenen Dot+ASCII ve alternatif Tasarım 5/6 varyantları Storybook'ta karşılaştırmalı story olarak tutulabilir. | **Kilitli** |
| **Tasarım 8/8** | GG'de Olmayan Özgün Özellikler | **Çekirdek Üçlü İlk Sürümde**: (1) JSON Yedek & Görsel Diff, (2) Zaman Çizelgesi Undo & `1000` kayıtlık Audit Çekmecesi, (3) Akıllı Pil Eşiği Uyarısı & Uyku/NACK Kuyruğu. *(4. Çapraz-Cihaz Preset Stüdyosu sonraki dalgaya planlandı.)* | **Kilitli** |

---

## 2. Görsel Kimlik ve Tema Sistemi (Saf Stil B)

- **Arka Plan Atmosferi:** İki noktalı radyal ışık halesi (`Dual Radial Ambient Glow`):
  - Sol üst: seçili vurgu rengi (`opacity ~0.14–0.18` Koyu / `~0.08–0.11` Açık)
  - Sağ alt: tamamlayıcı soğuk ton (`Cyan` / `Amber`)
- **Yüzey Hiyerarşisi (Glassmorphism):**
  - Kartlar `backdrop-filter: blur(14px)` + yarı saydam yüzey (`rgba(17, 22, 32, 0.72)` Koyu; `rgba(255, 255, 255, 0.80)` Açık) ve `1px` saç kılı kenarlık kullanır.
  - Performans ve kontrast güvenliği için `Modern Web Guidance` ilkeleri uyarınca açık/koyu mod izole edilir (`color-scheme: light dark`, bileşen önizleme kaplarında explicit `color-scheme: only dark | only light`).
- **6 Kilitli Vurgu Rengi (Dark -> Light AA Kontrast Eşleşmeli):**
  - **Amber:** `#FF6B2B` (Dark) / `#C2410C` (Light)
  - **Cyan:** `#22D3EE` (Dark) / `#0E7490` (Light)
  - **Fosfor:** `#34D399` (Dark) / `#047857` (Light)
  - **Kızıl:** `#FB7185` (Dark) / `#BE123C` (Light)
  - **Menekşe:** `#A78BFA` (Dark) / `#6D28D9` (Light)
  - **Buz:** `#60A5FA` (Dark) / `#1D4ED8` (Light)

---

## 3. Uygulama Kabuğu (Kabuk B) ve Onboarding Akışı (Onboarding C)

### 3.1 Açılış (Onboarding C + Chromium Koruması)
- **Tarayıcı Koruması:** Uygulama açılışında `"hid" in navigator` kontrolü yapılır. Chromium-dışı tarayıcıda (`Safari`, `Firefox`) kullanıcı dostu Türkçe/İngilizce Chromium uyarı kartı gösterilir; **Demo Modu yoktur**.
- **Bağlı Cihaz Yokken Hero Ekranı:**
  - Çift haleli sade başlık, desteklenen cihaz yongaları (`Apex Pro Gen 3`, `Aerox 3 Gen 2`, `Aerox 5`, `Arctis Nova Pro`).
  - Birincil CTA: **Cihaz Bağla (`requestDevice`)** ve ikincil CTA: **İzinli Cihazları Tara (`getDevices`)**.
  - Chrome HID seçici penceresi için 2 adımlı görsel yönlendirme ipucu (`SteelSeries seç -> Bağlan`).
  - Açılır/kapanır **"Sorun Giderme" akordiyonu:** Windows'ta arka plandaki SteelSeries GG çakışma uyarısı + Linux `99-steelseries-webgg.rules` (`TAG+="uaccess"`) kopyalanabilir kural bloğu.

### 3.2 Çoklu Cihaz Bento & %100 Odak Modu (Kabuk B)
1. **Genel Bakış (Bento Izgarası):** Tanınan mantıksal cihazlar (`LogicalDevice`) tek kartta sergilenir. Aynı cihaz hem USB-C hem 2.4 GHz ile bağlıysa iki ayrı kart değil, tek kartta manuel `[USB-C / 2.4 GHz]` geçiş anahtarı gösterilir (`Karar 2/8 Seçenek B`).
2. **Odak Modu (Tam Genişlik):** Herhangi bir cihaz kartına tıklandığında sol/sağ sabit kenar çubuğu olmadan tam genişlik çalışma alanına geçilir:
   - Üst çubukta `← Tüm Cihazlar`, canlı bağlantı/pil/slot özeti, TR/EN & Koyu/Açık anahtarları ve **Audit & Yedek Çekmecesi** düğmesi yer alır.

---

## 4. Donanım Panelleri ve Kontrol Ergonomisi

- **Apex Pro TKL Wireless Gen 3 (ISO UK):**
  - `AP-03` ile doğrulanmış 100-tuş ISO UK haritası (`idx40=0x32 Non-US #~`, `idx43=0x64 Non-US \|`, büyük ISO Enter `idx41=0x28`).
  - Tuş seçiminde `Shift/tık` çoklu seçimi ve tek tık hazır gruplar (`WASD`, `QWER+ASDF`, `Tümü`).
  - Actuation (`0.1–4.0 mm`) ve Rapid Trigger değişiklikleri önce **Canlı RAM (`0x6F`/`0x2F` Feature + ACK, `0x76`/`0x36` & `0x77`/`0x37`)** olarak yazılır; üst yapışkan şerit kullanıcıya **`[Geri Al]`** ve **`[Slot'a Kalıcı Flash Yaz (çift-alan adı `0x42/0x43+0xE6` & `0x02/0x03+0xE6` veya kablolu `0x02/0x03+0xA6`)]`** sunar (`Tasarım 5/8 Geçici Yaklaşım A`).
  - `128×40` OLED için HTML5 `<canvas>` tabanlı editör (`Wave 1 Should` bayrağı altında; `0x4A/0x0A` ve `0x4B/0x0B`, **5 dikey sayfa × 128 B LSB-first** `640 B` bitmap).
- **Aerox 3 Wireless Gen 2 & Aerox 5 Wireless:**
  - Canlı pil (`0x92/0xD2`, şarj push `0xFFC1`) ve Polling (`4000/1000 Hz`, `0xAB/0xEB`) doğrudan donanımdan okunur.
  - Write-only parametrelerde (CPI, RGB, butonlar) ilk yazmadan önce **tek seferlik eşitleme onay modalı** gösterilir (`Karar 3/8 Seçenek A`); onay sonrası kontrol kartlarında **`"Yerel kayıt"`** rozeti ve `IndexedDB` gölge durum senkronu aktifleşir.
- **Arctis Nova Pro Wireless:**
  - `COL01 0xFFC0 (0x06)` + `COL02 0xFF00 (0x07)` iki adımlı canlı senkron (`Karar 4/8 Geçici Seçenek B`).
  - Çift pil (`0xB0`), `10-bant EQ` (`0x33`), Sidetone (`0x39`), ANC/Şeffaf (`0xBD`/`0xB9`), Auto-Off (`0xC1`), Mikrofon ses/LED. `Sonar hijack (0x8D 0x01 / 0x49 0x01)` UI ve `SafetyFirewall` düzeyinde kalıcı yasaklıdır.

---

## 5. Tipografi, Semantik Tokenlar ve Erişilebilirlik (`Tasarım 6/8`)

| Token / Kural | Koyu Değer | Açık Değer | Kullanım |
| :--- | :--- | :--- | :--- |
| `--status-ok` | `#34D399` | `#047857` | Bağlı, Flash Senkron, `0x90` OK |
| `--status-warn` | `#FBBF24` | `#B45309` | RAM Kaydedilmedi, Uyku NACK Kuyruğu |
| `--status-local` | `#22D3EE` | `#0E7490` | Fare `"Yerel kayıt"` (IndexedDB) |
| `--status-danger` | `#FB7185` | `#BE123C` | DFU / Sonar Yasaklı İşlem, Hata |
| Tipografi & Sayı | Sistem Sans (`Inter`/OS) + `ui-monospace` | Sistem Sans + `ui-monospace` | Tüm mm, Hz, %, Hex/CRC veriler `tabular-nums`; min `12px` |
| Hareket & Odak | `180ms` (`cubic-bezier(0.2, 0.8, 0.2, 1)`) | `180ms` | `prefers-reduced-motion: reduce` iken `0ms`; `:focus-visible` Cyan `2px` |

---

## 6. Bileşen Mimarisi (`packages/ui`) ve Kalite Araçları (`Tasarım 7/8`)

- **Katmanlı Atom -> Cihaz Paneli Yapısı (Strateji A):**
  1. `tokens/` — CSS custom properties + Tailwind v4 tema eşlemesi (Dark/Light + 6 Accent)
  2. `primitives/` — `GlassCard`, `TelemetryBadge`, `ActionPill`, `RamDirtyBanner`, `ModalDialog`, `ConfirmGate`
  3. `hardware/` — `IsoUkKeycapMatrix`, `RangeActuationControl`, `FiveStageDpiGrid`, `TenBandEqSliders`, `DualBatteryGauge`, `OledCanvasPad`
  4. `chrome/` — `OnboardingHero`, `BentoDeviceGrid`, `DeviceFocusHeader`, `AuditDiffDrawer`
- **Storybook (Yalnızca `devDependencies`):** Donanım olmadan hem kilitli `Saf Stil B` bileşenlerini hem de kullanıcının sonradan tekrar gözden geçirmek istediği **Tasarım 5/8 (`A vs B vs C`)** ve **Tasarım 6/8 (`T1 vs T2 vs T3`)** alternatiflerini tek ekranda yan yana karşılaştırma olanağı sağlar.

---

## 7. GG Ötesi Özgün Özellikler (`Tasarım 8/8`)

- **İlk Sürüm (Dalga 1/2 Kapsamında):**
  1. **JSON Yedek & Görsel Diff:** İçe aktarma öncesi yalnızca değişen tuş/parametreleri (`1.2 mm -> 0.4 mm`) satır satır önizler; tüm profili körlemesine ezmez.
  2. **Zaman Çizelgesi Undo & `1000` Kayıtlık Audit Çekmecesi:** Son RAM/Flash işlemlerini tek adımlı geri alma + `WebGGLocalStore` içindeki kalıcı işlem geçmişini inceleme.
  3. **Akıllı Pil Uyarısı & Uyku/NACK Kuyruğu:** Pil `< %15` altına indiğinde proaktif rozet; cihaz uykudayken (`BC=0x00 / 40 0F` veya `40 FF`) gelen komutları düşürmeyip kuyrukta tutarak cihaz uyanınca sırayla gönderme.

---

## 8. Gelecek Özellik ve Tasarım Backlog Notları

Kullanıcı kararıyla aktif Plan #2 kapsamından şimdilik çıkarılan ancak ileride tekrar değerlendirilmek üzere korunan fikirler:
1. **Dot-Matrix & ASCII Hibrit Arayüz Motoru (Eski Tasarım 4/8 Motor 1/2/3):** Sıfır standart HTML kontrolü içeren %100 Dot-Matrix Canvas, %100 92×30 ASCII Izgarası ve Dot+ASCII Hibrit görünümü (görsel prototipler oturum artefaktlarında `design-04-true-dot-ascii.html` olarak hazır).
2. **Çoklu Kabuk Değiştirici (`Kabuk A` Sol Kenar Çubuğu / `Kabuk C` Stüdyo Modu):** Kabuk B dışındaki yerleşim düzenlerinin kullanıcı seçimine açılması.
3. **Çapraz-Cihaz Preset Stüdyosu (Tasarım 8/8 Madde 4):** Tek tıkla Klavye + Fare + Kulaklık kombinasyon şablonları (örn. FPS / Yazım / Ayak Sesi EQ).
4. **BYOS Bulut Senkronu & 60 FPS Worker Efekt Stüdyosu:** `06-BYOS-STORAGE-RESEARCH.md` doğrultusunda Dalga 3 aşamasında değerlendirilir.
