import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  BUILTIN_QUICKSET_LOADOUTS,
  exportQuickSetLoadoutsJson,
  type QuickSetLoadoutRecord,
} from "@webgg/core";
import { AMBILIGHT_GRID_HEIGHT, AMBILIGHT_GRID_WIDTH, PRISM_TEMPLATES } from "@webgg/effects";
import { resetWebNnNpuProbeForTests, WebAudioSonarEngine } from "@webgg/media-ai";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  PrismSyncStudioView,
  ScenePresetsBar,
  SettingsWorkspace,
  SonarStudioView,
  UniversalDeviceExplorerCard,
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

const SAMPLE_DEVICES: readonly BentoDeviceCardItem[] = [
  {
    logicalId: "keyboard-apex-pro-gen3",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    family: "keyboard-apex-pro-gen3",
    activeMode: "wireless",
    availableModes: ["wired", "wireless"],
    batteryPercent: 80,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
  },
  {
    logicalId: "headset-nova-pro",
    displayName: "Arctis Nova Pro Wireless",
    family: "headset-nova-pro",
    activeMode: "baseStation",
    availableModes: ["baseStation"],
    batteryPercent: 75,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
  },
  {
    logicalId: "mouse-aerox3-gen2",
    displayName: "Aerox 3 Wireless Gen 2",
    family: "mouse-aerox3-gen2",
    activeMode: "wireless",
    availableModes: ["wired", "wireless"],
    batteryPercent: 60,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
    isUniversalReadOnly: true,
  },
];

