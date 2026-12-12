# 13 — DualSense (`0x0CE6`) `webGG` Mimari Tasarımı ve Faz 1 Uygulama Planı

Bu doküman, standart **PlayStation DualSense Wireless Controller (`VID 0x054C / PID 0x0CE6`)** cihazının mevcut `webGG` monorepo mimarisine **clean-room**, **güvenlik duvarlı** ve **çapraz platform (Windows + Linux Google Chrome)** uyumlu entegrasyon tasarımını tanımlar.

---

## 1. Mimari İlkeler ve Mevcut `webGG` ile Hizalama

1. **Çoklu Üretici (`vendor: "sony"`, `category: "controller"`):**
   - `DEVICE_CATALOG` içine `"controller-dualsense"` ailesi eklenir (`pids: { wired: 0x0ce6, wireless: 0x0ce6 }`).
   - `PLANNED_MULTI_VENDOR_DEVICES` içinden `"sony-dualsense"` çıkarılır; `"sony-dualsense-edge"` (`0x0DF2`) kapsam dışı yol haritasında kalır.
2. **Aynı PID (`0x0CE6`) İçin USB + Bluetooth Ayrımı:**
   - SteelSeries cihazlarından farklı olarak DualSense hem kablolu hem kablosuz modda aynı PID'yi (`0x0CE6`) kullanır.
   - Ayrım yalnızca HID descriptor (`HIDCollectionInfo`) üzerinden yapılır: `outputReports` içinde `0x31` (≥70 B) veya `inputReports` içinde `0x31` (77 B) varsa `"bluetooth"` (`"wireless"`), aksi halde `"usb"` (`"wired"`).
   - `LogicalDeviceManager.attachTransport()` bu tespiti kullanarak aynı kolun hem USB-C hem Bluetooth bağlantısını tek bir `"controller-dualsense"` kartında birleştirir ve `[USB-C / Bluetooth]` geçişi sunar.
3. **`ChannelGate` + `SafetyFirewall` Zorunluluğu (`AGENTS.md`):**
   - Hiçbir sürücü `ITransport`'a doğrudan yazmaz; tüm yazmalar `ChannelGate` üzerinden serileştirilir ve önce `SafetyFirewall.assertAllowed(...)` kontrolünden geçer.
   - `SafetyFirewall`, DualSense için:
     - Bootloader/DFU/FW raporlarını (`>= 0xF0`, `0xE0`, `0xA0`) ve `0x80 [1,1]` fabrika sıfırlamayı koşulsuz engeller.
     - USB `0x02` (≤47 B) ve Bluetooth `0x31` (77 B, `0xA2` CRC-32 imzası doğrulanmış) dışında çıkış paketine izin vermez.
     - `0x80`/`0x82` NVS kalibrasyon yazımlarını yalnızca **USB** üzerinde ve **çift kilitli** (`allowDualSenseNvsWrite === true` + `dualsenseNvsCalibration` flag + açık kullanıcı onayı) açar; sonunda `0x80 [3,1]` ile kilidi geri kapatır.
4. **Aşamalı 3-Kademeli Ses & Haptik Mimarisi:**
   - **Kademe 1 (Her Zaman Aktif — Sıfır Ekstra İzin):** Saf WebHID (`0x02`/`0x31`) ile klasik rumble motorları, kulaklık/hoparlör/mikrofon kazancı, ses yönlendirme (`HP Stereo / HP Mono / Split / Speaker`) ve Mute LED kontrolü.
   - **Kademe 2 (Aşamalı Opt-in):** USB üzerinden Web Audio `AudioContext({ sinkId })` + `ChannelMergerNode(4)` ile Kanal 0–1 (Hoparlör) ve Kanal 2–3 (Voice-Coil HD Haptik) dalga/darbe testi. `Permissions-Policy` başlığı `microphone=()` kuralını bozmadan `speaker-selection=(self)` desteğiyle yapılandırılır; Bluetooth veya tarayıcı izin kısıtında zarif yedek açıklaması gösterilir.
   - **Kademe 3 (Dokümante Edilmiş Köprü):** Yerel **DSX v3** (UDP `6969` / Named Pipe, WASAPI Process Loopback, BT SBC/Opus, Nefarius VirtualPad) mimarisi dokümante edilir; `webGG` statik PWA saflığını korur.
