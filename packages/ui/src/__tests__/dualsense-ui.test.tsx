import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  createDefaultDualSenseEdgeStick,
  createNewDualSenseEdgeProfile,
  DEFAULT_DUALSENSE_OUTPUT_STATE,
  type DualSenseDeviceIdentity,
  type DualSenseEdgeProfile,
  type DualSenseInputTelemetry,
} from "@webgg/drivers";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DualSenseControlPanel, DualSenseGyroAimArena, DualSenseOverlayView } from "../index.js";

async function expectZeroAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

const SAMPLE_TELEMETRY: DualSenseInputTelemetry = {
  transportMode: "usb",
  minimalReportOnly: false,
  leftStick: { rawX: 255, rawY: 128, x: 0.992, y: 0 },
  rightStick: { rawX: 128, rawY: 0, x: 0, y: -1 },
  l2Analog: 128,
  r2Analog: 255,
  sequenceNumber: 1,
  dpad: "n",
  buttons: {
    square: false,
    cross: true,
    circle: false,
    triangle: false,
    l1: true,
    r1: false,
    l2: true,
    r2: true,
    create: false,
    options: false,
    l3: false,
    r3: false,
    ps: false,
    touchpad: false,
    mute: false,
  },
  gyro: { x: 1, y: -2, z: 3 },
  accel: { x: 100, y: 8000, z: 200 },
  sensorTimestampRaw: 123456,
  touchPoints: [
    { active: true, trackingId: 1, x: 960, y: 540 },
    { active: false, trackingId: 0, x: 0, y: 0 },
  ],
  triggerFeedback: { rightState: 1, rightStop: 4, leftState: 0, leftStop: 0 },
  batteryPercent: 85,
  chargingState: "discharging",
  isCharging: false,
  headphonesConnected: true,
  micPlugged: true,
  micMutedHw: false,
  usbDataConnected: true,
  crcValid: null,
};

const SAMPLE_IDENTITY: DualSenseDeviceIdentity = {
  firmware: {
    buildDate: "Jul  4 2025",
    buildTime: "10:10:32",
    fwType: 2,
    swSeries: 4,
    hardwareInfoHex: "0x00000621",
    bdmRevision: "BDM-040",
    mainFwVersionHex: "0x0110002A",
    updateVersionHex: "0x0630",
  },
  bluetooth: { controllerMac: "10:18:49:F6:50:4D", hostMac: "E0:8F:4C:22:97:A4" },
  pairingSlots: [
    { slotIndex: 0, slotId: 1, hostMac: "F0:D7:93:2E:38:F2", isActiveHost: false },
    { slotIndex: 1, slotId: 0, hostMac: "E0:8F:4C:22:97:A4", isActiveHost: true },
    { slotIndex: 2, slotId: 2, hostMac: "4C:50:DD:F3:27:31", isActiveHost: false },
    { slotIndex: 3, slotId: 3, hostMac: "14:B5:CD:E8:97:23", isActiveHost: false },
  ],
  extInfo: null,
  calibration: {
    valid: true,
    gyroSpeedPlus: 540,
    gyroSpeedMinus: 540,
    gyroPitch: { bias: -2, plus: 8753, minus: -8757, sensitivity: 31.6 },
    gyroYaw: { bias: 0, plus: 8885, minus: -8893, sensitivity: 31.1 },
    gyroRoll: { bias: 2, plus: 8961, minus: -8966, sensitivity: 30.8 },
    accelX: { bias: 0, plus: 8192, minus: -8192, sensitivity: 1 },
    accelY: { bias: 0, plus: 8192, minus: -8192, sensitivity: 1 },
    accelZ: { bias: 0, plus: 8192, minus: -8192, sensitivity: 1 },
  },
  serialNumber: "E442080CM10342049",
  color: { code: "08", name: "Sterling Silver" },
  batteryMillivolts: 3323,
  nvsStatus: "locked",
};

