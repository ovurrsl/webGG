# webGG — SteelSeries GG v125.0.0 Özellik Fizibilite Matrisi ve Faz 3 Tam Tarayıcı Stüdyoları Tasarım Dokümanı

**Tarih:** 2026-12-12  
**Durum:** Tasarım İncelemesi (Onay Bekliyor — `/grill-me` Kararları İşlendi)  
**Hedef Monorepo:** `C:\Users\ovurr\Desktop\webGG` (`@webgg/core`, `@webgg/effects`, `@webgg/media-ai`, `@webgg/drivers`, `@webgg/ui`, `@webgg/web`)  
**Mimari Sınır:** `%100 Sıfır-Kurulum Saf Tarayıcı (Statik PWA)` — arka plan servisi veya çekirdek sürücüsü olmadan standart Chromium Web API'leri (`WebHID`, `WebAudio` + `AudioWorklet`, `getDisplayMedia`, `MediaRecorder`, `OPFS`/`IndexedDB`, `PointerLock`, `getCoalescedEvents`, `WebGL`/`Canvas`, `onnxruntime-web` WASM/WebGPU)  
**Değişmez Güvenlik Kuralı:** `AGENTS.md` fiziksel anti-brick sınırı (`9` bootloader PID engeli, sıfır firmware güncelleme/düşürme, fabrika sıfırlama ve Nova Pro Sonar hijack `0x8D 0x01`/`0x49 0x01` engeli) %100 korunur.

---

## 1. Amaç ve Neden (`Intent & Why`)

REA `7.0.0` ile gerçekleştirilen 11 modüllük **SteelSeries GG v125.0.0** statik denetimi; masaüstü uygulamasının `Electron 31`, `.NET 8/10 (GGEZ & Sonar)`, `Go 1.24 (Engine, Prism, Moments)`, `Python 3.10 + Cython + Rust + ONNX (CVGameSense)`, `Native C++ APO` ve `6 SQLite veritabanı` içinde barındırdığı tüm özellikleri, protokolleri ve fabrika veri setlerini ortaya çıkarmıştır.

Bu tasarımın amacı iki katmanlıdır:
1. **Tam Fizibilite Sınıflandırması:** Masaüstü SteelSeries GG v125.0.0 içindeki tüm alt sistemlerin hangilerinin saf tarayıcıda doğrudan veya modern Web API'leriyle çalışabileceğini, hangilerinin Faz 3+ opsiyonel yerel köprü (`BridgeTransport`) gerektirdiğini ve hangilerinin işletim sistemi çekirdek/güvenlik sınırları nedeniyle kalıcı olarak kapsam dışı olduğunu netleştirmek.
2. **6 Yeni Saf-Tarayıcı Stüdyosu + Evrensel 401-PID Katalog + Tam ONNX Derin AI Uygulaması:** Mevcut `webGG` kabuğundaki kilitli yer tutucuları (`Sonar`, `Moments`), temel `Aim Tools` aracını, sabit `3` sahne önayarını, `OLED` editörünü ve `RGB` motorunu; GG'den çıkarılan fabrika veri setleri ve `onnxruntime-web` derin öğrenme motoruyla tam işlevli, sıfır-sunuculu stüdyolara dönüştürmek.

---

## 2. SteelSeries GG v125.0.0 -> `webGG` Tam Özellik Fizibilite Matrisi (4 Kategori)

### Kategori 1 & 2 — `%100 Saf Tarayıcıda Çalışanlar ve Modern Web API Uyarlamaları` *(Bu Tasarımda Kodlanacaklar)*

