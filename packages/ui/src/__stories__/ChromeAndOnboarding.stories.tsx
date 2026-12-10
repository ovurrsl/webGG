import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  OnboardingHero,
  type ScenePresetId,
  SiblingCablePromptBanner,
  UnsupportedBrowserView,
  WebGGStage,
} from "../index.js";

const MOCK_DEVICES: readonly BentoDeviceCardItem[] = [
  {
    logicalId: "keyboard-apex-pro-gen3",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    family: "keyboard-apex-pro-gen3",
    category: "keyboard",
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
    category: "mouse",
    activeMode: "wired",
    availableModes: ["wired", "wireless"],
    batteryPercent: 45,
    isCharging: true,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
    requiresFirstWriteConfirm: false,
  },
  {
    logicalId: "mouse-aerox5-wireless",
    displayName: "Aerox 5 Wireless",
    family: "mouse-aerox5-wireless",
    category: "mouse",
    activeMode: "wireless",
    availableModes: ["wireless", "wired"],
    batteryPercent: 14,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: false,
    requiresFirstWriteConfirm: true,
  },
  {
    logicalId: "headset-nova-pro",
    displayName: "Arctis Nova Pro Wireless",
    family: "headset-nova-pro",
    category: "headset",
    activeMode: "baseStation",
    availableModes: ["baseStation"],
    batteryPercent: 75,
    isCharging: false,
    sleeping: true,
    queuedCount: 2,
    dirtyRam: false,
    firstWriteConfirmed: true,
  },
  {
    logicalId: "audio-arena-9",
    displayName: "Arena 9",
    family: "audio-arena-9",
    category: "speaker",
    activeMode: "baseStation",
    availableModes: ["baseStation"],
    batteryPercent: null,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
    isWave3ReadOnly: true,
  },
  {
    logicalId: "mousemat-qck-prism",
    displayName: "QcK Prism Cloth XL",
    family: "mousemat-qck-prism",
    category: "mousepad",
    activeMode: "wired",
    availableModes: ["wired"],
    batteryPercent: null,
    isCharging: false,
    sleeping: false,
    queuedCount: 0,
    dirtyRam: false,
    firstWriteConfirmed: true,
    isWave3ReadOnly: true,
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
  render: () => {
    const [scenePreset, setScenePreset] = useState<ScenePresetId | null>("fps");
    return (
      <WebGGStage theme="light" accent="cyan">
        <BentoOverviewGrid
          locale="tr"
          theme="light"
          accent="cyan"
          devices={MOCK_DEVICES}
          activeScenePreset={scenePreset}
          streamingPolicy="smartBattery"
          pendingSiblingPrompt={{
            displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
            siblingMode: "wired",
            siblingPid: 0x1646,
          }}
          onAuthorizeSibling={() => undefined}
          onDismissSibling={() => undefined}
          onApplyScenePreset={setScenePreset}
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
      </WebGGStage>
    );
  },
};

export const SiblingCablePromptDark: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="amber">
      <SiblingCablePromptBanner
        locale="tr"
        deviceName="Aerox 3 Wireless Gen 2"
        siblingMode="wired"
        siblingPid={0x1892}
        onAuthorize={() => undefined}
        onDismiss={() => undefined}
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
