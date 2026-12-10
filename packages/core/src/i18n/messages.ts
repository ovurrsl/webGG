export type Locale = "tr" | "en";

const TR_MESSAGES = {
  "app.title": "webGG — Faz 0 Donanım Doğrulama Laboratuvarı",
  "app.subtitle": "Saf WebHID · Sıfır Sunucu · Salt-Okunur Varsayılan",
  "app.languageToggle": "Dil",
  "app.readOnlyBadge": "Salt-Okunur Mod",
  "app.writeUnlockedBadge": "Yazma Kilidi Açık",

  "unsupported.title": "Bu Tarayıcı WebHID Desteklemiyor",
  "unsupported.body":
    "webGG doğrudan USB donanımıyla haberleşmek için WebHID API kullanır. Safari ve Firefox WebHID desteklemez. Lütfen Windows, Linux veya macOS üzerinde Chromium tabanlı bir tarayıcı (Google Chrome, Microsoft Edge, Brave veya Opera) ile açın.",
  "unsupported.note":
    "İlk aşamada Demo Modu yoktur; öncelikli test ortamı Windows Google Chrome'dur.",

  "ggWarning.title": "Windows Test Ön Koşulu — SteelSeries GG Kapalı Olmalı",
  "ggWarning.body":
    "Canlı WebHID testinden önce SteelSeriesGG.exe, SteelSeriesEngine.exe ve SteelSeriesPrism.exe süreçlerinin tamamen kapalı olduğundan emin olun; aksi halde 0xFFC0 kanalında paket çakışması oluşur.",

  "connect.controlButton": "Kontrol Hattı Bağla (0xFFC0)",
  "connect.asyncButton": "Olay Hattı Dinle (0xFFC1)",
  "connect.novaSyncButton": "Nova Pro / Arena 9 COL02 Bağla (0xFF00)",
  "connect.refreshGranted": "İzinli Cihazları Tara",
  "connect.empty": "Henüz bağlı SteelSeries HID arayüzü yok. Yukarıdaki butonlarla cihaz seçin.",

  "device.connectedCount": "{count} mantıksal cihaz bağlı",
  "device.rawHandleCount": "{count} ham HID kanalı açık",
  "device.activeTransport": "Aktif Taşıyıcı",
  "device.modeWired": "USB-C Kablo",
  "device.modeWireless": "2.4 GHz Dongle",
  "device.modeBaseStation": "Baz İstasyonu",
  "device.cacheWarning":
    "Uyarı: USB-C ile yapılan Gen 3 flash yazımları dongle önbelleğini (ns 0x01) güncellemez. Aktif taşıyıcıdan profili yeniden okuyun.",
  "device.descriptorHeading": "HID Descriptor Özeti",
  "device.rawHandlesRegionLabel": "Bağlı ham HID kanalları tablosu",

  "bench.title": "Kılavuzlu Faz 0 Test Tezgahı",
  "bench.writeLockLabel": "Lab Yazma Kilidini Aç (Dikkatli Kullanın)",
  "bench.writeLockedHint":
    "Yazma testleri varsayılan olarak kilitlidir. Önce tüm salt-okunur testleri doğrulayın.",
  "bench.flagAerox3Writes": "Aerox 3 Yazma Testleri",
  "bench.flagApexRamWrites": "Apex Gen 3 RAM Testleri",
  "bench.flagApexFlashNoOp": "Apex Slot 5 No-Op Flash",
  "bench.aerox3Title": "Aerox 3 Wireless Gen 2 (0x1890 / 0x1892)",
  "bench.aerox3Fw": "A3-01: Firmware Oku (90/D0 00)",
  "bench.aerox3Battery": "A3-02: Pil Oku (92/D2)",
  "bench.aerox3PollRead": "A3-03: Polling Oku (AB/EB)",
  "bench.aerox3ButtonsRead": "A3-04: Tuş Haritası Oku (AA/EA)",
  "bench.aerox3DpiRead": "A3-04b: DPI Okuma Yokla (AD/ED)",
  "bench.aerox3DpiRam": "A3-05: Canlı RAM DPI Testi (Save Yok)",
  "bench.aerox3PollWrite": "A3-06: Polling Rate Yaz 1000 Hz + 300ms Bekle (2B/6B)",
  "bench.aerox3FlashSave": "A3-07: Flash Kayıt Gönder (11 00 / 51 00)",
  "bench.apexTitle": "Apex Pro TKL Gen 3 ISO UK (0x1644 / 0x1646)",
  "bench.apexConnBat": "AP-01: Bağlantı (BC) & Pil (D2/92)",
  "bench.apexReadSlot2": "AP-02/03: Slot 2 Profil + CRC-32 + ISO UK Oku (0x0C / 0x02)",
  "bench.apexOledRam": "AP-04: Geçici OLED Deseni & Geri Yükle (4A/4B)",
  "bench.apexLiveActuation": "AP-05: Canlı Actuation Testi & Slot 2 Geri Yükle (6F/2F)",
  "bench.apexSlot5NoOp": "AP-06: Slot 5 Yedekli No-Op Flash Doğrulama (E6/A6)",
  "bench.wave2Title": "Faz 0-B — Aerox 5 & Arctis Nova Pro (Salt-Okunur)",
  "bench.aerox5Battery": "Aerox 5 Pil Oku (92/D2)",
  "bench.novaStatus": "Nova Pro Çift Pil & Durum (0x06 B0)",
  "bench.novaVolume": "Nova Pro Tekerlek Sesi (0x06 20)",

  "storage.title": "Yerel Depolama (IndexedDB), Yedekler ve Audit Log",
  "storage.persistStatus": "Kalıcı Depolama (storage.persist)",
  "storage.persistedYes": "Korumalı",
  "storage.persistedNo": "Best-Effort",
  "storage.backupsHeading": "Schema 19 Yedekleri (SHA-256 Doğrulamalı)",
  "storage.noBackups": "Henüz kayıtlı profil yedeği yok.",
  "storage.verifyBackup": "Bütünlüğü Doğrula",
  "storage.inspectBackup": "Offline İncele",
  "storage.closeInspector": "İnceleyiciyi Kapat",
  "storage.inspectorTitle": "Offline Schema 19 / ISO UK Tuş Haritası İnceleyici",
  "storage.inspectorVerified": "SHA-256 & Schema 19 CRC-32 Doğrulandı (Offline)",
  "storage.inspectorError": "Yedek Bütünlük Hatası",
  "storage.inspectorHashMatch": "Non-US #~ (0x32) Eşleşmeleri",
  "storage.inspectorBackslashMatch": "Non-US \\| (0x64) Eşleşmeleri",
  "storage.inspectorNoMatch": "Bulunamadı",
  "storage.inspectorTableHeading": "100 Konumlu Ana Tuş Haritası (Ofset 48..547)",
  "storage.inspectorZoneAnalog": "Analog",
  "storage.inspectorZoneDigital": "Dijital/Özel",
  "storage.auditHeading": "Kalıcı Donanım Audit Log",
  "storage.auditRegionLabel": "Kalıcı donanım audit log tablosu",
  "storage.noAudit": "Henüz kaydedilmiş olay yok.",
  "storage.packetsHeading": "Canlı HID Paket Akışı (RAM)",
  "storage.packetsRegionLabel": "Canlı HID paket akışı günlüğü",
  "storage.clearPackets": "Canlı Akışı Temizle",
  "storage.runbookHint":
    "Yarım kalan flash yazımı veya timeout durumunda docs/07-HARDWARE-RECOVERY-RUNBOOK.md adımlarını izleyin.",
} as const;

