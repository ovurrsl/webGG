import "fake-indexeddb/auto";
import { act, cleanup } from "@testing-library/react";
import {
  computeCrc32Ieee,
  type QuickSetLoadoutRecord,
  SafetyFirewall,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "@webgg/core";
import {
  createHardwareFixtureTransport,
  HID_USAGE_PAGE,
  HID_USAGE_VENDOR_DEFAULT,
  MockTransport,
  STEELSERIES_VENDOR_ID,
} from "@webgg/transport";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

function makeAerox3DpiReply(stages: readonly number[], activeIdx: number): Uint8Array {
  const out = new Uint8Array(64);
  const view = new DataView(out.buffer);
  out[0] = 0xed;
  out[1] = stages.length;
  out[2] = activeIdx;
  for (let i = 0; i < stages.length; i++) {
    const dpi = stages[i] ?? 1000;
    view.setUint16(3 + i * 5, dpi, true);
    view.setUint16(5 + i * 5, dpi, true);
    out[7 + i * 5] = 0;
  }
  return out;
}

describe("Task 7: @webgg/web Studio Store Integration (Sonar DAC, Aim DPI, Prism Spatial, QuickSet Loadouts, Universal 0x1038)", () => {
  beforeEach(async () => {
    await useWebStore.getState().resetForTests(`webgg-t7-${Date.now()}-${Math.random()}`);
  });

  afterEach(async () => {
    cleanup();
    await useWebStore.getState().resetForTests(`webgg-t7-after-${Date.now()}-${Math.random()}`);
  });

  it("applySonarEqToDac pushes 0x06 0x33 + 0x06 0x2E to Nova Pro & Arena 9 with ZERO 0x09 Flash commits and updates store state", async () => {
    const novaMock = createHardwareFixtureTransport("nova-pro-base");
    novaMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xb0) {
        const rep = new Uint8Array(63);
        rep[0] = 0xb0;
        rep[5] = 7;
        rep[6] = 8;
        rep[14] = 0x08;
        emit(0x06, rep);
      } else if (op === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        for (let i = 0; i < 10; i++) rep[6 + i] = 20;
        emit(0x06, rep);
      } else if (op === 0x80) {
        emit(0x06, new Uint8Array([0x80, 0x01, 0x06, 0x00]));
      }
    });

    const arenaMock = createHardwareFixtureTransport("arena-9-base");
    arenaMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0x10) {
        const fw = new Uint8Array(63);
        fw[0] = 0x10;
        fw.set(new TextEncoder().encode("2.7.11\x00\x002.2.17"), 1);
        emit(0x06, fw);
      } else if (op === 0x20) {
        const rep = new Uint8Array(63);
        rep[0] = 0x20;
        for (let i = 0; i < 10; i++) rep[4 + i] = 20;
        emit(0x06, rep);
      } else if (op === 0x80) {
        emit(0x06, new Uint8Array([0x80, 0x01, 0x06]));
      }
    });

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(novaMock);
      await useWebStore.getState().attachCustomTransport(arenaMock);
    });

    const bands = [4, 2.5, 0, -1.5, 1, 2, 3.5, 1.5, -2, 3];
    await act(async () => {
      await useWebStore.getState().applySonarEqToDac("headset-nova-pro", bands, "Valorant Pro");
      await useWebStore.getState().applySonarEqToDac("audio-arena-9", bands, "Valorant Pro");
    });

    const novaEqOut = novaMock.sentOutputs.find((o) => o.payload[0] === 0x33);
    expect(novaEqOut?.reportId).toBe(0x06);
    expect(novaEqOut?.payload[1]).toBe(28); // 2 * (10 + 4) = 28
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x2e && o.payload[1] === 0x04)).toBe(
      true,
    );
    expect(novaMock.sentOutputs.some((o) => o.payload[0] === 0x09)).toBe(false);

    const arenaEqOut = arenaMock.sentOutputs.find((o) => o.payload[0] === 0x33);
    expect(arenaEqOut?.reportId).toBe(0x06);
    expect(arenaMock.sentOutputs.some((o) => o.payload[0] === 0x09)).toBe(false);

    const novaDevice = useWebStore
      .getState()
      .sonarConnectedDevices.find((d) => d.logicalId === "headset-nova-pro");
    expect(novaDevice?.currentBands10Db).toEqual(bands);
    const arenaDevice = useWebStore
      .getState()
      .sonarConnectedDevices.find((d) => d.logicalId === "audio-arena-9");
    expect(arenaDevice?.currentBands10Db).toEqual(bands);
  });

  it("applyAimDpiToMouse writes volatile DPI stage (0x6D) to Aerox 3 with ZERO 0x51 Flash commit and respects Aerox 5 firstWriteConfirmed guard", async () => {
    const aerox3Mock = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    aerox3Mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 80]));
      else if (op === 0xed) emit(0x00, makeAerox3DpiReply([800, 1600, 2400, 3200], 1));
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    const aerox5Mock = createHardwareFixtureTransport("aerox-5-dongle");
    aerox5Mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 85]));
    });

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(aerox3Mock);
      await useWebStore.getState().attachCustomTransport(aerox5Mock);
    });

    await act(async () => {
      await useWebStore.getState().applyAimDpiToMouse("mouse-aerox3-gen2", 3200);
    });

    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x6d)).toBe(true);
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x51)).toBe(false);
    expect(
      useWebStore.getState().aimConnectedMice.find((m) => m.logicalId === "mouse-aerox3-gen2")
        ?.currentDpi,
    ).toBe(3200);

    // Aerox 5 without firstWriteConfirmed must NOT emit 0x6D and must surface confirmation notice
    await act(async () => {
      await useWebStore.getState().applyAimDpiToMouse("mouse-aerox5-wireless", 2400);
    });
    expect(aerox5Mock.sentOutputs.some((o) => o.payload[0] === 0x6d)).toBe(false);
    expect(useWebStore.getState().statusMessage).toMatch(/onay|confirm/i);
  });

  it("pushPrismSpatialFrame dispatches volatile RGB across connected devices respecting StreamingPolicyMode and zero Flash commits", async () => {
    const qckMock = createHardwareFixtureTransport("qck-prism-xl");
    const aerox3Mock = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    aerox3Mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32]));
      else if (op === 0xd2)
        emit(0x00, new Uint8Array([0xd2, 0x00, 10])); // 10% < 15% low battery
      else if (op === 0xed) emit(0x00, makeAerox3DpiReply([800, 1600], 1));
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(qckMock);
      await useWebStore.getState().attachCustomTransport(aerox3Mock);
    });

    const frameMap = new Map([
      ["mousemat-qck-prism", { r: 255, g: 81, b: 0 }],
      ["mouse-aerox3-gen2", { r: 34, g: 211, b: 238 }],
    ]);

    // smartBattery pauses 10%-battery Aerox 3, while QcK Prism updates
    await act(async () => {
      useWebStore.getState().setStreamingPolicy("smartBattery");
      await useWebStore.getState().pushPrismSpatialFrame(frameMap);
    });
    expect(qckMock.sentFeatures.some((f) => f.payload[0] === 0x0e)).toBe(true);
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x61)).toBe(false);

    // continuous pushes to low-battery Aerox 3 too (volatile 0x61 only, zero 0x51 Flash)
    await act(async () => {
      useWebStore.getState().setStreamingPolicy("continuous");
      await useWebStore.getState().pushPrismSpatialFrame(frameMap);
    });
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x61)).toBe(true);
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x51)).toBe(false);
  });

  it("QuickSet loadouts persist across IndexedDB v3, export/import JSON, and apply RAM/DAC/OLED without Flash commits", async () => {
    const validBlob = makeValidSchema19Blob("QuickSet Base");
    const apexMock = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    apexMock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x10]));
      else if (op === 0x83) {
        const off = new DataView(
          report.payload.buffer,
          report.payload.byteOffset,
          report.payload.byteLength,
        ).getUint32(5, true);
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(validBlob.subarray(off, off + 512), 2);
        apexMock.enqueueFeatureResponse(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    });

    const aerox3Mock = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    aerox3Mock.setAutoResponder((report, emit) => {
      const op = report.payload[0] ?? 0;
      if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x32]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 80]));
      else if (op === 0xed) emit(0x00, makeAerox3DpiReply([800, 1600, 2400], 1));
      else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
      else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    });

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(apexMock);
      await useWebStore.getState().attachCustomTransport(aerox3Mock);
    });

    const loadout: QuickSetLoadoutRecord = {
      id: "custom-val-pro",
      name: "Valorant Clutch",
      gameTitle: "Valorant",
      builtIn: false,
      mouseDpi: 2400,
      mousePollingHz: 2000,
      apexSlot: null,
      apexActuationTenthsMm: 4,
      apexRapidTap: true,
      dacEqPresetId: null,
      prismTemplateId: "rainbow_wave",
      oledBadgeText: "VAL",
      updatedAtUtc: new Date().toISOString(),
    };

    await act(async () => {
      await useWebStore.getState().saveCustomQuickSetLoadout(loadout);
    });
    expect(useWebStore.getState().customLoadouts).toHaveLength(1);

    const exportedJson = useWebStore.getState().exportQuickSetLoadoutsJson();
    expect(exportedJson).toContain("Valorant Clutch");

    await act(async () => {
      await useWebStore.getState().applyQuickSetLoadout(loadout);
    });

    expect(useWebStore.getState().activeLoadoutId).toBe("custom-val-pro");
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x6f)).toBe(true);
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x4a)).toBe(true);
    expect(apexMock.sentOutputs.some((o) => o.payload[0] === 0x42 || o.payload[0] === 0x02)).toBe(
      false,
    );
    expect(apexMock.sentFeatures.some((f) => f.payload[0] === 0x43 || f.payload[0] === 0x03)).toBe(
      false,
    );
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x6d)).toBe(true);
    expect(aerox3Mock.sentOutputs.some((o) => o.payload[0] === 0x51)).toBe(false);

    await act(async () => {
      await useWebStore.getState().deleteCustomQuickSetLoadout("custom-val-pro");
    });
    expect(useWebStore.getState().customLoadouts).toHaveLength(0);

    await act(async () => {
      await useWebStore.getState().importQuickSetLoadoutsJson(exportedJson);
    });
    expect(useWebStore.getState().customLoadouts).toHaveLength(1);
  });

  it("recognizes any unsupported 0x1038 SteelSeries PID via resolveUniversalSteelSeriesPid as strictly read-only metadata", async () => {
    const rival3Mock = new MockTransport({
      vendorId: STEELSERIES_VENDOR_ID,
      productId: 0x1824, // SteelSeries Rival 3 Wired (in 401-PID catalog, not active write driver)
      productName: "Unknown USB Mouse",
      channel: "control",
      usagePage: HID_USAGE_PAGE.CONTROL,
      usage: HID_USAGE_VENDOR_DEFAULT,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 0 },
    });

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(rival3Mock);
    });

    const card = useWebStore.getState().devices.find((d) => d.usbPidHex === "0x1824");
    expect(card).toBeDefined();
    expect(card?.family).toBeNull();
    expect(card?.isUniversalReadOnly).toBe(true);
    expect(card?.displayName).toMatch(/Rival 3/i);

    // SafetyFirewall still refuses any write to unregistered/read-only PIDs
    const fw = new SafetyFirewall();
    expect(() =>
      fw.assertAllowed({
        vendorId: STEELSERIES_VENDOR_ID,
        productId: 0x1824,
        reportId: 0x00,
        reportType: "output",
        payload: new Uint8Array([0x2d]),
      }),
    ).toThrow();
  });
});
