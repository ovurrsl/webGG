import { expect, test } from "@playwright/test";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "../packages/core/src/profile/crc32-ieee.ts";

function buildValidSchema19Bytes(name: string): number[] {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return Array.from(blob);
}

test.describe("webGG Production E2E (CSP strict, Onboarding, Bento, Focus, Undo/Diff & Sleep Queue)", () => {
  test("renders UnsupportedBrowserScreen when WebHID is unavailable with zero Demo Mode and zero CSP errors", async ({
    page,
  }) => {
    const cspViolations: string[] = [];
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.addInitScript(() => {
      try {
        Object.defineProperty(Navigator.prototype, "hid", {
          get: () => undefined,
          configurable: true,
        });
      } catch {
        // fallback ignored
      }
      window.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { __CSP_ERRS__?: string[] }).__CSP_ERRS__ = [
          ...((window as unknown as { __CSP_ERRS__?: string[] }).__CSP_ERRS__ ?? []),
          `${e.violatedDirective}:${e.blockedURI}`,
        ];
      });
    });

    await page.goto("/");
    await expect(page.getByText(/WebHID Desteklemiyor/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Demo/i })).toHaveCount(0);

    const caughtCsp = await page.evaluate(
      () => (window as unknown as { __CSP_ERRS__?: string[] }).__CSP_ERRS__ ?? [],
    );
    expect([...cspViolations, ...caughtCsp]).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("renders Onboarding C with Dark/Light & TR/EN switches and troubleshooting accordion", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.addInitScript(() => {
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_T2__?: () => string[] }).__GET_CSP_T2__ = () => cspList;
      const fakeHid = {
        getDevices: async () => [],
        requestDevice: async () => [],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };
      Object.defineProperty(Navigator.prototype, "hid", {
        get: () => fakeHid,
        configurable: true,
      });
    });

    await page.goto("/");
    await expect(
      page.getByText(/Tarayıcınızdan Doğrudan SteelSeries Donanım Kontrolü/i),
    ).toBeVisible();

    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(
      page.getByText(/Direct SteelSeries Hardware Control From Your Browser/i),
    ).toBeVisible();

    await page.getByRole("button", { name: "Light", exact: true }).click();
    await expect(page.locator(".webgg-stage")).toHaveAttribute("data-theme", "light");

    await page.locator("summary").click();
    await expect(page.getByText(/99-steelseries-webgg\.rules/i)).toBeVisible();
    const cspT2 = await page.evaluate(
      () => (window as unknown as { __GET_CSP_T2__?: () => string[] }).__GET_CSP_T2__?.() ?? [],
    );
    expect(cspT2).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("completes multi-device Bento -> Apex Pro RAM/Undo/Flash/Diff -> Aerox 3 Confirmation & Sleep Queue with zero CSP violations", async ({
    page,
  }) => {
    const validBlobBytes = buildValidSchema19Bytes("Default 1");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.addInitScript((slot2Bytes: number[]) => {
      const slot2 = new Uint8Array(slot2Bytes);
      let apexSleeping = false;
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP__?: () => string[] }).__GET_CSP__ = () => cspList;
      (window as unknown as { __SET_APEX_SLEEP__?: (v: boolean) => void }).__SET_APEX_SLEEP__ = (
        v: boolean,
      ) => {
        apexSleeping = v;
      };

      function makeTransport(cfg: {
        id: string;
        productId: number;
        productName: string;
        featureBytes: number;
        onOutput: (payload: Uint8Array, emit: (id: number, d: Uint8Array) => void) => void;
        onFeature?: (
          payload: Uint8Array,
          emit: (id: number, d: Uint8Array) => void,
          enqueueFeat: (d: Uint8Array) => void,
        ) => void;
      }) {
        let openState = false;
        const listeners = new Set<
          (frame: { reportId: number; data: Uint8Array; timestampMs: number }) => void
        >();
        const featQueue: Uint8Array[] = [];
        const emit = (reportId: number, data: Uint8Array) => {
          const buf = new Uint8Array(64);
          buf.set(data.subarray(0, 64));
          for (const fn of [...listeners]) {
            fn({ reportId, data: buf, timestampMs: Date.now() });
          }
        };
        const enqueueFeat = (d: Uint8Array) => featQueue.push(d);

        return {
          id: cfg.id,
          open: async () => {
            openState = true;
          },
          close: async () => {
            openState = false;
          },
          isOpen: () => openState,
          getSummary: () => ({
            vendorId: 0x1038,
            productId: cfg.productId,
            productName: cfg.productName,
            channel: "control" as const,
            usagePage: 0xffc0,
            usage: 0x0001,
            input: { reportId: 0x00, byteLength: 64 },
            output: { reportId: 0x00, byteLength: 64 },
            feature: { reportId: 0x00, byteLength: cfg.featureBytes },
            allCollections: [],
          }),
          sendOutput: async (payload: Uint8Array) => cfg.onOutput(payload, emit),
          sendFeature: async (payload: Uint8Array) => cfg.onFeature?.(payload, emit, enqueueFeat),
          receiveFeature: async () => featQueue.shift() ?? new Uint8Array(cfg.featureBytes),
          onInputReport: (
            fn: (frame: { reportId: number; data: Uint8Array; timestampMs: number }) => void,
          ) => {
            listeners.add(fn);
            return () => listeners.delete(fn);
          },
        };
      }

      const apex = makeTransport({
        id: "e2e-apex",
        productId: 0x1644,
        productName: "Apex Pro TKL Wireless Gen 3",
        featureBytes: 641,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
          else if (op === 0x42 || op === 0x02 || op === 0xe6)
            emit(0x00, new Uint8Array([op, 0x00]));
        },
        onFeature: (payload, emit, enqueueFeat) => {
          const op = payload[0] ?? 0;
          if (apexSleeping && op === 0x6f) {
            emit(0x00, new Uint8Array([0x40, 0x0f]));
            return;
          }
          if (op === 0x83) {
            const off = new DataView(
              payload.buffer,
              payload.byteOffset,
              payload.byteLength,
            ).getUint32(5, true);
            const feat = new Uint8Array(641);
            feat[0] = 0x83;
            feat[1] = 0x00;
            feat.set(slot2.subarray(off, off + 512), 2);
            enqueueFeat(feat);
            emit(0x00, new Uint8Array([0x83, 0x00]));
          } else {
            if (op === 0x03) {
              const off = new DataView(
                payload.buffer,
                payload.byteOffset,
                payload.byteLength,
              ).getUint32(5, true);
              slot2.set(payload.subarray(9, 9 + 512), off);
            }
            emit(0x00, new Uint8Array([op, 0x00]));
          }
        },
      });

      const aerox = makeTransport({
        id: "e2e-aerox",
        productId: 0x1890,
        productName: "Aerox 3 Wireless Gen 2",
        featureBytes: 512,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 14]));
          else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
          else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
        },
      });

      Object.defineProperty(Navigator.prototype, "hid", {
        get: () => ({
          getDevices: async () => [],
          requestDevice: async () => [],
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }),
        configurable: true,
      });

      (window as unknown as { __WEBGG_E2E_MOCKS__?: unknown }).__WEBGG_E2E_MOCKS__ = {
        getTransports: () => [apex, aerox],
      };
    }, validBlobBytes);

    await page.goto("/");

    // Bento Overview
    await expect(page.getByText(/2 mantıksal cihaz bağlı/i)).toBeVisible();
    await expect(page.getByText(/Düşük Pil Uyarısı/i)).toBeVisible();

    // Open Apex Pro Focus Mode
    await page
      .getByRole("button", { name: /Düzenle/i })
      .first()
      .click();
    const slider = page.getByLabel(/Actuation Noktası/i);
    await expect(slider).toBeVisible();
    await slider.fill("4");
    await slider.dispatchEvent("change");

    await expect(page.getByText(/Canlı RAM Önizleme Aktif/i)).toBeVisible();

    // Timeline Undo & Drawer JSON Export / Visual Diff
    await page.getByRole("button", { name: /Audit · Yedek · Diff/i }).click();
    await page.getByRole("button", { name: /JSON Yedek İndir/i }).click();
    await page.getByRole("button", { name: /Mevcut Dışa Aktarılanı Yükle/i }).click();
    await page.getByRole("button", { name: /JSON Diff Önizle/i }).click();
    await expect(page.getByText(/Değişen Tuş:/i)).toBeVisible();

    // Flash Commit
    await page.getByRole("button", { name: /Slot 2 Flash'a Yaz/i }).click();
    await expect(page.getByText(/Canlı RAM Önizleme Aktif/i)).toHaveCount(0);

    // Wireless Sleep NACK queue & flush test on Apex Pro Gen 3
    await page.evaluate(() =>
      (window as unknown as { __SET_APEX_SLEEP__?: (v: boolean) => void }).__SET_APEX_SLEEP__?.(
        true,
      ),
    );
    await slider.fill("8");
    await slider.dispatchEvent("change");
    await expect(page.getByText(/Bekleyen Kuyruk \(1\)/i)).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as { __SET_APEX_SLEEP__?: (v: boolean) => void }).__SET_APEX_SLEEP__?.(
        false,
      ),
    );
    await page.getByRole("button", { name: /Uyandığında Gönder/i }).click();
    await expect(page.getByText(/Bekleyen Kuyruk/i)).toHaveCount(0);

    // Switch to Aerox 3 Gen 2 -> First-write confirmation dialog + Yerel kayıt badge
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(1)
      .click();
    await expect(page.getByText(/İlk Yazma Onayı Gerekli/i)).toBeVisible();
    await page.getByRole("button", { name: /4000 Hz/i }).click();
    await expect(page.getByText(/Tek Seferlik Fare Yazma Onayı/i)).toBeVisible();
    await page.getByRole("button", { name: /Onayla ve Uygula/i }).click();
    await expect(page.getByText(/Yerel kayıt \(IndexedDB\)/i)).toBeVisible();

    // Verify 0 CSP violations and 0 console errors
    const cspErrors = await page.evaluate(
      () => (window as unknown as { __GET_CSP__?: () => string[] }).__GET_CSP__?.() ?? [],
    );
    expect(cspErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
