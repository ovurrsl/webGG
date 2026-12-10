import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  computeCrc32Ieee,
  DEFAULT_LOCAL_DB_NAME,
  SCHEMA19_BODY_END,
  SCHEMA19_PROFILE_SIZE,
} from "@webgg/core";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.js";
import { useLabStore } from "../store/lab-store.js";

async function expectNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute visual layout/color contrast accurately
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

function makeLiveLikeIsoUkSchema19(name = "LiveUK-Slot2"): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);
  // Verified live ISO UK evidence: idx0 = 0x35 (Grave/~), idx39 = 0x32 (#~), idx41 = 0x28 (Enter), idx43 = 0x64 (\|)
  blob.set([0x51, 0x35, 0, 0, 0], 48 + 5 * 0);
  blob.set([0x51, 0x32, 0, 0, 0], 48 + 5 * 39);
  blob.set([0x51, 0x28, 0, 0, 0], 48 + 5 * 41);
  blob.set([0x51, 0x64, 0, 0, 0], 48 + 5 * 43);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(8, SCHEMA19_BODY_END)), true);
  return blob;
}

function createFakeAerox3HidDevice(productId: 0x1890 | 0x1892): HIDDevice {
  let opened = false;
  const reportInfo = (byteLength: number): HIDReportInfo => ({
    reportId: 0x00,
    items: [{ reportSize: 8, reportCount: byteLength }],
  });

  const dev = {
    vendorId: 0x1038,
    productId,
    productName:
      productId === 0x1892
        ? "SteelSeries Aerox 3 Wireless Gen 2 Wired"
        : "SteelSeries Aerox 3 Wireless Gen 2 Dongle",
    get opened() {
      return opened;
    },
    collections: [
      {
        usagePage: 0xffc0,
        usage: 0x01,
        type: 0,
        children: [],
        inputReports: [reportInfo(64)],
        outputReports: [reportInfo(64)],
        featureReports: [reportInfo(512)],
      },
    ],
    open: vi.fn(async () => {
      opened = true;
    }),
    close: vi.fn(async () => {
      opened = false;
    }),
    sendReport: vi.fn(async () => undefined),
    sendFeatureReport: vi.fn(async () => undefined),
    receiveFeatureReport: vi.fn(async () => new DataView(new ArrayBuffer(512))),
    forget: vi.fn(async () => undefined),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
    oninputreport: null,
  };
  return dev as unknown as HIDDevice;
}

function createFakeApexHidDevice(productId: 0x1644 | 0x1646, failSendReport = false): HIDDevice {
  let opened = false;
  const reportInfo = (byteLength: number): HIDReportInfo => ({
    reportId: 0x00,
    items: [{ reportSize: 8, reportCount: byteLength }],
  });

  const dev = {
    vendorId: 0x1038,
    productId,
    productName:
      productId === 0x1646
        ? "SteelSeries Apex Pro TKL Gen 3 USB"
        : "SteelSeries Apex Pro TKL Gen 3 Dongle",
    get opened() {
      return opened;
    },
    collections: [
      {
        usagePage: 0xffc0,
        usage: 0x01,
        type: 0,
        children: [],
        inputReports: [reportInfo(64)],
        outputReports: [reportInfo(64)],
        featureReports: [reportInfo(641)],
      },
    ],
    open: vi.fn(async () => {
      opened = true;
    }),
    close: vi.fn(async () => {
      opened = false;
    }),
    sendReport: vi.fn(async () => {
      if (failSendReport) {
        throw new Error("Simulated HID write rejection");
      }
    }),
    sendFeatureReport: vi.fn(async () => undefined),
    receiveFeatureReport: vi.fn(async () => new DataView(new ArrayBuffer(641))),
    forget: vi.fn(async () => undefined),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
    oninputreport: null,
  };
  return dev as unknown as HIDDevice;
}

