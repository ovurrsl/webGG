# 06 — BYOS (Kendi Depolamanı Getir) ve Tarayıcı Depolama Araştırma Raporu

**Tarih:** 2026-12-09 *(Güncelleme: 2026-12-12)*  
**Durum:** Hem Seçenek 3 (`LocalDirectorySyncProvider` — Chrome File System Access API, sıfır OAuth, SHA-256 doğrulamalı) hem de **Hibrit Google Drive BYOS (`GoogleDriveSyncProvider`: profiller gizli `drive.appdata` `appDataFolder`, Moments `.webm` klipleri & görseller görünür `drive.file` `webGG/Moments` + `webGG/Media` resumable upload)** `packages/core/src/storage/google-drive-sync.ts`, `Settings -> Profil Yedeği (.JSON)` ve `Moments` içinde **UYGULANDI**.

---

## 1. Amaç

`webGG` kullanıcılarına kendi sunucumuzu işletmeden (\$0 altyapı maliyeti, sıfır saklanan kullanıcı verisi, sıfır merkezi veritabanı saldırı yüzeyi) çoklu bilgisayar arasında profil/yedek senkronizasyonu sunmak istersek hangi tarayıcı-taraflı (**BYOS — Bring Your Own Storage**) seçeneklerin mümkün olduğunu, teknik sınırlarını ve hukuki/güvenlik etkilerini belgelemek.

---

## 2. Temel Yerel Katman: Chrome `IndexedDB` ve `navigator.storage.persist()`

İlk aşamada tüm 12.288 B klavye profil yedekleri, yerel ayarlar ve donanım Audit Log'u (varsayılan son `1000` kayıt — `WebGGLocalStore.maxAuditEntries`) yalnızca kullanıcının tarayıcısındaki **`IndexedDB`** (`WebGGLocalStore`) içinde tutulur.