export type MessageKey = keyof typeof TR_MESSAGES;

const EN_MESSAGES: Record<MessageKey, string> = {
  "app.title": "webGG — Phase 0 Hardware Verification Lab",
  "app.subtitle": "Pure WebHID · Zero Server · Read-Only by Default",
  "app.languageToggle": "Language",
  "app.readOnlyBadge": "Read-Only Mode",
  "app.writeUnlockedBadge": "Write Unlock Active",

  "unsupported.title": "WebHID Is Not Supported in This Browser",
  "unsupported.body":
    "webGG uses the WebHID API to communicate directly with USB hardware. Safari and Firefox do not support WebHID. Please open this app in a Chromium-based browser (Google Chrome, Microsoft Edge, Brave, or Opera) on Windows, Linux, or macOS.",
  "unsupported.note":
    "Demo Mode is disabled in Phase 0; primary verification target is Windows Google Chrome.",

  "ggWarning.title": "Windows Pre-Test Prerequisite — Close SteelSeries GG",
  "ggWarning.body":
    "Before live WebHID tests, ensure SteelSeriesGG.exe, SteelSeriesEngine.exe, and SteelSeriesPrism.exe are completely closed to prevent packet contention on the 0xFFC0 channel.",

  "connect.controlButton": "Connect Control Channel (0xFFC0)",
  "connect.asyncButton": "Listen Event Channel (0xFFC1)",
  "connect.novaSyncButton": "Connect Nova Pro / Arena 9 COL02 (0xFF00)",
  "connect.refreshGranted": "Scan Granted Devices",
  "connect.empty":
    "No SteelSeries HID interfaces connected yet. Choose a device using the buttons above.",

  "device.connectedCount": "{count} logical devices connected",
  "device.rawHandleCount": "{count} raw HID channels open",
  "device.activeTransport": "Active Transport",
  "device.modeWired": "USB-C Wired",
  "device.modeWireless": "2.4 GHz Dongle",
  "device.modeBaseStation": "Base Station",
  "device.cacheWarning":
    "Warning: Gen 3 USB-C flash writes do not update the dongle cache (ns 0x01). Re-read the profile from the active transport.",
  "device.descriptorHeading": "HID Descriptor Summary",
  "device.rawHandlesRegionLabel": "Connected raw HID channels table",

  "bench.title": "Guided Phase 0 Test Bench",
  "bench.writeLockLabel": "Enable Lab Write Unlock (Use Carefully)",
  "bench.writeLockedHint": "Write tests are locked by default. Verify all read-only tests first.",
  "bench.flagAerox3Writes": "Aerox 3 Writes",
  "bench.flagApexRamWrites": "Apex Gen 3 RAM",
  "bench.flagApexFlashNoOp": "Apex Slot 5 No-Op Flash",
  "bench.aerox3Title": "Aerox 3 Wireless Gen 2 (0x1890 / 0x1892)",
  "bench.aerox3Fw": "A3-01: Read Firmware (90/D0 00)",
  "bench.aerox3Battery": "A3-02: Read Battery (92/D2)",
  "bench.aerox3PollRead": "A3-03: Read Polling Rate (AB/EB)",
  "bench.aerox3ButtonsRead": "A3-04: Read Button Map (AA/EA)",
  "bench.aerox3DpiRead": "A3-04b: Probe DPI Readback (AD/ED)",
  "bench.aerox3DpiRam": "A3-05: Live RAM DPI Test (No Save)",
  "bench.aerox3PollWrite": "A3-06: Write Polling 1000 Hz + 300ms Settle (2B/6B)",
  "bench.aerox3FlashSave": "A3-07: Commit Flash Save (11 00 / 51 00)",
  "bench.apexTitle": "Apex Pro TKL Gen 3 ISO UK (0x1644 / 0x1646)",
  "bench.apexConnBat": "AP-01: Connection (BC) & Battery (D2/92)",
  "bench.apexReadSlot2": "AP-02/03: Read Slot 2 Profile + CRC-32 + ISO UK (0x0C / 0x02)",
  "bench.apexOledRam": "AP-04: Temporary OLED Pattern & Restore (4A/4B)",
  "bench.apexLiveActuation": "AP-05: Live Actuation Test & Reload Slot 2 (6F/2F)",
  "bench.apexSlot5NoOp": "AP-06: Slot 5 Backed-Up No-Op Flash Verify (E6/A6)",
  "bench.wave2Title": "Phase 0-B — Aerox 5 & Arctis Nova Pro (Read-Only)",
  "bench.aerox5Battery": "Read Aerox 5 Battery (92/D2)",
  "bench.novaStatus": "Nova Pro Dual Battery & Status (0x06 B0)",
  "bench.novaVolume": "Nova Pro Wheel Volume (0x06 20)",

  "storage.title": "Local Storage (IndexedDB), Backups & Audit Log",
  "storage.persistStatus": "Persistent Storage (storage.persist)",
  "storage.persistedYes": "Protected",
  "storage.persistedNo": "Best-Effort",
  "storage.backupsHeading": "Schema 19 Backups (SHA-256 Verified)",
  "storage.noBackups": "No saved profile backups yet.",
  "storage.verifyBackup": "Verify Integrity",
  "storage.inspectBackup": "Inspect Offline",
  "storage.closeInspector": "Close Inspector",
  "storage.inspectorTitle": "Offline Schema 19 / ISO UK Keymap Inspector",
  "storage.inspectorVerified": "SHA-256 & Schema 19 CRC-32 Verified (Offline)",
  "storage.inspectorError": "Backup Integrity Error",
  "storage.inspectorHashMatch": "Non-US #~ (0x32) Matches",
  "storage.inspectorBackslashMatch": "Non-US \\| (0x64) Matches",
  "storage.inspectorNoMatch": "Not found",
  "storage.inspectorTableHeading": "100-Entry Primary Keymap (Offset 48..547)",
  "storage.inspectorZoneAnalog": "Analog",
  "storage.inspectorZoneDigital": "Digital/Special",
  "storage.auditHeading": "Persistent Hardware Audit Log",
  "storage.auditRegionLabel": "Persistent hardware audit log table",
  "storage.noAudit": "No audit entries recorded yet.",
  "storage.packetsHeading": "Live HID Packet Stream (RAM)",
  "storage.packetsRegionLabel": "Live HID packet stream log",
  "storage.clearPackets": "Clear Live Stream",
  "storage.runbookHint":
    "If a flash write stops mid-way or times out, follow docs/07-HARDWARE-RECOVERY-RUNBOOK.md.",
};

export const MESSAGES: Readonly<Record<Locale, Readonly<Record<MessageKey, string>>>> = {
  tr: TR_MESSAGES,
  en: EN_MESSAGES,
};

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Readonly<Record<string, string | number>>,
): string {
  const template = MESSAGES[locale][key];
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const val = params[name];
    return val !== undefined ? String(val) : match;
  });
}