async function clearDefaultLocalDb(): Promise<void> {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DEFAULT_LOCAL_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function tamperBackupBlobInIdb(backupId: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(DEFAULT_LOCAL_DB_NAME);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("profileBackups", "readwrite");
      const store = tx.objectStore("profileBackups");
      const getReq = store.get(backupId);
      getReq.onerror = () => {
        db.close();
        reject(getReq.error);
      };
      getReq.onsuccess = () => {
        const rec = getReq.result as { blob: Uint8Array };
        rec.blob[60] = (rec.blob[60] ?? 0) ^ 0xff;
        store.put(rec);
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

describe("apps/lab Phase 0 UI, browser guard, write lock and accessibility", () => {
  let restoreHid: (() => void) | null = null;

  beforeEach(async () => {
    useLabStore.getState().resetForTest();
    await clearDefaultLocalDb();
  });

  afterEach(() => {
    cleanup();
    restoreHid?.();
    restoreHid = null;
    vi.restoreAllMocks();
    useLabStore.getState().resetForTest();
  });

  function installFakeHid(devices: HIDDevice[]) {
    const originalDesc = Object.getOwnPropertyDescriptor(navigator, "hid");
    const fakeHid = {
      getDevices: vi.fn(async () => devices),
      requestDevice: vi.fn(async () => devices),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(navigator, "hid", { configurable: true, value: fakeHid });
    restoreHid = () => {
      if (originalDesc) {
        Object.defineProperty(navigator, "hid", originalDesc);
      } else {
        Reflect.deleteProperty(navigator, "hid");
      }
    };
    return fakeHid;
  }

  it("shows clean Chromium warning with zero Demo Mode button when WebHID is unavailable (Karar 7/8)", async () => {
    const { container } = render(<App webHidSupportedOverride={false} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/WebHID Desteklemiyor/i);
    expect(screen.queryByRole("button", { name: /Demo|Simülatör/i })).toBeNull();

    await expectNoAxeViolations(container);
  });

  it("renders TR by default, toggles to EN cleanly, and exposes 3 separate channel buttons (Karar 1 & 4)", async () => {
    const { container } = render(<App webHidSupportedOverride={true} />);

    expect(document.documentElement.lang).toBe("tr");
    expect(screen.getByRole("button", { name: /0xFFC0/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /0xFFC1/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /0xFF00/i })).toBeTruthy();

    // Switch to English
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /Phase 0 Hardware Verification Lab/i,
    );

    await expectNoAxeViolations(container);
  });

  it("keeps hardware write test actions locked in Read-Only mode until explicitly unlocked", () => {
    render(<App webHidSupportedOverride={true} />);

    const aeroxDpiBtn = screen.getByRole("button", { name: /A3-05/i }) as HTMLButtonElement;
    const apexOledBtn = screen.getByRole("button", { name: /AP-04/i }) as HTMLButtonElement;
    expect(aeroxDpiBtn.disabled).toBe(true);
    expect(apexOledBtn.disabled).toBe(true);

    // Toggle master write unlock
    const unlockCheckbox = screen.getByRole("checkbox", { name: /Lab Yazma Kilidini Aç/i });
    fireEvent.click(unlockCheckbox);

    // Write lock state reflects unlocked badge
    expect(screen.getByText(/Yazma Kilidi Açık/i)).toBeTruthy();

    // B5: Localized write sub-flag labels in TR and EN
    expect(screen.getByLabelText("Aerox 3 Yazma Testleri")).toBeTruthy();
    expect(screen.getByLabelText("Apex Gen 3 RAM Testleri")).toBeTruthy();
    expect(screen.getByLabelText("Apex Slot 5 No-Op Flash")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByLabelText("Aerox 3 Writes")).toBeTruthy();
    expect(screen.getByLabelText("Apex Gen 3 RAM")).toBeTruthy();
    expect(screen.getByLabelText("Apex Slot 5 No-Op Flash")).toBeTruthy();
  });

  it("renders read-only A3-04b DPI probe right below A3-04, enabled when Aerox 3 is connected without labWriteUnlock, with zero axe violations", async () => {
    const aerox3Dongle = createFakeAerox3HidDevice(0x1890);
    installFakeHid([aerox3Dongle]);
    await useLabStore.getState().refreshGrantedDevices();

    const { container } = render(<App webHidSupportedOverride={true} />);

    const a304 = screen.getByRole("button", { name: "A3-04: Tuş Haritası Oku (AA/EA)" });
    const a304b = screen.getByRole("button", {
      name: "A3-04b: DPI Okuma Yokla (AD/ED)",
    }) as HTMLButtonElement;
    const a305 = screen.getByRole("button", { name: /A3-05/i }) as HTMLButtonElement;

    // Right below A3-04 and above A3-05
    expect(a304.nextElementSibling).toBe(a304b);
    expect(a304b.nextElementSibling).toBe(a305);

    // Enabled in default Read-Only mode (NOT gated by labWriteUnlock), while A3-05 stays disabled
    expect(a304b.disabled).toBe(false);
    expect(a305.disabled).toBe(true);

    await expectNoAxeViolations(container);

    // English translation check
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    const a304bEn = screen.getByRole("button", {
      name: "A3-04b: Probe DPI Readback (AD/ED)",
    }) as HTMLButtonElement;
    expect(a304bEn.disabled).toBe(false);
    await expectNoAxeViolations(container);
  });

  it("renders red role=alert error banner in GuidedTestBench even when localStore.appendAuditEntry throws (B5)", async () => {
    const failingApex = createFakeApexHidDevice(0x1644, true);
    installFakeHid([failingApex]);
    await useLabStore.getState().refreshGrantedDevices();

    const localStore = useLabStore.getState().getLocalStore();
    vi.spyOn(localStore, "appendAuditEntry").mockRejectedValue(
      new Error("Simulated IndexedDB quota error"),
    );

    render(<App webHidSupportedOverride={true} />);

    const ap01Button = screen.getByRole("button", { name: /AP-01/i });
    fireEvent.click(ap01Button);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/AP-01 ERROR:.*Simulated HID write rejection/i);
    expect(alert.className).toContain("--color-lab-danger");
  });

  it("inspects a verified Schema 19 backup completely offline without WebHID and renders red alert on tampered backups (B2)", async () => {
    // Ensure navigator.hid is absent/unused (zero WebHID calls)
    const requestDeviceSpy = vi.fn();
    const getDevicesSpy = vi.fn();
    const originalDesc = Object.getOwnPropertyDescriptor(navigator, "hid");
    Object.defineProperty(navigator, "hid", {
      configurable: true,
      value: {
        requestDevice: requestDeviceSpy,
        getDevices: getDevicesSpy,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    restoreHid = () => {
      if (originalDesc) {
        Object.defineProperty(navigator, "hid", originalDesc);
      } else {
        Reflect.deleteProperty(navigator, "hid");
      }
    };

    const localStore = useLabStore.getState().getLocalStore();
    const saved = await localStore.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob: makeLiveLikeIsoUkSchema19("LiveUK-Slot2"),
      note: "Offline inspect drill",
    });
    await useLabStore.getState().reloadStoreViews();

    render(<App webHidSupportedOverride={true} />);

    // Click "Bütünlüğü Doğrula" -> visible green status feedback (not screen-reader-only)
    fireEvent.click(screen.getByRole("button", { name: /Bütünlüğü Doğrula/i }));
    const verifyStatus = await screen.findByRole("status");
    expect(verifyStatus.textContent).toMatch(/SHA-256 & Schema 19 verified/i);

    // Click "Offline İncele" button
    const inspectBtn = screen.getByRole("button", { name: /Offline İncele/i });
    fireEvent.click(inspectBtn);

    const inspectorHeading = await screen.findByRole("heading", {
      name: /Offline Schema 19 \/ ISO UK/i,
    });
    expect(inspectorHeading).toBeTruthy();

    // Zero WebHID calls occurred
    expect(requestDeviceSpy).not.toHaveBeenCalled();
    expect(getDevicesSpy).not.toHaveBeenCalled();

    // Verified CRC-32, SHA-256, highlighted 0x32 (idx39, Analog), 0x64 (idx43), 0x28 (idx41), idx0 (0x35)
    const inspectorSection = inspectorHeading.closest("section") as HTMLElement;
    expect(inspectorSection.textContent).toContain("LiveUK-Slot2");
    expect(inspectorSection.textContent).toContain(saved.sha256Hex);
    expect(inspectorSection.textContent).toMatch(/SHA-256 & Schema 19 CRC-32/i);
    expect(inspectorSection.textContent).toContain("idx39");
    expect(inspectorSection.textContent).toContain("0x32");
    expect(inspectorSection.textContent).toContain("0x64");
    expect(inspectorSection.textContent).toContain("0x28");
    expect(inspectorSection.textContent).toContain("0x35");

    // Full 100-entry primary keymap table
    const table = within(inspectorSection).getByRole("table");
    const rows = within(table).getAllByRole("row");
    // 1 header row + 100 data rows = 101 rows
    expect(rows).toHaveLength(101);

    // Close inspector
    fireEvent.click(screen.getByRole("button", { name: /İnceleyiciyi Kapat/i }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: /Offline Schema 19 \/ ISO UK/i })).toBeNull();
    });

    // Now tamper the backup directly in IndexedDB and verify visible red error alert on both Verify & Inspect!
    await tamperBackupBlobInIdb(saved.id);
    fireEvent.click(screen.getByRole("button", { name: /Bütünlüğü Doğrula/i }));
    const verifyAlert = await screen.findByRole("alert");
    expect(verifyAlert.textContent).toMatch(/Yedek Bütünlük Hatası|SHA-256 mismatch/i);
    expect(verifyAlert.className).toContain("--color-lab-danger");

    fireEvent.click(screen.getByRole("button", { name: /Offline İncele/i }));
    const errorAlert = await screen.findByRole("alert");
    expect(errorAlert.textContent).toMatch(/Yedek Bütünlük Hatası|SHA-256 mismatch/i);
    expect(errorAlert.className).toContain("--color-lab-danger");
    expect(screen.queryByRole("heading", { name: /Offline Schema 19 \/ ISO UK/i })).toBeNull();
  });

  it("passes axe-core with zero violations on fully populated view with keyboard-focusable scroll regions (B7)", async () => {
    const wiredApex = createFakeApexHidDevice(0x1646, false);
    const wirelessApex = createFakeApexHidDevice(0x1644, true);
    installFakeHid([wiredApex, wirelessApex]);

    await useLabStore.getState().initStorage();
    await useLabStore.getState().refreshGrantedDevices();
    // Switch to wireless so dual-transport switcher + cache warning are visible
    useLabStore.getState().switchTransportMode("keyboard-apex-pro-gen3", "wireless");

    // Seed live packet stream entries
    useLabStore.getState().recordPacket({
      transportId: "apex-test",
      channel: "control",
      direction: "IN",
      reportId: 0x00,
      text: "d2 05 32 34 2e 31",
    });
    useLabStore.getState().recordPacket({
      transportId: "apex-test",
      channel: "control",
      direction: "ERROR",
      reportId: 0x00,
      text: "Sample error frame",
    });

    // Seed verified Schema 19 backup and open Offline ISO UK Keymap Inspector
    const localStore = useLabStore.getState().getLocalStore();
    const saved = await localStore.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: 0x1644,
      slot: 2,
      blob: makeLiveLikeIsoUkSchema19("PopulatedUK"),
      note: "Populated a11y test",
    });
    await useLabStore.getState().reloadStoreViews();
    await useLabStore.getState().inspectBackupById(saved.id);

    const { container } = render(<App webHidSupportedOverride={true} />);

    // Expand write sub-checkboxes
    fireEvent.click(screen.getByRole("checkbox", { name: /Lab Yazma Kilidini Aç/i }));

    // Trigger red error alert in GuidedTestBench (wirelessApex sendReport rejects)
    fireEvent.click(screen.getByRole("button", { name: /AP-01/i }));
    await screen.findByRole("alert");

    // Verify all scrollable containers have tabIndex=0 and localized accessible region labels
    const packetsRegion = screen.getByRole("region", { name: /Canlı HID paket akışı günlüğü/i });
    expect(packetsRegion.tabIndex).toBe(0);

    const auditRegion = screen.getByRole("region", { name: /Kalıcı donanım audit log tablosu/i });
    expect(auditRegion.tabIndex).toBe(0);

    const rawHandlesRegion = screen.getByRole("region", {
      name: /Bağlı ham HID kanalları tablosu/i,
    });
    expect(rawHandlesRegion.tabIndex).toBe(0);

    const inspectorTableRegion = screen.getByRole("region", {
      name: /100 Konumlu Ana Tuş Haritası/i,
    });
    expect(inspectorTableRegion.tabIndex).toBe(0);

    // Run axe-core on fully populated TR view
    await expectNoAxeViolations(container);

    // Switch to EN and run axe-core on fully populated EN view
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByRole("region", { name: /Live HID packet stream log/i }).tabIndex).toBe(0);
    expect(
      screen.getByRole("region", { name: /Persistent hardware audit log table/i }).tabIndex,
    ).toBe(0);
    expect(screen.getByRole("region", { name: /Connected raw HID channels table/i }).tabIndex).toBe(
      0,
    );
    await expectNoAxeViolations(container);
  });
});
