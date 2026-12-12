import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { DualSenseInputTelemetry, NovaProStatus } from "@webgg/drivers";
import {
  NOVA_OLED_HEIGHT,
  NOVA_OLED_WIDTH,
  OLED_BYTE_SIZE,
  Oled128x64Buffer,
} from "@webgg/effects";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AIM_66_GAMES,
  AimAndSensorStudioView,
  ApexOledTab,
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  LockedModulePreviewCard,
  MomentsStudioView,
  NovaProControlPanel,
  WebGGStage,
} from "../index.js";

async function runAxe(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

function packLzwCodes(codes: ReadonlyArray<readonly [number, number]>): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const [code, width] of codes) {
    acc |= code << bits;
    bits += width;
    while (bits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      bits -= 8;
    }
  }
  if (bits > 0) out.push(acc & 0xff);
  return out;
}

function buildTwoFrameGifBytes(): Uint8Array {
  const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
  const frame1 = packLzwCodes([
    [4, 3],
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 4],
    [5, 4],
  ]);
  const frame2 = packLzwCodes([
    [4, 3],
    [3, 3],
    [6, 3],
    [3, 3],
    [5, 4],
  ]);
  return Uint8Array.from([
    ...ascii("GIF89a"),
    0x02,
    0x00,
    0x02,
    0x00,
    0b1001_0001,
    0x00,
    0x00,
    0,
    0,
    0,
    255,
    0,
    0,
    0,
    255,
    0,
    255,
    255,
    255,
    0x21,
    0xf9,
    0x04,
    0b0000_0100,
    10,
    0x00,
    0x00,
    0x00,
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x02,
    0x00,
    0x02,
    0x00,
    0x00,
    0x02,
    frame1.length,
    ...frame1,
    0x00,
    0x21,
    0xf9,
    0x04,
    0b0000_0100,
    12,
    0x00,
    0x00,
    0x00,
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x02,
    0x00,
    0x02,
    0x00,
    0x00,
    0x02,
    frame2.length,
    ...frame2,
    0x00,
    0x3b,
  ]);
}

function createGifFile(bytes: Uint8Array, name = "anim.gif"): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer], name, { type: "image/gif" });
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => copy.buffer.slice(0),
  });
  return file;
}

const SAMPLE_NOVA_STATUS: NovaProStatus = {
  connectionState: "connected",
  headsetBatteryBars: 6,
  headsetBatteryPercent: 75,
  dockBatteryBars: 8,
  powerByte: 0x08,
  micMuted: false,
  ancMode: "anc",
  sidetoneLevel: 1,
  wheelVolumeByte: 40,
  eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  autoOffMinutes: 30,
  micVolume: 10,
  micLedBrightness: 5,
  gainMode: "high",
};

const SAMPLE_DEVICES: readonly BentoDeviceCardItem[] = [
  {
    logicalId: "mouse-aerox3-gen2",
    displayName: "Aerox 3 Wireless Gen 2",
    family: "mouse-aerox3-gen2",
    activeMode: "wireless",
    availableModes: ["wired", "wireless"],
    batteryPercent: 72,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
  },
];

