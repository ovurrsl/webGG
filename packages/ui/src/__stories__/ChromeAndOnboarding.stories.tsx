import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  OnboardingHero,
  UnsupportedBrowserView,
  WebGGStage,
} from "../index.js";

const MOCK_DEVICES: readonly BentoDeviceCardItem[] = [
  {
    logicalId: "keyboard-apex-pro-gen3",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    family: "keyboard-apex-pro-gen3",
    activeMode: "wireless",
    availableModes: ["wired", "wireless"],
    batteryPercent: 72,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: true,
    firstWriteConfirmed: true,
  },
  {
    logicalId: "mouse-aerox3-gen2",
    displayName: "Aerox 3 Wireless Gen 2",
    family: "mouse-aerox3-gen2",
    activeMode: "wireless",
    availableModes: ["wireless", "wired"],
    batteryPercent: 14,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: false,
  },
  {
    logicalId: "headset-nova-pro",
    displayName: "Arctis Nova Pro Wireless (PC/PS)",
    family: "headset-nova-pro",
    activeMode: "baseStation",
    availableModes: ["baseStation"],
    batteryPercent: 75,
    isCharging: false,
    sleeping: true,
    queuedCount: 2,
    dirtyRam: false,
    firstWriteConfirmed: true,
  },
];

const meta: Meta = {
  title: "webGG/Chrome & Onboarding",
};
export default meta;

export const OnboardingDark: StoryObj = {
  render: () => (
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
        onConnectAsync={() => undefined}
        onConnectNovaSync={() => undefined}
      />
    </WebGGStage>
  ),
};

export const BentoOverviewLight: StoryObj = {
  render: () => (
    <WebGGStage theme="light" accent="cyan">
      <BentoOverviewGrid
        locale="tr"
        theme="light"
        accent="cyan"
        devices={MOCK_DEVICES}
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
    </WebGGStage>
  ),
};

export const UnsupportedChromiumGuard: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="crimson">
      <UnsupportedBrowserView locale="tr" onLocaleChange={() => undefined} />
    </WebGGStage>
  ),
};