| GG v125.0.0 Alt Sistemi | Masaüstü GG Karşılığı (REA Bulgusu) | `webGG` Saf Tarayıcı Mimarisi | Hedef Paket / Sekme |
| :--- | :--- | :--- | :--- |
| **Engine Donanım Kontrolü (6 Ana Cihaz + DualSense)** | `SteelSeriesEngine.exe` + `SSEdevice.dll` (`0xFFC0`/`0xFFC1`/`0xFF00`) | Mevcut doğrulanmış `WebHidTransport` + `ChannelGate` + `SafetyFirewall` (`Apex Pro Gen 3`, `Aerox 3 Gen 2`, `Aerox 5`, `Nova Pro`, `Arena 9`, `QcK Prism`, `DualSense`) | `@webgg/drivers` · `Cihazlar` *(Mevcut + Korunacak)* |
| **Evrensel Cihaz Tanıma (`401` PID / `296` Şablon)** | `engine/db/database.db` (`401` `physical_devices`, `351` `devices`) + `app.asar` (`296` `settings.html`) | **Evrensel Salt-Okunur Cihaz & Yetenek Kataloğu:** Herhangi bir `VID=0x1038` cihazı takıldığında tam model adı, kategori, bağlantı tipi ve GG donanım yetenek matrisiyle tanıma (`SafetyFirewall` yazmayı kilitli tutar) | `@webgg/core` · `Genel Bakış` & `Ayarlar` |
| **Sonar & Engine Fabrika Oyun EQ (`408 + 423` Önayar)** | `sonar/db/database.db` (`413` `configs`: `408` preset, VAD 4/5 JSON5) + `engine` (`423` `device_game_eq_presets`) | **Biquad -> 10-Bant Donanım DAC Eğri Oturtucu (`Curve Fitter`):** Tüm 831 fabrika EQ kaydının RFC 8259 JSON'a normalize edilmesi, $20\text{ Hz}..20\text{ kHz}$ Bode frekans tepkisinin hesaplanıp **Nova Pro (`0x12E0`) ve Arena 9 (`0x1A05`) `0x06 0x33` 10-bant donanım EQ'suna** tek tıkla yazılması | `@webgg/core`, `@webgg/ui` · `Sonar` |
| **Sonar Canlı Ses DSP & ClearCast AI Mikrofon** | `Sonar.APO.dll` (`279` `ESetting`: 10-bant PEQ, Smart Volume, Spatial, ClearCast AI `DnnProcessor.dll` + `onnxruntime`) | **WebAudio Canlı DSP + Tam `onnxruntime-web` Derin AI Gürültü Engelleme:** Tarayıcı içi 10-bant `BiquadFilterNode` + Bass/Treble/Voice Clarity + `DynamicsCompressorNode` + HRTF Spatial + `setSinkId` çıkış seçimi + `AudioWorklet` & `onnxruntime-web` tabanlı gerçek `.onnx` sinir ağı mikrofon gürültü bastırma ve A/B ses kayıt karşılaştırma tezgahı | `@webgg/media-ai`, `@webgg/ui` · `Sonar` |
| **PrismSync V2 Çoklu Cihaz & Reaktif RGB** | `SteelSeriesPrism.exe` (`27` preset, `zone_cache`) + `Engine` (`107` `lighting_templates`) + `dxgi-lib.dll` + `audio-sample-lib.dll` | **2B Sanal Masaüstü Tuvali + Ambilight & Ses FFT:** Cihazları 2B masada konumlandırma, GG aydınlatma şablonları, `getDisplayMedia` (`32x18` offscreen canvas) ile canlı **Ekran Ambilight** ve `WebAudio AnalyserNode` ile **Ses Reaktif RGB** (`StreamingPolicyMode` & `ChannelGate` korumalı) | `@webgg/effects`, `@webgg/media-ai`, `@webgg/ui` · `PrismSync` *(Yeni Üst Sekme)* |
| **QuickSet / Oyun Loadouts (`GGEZ_LOADOUTS`)** | `ggez.db` (`loadouts`, `loadout_configs`) + `Engine` (`known_game_integration_games` `66` oyun) | **QuickSet Oyun Profil Yöneticisi:** Mevcut 3 yerleşik sahneyi (`FPS Rekabetçi`, `Üretkenlik`, `Sessiz Gece`) koruyarak kullanıcı tanımlı oyun profilleri (`Fare DPI/Polling + Klavye Slot/Actuation/RapidTap + Nova/Arena Oyun EQ + Prism Efekt + OLED Rozeti`) oluşturma, tek tıkla RAM/DAC uygulama, `IndexedDB` kalıcılığı ve JSON içe/dışa aktarma | `@webgg/core`, `@webgg/ui` · `Genel Bakış` Üst Çubuğu |
| **Gelişmiş OLED Stüdyosu (`128x40` & `128x64`)** | `apps/engine/fonts/unifont_all-15.1.04.hex.gz` (`123.234` glif) + `screen-editor` GIF/metin araçları | **GNU Unifont `15.1.04` (`SIL OFL v1.1`) Türkçe/Unicode Piksel Yazı Motoru + GIF89a Oynatıcı + Canlı Widget'lar:** Tam Türkçe karakter (`ğüşiöçĞÜŞİÖÇ`) ve sembol desteği, saf TS LZW GIF kare çözücü + Floyd-Steinberg dithering animasyon akışı, Pomodoro/Kronometre, WPM/APM ve Ses Spektrumu OLED widget'ları | `@webgg/effects`, `@webgg/ui` · `Apex Pro` & `Nova Pro` OLED Sekmeleri |
| **3D Aim Trainer (`threeDAT`) & Sensör Lab** | `threeDAT` (`React + Three.js/WebGL` nişan sahneleri) + `AccelerationGraph` | **Genişletilmiş `Aim Tools` & `4000 Hz` Sensör Laboratuvarı:** `66` GG oyunlu `cm/360°` & `eDPI` hesaplayıcı + bağlı Aerox 3/5 fareye **tek tıkla DPI gönderme**, `requestPointerLock({ unadjustedMovement: true })` tabanlı 3B/Canvas Nişan Arenası (`Gridshot`, `Tracking`, `Flick`, `Reflex`) ve `getCoalescedEvents()` ile canlı `125..4000 Hz` Polling, Jitter, Angle-Snapping ve Çift-Tık testi (`DualSenseGyroAimArena` korunur) | `@webgg/ui` · `Aim Tools` |
| **Moments & CVGameSense Klip / Yapay Zeka Stüdyosu** | `SteelSeriesMoments.exe` + `CaptureSvc` + `CVGameSense` (`21` oyun, PyTorch `2.0.1` CRNN `.dynres` ONNX modeli) | **Tarayıcı-Yerel Moments + Hibrit & Tam `onnxruntime-web` Highlight AI:** `getDisplayMedia` (ekran + sistem sesi + opsiyonel mikrofon), RAM/`OPFS` döngüsel **Replay Buffer (`Son 15/30/60 sn Kaydet`)**, hem anlık **Canvas ROI/Parlaklık & Ses RMS Zirvesi** tetikleyicisi hem de **`onnxruntime-web` CRNN `.onnx` sinir ağı** ile sesli komut/çatışma/HUD olay algılama, zaman çizelgesi işaretleyicileri ve kare-hassas video kırpma/indirme | `@webgg/media-ai`, `@webgg/ui` · `Moments` |

