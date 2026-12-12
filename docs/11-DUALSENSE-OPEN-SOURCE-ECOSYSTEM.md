# 11 — Sony DualSense (`VID 0x054C / PID 0x0CE6`) Açık Kaynak Ekosistemi ve Yerel DSX v3 Denetimi

Bu doküman, `webGG` platformuna **PlayStation DualSense Wireless Controller (`054C:0CE6`)** desteğinin **%100 clean-room** olarak kazandırılması öncesinde incelenen tüm açık kaynak depolarını, Linux çekirdeği sürücüsünü, yerel **DSX v3.2.0.13 Beta** REA (statik ikili analiz) bulgularını ve Sony resmi **PlayStation Accessories** yetenek sınırlarını özetler.

> **Kapsam Sınırı:** Bu araştırma yalnızca standart **DualSense (`0x0CE6`, USB + Bluetooth)** donanımını hedefler (`DualSense Edge 0x0DF2` ve `DualShock 4 0x05C4/0x09CC` yalnızca karşılaştırma referansı olarak anılır). Tüm referans depolar `references/sony-dualsense/` altında (`.gitignore` ile sürüm kontrolü dışında) **yalnızca salt-okunur protokol doğrulaması** amacıyla incelenmiştir; hiçbir copyleft veya harici kaynak kodu doğrudan kopyalanmamıştır.

---

## 1. İncelenen Açık Kaynak Depolar ve Çekirdek Sürücüleri

| Proje / Depo | Dil / Ortam | Lisans | Taşıma | Öne Çıkan Teknik Katkılar |
| :--- | :--- | :--- | :--- | :--- |
| **`torvalds/linux`** (`drivers/hid/hid-playstation.c`) | C (Linux Kernel) | GPL-2.0 | USB + BT HID | Kanonik `dualsense_input_report`, `dualsense_output_report_common` (47 B), `dualsense_output_report_bt` (`0x31`, `seq_tag` + `0x10` + CRC-32), `0x05` IMU fabrika kalibrasyon matematiği, `0x09` MAC, `0x20` firmware (`update_version`), `valid_flag2` (`COMPATIBLE_VIBRATION2`), jack/mic otomatik ses yönlendirme ve BT `lightbar_setup` sıfırlaması |
| **`nondebug/dualsense`** (`web-haptics-polyfill`, `gamepad-haptics-pcm-polyfill`, `dualsense-explorer`) | TypeScript / JS | BSD-style (`web-haptics-polyfill`) | WebHID + Web Audio + BT Worker | Tam ham USB (273 B) ve Bluetooth (280 B) HID descriptor dökümleri; USB 4-kanal `AudioContext({ sinkId })` + `ChannelMergerNode(4)` HD haptik motoru (Ch 3–4 voice coil); Bluetooth **`0x32` (142 B) / `0x39` (547 B)** Opus + 3 kHz int8 PCM haptik akışı (`AudioWorkletProcessor` + `Worker`) |
| **`daidr/dualsense-tester`** | TypeScript + Vue 3 | MIT | WebHID + Web Audio + WebCodecs | Canlı WebHID telemetri ofset haritası (`offset.util.ts`), `0x80`/`0x81` fabrika izlenebilirlik sorguları (`Serial`, `PCBA`, `VCM`, `Battery mV`, `Touchpad ID/FW`, `BT Patch 0x22`), tüm Adaptive Trigger efekt görselleştirmesi, Bluetooth **`0x36` (398 B)** Opus + 3000 Hz PCM ses/haptik göndericisi (`btAudioStream.ts`) |
| **`dualshock-tools/dualshock-tools.github.io`** | JavaScript | MIT | WebHID (USB) | Belgelenmemiş **`0x80`/`0x81`** (NVS kilidi/durumu + sistem izlenebilirlik + DSP test tonu) ve **`0x82`/`0x83`** (çubuk merkez & menzil kalibrasyonu) komut dizisi; `hw_info` → `BDM-010`..`BDM-060X` anakart revizyon tablosu; seri numarası 5–6. karakterinden renk kodu çözücü ve sahte/klon kontrolcü tespiti |
| **`nsfm/dualsense-ts`** | TypeScript | LGPL-3.0 *(yalnızca protokol referansı)* | WebHID + `node-hid` | Modüler TypeScript state/HID mimarisi, `STICK_CALIBRATION.md`, `dsp.ts` (`0x80` ALC5524/Spider DSP test komutları), `factory_info.ts` (`hardwareInfo >= 777` & `mainFw >= 65655` kapısı), `0x05` IMU normalizasyonu, `rumble` emülasyon giriş/çıkış (`releaseRumble`) zamanlaması |
| **`Nielk1/ExtendInput`** (`TriggerEffectGenerator.cs`) | C# | MIT | HID | Tüm 11 baytlık Adaptive Trigger DSP modlarının (`0x05 Off`, `0x21 Feedback / MultiplePositionFeedback / SlopeFeedback`, `0x25 Weapon`, `0x26 Vibration`, `0x22 Bow`, `0x23 Galloping`, `0x27 Machine`) birebir bit paketleme formülleri ve parametre sınırları |
| **`nowrep/dualsensectl`** | C (`hidapi`) | GPL-2.0 | USB + BT HID | CLI referansı: BT güç kapatma (`Feature 0x08` + `0x53` CRC-32), LED parlaklık (`0..2`), 5-bit Player LED dizisi + anlık/animasyon biti (`BIT(5)`), titreşim/tetik zayıflatma (`reduce_motor_power`), `audio_flags2` speaker preamp (`0..7`), `0x22`/`0x23`/`0x27` parametre doğrulaması |
| **`flok/pydualsense`** | Python (`hidapi`) | MIT | USB + BT HID | `checksum.py` BT CRC-32 referans tablosu ve `hidguardian` uyumluluk notları |
| **`WujekFoliarz/DualSenseY`** | C# (WPF) | Açık Kaynak | `hidapi` + ViGEmBus + UDP `6969` | Xbox 360 / DualShock 4 sanal kontrolcü emülasyonu, sistem sesini haptiğe dönüştürme ve DSX UDP `6969` JSON protokol uyumluluğu |

