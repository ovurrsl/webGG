# webGG — SteelSeries Sensei Pro & Rival Pro (8K UWB) Tam Entegrasyon Tasarım Dokümanı

**Tarih:** 2026-12-12  
**Dal / İzole Çalışma Alanı:** `feat/sensei-rival-pro-8k` (`C:\Users\ovurr\Desktop\webGG-sensei-rival`)  
**Hedef Monorepo:** `webGG` (`@webgg/transport`, `@webgg/core`, `@webgg/drivers`, `@webgg/ui`, `@webgg/web`, `@webgg/lab`)  
**Mimari & Güvenlik Sınırı:** `%100 Saf Tarayıcı (Statik PWA)` + Değişmez Anti-Brick Donanım Sınırı (`0x1881` / `0x1883` Bootloader PID engeli, `0x01/0x02/0x03/0x2C/0x3D/0x84/0xFD` DFU & Factory Reset engeli, otomatik DPI geçişlerinde 0 Flash aşınması).

---

## 1. Kapsam ve Onaylanan `/grill-me` Kararları

1. **Tek `webGG` Monorepo Entegrasyonu (İzole Worktree):** Ayrı bir uygulama oluşturulmaz; tüm protokol, güvenlik, sürücü, Liquid Glass Spatial HUD stüdyo ve tanılama özellikleri doğrudan `webGG` paketlerine `feat/sensei-rival-pro-8k` dalında eklenir.
2. **Sıfır Firmware / Bootloader Yazımı (Anti-Brick Kuralı):**
   - `0x1881` (Base Station Bootloader) ve `0x1883` (8K Travel Dongle Bootloader) PID'leri `BOOTLOADER_PIDS` kümesine eklenir (`BOOTLOADER_PID_BLOCKED`).
   - `SafetyFirewall` içinde `0x01` (`fw_reset`), `0x02` (`fw_erase`), `0x03` (`fw_write_block`), `0x2C` (`polling_rate_highest` DFU hazırlığı), `0x3D` (`fallback_mode`), `0x84` (`fw_crc`) ve `0xFD` (`factory_reset`) komutları koşulsuz `FORBIDDEN_OPCODE` olarak reddedilir.
3. **Paylaşımlı 3-PID Otomatik Model Çözümleme + `?preview=ui` Çift Vitrin Kartı:**
   - Donanım PID'leri: `0x1880` (`baseStation` — UWB Baz İstasyonu + yedek batarya şarj yuvası), `0x1882` (`wireless` — 8K UWB Travel Dongle), `0x1884` (`wired` — Doğrudan USB-C Kablolu).
   - Gerçek WebHID bağlantısında `0xC4` (`0 = Sensei Pro`, `1 = Sensei Pro Mini`, `2 = Rival Pro`, `3 = Rival Pro Mini`) ve `0xC3` (`0 = Siyah`, `1 = Beyaz`) okunarak başlık ve ürün görseli (`sensei-pro-black/white.webp`, `rival-pro-black/white.webp`) canlı güncellenir.
   - `?preview=ui` modunda `Donanım` (`Overview`) vitrininde hem **Sensei Pro** (`0x1880` Baz İstasyonu) hem **Rival Pro** (`0x1882` 8K Dongle) kartları ayrı ayrı sergilenir.
4. **Tam 8K Donanım + Saf-Tarayıcı Pro Stüdyo Paketi:**
   - **Donanım Özellikleri:** 1–5 kademe `1..65.000 DPI` (`>42.000` Overdrive rozeti + bağımsız X/Y), bağımsız `0.7..1.7 mm` (`0.1 mm` adım) Lift-Off & Landing Distance, 5 performans profili (`125..8000 Hz` UWB Polling + `125..8000 Hz` Sensör Rapor Hızı, `reportHz <= pollingHz`, 8K modda 9k overpolling), `SuperSync` harmonik ön-ayarları + `0..20 ms` Tıklama Tepki Süresi (`0x9C/0x1C`), `Motion Sync` (`0x98/0x18`), `LAN Mode` (`0x9A/0x1A`), `Max Performance` (`0x9B/0x1B`), `Scroll Jump Protection` (`100..1500 ms`, `0x96/0x16`), `Low Power / High Efficiency` (`5..20%` eşik + `125..1000 Hz` düşürme, `0x99/0x19`), `Sleep Timer` (`1..20 dk`, `0xA9/0x29`), `Base Station LED` (`0=Polling, 1=Pil, 2=Kapalı`, `0xA5/0x25`), Çift Fare + Baz İstasyonu Yedek Pil telemetrisi (`0x92`), 8-tuş atama + gizli kodlar (`0` Devre Dışı, `7/8` Fare Tuş 7/8, `51/52` Yatay Kaydırma) + **4-Tuş Donanım Kısayolu (`keyCodes[0..3]`)** (`0xAA/0x2A`), `0xFFC1` canlı olayları (`0x12`, `0x2E`, `0x2F`, `0x3C`) ve açık kullanıcı onaylı `0x09` Onboard Flash Kayıt.
   - **Saf-Tarayıcı Pro Araçları:** Raw-Input **Sensitivity Matcher** (`unadjustedMovement: true` 360° kalibrasyon + tek tık `0x34` RAM uygulama), Flash-korumalı **Smart / Game Menu DPI** (RAM-only `0x34`, sıfır `0x09` spam), **İzleme / Angle-Snapping (`0..10`) / Rotasyon (`-45°..+45°`) / İvme Test Tuvali**, **8000 Hz Polling / Jitter / Çift-Tık Tanılama Laboratuvarı**, **QuickSet Sahne** entegrasyonu (`FPS`, `Üretkenlik`, `Sessiz`) + **JSON Profil Yedekleme/İçe Aktarma**, ve `@webgg/lab` Faz 0-C kılavuzlu test koşucuları.

---

## 2. WebHID Protokol Çerçeveleme Özeti (`VID = 0x1038`)

- **Kontrol Kanalı (`0xFFC0 / 0x0001`, `Report ID = 0x00`, 64 Bayt):**
  - İstek (`Output`): `Byte[0] = opcode`, `Byte[1..63] = payload`.
  - Yanıt (`Input`): `Byte[0] = echoedOpcode`, `Byte[1] = status (0x00)`, **`Byte[2..63] = payload`**.
- **Asenkron Olay Kanalı (`0xFFC1 / 0x0001`, `Report ID = 0x00`, 64 Bayt Input):**
  - `Byte[0] = eventCode` (`0x12` pil `[mouse%, chg, dock%]`, `0x2E` aktif DPI indeksi, `0x2F` aktif performans indeksi, `0x3C` bağlantı durumu), **`Byte[1..63] = payload`**.
- **Hız Kod Tablosu (`0xAD / 0x2D`):** `0 = 8000 Hz`, `1 = 4000 Hz`, `2 = 2000 Hz`, `3 = 1000 Hz`, `4 = 500 Hz`, `5 = 250 Hz`, `6 = 125 Hz` (High Efficiency `0x19` ek olarak `7 = 125 Hz` kabul eder).
- **Kural:** `0x1A` (LAN Mode), `0x19` (High Efficiency) ve `0x2D` (Performans Hızı) yazımlarından sonra en az `100 ms` donanım yerleşme aralığı beklenir.
