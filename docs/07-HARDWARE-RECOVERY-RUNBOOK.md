# 07 — Donanım Kurtarma ve Operasyon Runbook'u

**Tarih:** 2026-12-09  
**Kapsam:** Faz 0 (`apps/lab`) ve tüm sonraki dalgalarda canlı USB/2.4 GHz donanım sorunları, yarım kalan flash yazımları ve işletim sistemi çakışmaları için adım adım müdahale kılavuzu.

---

## 1. Senaryo A — Apex Pro TKL Wireless Gen 3 Flash Yazımı Yarıda Kesilirse

> **Kural:** `webGG`, 24 blokluk (12.288 B) flash yazımı sırasında herhangi bir blokta NACK veya 5000 ms zaman aşımı alırsa işlemi **derhal durdurur**, otomatik retry veya istenmemiş rollback yapmaz, yeni `E6`/`A6` doğrulama göndermez ve IndexedDB'deki orijinal yedek kimliğini (UUID + SHA-256) ekranda gösterir.

> **Faz 0 (`apps/lab`) Kapsam Notu:** `apps/lab` şu anda IndexedDB'deki 12.288 B yedekler için **çevrimdışı SHA-256 + Schema 19 CRC-32 bütünlük doğrulaması ve 100-tuş ISO UK keymap incelemesi** (`verifyBackupById` / `inspectBackupById`) sağlar; **Faz 0'da tek tıkla otomatik "Yedeği Slota Geri Yaz (Flash Restore)" butonu HENÜZ bulunmamaktadır.** Bu nedenle Faz 0 `AP-06` testi **yalnızca boş/yedek Slot 5** üzerinde (okunan baytların aynısını geri yazan no-op olarak) yürütülür; günlük Slot 1–2 asla hedef alınmaz. Otomatik tek-tık flash geri yükleme akışı **Faz 1 / Plan #2** kapsamındadır.

### Faz 0 Manuel Kurtarma Adımları (5 Dakika)
1. **Panik Yapmayın & Klavyeyi Fişten Çekmeyin:** Önce ekrandaki **Yedek Kimliğini (Backup UUID)** ve son **Audit Log** hata satırını not alın.
2. **USB-C Kabloya Geçin (`0x1646`):**
   - Kablosuz (`0x1644`) modda yazım klavye (`ns 0x03`) ile alıcı (`ns 0x01`) arasında yarıda kaldıysa, klavyeyi doğrudan **USB-C kablosuyla** bilgisayara bağlayın.
   - `apps/lab` (veya Plan #2'de `apps/web`) üzerinden **USB-C (`0x1646`)** bağlantısını seçin.
3. **Mevcut Slotu Salt-Okunur Kontrol Edin:**
   - Hedef slotu (`ns 0x03, file slot`) salt-okunur okuyun (`0x83`).
   - CRC-32 geçerliyse ve eski profil hâlâ sağlamsa klavye flash'ı bozulmamıştır (yalnızca alıcı önbelleği geride kalmıştır).
4. **Sağlam Slota Geçiş & Faz 0 Manuel Onarım:**
   - **Anında Kullanıma Dönüş:** Klavyenin donanım OLED menüsünden (ses tekerleği yanındaki menü tuşuna ~4 sn basılı tutarak) başka bir sağlam profil slotuna (ör. Slot 1 veya 2) geçin; 5 donanım slotu birbirinden tamamen bağımsızdır.
   - **Yedek Bütünlüğünü Doğrulayın:** `apps/lab` içinde yazma öncesi alınan orijinal 12.288 B yedeği **"Bütünlüğü Doğrula / Çevrimdışı İncele"** (`verifyBackupById` / `inspectBackupById`) ile kontrol ederek SHA-256 ve Schema 19 CRC-32 sağlamlığını teyit edin (IndexedDB'deki yedek korunur).
   - **Faz 0'da Bozuk Slot 5'i Manuel Yenileme:** Faz 0'da `apps/lab` içinde otomatik flash geri yazma butonu olmadığı için, etkilenen Slot 5'i temizlemek üzere (a) geçici olarak SteelSeries GG'yi açıp Slot 5'e temiz/varsayılan bir profil kaydederek klavyeyi (`ns 0x03`) ve alıcı önbelleğini (`ns 0x01, file 0x0F`) eşitleyin (ardından WebHID testine dönmeden GG süreçlerini tekrar kapatın), ya da (b) sağlam Slot 1–2 ile çalışmaya devam edip IndexedDB yedeğini Faz 1 otomatik geri yükleme arayüzü için saklayın.

### Faz 1 / Plan #2 Otomatik Geri Yükleme Yol Haritası (`apps/web`)
- Plan #2 (`packages/drivers` + `apps/web`) ile `WebGGLocalStore.verifyAndRestoreBackup()` çıktısı doğrudan kontrollü tek-tık **"Yedekten Slota Geri Yükle"** akışına bağlanacaktır:
  1. Önce USB-C (`0x1646`) üzerinden hedef slota geri yazım (`02` → 24× `03` → `A6` → tam 12.288 B readback karşılaştırması).
  2. Ardından 2.4 GHz dongle (`0x1644`) üzerinden klavye (`ns 0x03, file slot`) + alıcı önbelleği (`ns 0x01, file 10+slot`) eşitlemesi (`E6` → tam readback).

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
   - Fareyi hareket ettirin veya klavyede bir tuşa basıp cihazı uyandırın; `0xD2` pil sorgusunda **`[0x40, 0xFF, ...]`** *(canlı Aerox 5 `0x1852` kanıtı: `40 ff 31 31 2e 34 ...`, bayt `2..5` eski FW `"11.4"` kuyruğu)* veya **`[0xD2, 0xFF, ...]`** yanıtı uykuda NACK (`connected_sleeping`) anlamına gelir (hata değil).
4. **Kablo + Dongle Aynı Anda Takılıyken Dongle'a Yazma Denemesi:**
   - Cihaz USB-C kabloyla takılıyken 2.4 GHz radyoyu kapatır; aktif taşıyıcıyı **USB-C**'ye alın veya kabloyu çıkarın.

---

## 3. Senaryo C — Aerox 3 Gen 2 / Aerox 5 Geçici RAM Testi Sonrası Eski Ayarlara Dönüş

- Faz 0'da `11 00` / `51 00` (Flash Save) gönderilmeden yapılan canlı DPI/polling testleri yalnızca geçici RAM'dedir.
- Eski ayarlarınıza anında dönmek için farenin altındaki güç anahtarını kapatıp 3 saniye sonra yeniden açın (kablolu modda USB-C'yi çıkarıp takın).

---

## 4. Senaryo D — Linux Chrome `Permission Denied` Hatası *(Windows Sonrası Faz)*

1. Tarayıcının Snap veya Flatpak değil, **native `.deb` / `.rpm` Google Chrome** olduğunu doğrulayın.
2. `/etc/udev/rules.d/99-steelseries-webgg.rules` dosyasını oluşturun *(Dalga 3 Linux fazında `docs/99-steelseries-webgg.rules` şablonu olarak depoya eklenecektir)*:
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
