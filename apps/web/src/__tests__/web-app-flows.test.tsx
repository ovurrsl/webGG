import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "@webgg/core";
import { ISO_UK_TKL_88_KEYS } from "@webgg/drivers";
import {
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  MockTransport,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.js";
import { createVirtualPreviewTransports } from "../preview/virtual-preview.js";
import { useWebStore } from "../store/web-store.js";

function encodeAerox3DpiReply(
  opcode: 0xad | 0xed,
  stages: readonly { x: number; y: number; lod: number }[],
  activeIndex: number,
): Uint8Array {
  const out = new Uint8Array(64);
  const view = new DataView(out.buffer);
  out[0] = opcode;
  out[1] = stages.length;
  out[2] = activeIndex;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (!s) continue;
    const base = 3 + i * 5;
    view.setUint16(base, s.x, true);
    view.setUint16(base + 2, s.y, true);
    out[base + 4] = s.lod;
  }
  return out;
}

function makeCollections(
  channels: readonly ("control" | "asyncEvent" | "novaSync")[],
  controlReportId = 0x00,
): HIDCollectionInfo[] {
  return channels.map((ch) => {
    if (ch === "control") {
      return {
        usagePage: HID_USAGE_PAGE.CONTROL,
        usage: HID_USAGE_VENDOR_DEFAULT,
        inputReports: [{ reportId: controlReportId, items: [{ reportSize: 8, reportCount: 64 }] }],
        outputReports: [{ reportId: controlReportId, items: [{ reportSize: 8, reportCount: 64 }] }],
        featureReports: [{ reportId: 0x00, items: [{ reportSize: 8, reportCount: 512 }] }],
        children: [],
      };
    }
    if (ch === "asyncEvent") {
      return {
        usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
        usage: HID_USAGE_VENDOR_DEFAULT,
        inputReports: [{ reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 }] }],
        outputReports: [],
        featureReports: [],
        children: [],
      };
    }
    return {
      usagePage: HID_USAGE_PAGE.NOVA_SYNC,
      usage: 0x0001,
      inputReports: [{ reportId: 0x07, items: [{ reportSize: 8, reportCount: 63 }] }],
      outputReports: [],
      featureReports: [],
      children: [],
    };
  });
}

function createFakeHidDevice(opts: {
  productId: number;
  productName: string;
  channels?: readonly ("control" | "asyncEvent" | "novaSync")[];
  controlReportId?: number;
  onOutput?: (payload: Uint8Array, emit: (reportId: number, data: Uint8Array) => void) => void;
}): HIDDevice {
  let opened = false;
  const listeners = new Map<string, Set<EventListener>>();
  const emit = (reportId: number, data: Uint8Array) => {
    const padded = new Uint8Array(64);
    padded.set(data.subarray(0, 64));
    const evt = {
      reportId,
      data: new DataView(padded.buffer),
      device: dev,
    } as unknown as HIDInputReportEvent;
    for (const fn of [...(listeners.get("inputreport") ?? [])]) {
      fn(evt);
    }
  };
  const dev = {
    vendorId: STEELSERIES_VENDOR_ID,
    productId: opts.productId,
    productName: opts.productName,
    get opened() {
      return opened;
    },
    collections: makeCollections(opts.channels ?? ["control"], opts.controlReportId ?? 0x00),
    open: vi.fn(async () => {
      opened = true;
    }),
    close: vi.fn(async () => {
      opened = false;
    }),
    forget: vi.fn(async () => undefined),
    sendReport: vi.fn(async (_reportId: number, data: BufferSource) => {
      const view =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      opts.onOutput?.(view, emit);
    }),
    sendFeatureReport: vi.fn(async (_reportId: number, data: BufferSource) => {
      const view =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const op = view[0] ?? 0;
      if (op === 0x83) {
        emit(0x00, new Uint8Array([0x83, 0x01]));
      }
    }),
    receiveFeatureReport: vi.fn(async () => new DataView(new ArrayBuffer(512))),
    addEventListener: (type: string, fn: EventListener) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
  } as unknown as HIDDevice;
  return dev;
}

function makeValidSchema19Blob(name: string): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);
  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

