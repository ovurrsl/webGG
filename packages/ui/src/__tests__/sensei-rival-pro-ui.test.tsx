import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  resolveSenseiRivalIdentity,
} from "@webgg/core";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeMatchedDpi,
  SenseiRivalProControlPanel,
  transformTrackingDelta,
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

describe("@webgg/ui SenseiRivalProControlPanel & 8K Pro Labs WCAG AA + functional compliance", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
  });

  it("passes axe-core across all 5 tabs in Dark + Light themes and TR + EN locales, and dispatches 65K DPI, SuperSync, 4-Key Chord, Dual Battery & Pro Labs", async () => {
    const onWriteDpi = vi.fn();
    const onWritePerf = vi.fn();
    const onSuperSync = vi.fn();
    const onWriteButtons = vi.fn();
    const onCommitFlash = vi.fn();

    for (const theme of ["dark", "light"] as const) {
      const locale = theme === "dark" ? "tr" : "en";
      const view = render(
        <WebGGStage theme={theme} accent="amber">
          <SenseiRivalProControlPanel
            locale={locale}
            family="mouse-sensei-pro"
            identity={resolveSenseiRivalIdentity(0, 0)}
            endpointFirmware="2.15.1"
            mouseFirmware="2.16.0"
            endpointSerial="SS-BASE-01"
            mouseSerial="SS-MS-01"
            supportsChargerBattery={true}
            battery={{
              connectionState: "connected",
              percent: 93,
              isCharging: false,
              rawStatus: 93,
              dockBatteryBars: 3,
              chargerBatteryPercent: 100,
            }}
            dpiStages={[
              ...DEFAULT_SENSEI_RIVAL_DPI_STAGES.slice(0, 4),
              { x: 55000, y: 55000, lodTenthsMm: 8, ladTenthsMm: 14 },
            ]}
            activeDpiIndex={4}
            perfProfiles={DEFAULT_SENSEI_RIVAL_PERF_PROFILES}
            activePerfIndex={3}
            buttonSlots={DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS}
            motionSyncEnabled={true}
            lanModeEnabled={false}
            maxPerformanceEnabled={true}
            clickResponseMs={2}
            scrollJump={{ enabled: true, delayMs: 500 }}
            highEfficiency={{ batteryThresholdPercent: 10, rateCode: 6 }}
            sleepMinutes={5}
            ledIndicatorMode={0}
            smartMenuDpiEnabled={true}
            smartMenuDpiValue={1200}
            onWriteDpiAndLodStages={onWriteDpi}
            onWritePerformanceProfiles={onWritePerf}
            onApplySuperSyncPreset={onSuperSync}
            onWriteButtonMap={onWriteButtons}
            onWriteMotionSync={() => undefined}
            onWriteLanMode={() => undefined}
            onWriteMaxPerformance={() => undefined}
            onWriteClickResponseMs={() => undefined}
            onWriteScrollJump={() => undefined}
            onWriteHighEfficiency={() => undefined}
            onWriteSleepTimerMinutes={() => undefined}
            onWriteLedIndicatorMode={() => undefined}
            onCommitFlash={onCommitFlash}
          />
        </WebGGStage>,
      );

      // Tab 1: Sensitivity + Overdrive badge
      expect(screen.getAllByText(/OVERDRIVE/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/9K UWB OVERPOLLING/i)).toBeTruthy();
      await runAxe(view.container);

      // Tab 2: 8K UWB & SuperSync
      fireEvent.click(screen.getByRole("tab", { name: /8K UWB/i }));
      await runAxe(view.container);
      const superSyncButtons = screen.getAllByRole("button", { name: /SuperSync/i });
      const firstSuperSync = superSyncButtons[0];
      if (firstSuperSync) fireEvent.click(firstSuperSync);
      expect(onSuperSync).toHaveBeenCalledWith("esports-8k");

      // Tab 3: Buttons & 4-Key Chord
      fireEvent.click(screen.getByRole("tab", { name: /4-Tuş|4-Key/i }));
      await runAxe(view.container);
      fireEvent.click(screen.getByRole("button", { name: /0x2A/i }));
      expect(onWriteButtons).toHaveBeenCalled();

      // Tab 4: Dual Battery, Power & Base LED
      fireEvent.click(screen.getByRole("tab", { name: /Çift Pil|Dual Battery/i }));
      expect(screen.getAllByText(/%100/).length).toBeGreaterThan(0);
      await runAxe(view.container);

      // Tab 5: 8K Pro Labs
      fireEvent.click(screen.getByRole("tab", { name: /8K Pro/i }));
      await runAxe(view.container);
      fireEvent.click(screen.getByRole("button", { name: /0x34/i }));
      expect(onWriteDpi).toHaveBeenCalled();

      view.unmount();
    }
  });

  it("computes 1-CPI matched resolution and transforms angle-snapped/rotated deltas accurately", () => {
    // 10079 counts for 360° over target 32cm => 800 CPI
    expect(computeMatchedDpi(800, 10079, 32, 32)).toBe(800);
    // Wanting 360° in 16cm (half distance) for 10079 counts => 1600 CPI
    expect(computeMatchedDpi(800, 10079, 16, 32)).toBe(1600);

    // Angle snapping snaps shallow Y drift to pure horizontal line
    const snapped = transformTrackingDelta(20, 0.5, {
      rotationDeg: 0,
      angleSnappingLevel: 5,
      accelLevel: 0,
    });
    expect(snapped.y).toBe(0);
    expect(snapped.x).toBeCloseTo(20, 4);
  });
});