describe("Task 6: Enhanced OLED Studio, Aim Tools Arena & 4000 Hz Sensor Lab, Moments Studio", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("ApexOledTab & NovaProControlPanel render OledAdvancedStudioControls (Unifont TR, GIF89a, Pomodoro/WPM/Spectrum/QuickSet widgets) while preserving existing controls and 0 axe violations", async () => {
    const onApexOled = vi.fn();
    const onNovaBitmap = vi.fn();
    const onNovaSend = vi.fn();
    const onNovaRestore = vi.fn();

    const apexView = render(
      <WebGGStage theme="dark" accent="violet">
        <ApexOledTab
          locale="tr"
          oledBitmap640={new Uint8Array(OLED_BYTE_SIZE)}
          currentActuationTenthsMm={4}
          batteryPercent={82}
          isCharging={false}
          streamingPolicy="smartBattery"
          streamingActive={false}
          streamingPaused={false}
          onOledChange={onApexOled}
          onChangeStreamingPolicy={() => undefined}
          onToggleStreaming={() => undefined}
        />
      </WebGGStage>,
    );

    // Preserved controls
    expect(screen.getByText("128×40 OLED Editörü")).toBeTruthy();
    expect((screen.getByLabelText("OLED Metin") as HTMLInputElement).value).toBe("WEBGG");
    expect(screen.getByRole("button", { name: /Saat Widget'ı/i })).toBeTruthy();

    // Unifont Turkish stamper
    const unifontInput = screen.getByLabelText(/ğüşiöçĞÜŞİÖÇ/i);
    fireEvent.change(unifontInput, { target: { value: "ĞÜŞİÖÇ ğüşiöç" } });
    fireEvent.click(screen.getByRole("button", { name: /Metni Tuvale Çiz/i }));

    await waitFor(() => {
      expect(onApexOled).toHaveBeenCalled();
    });
    const stamped = onApexOled.mock.calls.at(-1)?.[0] as Uint8Array;
    expect(stamped).toHaveLength(OLED_BYTE_SIZE);
    expect(stamped.some((b) => b !== 0)).toBe(true);

    // Malformed GIF produces structured error alert without throwing
    onApexOled.mockClear();
    const gifInput = screen.getByLabelText(/Animasyonlu GIF Yükle/i) as HTMLInputElement;
    const badFile = createGifFile(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]), "bad.gif");
    await act(async () => {
      fireEvent.change(gifInput, { target: { files: [badFile] } });
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(onApexOled).not.toHaveBeenCalled();

    // Valid multi-frame GIF89a loads 2 frames & dithers to 640 B
    const goodFile = createGifFile(buildTwoFrameGifBytes(), "two-frame.gif");
    await act(async () => {
      fireEvent.change(gifInput, { target: { files: [goodFile] } });
    });
    expect(screen.getByText(/2 kare/i)).toBeTruthy();
    expect(onApexOled).toHaveBeenCalled();
    expect(onApexOled.mock.calls.at(-1)?.[0]).toHaveLength(OLED_BYTE_SIZE);

    // Play / Pause GIF playback
    const playBtn = screen.getByRole("button", { name: /GIF Oynat/i });
    fireEvent.click(playBtn);
    expect(screen.getByRole("button", { name: /GIF Duraklat/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /GIF Duraklat/i }));

    // Advanced widgets: Pomodoro, WPM, Spectrum, QuickSet Badge
    onApexOled.mockClear();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Pomodoro$/i }));
      fireEvent.click(screen.getByRole("button", { name: /WPM/i }));
      fireEvent.click(screen.getByRole("button", { name: /Ses Spektrumu|Audio Spectrum/i }));
      fireEvent.click(screen.getByRole("button", { name: /QuickSet/i }));
    });
    await waitFor(() => {
      expect(onApexOled).toHaveBeenCalledTimes(4);
    });

    // Pomodoro countdown timer ticks cleanly outside state updaters
    vi.useFakeTimers();
    try {
      onApexOled.mockClear();
      fireEvent.click(screen.getByRole("button", { name: /Sayacı Başlat/i }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1100);
      });
      expect(onApexOled).toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: /Sayacı Durdur/i }));
    } finally {
      vi.useRealTimers();
    }

    await runAxe(apexView.container);
    apexView.unmount();

    // Nova Pro 128x64 Base Station OLED tab
    const novaView = render(
      <WebGGStage theme="light" accent="cyan">
        <NovaProControlPanel
          locale="tr"
          status={SAMPLE_NOVA_STATUS}
          onSetAncMode={() => undefined}
          onSetSidetone={() => undefined}
          onChangeEqBands={() => undefined}
          onSetEqPreset={() => undefined}
          onSetGainMode={() => undefined}
          onChangeOledBitmap={onNovaBitmap}
          onSendBaseStationOled={onNovaSend}
          onRestoreBaseStationOled={onNovaRestore}
        />
      </WebGGStage>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /^Ayarlar$/i }));
    fireEvent.click(screen.getByRole("button", { name: /128×64 OLED Tuval/i }));
    expect(screen.getByRole("button", { name: /Saat Widget'ı/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Varsayılan OLED'e Dön \(0x95\)/i })).toBeTruthy();

    const novaUnifontInput = screen.getByLabelText(/ğüşiöçĞÜŞİÖÇ/i);
    fireEvent.change(novaUnifontInput, { target: { value: "Şampiyon ğüşiöç" } });
    fireEvent.click(screen.getByRole("button", { name: /Metni Tuvale Çiz/i }));

    await waitFor(() => {
      expect(onNovaSend).toHaveBeenCalled();
    });
    const sentBuffer = onNovaSend.mock.calls.at(-1)?.[0];
    expect(sentBuffer).toBeInstanceOf(Oled128x64Buffer);
    expect(onNovaBitmap.mock.calls.at(-1)?.[0]).toHaveLength(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT);

    // Load GIF on 128x64 Nova Pro Base Station
    const novaGifInput = screen.getByLabelText(/Animasyonlu GIF Yükle/i);
    await act(async () => {
      fireEvent.change(novaGifInput, { target: { files: [goodFile] } });
    });
    expect(screen.getByText(/2 kare/i)).toBeTruthy();
    expect(onNovaSend.mock.calls.at(-1)?.[0]).toBeInstanceOf(Oled128x64Buffer);

    await runAxe(novaView.container);
  });

  it("AimAndSensorStudioView provides 66-game cm/360 converter, 1-click Apply DPI, 4-mode Aim Arena, 4000 Hz Sensor Lab, and <DualSenseGyroAimArena /> with 0 axe violations (TR + EN)", async () => {
    expect(AIM_66_GAMES).toHaveLength(66);
    const onApplyDpi = vi.fn();

    const dummyTelemetry: DualSenseInputTelemetry = {
      transportMode: "usb",
      minimalReportOnly: false,
      leftStick: { rawX: 128, rawY: 128, x: 0, y: 0 },
      rightStick: { rawX: 128, rawY: 128, x: 0, y: 0 },
      l2Analog: 0,
      r2Analog: 0,
      sequenceNumber: 1,
      dpad: "neutral",
      buttons: {
        cross: false,
        circle: false,
        square: false,
        triangle: false,
        l1: false,
        r1: false,
        l2: false,
        r2: false,
        create: false,
        options: false,
        l3: false,
        r3: false,
        ps: false,
        touchpad: false,
        mute: false,
      },
      gyro: { x: 0, y: 0, z: 0 },
      accel: { x: 0, y: 0, z: 4096 },
      sensorTimestampRaw: 0,
      touchPoints: [
        { active: false, trackingId: 0, x: 0, y: 0 },
        { active: false, trackingId: 0, x: 0, y: 0 },
      ],
      triggerFeedback: { rightState: 0, rightStop: 0, leftState: 0, leftStop: 0 },
      batteryPercent: 90,
      chargingState: "discharging",
      isCharging: false,
      headphonesConnected: false,
      micPlugged: false,
      micMutedHw: false,
      usbDataConnected: true,
      crcValid: true,
    };

    for (const locale of ["tr", "en"] as const) {
      onApplyDpi.mockClear();
      const view = render(
        <WebGGStage theme={locale === "tr" ? "dark" : "light"} accent="violet">
          <AimAndSensorStudioView
            locale={locale}
            connectedMice={[
              {
                logicalId: "mouse-aerox3-gen2",
                displayName: "Aerox 3 Wireless Gen 2",
                maxDpi: 26000,
                currentDpi: 1600,
              },
            ]}
            onApplyDpiToMouse={onApplyDpi}
            dualSenseTelemetry={dummyTelemetry}
          />
        </WebGGStage>,
      );

      // Must embed DualSenseGyroAimArena
      expect(screen.getByTestId("dualsense-gyro-aim-arena")).toBeTruthy();

      if (locale === "tr") {
        expect(screen.getByText("Yalnızca RAM")).toBeTruthy();
        expect(screen.getByText("Tuval İmleci")).toBeTruthy();
        expect(screen.getByText(/Ort:/i)).toBeTruthy();
        expect(screen.getByText(/Tepe:/i)).toBeTruthy();
        expect(screen.getByText(/maks 26000 CPI/i)).toBeTruthy();
      }

      // 66-game converter check
      const sourceSelect = screen.getByLabelText(
        locale === "tr" ? /Kaynak Oyun/i : /Source Game/i,
      ) as HTMLSelectElement;
      expect(sourceSelect.options.length).toBe(66);

      const targetSelect = screen.getByLabelText(
        locale === "tr" ? /Hedef Oyun/i : /Target Game/i,
      ) as HTMLSelectElement;
      expect(targetSelect.options.length).toBe(66);

      // Apply DPI to Mouse
      const dpiInput = screen.getByLabelText(/Fare CPI \/ DPI|Mouse CPI \/ DPI/i);
      fireEvent.change(dpiInput, { target: { value: "3200" } });
      fireEvent.click(
        screen.getByRole("button", { name: /Fareye DPI Uygula|Apply DPI to Mouse/i }),
      );
      expect(onApplyDpi).toHaveBeenCalledWith("mouse-aerox3-gen2", 3200);

      // 4 Aim Arena modes
      for (const mode of ["Gridshot", "Tracking", "Flick", "Reflex"] as const) {
        fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${mode}$`, "i") }));
      }
      fireEvent.click(screen.getByRole("button", { name: /Antrenmanı Başlat|Start Practice/i }));
      const arenaSurface = screen.getByRole("application", {
        name: /Aim Arena/i,
      });
      fireEvent.pointerMove(arenaSurface, { clientX: 120, clientY: 90 });
      fireEvent.pointerDown(arenaSurface, { clientX: 120, clientY: 90 });

      // 4000 Hz Sensor Lab simulation
      fireEvent.click(screen.getByRole("button", { name: /4000 Hz Test|Simulate 4000 Hz/i }));
      expect(screen.getAllByText(/4000\s*Hz/i).length).toBeGreaterThanOrEqual(1);

      await runAxe(view.container);
      view.unmount();
    }
  });

  it("MomentsStudioView runs synthetic/live capture into RollingReplayBuffer, marks ONNX/Hybrid highlight events, and trims + exports WebM with 0 axe violations (TR + EN)", async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:webgg-mock-clip");
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    for (const locale of ["tr", "en"] as const) {
      const view = render(
        <WebGGStage theme={locale === "tr" ? "dark" : "light"} accent="cyan">
          <MomentsStudioView locale={locale} />
        </WebGGStage>,
      );

      // Generate synthetic stream + highlight burst into RollingReplayBuffer
      const demoBtn = screen.getByRole("button", {
        name: /Sentetik Demo Akışı|Generate Demo Highlight/i,
      });
      await act(async () => {
        fireEvent.click(demoBtn);
      });

      await waitFor(() => {
        expect(
          screen.getAllByText(
            locale === "tr"
              ? /Çatışma Patlaması|HUD Parlaması|Ses Zirvesi|Zafer Flaşı/i
              : /Combat Burst|HUD Flash|Audio Peak|Victory Flash/i,
          ).length,
        ).toBeGreaterThanOrEqual(1);
      });
      expect(
        view.container.querySelector(
          "[data-reason='combat_burst'], [data-reason='hud_flash'], [data-reason='audio_peak']",
        ),
      ).toBeTruthy();

      // Save trailing replay clip
      const saveReplayBtn = screen.getByRole("button", {
        name: /Tekrarı Kaydet|Save Replay Clip/i,
      });
      fireEvent.click(saveReplayBtn);

      await waitFor(() => {
        expect(screen.getByLabelText(/Başlangıç \(sn\)|Trim Start \(s\)/i)).toBeTruthy();
      });

      const trimStart = screen.getByLabelText(/Başlangıç \(sn\)|Trim Start \(s\)/i);
      const trimEnd = screen.getByLabelText(/Bitiş \(sn\)|Trim End \(s\)/i);
      fireEvent.change(trimStart, { target: { value: "0.5" } });
      fireEvent.change(trimEnd, { target: { value: "4.0" } });

      const downloadBtn = screen.getByRole("button", {
        name: /Kırp & İndir|Trim & Download/i,
      });
      await act(async () => {
        fireEvent.click(downloadBtn);
      });
      await waitFor(() => {
        expect(createObjectUrlSpy).toHaveBeenCalled();
      });
      expect(anchorClickSpy).toHaveBeenCalled();

      await runAxe(view.container);
      view.unmount();
    }
    expect(revokeSpy).toBeDefined();
  });

  it("ChromeViews renders AimAndSensorStudioView and MomentsStudioView directly on aimTools / moments nav and preserves LockedModulePreviewCard export", async () => {
    expect(LockedModulePreviewCard).toBeTypeOf("function");

    const aimNavView = render(
      <WebGGStage theme="dark" accent="violet">
        <BentoOverviewGrid
          locale="tr"
          theme="dark"
          accent="violet"
          activeNav="aimTools"
          devices={SAMPLE_DEVICES}
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onConnectPrimary={() => undefined}
          onScanGranted={() => undefined}
          onSelectTransportMode={() => undefined}
          onOpenFocus={() => undefined}
          onOpenDrawer={() => undefined}
          onFlushQueue={() => undefined}
        />
      </WebGGStage>,
    );

    expect(await screen.findByTestId("dualsense-gyro-aim-arena")).toBeTruthy();
    expect(screen.getAllByText(/4000\s*Hz/i).length).toBeGreaterThanOrEqual(1);
    await runAxe(aimNavView.container);
    aimNavView.unmount();

    const momentsNavView = render(
      <WebGGStage theme="light" accent="cyan">
        <BentoOverviewGrid
          locale="en"
          theme="light"
          accent="cyan"
          activeNav="moments"
          devices={SAMPLE_DEVICES}
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onConnectPrimary={() => undefined}
          onScanGranted={() => undefined}
          onSelectTransportMode={() => undefined}
          onOpenFocus={() => undefined}
          onOpenDrawer={() => undefined}
          onFlushQueue={() => undefined}
        />
      </WebGGStage>,
    );

    expect(await screen.findByText(/Moments — Browser Screen & Clip Studio/i)).toBeTruthy();
    await runAxe(momentsNavView.container);
  });

  it("MomentsStudioView invokes getDisplayMedia({ video: true, audio: true }) and preserves WebM EBML header when trimming with trimStartSec > 0", async () => {
    const stopTrack = vi.fn();
    const fakeTrack = { stop: stopTrack, addEventListener: vi.fn() };
    const fakeStream = {
      getVideoTracks: () => [fakeTrack],
      getAudioTracks: () => [],
      getTracks: () => [fakeTrack],
    };
    const getDisplayMedia = vi.fn().mockResolvedValue(fakeStream);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const createdBlobs: Blob[] = [];
    const createUrlSpy = vi.spyOn(URL, "createObjectURL").mockImplementation((obj) => {
      if (obj instanceof Blob) createdBlobs.push(obj);
      return "blob:webgg-ebml-mock";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getDisplayMedia },
    });
    const origMediaStream = globalThis.MediaStream;
    const origMediaRecorder = globalThis.MediaRecorder;
    Object.defineProperty(globalThis, "MediaStream", {
      configurable: true,
      value: class {
        constructor(public tracks: unknown[]) {}
      },
    });
    const fakeRecorderInstances: Array<{
      ondataavailable: ((ev: { data: Blob }) => void) | null;
      state: string;
      start: () => void;
      stop: () => void;
    }> = [];
    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      ondataavailable: ((ev: { data: Blob }) => void) | null = null;
      state = "inactive";
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
      }
      constructor() {
        fakeRecorderInstances.push(this);
      }
    }
    Object.defineProperty(globalThis, "MediaRecorder", {
      configurable: true,
      value: FakeMediaRecorder,
    });

    try {
      const view = render(
        <WebGGStage theme="dark" accent="violet">
          <MomentsStudioView locale="en" />
        </WebGGStage>,
      );

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /Start Screen Capture/i }));
      });
      expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: true });
      expect(screen.getByRole("button", { name: /Stop Capture/i })).toBeTruthy();

      // Emit EBML init header + Cluster 1, then Cluster 2
      const chunk1 = new Blob(
        [
          Uint8Array.from([
            0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x1f, 0x43, 0xb6, 0x75, 0xaa,
            0xbb, 0xcc,
          ]),
        ],
        { type: "video/webm" },
      );
      const chunk2 = new Blob([Uint8Array.from([0x1f, 0x43, 0xb6, 0x75, 0x11, 0x22, 0x33, 0x44])], {
        type: "video/webm",
      });
      act(() => {
        const rec = fakeRecorderInstances[0];
        rec?.ondataavailable?.({ data: chunk1 });
        rec?.ondataavailable?.({ data: chunk2 });
      });

      fireEvent.click(screen.getByRole("button", { name: /Save Replay Clip/i }));
      const trimStart = screen.getByLabelText(/Trim Start \(s\)/i);
      const trimEnd = screen.getByLabelText(/Trim End \(s\)/i);
      fireEvent.change(trimStart, { target: { value: "1.2" } });
      fireEvent.change(trimEnd, { target: { value: "2.0" } });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /Trim & Download/i }));
      });

      await waitFor(() => {
        expect(createdBlobs.length).toBeGreaterThanOrEqual(2);
      });
      const exportedBlob = createdBlobs.at(-1);
      expect(exportedBlob).toBeTruthy();
      const exportedBytes = await new Promise<Uint8Array>((resolve, reject) => {
        if (!exportedBlob) {
          reject(new Error("Missing exported blob"));
          return;
        }
        if (typeof exportedBlob.arrayBuffer === "function") {
          void exportedBlob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)), reject);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
        reader.readAsArrayBuffer(exportedBlob);
      });
      // Preserves EBML magic [0x1A, 0x45, 0xDF, 0xA3] even when trimStartSec > 0
      expect(Array.from(exportedBytes.subarray(0, 4))).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
      // Preserves Cluster element [0x1F, 0x43, 0xB6, 0x75]
      expect(
        exportedBytes.some(
          (_, i) =>
            exportedBytes[i] === 0x1f &&
            exportedBytes[i + 1] === 0x43 &&
            exportedBytes[i + 2] === 0xb6 &&
            exportedBytes[i + 3] === 0x75,
        ),
      ).toBe(true);
      expect(createUrlSpy).toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: /Stop Capture/i }));
      expect(stopTrack).toHaveBeenCalled();
      view.unmount();
    } finally {
      Object.defineProperty(globalThis, "MediaStream", {
        configurable: true,
        value: origMediaStream,
      });
      Object.defineProperty(globalThis, "MediaRecorder", {
        configurable: true,
        value: origMediaRecorder,
      });
    }
  });
});
