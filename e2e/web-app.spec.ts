import { expect, test } from "@playwright/test";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "../packages/core/src/profile/crc32-ieee.ts";
import { injectFullSuiteE2eMocks } from "../scripts/e2e-full-suite-mocks.mjs";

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

    await page.goto("/?preview=ui");
    await expect(page.getByText(/WebHID Desteklemiyor/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Demo/i })).toHaveCount(0);
    await expect(page.getByTestId("webgg-preview-banner")).toHaveCount(0);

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
    await expect(page.locator('html[data-theme="light"]')).toHaveAttribute("data-theme", "light");

    await page.getByRole("button", { name: /Troubleshooting|Sorun Giderme/i }).click();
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
          else if (op === 0xed) {
            const out = new Uint8Array(64);
            const v = new DataView(out.buffer);
            out[0] = 0xed;
            out[1] = 4;
            out[2] = 1;
            const stages = [1000, 1600, 2400, 3000];
            for (let i = 0; i < stages.length; i++) {
              const dpi = stages[i] ?? 1000;
              v.setUint16(3 + i * 5, dpi, true);
              v.setUint16(5 + i * 5, dpi, true);
              out[7 + i * 5] = 0;
            }
            emit(0x00, out);
          } else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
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
    const slider = page.getByRole("slider", { name: /Actuation Noktası/i });
    await expect(slider).toBeVisible();
    await slider.fill("4");
    await slider.dispatchEvent("change");

    await expect(page.getByText(/Canlı RAM Önizleme Aktif/i)).toBeVisible();

    // Timeline Undo & Drawer JSON Export / Visual Diff (via anchored Liquid Glass Profile Popover)
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: /Audit · Yedek · Diff/i }).click();
    await page.getByRole("button", { name: /JSON Yedek İndir/i }).click();
    await page.getByRole("button", { name: /Mevcut Dışa Aktarılanı Yükle/i }).click();
    await page.getByRole("button", { name: /JSON Diff Önizle/i }).click();
    await expect(page.getByText(/Değişen Tuş:/i)).toBeVisible();
    await page.getByRole("button", { name: /^Kapat$/i }).click();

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

    // Switch to Aerox 3 Gen 2 -> 0xED 4-stage readback + Donanımdan okundu badge (no confirm modal)
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(1)
      .click();
    await expect(page.getByText(/Donanımdan okundu/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Seviye 2\s*1600 DPI/i })).toHaveAttribute(
      "data-active",
      "true",
    );
    await expect(page.getByRole("button", { name: /Seviye 4\s*3000 DPI/i })).toBeVisible();
    await page.getByRole("button", { name: /Kablosuz:\s*4000 Hz/i }).click();
    await expect(page.getByText(/Tek Seferlik Fare Yazma Onayı/i)).toHaveCount(0);

    // Verify 0 CSP violations and 0 console errors
    const cspErrors = await page.evaluate(
      () => (window as unknown as { __GET_CSP__?: () => string[] }).__GET_CSP__?.() ?? [],
    );
    expect(cspErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies Apex Pro 0x05 (%20) and 4-Topology dual-PID hot-plug with SiblingCablePromptBanner and zero CSP violations", async ({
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
      (window as unknown as { __GET_CSP_HP__?: () => string[] }).__GET_CSP_HP__ = () => cspList;

      function makeHidDevice(opts: {
        productId: number;
        productName: string;
        onOutput: (payload: Uint8Array, emit: (id: number, data: Uint8Array) => void) => void;
      }) {
        let opened = false;
        const listeners: Record<string, Set<(ev: unknown) => void>> = {};
        const emit = (reportId: number, data: Uint8Array) => {
          const buf = new Uint8Array(64);
          buf.set(data.subarray(0, 64));
          const ev = { reportId, data: new DataView(buf.buffer), device: dev };
          for (const fn of [...(listeners.inputreport ?? [])]) {
            fn(ev);
          }
        };
        const dev = {
          vendorId: 0x1038,
          productId: opts.productId,
          productName: opts.productName,
          get opened() {
            return opened;
          },
          collections: [
            {
              usagePage: 0xffc0,
              usage: 0x0001,
              inputReports: [{ reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 }] }],
              outputReports: [{ reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 }] }],
              featureReports: [{ reportId: 0x00, items: [{ reportSize: 8, reportCount: 512 }] }],
              children: [],
            },
          ],
          open: async () => {
            opened = true;
          },
          close: async () => {
            opened = false;
          },
          sendReport: async (_id: number, data: ArrayBufferView | ArrayBuffer) => {
            const bytes =
              data instanceof ArrayBuffer
                ? new Uint8Array(data)
                : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            opts.onOutput(bytes, emit);
          },
          sendFeatureReport: async (_id: number, data: ArrayBufferView | ArrayBuffer) => {
            const bytes =
              data instanceof ArrayBuffer
                ? new Uint8Array(data)
                : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            if ((bytes[0] ?? 0) === 0x83) {
              emit(0x00, new Uint8Array([0x83, 0x01]));
            }
          },
          receiveFeatureReport: async () => new DataView(new ArrayBuffer(512)),
          addEventListener: (type: string, fn: (ev: unknown) => void) => {
            listeners[type] = listeners[type] ?? new Set();
            listeners[type].add(fn);
          },
          removeEventListener: (type: string, fn: (ev: unknown) => void) => {
            listeners[type]?.delete(fn);
          },
        };
        return dev;
      }

      const encodeDpi = (op: number) => {
        const out = new Uint8Array(64);
        const v = new DataView(out.buffer);
        out[0] = op;
        out[1] = 4;
        out[2] = 1;
        const stages = [1000, 1600, 2400, 3000];
        for (let i = 0; i < stages.length; i++) {
          const dpi = stages[i] ?? 1000;
          v.setUint16(3 + i * 5, dpi, true);
          v.setUint16(5 + i * 5, dpi, true);
          out[7 + i * 5] = 0;
        }
        return out;
      };

      const apexDongle = makeHidDevice({
        productId: 0x1644,
        productName: "Apex Pro TKL Gen 3 Dongle",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x05]));
        },
      });
      const apexWired = makeHidDevice({
        productId: 0x1646,
        productName: "Apex Pro TKL Gen 3 Wired",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x85]));
        },
      });
      const aeroxDongle = makeHidDevice({
        productId: 0x1890,
        productName: "Aerox 3 Wireless Gen 2",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 62]));
          else if (op === 0xed) emit(0x00, encodeDpi(0xed));
          else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
          else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
        },
      });
      const aeroxWired = makeHidDevice({
        productId: 0x1892,
        productName: "Aerox 3 Wired Gen 2",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x90) emit(0x00, new Uint8Array([0x90, 0x31, 0x2e, 0x31]));
          else if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x01, 65]));
          else if (op === 0xad) emit(0x00, encodeDpi(0xad));
          else if (op === 0xab) emit(0x00, new Uint8Array([0xab, 0x00, 0x02]));
          else if (op === 0xaa) emit(0x00, new Uint8Array([0xaa]));
        },
      });

      let granted = [apexDongle, apexWired, aeroxDongle];
      const hidListeners: Record<string, Set<(ev: unknown) => void>> = {};
      const fakeHid = {
        getDevices: async () => granted,
        requestDevice: async () => {
          granted = [apexDongle, aeroxWired];
          return [aeroxWired];
        },
        addEventListener: (type: string, fn: (ev: unknown) => void) => {
          hidListeners[type] = hidListeners[type] ?? new Set();
          hidListeners[type].add(fn);
        },
        removeEventListener: (type: string, fn: (ev: unknown) => void) => {
          hidListeners[type]?.delete(fn);
        },
      };
      Object.defineProperty(Navigator.prototype, "hid", {
        get: () => fakeHid,
        configurable: true,
      });

      (window as unknown as { __UNPLUG_APEX_WIRED__?: () => void }).__UNPLUG_APEX_WIRED__ = () => {
        granted = [apexDongle, aeroxDongle];
        for (const fn of [...(hidListeners.disconnect ?? [])]) {
          fn({ device: apexWired });
        }
      };
      (window as unknown as { __UNPLUG_AEROX_DONGLE__?: () => void }).__UNPLUG_AEROX_DONGLE__ =
        () => {
          granted = [apexDongle];
          for (const fn of [...(hidListeners.disconnect ?? [])]) {
            fn({ device: aeroxDongle });
          }
        };
    });

    await page.goto("/");

    // Topology 1: Dual-PID Apex Pro auto-selects USB-C Kablo & displays %20 ⚡ (never %25)
    await expect(page.getByText(/%20 ⚡/i)).toBeVisible();
    await expect(page.getByText(/%25/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /USB-C Kablo/i })).toHaveAttribute(
      "data-active",
      "true",
    );

    // Topology 3: Unplug Apex wired cable -> falls back to 2.4 GHz Dongle & reads %20
    await page.evaluate(() =>
      (window as unknown as { __UNPLUG_APEX_WIRED__?: () => void }).__UNPLUG_APEX_WIRED__?.(),
    );
    await expect(page.getByText(/%20/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /USB-C Kablo/i })).toHaveCount(0);

    // Topology 2 & 4: Focus Aerox 3, unplug dongle with ungranted cable -> banner -> 1-click authorize
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(1)
      .click();
    await expect(page.getByRole("button", { name: /Seviye 2\s*1600 DPI/i })).toBeVisible();

    await page.evaluate(() =>
      (window as unknown as { __UNPLUG_AEROX_DONGLE__?: () => void }).__UNPLUG_AEROX_DONGLE__?.(),
    );
    await expect(page.getByText(/USB-C Kablo Bağlı/i)).toBeVisible();

    await page.getByRole("button", { name: /USB-C Bağla/i }).click();
    await expect(page.getByText(/USB-C Kablo Bağlı/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Seviye 2\s*1600 DPI/i })).toHaveAttribute(
      "data-active",
      "true",
    );

    const cspHp = await page.evaluate(
      () => (window as unknown as { __GET_CSP_HP__?: () => string[] }).__GET_CSP_HP__?.() ?? [],
    );
    expect(cspHp).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies 3D Desk Stage, Bento/Quality/Preset HUD, 1-click + USB-C, sleeping-dongle <500ms read, Code 10 hint, Wave 3 preview, and zero CSP errors", async ({
    page,
  }) => {
    const validBlobBytes = buildValidSchema19Bytes("Studio 1");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.addInitScript((slot2Bytes: number[]) => {
      const slot2 = new Uint8Array(slot2Bytes);
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_3D__?: () => string[] }).__GET_CSP_3D__ = () => cspList;

      const aeroxSleepOps: number[] = [];
      let aeroxSleepStartMs = 0;
      let aeroxRenderedMs = 0;
      const startRenderObserver = () => {
        if (!document.body || aeroxRenderedMs) return;
        const obs = new MutationObserver(() => {
          if (!aeroxRenderedMs && document.body?.textContent?.includes("4 mantıksal cihaz bağlı")) {
            aeroxRenderedMs = performance.now();
            obs.disconnect();
          }
        });
        obs.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      };
      (window as unknown as { __GET_AEROX_SLEEP_OPS__?: () => number[] }).__GET_AEROX_SLEEP_OPS__ =
        () => aeroxSleepOps;
      (
        window as unknown as { __GET_AEROX_SLEEP_DURATION_MS__?: () => number }
      ).__GET_AEROX_SLEEP_DURATION_MS__ = () =>
        (aeroxRenderedMs || performance.now()) - aeroxSleepStartMs;

      function makeHidDevice(opts: {
        productId: number;
        productName: string;
        reportId?: number;
        featureBytes?: number;
        onOutput: (payload: Uint8Array, emit: (id: number, data: Uint8Array) => void) => void;
        onFeature?: (
          payload: Uint8Array,
          emit: (id: number, data: Uint8Array) => void,
          enqueueFeat: (d: Uint8Array) => void,
        ) => void;
      }) {
        const rid = opts.reportId ?? 0x00;
        let opened = false;
        const listeners: Record<string, Set<(ev: unknown) => void>> = {};
        const featQueue: DataView[] = [];
        const emit = (reportId: number, data: Uint8Array) => {
          const buf = new Uint8Array(64);
          buf.set(data.subarray(0, 64));
          const ev = { reportId, data: new DataView(buf.buffer), device: dev };
          for (const fn of [...(listeners.inputreport ?? [])]) {
            fn(ev);
          }
        };
        const enqueueFeat = (d: Uint8Array) => featQueue.push(new DataView(d.buffer));
        const dev = {
          vendorId: 0x1038,
          productId: opts.productId,
          productName: opts.productName,
          get opened() {
            return opened;
          },
          collections: [
            {
              usagePage: 0xffc0,
              usage: 0x0001,
              inputReports: [{ reportId: rid, items: [{ reportSize: 8, reportCount: 64 }] }],
              outputReports: [{ reportId: rid, items: [{ reportSize: 8, reportCount: 64 }] }],
              featureReports: [
                {
                  reportId: rid,
                  items: [{ reportSize: 8, reportCount: opts.featureBytes ?? 512 }],
                },
              ],
              children: [],
            },
          ],
          open: async () => {
            opened = true;
          },
          close: async () => {
            opened = false;
          },
          sendReport: async (_id: number, data: ArrayBufferView | ArrayBuffer) => {
            const bytes =
              data instanceof ArrayBuffer
                ? new Uint8Array(data)
                : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            opts.onOutput(bytes, emit);
          },
          sendFeatureReport: async (_id: number, data: ArrayBufferView | ArrayBuffer) => {
            const bytes =
              data instanceof ArrayBuffer
                ? new Uint8Array(data)
                : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            if (opts.onFeature) {
              opts.onFeature(bytes, emit, enqueueFeat);
            } else if ((bytes[0] ?? 0) === 0x83) {
              emit(0x00, new Uint8Array([0x83, 0x01]));
            }
          },
          receiveFeatureReport: async () =>
            featQueue.shift() ?? new DataView(new ArrayBuffer(opts.featureBytes ?? 512)),
          addEventListener: (type: string, fn: (ev: unknown) => void) => {
            listeners[type] = listeners[type] ?? new Set();
            listeners[type].add(fn);
          },
          removeEventListener: (type: string, fn: (ev: unknown) => void) => {
            listeners[type]?.delete(fn);
          },
        };
        return dev;
      }

      const encodeDpi = (op: number) => {
        const out = new Uint8Array(64);
        const v = new DataView(out.buffer);
        out[0] = op;
        out[1] = 4;
        out[2] = 1;
        const stages = [800, 1600, 2400, 3200];
        for (let i = 0; i < stages.length; i++) {
          const dpi = stages[i] ?? 800;
          v.setUint16(3 + i * 5, dpi, true);
          v.setUint16(5 + i * 5, dpi, true);
          out[7 + i * 5] = 0;
        }
        return out;
      };

      const apexDongle = makeHidDevice({
        productId: 0x1644,
        productName: "Apex Pro TKL Wireless Gen 3",
        featureBytes: 641,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
        },
        onFeature: (payload, emit, enqueueFeat) => {
          const op = payload[0] ?? 0;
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
            emit(0x00, new Uint8Array([op, 0x00]));
          }
        },
      });

      const aeroxSleepingDongle = makeHidDevice({
        productId: 0x1890,
        productName: "Aerox 3 Wireless Gen 2",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          aeroxSleepOps.push(op);
          if (op === 0xd2) {
            aeroxSleepStartMs = performance.now();
            startRenderObserver();
            emit(0x00, new Uint8Array([0x40, 0xff]));
          }
        },
      });

      const aeroxWired = makeHidDevice({
        productId: 0x1892,
        productName: "Aerox 3 Wired Gen 2",
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x90) emit(0x00, new Uint8Array([0x90, 0x31, 0x2e, 0x32]));
          else if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x01, 70]));
          else if (op === 0xad) emit(0x00, encodeDpi(0xad));
          else if (op === 0xab) emit(0x00, new Uint8Array([0xab, 0x00, 0x02]));
          else if (op === 0xea || op === 0xaa) emit(0x00, new Uint8Array([op]));
        },
      });

      const arenaOutputs: number[][] = [];
      (
        window as unknown as {
          __GET_ARENA_OPS__?: () => number[][];
        }
      ).__GET_ARENA_OPS__ = () => arenaOutputs;

      const arena9 = makeHidDevice({
        productId: 0x1a05,
        productName: "SteelSeries Arena 9",
        reportId: 0x06,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          arenaOutputs.push(Array.from(payload.slice(0, 2)));
          if (op === 0x10) {
            const fw = new Uint8Array(63);
            fw[0] = 0x10;
            fw.set(new TextEncoder().encode("2.7.11\x00\x002.2.17"), 1);
            emit(0x06, fw);
          } else if (op === 0x20) {
            const rep = new Uint8Array(63);
            rep[0] = 0x20;
            for (let i = 0; i < 10; i++) rep[4 + i] = 20;
            rep[17] = 100;
            rep[18] = 100;
            rep[19] = 100;
            rep[20] = 80;
            rep[21] = 80;
            rep[22] = 100;
            emit(0x06, rep);
          } else if (op === 0x80) {
            const rep = new Uint8Array(63);
            rep[0] = 0x80;
            rep[1] = 1;
            rep[2] = 5;
            emit(0x06, rep);
          }
        },
      });

      const qckFeatures: number[][] = [];
      const qckOutputs: number[] = [];
      (
        window as unknown as {
          __GET_QCK_OPS__?: () => { features: number[][]; outputs: number[] };
        }
      ).__GET_QCK_OPS__ = () => ({
        features: qckFeatures,
        outputs: qckOutputs,
      });

      const qckPrism = makeHidDevice({
        productId: 0x150d,
        productName: "SteelSeries QcK Prism Cloth XL",
        featureBytes: 524,
        onFeature: (payload) => {
          qckFeatures.push([
            payload[0x00] ?? 0,
            payload[0x04] ?? 0,
            payload[0x05] ?? 0,
            payload[0x06] ?? 0,
            payload[0x10] ?? 0,
            payload[0x11] ?? 0,
            payload[0x12] ?? 0,
          ]);
        },
        onOutput: (payload) => {
          qckOutputs.push(payload[0] ?? 0);
        },
      });

      let granted = [apexDongle, aeroxSleepingDongle, arena9, qckPrism];
      const fakeHid = {
        getDevices: async () => granted,
        requestDevice: async () => {
          granted = [apexDongle, aeroxSleepingDongle, aeroxWired, arena9, qckPrism];
          return [aeroxWired];
        },
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };

      Object.defineProperty(Navigator.prototype, "hid", {
        get: () => fakeHid,
        configurable: true,
      });
    }, validBlobBytes);

    await page.goto("/");

    // Sleeping dongle fast read (<500ms) + only 0xD2 battery probed + Code 10 guidance visible
    await expect(page.getByText(/4 mantıksal cihaz bağlı/i)).toBeVisible();
    const { sleepOps, elapsedAfterBatteryMs } = await page.evaluate(() => ({
      sleepOps:
        (
          window as unknown as { __GET_AEROX_SLEEP_OPS__?: () => number[] }
        ).__GET_AEROX_SLEEP_OPS__?.() ?? [],
      elapsedAfterBatteryMs:
        (
          window as unknown as { __GET_AEROX_SLEEP_DURATION_MS__?: () => number }
        ).__GET_AEROX_SLEEP_DURATION_MS__?.() ?? 9999,
    }));
    expect(sleepOps).toEqual([0xd2]);
    expect(elapsedAfterBatteryMs).toBeLessThan(500);
    await expect(page.getByText(/Code 10/i)).toBeVisible();

    // Pure HeroUI v3 Bento Overview (no 3D Studio, no legacy SVG glass filters) & official .webp product imagery
    await expect(page.getByTestId("webgg-studio-3d")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /3B Masa Stüdyosu/i })).toHaveCount(0);
    await expect(page.locator("#webgg-liquid-refract-hud")).toHaveCount(0);
    await expect(page.locator("#webgg-liquid-refract-dock")).toHaveCount(0);
    await expect(page.locator('[data-theme="dark"]').first()).toBeVisible();
    const loadedImages = await page.locator('img[src*="/assets/devices/"]').evaluateAll((imgs) =>
      imgs.map((img) => ({
        src: img.getAttribute("src"),
        ok: (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
      })),
    );
    expect(loadedImages.length).toBeGreaterThanOrEqual(2);
    expect(loadedImages.every((item) => item.ok)).toBe(true);

    // 1-click + USB-C sibling pairing on Aerox 3 (second card's + USB-C button)
    await page.getByRole("button", { name: /\+ USB-C — Aerox 3/i }).click();
    await expect(page.getByText(/%70 ⚡/i)).toBeVisible();

    // Focus Apex Pro (no 3D hero)
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(0)
      .click();
    await expect(page.getByTestId("webgg-studio-3d")).toHaveCount(0);
    await expect(page.getByRole("slider", { name: /Actuation Noktası/i })).toBeVisible();

    // Back -> Focus Aerox 3
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(1)
      .click();
    await expect(page.getByText(/X \/ Y CPI Kilitle/i)).toBeVisible();

    // Back -> Focus Arena 9 -> Stage 3 Live HID Studio & 0x51 / 0x09 writes
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(2)
      .click();
    await expect(page.getByText(/WebHID Connected • 5\.1 USB/i).first()).toBeVisible();
    await page
      .getByRole("switch", { name: /Surround Upmix/i })
      .locator("xpath=ancestor::label[1]")
      .click();
    await page.getByRole("button", { name: /^Kaydet$/i }).click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                __GET_ARENA_OPS__?: () => number[][];
              }
            ).__GET_ARENA_OPS__?.() ?? [],
        ),
      )
      .toEqual(
        expect.arrayContaining([
          [0x51, 0x01],
          [0x09, 0x00],
        ]),
      );

    // Back -> Focus QcK Prism -> Wave 2 2-Zone RGB Panel & Live Write + Brightness 0x0C
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(3)
      .click();
    await expect(page.getByText(/Wave 2 · 2-Zone RGB/i)).toBeVisible();
    await page.getByRole("button", { name: /Camgöbeği \+ Mor/i }).click();
    await page.getByRole("button", { name: "66%" }).click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                __GET_QCK_OPS__?: () => { features: number[][]; outputs: number[] };
              }
            ).__GET_QCK_OPS__?.() ?? { features: [], outputs: [] },
        ),
      )
      .toEqual({
        features: [[0x0e, 34, 211, 238, 167, 139, 250]],
        outputs: [0x0d, 0x0c, 0x0d],
      });

    const csp3d = await page.evaluate(
      () => (window as unknown as { __GET_CSP_3D__?: () => string[] }).__GET_CSP_3D__?.() ?? [],
    );
    expect(csp3d).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies Wave 2.5 Cross-Device Scene Preset (RAM-only), Apex 5 tabs + 0x71 macro + Streaming Policies + OLED Clock, Aerox 3 3 tabs + Left-Click guard, and Nova Pro 0x93/0x95 OLED with zero CSP errors", async ({
    page,
  }) => {
    const slot2Blob = new Uint8Array(buildValidSchema19Bytes("Wave 2.5 Studio"));
    // Place 0x71 macro binding at physicalIndex 15 (Q key) in Primary Map (offset 48 + 15*5)
    slot2Blob[48 + 15 * 5] = 0x71;
    slot2Blob[48 + 15 * 5 + 1] = 0x01;
    new DataView(slot2Blob.buffer).setUint32(
      0,
      computeCrc32Ieee(slot2Blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)),
      true,
    );
    const validBlobBytes = Array.from(slot2Blob);

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.addInitScript((slot2Bytes: number[]) => {
      const slot2 = new Uint8Array(slot2Bytes);
      const cspList: string[] = [];
      const flashOps: string[] = [];
      const novaOledOps: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_W25__?: () => string[] }).__GET_CSP_W25__ = () => cspList;
      (window as unknown as { __GET_FLASH_OPS_W25__?: () => string[] }).__GET_FLASH_OPS_W25__ =
        () => flashOps;
      (
        window as unknown as { __GET_NOVA_OLED_OPS_W25__?: () => string[] }
      ).__GET_NOVA_OLED_OPS_W25__ = () => novaOledOps;

      function makeTransport(cfg: {
        id: string;
        productId: number;
        productName: string;
        ioBytes: number;
        reportId: number;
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
          const buf = new Uint8Array(cfg.ioBytes);
          buf.set(data.subarray(0, cfg.ioBytes));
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
            input: { reportId: cfg.reportId, byteLength: cfg.ioBytes },
            output: { reportId: cfg.reportId, byteLength: cfg.ioBytes },
            feature: { reportId: cfg.reportId, byteLength: cfg.featureBytes },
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
        id: "e2e-w25-apex",
        productId: 0x1644,
        productName: "Apex Pro TKL Wireless Gen 3",
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 641,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x42 || op === 0x02 || op === 0xe6 || op === 0xa6) {
            flashOps.push(`apex:out:0x${op.toString(16)}`);
          }
          if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
          else emit(0x00, new Uint8Array([op, 0x00]));
        },
        onFeature: (payload, emit, enqueueFeat) => {
          const op = payload[0] ?? 0;
          if (op === 0x43 || op === 0x03) {
            flashOps.push(`apex:feat:0x${op.toString(16)}`);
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
            emit(0x00, new Uint8Array([op, 0x00]));
          }
        },
      });

      const aerox = makeTransport({
        id: "e2e-w25-aerox",
        productId: 0x1890,
        productName: "Aerox 3 Wireless Gen 2",
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 512,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x51 || op === 0x11) {
            flashOps.push(`aerox:out:0x${op.toString(16)}`);
          }
          if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 75]));
          else if (op === 0xed) {
            const out = new Uint8Array(64);
            const v = new DataView(out.buffer);
            out[0] = 0xed;
            out[1] = 4;
            out[2] = 1;
            const stages = [800, 1600, 2400, 3200];
            for (let i = 0; i < stages.length; i++) {
              const dpi = stages[i] ?? 800;
              v.setUint16(3 + i * 5, dpi, true);
              v.setUint16(5 + i * 5, dpi, true);
              out[7 + i * 5] = 0;
            }
            emit(0x00, out);
          } else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
          else if (op === 0xea) {
            const btns = new Uint8Array(64);
            btns[0] = 0xea;
            const codes = [0x01, 0x02, 0x03, 0x30, 0x05, 0x04, 0x31, 0x32];
            for (let i = 0; i < codes.length; i++) {
              btns[1 + i * 5] = codes[i] ?? 0;
            }
            emit(0x00, btns);
          }
        },
      });

      const nova = makeTransport({
        id: "e2e-w25-nova",
        productId: 0x12e0,
        productName: "Arctis Nova Pro",
        ioBytes: 63,
        reportId: 0x06,
        featureBytes: 1023,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x95) {
            novaOledOps.push("0x95");
          }
          if (op === 0xb0) {
            const b0 = new Uint8Array(63);
            b0[0] = 0xb0;
            b0[5] = 7;
            b0[6] = 8;
            b0[14] = 0x08;
            emit(0x06, b0);
          } else if (op === 0x20) {
            const eq = new Uint8Array(63);
            eq[0] = 0x20;
            eq[2] = 40;
            emit(0x06, eq);
          }
        },
        onFeature: (payload) => {
          const op = payload[0] ?? 0;
          if (op === 0x93) {
            novaOledOps.push("0x93");
          }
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
        getTransports: () => [apex, aerox, nova],
      };
    }, validBlobBytes);

    await page.goto("/");
    await expect(page.getByText(/3 mantıksal cihaz bağlı/i)).toBeVisible();

    // Cross-Device Scene Preset (CS2) — RAM-only, zero silent Flash commits
    const fpsBtn = page.getByRole("button", { name: /^CS2$/i });
    await fpsBtn.click();
    await expect(fpsBtn).toHaveAttribute("data-active", "true");
    const flashOpsAfterPreset = await page.evaluate(
      () =>
        (
          window as unknown as { __GET_FLASH_OPS_W25__?: () => string[] }
        ).__GET_FLASH_OPS_W25__?.() ?? [],
    );
    expect(flashOpsAfterPreset).toEqual([]);

    // Apex Pro Focus Mode -> verify RAM dirty banner & all 5 tabs
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(0)
      .click();
    await expect(page.getByText(/Canlı RAM Önizleme Aktif/i)).toBeVisible();

    // Tab 4: Çift Aktivasyon -> Dual Actuation 8-key limit
    await page.getByRole("tab", { name: /^Çift Aktivasyon$/i }).click();
    await expect(
      page.getByText(/En fazla 8 çift aktivasyon tuş ataması yapılabilir/i),
    ).toBeVisible();

    // Tab 2: Aktivasyon -> Rapid Tap (SOCD) & Protection subview
    await page.getByRole("tab", { name: /^Aktivasyon$/i }).click();
    await page.getByRole("button", { name: /SOCD Çiftlerini Düzenle/i }).click();
    await expect(page.getByText(/Rapid Tap \(SOCD · Maks\. 10 Çift\)/i)).toBeVisible();

    // Tab 1: Tuş Atamaları -> Select Q key (0x71 macro) -> verify 0x71 badge + Per-Key RGB streaming policy
    await page.getByRole("tab", { name: /^Tuş Atamaları$/i }).click();
    await page.locator(".webgg-kbd-board button", { hasText: /^Q/ }).first().click();
    await expect(page.getByText(/Makro Bölgesi Korumalı \(0x71\)/i)).toBeVisible();

    await page.getByRole("button", { name: /Per-Key RGB/i }).click();
    await expect(page.getByRole("button", { name: /Akıllı Pil/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Sürekli Akış/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Tek Kare/i })).toBeVisible();

    // Tab 6: OLED ve Ayarlar -> expand studio & verify Clock widget
    await page.getByRole("tab", { name: /^OLED ve Ayarlar$/i }).click();
    await page.getByRole("button", { name: /Gelişmiş OLED Stüdyo Araçları/i }).click();
    const apexClockBtn = page.getByRole("button", { name: /Saat Widget'ı/i });
    await expect(apexClockBtn).toBeVisible();
    await apexClockBtn.click();

    // Aerox 3 Focus Mode -> verify 3 tabs + X/Y CPI Kilitle + LOD + 8 slots modal + Left-Click 0x01 guard + Aydınlatma
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(1)
      .click();
    await expect(page.getByText(/X \/ Y CPI Kilitle/i)).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: /Kalkış Mesafesi \(LOD\)/i })).toBeVisible();

    await page.getByRole("button", { name: /Makro Düzenleyici/i }).click();
    await expect(page.getByText(/8 Tuş Yuvası/i)).toBeVisible();
    await page.getByRole("button", { name: /Button 1 \(Left\)/i }).click();
    await page.getByRole("option", { name: /Sağ Tık/i }).click();
    await expect(page.getByText(/En az bir tuşta Sol Tık \(0x01\) zorunludur/i)).toBeVisible();
    await page.getByRole("button", { name: /^Close$/i }).click();

    await page.getByRole("tab", { name: /^Aydınlatma$/i }).click();
    await expect(page.getByRole("slider", { name: /Karartma Süresi \(sn\)/i })).toBeVisible();
    await expect(page.getByText(/AYDINLATMA AKILLI MODU/i)).toBeVisible();

    // Arctis Nova Pro Focus Mode -> verify Ses + Ayarlar (2.4 GHz + 128x64 OLED 0x93 strips & 0x95 restore)
    await page.getByRole("button", { name: /Tüm Cihazlar/i }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .nth(2)
      .click();
    await expect(page.getByRole("slider", { name: /Mikrofon Ses Seviyesi/i })).toBeVisible();
    await page.getByRole("tab", { name: /^Ayarlar$/i }).click();
    await expect(page.getByText(/2\.4G MODU/i)).toBeVisible();

    await page.getByRole("button", { name: /128×64 OLED Tuval/i }).click();
    await page.getByRole("button", { name: /Saat Widget'ı/i }).click();
    await page.getByRole("button", { name: /Varsayılan OLED'e Dön \(0x95\)/i }).click();

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as { __GET_NOVA_OLED_OPS_W25__?: () => string[] }
            ).__GET_NOVA_OLED_OPS_W25__?.() ?? [],
        ),
      )
      .toEqual(["0x93", "0x93", "0x95"]);

    const cspW25 = await page.evaluate(
      () => (window as unknown as { __GET_CSP_W25__?: () => string[] }).__GET_CSP_W25__?.() ?? [],
    );
    expect(cspW25).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("renders and operates PlayStation DualSense (0x0CE6) studio across all 5 tabs in Dark & Light with zero CSP/console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await injectFullSuiteE2eMocks(page);
    await page.addInitScript(() => {
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_DS__?: () => string[] }).__GET_CSP_DS__ = () => cspList;
    });

    await page.goto("/");
    await expect(page.getByText("PlayStation DualSense Wireless Controller").first()).toBeVisible();

    // Open DualSense Focus Mode via its Bento card button or Dock controller icon
    await page
      .getByRole("button", { name: "PlayStation DualSense Wireless Controller — Düzenle" })
      .click();

    await expect(page.getByText("BDM-040", { exact: true })).toBeVisible();
    await expect(page.getByText(/Canlı Polling Rate|Live Polling Rate/i)).toBeVisible();
    await expect(page.getByText(/1920×1080 Multi-Touchpad/i)).toBeVisible();
    await expect(page.getByText(/Tuş Matrisi|Button Matrix/i)).toBeVisible();
    await expect(page.getByText("✕ Cross", { exact: true })).toBeVisible();
    await expect(page.getByText(/HidHide \/ Steam Input \/ DSX/i)).toBeVisible();

    await page.getByRole("tab", { name: /Uyarlanabilir Tetikler/i }).click();
    await expect(page.getByText(/Canlı Tetik Kuvvet Eğrisi/i)).toBeVisible();
    await page.getByRole("button", { name: /FPS Yay \+ Silah/i }).click();

    await page.getByRole("tab", { name: /Lightbar & Oyuncu LED/i }).click();
    await expect(page.getByRole("button", { name: /LED Kontrolünü Bırak/i })).toBeVisible();
    await expect(page.getByLabel(/Dinamik Lightbar/i)).toBeVisible();

    await page.getByRole("tab", { name: /HD Haptic & Ses/i }).click();
    await expect(page.getByRole("button", { name: "heartbeat" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Mikrofon Testini Başlat/i })).toBeVisible();
    await expect(page.getByText(/Canlı Audio-to-Haptics/i)).toBeVisible();

    await page.getByRole("tab", { name: /Sistem & NVS Kalibrasyon/i }).click();
    await expect(page.getByText("F0:D7:93:2E:38:F2", { exact: true })).toBeVisible();
    await expect(page.getByText(/E442080CM10342049/).first()).toBeVisible();
    await expect(page.getByText(/Orijinallik/i)).toBeVisible();
    await expect(page.getByLabel(/circularity polar plot/i).first()).toBeVisible();

    // Check Aim Tools Gyro & Flick Stick Arena (via anchored Liquid Glass Profile Popover)
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "Aim Tools" }).click();
    await expect(page.getByTestId("dualsense-gyro-aim-arena")).toBeVisible();

    // Switch EN + Light theme via anchored Liquid Glass Profile Popover to verify both locales & themes
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.getByRole("button", { name: "Light", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator('html[data-theme="light"]')).toHaveAttribute("data-theme", "light");

    // Verify standalone OBS Overlay view (?overlay=dualsense&bg=transparent)
    await page.goto("/?overlay=dualsense&bg=transparent");
    await expect(page.getByTestId("dualsense-obs-overlay")).toBeVisible();
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe("rgba(0, 0, 0, 0)");

    const cspDs = await page.evaluate(
      () => (window as unknown as { __GET_CSP_DS__?: () => string[] }).__GET_CSP_DS__?.() ?? [],
    );
    expect(cspDs).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("verifies QuickSet custom loadouts (0 Flash), PrismSync 2D desk + reactive FFT, Sonar 831 EQ -> Nova Pro 0x33 + ClearCast ONNX WASM, Aim Tools 66 games + Aerox 3 DPI + 4000 Hz + DualSense arena, Moments Replay + CRNN + trim, Apex Unifont TR + GIF89a, and Settings 401-PID Explorer with 0 CSP violations", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const validBlobBytes = buildValidSchema19Bytes("Task7 Studio");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.addInitScript((slot2Bytes: number[]) => {
      const slot2 = new Uint8Array(slot2Bytes);
      const cspList: string[] = [];
      const flashOps: string[] = [];
      const novaEqOps: number[][] = [];
      const aeroxDpiOps: number[] = [];
      const apexOledOps: number[] = [];

      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_T7__?: () => string[] }).__GET_CSP_T7__ = () => cspList;
      (window as unknown as { __GET_FLASH_OPS_T7__?: () => string[] }).__GET_FLASH_OPS_T7__ = () =>
        flashOps;
      (window as unknown as { __GET_NOVA_EQ_OPS_T7__?: () => number[][] }).__GET_NOVA_EQ_OPS_T7__ =
        () => novaEqOps;
      (
        window as unknown as { __GET_AEROX_DPI_OPS_T7__?: () => number[] }
      ).__GET_AEROX_DPI_OPS_T7__ = () => aeroxDpiOps;
      (
        window as unknown as { __GET_APEX_OLED_OPS_T7__?: () => number[] }
      ).__GET_APEX_OLED_OPS_T7__ = () => apexOledOps;

      function makeTransport(cfg: {
        id: string;
        productId: number;
        productName: string;
        ioBytes: number;
        reportId: number;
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
          const buf = new Uint8Array(cfg.ioBytes);
          buf.set(data.subarray(0, cfg.ioBytes));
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
            input: { reportId: cfg.reportId, byteLength: cfg.ioBytes },
            output: { reportId: cfg.reportId, byteLength: cfg.ioBytes },
            feature: { reportId: cfg.reportId, byteLength: cfg.featureBytes },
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
        id: "e2e-t7-apex",
        productId: 0x1644,
        productName: "Apex Pro TKL Wireless Gen 3",
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 641,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x42 || op === 0x02 || op === 0xe6 || op === 0xa6) {
            flashOps.push(`apex:out:0x${op.toString(16)}`);
          }
          if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
          else emit(0x00, new Uint8Array([op, 0x00]));
        },
        onFeature: (payload, emit, enqueueFeat) => {
          const op = payload[0] ?? 0;
          if (op === 0x43 || op === 0x03) {
            flashOps.push(`apex:feat:0x${op.toString(16)}`);
          }
          if (op === 0x4a || op === 0x0a) {
            apexOledOps.push(op);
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
            emit(0x00, new Uint8Array([op, 0x00]));
          }
        },
      });

      const aerox = makeTransport({
        id: "e2e-t7-aerox",
        productId: 0x1890,
        productName: "Aerox 3 Wireless Gen 2",
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 512,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x51 || op === 0x11) {
            flashOps.push(`aerox:out:0x${op.toString(16)}`);
          }
          if (op === 0x6d || op === 0x2d) {
            aeroxDpiOps.push(op);
          }
          if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32]));
          else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 82]));
          else if (op === 0xed) {
            const out = new Uint8Array(64);
            const v = new DataView(out.buffer);
            out[0] = 0xed;
            out[1] = 4;
            out[2] = 1;
            const stages = [800, 1600, 2400, 3200];
            for (let i = 0; i < stages.length; i++) {
              const dpi = stages[i] ?? 800;
              v.setUint16(3 + i * 5, dpi, true);
              v.setUint16(5 + i * 5, dpi, true);
              out[7 + i * 5] = 0;
            }
            emit(0x00, out);
          } else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
          else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
        },
      });

      const nova = makeTransport({
        id: "e2e-t7-nova",
        productId: 0x12e0,
        productName: "Arctis Nova Pro",
        ioBytes: 63,
        reportId: 0x06,
        featureBytes: 1023,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          if (op === 0x09) {
            flashOps.push("nova:out:0x09");
          }
          if (op === 0x33 || op === 0x2e) {
            novaEqOps.push(Array.from(payload.slice(0, 11)));
          }
          if (op === 0xb0) {
            const b0 = new Uint8Array(63);
            b0[0] = 0xb0;
            b0[5] = 7;
            b0[6] = 8;
            b0[14] = 0x08;
            emit(0x06, b0);
          } else if (op === 0x20) {
            const eq = new Uint8Array(63);
            eq[0] = 0x20;
            eq[2] = 40;
            emit(0x06, eq);
          }
        },
      });

      const qck = makeTransport({
        id: "e2e-t7-qck",
        productId: 0x150d,
        productName: "SteelSeries QcK Prism Cloth XL",
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 524,
        onOutput: () => undefined,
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
        getTransports: () => [apex, aerox, nova, qck],
      };
    }, validBlobBytes);

    await page.goto("/");
    await expect(page.getByText(/4 mantıksal cihaz bağlı/i)).toBeVisible();

    // 1. QuickSet: preserve CS2 data-active="true" + create & apply custom loadout with 0 Flash ops
    const fpsBtn = page.getByRole("button", { name: /^CS2$/i });
    await fpsBtn.click();
    await expect(fpsBtn).toHaveAttribute("data-active", "true");

    await page.getByRole("button", { name: /Yeni QuickSet Profili Oluştur/i }).click();
    await page.getByLabel(/Profil Adı/i).fill("Valorant Clutch");
    await page.getByLabel(/Oyun \/ Uygulama/i).fill("Valorant");
    await page.getByLabel(/OLED Rozet Metni/i).fill("VAL");
    await page.getByRole("button", { name: /Profili Kaydet/i }).click();

    const customLoadoutBtn = page.getByRole("button", { name: /^Valorant Clutch$/i });
    await expect(customLoadoutBtn).toBeVisible();
    await customLoadoutBtn.click();
    await expect(customLoadoutBtn).toHaveAttribute("data-active", "true");

    const flashOpsAfterQuickSet = await page.evaluate(
      () =>
        (window as unknown as { __GET_FLASH_OPS_T7__?: () => string[] }).__GET_FLASH_OPS_T7__?.() ??
        [],
    );
    expect(flashOpsAfterQuickSet).toEqual([]);

    // 2. Prism top tab -> 2D desk canvas + template switch + reactive demo FFT frame
    await page.getByRole("button", { name: "Prism", exact: true }).click();
    await expect(page.getByLabel(/2B Masa RGB Yerleşim Tuvali/i)).toBeVisible();
    await page.getByRole("button", { name: /Kutup Işıkları/i }).click();
    await page.getByRole("button", { name: /Ses Spektrumu/i }).click();
    await page.getByRole("button", { name: /Sentetik FFT Test Sinyali/i }).click();
    await page.getByRole("button", { name: /Tek Kare Gönder \(RAM\)/i }).click();

    // 3. Sonar top tab -> Virtual Audio Bus + Oyun (831 EQ -> push to Nova Pro 0x06 0x33) + Mikrofon (strict WebNN NPU gate)
    await page.getByRole("button", { name: "Sonar", exact: true }).click();
    await expect(page.getByTestId("sonar-virtual-audio-bus")).toBeVisible();
    await page.getByRole("tab", { name: /^Oyun$/i }).click();
    await expect(page.getByText(/GG Fabrika EQ Kataloğu \(831\)/i)).toBeVisible();
    const sonarSearch = page.getByRole("searchbox", { name: /831 oyun ve ses ön ayarında ara/i });
    await sonarSearch.fill("Counter-Strike");
    await expect(page.getByRole("button", { name: /CS2|CS:GO/i }).first()).toBeVisible();
    await sonarSearch.fill("Valorant");
    await page
      .getByRole("button", { name: /Valorant/i })
      .first()
      .click();
    await page.getByRole("button", { name: /Nova Pro \/ Arena 9 DAC'a Uygula/i }).click();

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as { __GET_NOVA_EQ_OPS_T7__?: () => number[][] }
            ).__GET_NOVA_EQ_OPS_T7__?.() ?? [],
        ),
      )
      .toEqual(
        expect.arrayContaining([
          expect.arrayContaining([0x33]),
          expect.arrayContaining([0x2e, 0x04]),
        ]),
      );

    await page.getByRole("tab", { name: /^Mikrofon$/i }).click();
    await expect(
      page.getByRole("button", { name: /ClearCast AI \(NPU Gerekli\)/i }),
    ).toBeDisabled();
    await expect(page.getByText(/Donanım NPU çekirdeği bulunamadı/i)).toBeVisible({
      timeout: 10_000,
    });

    // 4. Aim Tools via anchored Liquid Glass Profile Popover -> 66-game converter -> 1-click DPI push -> Aim Arena + 4000 Hz + DualSense Arena
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "Aim Tools", exact: true }).click();
    await expect(page.getByTestId("dualsense-gyro-aim-arena")).toBeVisible();
    const sourceOptionsCount = await page.locator("select").first().locator("option").count();
    expect(sourceOptionsCount).toBe(66);

    await page.getByLabel(/Fare CPI \/ DPI/i).fill("3200");
    await page.getByRole("button", { name: /Fareye DPI Uygula/i }).click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as { __GET_AEROX_DPI_OPS_T7__?: () => number[] }
            ).__GET_AEROX_DPI_OPS_T7__?.() ?? [],
        ),
      )
      .toContain(0x6d);

    await page.getByRole("button", { name: /4000 Hz Test/i }).click();
    await expect(page.getByText(/4000\s*Hz/i).first()).toBeVisible();

    await page.getByRole("button", { name: "Flick", exact: true }).click();
    await page.getByRole("button", { name: /Antrenmanı Başlat/i }).click();
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    await page.getByRole("button", { name: /Durdur/i }).click();

    // 5. Moments via anchored Liquid Glass Profile Popover -> synthetic stream Replay Buffer + ONNX CRNN highlight + trim export
    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "Moments", exact: true }).click();
    await page.getByRole("button", { name: /Sentetik Demo Akışı Başlat/i }).click();
    await expect(
      page
        .locator(
          "[data-reason='combat_burst'], [data-reason='hud_flash'], [data-reason='audio_peak']",
        )
        .first(),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /Tekrarı Kaydet/i }).click();
    await page.getByLabel(/Başlangıç \(sn\)/i).fill("0.5");
    await page.getByLabel(/Bitiş \(sn\)/i).fill("4.0");
    await page.getByRole("button", { name: /Kırp & İndir \(WebM\)/i }).click();
    await expect(page.getByText(/Klip kırpıldı/i)).toBeVisible();

    // 6. Apex Pro OLED Unifont Turkish "ĞÜŞİÖÇ" + GIF89a animation + Settings 401-PID Explorer
    await page.getByRole("button", { name: "Donanım", exact: true }).click();
    await page
      .getByRole("button", { name: /Düzenle/i })
      .first()
      .click();
    await page.getByRole("tab", { name: /^OLED ve Ayarlar$/i }).click();
    await page.getByRole("button", { name: /Gelişmiş OLED Stüdyo Araçları/i }).click();

    await page.getByLabel(/ğüşiöçĞÜŞİÖÇ/i).fill("ĞÜŞİÖÇ");
    await page.getByRole("button", { name: /Metni Tuvale Çiz/i }).click();
    await page.getByRole("button", { name: /OLED Geçici Gönder \(0x4A\)/i }).click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as { __GET_APEX_OLED_OPS_T7__?: () => number[] }
            ).__GET_APEX_OLED_OPS_T7__?.() ?? [],
        ),
      )
      .toContain(0x4a);

    const twoFrameGif = Buffer.from([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x02, 0x00, 0x02, 0x00, 0x91, 0x00, 0x00, 0x00, 0x00,
      0x00, 0xff, 0x00, 0x00, 0x00, 0xff, 0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x04, 0x0a,
      0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00, 0x02, 0x03,
      0x44, 0x34, 0x05, 0x00, 0x21, 0xf9, 0x04, 0x04, 0x0c, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00,
      0x00, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00, 0x02, 0x02, 0x9c, 0x57, 0x00, 0x3b,
    ]);
    await page.locator('input[type="file"][accept*="gif"]').setInputFiles({
      name: "two-frame.gif",
      mimeType: "image/gif",
      buffer: twoFrameGif,
    });
    await expect(page.getByText(/2 kare/i)).toBeVisible();
    await page.getByRole("button", { name: /GIF Oynat/i }).click();
    await expect(page.getByRole("button", { name: /GIF Duraklat/i })).toBeVisible();
    await page.getByRole("button", { name: /GIF Duraklat/i }).click();

    await page.getByRole("button", { name: "Ayarlar", exact: true }).click();
    await page.getByRole("button", { name: /Bildirimler & Pil/i }).click();
    await expect(page.getByText(/PİL SAĞLIĞI GEÇMİŞİ/i)).toBeVisible();
    await page.getByRole("button", { name: /Anlık Örnek Kaydet/i }).click();
    await page.getByRole("button", { name: /^Bildirimler$/i }).click();
    await expect(
      page.getByTestId("webgg-notifications-panel").getByText(/pil sağlık örneği kaydedildi/i),
    ).toBeVisible();
    await page
      .getByTestId("webgg-notifications-panel")
      .getByRole("button", { name: /Tümünü Temizle/i })
      .click();
    await expect(page.getByTestId("webgg-notifications-panel")).toBeHidden();
    await page.getByRole("button", { name: /Profil Yedeği/i }).click();
    await expect(page.getByText(/BYOS YEREL KLASÖR SENKRONİZASYONU/i)).toBeVisible();
    await page.getByRole("button", { name: /Cihaz Kataloğu/i }).click();
    await expect(page.getByText(/401 fiziksel cihaz/i)).toBeVisible();
    const catalogSearch = page.getByRole("searchbox", {
      name: /Ürün adı, kategori veya hex PID/i,
    });
    await catalogSearch.fill("0x1644");
    await expect(page.getByText(/Apex Pro TKL/i).first()).toBeVisible();
    await catalogSearch.fill("");
    await page.getByRole("button", { name: /Bootloader \(4\)/i }).click();
    await expect(page.getByText(/Bootloader Engelli/i).first()).toBeVisible();

    const finalFlashOps = await page.evaluate(
      () =>
        (window as unknown as { __GET_FLASH_OPS_T7__?: () => string[] }).__GET_FLASH_OPS_T7__?.() ??
        [],
    );
    expect(finalFlashOps).toEqual([]);

    const cspT7 = await page.evaluate(
      () => (window as unknown as { __GET_CSP_T7__?: () => string[] }).__GET_CSP_T7__?.() ?? [],
    );
    expect(cspT7).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("renders all 9 hardware devices via test-only __WEBGG_E2E_MOCKS__ and exercises Sonar, PrismSync, Aim Tools, Moments & 401-PID Catalog with 0 CSP errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await injectFullSuiteE2eMocks(page);
    await page.addInitScript(() => {
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_PV__?: () => string[] }).__GET_CSP_PV__ = () => cspList;
    });

    await page.goto("/");
    await expect(page.getByText(/9 mantıksal cihaz bağlı/i)).toBeVisible();

    // WWDC25 Liquid Glass v3.0 live Chromium checks: 3-shape trailing toolbar, morphing search, matte 28px home cards
    await expect(page.locator('[data-morph-search="true"]')).toBeVisible();
    await expect(page.locator('[data-toolbar-group="icons"]')).toBeVisible();
    await expect(page.locator('[data-toolbar-group="identity"]')).toBeVisible();
    const homeCardMatte = await page.evaluate(() => {
      const card = document.querySelector(".webgg-ov-card");
      if (!card) return null;
      const st = getComputedStyle(card);
      return {
        backdrop: st.backdropFilter || "none",
        radius: st.borderRadius,
      };
    });
    expect(homeCardMatte).toEqual({ backdrop: "none", radius: "28px" });

    // Morphing circular Search expands on click and collapses on Escape
    await page.getByRole("button", { name: /Cihaz veya ayar ara/i }).click();
    await expect(page.locator('[data-morph-search="true"]')).toHaveAttribute(
      "data-expanded",
      "true",
    );
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-morph-search="true"]')).toHaveAttribute(
      "data-expanded",
      "false",
    );

    await page.getByRole("button", { name: "Sonar", exact: true }).click();
    await expect(page.locator('[data-isolated-back="true"]')).toBeVisible();
    await page.getByRole("tab", { name: /^Oyun$/i }).click();
    await expect(page.getByText(/GG Fabrika EQ Kataloğu \(831\)/i)).toBeVisible();

    await page.getByRole("button", { name: "Prism", exact: true }).click();
    await expect(page.getByLabel(/2B Masa RGB Yerleşim Tuvali/i)).toBeVisible();

    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "Aim Tools", exact: true }).click();
    await expect(page.getByTestId("dualsense-gyro-aim-arena")).toBeVisible();

    await page
      .getByRole("button", { name: /Profil ve Hızlı Araçlar|Profile & Quick Utilities/i })
      .click();
    await page.getByRole("button", { name: "Moments", exact: true }).click();
    await expect(page.getByText(/Moments — Tarayıcı Ekran & Klip Stüdyosu/i)).toBeVisible();

    await page.getByRole("button", { name: "Ayarlar", exact: true }).click();
    await page.getByRole("button", { name: /Bildirimler & Pil/i }).click();
    await expect(page.getByText(/PİL SAĞLIĞI GEÇMİŞİ/i)).toBeVisible();
    await page.getByRole("button", { name: /Anlık Örnek Kaydet/i }).click();
    await page.getByRole("button", { name: /^Bildirimler$/i }).click();
    await expect(
      page.getByTestId("webgg-notifications-panel").getByText(/pil sağlık örneği kaydedildi/i),
    ).toBeVisible();
    await page
      .getByTestId("webgg-notifications-panel")
      .getByRole("button", { name: /Tümünü Temizle/i })
      .click();
    await expect(page.getByTestId("webgg-notifications-panel")).toBeHidden();
    await page.getByRole("button", { name: /Profil Yedeği/i }).click();
    await expect(page.getByText(/BYOS YEREL KLASÖR SENKRONİZASYONU/i)).toBeVisible();
    await page.getByRole("button", { name: /Cihaz Kataloğu/i }).click();
    await expect(page.getByText(/401 fiziksel cihaz/i)).toBeVisible();

    const cspPv = await page.evaluate(
      () => (window as unknown as { __GET_CSP_PV__?: () => string[] }).__GET_CSP_PV__?.() ?? [],
    );
    expect(cspPv).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("renders twin Sensei Pro & Rival Pro 8K showcase cards via test-only __WEBGG_E2E_MOCKS__ and drives all 5 Liquid Glass 8K Studio tabs with zero CSP errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await injectFullSuiteE2eMocks(page);
    await page.addInitScript(() => {
      const cspList: string[] = [];
      window.addEventListener("securitypolicyviolation", (e) => {
        cspList.push(`${e.violatedDirective}:${e.blockedURI}`);
      });
      (window as unknown as { __GET_CSP_SR8K__?: () => string[] }).__GET_CSP_SR8K__ = () => cspList;
    });

    await page.goto("/");
    await expect(page.getByTestId("webgg-preview-banner")).toHaveCount(0);
    await expect(page.getByText(/9 mantıksal cihaz bağlı/i)).toBeVisible();
    await expect(page.getByText(/^SENSEI PRO$/i).first()).toBeVisible();
    await expect(page.getByText(/^RIVAL PRO$/i).first()).toBeVisible();

    // Open Sensei Pro on 0x1880 UWB Base Station
    await page.getByRole("button", { name: /Sensei Pro — Düzenle/i }).click();
    await expect(page.getByTestId("sensei-rival-studio-mouse-sensei-pro")).toBeVisible();
    await expect(page.getByText(/DFU & Bootloader Kilitli/i)).toBeVisible();
    await expect(page.getByText(/Baz İstasyonu Yedek Pil: %100/i)).toBeVisible();

    // Test 65K Overdrive CPI preset
    await page.getByRole("button", { name: "65K", exact: true }).click();
    await expect(page.getByText(/OVERDRIVE \(>42K CPI\)/i)).toBeVisible();

    // Tab 2: 8K UWB & SuperSync
    await page.getByRole("tab", { name: /8K UWB & SuperSync/i }).click();
    await expect(page.getByText(/UWB 8K Telemetry/i)).toBeVisible();
    await page
      .getByRole("button", { name: /SuperSync Uygula/i })
      .first()
      .click();

    // Tab 3: Buttons & 4-Key Chord
    await page.getByRole("tab", { name: /Tuşlar & 4-Tuş Kısayol/i }).click();
    await page.getByRole("button", { name: /4-Tuş Kısayolu Donanıma Yaz \(0x2A\)/i }).click();
    await expect(
      page.getByText(/Chord \(Left Ctrl \+ Left Shift \+ Key C\)/i).first(),
    ).toBeVisible();

    // Tab 4: Dual Battery, Power & Base LED
    await page.getByRole("tab", { name: /Çift Pil, Güç & Baz LED/i }).click();
    await expect(page.getByText(/Anında Değişime Hazır/i)).toBeVisible();

    // Tab 5: 8K Pro Labs (Sensitivity Matcher, Smart Menu DPI, Tracking Canvas, 8K Polling Lab)
    await page.getByRole("tab", { name: /8K Pro Araçlar/i }).click();
    await expect(page.getByText(/0x09 Flash Yazımı: 0/i)).toBeVisible();
    await page.getByRole("button", { name: /0x34 ile Uygula/i }).click();

    const cspSr8k = await page.evaluate(
      () => (window as unknown as { __GET_CSP_SR8K__?: () => string[] }).__GET_CSP_SR8K__?.() ?? [],
    );
    expect(cspSr8k).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