describe("DualSenseControlPanel pure Tailwind + Headless ARIA compliance", () => {
  afterEach(() => {
    cleanup();
  });
  it("renders all 5 tabs with keyboard nav, IMU horizon, 4-slot BT table, circularity plot, mic test, and zero axe violations", async () => {
    const onUpdateOutput = vi.fn();
    const onPulseRumble = vi.fn();
    const onReleaseLeds = vi.fn();
    const onPowerOffBluetooth = vi.fn();
    const onPlayHapticTexture = vi.fn();
    const onStartMicTest = vi.fn();
    const onToggleNvsUnlock = vi.fn();
    const onRunCalibration = vi.fn().mockResolvedValue(undefined);

    const { container, rerender } = render(
      <DualSenseControlPanel
        locale="en"
        transportMode="usb"
        telemetry={SAMPLE_TELEMETRY}
        identity={SAMPLE_IDENTITY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        audioStatus={{
          supported: true,
          sinkSelectionSupported: true,
          micSupported: true,
          micActive: false,
          audioToHapticsSupported: true,
          audioToHapticsActive: false,
          micRecording: false,
          micPlaying: false,
          activeSinkLabel: "DualSense Audio",
          reason: null,
        }}
        nvsUnlocked={false}
        onUpdateOutput={onUpdateOutput}
        onPulseRumble={onPulseRumble}
        onReleaseLeds={onReleaseLeds}
        onPowerOffBluetooth={onPowerOffBluetooth}
        onSelectAudioSink={vi.fn()}
        onPulseVoiceCoil={vi.fn()}
        onPlayHapticTexture={onPlayHapticTexture}
        onPlaySpeakerChime={vi.fn()}
        onStartMicTest={onStartMicTest}
        onStopMicTest={vi.fn()}
        onRefreshIdentity={vi.fn()}
        onToggleNvsUnlock={onToggleNvsUnlock}
        onRunCalibration={onRunCalibration}
      />,
    );

    expect(screen.getByText("BDM-040")).toBeTruthy();
    expect(screen.getByText(/HidHide \/ Steam Input \/ DSX/i)).toBeTruthy();
    await expectZeroAxeViolations(container);

    // Keyboard arrow navigation across tabs
    const firstTab = screen.getByRole("tab", { name: "Live Input & Telemetry" });
    fireEvent.keyDown(firstTab, { key: "ArrowRight" });
    expect(
      screen.getByRole("tab", { name: "Adaptive Triggers" }).getAttribute("aria-selected"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "FPS Bow + Weapon" }));
    expect(onUpdateOutput).toHaveBeenCalled();
    await expectZeroAxeViolations(container);

    // Tab 3: Lighting & Release LEDs & Rumble
    fireEvent.click(screen.getByRole("tab", { name: "Lightbar & Player LEDs" }));
    fireEvent.click(screen.getByRole("button", { name: "Release LED Control" }));
    expect(onReleaseLeds).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send 1s Rumble Pulse" }));
    expect(onPulseRumble).toHaveBeenCalledWith(140, 140);
    await expectZeroAxeViolations(container);

    // Tab 4: HD Haptics Textures + Mic Test
    fireEvent.click(screen.getByRole("tab", { name: "HD Haptics & Audio" }));
    fireEvent.click(screen.getByRole("button", { name: "heartbeat" }));
    expect(onPlayHapticTexture).toHaveBeenCalledWith("heartbeat", 135);
    fireEvent.click(screen.getByRole("button", { name: "Start Mic Test" }));
    expect(onStartMicTest).toHaveBeenCalledWith(false);
    await expectZeroAxeViolations(container);

    // Tab 5: System, 4-Slot BT Table, Circularity Analyzer & NVS
    fireEvent.click(screen.getByRole("tab", { name: "System & NVS Calibration" }));
    expect(screen.getByText("F0:D7:93:2E:38:F2")).toBeTruthy();
    expect(screen.getByText("E0:8F:4C:22:97:A4")).toBeTruthy();
    expect(screen.getByLabelText("Left Stick (L3) circularity polar plot")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Unlock NVS Calibration (Opt-in)"));
    expect(onToggleNvsUnlock).toHaveBeenCalledWith(true);
    await expectZeroAxeViolations(container);

    // Bluetooth mode with CRC pill + BT power-off + Turkish locale
    rerender(
      <DualSenseControlPanel
        locale="tr"
        transportMode="bluetooth"
        telemetry={{ ...SAMPLE_TELEMETRY, transportMode: "bluetooth", crcValid: true }}
        identity={SAMPLE_IDENTITY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        audioStatus={{
          supported: true,
          sinkSelectionSupported: false,
          micSupported: true,
          micActive: true,
          audioToHapticsSupported: false,
          audioToHapticsActive: false,
          micRecording: false,
          micPlaying: false,
          activeSinkLabel: null,
          reason: null,
        }}
        micLevel={42}
        micActive={true}
        nvsUnlocked={false}
        onUpdateOutput={onUpdateOutput}
        onPulseRumble={onPulseRumble}
        onReleaseLeds={onReleaseLeds}
        onPowerOffBluetooth={onPowerOffBluetooth}
        onSelectAudioSink={vi.fn()}
        onPulseVoiceCoil={vi.fn()}
        onPlayHapticTexture={onPlayHapticTexture}
        onPlaySpeakerChime={vi.fn()}
        onStartMicTest={onStartMicTest}
        onStopMicTest={vi.fn()}
        onRefreshIdentity={vi.fn()}
        onToggleNvsUnlock={onToggleNvsUnlock}
        onRunCalibration={onRunCalibration}
      />,
    );
    expect(screen.getByText("0x31 CRC OK")).toBeTruthy();
    expect(screen.getByText(/Bluetooth üzerinde devre dışıdır/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Bluetooth Gücünü Kapat/i }));
    expect(onPowerOffBluetooth).toHaveBeenCalled();
    await expectZeroAxeViolations(container);

    // Edge 0x0DF2 + BT Slot Alias + Dynamic Lightbar UI + Overlay & Aim Arena a11y checks
    const onChangeAlias = vi.fn();
    const onChangeDyn = vi.fn();
    rerender(
      <DualSenseControlPanel
        locale="en"
        transportMode="usb"
        isEdge={true}
        productId={0x0df2}
        telemetry={{
          ...SAMPLE_TELEMETRY,
          buttons: { ...SAMPLE_TELEMETRY.buttons, paddleLeft: true, fnRight: true },
        }}
        identity={SAMPLE_IDENTITY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        dynamicLightbarMode="audio_reactive"
        prismSyncEnabled={true}
        btSlotAliases={{ "0": "Desk PC" }}
        audioStatus={{
          supported: true,
          sinkSelectionSupported: true,
          micSupported: true,
          micActive: false,
          audioToHapticsSupported: true,
          audioToHapticsActive: false,
          micRecording: false,
          micPlaying: false,
          activeSinkLabel: "DualSense Audio",
          reason: null,
        }}
        nvsUnlocked={false}
        onUpdateOutput={onUpdateOutput}
        onPulseRumble={onPulseRumble}
        onChangeDynamicLightbarMode={onChangeDyn}
        onChangeBtSlotAlias={onChangeAlias}
        onSelectAudioSink={vi.fn()}
        onPulseVoiceCoil={vi.fn()}
        onPlaySpeakerChime={vi.fn()}
        onRecordAndPlayMic={vi.fn()}
        onRefreshIdentity={vi.fn()}
        onToggleNvsUnlock={onToggleNvsUnlock}
        onRunCalibration={onRunCalibration}
      />,
    );
    expect(screen.getByText("Edge · 0x0DF2")).toBeTruthy();
    expect(screen.getByText("Verified Sony ✓")).toBeTruthy();
    const slot1Input = screen.getByLabelText("Slot #1 alias") as HTMLInputElement;
    expect(slot1Input.value).toBe("Desk PC");
    fireEvent.change(slot1Input, {
      target: { value: "Living Room PS5" },
    });
    expect(onChangeAlias).toHaveBeenCalledWith(0, "Living Room PS5");

    // Verify Button Matrix stays populated with all 23 Edge buttons even when telemetry is null
    fireEvent.click(screen.getByRole("tab", { name: "Live Input & Telemetry" }));
    rerender(
      <DualSenseControlPanel
        locale="en"
        transportMode="usb"
        isEdge={true}
        productId={0x0df2}
        telemetry={null}
        identity={SAMPLE_IDENTITY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        audioStatus={{
          supported: true,
          sinkSelectionSupported: true,
          micSupported: true,
          micActive: false,
          audioToHapticsSupported: true,
          audioToHapticsActive: false,
          micRecording: false,
          micPlaying: false,
          activeSinkLabel: "DualSense Audio",
          reason: null,
        }}
        nvsUnlocked={false}
        onUpdateOutput={onUpdateOutput}
        onPulseRumble={onPulseRumble}
        onSelectAudioSink={vi.fn()}
        onPulseVoiceCoil={vi.fn()}
        onPlaySpeakerChime={vi.fn()}
        onRefreshIdentity={vi.fn()}
        onToggleNvsUnlock={onToggleNvsUnlock}
        onRunCalibration={onRunCalibration}
      />,
    );
    expect(screen.getByText("✕ Cross")).toBeTruthy();
    expect(screen.getByText("RB Paddle")).toBeTruthy();
    await expectZeroAxeViolations(container);

    const overlayRender = render(
      <DualSenseOverlayView
        telemetry={SAMPLE_TELEMETRY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        background="transparent"
        isEdge={true}
      />,
    );
    expect(overlayRender.getByTestId("dualsense-obs-overlay")).toBeTruthy();
    expect(document.body.style.backgroundColor).toBe("transparent");
    await expectZeroAxeViolations(overlayRender.container);
    overlayRender.unmount();
    expect(document.body.style.backgroundColor).toBe("");

    const aimRender = render(
      <DualSenseGyroAimArena
        locale="en"
        telemetry={SAMPLE_TELEMETRY}
        calibration={SAMPLE_IDENTITY.calibration}
      />,
    );
    fireEvent.click(aimRender.getByRole("button", { name: "Fire at Target" }));
    await expectZeroAxeViolations(aimRender.container);
  });

  it("renders DualSense Edge 4 onboard profile slots in Tab 5 with read-only FN+Triangle guard, save, 2-step clear, and zero axe violations", async () => {
    const onRefreshEdgeProfiles = vi.fn();
    const onSaveEdgeProfile = vi.fn().mockResolvedValue(undefined);
    const onClearEdgeProfile = vi.fn().mockResolvedValue(undefined);

    const sampleEdgeProfiles: readonly DualSenseEdgeProfile[] = [
      createNewDualSenseEdgeProfile("Default", 0x63, false),
      {
        ...createNewDualSenseEdgeProfile("FPS Competitive", 0x60, false),
        leftJoystick: createDefaultDualSenseEdgeStick(1, 7, 5),
        rightJoystick: createDefaultDualSenseEdgeStick(2, 3, 0),
        leftTrigger: { min: 5, max: 100 },
        rightTrigger: { min: 5, max: 100 },
      },
      createNewDualSenseEdgeProfile("Precision Aim", 0x61, false),
      createNewDualSenseEdgeProfile("", 0x62, true),
    ];

    const { container } = render(
      <DualSenseControlPanel
        locale="en"
        transportMode="usb"
        isEdge={true}
        productId={0x0df2}
        telemetry={SAMPLE_TELEMETRY}
        identity={SAMPLE_IDENTITY}
        outputState={DEFAULT_DUALSENSE_OUTPUT_STATE}
        audioStatus={{
          supported: true,
          sinkSelectionSupported: true,
          micSupported: true,
          micActive: false,
          audioToHapticsSupported: true,
          audioToHapticsActive: false,
          micRecording: false,
          micPlaying: false,
          activeSinkLabel: "DualSense Edge Audio",
          reason: null,
        }}
        nvsUnlocked={false}
        edgeProfiles={sampleEdgeProfiles}
        onRefreshEdgeProfiles={onRefreshEdgeProfiles}
        onSaveEdgeProfile={onSaveEdgeProfile}
        onClearEdgeProfile={onClearEdgeProfile}
        onUpdateOutput={vi.fn()}
        onPulseRumble={vi.fn()}
        onSelectAudioSink={vi.fn()}
        onPulseVoiceCoil={vi.fn()}
        onPlaySpeakerChime={vi.fn()}
        onRefreshIdentity={vi.fn()}
        onToggleNvsUnlock={vi.fn()}
        onRunCalibration={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    // Open Tab 5 (System & NVS Calibration) where DualSenseEdgeProfilesCard lives
    fireEvent.click(screen.getByRole("tab", { name: "System & NVS Calibration" }));
    expect(screen.getByTestId("dualsense-edge-profiles-card")).toBeTruthy();

    // Default selected editable slot is FN + Square (0x60)
    const nameInput = screen.getByLabelText(
      "Profile Name (UTF-16LE, max 40 chars)",
    ) as HTMLInputElement;
    expect(nameInput.value).toBe("FPS Competitive");
    fireEvent.change(nameInput, { target: { value: "Tournament FPS" } });

    // Trigger refresh & write
    fireEvent.click(screen.getByRole("button", { name: /Read Slots/i }));
    expect(onRefreshEdgeProfiles).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Write to Edge Flash \(0x60\)/i }));
    expect(onSaveEdgeProfile).toHaveBeenCalledWith(
      0x60,
      expect.objectContaining({ label: "Tournament FPS", empty: false }),
    );

    // 2-step Confirm Clear (0x68)
    fireEvent.click(screen.getByRole("button", { name: /Clear Slot \(0x68\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Clear Slot \(0x68\)/i }));
    expect(onClearEdgeProfile).toHaveBeenCalledWith(0x60);

    // Switch to read-only FN + Triangle (0x63) — Save/Clear buttons hidden and input disabled
    fireEvent.click(screen.getByRole("button", { name: /FN \+ △/i }));
    expect(nameInput.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /Write to Edge Flash/i })).toBeNull();

    await expectZeroAxeViolations(container);
  });
});