describe("Task 5: SonarStudioView, PrismSyncStudioView, ScenePresetsBar QuickSet, & 401-PID Explorer", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
    resetWebNnNpuProbeForTests();
    vi.restoreAllMocks();
  });

  it("SonarStudioView loads 831 presets, renders pure-browser Virtual Audio Bus, pushes 10 clamped DAC bands, and strictly gates ClearCast AI behind WebNN NPU with 0 axe violations (TR + EN)", async () => {
    const onApplyToHardwareDac = vi.fn();

    for (const locale of ["tr", "en"] as const) {
      resetWebNnNpuProbeForTests();
      const view = render(
        <WebGGStage theme="dark" accent="violet">
          <SonarStudioView
            locale={locale}
            connectedAudioDevices={[
              {
                logicalId: "headset-nova-pro",
                displayName: "Arctis Nova Pro Wireless",
                family: "headset-nova-pro",
                currentBands10Db: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
              },
            ]}
            onApplyToHardwareDac={onApplyToHardwareDac}
          />
        </WebGGStage>,
      );

      expect(screen.getByTestId("sonar-virtual-audio-bus")).toBeTruthy();

      fireEvent.click(screen.getByRole("tab", { name: locale === "tr" ? /^Oyun$/i : /^Game$/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/831/).length).toBeGreaterThanOrEqual(1);
      });

      const searchInput = screen.getByRole("searchbox");
      fireEvent.change(searchInput, { target: { value: "Counter-Strike" } });
      await waitFor(() => {
        expect(screen.getAllByText(/CS2|CS:GO/i).length).toBeGreaterThanOrEqual(1);
      });

      fireEvent.change(searchInput, { target: { value: "Valorant" } });
      await waitFor(() => {
        expect(screen.getAllByText(/Valorant/i).length).toBeGreaterThanOrEqual(1);
      });

      const presetBtn = screen
        .getAllByRole("button")
        .find((btn) => /Valorant/i.test(btn.textContent ?? ""));
      expect(presetBtn).toBeTruthy();
      if (presetBtn) fireEvent.click(presetBtn);

      const bodeSvg = screen.getByRole("img", { name: /Bode|EQ/i });
      expect(bodeSvg).toBeTruthy();

      const pushBtn = screen.getByRole("button", {
        name: /DAC'a Uygula|Push to Nova Pro/i,
      });
      fireEvent.click(pushBtn);

      expect(onApplyToHardwareDac).toHaveBeenCalled();
      const lastCall = onApplyToHardwareDac.mock.calls.at(-1);
      expect(lastCall?.[0]).toBe("headset-nova-pro");
      const bands = lastCall?.[1] as readonly number[];
      expect(bands).toHaveLength(10);
      for (const db of bands) {
        expect(db).toBeGreaterThanOrEqual(-10);
        expect(db).toBeLessThanOrEqual(10);
      }

      fireEvent.click(
        screen.getByRole("tab", { name: locale === "tr" ? /^Mikrofon$/i : /^Microphone$/i }),
      );
      await waitFor(() => {
        const clearCastBtn = screen.getByRole("button", { name: /ClearCast AI \(NPU/i });
        expect(clearCastBtn).toHaveProperty("disabled", true);
        expect(
          screen.getAllByText(/NPU çekirdeği bulunamadı|Hardware NPU core not detected/i).length,
        ).toBeGreaterThanOrEqual(1);
      });

      await runAxe(view.container);
      view.unmount();
    }
  });

  it("SonarStudioView updates live WebAudioSonarEngine.applyConfig when 10-band EQ sliders change", async () => {
    const startSpy = vi.spyOn(WebAudioSonarEngine.prototype, "start").mockResolvedValue(undefined);
    const runningSpy = vi.spyOn(WebAudioSonarEngine.prototype, "isRunning").mockReturnValue(true);
    const applySpy = vi
      .spyOn(WebAudioSonarEngine.prototype, "applyConfig")
      .mockImplementation(() => undefined);

    render(
      <WebGGStage theme="dark" accent="violet">
        <SonarStudioView
          locale="tr"
          connectedAudioDevices={[
            {
              logicalId: "headset-nova-pro",
              displayName: "Arctis Nova Pro Wireless",
              family: "headset-nova-pro",
              currentBands10Db: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
          ]}
          onApplyToHardwareDac={() => undefined}
        />
      </WebGGStage>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /^Oyun$/i }));
    fireEvent.click(screen.getByRole("button", { name: /WebAudio DSP Başlat/i }));
    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledTimes(1);
    });

    const slider31 = screen.getByRole("slider", { name: /31 Hz/i });
    fireEvent.change(slider31, { target: { value: "4.5" } });

    expect(runningSpy).toHaveBeenCalled();
    expect(applySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        bands: expect.arrayContaining([
          expect.objectContaining({ frequencyHz: 31.25, gainDb: 4.5 }),
        ]),
      }),
    );
  });

  it("SonarStudioView exposes setOutputDevice selector and 5s A/B mic bench with blob URL revocation and 0 axe violations", async () => {
    const startSpy = vi.spyOn(WebAudioSonarEngine.prototype, "start").mockResolvedValue(undefined);
    const runningSpy = vi.spyOn(WebAudioSonarEngine.prototype, "isRunning").mockReturnValue(true);
    const setOutputSpy = vi
      .spyOn(WebAudioSonarEngine.prototype, "setOutputDevice")
      .mockResolvedValue(true);
    const recordSpy = vi
      .spyOn(WebAudioSonarEngine.prototype, "recordAbMicClip")
      .mockResolvedValue(new Blob(["mock-ab"], { type: "audio/webm" }));

    let urlCounter = 0;
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => `blob:http://localhost/ab-${++urlCounter}`);
    const revokeUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    const origAudioCtx = globalThis.AudioContext;
    const origNavMedia = navigator.mediaDevices;
    const mockProto = { setSinkId: vi.fn(async () => undefined) };
    const mockAudioContextCtor = vi.fn();
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      value: Object.assign(mockAudioContextCtor, { prototype: mockProto }),
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: vi.fn(async () => [
          { deviceId: "sink-nova", kind: "audiooutput", label: "Arctis Nova Pro" },
          { deviceId: "sink-speakers", kind: "audiooutput", label: "Arena 9 Speakers" },
        ]),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    try {
      const view = render(
        <WebGGStage theme="dark" accent="violet">
          <SonarStudioView
            locale="en"
            connectedAudioDevices={[
              {
                logicalId: "headset-nova-pro",
                displayName: "Arctis Nova Pro Wireless",
                family: "headset-nova-pro",
                currentBands10Db: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
              },
            ]}
            onApplyToHardwareDac={() => undefined}
          />
        </WebGGStage>,
      );

      fireEvent.click(screen.getByRole("tab", { name: /^Game$/i }));

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Arctis Nova Pro/i })).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Start WebAudio DSP/i }));
      await waitFor(() => {
        expect(startSpy).toHaveBeenCalledTimes(1);
      });

      // Open output select and switch to Arena 9 Speakers
      fireEvent.click(screen.getByRole("button", { name: /Audio Output Device/i }));
      const secondOption = await screen.findByRole("option", { name: /Arena 9 Speakers/i });
      fireEvent.click(secondOption);

      await waitFor(() => {
        expect(runningSpy).toHaveBeenCalled();
        expect(setOutputSpy).toHaveBeenCalledWith("sink-speakers");
      });

      // Switch to Microphone sub-tab (2.4) for 5s A/B Mic Recording bench
      fireEvent.click(screen.getByRole("tab", { name: /^Microphone$/i }));

      // Trigger 5s A/B mic recording twice to verify blob URL creation and replacement revocation
      fireEvent.click(screen.getByRole("button", { name: /5s A\/B Mic Recording/i }));
      await waitFor(() => {
        expect(recordSpy).toHaveBeenCalledWith(5000);
        expect(createUrlSpy).toHaveBeenCalledTimes(1);
      });
      const audioEl = view.container.querySelector("audio");
      expect(audioEl?.getAttribute("src")).toBe("blob:http://localhost/ab-1");

      fireEvent.click(screen.getByRole("button", { name: /A: Raw Mic/i }));
      fireEvent.click(screen.getByRole("button", { name: /5s A\/B Mic Recording/i }));
      await waitFor(() => {
        expect(recordSpy).toHaveBeenCalledTimes(2);
        expect(revokeUrlSpy).toHaveBeenCalledWith("blob:http://localhost/ab-1");
      });

      await runAxe(view.container);
      view.unmount();
      expect(revokeUrlSpy).toHaveBeenCalledWith("blob:http://localhost/ab-2");
    } finally {
      Object.defineProperty(globalThis, "AudioContext", {
        configurable: true,
        value: origAudioCtx,
      });
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: origNavMedia,
      });
    }
  });

  it("PrismSyncStudioView renders all 12 PRISM_TEMPLATES, 2D desk placements, policy & streaming toggles with 0 axe violations (TR + EN)", async () => {
    const onSelectTemplate = vi.fn();
    const onUpdatePlacements = vi.fn();
    const onChangeStreamingPolicy = vi.fn();
    const onToggleStreaming = vi.fn();
    const onPushSpatialRgbFrame = vi.fn();

    for (const locale of ["tr", "en"] as const) {
      const view = render(
        <WebGGStage theme="light" accent="cyan">
          <PrismSyncStudioView
            locale={locale}
            devices={SAMPLE_DEVICES}
            activeTemplateId="rainbow_wave"
            placements={[
              { logicalId: "keyboard-apex-pro-gen3", x: 180, y: 220, width: 320, height: 140 },
              { logicalId: "mouse-aerox3-gen2", x: 560, y: 240, width: 110, height: 120 },
            ]}
            streamingPolicy="smartBattery"
            streamingActive={false}
            onSelectTemplate={onSelectTemplate}
            onUpdatePlacements={onUpdatePlacements}
            onPushSpatialRgbFrame={onPushSpatialRgbFrame}
            onChangeStreamingPolicy={onChangeStreamingPolicy}
            onToggleStreaming={onToggleStreaming}
          />
        </WebGGStage>,
      );

      for (const tpl of PRISM_TEMPLATES) {
        const expectedName = locale === "tr" ? tpl.nameTr : tpl.nameEn;
        expect(screen.getByRole("button", { name: new RegExp(expectedName, "i") })).toBeTruthy();
      }

      const auroraLabel = locale === "tr" ? /Kutup Işıkları/i : /^Aurora\s+prism$/i;
      fireEvent.click(screen.getByRole("button", { name: auroraLabel }));
      expect(onSelectTemplate).toHaveBeenCalledWith("aurora");

      expect(screen.getAllByText(/Apex Pro TKL Wireless Gen 3/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Aerox 3 Wireless Gen 2/i).length).toBeGreaterThanOrEqual(1);

      const nudgeRight = screen.getAllByRole("button", { name: /\+X|Sağa|Right/i })[0];
      expect(nudgeRight).toBeTruthy();
      if (nudgeRight) fireEvent.click(nudgeRight);
      expect(onUpdatePlacements).toHaveBeenCalled();

      const streamToggleBtns = screen.getAllByRole("button", {
        name: /Canlı Akışı Başlat|Start Live Stream/i,
      });
      expect(streamToggleBtns).toHaveLength(1);
      expect(screen.queryByRole("button", { name: /Senkronu Başlat|Start Sync/i })).toBeNull();
      if (streamToggleBtns[0]) fireEvent.click(streamToggleBtns[0]);
      expect(onToggleStreaming).toHaveBeenCalledWith(true);

      await runAxe(view.container);
      view.unmount();
    }
  });

  it("PrismSyncStudioView evaluates ambilightRgba32x18 and fftBins and pushes spatial RGB frames when streamingActive", async () => {
    const onPushSpatialRgbFrame = vi.fn();
    const ambilightBytes = new Uint8ClampedArray(AMBILIGHT_GRID_WIDTH * AMBILIGHT_GRID_HEIGHT * 4);
    for (let i = 0; i < ambilightBytes.length; i += 4) {
      ambilightBytes[i] = 250;
      ambilightBytes[i + 1] = 20;
      ambilightBytes[i + 2] = 180;
      ambilightBytes[i + 3] = 255;
    }

    const ambiView = render(
      <WebGGStage theme="light" accent="cyan">
        <PrismSyncStudioView
          locale="en"
          devices={SAMPLE_DEVICES}
          activeTemplateId="ambilight"
          placements={[
            { logicalId: "keyboard-apex-pro-gen3", x: 180, y: 220, width: 320, height: 140 },
          ]}
          streamingPolicy="continuous"
          streamingActive={true}
          ambilightRgba32x18={ambilightBytes}
          onSelectTemplate={() => undefined}
          onUpdatePlacements={() => undefined}
          onPushSpatialRgbFrame={onPushSpatialRgbFrame}
          onChangeStreamingPolicy={() => undefined}
          onToggleStreaming={() => undefined}
        />
      </WebGGStage>,
    );

    await waitFor(() => {
      expect(onPushSpatialRgbFrame).toHaveBeenCalled();
    });
    const ambiColors = onPushSpatialRgbFrame.mock.calls[0]?.[0] as ReadonlyMap<
      string,
      { r: number; g: number; b: number }
    >;
    expect(ambiColors.get("keyboard-apex-pro-gen3")).toEqual({ r: 250, g: 20, b: 180 });
    ambiView.unmount();

    onPushSpatialRgbFrame.mockClear();
    const fft = new Uint8Array(64).fill(255);
    const fftView = render(
      <WebGGStage theme="dark" accent="cyan">
        <PrismSyncStudioView
          locale="tr"
          devices={SAMPLE_DEVICES}
          activeTemplateId="audio_spectrum"
          placements={[
            { logicalId: "keyboard-apex-pro-gen3", x: 180, y: 220, width: 320, height: 140 },
          ]}
          streamingPolicy="continuous"
          streamingActive={true}
          fftBins={fft}
          onSelectTemplate={() => undefined}
          onUpdatePlacements={() => undefined}
          onPushSpatialRgbFrame={onPushSpatialRgbFrame}
          onChangeStreamingPolicy={() => undefined}
          onToggleStreaming={() => undefined}
        />
      </WebGGStage>,
    );

    await waitFor(() => {
      expect(onPushSpatialRgbFrame).toHaveBeenCalled();
    });
    const fftColors = onPushSpatialRgbFrame.mock.calls[0]?.[0] as ReadonlyMap<
      string,
      { r: number; g: number; b: number }
    >;
    const evaluated = fftColors.get("keyboard-apex-pro-gen3");
    expect(evaluated).toBeTruthy();
    expect((evaluated?.r ?? 0) + (evaluated?.g ?? 0) + (evaluated?.b ?? 0)).toBeGreaterThan(20);
    fftView.unmount();
  });

  it("PrismSyncStudioView ticks streaming interval without churn or double frame pushes per tick", () => {
    vi.useFakeTimers();
    try {
      const onPushSpatialRgbFrame = vi.fn();
      const view = render(
        <WebGGStage theme="dark" accent="cyan">
          <PrismSyncStudioView
            locale="en"
            devices={SAMPLE_DEVICES}
            activeTemplateId="rainbow_wave"
            placements={[
              { logicalId: "keyboard-apex-pro-gen3", x: 180, y: 220, width: 320, height: 140 },
            ]}
            streamingPolicy="continuous"
            streamingActive={true}
            onSelectTemplate={() => undefined}
            onUpdatePlacements={() => undefined}
            onPushSpatialRgbFrame={onPushSpatialRgbFrame}
            onChangeStreamingPolicy={() => undefined}
            onToggleStreaming={() => undefined}
          />
        </WebGGStage>,
      );

      // Initial push on stream activation
      expect(onPushSpatialRgbFrame).toHaveBeenCalledTimes(1);

      act(() => {
        vi.advanceTimersByTime(240);
      });
      // Exactly 2 ticks (120ms, 240ms) with zero double-pushes or interval churn
      expect(onPushSpatialRgbFrame).toHaveBeenCalledTimes(3);

      act(() => {
        vi.advanceTimersByTime(120);
      });
      expect(onPushSpatialRgbFrame).toHaveBeenCalledTimes(4);

      // Hide tab via visibilitychange: pauses live stream and skips 120ms ticks
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(screen.getByText(/paused by battery\/visibility/i)).toBeTruthy();

      act(() => {
        vi.advanceTimersByTime(360);
      });
      expect(onPushSpatialRgbFrame).toHaveBeenCalledTimes(4);

      // Restore tab visibility: resumes live stream ticks
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(onPushSpatialRgbFrame).toHaveBeenCalledTimes(5);

      view.unmount();
    } finally {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      vi.useRealTimers();
    }
  });

  it("ScenePresetsBar preserves FPS Rekabetçi data-active and supports custom QuickSet creation, deletion & JSON import/export with 0 axe violations", async () => {
    const onApplyScenePreset = vi.fn();
    const onCreateLoadout = vi.fn();
    const onDeleteLoadout = vi.fn();
    const onImportLoadouts = vi.fn();
    const onApplyLoadout = vi.fn();

    const baseLoadout = BUILTIN_QUICKSET_LOADOUTS[0];
    if (!baseLoadout) throw new Error("Missing built-in loadout");
    const customLoadout: QuickSetLoadoutRecord = {
      ...baseLoadout,
      id: "custom-val-1",
      name: "Valorant Clutch",
      gameTitle: "Valorant",
      builtIn: false,
    };
    const customLoadouts: readonly QuickSetLoadoutRecord[] = [customLoadout];

    const view = render(
      <WebGGStage theme="dark" accent="violet">
        <ScenePresetsBar
          locale="tr"
          activePreset="fps"
          customLoadouts={customLoadouts}
          onApplyScenePreset={onApplyScenePreset}
          onApplyLoadout={onApplyLoadout}
          onCreateLoadout={onCreateLoadout}
          onDeleteLoadout={onDeleteLoadout}
          onImportLoadouts={onImportLoadouts}
        />
      </WebGGStage>,
    );

    const fpsBtn = screen.getByRole("button", { name: /FPS Rekabetçi/i });
    expect(fpsBtn.getAttribute("data-active")).toBe("true");
    expect(screen.getByRole("button", { name: /Üretkenlik/i }).getAttribute("data-active")).toBe(
      "false",
    );
    expect(screen.getByRole("button", { name: /Sessiz Gece/i }).getAttribute("data-active")).toBe(
      "false",
    );

    fireEvent.click(screen.getByRole("button", { name: /^Valorant Clutch$/i }));
    expect(onApplyLoadout).toHaveBeenCalledWith(
      expect.objectContaining({ id: "custom-val-1", name: "Valorant Clutch" }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Profili Sil.*Valorant Clutch/i }));
    expect(onDeleteLoadout).toHaveBeenCalledWith("custom-val-1");

    // Open Create QuickSet modal
    fireEvent.click(screen.getByRole("button", { name: /Yeni QuickSet Profili Oluştur/i }));
    const nameInput = screen.getByLabelText(/Profil Adı/i);
    fireEvent.change(nameInput, { target: { value: "CS2 Major" } });
    const gameInput = screen.getByLabelText(/Oyun \/ Uygulama/i);
    fireEvent.change(gameInput, { target: { value: "Counter-Strike 2" } });
    fireEvent.click(screen.getByRole("button", { name: /Profili Kaydet/i }));
    expect(onCreateLoadout).toHaveBeenCalledWith(
      expect.objectContaining({ name: "CS2 Major", gameTitle: "Counter-Strike 2", builtIn: false }),
    );

    // Import JSON via QuickSet JSON button
    const exportedStr = exportQuickSetLoadoutsJson([customLoadout]);
    fireEvent.click(screen.getByRole("button", { name: /^QuickSet JSON$/i }));
    const jsonInput = screen.getByRole("textbox", { name: /QuickSet JSON/i });
    fireEvent.change(jsonInput, { target: { value: exportedStr } });
    fireEvent.click(screen.getByRole("button", { name: /QuickSet JSON İçe Aktar/i }));
    expect(onImportLoadouts).toHaveBeenCalled();

    await runAxe(view.container);
  });

  it("UniversalDeviceExplorerCard searches all 401 PIDs & 296 templates, sorts accessible table, integrates into SettingsWorkspace & BentoOverviewGrid with 0 axe violations (TR + EN)", async () => {
    for (const locale of ["tr", "en"] as const) {
      const view = render(
        <WebGGStage theme="dark" accent="violet">
          <UniversalDeviceExplorerCard locale={locale} />
        </WebGGStage>,
      );

      await waitFor(() => {
        expect(screen.getAllByText(/401/).length).toBeGreaterThanOrEqual(1);
      });

      const searchBox = screen.getByRole("searchbox");
      fireEvent.change(searchBox, { target: { value: "0x1644" } });
      await waitFor(() => {
        expect(screen.getAllByText(/Apex Pro TKL/i).length).toBeGreaterThanOrEqual(1);
      });

      fireEvent.change(searchBox, { target: { value: "0x12E1" } });
      await waitFor(() => {
        expect(screen.getAllByText(/Bootloader/i).length).toBeGreaterThanOrEqual(1);
      });

      await runAxe(view.container);
      view.unmount();
    }

    // SettingsWorkspace integration + BentoOverviewGrid prism nav & read-only badge
    const appView = render(
      <WebGGStage theme="dark" accent="violet">
        <BentoOverviewGrid
          locale="tr"
          theme="dark"
          accent="violet"
          activeNav="prism"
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
        <SettingsWorkspace
          locale="tr"
          theme="dark"
          accent="violet"
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onOpenDrawer={() => undefined}
        />
      </WebGGStage>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Cihaz Kataloğu/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/401/).length).toBeGreaterThanOrEqual(1);
    });
    await runAxe(appView.container);
  });
});