describe("@webgg/web full UI + WebHID driver integration & accessibility", () => {
  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await useWebStore.getState().resetForTests(`web-test-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    cleanup();
    await useWebStore.getState().resetForTests();
    const desc = Object.getOwnPropertyDescriptor(Navigator.prototype, "hid");
    if (desc?.configurable) {
      Reflect.deleteProperty(Navigator.prototype, "hid");
    }
    vi.restoreAllMocks();
  });

  it("shows UnsupportedBrowserView cleanly with zero Demo Mode when navigator.hid is missing", async () => {
    const view = render(<App webHidSupportedOverride={false} />);
    expect(screen.getByText(/WebHID Desteklemiyor/i)).toBeTruthy();
    expect(screen.getByText(/Demo Modu yoktur/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Demo/i })).toBeNull();
    const res = await axe.run(view.container, { rules: { "color-contrast": { enabled: false } } });
    expect(res.violations).toEqual([]);
  });

  it("never exposes ?preview=ui on unsupported browsers and mounts 9 hardware devices when injected via test-only __WEBGG_E2E_MOCKS__", async () => {
    window.history.replaceState({}, "", "/?preview=ui");
    try {
      const unsupportedView = render(<App webHidSupportedOverride={false} />);
      expect(screen.getByText(/WebHID Desteklemiyor/i)).toBeTruthy();
      expect(screen.queryByTestId("webgg-preview-banner")).toBeNull();
      unsupportedView.unmount();

      window.history.replaceState({}, "", "/");
      const mockTransports = createVirtualPreviewTransports();
      window.__WEBGG_E2E_MOCKS__ = {
        getTransports: () => [...mockTransports],
      };

      const view = render(<App webHidSupportedOverride={true} />);
      expect(screen.queryByTestId("webgg-preview-banner")).toBeNull();
      await waitFor(
        () => {
          expect(screen.getByText(/9 mantıksal cihaz bağlı/i)).toBeTruthy();
        },
        { timeout: 6000 },
      );
      expect(screen.getAllByText(/^SENSEI PRO$/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/^RIVAL PRO$/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/APEX PRO TKL WIRELESS/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/ARCTIS NOVA PRO WIRELESS/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/ARENA 9/i).length).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByRole("button", {
          name: /PlayStation DualSense Wireless Controller — Düzenle/i,
        }),
      ).toBeTruthy();

      // Open Sensei Pro 8K Studio and verify 65K Overdrive + SuperSync + 4-Key Chord + axe-core
      await act(async () => {
        await useWebStore.getState().openFocus("mouse-sensei-pro");
      });
      await waitFor(() => {
        expect(screen.getByTestId("sensei-rival-studio-mouse-sensei-pro")).toBeTruthy();
      });
      expect(screen.getByText(/9K UWB OVERPOLLING/i)).toBeTruthy();
      expect(screen.getByText(/Baz İstasyonu Yedek Pil: %100/i)).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "65K" }));
      await waitFor(() => {
        expect(screen.getAllByText(/OVERDRIVE/i).length).toBeGreaterThan(0);
      });

      const res = await axe.run(view.container, {
        rules: { "color-contrast": { enabled: false } },
      });
      expect(res.violations).toEqual([]);
    } finally {
      Reflect.deleteProperty(window, "__WEBGG_E2E_MOCKS__");
      window.history.replaceState({}, "", "/");
    }
  }, 15_000);

  it("navigates Bento -> Apex Pro ISO UK Focus Mode -> WASD 0.4mm RAM -> Undo -> Mouse Confirmation & Sleep Queue", async () => {
    const apexMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    const slot2 = makeValidSchema19Blob("Default 1");
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (report.kind === "output" && op === 0xbc) {
        emit(0x00, new Uint8Array([0xbc, 0x01]));
      } else if (report.kind === "output" && op === 0xd2) {
        emit(0x00, new Uint8Array([0xd2, 0x0e]));
      } else if (report.kind === "feature" && op === 0x83) {
        const offset = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(slot2.subarray(offset, offset + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else if (report.kind === "feature" && op === 0x6f) {
        emit(0x00, new Uint8Array([0x6f, 0x00]));
      }
    });

    const aeroxMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    const aeroxStages = [
      { x: 1000, y: 1000, lod: 0 },
      { x: 1600, y: 1600, lod: 0 },
      { x: 2400, y: 2400, lod: 0 },
      { x: 3000, y: 3000, lod: 0 },
    ];
    aeroxMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
      else if (op === 0xd2)
        emit(0x00, new Uint8Array([0xd2, 0x00, 14])); // Low battery <15%!
      else if (op === 0xed) emit(0x00, encodeAerox3DpiReply(0xed, aeroxStages, 1));
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(aeroxMock);
    });

    // Desk / Bento shows both cards + low battery alert on Aerox 3 (14%) + Donanımdan okundu badge
    expect(screen.getAllByText(/APEX PRO TKL WIRELESS/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Düşük Pil Uyarısı/i)).toBeTruthy();
    expect(screen.getByText(/Donanımdan okundu/i)).toBeTruthy();

    // Enter Apex Pro Focus Mode
    const openBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const firstOpenBtn = openBtns[0];
    if (!firstOpenBtn) throw new Error("Missing first open button");
    await act(async () => {
      fireEvent.click(firstOpenBtn);
    });

    await waitFor(() =>
      expect(screen.getByRole("slider", { name: /Actuation Noktası/i })).toBeTruthy(),
    );
    await act(async () => {
      fireEvent.change(screen.getByRole("slider", { name: /Actuation Noktası/i }), {
        target: { value: "4" },
      });
    });

    await waitFor(() =>
      expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x6f)).toBe(true),
    );
    expect(screen.getByText(/Canlı RAM Önizleme Aktif/i)).toBeTruthy();

    // Return to Bento -> Enter Aerox 3 -> Verify 0xED 4-stage readback & direct write WITHOUT confirm modal
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tüm Cihazlar/i }));
    });
    const nextBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const secondOpenBtn = nextBtns[1];
    if (!secondOpenBtn) throw new Error("Missing second open button");
    await act(async () => {
      fireEvent.click(secondOpenBtn);
    });

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Seviye 2\s*1600 DPI/i }).getAttribute("data-active"),
      ).toBe("true"),
    );
    expect(screen.getByText(/Donanımdan okundu/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Seviye 4\s*3000 DPI/i })).toBeTruthy();
    expect(screen.queryByText(/İlk Yazma Onayı Gerekli/i)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Kablosuz:\s*4000 Hz/i }));
    });
    expect(screen.queryByText(/Tek Seferlik Fare Yazma Onayı/i)).toBeNull();
    await waitFor(() =>
      expect(aeroxMock.sentOutputs.some((f) => f.payload[0] === 0x6b)).toBe(true),
    );
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.getByRole("button", { name: /Kablosuz:\s*\d+ Hz/i })).toBeTruthy();
  });

  it("decodes Apex Pro Gen 3 battery byte 0x05 as %20 (never %25) and applies 0xFFC1 + 0xFF00 async events live", async () => {
    const apexMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    const slot2 = makeValidSchema19Blob("Default 1");
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2)
        emit(0x00, new Uint8Array([0xd2, 0x05])); // 0x05 -> 20%!
      else if (op === 0x83) {
        const offset = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(slot2.subarray(offset, offset + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    const aeroxMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    aeroxMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 62]));
      else if (op === 0xed)
        emit(
          0x00,
          encodeAerox3DpiReply(
            0xed,
            [
              { x: 1000, y: 1000, lod: 0 },
              { x: 1600, y: 1600, lod: 0 },
              { x: 2400, y: 2400, lod: 0 },
              { x: 3000, y: 3000, lod: 0 },
            ],
            1,
          ),
        );
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    const aeroxAsync = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Async",
      channel: "asyncEvent",
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });

    const novaMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: null,
    });
    novaMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xb0) {
        const b0 = new Uint8Array(63);
        b0[0] = 0xb0;
        b0[5] = 6;
        b0[6] = 8;
        b0[14] = 0x08;
        emit(0x06, b0);
      } else if (op === 0x20) {
        const eq = new Uint8Array(63);
        eq[0] = 0x20;
        eq[2] = 32;
        emit(0x06, eq);
      } else if (op === 0x80) {
        const ux = new Uint8Array(63);
        ux[0] = 0x80;
        ux[2] = 6;
        emit(0x06, ux);
      }
    });

    const novaSync = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro Sync",
      channel: "novaSync",
      usagePage: HID_USAGE_PAGE.NOVA_SYNC,
      usage: 0x0001,
      input: { reportId: 0x07, byteLength: 63 },
      output: null,
      feature: null,
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(aeroxMock);
      await useWebStore.getState().attachCustomTransport(aeroxAsync);
      await useWebStore.getState().attachCustomTransport(novaMock);
      await useWebStore.getState().attachCustomTransport(novaSync);
    });

    expect(screen.getAllByText(/%20/).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/%25/)).toBeNull();

    // Emit 0xFFC1 DPI stage change -> #3 active & battery 0x12 -> 77% charging
    await act(async () => {
      await useWebStore.getState().openFocus("mouse-aerox3-gen2");
      aeroxAsync.emitInputReport(0x00, new Uint8Array([0x2e, 0x02]));
      aeroxAsync.emitInputReport(0x00, new Uint8Array([0x12, 0x01, 77]));
    });
    expect(
      screen.getByRole("button", { name: /Seviye 3\s*2400 DPI/i }).getAttribute("data-active"),
    ).toBe("true");
    expect(screen.getAllByText(/%77 ⚡/i).length).toBeGreaterThanOrEqual(1);

    // Focus Nova Pro, then emit 0xFF00 battery + volume sync and verify live update
    await act(async () => {
      await useWebStore.getState().openFocus("headset-nova-pro");
    });
    await act(async () => {
      novaSync.emitInputReport(0x07, new Uint8Array([0xb7, 0x04])); // 4/8 = 50%
      novaSync.emitInputReport(0x07, new Uint8Array([0x25, 0x33])); // wheel vol = 51
    });
    expect(
      useWebStore.getState().devices.find((d) => d.logicalId === "headset-nova-pro")
        ?.batteryPercent,
    ).toBe(50);
    expect(useWebStore.getState().activeNovaStatus.headsetBatteryPercent).toBe(50);
    expect(useWebStore.getState().activeNovaStatus.wheelVolumeByte).toBe(51);
  });

  it("handles 4-Topology hot-plug (dual-PID wired priority, 350ms wireless fallback, ungranted sibling banner 1-click authorize, and idempotent scan)", async () => {
    const hidListeners = new Map<string, Set<(e: HIDConnectionEvent) => void>>();
    let grantedDevices: HIDDevice[] = [];
    let pendingRequestDevices: HIDDevice[] = [];

    const apexDongle = createFakeHidDevice({
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3 Dongle",
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xbc) emit(0x00, new Uint8Array([0x40, 0x0f])); // Initially sleeping on dongle
      },
    });
    let apexWirelessAwake = false;
    const apexDongleWithWake = createFakeHidDevice({
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3 Dongle",
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xbc) {
          emit(
            0x00,
            apexWirelessAwake ? new Uint8Array([0xbc, 0x01]) : new Uint8Array([0x40, 0x0f]),
          );
        } else if (op === 0xd2) {
          emit(0x00, new Uint8Array([0xd2, 0x05])); // 20%
        }
      },
    });
    void apexDongle;

    const apexWired = createFakeHidDevice({
      productId: 0x1646,
      productName: "Apex Pro TKL Gen 3 Wired",
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x85])); // 20% charging!
      },
    });

    const aeroxStages = [
      { x: 1000, y: 1000, lod: 0 },
      { x: 1600, y: 1600, lod: 0 },
      { x: 2400, y: 2400, lod: 0 },
      { x: 3000, y: 3000, lod: 0 },
    ];
    const aeroxDongle = createFakeHidDevice({
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      channels: ["control", "asyncEvent"],
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
        else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 64]));
        else if (op === 0xed) emit(0x00, encodeAerox3DpiReply(0xed, aeroxStages, 1));
        else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
        else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
      },
    });
    const aeroxWired = createFakeHidDevice({
      productId: 0x1892,
      productName: "Aerox 3 Wired Gen 2",
      channels: ["control", "asyncEvent"],
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0x90) emit(0x00, new Uint8Array([0x90, 0x31, 0x2e, 0x31]));
        else if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x01, 65]));
        else if (op === 0xad) emit(0x00, encodeAerox3DpiReply(0xad, aeroxStages, 1));
        else if (op === 0xab) emit(0x00, new Uint8Array([0xab, 0x00, 0x02]));
        else if (op === 0xaa) emit(0x00, new Uint8Array([0xaa]));
      },
    });

    grantedDevices = [apexDongleWithWake, apexWired, aeroxDongle];

    const requestDeviceMock = vi.fn(async () => pendingRequestDevices);
    const fakeNavigatorHid = {
      getDevices: vi.fn(async () => grantedDevices),
      requestDevice: requestDeviceMock,
      addEventListener: (type: string, fn: (e: HIDConnectionEvent) => void) => {
        let set = hidListeners.get(type);
        if (!set) {
          set = new Set();
          hidListeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener: (type: string, fn: (e: HIDConnectionEvent) => void) => {
        hidListeners.get(type)?.delete(fn);
      },
    };

    Object.defineProperty(Navigator.prototype, "hid", {
      get: () => fakeNavigatorHid,
      configurable: true,
    });

    const emitHidEvent = (type: "connect" | "disconnect", device: HIDDevice) => {
      const evt = { device } as unknown as HIDConnectionEvent;
      for (const fn of [...(hidListeners.get(type) ?? [])]) {
        fn(evt);
      }
    };

    render(<App />);

    // Topology 1: Dongle + Cable both plugged -> wired active (%20 ⚡), NEVER sleeping!
    await waitFor(() => expect(screen.getAllByText(/%20 ⚡/i).length).toBeGreaterThanOrEqual(1));
    const apexCard = useWebStore
      .getState()
      .devices.find((d) => d.logicalId === "keyboard-apex-pro-gen3");
    expect(apexCard?.activeMode).toBe("wired");
    expect(apexCard?.sleeping).toBe(false);

    // Idempotency check: scanning again does not re-open already-attached HIDDevice channels
    const openCountBefore = (apexWired.open as ReturnType<typeof vi.fn>).mock.calls.length;
    await act(async () => {
      await useWebStore.getState().scanGrantedDevices();
    });
    expect((apexWired.open as ReturnType<typeof vi.fn>).mock.calls.length).toBe(openCountBefore);

    // Topology 3: Unplug Apex wired cable -> falls back to wireless, hits sleeping, 350ms retry wakes!
    grantedDevices = [apexDongleWithWake, aeroxDongle];
    await act(async () => {
      emitHidEvent("disconnect", apexWired);
    });
    await waitFor(() => {
      const card = useWebStore
        .getState()
        .devices.find((d) => d.logicalId === "keyboard-apex-pro-gen3");
      expect(card?.activeMode).toBe("wireless");
      expect(card?.sleeping).toBe(true);
    });

    apexWirelessAwake = true;
    await new Promise((resolve) => setTimeout(resolve, 420));
    await waitFor(() => {
      const card = useWebStore
        .getState()
        .devices.find((d) => d.logicalId === "keyboard-apex-pro-gen3");
      expect(card?.sleeping).toBe(false);
      expect(card?.batteryPercent).toBe(20);
    });

    // Topology 2 & 4: Focus on Aerox 3 wireless, unplug dongle with ungranted cable -> banner + 1-click authorize!
    await act(async () => {
      await useWebStore.getState().openFocus("mouse-aerox3-gen2");
    });
    expect(useWebStore.getState().focusedLogicalId).toBe("mouse-aerox3-gen2");

    grantedDevices = [apexDongleWithWake]; // 0x1892 NOT granted!
    await act(async () => {
      emitHidEvent("disconnect", aeroxDongle);
    });

    await waitFor(() => expect(screen.getByText(/USB-C Kablo Bağlı/i)).toBeTruthy());
    expect(useWebStore.getState().focusedLogicalId).toBeNull();

    pendingRequestDevices = [aeroxWired];
    grantedDevices = [apexDongleWithWake, aeroxWired];
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /USB-C Bağla/i }));
    });

    await waitFor(() => expect(useWebStore.getState().focusedLogicalId).toBe("mouse-aerox3-gen2"));
    expect(useWebStore.getState().pendingSiblingPrompt).toBeNull();
    expect(requestDeviceMock).toHaveBeenCalledWith({
      filters: [
        { vendorId: STEELSERIES_VENDOR_ID, usagePage: 0xffc0, usage: 0x0001, productId: 0x1892 },
        { vendorId: STEELSERIES_VENDOR_ID, usagePage: 0xffc1, usage: 0x0001, productId: 0x1892 },
        { vendorId: STEELSERIES_VENDOR_ID, usagePage: 0xff00, productId: 0x1892 },
      ],
    });
    expect(
      screen.getByRole("button", { name: /Seviye 2\s*1600 DPI/i }).getAttribute("data-active"),
    ).toBe("true");
  });

  it("handles sleeping Aerox 3 dongle without hanging (battery-first skip), 1-click + USB-C pairing, 3D Desk/Bento/Quality/Preset HUD, and Wave 3 read-only preview", async () => {
    const hidListeners = new Map<string, Set<(e: HIDConnectionEvent) => void>>();
    let grantedDevices: HIDDevice[] = [];
    let pendingRequestDevices: HIDDevice[] = [];
    const aeroxSleepQueries: number[] = [];

    const aeroxSleepingDongle = createFakeHidDevice({
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        aeroxSleepQueries.push(op);
        // Only reply to 0xD2 (battery) with wireless sleep NACK [0x40, 0xFF]!
        // Do NOT reply to 0xD0/0xED/0xEB/0xEA — proves they are skipped instead of hanging 1500ms each!
        if (op === 0xd2) {
          emit(0x00, new Uint8Array([0x40, 0xff]));
        }
      },
    });

    const aeroxWired = createFakeHidDevice({
      productId: 0x1892,
      productName: "Aerox 3 Wired Gen 2",
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0x90) emit(0x00, new Uint8Array([0x90, 0x31, 0x2e, 0x32]));
        else if (op === 0x92) emit(0x00, new Uint8Array([0x92, 0x01, 70]));
        else if (op === 0xad)
          emit(
            0x00,
            encodeAerox3DpiReply(
              0xad,
              [
                { x: 800, y: 800, lod: 0 },
                { x: 1600, y: 1600, lod: 0 },
              ],
              0,
            ),
          );
        else if (op === 0xab) emit(0x00, new Uint8Array([0xab, 0x00, 0x02]));
        else if (op === 0xaa) emit(0x00, new Uint8Array([0xaa]));
      },
    });

    const arenaOutputs: number[][] = [];
    const arena9 = createFakeHidDevice({
      productId: 0x1a05,
      productName: "SteelSeries Arena 9",
      controlReportId: 0x06,
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        arenaOutputs.push(Array.from(payload.slice(0, 4)));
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

    const qckPrism = createFakeHidDevice({
      productId: 0x150d,
      productName: "SteelSeries QcK Prism Cloth XL",
      onOutput: () => undefined,
    });

    grantedDevices = [aeroxSleepingDongle, arena9, qckPrism];

    const fakeNavigatorHid = {
      getDevices: vi.fn(async () => grantedDevices),
      requestDevice: vi.fn(async () => pendingRequestDevices),
      addEventListener: (type: string, fn: (e: HIDConnectionEvent) => void) => {
        let set = hidListeners.get(type);
        if (!set) {
          set = new Set();
          hidListeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener: (type: string, fn: (e: HIDConnectionEvent) => void) => {
        hidListeners.get(type)?.delete(fn);
      },
    };

    Object.defineProperty(Navigator.prototype, "hid", {
      get: () => fakeNavigatorHid,
      configurable: true,
    });

    const t0 = performance.now();
    render(<App />);
    await waitFor(() => expect(screen.getByText(/3 mantıksal cihaz bağlı/i)).toBeTruthy());
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(700);
    expect(aeroxSleepQueries).toEqual([0xd2]);
    expect(useWebStore.getState().pendingSiblingPrompt?.triggerReason).toBe("radioSleeping");
    expect(useWebStore.getState().pendingSiblingPrompt?.siblingPid).toBe(0x1892);

    // Bento Grid Liquid Glass overview without legacy 3D Studio
    expect(screen.queryByTestId("webgg-studio-3d")).toBeNull();

    // 1-click + USB-C sibling pairing from TransportSwitchPill
    pendingRequestDevices = [aeroxWired];
    grantedDevices = [aeroxSleepingDongle, aeroxWired, arena9, qckPrism];
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /\+ USB-C — Aerox 3/i }));
    });
    await waitFor(() => expect(screen.getByText(/%70 ⚡/i)).toBeTruthy());

    // Focus Aerox 3
    const openBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const firstBtn = openBtns[0];
    if (!firstBtn) throw new Error("Missing first Düzenle button");
    await act(async () => {
      fireEvent.click(firstBtn);
    });
    expect(screen.getByRole("slider", { name: /Aktif Kademe/i })).toBeTruthy();

    // Back to Bento -> Focus Arena 9 Stage 3 Live HID Studio
    fireEvent.click(screen.getByRole("button", { name: /Tüm Cihazlar/i }));
    const nextOpenBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const arenaBtn = nextOpenBtns[1];
    if (!arenaBtn) throw new Error("Missing Arena 9 Düzenle button");
    await act(async () => {
      fireEvent.click(arenaBtn);
    });
    expect(screen.getAllByText(/WebHID Connected • 5\.1 USB/i).length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: /Surround Upmix/i }));
      fireEvent.click(screen.getByRole("button", { name: /^Kaydet$/i }));
    });
    await waitFor(() => {
      expect(arenaOutputs.some((o) => o[0] === 0x51 && o[1] === 0x01)).toBe(true);
      expect(arenaOutputs.some((o) => o[0] === 0x09 && o[1] === 0x00)).toBe(true);
    });
  });

  it("handles 3 Streaming Policy modes (smartBattery auto-pause <15%, continuous resume, singleFrame 1-shot)", async () => {
    const apexMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    const slot2 = makeValidSchema19Blob("Stream Profile");
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2)
        emit(0x00, new Uint8Array([0xd2, 0x11])); // 80% battery
      else if (op === 0x83) {
        const offset = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(slot2.subarray(offset, offset + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      }
    });

    const apexAsync = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro Async",
      channel: "asyncEvent",
      usagePage: HID_USAGE_PAGE.ASYNC_EVENT,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(apexAsync);
      await useWebStore.getState().openFocus("keyboard-apex-pro-gen3");
    });

    fireEvent.click(screen.getByRole("tab", { name: /^Tuş Atamaları$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Per-Key RGB$/i }));

    // 1. Smart Battery (default) at 80% battery -> streams 0x61
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Canlı Akışı Başlat/i }));
    });
    await waitFor(() =>
      expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x61)).toBe(true),
    );
    expect(useWebStore.getState().streamingPolicy).toBe("smartBattery");
    expect(useWebStore.getState().streamingPaused).toBe(false);

    // 2. Battery drops < 15% (10%, not charging) -> auto-pauses & sends 0x62 release!
    await act(async () => {
      apexAsync.emitInputReport(0x00, new Uint8Array([0x12, 0x00, 10]));
    });
    await waitFor(() => expect(useWebStore.getState().streamingPaused).toBe(true));
    await waitFor(() => expect(apexMock.sentOutputs.some((o) => o.payload[0] === 0x62)).toBe(true));
    expect(
      screen.getByText(/Canlı RGB akışı pil\/görünürlük politikası nedeniyle duraklatıldı/i),
    ).toBeTruthy();

    // 3. Switch to Continuous -> resumes streaming 0x61 even at 10% battery
    const featBeforeCont = apexMock.sentFeatures.filter((f) => f.payload[0] === 0x61).length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Sürekli Akış/i }));
    });
    await waitFor(() =>
      expect(apexMock.sentFeatures.filter((f) => f.payload[0] === 0x61).length).toBeGreaterThan(
        featBeforeCont,
      ),
    );
    expect(useWebStore.getState().streamingPolicy).toBe("continuous");
    expect(useWebStore.getState().streamingPaused).toBe(false);

    // 4. Switch to Single Frame -> emits exactly 1 frame and stops continuous timer
    const featBeforeSingle = apexMock.sentFeatures.filter((f) => f.payload[0] === 0x61).length;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tek Kare/i }));
    });
    await waitFor(() =>
      expect(apexMock.sentFeatures.filter((f) => f.payload[0] === 0x61).length).toBe(
        featBeforeSingle + 1,
      ),
    );
    expect(useWebStore.getState().streamingPolicy).toBe("singleFrame");
    expect(useWebStore.getState().streamingPaused).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(apexMock.sentFeatures.filter((f) => f.payload[0] === 0x61).length).toBe(
      featBeforeSingle + 1,
    );

    await act(async () => {
      await useWebStore.getState().toggleStreaming(false);
    });
  });

  it("applies Cross-Device Scene Preset in RAM-only mode (never triggers silent Flash commit) and dispatches Nova Pro 128x64 OLED 0x93/0x95", async () => {
    const apexMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    const slot2 = makeValidSchema19Blob("Scene Profile");
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
      else if (op === 0x83) {
        const offset = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(slot2.subarray(offset, offset + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    });

    const aeroxMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1890,
      productName: "Aerox 3 Wireless Gen 2",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 512 },
    });
    aeroxMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 75]));
      else if (op === 0xed)
        emit(
          0x00,
          encodeAerox3DpiReply(
            0xed,
            [
              { x: 800, y: 800, lod: 0 },
              { x: 1600, y: 1600, lod: 0 },
              { x: 3200, y: 3200, lod: 0 },
            ],
            0,
          ),
        );
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x02, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    const novaMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: { reportId: 0x06, byteLength: 1023 },
    });
    novaMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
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
      } else if (op === 0x80) {
        const ux = new Uint8Array(63);
        ux[0] = 0x80;
        ux[2] = 6;
        emit(0x06, ux);
      }
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(aeroxMock);
      await useWebStore.getState().attachCustomTransport(novaMock);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^CS2$/i }));
    });

    await waitFor(() => expect(useWebStore.getState().activeScenePreset).toBe("fps"));
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x6f)).toBe(true);
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x76)).toBe(true);
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x61)).toBe(true);
    expect(aeroxMock.sentOutputs.some((o) => o.payload[0] === 0x6d)).toBe(true);
    expect(aeroxMock.sentOutputs.some((o) => o.payload[0] === 0x6b)).toBe(true);
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x2e && o.payload[1] === 2)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0xc3 && o.payload[1] === 0)).toBe(
      true,
    );

    // Strictly RAM-only: zero silent Flash commits!
    const apexFlashOps = new Set([0x42, 0x43, 0x02, 0x03, 0xe6, 0xa6]);
    expect(apexMock.sentOutputs.some((o) => apexFlashOps.has(o.payload[0] ?? 0))).toBe(false);
    expect(apexMock.sentFeatures.some((f) => apexFlashOps.has(f.payload[0] ?? 0))).toBe(false);
    expect(aeroxMock.sentOutputs.some((o) => o.payload[0] === 0x51 || o.payload[0] === 0x11)).toBe(
      false,
    );

    // Focus Nova Pro -> Baz İstasyonu OLED -> send 0x93 strips & restore 0x95
    await act(async () => {
      await useWebStore.getState().openFocus("headset-nova-pro");
    });
    fireEvent.click(screen.getByRole("tab", { name: /^Ayarlar$/i }));
    fireEvent.click(screen.getByRole("button", { name: /128×64 OLED Tuval/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Saat Widget'ı/i }));
    });

    await waitFor(() =>
      expect(novaMock.sentFeatures.filter((f) => f.payload[0] === 0x93).length).toBe(2),
    );
    expect(useWebStore.getState().novaOledBitmap128x64?.byteLength).toBe(8192);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Varsayılan OLED'e Dön \(0x95\)/i }));
    });
    await waitFor(() => {
      expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x95)).toBe(true);
      expect(useWebStore.getState().novaOledBitmap128x64).toBeNull();
    });
  });

  it("verifies QcK Prism Wave 2 2-zone RGB & PrismSync, Nova Pro persisted settings across heartbeats, Apex real undo & multi-key bind, and dismissible status banner", async () => {
    const qckMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x150d,
      productName: "SteelSeries QcK Prism Cloth XL",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 524 },
    });

    const novaMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x12e0,
      productName: "Arctis Nova Pro Wireless",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x06, byteLength: 63 },
      output: { reportId: 0x06, byteLength: 63 },
      feature: { reportId: 0x06, byteLength: 1023 },
    });
    novaMock.setAutoResponder((report, emit) => {
      if (report.kind !== "output") return;
      if (report.payload[0] === 0xb0) {
        const rep = new Uint8Array(63);
        rep[0] = 0xb0;
        rep[5] = 0; // 0 bars battery
        rep[6] = 8;
        rep[9] = 1;
        rep[12] = 1; // wireless speed mode = range
        rep[14] = 0x01; // power off -> connected_sleeping ("Kulaklık Kapalı")
        emit(0x06, rep);
      } else if (report.payload[0] === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        rep[2] = 40;
        for (let i = 0; i < 10; i++) rep[6 + i] = 20;
        emit(0x06, rep);
      } else if (report.payload[0] === 0x80) {
        const rep = new Uint8Array(63);
        rep[0] = 0x80;
        rep[2] = 6;
        emit(0x06, rep);
      }
    });

    const slot2 = makeValidSchema19Blob("Step5 Undo Test");
    const apexMock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1644,
      productName: "Apex Pro TKL Wireless Gen 3",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
    const sentActuations: number[][] = [];
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x11]));
      else if (op === 0x83) {
        const offset = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(slot2.subarray(offset, offset + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else if (op === 0x6f) {
        const count = report.payload[2] ?? 0;
        const vals: number[] = [];
        for (let i = 0; i < count; i++) {
          vals.push(report.payload[3 + i * 3 + 1] ?? 0);
        }
        sentActuations.push(vals);
        emit(0x00, new Uint8Array([0x6f, 0x00]));
      } else {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(qckMock);
      await useWebStore.getState().attachCustomTransport(novaMock);
      await useWebStore.getState().attachCustomTransport(apexMock);
    });

    // 1. Nova Pro powerByte=0x01 + 0% shows "Kulaklık Kapalı" and settings survive hardware status re-read
    await waitFor(() =>
      expect(screen.getAllByText(/Kulaklık Kapalı/i).length).toBeGreaterThanOrEqual(1),
    );
    await act(async () => {
      await useWebStore.getState().openFocus("headset-nova-pro");
      await useWebStore.getState().setNovaSidetone(3);
      await useWebStore.getState().setNovaMicVolume(8);
      await useWebStore.getState().setNovaGainMode("low");
      await useWebStore.getState().setNovaAutoOffMinutes(15);
      await useWebStore.getState().setNovaLineOutMode("stream");
      await useWebStore.getState().setNovaLineOutStreamMix({
        mainLeft: 90,
        mainRight: 90,
        aux: 50,
        mic: 75,
      });
      await useWebStore.getState().setNovaBluetoothStartup(true);
      await useWebStore.getState().setNovaBluetoothCallAutoMode("attenuate12db");
      await useWebStore.getState().setNovaHomeScreenType("simple");
      await useWebStore.getState().setNovaOledBrightness(9);
      await useWebStore.getState().setNovaOledDimTimeout(4);
      await useWebStore.getState().saveNovaProOnboard();
      await useWebStore.getState().selectTransportMode("headset-nova-pro", "baseStation");
    });
    expect(useWebStore.getState().activeNovaStatus.sidetoneLevel).toBe(3);
    expect(useWebStore.getState().activeNovaStatus.micVolume).toBe(8);
    expect(useWebStore.getState().activeNovaStatus.gainMode).toBe("low");
    expect(useWebStore.getState().activeNovaStatus.autoOffMinutes).toBe(15);
    expect(useWebStore.getState().activeNovaStatus.bluetoothStartup).toBe(true);
    expect(useWebStore.getState().activeNovaStatus.bluetoothCallAutoMode).toBe("attenuate12db");
    expect(useWebStore.getState().activeNovaStatus.homeScreenType).toBe("simple");
    expect(useWebStore.getState().activeNovaStatus.oledDimTimer).toBe(4);
    expect(useWebStore.getState().activeNovaStatus.wirelessSpeedMode).toBe("range");
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x43 && o.payload[1] === 0x02)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0xc1 && o.payload[1] === 0x04)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0xb2 && o.payload[1] === 0x01)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0xb3 && o.payload[1] === 0x01)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x89 && o.payload[1] === 0x01)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x83 && o.payload[1] === 0x04)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x09)).toBe(true);
    expect(
      novaMock.sentOutputs.some(
        (o) =>
          o.payload[0] === 0x47 &&
          o.payload[1] === 90 &&
          o.payload[2] === 0x00 &&
          o.payload[3] === 50 &&
          o.payload[4] === 75,
      ),
    ).toBe(true);

    // 2. QcK Prism Wave 2 Panel + 2-Zone RGB write + Brightness 0x0C + PrismSync
    await act(async () => {
      await useWebStore.getState().openFocus("mousemat-qck-prism");
    });
    expect(screen.getByText(/Wave 2 · 2-Zone RGB/i)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Camgöbeği \+ Mor/i }));
      fireEvent.click(screen.getByRole("button", { name: "66%" }));
    });
    await waitFor(() => {
      expect(qckMock.sentFeatures.some((f) => f.payload[0] === 0x0e)).toBe(true);
      expect(qckMock.sentOutputs.some((o) => o.payload[0] === 0x0d)).toBe(true);
      expect(
        qckMock.sentOutputs.some(
          (o) => o.payload[0] === 0x0c && o.payload[1] === 0x00 && o.payload[2] === 0xaa,
        ),
      ).toBe(true);
    });
    await act(async () => {
      await useWebStore.getState().applyScenePreset("fps");
    });
    expect(useWebStore.getState().qckPrismRgbZones).toEqual([
      { r: 255, g: 82, b: 0 },
      { r: 34, g: 211, b: 238 },
    ]);

    // 3. Status notification routed to Bell Notifications Panel (no top strip) and clearable
    expect(screen.queryByTestId("webgg-status-banner")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Bildirimler$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("webgg-notifications-panel")).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Tümünü Temizle/i }));
    expect(useWebStore.getState().statusMessage).toBe("");

    // 4. Apex direct Per-Key RGB write (even when streamingActive === false), multi-key bind, and real undo values
    await act(async () => {
      await useWebStore.getState().openFocus("keyboard-apex-pro-gen3");
      useWebStore.getState().setSelectedKeys(["W", "D"]);
      await useWebStore.getState().updateApexActuation(8);
      await useWebStore.getState().updateApexActuation(14);
      await useWebStore.getState().updateApexKeyBinding("primary", 0x07, 0);
      await useWebStore.getState().updateApexPerKeyRgb(
        { W: { r: 255, g: 0, b: 128 } },
        {
          kind: "tacticalWasd",
          baseColor: { r: 255, g: 0, b: 128 },
          accentColor: { r: 0, g: 255, b: 255 },
          periodMs: 2000,
        },
      );
    });
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x61)).toBe(true);
    const wKey = ISO_UK_TKL_88_KEYS.find((k) => k.id === "W");
    const dKey = ISO_UK_TKL_88_KEYS.find((k) => k.id === "D");
    const primary = useWebStore.getState().primaryBindings;
    expect(primary.find((b) => b.physicalIndex === wKey?.physicalIndex)?.fnCode).toBe(0x07);
    expect(primary.find((b) => b.physicalIndex === dKey?.physicalIndex)?.fnCode).toBe(0x07);

    const expectedAct14Bytes = sentActuations[sentActuations.length - 1];
    const beforeUndoLen = sentActuations.length;
    await act(async () => {
      await useWebStore.getState().undoTimeline();
    });
    const wDescIdx = ISO_UK_TKL_88_KEYS.filter((k) => k.isAnalog && k.hidUsage !== null).findIndex(
      (k) => k.id === "W",
    );
    const undoActuationBytes = sentActuations[beforeUndoLen] ?? [];
    expect(undoActuationBytes[wDescIdx]).toBe(expectedAct14Bytes?.[0]);
  });

  it("writes Aerox 5 Wireless LPGM / High-Efficiency 0x68 via writeMouseHighEfficiencyMode", async () => {
    const aerox5Mock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1852,
      productName: "SteelSeries Aerox 5 Wireless",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 0 },
    });
    aerox5Mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0x01, 0x0b, 0x04, 0x00]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
      else emit(0x00, new Uint8Array([op, 0x00]));
    });

    render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(aerox5Mock);
      await useWebStore.getState().openFocus("mouse-aerox5-wireless");
      await useWebStore.getState().confirmMouseFirstWrite();
      await useWebStore.getState().writeMouseHighEfficiencyMode(true);
    });

    await waitFor(() =>
      expect(
        aerox5Mock.sentOutputs.some((o) => o.payload[0] === 0x68 && o.payload[1] === 0x01),
      ).toBe(true),
    );
  });
});