---

### Kategori 3 — `Faz 3+ Opsiyonel Yerel Köprü (BridgeTransport) Gerektirenler` *(Saf PWA'da Kodlanmaz, Mimaride Belgelenir)*

Tarayıcı sandbox'ı diğer işletim sistemi süreçlerini okuyamadığından aşağıdaki GG özellikleri yalnızca kullanıcı ileride opsiyonel bir yerel yardımcı (`ws://127.0.0.1` veya Native Messaging) çalıştırırsa devreye girebilir:
1. **Aktif Pencereye Göre Otomatik QuickSet Geçişi:** Windows `GetForegroundWindow()` / `cs2.exe` algılaması (saf PWA'da kullanıcı oyun profilini üst bardan tek tıkla seçer).
2. **Yerel `127.0.0.1:63476` GameSense HTTP Sunucusu & GoLisp İşleyicileri:** Yerel oyunların (`CS2`, `Dota 2`, `Minecraft`) `coreProps.json` üzerinden loopback HTTP POST göndermesi ve `NowPlaying.exe` Windows SMTC medya başlığı akışı (tarayıcı HTTPS sayfası yerel HTTP soketi açamaz).
3. **İşletim Sistemi Donanım Sensörleri (CPU/GPU Sıcaklığı, VRAM, Fan RPM):** WMI / NVAPI / ADL çekirdek sorguları.
4. **İzinsiz Arka Plan Tam Ekran DirectX Kancası (`pydxgicap` / `GameOverlay`):** Tarayıcıda ekran yakalama kullanıcının açık `getDisplayMedia` onayını gerektirir.

---

### Kategori 4 — `Kalıcı Kapsam Dışı / Donanım Güvenlik Sınırı (Anti-Brick & Çekirdek)`

1. **Bootloader / Firmware Yazma (`310` `.edevice` Paketi, `9` Bootloader PID, `EFORMAT.INI` ISP):** `AGENTS.md` fiziksel anti-brick kuralı gereği kalıcı olarak yasaktır (`SafetyFirewall` `BOOTLOADER_PID_BLOCKED`).
2. **Fabrika Sıfırlama & Nova Pro Sonar Hijack (`0x91`/`0xD1`, `0x41`/`0x01`, `0x8D 0x01`, `0x49 0x01`):** Cihaz hafızasını sıfırlama veya baz istasyonu fiziksel ses tekerleğini kilitleme riski nedeniyle kalıcı olarak engellidir.
3. **Çekirdek Sürücüleri (`.sys`) ve Sistem Geneli `audiodg.exe` COM APO:** `SteelSeries-Sonar-VAD.sys` sanal ses kartları, `sshid.sys` alt filtreleri ve diğer masaüstü uygulamalarının ses akışına giren `Sonar.APO.dll` tarayıcıdan kurulamaz.
4. **`Schema 19` Ham İkili Makro Bölgesi (`offset 1398..10997`, `9.600 B`) Üzerine Doğrulanmamış Yazma:** `schema19-codec.ts` içindeki `0x71` makro koruma kuralı korunur; mevcut GG makroları ezilmez, salt-okunur makro slot rozeti gösterilir.
5. **Telemetri / Bulut / Hesap / Çekiliş (`Segment`, `Sentry`, `Giveaways`, `News`):** `webGG` sıfır-telemetri ve sıfır-izleme ilkesini korur.

---

## 3. Değerlendirilen Mimari Yaklaşımlar ve Seçilen Karar

| Yaklaşım | Özet | Ödünleşim | Karar |
| :--- | :--- | :--- | :--- |
| **Seçenek 1 — Yalnızca Hafif Saf-TS AI** | Harici WASM/ONNX olmadan ~100 KB TS DSP/piksel kuralları; CSP hiç değişmez | Çok küçük boyut ama gerçek `.onnx` derin öğrenme modellerini çalıştırmaz | Elendi |
| **Seçenek 2 — Tam `onnxruntime-web` (WASM/WebGPU) Derin AI + Tembel Yüklemeli (Lazy-Chunk) Modüler Mimari** | `Sonar` ve `Moments` sekmelerinde doğrudan `onnxruntime-web` ve yerel `.onnx` sinir ağı modelleri çalışır; tüm büyük veri setleri (`831` EQ, `401` PID, `Unifont`, `ONNX` runtime) sekme bazlı dinamik `import()` ile yüklenir; CSP'ye yalnızca standart `'wasm-unsafe-eval'` eklenir | PWA tam AI yeteneğine kavuşur (~15–20 MB ek sekme yükü), ana sayfa (`Overview`/`Devices`) başlangıç paketi küçük kaldığı için **Lighthouse Performance `>= 90` ve Accessibility `>= 90`** korunur | **KULLANICI TARAFINDAN SEÇİLDİ** |
| **Seçenek 3 — İkili Kademeli (Hafif + Opsiyonel ONNX Anahtarı)** | Varsayılan hafif TS, anahtarla ONNX yükleme | Çift çıkarım motoru bakımı gerektirir | Elendi |

---

## 4. Paket, Veri, Güvenlik ve UI Tasarım Detayları

### 4.1. Monorepo Paket Mimarisi ve Tembel Yükleme (Code-Splitting)

Ana sayfa (`Overview` / `Devices`) açılış hızını etkilememek için yeni katmanlar kesin paket sınırlarıyla ayrılır:

1. **`packages/core` (`@webgg/core` — Sıfır DOM/React):**
   - `src/catalog/gg-universal-devices.ts` (+ tembel yüklenen `gg-universal-devices.data.ts`): GG `engine/db/database.db` (`401` `physical_devices`, `351` `devices`) ve `app.asar` (`296` şablon özellik matrisi) verilerinden üretilen salt-okunur PID -> cihaz ve yetenek çözücü (`resolveUniversalSteelSeriesPid`). `SafetyFirewall` yalnızca doğrulanmış `DEVICE_CATALOG` ailelerine yazma izni vermeye devam eder.
   - `src/audio/gg-eq-catalog.ts` (+ tembel yüklenen `gg-eq-catalog.data.ts`): GG `sonar` (`408` fabrika preset; VAD 4/5 JSON5 satırları derleme öncesi saf JSON'a dönüştürülmüş) ve `engine` (`423` `device_game_eq_presets`) katalogları.
   - `src/audio/biquad-to-dac.ts`: Parametrik biquad filtre kaskadının ($f_0, Q, \text{Gain}, \text{Shelf/Peaking}$) karmaşık transfer fonksiyonu büyüklüğünü $20\text{ Hz}..20\text{ kHz}$ aralığında hesaplayan (`evaluateBiquadCascadeDb`) ve **Nova Pro Wireless / Arena 9 10-bant merkez frekanslarına** (`[31.25, 62.5, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] Hz`) `-10..+10 dB` (`0.5 dB` adım, `0x33` bayt formülü `Math.round(2 * (10 + clampedDb))`) olarak oturtan deterministik DSP çözücü.
   - `src/loadouts/quickset.ts` & `src/storage/migrations.ts` (`WebGGLocalStore` şema yükseltmesi): Mevcut `fps`, `productivity`, `silent` sahnelerini koruyan + özel `QuickSetLoadout` kayıtlarını (`id`, `name`, `gameTitle`, `mouseDpi`, `mousePollingHz`, `apexSlot`, `apexActuationTenthsMm`, `apexRapidTap`, `dacEqPresetId`, `prismTemplateId`, `oledBadgeText`) saklayan ve JSON dışa/içe aktaran katman. Uygulama sırasında **asla sessiz Flash Commit (`0x51`/`0xE6`/`0x09`) yapılmaz**; yalnızca canlı RAM/DAC komutları gönderilir.
   - `src/i18n/messages.ts`: Tüm yeni sekme, stüdyo, buton ve erişilebilirlik etiketlerinin eksiksiz **TR + EN** çevirileri.

2. **`packages/effects` (`@webgg/effects` — Sıfır DOM/React):**
   - `src/oled/unifont-glyphs.ts` (+ tembel yüklenen `unifont-latin-tr.data.ts`): GG `unifont_all-15.1.04.hex.gz` (`SIL OFL v1.1`) kaynağından derlenen, tüm ASCII, Latin-1, **Türkçe (`ğüşiöçĞÜŞİÖÇ`)**, noktalama ve oyun/medya sembollerini kapsayan sıkıştırılmış `8x16` / `16x16` piksel font motoru (`drawUnifontText` — hem `Oled128x40Buffer` hem `Oled128x64Buffer` uyumlu).
   - `src/oled/gif-lzw-decoder.ts`: `eval()` kullanmayan saf TypeScript GIF87a/GIF89a ikili ayrıştırıcı ve LZW açıcı; her kareyi `128x40` veya `128x64` hedefe ölçekleyip Floyd-Steinberg / Bayer dithering ile monokrom OLED kare dizisine çevirir.
   - `src/oled/oled-studio-widgets.ts`: Pomodoro / Kronometre, canlı WPM / APM sayacı, 16 sütunlu ses spektrumu ve QuickSet aktif oyun rozeti çizicileri.
   - `src/rgb/prism-spatial.ts`: `2B Sanal Masaüstü` (`[0..1] x [0..1]`) üzerinde bağlı cihazların konum/boyut kutuları (`DeviceDeskPlacement`), GG'nin `Prism` (`27`) ve `Engine` (`107`) şablonlarından uyarlanan uzamsal RGB efekt değerlendiricisi (`Rainbow Wave`, `Disco`, `ColorShift`, `Breathing`, `Reactive`, `Aurora`, `Ambilight`, `AudioSpectrum`) ve `32x18` RGBA ekran karesinden / `Uint8Array` FFT kutularından cihaz bölgelerine renk örnekleyici.

3. **`packages/media-ai` (`@webgg/media-ai` — Yeni İzole Tarayıcı Medya, WebAudio & ONNX Paketi):**
   - **Tembel Yüklenen `onnxruntime-web` Sarmalayıcı (`src/onnx/ort-session.ts`):**
     - `onnxruntime-web` yalnızca `Sonar` veya `Moments` stüdyosu başlatıldığında dinamik `import("onnxruntime-web")` ile yüklenir.
     - WASM ikilileri (`ort-wasm-simd-threaded.wasm` / `.mjs`) kendi origin'imizden (`/onnx/`) sunulur (`env.wasm.wasmPaths = "/onnx/"`), dış CDN isteği **sıfırdır** (`connect-src 'self'` uyumlu). WebGPU mevcutsa `["webgpu", "wasm"]`, değilse `["wasm"]` sağlayıcısını seçer.
   - **Yerel `.onnx` Sinir Ağı Modelleri (`apps/web/public/models/`):**
     - `clearcast-denoiser.onnx`: `Sonar` mikrofon gürültü bastırma ve konuşma aktivite (VAD) tahmini için kompakt çok katmanlı GRU spektral maskeleme ONNX modeli (`[1, 1, F]` log-güç spektrumu -> `[1, 1, F]` temiz konuşma kazanç maskesi + VAD olasılığı, `AudioWorkletNode` + Worker halka tamponu üzerinden gerçek zamanlı çalışır).
     - `moments-highlight-crnn.onnx`: GG `CVGameSense` `voice_detect` CRNN mimarisine paralel (`Conv -> Relu -> MaxPool -> GRU -> Dense`) kompakt ONNX olay sınıflandırıcı (`[1, T, M]` ses mel-enerji + ekran ROI parlaklık/kenar değişim öznitelikleri -> `[ambient, voice_callout, combat_burst, victory_flash]` olasılık vektörü).
     - *(Model üretim ve doğrulama betiği `scripts/build-onnx-models.mjs` deterministik IEEE-754 ağırlıklarla geçerli ONNX `ModelProto` ikililerini üretir ve birim testlerinde gerçek `onnxruntime-web` ile doğrular.)*
   - **`Sonar` WebAudio Canlı DSP Motoru (`src/audio/webaudio-sonar-engine.ts`):**
     - 10-bant Parametric `BiquadFilterNode` zinciri + `BassBoost` (`lowshelf`), `TrebleBoost` (`highshelf`), `VoiceClarity` (`peaking`), `SmartVolume` (`DynamicsCompressorNode`), `NoiseGate`, stereo/HRTF Spatial genişletici, `AnalyserNode` gerçek zamanlı spektrum, `HTMLMediaElement.setSinkId` çıkış seçici ve 5 saniyelik A/B mikrofon kayıt/karşılaştırma kaydedicisi.
   - **`Moments` Tarayıcı Yakalama, Replay Buffer & Video Kırpıcı (`src/moments/moments-engine.ts`):**
     - `navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })` (+ opsiyonel mikrofon miksajı).
     - 1 saniyelik `MediaRecorder` dilimleriyle çalışan döngüsel **RAM / OPFS Replay Buffer** (`15 sn` / `30 sn` / `60 sn` penceresi — *"Son N Saniyeyi Kaydet"* tıklandığında anında birleştirilmiş klip üretir).
     - Çift katmanlı otomatik highlight algılayıcı: (1) anlık **Canvas HUD ROI parlaklık/renk sıçraması + WebAudio RMS zirvesi** ve (2) **`moments-highlight-crnn.onnx` sinir ağı** skorlayıcısı -> klip zaman çizelgesine otomatik olay işaretleri (`Kill / Combat / Voice / Highlight`) ekler.
     - İstemci tarafı **Kare-Hassas Video Kırpıcı**: başlangıç/bitiş tutamaçları (`inSec`..`outSec`), kare önizleme ve tarayıcı içi kırpılmış `.webm` dışa aktarma + `OPFS`/`IndexedDB` yerel klip galerisi.

### 4.2. Güvenlik Başlıkları (`CSP`), PWA ve Performans Bütçesi

1. **`config/security-headers.mjs` ve `apps/{web,lab}/public/_headers` Güncellemesi:**
   - `script-src`: `'self' 'wasm-unsafe-eval'` (yalnızca WebAssembly derlemesine izin verir; JS `eval()`, `new Function()` ve satır içi script'ler kesinlikle yasak kalır).
   - `media-src`: `'self' blob: data:` (`MediaRecorder` ve A/B mikrofon testi `blob:` önizlemelerinin sıfır CSP ihlaliyle oynatılması için).
   - `Permissions-Policy`: mevcut `hid=(self), usb=(), camera=(), microphone=(self), geolocation=(), speaker-selection=(self), display-capture=(self)` aynen korunur.
2. **Vite & VitePWA (`apps/web/vite.config.ts`) Optimizasyonu:**
   - `manualChunks` / dinamik `import()` ile `onnxruntime-web`, `gg-eq-catalog.data`, `gg-universal-devices.data` ve `unifont-latin-tr.data` ana giriş yığınından ayrılır.
   - Büyük `.wasm` ve `.onnx` dosyaları Workbox `globPatterns` ön-bellek şişkinliğinden çıkarılıp `runtimeCaching` (`CacheFirst`) ile ilk kullanımda önbelleğe alınır; böylece ilk açılışta **Lighthouse Performance `>= 90` ve Accessibility `>= 90`** kapısı güvenceye alınır.

### 4.3. `DESIGN.md` Kabuk ve Navigasyon Yerleşimi

- **`DESIGN.md` Kuralları %100 Korunur:** Sol kenar çubuğu (`<aside>`) yoktur; çift satırlı yüzen üst cam bar (`#080B12` Spatial HUD koyu / `#E9EEF6` açık tema, `#FF5100` aktif sekme alt çizgisi) kullanılır.
- **`CockpitNavSection` Sekmeleri:**
  1. `overview` (**Genel Bakış**): Üstte yükseltilmiş **QuickSet / Oyun Loadouts Çubuğu** (`FPS Rekabetçi`, `Üretkenlik`, `Sessiz Gece` + özel oyun loadout oluştur/uygula/içe-dışa aktar) + `3x2` cihaz kartları + takılan diğer `0x1038` cihazlar için salt-okunur **Evrensel GG Cihaz Kartı**.
  2. `devices` (**Cihazlar**): Mevcut odak panelleri; `Apex Pro` (`128x40`) ve `Nova Pro` (`128x64`) OLED sekmeleri **GNU Unifont Türkçe/Unicode + GIF89a + Yeni Widget'lar** ile güçlendirilir.
  3. `prism` (**PrismSync** — *Yeni Üst Sekme*): Sürükle-konumlandır **2B Masaüstü Tuvali**, GG aydınlatma şablonları (`27` Prism / `107` Engine özeti), **Ekran Ambilight (`getDisplayMedia`)** ve **Ses Spektrum (`WebAudio`)** canlı RGB kontrol merkezi.
  4. `sonar` (**Sonar** — *Kilidi Açılır*): `831` (`408` Sonar + `423` Engine) Fabrika Oyun EQ arama/filtreleme + Bode eğrisi + **Nova Pro / Arena 9 Donanım DAC'a Tek Tıkla Gönder** + **WebAudio Canlı DSP** + **ONNX ClearCast AI Mikrofon Gürültü Engelleme & A/B Kayıt Tezgahı**.
  5. `aimTools` (**Aim Tools** — *Genişletilir*): `66` GG oyunlu `cm/360°` dönüştürücü + **Bağlı Aerox 3/5 Fareye Tek Tıkla DPI Yaz** + **PointerLock 3B/Canvas Nişan Arenası** (`Gridshot`, `Tracking`, `Flick`, `Reflex`) + **`4000 Hz` `getCoalescedEvents()` Polling / Jitter / Angle-Snap / Çift-Tık Sensör Laboratuvarı** + mevcut `DualSenseGyroAimArena` (`data-testid="dualsense-gyro-aim-arena"`).
  6. `moments` (**Moments** — *Kilidi Açılır*): Ekran/ses yakalama, **15/30/60 sn Replay Buffer**, **Canvas ROI + `onnxruntime-web` CRNN Highlight AI** zaman çizelgesi ve **Kare-Hassas Video Kırpıcı / Galeri**.
  7. `settings` (**Ayarlar**): Mevcut ayarlar + **401-PID / 296-Şablon Evrensel SteelSeries Donanım Uyumluluk Gezgini** (arama/kategori/özellik filtreli).

---

## 5. Uygulayıcıya Bırakılan Teknik Detaylar ve Kalite Kapıları

- **Uygulayıcı Kararları (Builder Calls):**
  - `831` EQ kaydında birebir aynı eğriyi paylaşan mükerrer oyun girdileri tam arama indeksinde korunurken DSP katsayı tabloları tekilleştirilerek (deduplicated lookup) dosya boyutu küçültülür.
  - Başsız (headless) test ortamlarında (`Vitest` / `Playwright`) fiziksel ekran veya mikrofon izni olmadığında `Sonar`, `PrismSync Ambilight` ve `Moments` bileşenleri deterministik sentetik test sinyali / `MockMediaStream` ile tam etkileşimli doğrulanır.
- **Zorunlu Doğrulama Kapıları (`Definition of Done`):**
  1. `pnpm typecheck` (`tsc --noEmit`) — `0` hata
  2. `pnpm lint` (`biome check .`) — `0` hata
  3. `pnpm test` (`vitest` — biquad->DAC eğri oturtma, JSON5->JSON EQ normalizasyonu, 401-PID çözücü, Unifont TR glifleri, GIF LZW çözücü, QuickSet göç/diff, `onnxruntime-web` `.onnx` model çıkarımı ve `axe-core` a11y testleri dahil) — yeşil
  4. `pnpm build` (`turbo run build` + `VitePWA`) — yeşil
  5. `pnpm test:e2e` (`Playwright` mevcut tüm testler + yeni `PrismSync`, `Sonar`, `Aim Tools`, `Moments`, `QuickSet`, `OLED Unifont/GIF` ve `401-PID Gezgini` E2E senaryoları, **0 CSP ihlali**) — yeşil
  6. `pnpm audit:lighthouse` (`Performance >= 90` ve `Accessibility >= 90`) — yeşil
  7. `pnpm security:licenses` & `pnpm security:secrets` — yeşil
