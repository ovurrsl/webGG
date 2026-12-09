# 07 — Donanım Kurtarma ve Operasyon Runbook'u

**Tarih:** 2026-12-09  
**Kapsam:** Faz 0 (`apps/lab`) ve tüm sonraki dalgalarda canlı USB/2.4 GHz donanım sorunları, yarım kalan flash yazımları ve işletim sistemi çakışmaları için adım adım müdahale kılavuzu.

---

## 1. Senaryo A — Apex Pro TKL Wireless Gen 3 Flash Yazımı Yarıda Kesilirse

> **Kural:** `webGG`, 24 blokluk (12.288 B) flash yazımı sırasında herhangi bir blokta NACK veya 5000 ms zaman aşımı alırsa işlemi **derhal durdurur**, otomatik retry veya istenmemiş rollback yapmaz, yeni `E6`/`A6` doğrulama göndermez ve IndexedDB'deki orijinal yedek kimliğini (UUID + SHA-256) ekranda gösterir.

### Kurtarma Adımları (5 Dakika)
1. **Panik Yapmayın & Klavyeyi Fişten Çekmeyin:** Önce ekrandaki **Yedek Kimliğini (Backup UUID)** ve son **Audit Log** hata satırını not alın.
2. **USB-C Kabloya Geçin (`0x1646`):**
   - Kablosuz (`0x1644`) modda yazım klavye (`ns 0x03`) ile alıcı (`ns 0x01`) arasında yarıda kaldıysa, klavyeyi doğrudan **USB-C kablosuyla** bilgisayara bağlayın.
   - `apps/lab` (veya `apps/web`) üzerinden **USB-C (`0x1646`)** bağlantısını seçin.
3. **Mevcut Slotu Salt-Okunur Kontrol Edin:**
   - Hedef slotu (`ns 0x03, file slot`) salt-okunur okuyun (`0x83`).
   - CRC-32 geçerliyse ve eski profil hâlâ sağlamsa klavye flash'ı bozulmamıştır (yalnızca alıcı önbelleği geride kalmıştır).
4. **IndexedDB Yedeğinden Geri Yükleyin:**
   - Yazma öncesi otomatik alınmış orijinal 12.288 B yedeği (SHA-256 ve Schema 19 doğrulanmış) seçin ve önce USB-C üzerinden hedef slota geri yazın (`02` → 24× `03` → `A6` → tam readback).
   - Ardından USB-C kabloyu çıkarıp 2.4 GHz dongle (`0x1644`) üzerinden aynı orijinal yedeği slot'a yazarak **alıcı önbelleğini (`ns 0x01, file 10+slot`)** de eşitleyin.
5. **Diğer Slotlara Geçiş (Acil B Planı):**
   - Klavyenin donanım OLED menüsünden (ses tekerleği yanındaki menü tuşuna ~4 sn basılı tutarak) başka bir sağlam profil slotuna (ör. Slot 1 veya 2) geçebilirsiniz; 5 donanım slotu birbirinden bağımsızdır.

---

## 2. Senaryo B — Windows Chrome'da Cihaz Yanıt Vermiyor / Zaman Aşımı (Timeout)

### Kök Neden Kontrol Listesi
1. **SteelSeries GG Çakışması (En Sık Neden):**
   - PowerShell'de kontrol edin: `Get-Process SteelSeries* -ErrorAction SilentlyContinue`
   - `SteelSeriesGG.exe`, `SteelSeriesEngine.exe`, `SteelSeriesPrism.exe`, `SteelSeriesGGClient.exe` süreçlerinden herhangi biri çalışıyorsa sistem tepsisinden tamamen çıkın ve yeniden kontrol edin.
2. **Yanlış HID Kanalı / Çift Koleksiyon:**
   - `chrome://device-log` sekmesini açın (**HID** filtresi seçili).
   - Seçilen cihazın `usagePage = 0xFFC0`, `usage = 0x0001` olduğunu ve `Open` hatası vermediğini doğrulayın.
3. **Kablosuz Uyku Modu:**
   - Fareyi hareket ettirin veya klavyede bir tuşa basıp cihazı uyandırın; `0xD2` pil sorgusunda `[D2, FF, ...]` yanıtı uykuda NACK anlamına gelir (hata değil).
4. **Kablo + Dongle Aynı Anda Takılıyken Dongle'a Yazma Denemesi:**
   - Cihaz USB-C kabloyla takılıyken 2.4 GHz radyoyu kapatır; aktif taşıyıcıyı **USB-C**'ye alın veya kabloyu çıkarın.

---

## 3. Senaryo C — Aerox 3 Gen 2 / Aerox 5 Geçici RAM Testi Sonrası Eski Ayarlara Dönüş

- Faz 0'da `11 00` / `51 00` (Flash Save) gönderilmeden yapılan canlı DPI/polling testleri yalnızca geçici RAM'dedir.
- Eski ayarlarınıza anında dönmek için farenin altındaki güç anahtarını kapatıp 3 saniye sonra yeniden açın (kablolu modda USB-C'yi çıkarıp takın).

---

## 4. Senaryo D — Linux Chrome `Permission Denied` Hatası *(Windows Sonrası Faz)*

1. Tarayıcının Snap veya Flatpak değil, **native `.deb` / `.rpm` Google Chrome** olduğunu doğrulayın.
2. `/etc/udev/rules.d/99-steelseries-webgg.rules` dosyasını oluşturun:
   ```udev
   SUBSYSTEM=="hidraw", ATTRS{idVendor}=="1038", MODE="0660", TAG+="uaccess"
   ```
3. Kuralları yenileyin ve USB alıcıyı/kabloyu çıkarıp tekrar takın:
   ```bash
   sudo udevadm control --reload-rules && sudo udevadm trigger
   ```
4. `chrome://device-log` üzerinde erişim hatası kalmadığını doğrulayın.

---

## 5. Blameless Post-Mortem Şablonu (Beklenmeyen Donanım Hatası İçin)

Her beklenmeyen NACK, zaman aşımı veya CRC uyuşmazlığında şu 4 alan kaydedilmeden konu kapatılmaz:
1. **Cihaz & Taşıyıcı:** PID (`0x1644`/`0x1646`/`0x1890` vb.), işletim sistemi, tarayıcı sürümü, firmware sürümü.
2. **Ham Paket Günlüğü:** Audit Log'dan alınan son giden/gelen hex paketleri ve zaman damgaları (UTC).
3. **Kök Neden:** Zamanlama, yanlış paket boyutu, uyku NACK'ı, GG çakışması veya firmware farkı.
4. **Kalıcı Önlem:** `Vitest` içine eklenen regresyon testi (aynı paket dizisi `MockTransport` ile simüle edilir).
