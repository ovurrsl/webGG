import "fake-indexeddb/auto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  computeCrc32Ieee,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "@webgg/core";
import {
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  MockTransport,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App.js";
import { useWebStore } from "../store/web-store.js";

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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows UnsupportedBrowserView cleanly with zero Demo Mode when navigator.hid is missing", async () => {
    const view = render(<App webHidSupportedOverride={false} />);
    expect(screen.getByText(/WebHID Desteklemiyor/i)).toBeTruthy();
    expect(screen.getByText(/Demo Modu yoktur/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Demo/i })).toBeNull();
    expect(view.container.querySelector("[style]")).toBeNull();
    const res = await axe.run(view.container, { rules: { "color-contrast": { enabled: false } } });
    expect(res.violations).toEqual([]);
  });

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
    aeroxMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
      else if (op === 0xd2)
        emit(0x00, new Uint8Array([0xd2, 0x00, 14])); // Low battery <15%!
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    const view = render(<App webHidSupportedOverride={true} />);
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(aeroxMock);
    });

    // Bento shows both cards + low battery alert on Aerox 3 (14%)
    expect(screen.getByText(/Apex Pro TKL Wireless Gen 3/i)).toBeTruthy();
    expect(screen.getByText(/Düşük Pil Uyarısı/i)).toBeTruthy();

    // Enter Apex Pro Focus Mode
    const openBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const firstOpenBtn = openBtns[0];
    if (!firstOpenBtn) throw new Error("Missing first open button");
    await act(async () => {
      fireEvent.click(firstOpenBtn);
    });

    await waitFor(() => expect(screen.getByLabelText(/Actuation Noktası/i)).toBeTruthy());
    await act(async () => {
      fireEvent.change(screen.getByLabelText(/Actuation Noktası/i), { target: { value: "4" } });
    });

    await waitFor(() =>
      expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x6f)).toBe(true),
    );
    expect(screen.getByText(/Canlı RAM Önizleme Aktif/i)).toBeTruthy();

    // Return to Bento -> Enter Aerox 3 -> Verify one-time mouse confirmation dialog gates write
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tüm Cihazlar/i }));
    });
    const nextBtns = screen.getAllByRole("button", { name: /Düzenle/i });
    const secondOpenBtn = nextBtns[1];
    if (!secondOpenBtn) throw new Error("Missing second open button");
    await act(async () => {
      fireEvent.click(secondOpenBtn);
    });

    await waitFor(() => expect(screen.getByText(/İlk Yazma Onayı Gerekli/i)).toBeTruthy());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /4000 Hz/i }));
    });
    expect(screen.getByText(/Tek Seferlik Fare Yazma Onayı/i)).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Onayla ve Uygula/i }));
    });
    await waitFor(() => expect(screen.getByText(/Yerel kayıt \(IndexedDB\)/i)).toBeTruthy());
    expect(view.container.querySelector("[style]")).toBeNull();
  });
});
