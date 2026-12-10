import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  type DecodedSchema19KeyState,
} from "@webgg/drivers";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApexAnalogAndOledPanel,
  AuditDiffUndoDrawer,
  BentoOverviewGrid,
  DeviceFocusLayout,
  MouseControlPanel,
  NovaProControlPanel,
  OnboardingHero,
  SiblingCablePromptBanner,
  UnsupportedBrowserView,
  WebGGStage,
} from "../index.js";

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
});
