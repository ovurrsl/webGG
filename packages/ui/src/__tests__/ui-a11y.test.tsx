import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_AEROX5_BUTTON_SLOTS } from "@webgg/core";
import {
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  type DecodedSchema19KeyState,
} from "@webgg/drivers";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  ApexAnalogAndOledPanel,
  AuditDiffUndoDrawer,
  Badge,
  BentoOverviewGrid,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CockpitSidebar,
  DeskStageOverview,
  DeviceFocusLayout,
  InsetPillCard,
  LockedModulePreviewCard,
  MouseControlPanel,
  MouseSilhouetteStage,
  NovaProControlPanel,
  OnboardingHero,
  PollingWaveVisualizer,
  QckPrismControlPanel,
  Separator,
  SiblingCablePromptBanner,
  StreamingPolicyBar,
  StudioSlider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TransportSwitchPill,
  UnsupportedBrowserView,
  Wave3StudioPreviewPanel,
  WebGGStage,
} from "../index.js";
import { computeNeutralLensMapRgba } from "../primitives/LiquidGlassDefs.js";

const SAMPLE_KEYS: readonly DecodedSchema19KeyState[] = Array.from({ length: 68 }, (_, idx) => ({
  physicalIndex: idx,
  actuationTenthsMm: 20,
  rtEnabled: idx === 16,
  rtTenthsMm: 2,
  protectionEnabled: true,
}));

const SAMPLE_DEVICE = {
  logicalId: "keyboard-apex-pro-gen3",
  displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
  family: "keyboard-apex-pro-gen3" as const,
  activeMode: "wireless" as const,
  availableModes: ["wired", "wireless"] as const,
  batteryPercent: 14,
  isCharging: false,
  sleeping: false,
  queuedCount: 0,
  dirtyRam: true,
  firstWriteConfirmed: true,
};

