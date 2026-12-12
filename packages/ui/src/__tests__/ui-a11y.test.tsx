import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DEFAULT_AEROX5_BUTTON_SLOTS } from "@webgg/core";
import {
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  DEFAULT_ARENA9_RGB,
  DEFAULT_ARENA9_STATUS,
  type DecodedSchema19KeyState,
} from "@webgg/drivers";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApexAnalogAndOledPanel,
  Arena9ControlPanel,
  AuditDiffUndoDrawer,
  BentoOverviewGrid,
  Card,
  DeviceCategoryIcon,
  DeviceFocusLayout,
  DeviceProductImage,
  DualSensePreviewPanel,
  HeroSlider,
  HeroSwitch,
  LockedModulePreviewCard,
  MouseControlPanel,
  NovaProControlPanel,
  OnboardingHero,
  QckPrismControlPanel,
  Separator,
  SiblingCablePromptBanner,
  StreamingPolicyBar,
  TransportSwitchPill,
  UnsupportedBrowserView,
  Wave3StudioPreviewPanel,
  WebGGStage,
} from "../index.js";
import { Alert, Button, Chip, Tabs } from "../primitives/ui-kit.js";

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

describe("@webgg/ui React Aria WCAG AA accessibility & component compliance", () => {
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
            micVolume: 10,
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

  it("renders BentoOverviewGrid, TransportSwitchPill 1-click sibling pairing, Wave3StudioPreviewPanel, and Code 10 hint with 0 axe violations", async () => {
    const onPairSibling = vi.fn();
    const onOpenFocus = vi.fn();

    const deskDevices = [
      {
        ...SAMPLE_DEVICE,
        availableModes: ["wireless"] as const,
        ungrantedSiblingMode: "wired" as const,
      },
      {
        logicalId: "audio-arena-9",
        displayName: "Arena 9",
        family: "audio-arena-9" as const,
        vendor: "steelseries" as const,
        category: "speaker" as const,
        imagePath: "/assets/devices/arena-9.webp",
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
        <BentoOverviewGrid
          locale="tr"
          theme="dark"
          accent="amber"
          devices={deskDevices}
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
          displayName="Arena 9"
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

    expect(screen.getAllByText(/Arena 9/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/WAVE3_WRITE_LOCKED/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Code 10/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ USB-C/i }));
    expect(onPairSibling).toHaveBeenCalledWith("keyboard-apex-pro-gen3");

    fireEvent.click(screen.getByRole("button", { name: /\+ 2\.4 GHz/i }));
    expect(onPairSibling).toHaveBeenCalledWith("mouse-aerox3-gen2");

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
    expect(screen.getByText(/Code 10/i)).toBeTruthy();
    await runAxe(onboardingWithCode10.container);
  });

  it("enforces Wave 2.5 5-tab Apex Studio (Dual Actuation 8-key limit, SOCD, Keybindings, Per-Key RGB, OLED), 3-tab Mouse (X/Y, LOD, Left-Click Guard), 3-tab Arctis Nova Pro Wireless, StreamingPolicyBar, and ScenePresetsBar with 0 axe violations", async () => {
    const onApplyScenePreset = vi.fn();
    const onChangePolicy = vi.fn();
    const onToggleStream = vi.fn();
    const onReleaseHardware = vi.fn();
    const onWriteDpi = vi.fn();
    const onWriteButtonMap = vi.fn();
    const onRestoreNovaOled = vi.fn();
    const onSetNovaAutoOff = vi.fn();
    const onSetNovaBtStartup = vi.fn();
    const onSetNovaBtCall = vi.fn();
    const onSetNovaHomeScreen = vi.fn();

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
        <BentoOverviewGrid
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
            micVolume: 9,
            micLedBrightness: 5,
            gainMode: "high",
            lineOutMode: "stream",
            bluetoothStartup: true,
            bluetoothCallAutoMode: "attenuate12db",
            homeScreenType: "detailed",
          }}
          onSetAncMode={() => undefined}
          onSetSidetone={() => undefined}
          onChangeEqBands={() => undefined}
          onSetEqPreset={() => undefined}
          onSetGainMode={() => undefined}
          onSetAutoOffMinutes={onSetNovaAutoOff}
          onSetBluetoothStartup={onSetNovaBtStartup}
          onSetBluetoothCallAutoMode={onSetNovaBtCall}
          onSetHomeScreenType={onSetNovaHomeScreen}
          onRestoreBaseStationOled={onRestoreNovaOled}
        />
      </WebGGStage>,
    );

    // Scene Presets Bar (capsule variant in BentoOverviewGrid)
    const desktopPresetBtn = screen.getAllByRole("button", { name: /^Masaüstü$/i })[0];
    expect(desktopPresetBtn).toBeTruthy();
    if (desktopPresetBtn) fireEvent.click(desktopPresetBtn);
    expect(onApplyScenePreset).toHaveBeenCalledWith("productivity");
    const apexPresetBtn = screen.getAllByRole("button", { name: /Apex Legends/i })[0];
    expect(apexPresetBtn).toBeTruthy();
    if (apexPresetBtn) fireEvent.click(apexPresetBtn);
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

    // Apex 6-tab Studio: Aktivasyon (default) preserves Actuation slider + SOCD subview
    const apexTabs = screen.getByRole("tablist", { name: /Apex Pro Stüdyo Sekmeleri/i });
    expect(screen.getByRole("slider", { name: /Actuation Noktası/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /SOCD Çiftlerini Düzenle/i }));
    expect(screen.getByRole("button", { name: /SOCD Çifti Ekle/i })).toBeTruthy();

    // Çift Aktivasyon enforces 8/8 Dual Actuation limit on W (physicalIndex 25 >= 8)
    fireEvent.click(within(apexTabs).getByRole("tab", { name: /^Çift Aktivasyon$/i }));
    expect(screen.getByText(/8\/8 Çift Actuation Tuşu/i)).toBeTruthy();
    const dualToggle = screen.getByLabelText(
      /Seçili Tuşlarda 2'si 1 Arada Aktif/i,
    ) as HTMLInputElement;
    expect(dualToggle.disabled).toBe(true);

    // Tuş Atamaları (0x71 macro) + Per-Key RGB subview
    fireEvent.click(within(apexTabs).getByRole("tab", { name: /^Tuş Atamaları$/i }));
    expect(screen.getByText(/Makro Bölgesi Korumalı \(0x71\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Per-Key RGB$/i }));
    expect(screen.getByRole("button", { name: /Tactical WASD/i })).toBeTruthy();

    // Meta Atamaları + OLED ve Ayarlar tabs
    fireEvent.click(within(apexTabs).getByRole("tab", { name: /^Meta Atamaları$/i }));
    expect(screen.getByText(/META KATMANI AYARLARI/i)).toBeTruthy();
    fireEvent.click(within(apexTabs).getByRole("tab", { name: /^OLED ve Ayarlar$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Gelişmiş OLED Stüdyo Araçları/i }));
    expect(screen.getByRole("slider", { name: /Floyd-Steinberg Eşiği/i })).toBeTruthy();

    // Mouse Ayarlar Tab: Unlink X/Y + change LOD via radiogroup
    const mouseTabs = screen.getByRole("tablist", { name: /Fare Stüdyo Sekmeleri/i });
    fireEvent.click(screen.getByLabelText(/X \/ Y CPI Kilitle/i));
    expect(screen.getByLabelText(/Stage 1 X DPI/i)).toBeTruthy();
    expect(screen.getByLabelText(/Stage 1 Y DPI/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Yüksek \(2mm\)/i));
    expect(onWriteDpi).toHaveBeenCalled();

    // Mouse Button Mapping Modal: 11-slot mapper + Left Click Guard
    fireEvent.click(screen.getByRole("button", { name: /^Makro Düzenleyici$/i }));
    expect(screen.getByLabelText(/Button 9 \(Sniper\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Button 1 \(Left\)/i }));
    fireEvent.click(screen.getByRole("option", { name: /Sağ Tık/i }));
    expect(screen.getByText(/En az bir tuşta Sol Tık \(0x01\) zorunludur/i)).toBeTruthy();
    expect(onWriteButtonMap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Close$/i }));

    // Mouse Aydınlatma Tab
    fireEvent.click(within(mouseTabs).getByRole("tab", { name: /^Aydınlatma$/i }));
    expect(screen.getByRole("slider", { name: /Uyku Süresi \(dk\)/i })).toBeTruthy();

    // Nova Pro 2 Tabs: Ses (default) + Ayarlar
    const novaTabs = screen.getByRole("tablist", { name: /Arctis Nova Pro Wireless Sekmeleri/i });
    expect(screen.getByRole("slider", { name: /Şeffaflık Seviyesi \(1–10\)/i })).toBeTruthy();
    expect(screen.getByRole("slider", { name: /Ana Ses \(Main\)/i })).toBeTruthy();
    expect(screen.getByRole("slider", { name: /Aux/i })).toBeTruthy();
    await runAxe(view.container);

    fireEvent.click(within(novaTabs).getByRole("tab", { name: /^Ayarlar$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Kablosuz Modu/i }));
    expect(screen.getByRole("option", { name: /Menzil \(Geniş Kapsama\)/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: /Menzil \(Geniş Kapsama\)/i }));

    fireEvent.click(screen.getByRole("button", { name: /Otomatik Kapanma/i }));
    fireEvent.click(screen.getByRole("option", { name: "15 Dakika" }));
    expect(onSetNovaAutoOff).toHaveBeenCalledWith(15);

    fireEvent.click(screen.getByLabelText(/Çağrılar sırasında oyun sesini sessize al/i));
    expect(onSetNovaBtCall).toHaveBeenCalledWith("mute");

    fireEvent.click(screen.getByRole("button", { name: /Ana Ekran Görünümü \(0x89\)/i }));
    fireEvent.click(screen.getByRole("option", { name: "Sade" }));
    expect(onSetNovaHomeScreen).toHaveBeenCalledWith("simple");

    fireEvent.click(screen.getByRole("button", { name: /128×64 OLED Tuval/i }));
    fireEvent.click(screen.getByRole("button", { name: /Varsayılan OLED'e Dön/i }));
    expect(onRestoreNovaOled).toHaveBeenCalledTimes(1);

    await runAxe(view.container);
  });

  it("renders React Aria WebGGStage theme classes and official SteelSeries .webp product images with 0 axe violations across Dark + Light", async () => {
    for (const theme of ["dark", "light"] as const) {
      const stage = render(
        <WebGGStage theme={theme} accent="amber">
          <DeviceProductImage
            family="audio-nova-pro-wireless"
            imagePath="/assets/devices/arctis-nova-pro-wireless.webp"
            displayName="Arctis Nova Pro Wireless"
            category="headset"
          />
          <DeviceProductImage
            family="audio-arena-9"
            imagePath="/assets/devices/arena-9.webp"
            displayName="Arena 9"
            category="speaker"
          />
          <DeviceCategoryIcon category="controller" />
        </WebGGStage>,
      );

      const root = stage.container.firstElementChild;
      expect(root?.getAttribute("data-theme")).toBe(theme);
      expect(root?.classList.contains(theme)).toBe(true);
      expect(
        stage.container.querySelector("img[src='/assets/devices/arctis-nova-pro-wireless.webp']"),
      ).toBeTruthy();
      expect(stage.container.querySelector("img[src='/assets/devices/arena-9.webp']")).toBeTruthy();
      await runAxe(stage.container);
      stage.unmount();
    }
  });

  it("renders QckPrismControlPanel with 0 axe violations, and fires 2-zone RGB, brightness (0x0C), & sync callbacks", async () => {
    const onWriteTwoZoneRgb = vi.fn();
    const onApplyStaticRgb = vi.fn();
    const onSetBrightness = vi.fn();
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
          brightness={0xff}
          streamingPolicy="smartBattery"
          streamingActive={false}
          onWriteTwoZoneRgb={onWriteTwoZoneRgb}
          onApplyStaticRgb={onApplyStaticRgb}
          onSetBrightness={onSetBrightness}
          onChangeStreamingPolicy={onChangeStreamingPolicy}
          onToggleStreaming={onToggleStreaming}
        />
      </WebGGStage>,
    );

    expect(screen.getByText(/Wave 2 · 2-Zone RGB/i)).toBeTruthy();
    await runAxe(view.container);

    fireEvent.click(screen.getByRole("button", { name: /Camgöbeği \+ Mor/i }));
    expect(onWriteTwoZoneRgb).toHaveBeenCalledWith([
      { r: 34, g: 211, b: 238 },
      { r: 167, g: 139, b: 250 },
    ]);

    fireEvent.click(screen.getByRole("button", { name: "66%" }));
    expect(onSetBrightness).toHaveBeenCalledWith(0xaa);

    fireEvent.click(screen.getByRole("button", { name: /Bölge 1'i İki Tarafa Eşitle/i }));
    expect(onApplyStaticRgb).toHaveBeenCalledWith({ r: 255, g: 82, b: 0 });
  });

  it("renders Arena9ControlPanel across all 3 tabs with 0 axe WCAG AA violations", async () => {
    const onSetSurroundUpmix = vi.fn();
    const onSaveOnboard = vi.fn();
    const onWriteFourZoneRgb = vi.fn();

    const view = render(
      <WebGGStage theme="dark" accent="cyan">
        <Arena9ControlPanel
          locale="tr"
          status={DEFAULT_ARENA9_STATUS}
          rgbZones={DEFAULT_ARENA9_RGB}
          onChangeEqBands={() => undefined}
          onSetEqPreset={() => undefined}
          onSetSurroundUpmix={onSetSurroundUpmix}
          onChangeSurroundChannels={() => undefined}
          onWriteFourZoneRgb={onWriteFourZoneRgb}
          onSetLightingIdleTimeout={() => undefined}
          onSetOledBrightness={() => undefined}
          onSetOledDimTimeout={() => undefined}
          onSaveOnboard={onSaveOnboard}
        />
      </WebGGStage>,
    );

    expect(screen.getByText(/WebHID Connected • 5\.1 USB/i)).toBeTruthy();
    await runAxe(view.container);

    fireEvent.click(screen.getByRole("switch", { name: /Surround Upmix/i }));
    expect(onSetSurroundUpmix).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("tab", { name: /^Aydınlatma$/i }));
    await runAxe(view.container);
    fireEvent.click(screen.getByRole("button", { name: /Aydınlatma Efekti/i }));
    fireEvent.click(screen.getByRole("option", { name: /Turuncu \+ Mor/i }));
    expect(onWriteFourZoneRgb).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^Kaydet$/i }));
    expect(onSaveOnboard).toHaveBeenCalledTimes(1);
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

  it("renders React Aria + Tailwind v4 core components (Button, Card, Chip, HeroSwitch, HeroSlider, Tabs, Alert, LockedModulePreviewCard) with 0 axe violations in Dark & Light modes", async () => {
    const onSwitchChange = vi.fn();
    const onSliderChange = vi.fn();
    const onBack = vi.fn();

    for (const theme of ["dark", "light"] as const) {
      const view = render(
        <WebGGStage theme={theme} accent="cyan">
          <Card>
            <Card.Header>
              <Card.Title>
                <span>React Aria + Tailwind v4 Bileşen Testi</span>
                <Chip variant="soft" color="success">
                  Aktif
                </Chip>
              </Card.Title>
              <Card.Description>
                React Aria + Tailwind v4 tam uyumluluk doğrulaması
              </Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <Separator />
              <HeroSwitch
                label="Hızlı Tetikleme Anahtarı"
                checked={false}
                onChange={onSwitchChange}
              />
              <HeroSlider
                label="Aktif CPI"
                min={100}
                max={18000}
                step={100}
                displayValue="1600 CPI"
                value={1600}
                onChange={onSliderChange}
              />
              <Alert status="accent">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>RAM Önizleme</Alert.Title>
                  <Alert.Description>
                    Kalıcı Flash kaydı için kullanıcı onayı gerekir.
                  </Alert.Description>
                </Alert.Content>
              </Alert>
              <Tabs defaultSelectedKey="cpi" variant="secondary">
                <Tabs.ListContainer>
                  <Tabs.List aria-label="Donanım Modülleri">
                    <Tabs.Tab id="cpi">
                      CPI
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="rgb">
                      RGB
                      <Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel id="cpi">CPI Panel İçeriği</Tabs.Panel>
                <Tabs.Panel id="rgb">RGB Panel İçeriği</Tabs.Panel>
              </Tabs>
              <LockedModulePreviewCard locale="tr" moduleId="aimTools" onBackToDevices={onBack} />
            </Card.Content>
            <Card.Footer>
              <Button variant="primary" size="sm">
                Hazır
              </Button>
            </Card.Footer>
          </Card>
        </WebGGStage>,
      );

      await runAxe(view.container);

      const switchEl = screen.getByLabelText(/Hızlı Tetikleme Anahtarı/i);
      fireEvent.click(switchEl);
      expect(onSwitchChange).toHaveBeenCalledWith(true);

      fireEvent.click(screen.getByRole("tab", { name: "RGB" }));
      expect(screen.getByText("RGB Panel İçeriği")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /Oyunları Değiştir/i }));
      fireEvent.click(screen.getByRole("button", { name: /Donanımlara Dön/i }));
      expect(onBack).toHaveBeenCalled();

      view.unmount();
    }
  });

  it("renders v3 Cam DualSensePreviewPanel 4 tabs (sticks, triggers, mapping, system) and Apex Switch Depth with 0 axe violations", async () => {
    const onBack = vi.fn();
    const view = render(
      <WebGGStage theme="dark" accent="violet">
        <DualSensePreviewPanel locale="tr" onBackToDevices={onBack} />
      </WebGGStage>,
    );
    await runAxe(view.container);

    expect(screen.getByText(/Yakında · Tasarım Önizlemesi/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Tetikler/i }));
    expect(screen.getByText(/Tetik Hareketi & Durdurucular/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Eşleme/i }));
    expect(screen.getAllByText(/Arka Paddle/i).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("tab", { name: /Sistem/i }));
    expect(screen.getByText(/Onboard Profiller/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Donanımlara Dön/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
    view.unmount();

    const apexView = render(
      <WebGGStage theme="dark" accent="violet">
        <ApexAnalogAndOledPanel
          locale="tr"
          activeSlot={2}
          profileName="Default"
          selectedKeyIds={["W", "A", "S", "D"]}
          keyStates={SAMPLE_KEYS}
          currentActuationTenthsMm={9}
          currentRtEnabled={true}
          currentRtTenthsMm={3}
          currentProtectionEnabled={true}
          rapidTapEnabled={false}
          oledBitmap640={new Uint8Array(640)}
          onSelectKeys={vi.fn()}
          onChangeSlot={vi.fn()}
          onChangeActuation={vi.fn()}
          onChangeRapidTrigger={vi.fn()}
          onChangeProtection={vi.fn()}
          onToggleRapidTap={vi.fn()}
          onOledChange={vi.fn()}
        />
      </WebGGStage>,
    );
    expect(screen.getByText(/Switch Basma Derinliği Önizlemesi/i)).toBeTruthy();
    expect(screen.getByRole("slider", { name: /Basışı Dene/i })).toBeTruthy();
    apexView.unmount();
  });

  it("renders NovaProControlPanel Donanıma Kaydet (0x09) and narrows SiblingCablePromptBanner USB Hub Code 10 hint to wired sibling prompts", () => {
    const onSaveOnboard = vi.fn();
    render(
      <WebGGStage theme="dark" accent="violet">
        <SiblingCablePromptBanner
          locale="tr"
          deviceName="Apex Pro TKL Wireless Gen 3 (ISO UK)"
          siblingMode="wireless"
          siblingPid={0x1644}
          onAuthorize={vi.fn()}
          onDismiss={vi.fn()}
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
            sidetoneLevel: 2,
            wheelVolumeByte: 44,
            eqPreset: 0,
            eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            autoOffMinutes: 15,
            micVolume: 7,
            micLedBrightness: 4,
            gainMode: "high",
          }}
          onSetAncMode={vi.fn()}
          onSetSidetone={vi.fn()}
          onChangeEqBands={vi.fn()}
          onSetEqPreset={vi.fn()}
          onSetGainMode={vi.fn()}
          onSaveOnboard={onSaveOnboard}
        />
      </WebGGStage>,
    );

    expect(screen.getByText(/2\.4 GHz Kablosuz Mod İzni Gerekebilir/i)).toBeTruthy();
    expect(screen.queryByText(/Aşırı yüklü bir USB 2\.0 hub/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Kaydet$/i }));
    expect(onSaveOnboard).toHaveBeenCalledTimes(1);

    cleanup();
    render(
      <WebGGStage theme="dark" accent="violet">
        <SiblingCablePromptBanner
          locale="tr"
          deviceName="Aerox 3 Wireless Gen 2"
          siblingMode="wired"
          siblingPid={0x1892}
          onAuthorize={vi.fn()}
          onDismiss={vi.fn()}
        />
      </WebGGStage>,
    );
    expect(screen.getByText(/Aşırı yüklü bir USB 2\.0 hub/i)).toBeTruthy();
  });

  it("enforces Apple WWDC25 Liquid Glass v3.0 architecture (ToolbarSpacer 3-shape group, isolated Back, morphing Search, anchored Popovers, bipolar SliderTicks)", async () => {
    const onApplyScenePreset = vi.fn();
    const onOpenFocus = vi.fn();
    const onOpenAudit = vi.fn();
    const onToggleTheme = vi.fn();
    const onBack = vi.fn();

    // 1. Home Overview: 3-shape trailing toolbar, morphing circular search, anchored Profile & Config popovers, matte cards
    const homeView = render(
      <WebGGStage theme="dark" accent="violet">
        <BentoOverviewGrid
          locale="tr"
          theme="dark"
          accent="violet"
          devices={[SAMPLE_DEVICE]}
          activeScenePreset="productivity"
          onApplyScenePreset={onApplyScenePreset}
          onLocaleChange={vi.fn()}
          onThemeChange={onToggleTheme}
          onAccentChange={vi.fn()}
          onConnectPrimary={vi.fn()}
          onScanGranted={vi.fn()}
          onSelectTransportMode={vi.fn()}
          onOpenFocus={onOpenFocus}
          onOpenDrawer={onOpenAudit}
          onFlushQueue={vi.fn()}
        />
      </WebGGStage>,
    );

    // Rule 1: 3 separated floating Liquid Glass shapes on trailing toolbar (Search Circle | [Bell | Help] | [Status | Profile])
    const morphSearch = homeView.container.querySelector('[data-morph-search="true"]');
    const iconGroup = homeView.container.querySelector('[data-toolbar-group="icons"]');
    const identityGroup = homeView.container.querySelector('[data-toolbar-group="identity"]');
    expect(morphSearch).toBeTruthy();
    expect(iconGroup).toBeTruthy();
    expect(identityGroup).toBeTruthy();
    expect(iconGroup?.textContent?.trim()).toBe("");
    // Home screen has NO isolated circular Back button
    expect(homeView.container.querySelector('[data-isolated-back="true"]')).toBeNull();

    // Rule 2a: Morphing circular Search expands horizontally on click and collapses on Escape
    expect(morphSearch?.getAttribute("data-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /Cihaz veya ayar ara/i }));
    expect(morphSearch?.getAttribute("data-expanded")).toBe("true");
    const searchInput = screen.getByRole("searchbox", { name: /Cihaz veya ayar ara/i });
    fireEvent.change(searchInput, { target: { value: "Apex" } });
    expect((searchInput as HTMLInputElement).value).toBe("Apex");
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(morphSearch?.getAttribute("data-expanded")).toBe("false");

    // Rule 2b: Anchored .regular Liquid Glass Profile & Utilities Popover opens and triggers actions
    fireEvent.click(screen.getByRole("button", { name: /Profil ve Hızlı Araçlar/i }));
    expect(screen.getByRole("button", { name: /Audit · Yedek · Diff/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Audit · Yedek · Diff/i }));
    expect(onOpenAudit).toHaveBeenCalledTimes(1);

    // Rule 2c: Card "Yapılandırma: Default" anchored .regular Liquid Glass Popover
    const configBtn = screen.getAllByRole("button", { name: /Yapılandırma:/i })[0];
    expect(configBtn).toBeTruthy();
    if (configBtn) fireEvent.click(configBtn);
    fireEvent.click(screen.getByRole("button", { name: /Stüdyoda Düzenle/i }));
    expect(onOpenFocus).toHaveBeenCalledWith(SAMPLE_DEVICE.logicalId);

    await runAxe(homeView.container);
    homeView.unmount();

    // 2. Detail Screen + Bipolar SliderTicks: Isolated 1:1 circular Back button + neutralValue center-origin slider
    const detailView = render(
      <WebGGStage theme="light" accent="cyan">
        <DeviceFocusLayout
          locale="tr"
          theme="light"
          accent="cyan"
          device={SAMPLE_DEVICE}
          dirtyRam={true}
          activeSlot={2}
          canUndo={true}
          onLocaleChange={vi.fn()}
          onThemeChange={vi.fn()}
          onAccentChange={vi.fn()}
          onBackToBento={onBack}
          onSelectTransportMode={vi.fn()}
          onOpenDrawer={vi.fn()}
          onUndo={vi.fn()}
          onRevertRam={vi.fn()}
          onCommitFlash={vi.fn()}
          onFlushQueue={vi.fn()}
        >
          <HeroSlider
            label="Bas"
            value={-3}
            min={-12}
            max={12}
            step={0.5}
            displayValue="-3.0 dB"
            ticks={13}
            neutralValue={0}
            neutralLabel="0 dB"
            minLabel="-12 dB"
            maxLabel="+12 dB"
            onChange={vi.fn()}
          />
        </DeviceFocusLayout>
      </WebGGStage>,
    );

    // Rule 1: Isolated circular Back button strictly outside the brand/title pill
    const isolatedBack = detailView.container.querySelector('[data-isolated-back="true"]');
    expect(isolatedBack).toBeTruthy();
    if (isolatedBack) {
      fireEvent.click(isolatedBack);
    }
    expect(onBack).toHaveBeenCalledTimes(1);

    // Rule 3: Bipolar neutralValue fill + fine SliderTicks
    expect(detailView.container.querySelector('[data-bipolar="true"]')).toBeTruthy();
    expect(detailView.container.querySelector('[data-slider-neutral-anchor="true"]')).toBeTruthy();
    expect(detailView.container.querySelectorAll(".slider__tick").length).toBeGreaterThanOrEqual(
      11,
    );

    await runAxe(detailView.container);
    detailView.unmount();
  });
});
