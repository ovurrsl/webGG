import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createDualSenseBluetoothMock,
  createDualSenseEdgeUsbMock,
  createDualSenseUsbMock,
  DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD,
  DUALSENSE_EDGE_PRODUCT_ID,
} from "@webgg/transport";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../App.js";
import { useWebStore } from "../store/web-store.js";

describe("DualSense @webgg/web end-to-end store & UI flow", () => {
  beforeEach(async () => {
    await useWebStore.getState().resetForTests(`web-ds-${Date.now()}-${Math.random()}`);
  });

  afterEach(async () => {
    cleanup();
    await useWebStore.getState().resetForTests();
  });

  it("connects DualSense USB & BT, persists IndexedDB shadow, applies Scene Preset, exports JSON, and guards NVS", async () => {
    const dbName = `web-ds-persist-${Date.now()}-${Math.random()}`;
    await useWebStore.getState().resetForTests(dbName);

    const usb = createDualSenseUsbMock("usb-ds-flow");
    await usb.open();

    await act(async () => {
      await useWebStore.getState().attachCustomTransport(usb);
    });

    const devs = useWebStore.getState().devices;
    const dsCard = devs.find((d) => d.logicalId === "controller-dualsense");
    expect(dsCard).toBeDefined();
    expect(dsCard?.displayName).toBe("PlayStation DualSense Wireless Controller");
    expect(dsCard?.activeMode).toBe("wired");
    expect(dsCard?.vendor).toBe("sony");

    await act(async () => {
      await useWebStore.getState().openFocus("controller-dualsense");
      usb.emitInputReport(0x01, DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD);
    });

    render(<App webHidSupportedOverride={true} />);

    await waitFor(() => {
      expect(
        screen.getAllByText("PlayStation DualSense Wireless Controller").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("BDM-040")).toBeTruthy();
    });

    // Switch to Adaptive Triggers tab & trigger FPS Bow + Weapon preset
    fireEvent.click(screen.getByRole("tab", { name: "Uyarlanabilir Tetikler" }));
    fireEvent.click(screen.getByRole("button", { name: "FPS Yay + Silah" }));

    await waitFor(() => {
      expect(usb.sentOutputs.some((o) => o.reportId === 0x02 && o.payload[10] === 0x25)).toBe(true);
    });

    // Export JSON shadow works cleanly for DualSense
    await act(async () => {
      await useWebStore.getState().exportFocusedJson();
    });
    expect(useWebStore.getState().exportedJson).toContain("controller-dualsense");

    // Apply Scene Preset ("fps") -> applies Bow L2 + Weapon R2 + WebGG Orange Lightbar
    await act(async () => {
      await useWebStore.getState().applyScenePreset("fps");
    });
    expect(useWebStore.getState().activeDualSenseOutput.lightbar).toEqual({
      r: 255,
      g: 81,
      b: 0,
    });

    // NVS calibration stays rejected while locked
    await expect(
      useWebStore.getState().runDualSenseCalibration("center", true),
    ).rejects.toThrowError(/locked/i);

    // Unlock NVS -> commit succeeds & re-locks
    act(() => {
      useWebStore.getState().setDualSenseNvsUnlocked(true);
    });
    await expect(
      useWebStore.getState().runDualSenseCalibration("center", true),
    ).resolves.toBeUndefined();

    // Check System tab displays captured 0x0B 4-slot BT pairing MACs
    fireEvent.click(screen.getByRole("tab", { name: "Sistem & NVS Kalibrasyon" }));
    expect(screen.getByText("F0:D7:93:2E:38:F2")).toBeTruthy();
    expect(screen.getByText("E0:8F:4C:22:97:A4")).toBeTruthy();

    // Attach Bluetooth transport alongside USB, switch to wireless, test BT 0x31 & Power-Off 0x08
    const bt = createDualSenseBluetoothMock("bt-ds-flow");
    await bt.open();
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(bt);
      await useWebStore.getState().selectTransportMode("controller-dualsense", "wireless");
      await useWebStore.getState().updateDualSenseOutput({ lightbar: { r: 255, g: 81, b: 0 } });
      await useWebStore.getState().powerOffDualSenseBt();
    });

    expect(bt.sentOutputs.some((o) => o.reportId === 0x31 && o.payload.byteLength === 77)).toBe(
      true,
    );
    expect(bt.sentFeatures.some((f) => f.reportId === 0x08 && f.payload[0] === 0x02)).toBe(true);
  });

  it("connects DualSense Edge (0x0DF2), persists BT slot alias & dynamic lightbar mode, and opens Aim Tools / OBS Overlay", async () => {
    const dbName = `web-ds-edge-${Date.now()}-${Math.random()}`;
    await useWebStore.getState().resetForTests(dbName);

    const edge = createDualSenseEdgeUsbMock("usb-ds-edge");
    await edge.open();
    await act(async () => {
      await useWebStore.getState().attachCustomTransport(edge);
      await useWebStore.getState().openFocus("controller-dualsense");
      edge.emitInputReport(0x01, DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD);
    });

    expect(useWebStore.getState().dualSenseProductId).toBe(DUALSENSE_EDGE_PRODUCT_ID);

    await act(async () => {
      await useWebStore.getState().setDualSenseBtSlotAlias(0, "My Gaming PC");
      await useWebStore.getState().setDualSenseDynamicLightbarMode("trigger_reactive");
    });

    expect(useWebStore.getState().dualSenseBtSlotAliases["0"]).toBe("My Gaming PC");
    expect(useWebStore.getState().dualSenseDynamicLightbarMode).toBe("trigger_reactive");

    // Switching Dynamic Lightbar back to "static" restores persisted base lightbar color on hardware
    const outputsBeforeStatic = edge.sentOutputs.length;
    await act(async () => {
      await useWebStore.getState().setDualSenseDynamicLightbarMode("static");
    });
    expect(edge.sentOutputs.length).toBeGreaterThan(outputsBeforeStatic);

    // Raw unthrottled < 35 ms button chatter is captured even when frames arrive inside 40 ms UI throttle
    const crossDown = DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD.slice();
    crossDown[7] = (crossDown[7] ?? 0x08) | 0x20; // Cross bit
    const crossUp = DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD.slice();
    crossUp[7] = (crossUp[7] ?? 0x08) & ~0x20;
    act(() => {
      edge.emitInputReport(0x01, crossUp, 5000);
      edge.emitInputReport(0x01, crossDown, 5005);
      edge.emitInputReport(0x01, crossUp, 5012);
      edge.emitInputReport(0x01, crossDown, 5020); // 15 ms bounce (< 35 ms chatter!)
    });
    await new Promise((r) => setTimeout(r, 45));
    act(() => {
      edge.emitInputReport(0x01, crossUp, 5065);
    });
    const crossStat = useWebStore.getState().dualSenseButtonStats.find((s) => s.key === "cross");
    expect(crossStat?.chatterCount).toBeGreaterThanOrEqual(1);

    // Close focus back to Bento (focusedLogicalId === null) and verify Aim Tools still receives live telemetry
    act(() => {
      useWebStore.getState().closeFocus();
    });
    expect(useWebStore.getState().focusedLogicalId).toBeNull();

    const { rerender } = render(<App webHidSupportedOverride={true} />);
    fireEvent.click(screen.getByRole("button", { name: /Profil ve Hızlı Araçlar/i }));
    fireEvent.click(screen.getByRole("button", { name: "Aim Tools" }));
    expect(await screen.findByTestId("dualsense-gyro-aim-arena")).toBeTruthy();

    await new Promise((r) => setTimeout(r, 45));
    const tiltedFrame = DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD.slice();
    tiltedFrame[5] = 200; // R2 analog 200 (byte 5 in USB 0x01 payload)
    act(() => {
      edge.emitInputReport(0x01, tiltedFrame, 6000);
    });
    expect(useWebStore.getState().activeDualSenseTelemetry?.r2Analog).toBe(200);

    // Verify OBS Overlay query mode renders standalone overlay with true transparent body
    window.history.pushState({}, "", "/?overlay=dualsense&bg=transparent");
    rerender(<App webHidSupportedOverride={true} />);
    expect(screen.getByTestId("dualsense-obs-overlay")).toBeTruthy();
    expect(document.body.style.backgroundColor).toBe("transparent");
    window.history.pushState({}, "", "/");
  });
});