5. **HidHide / Steam Input / DSX Çakışma Rehberliği:**
   - Windows Chrome `requestDevice` sırasında cihaz görünmüyorsa `HidHide`, `DSX` veya `Steam Input` çakışması olabileceği kullanıcıya net biçimde gösterilir.

---

## 2. Paket Bazlı Değişiklik Haritası

| Paket / Uygulama | Sorumluluklar |
| :--- | :--- |
| **`@webgg/transport`** | `SONY_VENDOR_ID = 0x054C`, `DUALSENSE_PRODUCT_ID = 0x0CE6`, `HidChannelKind = "... \| 'gamepad'"`, çoklu `inputReports`/`outputReports`/`featureReports` çözümü, `sendOutput(payload, reportId?)` / `sendFeature(payload, reportId?)`, `detectDualSenseTransportKind`, `requestSonyDualSenseDevice`, `getGrantedSupportedDevices`, `createDualSenseUsbMock` & `createDualSenseBluetoothMock` |
| **`@webgg/core`** | `DEVICE_CATALOG` (`"controller-dualsense"`), `resolveDeviceByPid(..., preferredMode)`, `LogicalDeviceManager` descriptor tabanlı USB/BT ayrımı, `computeDualSenseBtCrc32` / `verifyDualSenseBtCrc32`, `SafetyFirewall.checkDualSense`, `ChannelGate` `reportId` & `allowDualSenseNvsWrite` desteği, `FeatureFlags` (`dualsenseExperimentalWrites`, `dualsenseNvsCalibration`), TR/EN `messages.ts` |
| **`@webgg/drivers`** | `dualsense-protocol.ts` (tam USB/BT giriş ayrıştırıcı, `0x05` IMU normalizasyonu, `0x20` BDM çözücü, `0x09` MAC, `0x80`/`0x81` NVS durum, tüm 7 Adaptive Trigger DSP modu, dairesellik hatası hesaplayıcı), `dualsense-audio-haptics.ts` (USB 4-kanal `AudioContext.setSinkId` + `ChannelMergerNode(4)`), `dualsense-driver.ts` (`DualSenseDriver`) |
| **`@webgg/ui`** | Pure Tailwind CSS v4 + Headless React Aria `DualSenseControlPanel.tsx` (5 sekme: Genel Bakış & Telemetri, Adaptive Triggers, Işıklandırma & LED, Haptik & Ses, Kalibrasyon & Bakım), `DESIGN.md` Apple Liquid Glass Spatial HUD uyumu, `axe-core` sıfır ihlal |
| **`apps/lab`** | `ChannelConnectorBar` Sony DualSense bağla butonu, `lab-store.ts` `"gamepad"` kanal desteği, `DS-01`..`DS-07` kılavuzlu testler (`phase0-runners.ts`, `GuidedTestBench.tsx`) |
| **`apps/web`** | `web-store.ts` (`connectDualSense`, canlı telemetri, tetik/ışık/ses/kalibrasyon aksiyonları), `App.tsx` (`case "controller-dualsense"`), `virtual-preview.ts`, yerel ürün görseli `apps/web/public/assets/devices/dualsense-wireless.svg`, `config/security-headers.mjs` + `_headers` uyumu |

---

## 3. Doğrulama Kriterleri (Faz 1 DoD)

- Tüm yeni protokol kodekleri, BT `0x31` CRC-32 vektörleri, gerçek yakalanmış `0x20`/`0x09`/`0x05`/`0x01` tamponları, `SafetyFirewall` engelleri ve `DualSenseControlPanel` erişilebilirliği (`axe-core`) `vitest` ile doğrulanır.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm security:licenses`, `pnpm security:secrets` sıfır hata ile geçer.
- `git status` içinde `references/` asla görünmez.