async function runAxe(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute color contrast pixels accurately, verified via WCAG contrast tokens
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe("@webgg/ui WCAG AA accessibility & strict zero-inline-style CSP compliance", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
  });
  it("passes axe-core with zero violations across Onboarding, Bento, Focus Mode, Mouse & Nova panels (Dark + Light)", async () => {
    for (const theme of ["dark", "light"] as const) {
      const onboarding = render(
        <WebGGStage theme={theme} accent="amber">
          <OnboardingHero
            locale="tr"
            theme={theme}
            accent="amber"
            onLocaleChange={() => undefined}
            onThemeChange={() => undefined}
            onAccentChange={() => undefined}
            onConnectPrimary={() => undefined}
            onScanGranted={() => undefined}
          />
        </WebGGStage>,
      );
      expect(onboarding.container.querySelector("[style]")).toBeNull();
      await runAxe(onboarding.container);
      onboarding.unmount();

      const focus = render(
        <WebGGStage theme={theme} accent="cyan">
          <DeviceFocusLayout
            locale="tr"
            theme={theme}
            accent="cyan"
            device={SAMPLE_DEVICE}
            dirtyRam={true}
            activeSlot={2}
            canUndo={true}
            onLocaleChange={() => undefined}
            onThemeChange={() => undefined}
            onAccentChange={() => undefined}
            onBackToBento={() => undefined}
            onSelectTransportMode={() => undefined}
            onOpenDrawer={() => undefined}
            onUndo={() => undefined}
            onRevertRam={() => undefined}
            onCommitFlash={() => undefined}
            onFlushQueue={() => undefined}
          >
            <ApexAnalogAndOledPanel
              locale="tr"
              activeSlot={2}
              profileName="Default 1"
              selectedKeyIds={["W", "A", "S", "D"]}
              keyStates={SAMPLE_KEYS}
              currentActuationTenthsMm={4}
              currentRtEnabled={true}
              currentRtTenthsMm={2}
              currentProtectionEnabled={true}
              rapidTapEnabled={true}
              oledBitmap640={new Uint8Array(640)}
              onSelectKeys={() => undefined}
              onChangeSlot={() => undefined}
              onChangeActuation={() => undefined}
              onChangeRapidTrigger={() => undefined}
              onChangeProtection={() => undefined}
              onToggleRapidTap={() => undefined}
              onOledChange={() => undefined}
            />
          </DeviceFocusLayout>
        </WebGGStage>,
      );
      expect(focus.container.querySelector("[style]")).toBeNull();
      await runAxe(focus.container);
      focus.unmount();
    }
  });

  it("renders MouseControlPanel, NovaProControlPanel, BentoOverviewGrid, Drawer, and UnsupportedBrowser cleanly", async () => {
    const view = render(
      <WebGGStage theme="dark" accent="emerald">
        <BentoOverviewGrid
          locale="en"
          theme="dark"
          accent="emerald"
          devices={[SAMPLE_DEVICE]}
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
        <MouseControlPanel
          locale="tr"
          displayName="Aerox 3 Wireless Gen 2"
          firmware="1.1.6"
          battery={{
            connectionState: "connected",
            percent: 83,
            isCharging: false,
            rawStatus: 0,
            dockBatteryBars: null,
          }}
          firstWriteConfirmed={true}
          minDpi={100}
          maxDpi={26000}
          supportedWirelessRatesHz={[4000, 2000, 1000]}
          supportedWiredRatesHz={[1000, 500]}
          dpiStages={DEFAULT_AEROX3_STAGES}
          activeDpiIndex={2}
          pollingWirelessHz={4000}
          pollingWiredHz={1000}
          rgbZones={DEFAULT_AEROX3_RGB}
          buttonSlots={null}
          onConfirmFirstWrite={() => undefined}
          onWriteDpiStages={() => undefined}
          onWritePollingRate={() => undefined}
          onWriteRgbZones={() => undefined}
          onCommitFlash={() => undefined}
        />
        <NovaProControlPanel
          locale="tr"
          status={{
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
            micVolume: 100,
            micLedBrightness: 5,
            gainMode: "high",
          }}
          onSetAncMode={() => undefined}
          onSetSidetone={() => undefined}
          onChangeEqBands={() => undefined}
          onSetEqPreset={() => undefined}
          onSetGainMode={() => undefined}
        />
        <AuditDiffUndoDrawer
          locale="tr"
          open={true}
          canUndo={false}
          timeline={[]}
          auditLogs={[]}
          exportedJson={null}
          schemaDiff={null}
          onClose={() => undefined}
          onUndo={() => undefined}
          onExportJson={() => undefined}
          onParseIncomingJson={() => undefined}
          onApplyDiffToRam={() => undefined}
        />
        <UnsupportedBrowserView locale="tr" onLocaleChange={() => undefined} />
      </WebGGStage>,
    );
    expect(view.container.querySelector("[style]")).toBeNull();
    await runAxe(view.container);
  });

  it("supports hardware-read MouseControlPanel with variable stages (add/remove) and SiblingCablePromptBanner with 0 axe violations", async () => {
    const onWriteDpi = vi.fn();
    const onAuthorize = vi.fn();
    const onDismiss = vi.fn();

    const stages4 = [
      { x: 1000, y: 1000, lod: 0 },
      { x: 1600, y: 1600, lod: 0 },
      { x: 2400, y: 2400, lod: 0 },
      { x: 3000, y: 3000, lod: 0 },
    ];

    const chargingMouse = {
      logicalId: "mouse-aerox3-gen2",
      displayName: "Aerox 3 Wireless Gen 2",
      family: "mouse-aerox3-gen2" as const,
      activeMode: "wired" as const,
      availableModes: ["wired", "wireless"] as const,
      batteryPercent: 45,
      isCharging: true,
      sleeping: false,
      queuedCount: 0,
      dirtyRam: false,
      firstWriteConfirmed: true,
      requiresFirstWriteConfirm: false,
    };

    const view = render(
      <WebGGStage theme="dark" accent="cyan">
        <BentoOverviewGrid
          locale="tr"
          theme="dark"
          accent="cyan"
          devices={[chargingMouse]}
          pendingSiblingPrompt={{
            displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
            siblingMode: "wired",
            siblingPid: 0x1646,
          }}
          onAuthorizeSibling={onAuthorize}
          onDismissSibling={onDismiss}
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
        <SiblingCablePromptBanner
          locale="en"
          deviceName="Aerox 3 Wireless Gen 2"
          siblingMode="wired"
          siblingPid={0x1892}
          onAuthorize={onAuthorize}
          onDismiss={onDismiss}
        />
        <MouseControlPanel
          locale="tr"
          displayName="Aerox 3 Wireless Gen 2"
          firmware="1.1.6"
          battery={{
            connectionState: "connected",
            percent: 45,
            isCharging: true,
            rawStatus: 1,
            dockBatteryBars: null,
          }}
          firstWriteConfirmed={false}
          requiresFirstWriteConfirm={false}
          allowVariableStages={true}
          minDpi={100}
          maxDpi={26000}
          supportedWirelessRatesHz={[4000, 2000, 1000]}
          supportedWiredRatesHz={[1000, 500]}
          dpiStages={stages4}
          activeDpiIndex={2}
          pollingWirelessHz={4000}
          pollingWiredHz={1000}
          rgbZones={DEFAULT_AEROX3_RGB}
          buttonSlots={null}
          onConfirmFirstWrite={() => undefined}
          onWriteDpiStages={onWriteDpi}
          onWritePollingRate={() => undefined}
          onWriteRgbZones={() => undefined}
          onCommitFlash={() => undefined}
        />
      </WebGGStage>,
    );

    expect(view.container.querySelector("[style]")).toBeNull();
    expect(screen.getAllByText(/Donanımdan okundu/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/%45 ⚡/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/İlk Yazma Onayı Gerekli/i)).toBeNull();

    // Add 5th stage without confirm dialog
    fireEvent.click(screen.getByRole("button", { name: /CPI Kademesi Ekle/i }));
    expect(onWriteDpi).toHaveBeenCalledWith([...stages4, { x: 3400, y: 3400, lod: 0 }], 2);

    // Remove stage #1 -> shifts activeDpiIndex from 2 to 1
    fireEvent.click(screen.getByRole("button", { name: /Kademeyi Kaldır #1/i }));
    expect(onWriteDpi).toHaveBeenCalledWith(stages4.slice(1), 1);

    // Trigger SiblingCablePromptBanner buttons
    fireEvent.click(screen.getByRole("button", { name: /Connect USB-C/i }));
    expect(onAuthorize).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    await runAxe(view.container);
  });

  it("renders DeskStageOverview, TransportSwitchPill 1-click sibling pairing, Wave3StudioPreviewPanel, and Code 10 hint with 0 inline styles & 0 axe violations", async () => {
    const onPairSibling = vi.fn();
    const onOpenFocus = vi.fn();
    const onOverviewModeChange = vi.fn();
    const onQualityChange = vi.fn();

    const deskDevices = [
      {
        ...SAMPLE_DEVICE,
        availableModes: ["wireless"] as const,
        ungrantedSiblingMode: "wired" as const,
      },
      {
        logicalId: "audio-arena-9",
        displayName: "SteelSeries Arena 9",
        family: "audio-arena-9" as const,
        activeMode: "baseStation" as const,
        availableModes: ["baseStation"] as const,
        batteryPercent: null,
        isCharging: false,
        sleeping: false,
        queuedCount: 0,
        dirtyRam: false,
        firstWriteConfirmed: true,
        isWave3ReadOnly: true,
      },
    ];

    const view = render(
      <WebGGStage theme="dark" accent="amber">
        <DeskStageOverview
          locale="tr"
          theme="dark"
          accent="amber"
          devices={deskDevices}
          overviewMode="desk"
          quality="balanced"
          onOverviewModeChange={onOverviewModeChange}
          onQualityChange={onQualityChange}
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onConnectPrimary={() => undefined}
          onScanGranted={() => undefined}
          onSelectTransportMode={() => undefined}
          onPairSibling={onPairSibling}
          onOpenFocus={onOpenFocus}
          onOpenDrawer={() => undefined}
          onFlushQueue={() => undefined}
        />
        <TransportSwitchPill
          locale="tr"
          activeMode="wired"
          availableModes={["wired"]}
          ungrantedSiblingMode="wireless"
          siblingAriaLabel="+ 2.4 GHz — Aerox 3 Wireless Gen 2"
          onSelectMode={() => undefined}
          onPairSibling={() => onPairSibling("mouse-aerox3-gen2")}
        />
        <Wave3StudioPreviewPanel
          locale="tr"
          family="audio-arena-9"
          displayName="SteelSeries Arena 9"
          activeMode="baseStation"
        />
        <SiblingCablePromptBanner
          locale="tr"
          deviceName="Aerox 3 Wireless Gen 2"
          siblingMode="wired"
          siblingPid={0x1892}
          onAuthorize={() => undefined}
          onDismiss={() => undefined}
        />
      </WebGGStage>,
    );

    expect(view.container.querySelector("[style]")).toBeNull();
    expect(screen.getByTestId("webgg-studio-3d").getAttribute("data-mode")).toBe("desk");
    expect(screen.getAllByText(/Wave 3 Salt Okunur 3B Önizleme/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Code 10/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ USB-C/i }));
    expect(onPairSibling).toHaveBeenCalledWith("keyboard-apex-pro-gen3");

    fireEvent.click(screen.getByRole("button", { name: /\+ 2\.4 GHz/i }));
    expect(onPairSibling).toHaveBeenCalledWith("mouse-aerox3-gen2");

    fireEvent.click(screen.getByRole("button", { name: /Bento Izgara/i }));
    expect(onOverviewModeChange).toHaveBeenCalledWith("bento");

    fireEvent.click(screen.getByRole("button", { name: /^Ultra$/i }));
    expect(onQualityChange).toHaveBeenCalledWith("ultra");

    await runAxe(view.container);
    view.unmount();

    const onboardingWithCode10 = render(
      <WebGGStage theme="dark" accent="amber">
        <OnboardingHero
          locale="tr"
          theme="dark"
          accent="amber"
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onConnectPrimary={() => undefined}
          onScanGranted={() => undefined}
        />
      </WebGGStage>,
    );
    expect(onboardingWithCode10.container.querySelector("[style]")).toBeNull();
    expect(screen.getByText(/Code 10/i)).toBeTruthy();
    await runAxe(onboardingWithCode10.container);
  });

  it("enforces Wave 2.5 5-tab Apex Studio (Dual Actuation 8-key limit, SOCD, Keybindings, Per-Key RGB, OLED), 3-tab Mouse (X/Y, LOD, Left-Click Guard), 3-tab Nova Pro, StreamingPolicyBar, and ScenePresetsBar with 0 inline styles & 0 axe violations", async () => {
    const onApplyScenePreset = vi.fn();
    const onChangePolicy = vi.fn();
    const onToggleStream = vi.fn();
    const onReleaseHardware = vi.fn();
    const onWriteDpi = vi.fn();
    const onWriteButtonMap = vi.fn();
    const onRestoreNovaOled = vi.fn();

    const eightDualKeys: DecodedSchema19KeyState[] = Array.from({ length: 68 }, (_, idx) => ({
      physicalIndex: idx,
      actuationTenthsMm: 20,
      rtEnabled: idx === 16,
      rtTenthsMm: 2,
      protectionEnabled: true,
      dualActuationEnabled: idx < 8,
      secondaryActuationTenthsMm: 36,
      dualConsumeFirst: false,
    }));

    const view = render(
      <WebGGStage theme="dark" accent="amber">
        <DeskStageOverview
          locale="tr"
          theme="dark"
          accent="amber"
          devices={[SAMPLE_DEVICE]}
          activeScenePreset="fps"
          streamingPolicy="smartBattery"
          onApplyScenePreset={onApplyScenePreset}
          onStreamingPolicyChange={() => undefined}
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
        <StreamingPolicyBar
          locale="tr"
          policy="smartBattery"
          streamingActive={true}
          paused={true}
          onChangePolicy={onChangePolicy}
          onToggleStreaming={onToggleStream}
          onReleaseToHardware={onReleaseHardware}
        />
        <ApexAnalogAndOledPanel
          locale="tr"
          activeSlot={2}
          profileName="Wave 2.5"
          selectedKeyIds={["W"]}
          keyStates={eightDualKeys}
          currentActuationTenthsMm={4}
          currentRtEnabled={true}
          currentRtTenthsMm={2}
          currentProtectionEnabled={true}
          rapidTapEnabled={true}
          oledBitmap640={new Uint8Array(640)}
          primaryBindings={[
            { physicalIndex: 16, fnCode: 0x71, param0: 0x00, extraBytes: [0, 0, 0] },
          ]}
          onSelectKeys={() => undefined}
          onChangeSlot={() => undefined}
          onChangeActuation={() => undefined}
          onChangeRapidTrigger={() => undefined}
          onChangeProtection={() => undefined}
          onToggleRapidTap={() => undefined}
          onOledChange={() => undefined}
        />
        <MouseControlPanel
          locale="tr"
          displayName="Aerox 5 Wireless"
          firmware="1.2.0"
          battery={{
            connectionState: "connected",
            percent: 70,
            isCharging: false,
            rawStatus: 0,
            dockBatteryBars: null,
          }}
          firstWriteConfirmed={true}
          requiresFirstWriteConfirm={false}
          allowVariableStages={true}
          minDpi={100}
          maxDpi={26000}
          supportedWirelessRatesHz={[4000, 2000, 1000]}
          supportedWiredRatesHz={[1000, 500]}
          dpiStages={DEFAULT_AEROX3_STAGES}
          activeDpiIndex={1}
          pollingWirelessHz={4000}
          pollingWiredHz={1000}
          rgbZones={DEFAULT_AEROX3_RGB}
          buttonSlots={DEFAULT_AEROX5_BUTTON_SLOTS}
          onConfirmFirstWrite={() => undefined}
          onWriteDpiStages={onWriteDpi}
          onWritePollingRate={() => undefined}
          onWriteRgbZones={() => undefined}
          onWriteButtonMap={onWriteButtonMap}
          onCommitFlash={() => undefined}
        />
        <NovaProControlPanel
          locale="tr"
          status={{
            connectionState: "connected",
            headsetBatteryBars: 6,
            headsetBatteryPercent: 75,
            dockBatteryBars: 8,
            powerByte: 0x08,
            micMuted: false,
            ancMode: "transparency",
            transparencyLevel: 7,
            sidetoneLevel: 2,
            wheelVolumeByte: 40,
            eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            autoOffMinutes: 30,
            micVolume: 100,
            micLedBrightness: 5,
            gainMode: "high",
          }}
          onSetAncMode={() => undefined}
          onSetSidetone={() => undefined}
          onChangeEqBands={() => undefined}
          onSetEqPreset={() => undefined}
          onSetGainMode={() => undefined}
          onRestoreBaseStationOled={onRestoreNovaOled}
        />
      </WebGGStage>,
    );

    expect(view.container.querySelector("[style]")).toBeNull();

    // Scene Presets Bar
    fireEvent.click(screen.getByRole("button", { name: /Üretkenlik & Yazım/i }));
    expect(onApplyScenePreset).toHaveBeenCalledWith("productivity");
    fireEvent.click(screen.getByRole("button", { name: /Sessiz Gece/i }));
    expect(onApplyScenePreset).toHaveBeenCalledWith("silent");

    // StreamingPolicyBar all 3 modes + paused hint + start/stop + release
    expect(screen.getByText(/pil\/görünürlük politikası nedeniyle duraklatıldı/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Sürekli Akış/i }));
    expect(onChangePolicy).toHaveBeenCalledWith("continuous");
    fireEvent.click(screen.getByRole("button", { name: /Tek Kare/i }));
    expect(onChangePolicy).toHaveBeenCalledWith("singleFrame");
    fireEvent.click(screen.getByRole("button", { name: /Canlı Akışı Durdur/i }));
    expect(onToggleStream).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: /Donanıma Bırak/i }));
    expect(onReleaseHardware).toHaveBeenCalledTimes(1);

    // Apex Tab 1 preserves existing controls + enforces 8/8 Dual Actuation limit on W (physicalIndex 25 >= 8)
    expect(screen.getByLabelText(/Actuation Noktası/i)).toBeTruthy();
    expect(screen.getByText(/8\/8 Çift Actuation Tuşu/i)).toBeTruthy();
    const dualToggle = screen.getByLabelText(/2'si 1 Arada Çift Actuation/i) as HTMLInputElement;
    expect(dualToggle.disabled).toBe(true);

    // Apex Tabs 2..5
    fireEvent.click(screen.getByRole("tab", { name: /Rapid Tap \(SOCD\) & Protection/i }));
    expect(screen.getByRole("button", { name: /SOCD Çifti Ekle/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Tuş Atamaları/i }));
    expect(screen.getByText(/Makro Bölgesi Korumalı \(0x71\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Per-Key RGB & Sahneler/i }));
    expect(screen.getByRole("button", { name: /Tactical WASD/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /OLED 128×40 Stüdyo/i }));
    expect(screen.getByLabelText(/Floyd-Steinberg Eşiği/i)).toBeTruthy();

    // Mouse Tab 1: Unlink X/Y + change LOD
    fireEvent.click(screen.getByLabelText(/X \/ Y CPI Kilitle/i));
    expect(screen.getByLabelText(/Stage 1 X CPI/i)).toBeTruthy();
    expect(screen.getByLabelText(/Stage 1 Y CPI/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Kalkış Mesafesi \(LOD\)/i), {
      target: { value: "2" },
    });
    expect(onWriteDpi).toHaveBeenCalled();

    // Mouse Tab 2: 11-slot mapper + Left Click Guard
    fireEvent.click(screen.getByRole("tab", { name: /Tuş Haritası/i }));
    expect(screen.getByLabelText(/Button 9 \(Sniper\)/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Button 1 \(Left\)/i), {
      target: { value: "2:0" },
    });
    expect(screen.getByText(/En az bir tuşta Sol Tık \(0x01\) zorunludur/i)).toBeTruthy();
    expect(onWriteButtonMap).not.toHaveBeenCalled();

    // Mouse Tab 3: RGB & Güç
    fireEvent.click(screen.getByRole("tab", { name: /RGB & Güç/i }));
    expect(screen.getByLabelText(/Uyku Süresi \(dk\)/i)).toBeTruthy();

    // Nova Pro Tab 1..3
    expect(screen.getByLabelText(/Şeffaflık Seviyesi \(1–10\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Mikrofon & Güç/i }));
    expect(screen.getByRole("button", { name: /Menzil \(Geniş Kapsama\)/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Baz İstasyonu OLED/i }));
    fireEvent.click(screen.getByRole("button", { name: /Varsayılan OLED'e Dön/i }));
    expect(onRestoreNovaOled).toHaveBeenCalledTimes(1);

    expect(view.container.querySelector("[style]")).toBeNull();
    await runAxe(view.container);
  });

  it("renders permanent neutral Apple Crystal Liquid Glass SVG SDF lens filters with 0 canvas dependency, data-quality gating, 0 inline styles, and 0 axe violations across Dark + Light", async () => {
    for (const theme of ["dark", "light"] as const) {
      const deskStage = render(
        <WebGGStage theme={theme} accent="amber" quality="ultra">
          <DeskStageOverview
            locale="tr"
            theme={theme}
            accent="amber"
            devices={[SAMPLE_DEVICE]}
            overviewMode="desk"
            quality="ultra"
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

      const stageEl = deskStage.container.querySelector(".webgg-stage");
      expect(stageEl?.getAttribute("data-quality")).toBe("ultra");

      const hudFilter = deskStage.container.querySelector("#webgg-liquid-refract-hud");
      const dockFilter = deskStage.container.querySelector("#webgg-liquid-refract-dock");
      expect(hudFilter).not.toBeNull();
      expect(dockFilter).not.toBeNull();

      const hudFeImage = hudFilter?.querySelector("feImage");
      const dockFeImage = dockFilter?.querySelector("feImage");
      const hudHref = hudFeImage?.getAttribute("href") ?? "";
      const dockHref = dockFeImage?.getAttribute("href") ?? "";
      expect(hudHref.startsWith("data:image/png;base64,")).toBe(true);
      expect(dockHref.startsWith("data:image/png;base64,")).toBe(true);
      expect(hudFilter?.querySelector("feDisplacementMap")).not.toBeNull();
      expect(dockFilter?.querySelector("feDisplacementMap")).not.toBeNull();

      expect(deskStage.container.querySelector("[style]")).toBeNull();
      await runAxe(deskStage.container);
      deskStage.unmount();

      const focusStage = render(
        <WebGGStage theme={theme} accent="amber" quality="eco">
          <DeviceFocusLayout
            locale="tr"
            theme={theme}
            accent="amber"
            device={SAMPLE_DEVICE}
            dirtyRam={false}
            activeSlot={1}
            canUndo={false}
            studioQuality="eco"
            onLocaleChange={() => undefined}
            onThemeChange={() => undefined}
            onAccentChange={() => undefined}
            onBackToBento={() => undefined}
            onSelectTransportMode={() => undefined}
            onOpenDrawer={() => undefined}
            onRevertRam={() => undefined}
            onCommitFlash={() => undefined}
            onFlushQueue={() => undefined}
          >
            <div>Focus Body</div>
          </DeviceFocusLayout>
        </WebGGStage>,
      );

      expect(focusStage.container.querySelector(".webgg-stage")?.getAttribute("data-quality")).toBe(
        "eco",
      );
      expect(focusStage.container.querySelector('[data-quality="eco"]')).not.toBeNull();
      expect(focusStage.container.querySelector("[style]")).toBeNull();
      await runAxe(focusStage.container);
      focusStage.unmount();
    }

    // Verify L_4 Superellipse (Squircle) + Fresnel optical lens math:
    // neutral center reading zone (128,128,128,255) & symmetric pure-neutral bevel bend (B === 128)
    const width = 256;
    const height = 96;
    const rgba = computeNeutralLensMapRgba({
      width,
      height,
      cornerRadiusPx: 16,
      bezelPx: 16,
      yAspectGain: 1.6,
      superellipseExponent: 4,
    });
    const centerIdx = ((height >> 1) * width + (width >> 1)) * 4;
    expect(Array.from(rgba.slice(centerIdx, centerIdx + 4))).toEqual([128, 128, 128, 255]);

    const leftEdgeIdx = ((height >> 1) * width + 2) * 4;
    const rightEdgeIdx = ((height >> 1) * width + (width - 3)) * 4;
    expect(rgba[leftEdgeIdx]).toBeGreaterThan(128);
    expect(rgba[rightEdgeIdx]).toBeLessThan(128);
    expect(rgba[leftEdgeIdx + 2]).toBe(128);
    expect(rgba[rightEdgeIdx + 2]).toBe(128);

    const topEdgeIdx = (2 * width + (width >> 1)) * 4;
    const bottomEdgeIdx = ((height - 3) * width + (width >> 1)) * 4;
    expect(rgba[topEdgeIdx + 1]).toBeGreaterThan(128);
    expect(rgba[bottomEdgeIdx + 1]).toBeLessThan(128);
    expect(rgba[topEdgeIdx + 2]).toBe(128);
    expect(rgba[bottomEdgeIdx + 2]).toBe(128);
  });

  it("renders QckPrismControlPanel with 0 inline styles, 0 axe violations, and fires 2-zone RGB & sync callbacks", async () => {
    const onWriteTwoZoneRgb = vi.fn();
    const onApplyStaticRgb = vi.fn();
    const onChangeStreamingPolicy = vi.fn();
    const onToggleStreaming = vi.fn();

    const view = render(
      <WebGGStage theme="dark" accent="cyan">
        <QckPrismControlPanel
          locale="tr"
          rgbZones={[
            { r: 255, g: 82, b: 0 },
            { r: 0, g: 168, b: 255 },
          ]}
          streamingPolicy="smartBattery"
          streamingActive={false}
          onWriteTwoZoneRgb={onWriteTwoZoneRgb}
          onApplyStaticRgb={onApplyStaticRgb}
          onChangeStreamingPolicy={onChangeStreamingPolicy}
          onToggleStreaming={onToggleStreaming}
        />
      </WebGGStage>,
    );

    expect(view.container.querySelector("[style]")).toBeNull();
    expect(screen.getByText(/Wave 2 · 2-Zone RGB/i)).toBeTruthy();
    await runAxe(view.container);

    fireEvent.click(screen.getByRole("button", { name: /Camgöbeği \+ Mor/i }));
    expect(onWriteTwoZoneRgb).toHaveBeenCalledWith([
      { r: 34, g: 211, b: 238 },
      { r: 167, g: 139, b: 250 },
    ]);

    fireEvent.click(screen.getByRole("button", { name: /Bölge 1'i İki Tarafa Eşitle/i }));
    expect(onApplyStaticRgb).toHaveBeenCalledWith({ r: 255, g: 82, b: 0 });
  });

  it("hides unsupported LOD selector on Aerox 5 Wireless while preserving it on Aerox 3 Gen 2", () => {
    const a5 = render(
      <WebGGStage theme="dark" accent="cyan">
        <MouseControlPanel
          locale="tr"
          displayName="Aerox 5 Wireless"
          firmware={null}
          battery={null}
          firstWriteConfirmed={true}
          requiresFirstWriteConfirm={false}
          allowVariableStages={false}
          minDpi={100}
          maxDpi={18000}
          supportedWirelessRatesHz={[1000, 500, 250, 125]}
          supportedWiredRatesHz={[1000, 500, 250, 125]}
          dpiStages={DEFAULT_AEROX3_STAGES}
          activeDpiIndex={1}
          pollingWirelessHz={1000}
          pollingWiredHz={1000}
          rgbZones={DEFAULT_AEROX3_RGB}
          buttonSlots={DEFAULT_AEROX5_BUTTON_SLOTS}
          onConfirmFirstWrite={() => undefined}
          onWriteDpiStages={() => undefined}
          onWritePollingRate={() => undefined}
          onWriteRgbZones={() => undefined}
          onCommitFlash={() => undefined}
        />
      </WebGGStage>,
    );
    expect(screen.queryByLabelText(/Kalkış Mesafesi \(LOD\)/i)).toBeNull();
    a5.unmount();

    render(
      <WebGGStage theme="dark" accent="cyan">
        <MouseControlPanel
          locale="tr"
          displayName="Aerox 3 Wireless Gen 2"
          firmware="1.0.0"
          battery={null}
          firstWriteConfirmed={true}
          requiresFirstWriteConfirm={false}
          allowVariableStages={true}
          minDpi={100}
          maxDpi={26000}
          supportedWirelessRatesHz={[4000, 2000, 1000]}
          supportedWiredRatesHz={[1000, 500]}
          dpiStages={DEFAULT_AEROX3_STAGES}
          activeDpiIndex={1}
          pollingWirelessHz={4000}
          pollingWiredHz={1000}
          rgbZones={DEFAULT_AEROX3_RGB}
          buttonSlots={[]}
          onConfirmFirstWrite={() => undefined}
          onWriteDpiStages={() => undefined}
          onWritePollingRate={() => undefined}
          onWriteRgbZones={() => undefined}
          onCommitFlash={() => undefined}
        />
      </WebGGStage>,
    );
    expect(screen.getByLabelText(/Kalkış Mesafesi \(LOD\)/i)).toBeTruthy();
  });

  it("renders strict-CSP shadcn/ui + Base UI components with 0 [style], 0 injected <style>, and 0 axe violations in Dark & Light modes", async () => {
    const onSwitchChange = vi.fn();

    for (const theme of ["dark", "light"] as const) {
      const view = render(
        <WebGGStage theme={theme} accent="cyan">
          <Card>
            <CardHeader>
              <CardTitle>shadcn/ui Liquid Glass Foundation</CardTitle>
              <CardDescription>Zero inline style CSP verification</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                <Button variant="default">Default</Button>
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">Destructive</Button>
                <Button variant="glass">Glass</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="default">Default</Badge>
                <Badge variant="ok">OK</Badge>
                <Badge variant="warn">Warn</Badge>
                <Badge variant="local">Local</Badge>
                <Badge variant="danger">Danger</Badge>
                <Badge variant="outline">Outline</Badge>
              </div>
              <Separator />
              <div className="flex items-center gap-2">
                <Switch
                  aria-label="Hızlı Tetikleme Anahtarı"
                  defaultChecked={false}
                  onCheckedChange={onSwitchChange}
                />
                <span>Hızlı Tetikleme Anahtarı</span>
              </div>
              <Alert variant="warn">
                <AlertTitle>RAM Önizleme</AlertTitle>
                <AlertDescription>
                  Kalıcı Flash kaydı için kullanıcı onayı gerekir.
                </AlertDescription>
              </Alert>
              <Tabs defaultValue="cpi">
                <TabsList aria-label="Donanım Modülleri">
                  <TabsTrigger value="cpi">CPI</TabsTrigger>
                  <TabsTrigger value="rgb">RGB</TabsTrigger>
                </TabsList>
                <TabsContent value="cpi">CPI Panel İçeriği</TabsContent>
                <TabsContent value="rgb">RGB Panel İçeriği</TabsContent>
              </Tabs>
            </CardContent>
            <CardFooter>
              <Button variant="primary" size="sm">
                Hazır
              </Button>
            </CardFooter>
          </Card>
        </WebGGStage>,
      );

      expect(view.container.querySelector("[style]")).toBeNull();
      expect(document.head.querySelectorAll("style")).toHaveLength(0);
      await runAxe(view.container);

      const switchEl = screen.getByRole("switch", { name: /Hızlı Tetikleme Anahtarı/i });
      expect(switchEl.getAttribute("aria-checked")).toBe("false");
      fireEvent.click(switchEl);
      expect(switchEl.getAttribute("aria-checked")).toBe("true");
      expect(onSwitchChange).toHaveBeenCalled();

      fireEvent.click(screen.getByRole("tab", { name: "RGB" }));
      expect(screen.getByText("RGB Panel İçeriği")).toBeTruthy();

      expect(view.container.querySelector("[style]")).toBeNull();
      expect(document.head.querySelectorAll("style")).toHaveLength(0);
      view.unmount();
    }
  });

  it("renders DFUX cockpit components (InsetPillCard, StudioSlider, PollingWaveVisualizer, MouseSilhouetteStage, CockpitSidebar, LockedModulePreviewCard) with 0 [style] & 0 axe violations across Dark & Light", async () => {
    const onSelectNav = vi.fn();
    const onSelectDevice = vi.fn();
    const onSliderChange = vi.fn();
    const onBack = vi.fn();

    for (const theme of ["dark", "light"] as const) {
      const view = render(
        <WebGGStage theme={theme} accent="amber">
          <div className="dfux-cockpit-shell">
            <CockpitSidebar
              locale="tr"
              devices={[
                {
                  logicalId: "mouse-aerox5-wireless",
                  displayName: "Aerox 5 Wireless",
                  family: "mouse-aerox5-wireless",
                  batteryPercent: 70,
                  isCharging: false,
                  sleeping: false,
                },
              ]}
              focusedLogicalId="mouse-aerox5-wireless"
              activeNav="devices"
              onSelectNav={onSelectNav}
              onSelectDevice={onSelectDevice}
            />
            <div className="space-y-4">
              <div className="dfux-cockpit-3col">
                <InsetPillCard title="CPI Kontrolü" trailing={<Badge variant="ok">RAM</Badge>}>
                  <StudioSlider
                    id="dfux-test-cpi"
                    label="Aktif CPI"
                    min={100}
                    max={18000}
                    step={100}
                    unit="CPI"
                    showTicks={true}
                    value={1600}
                    onChange={onSliderChange}
                  />
                </InsetPillCard>
                <MouseSilhouetteStage
                  locale="tr"
                  displayName="Aerox 5 Wireless"
                  isAerox5={true}
                  rgbZones={DEFAULT_AEROX3_RGB}
                  activeDpiIndex={1}
                  dpiStages={DEFAULT_AEROX3_STAGES}
                  pollingHz={1000}
                  batteryPercent={70}
                  isCharging={false}
                  sleeping={false}
                  buttonCount={11}
                />
                <InsetPillCard title="Telemetri">
                  <PollingWaveVisualizer rateHz={1000} locale="tr" />
                </InsetPillCard>
              </div>
              <LockedModulePreviewCard locale="tr" moduleId="aimTools" onBackToDevices={onBack} />
            </div>
          </div>
        </WebGGStage>,
      );

      expect(view.container.querySelector("[style]")).toBeNull();
      expect(document.head.querySelectorAll("style")).toHaveLength(0);
      await runAxe(view.container);

      fireEvent.change(screen.getByLabelText("Aktif CPI"), { target: { value: "3200" } });
      expect(onSliderChange).toHaveBeenCalledWith(3200);

      fireEvent.click(screen.getByRole("button", { name: /Sonar/i }));
      expect(onSelectNav).toHaveBeenCalledWith("sonar");

      fireEvent.click(screen.getByRole("button", { name: /Bağlı Cihaz Stüdyosuna Dön/i }));
      expect(onBack).toHaveBeenCalled();

      view.unmount();
    }
  });
});