- **Faz 0 Canlı Windows Chrome Doğrulaması (`AP-02` PASS):** Gerçek `0x1644` (Apex Pro TKL Gen 3 ISO UK) Slot 2 okuması sırasında `navigator.storage.persist()` sonucu **`Korumalı` (`persisted = true`)** olarak doğrulanmış, `"Default 1"` (`Schema 19`, IEEE CRC-32 `0xd62cc281`) 12.288 B ham profil yedeği `IndexedDB`'ye yazılmış ve **SHA-256 + Schema 19 bütünlük doğrulaması** başarıyla geçmiştir. Ayrıca `apps/lab` bu yedekler üzerinde WebHID bağlantısı gerektirmeyen **çevrimdışı SHA-256 / CRC-32 doğrulama ve 100-tuş ISO UK keymap incelemesi** sunar.
- **Varsayılan vs. Kalıcı Mod:** Chrome varsayılan olarak "best-effort" modunda çalışır (disk kritik seviyede dolarsa en az kullanılan origin'leri LRU sırasıyla silebilir). Masaüstü Windows/Linux Chrome'da bu pratikte çok nadirdir; yine de `navigator.storage.persist()` çağrısı yapılarak origin'in otomatik silme (eviction) listesinden tamamen çıkarılması sağlanır.
- **PWA Avantajı:** Uygulama Chrome'dan masaüstü PWA olarak kurulduğunda veya sık kullanıldığında Chrome `navigator.storage.persist()` talebini kullanıcıya ekstra onay kutusu bile göstermeden otomatik onaylar.
- **Kota:** Masaüstü Chrome tek bir origin'e toplam disk alanının ~%60'ına kadar izin verir; `navigator.storage.estimate()` ile doluluk izlenir ve `QuotaExceededError` güvenle yakalanır.
- **Not:** Kullanıcı tarayıcı ayarlarından *"Site verilerini temizle"* derse veya Chrome profilini silerse yerel IndexedDB verileri yine de silinir — bu nedenle ileriki fazlarda isteğe bağlı dışa/içe aktarma veya BYOS senkronu değerlidir.

---

## 3. BYOS Alternatiflerinin Karşılaştırması (Sıfır Sunucu, Sıfır Saklanan Veri)

| Kriter | 1. Google Drive — `drive.appdata` | 2. Google Drive — `drive.file` | 3. Chrome File System Access API | 4. GitHub Gist API |
| :--- | :--- | :--- | :--- | :--- |
| **Veri Nerede Durur?** | Kullanıcının kendi Drive'ında **gizli uygulama klasörü** (`appDataFolder`) | Kullanıcının kendi Drive'ında **görünür** `webGG` dosyaları | Kullanıcının bilgisayarındaki seçtiği **yerel klasör** (ör. mevcut Google Drive / OneDrive masaüstü klasörü!) | Kullanıcının kendi GitHub hesabında özel (secret) Gist |
| **Sunucu Maliyeti & Saklanan Veri** | **\$0 / Sıfır veri** | **\$0 / Sıfır veri** | **\$0 / Sıfır veri** | **\$0 / Sıfır veri** |
| **Google OAuth Doğrulama Seviyesi** | **Non-Sensitive** *(pahalı yıllık CASA denetimi GEREKMEZ)* | **Non-Sensitive** *(pahalı yıllık CASA denetimi GEREKMEZ)* | **OAuth YOK / Google Cloud YOK** | GitHub PAT veya OAuth App |
| **Kullanıcı Diğer Dosyalarına Erişim** | **Yok** (diğer dosyaları asla göremez) | **Yok** (yalnızca `webGG`'nin oluşturduğu/seçilen dosyalar) | **Yok** (yalnızca kullanıcının seçtiği tek klasör) | Yalnızca Gist alanı |
| **Çapraz Bilgisayar Senkronu** | Evet (doğrudan tarayıcıdan) | Evet (doğrudan tarayıcıdan) | Kullanıcının masaüstü Drive/OneDrive/Syncthing uygulaması üstünden | Evet (Git geçmişiyle birlikte) |
| **Tarayıcı Uyumu** | Tüm tarayıcılar | Tüm tarayıcılar | Chromium tarayıcıları (Chrome, Edge, Brave, Opera — **WebHID ile birebir aynı tarayıcı seti!**) | Tüm tarayıcılar |
| **İkili (12 KB Binary) Profil Desteği** | Doğrudan ham binary | Doğrudan ham binary | Doğrudan ham binary | Metin/JSON tabanlı (binary için Base64 gerekir) |
| **Başlıca Kısıt / Risk** | • Saf SPA'da Access Token **60 dk** geçerlidir (refresh token verilmez; kaydetme anında sessiz/tek-tık yenileme gerekir).<br>• Halka açık yayında Google Cloud **Marka Doğrulaması** (Gizlilik Politikası + alan adı + kısa demo video) gerekir.<br>• Kullanıcı dosyaları Drive UI'da göremez; uygulamayı Google hesabından kaldırırsa klasör silinir. | • Aynı **60 dk** SPA token sınırı ve halka açık **Marka Doğrulaması**.<br>• Kullanıcı Drive'da dosyayı yanlışlıkla silebilir/düzenleyebilir (CRC + Zod doğrulamasıyla korunur). | • Bilgisayarında yerel senkron klasörü (Google Drive / OneDrive / iCloud / Dropbox) kurulu olmayan kullanıcıda yalnızca yerel disk yedeği olur. | • Genel son kullanıcıya değil, geliştirici kitleye hitap eder. |

---

## 4. Gizlilik, KVKK ve CSP Etkisi

- **Lazy-Load Kuralı:** Google Identity Services (`accounts.google.com/gsi/client`) betiği sayfa açılışında **asla** yüklenmez; yalnızca kullanıcı ayarlarda *"Google Drive ile Eşitle"* butonuna bilinçli olarak bastığında dinamik yüklenir.
- **Varsayılan Sıfır İz:** Drive bağlamayan kullanıcılar için sıfır 3. parti ağ isteği, sıfır çerez ve sıfır KVKK kişisel veri işlemi korunur.
- **CSP ve COOP Uyumu:** İleride Google Drive popup girişine izin verilebilmesi için HTTP başlıklarında `Cross-Origin-Opener-Policy: same-origin-allow-popups` seçilmiştir (böylece ileride popup akışı kırılmaz). Drive eklentisi etkinleştirilirse CSP'ye yalnızca gerekli Google origin'leri (`accounts.google.com`, `www.googleapis.com`) eklenir.
- **Halka Açık Yayın Notu:** Google Cloud OAuth Marka Doğrulaması için kamuya açık sade bir **Gizlilik Politikası** sayfası gerekir (*"webGG hiçbir sunucu işletmez; verileriniz yalnızca tarayıcınızda veya izninizle kendi Google Drive'ınızda saklanır"*).

---

## 5. İlerisi İçin Önerilen Mimari Yol (Karar Verildiğinde)

Temel donanım fazları (Faz 0 ve Dalga 1–2) tamamlandıktan sonra kullanıcı bulut senkronu eklemek isterse, `packages/core` içinde soyut bir **`ISyncProvider`** arayüzü (tıpkı `ITransport` gibi) tanımlanabilir:
1. `LocalDirectorySyncProvider` *(File System Access API — sıfır OAuth, Chromium'da anında çalışır)*
2. `GoogleDriveSyncProvider` *(GIS Token Client + `drive.file` veya `drive.appdata` — isteğe bağlı opsiyonel modül)*
3. *(İsteğe bağlı)* Yükleme öncesi **Web Crypto API (AES-GCM)** ile istemci taraflı parola korumalı şifreleme seçeneği.