---

## 2. Yerel Bilgisayar DSX v3.2.0.13 Beta REA Statik İkili Analiz Özeti

Kullanıcının bilgisayarında kurulu **DSX v3.2.0.13 Beta** (`C:\Program Files (x86)\Steam\steamapps\common\DSX\Main_v3_Beta\Engine\Tray\`) bileşenleri **REA MCP** (`inspect_managed_artifact`, `inspect_managed_members`) ile kodu çalıştırmadan statik olarak incelenmiştir.

### 2.1 İncelenen Bileşenler (.NET 10.0, `x86_64`)
- `DSX.Contracts.dll` (826 tip, 11.478 metot): Ortak sözleşmeler, kapasite bayrakları, bakım/eşleme operasyonları ve çıktı komut modelleri.
- `DSX.Engine.Core.dll` (1.185 tip, 9.661 metot): Oturum, profil aktivasyon koordinatörü, sanal çıkış durum makinesi ve olay akışı.
- `DSX.Engine.Host.dll` (2.187 tip, 11.870 metot): Barındırılan arka plan servisleri (`EngineModificationUdpHostedService`, `EngineModificationPipeHostedService`, `EngineHidHideHostedService`, `EngineSystemAudioHostedService`, `EngineBluetoothLinkHostedService`).
- `DSX.Engine.Windows.dll` (1.331 tip, 9.415 metot): Gerçek Windows donanım HID, BT eşleme, ses ve Nefarius VirtualPad sürücü katmanı.

### 2.2 DSX v3 Mimarisinden Doğrulanan Kritik Bulgular
1. **Rapor Boyutları (`DualSenseHidReportParser` & `WindowsHidOutputReportBuilder`):**
   - `UsbReportSize = 64`, `BluetoothReportSize = 78`
   - `DualSenseUsbReportLength = 48`, `BluetoothReportLength = 78`, `MaximumBluetoothAudioBatchReportLength = 547` (`0x39`)
   - `DualSenseAudioPowerSaveBaseline = 15` (`0x0F`)
2. **2025/2026 Çoklu Bluetooth Eşleme Protokolü (`WindowsDualSensePairing`):**
   - `SlotCount = 4`, `SlotTableReport = 11 (0x0B)`, `SlotWriteLength = 42 (0x2A)`, `PairHostLength = 27 (0x1B)`, `BluetoothControlLength = 48 (0x30)`, `FirstEntryOffset = 10 (0x0A)`, `EntryLength = 7`, `LinkKeyLength = 16 (0x10)`.
   - Windows kayıt defteri anahtarı `BTHPORT\Parameters\Devices\` ve `EnableService` üzerinden **USB veya BT ile 4 slotlu çoklu host eşleme** (`PairWithThisPc`, `ForgetPairingSlot`, `RepairThisPcSlots`) yönetilir.
3. **Kablosuz (BT) Ses, HD Haptik ve Mikrofon (`DSX.Engine.Windows.AdvancedAudio`):**
   - USB üzerinde WASAPI (`NAudio.Wasapi.dll`) + `AppAudioCapture.dll` (Process Loopback) ile 4-kanallı ses/haptik gönderilir.
   - Bluetooth üzerinde `SbcEncoder` + `WindowsDualSenseBluetoothAudioReportBuilder` + `WindowsDualSenseBluetoothMicDecoder` sınıfları ile BT HID ses/haptik akışı ve BT HID mikrofon çözme uygulanır.
4. **Sanal Kontrolcü & Çakışma Yönetimi (`Nefarius` + `HidHide`):**
   - Sistemde `Nefarius.VirtualPad.Runtime.dll` ve `HidHide 1.5.230` (`HidHideWatchdog`) kurulu. DSX, fiziksel DualSense'i oyunlardan gizleyip (`HidHide`) yerine sanal Xbox 360 / DualShock 4 / DualSense (`NefariusVirtualPad`) sunuyor.
   - Bu nedenle `webGG` içinde **HidHide / Steam Input / DSX çakışma kontrolü** zorunludur (HidHide aktifken Chrome'a da gizlenmişse `requestDevice` listesinde DualSense görünmez).
5. **Dış Mod API'leri (`EngineModificationUdpHostedService` / `EngineModificationPipeHostedService`):**
   - Yerel bilgisayarda `C:\Users\ovurr\AppData\Local\DSX\DSX_UDP_PortNumber.txt` dosyası **`6969`** portunu tanımlar. İsteğe bağlı 3. kademe yerel köprü entegrasyonları UDP `6969` veya Named Pipe üzerinden yürütülür.
6. **Adaptive Trigger Efekt Seti (`EngineAdaptiveTriggerEffect`):**
   - `Off`, `Feedback`, `Weapon`, `Rigid`, `Pulse`, `Vibration`, `Slope`, `MultiplePositionFeedback`, `MultiplePositionVibration`, `Custom`.

---

## 3. Sony PlayStation Accessories vs `webGG` 3-Kademeli Yetenek Matrisi

Sony'nin Windows için yayınladığı resmi **PlayStation Accessories** uygulaması standart DualSense (`0x0CE6`) için **yalnızca firmware güncellemesi ve pil gösterimi** sunar; profil, tetik testi, ışık barı, haptik testi veya çubuk kalibrasyonu içermez.

| Özellik | Sony PS Accessories (Standart `0x0CE6`) | `webGG` Kademe 1 (Saf WebHID — Sıfır Ekstra İzin) | `webGG` Kademe 2 (Aşamalı Web Audio USB 4-Ch) | Kademe 3 (Araştırılan Yerel Köprü / DSX) |
| :--- | :---: | :---: | :---: | :---: |
| **Çapraz Platform (Windows + Linux Chrome)** | Yalnızca Windows | **Evet (USB + BT)** | **Evet (USB)** | Yalnızca Windows yerel servis |
| **Firmware & BDM Donanım Bilgisi (`0x20`, `0x09`)** | Kısıtlı (FW sürümü) | **Tam (`BDM-010..060`, FW, MAC, Seri, Renk)** | — | Tam |
| **Canlı Giriş, Multitouch, IMU & Drift Analizi** | Hayır | **Tam (6-eksen IMU `0x05` kalibreli, 2-parmak, dairesellik %)** | — | Tam |
| **Adaptive Triggers (7 DSP Modu + Preset)** | Hayır | **Tam (USB + BT)** | — | Tam + UDP `6969` oyun modları |
| **Lightbar RGB, Player 5-LED, Mute LED** | Hayır | **Tam (USB + BT)** | — | Tam |
| **HID Rumble & Ses/Mikrofon Seviye + Yönlendirme** | Hayır | **Tam (`0x02` / `0x31`)** | — | Tam |
| **Gerçek 4-Kanal Voice-Coil HD Haptik & Hoparlör Testi** | Hayır | DSP Test Tonu (`0x80` opsiyonel) | **Tam (`AudioContext.setSinkId` + `ChannelMerger(4)` Ch 3–4)** | WASAPI Process Loopback + BT SBC/Opus |
| **Çubuk Merkez/Menzil Kalibrasyonu (`0x80`–`0x83`)** | Hayır | **Evet (USB, varsayılan kilitli `SafetyFirewall` + çift onay)** | — | — |
| **Oyun İçi XInput / DS4 Sanal Kontrolcü Emülasyonu** | Hayır | Tarayıcıdan mümkün değil (OS sürücüsü gerekir) | — | **Nefarius VirtualPad + HidHide** |
| **Firmware Güncelleme / Bootloader Yazımı** | Evet | **KESİNLİKLE YASAK (`AGENTS.md`)** | — | — |
