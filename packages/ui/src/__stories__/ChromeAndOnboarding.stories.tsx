import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  DeskStageOverview,
  OnboardingHero,
  type ScenePresetId,
  SiblingCablePromptBanner,
  type StudioQualityTier,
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
  {
    logicalId: "audio-arena-9",
    displayName: "SteelSeries Arena 9",
    family: "audio-arena-9",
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
    displayName: "SteelSeries QcK Prism Cloth XL",
    family: "mousemat-qck-prism",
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
  render: () => (
    <WebGGStage theme="light" accent="cyan">
      <BentoOverviewGrid
        locale="tr"
        theme="light"
        accent="cyan"
        devices={MOCK_DEVICES}
        pendingSiblingPrompt={{
          displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
          siblingMode: "wired",
          siblingPid: 0x1646,
        }}
        onAuthorizeSibling={() => undefined}
        onDismissSibling={() => undefined}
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

export const DeskStage3DDark: StoryObj = {
  render: () => {
    const [overviewMode, setOverviewMode] = useState<"desk" | "bento">("desk");
    const [quality, setQuality] = useState<StudioQualityTier>("balanced");
    const [scenePreset, setScenePreset] = useState<ScenePresetId | null>("fps");

    return (
      <WebGGStage theme="dark" accent="amber">
        <DeskStageOverview
          locale="tr"
          theme="dark"
          accent="amber"
          devices={MOCK_DEVICES.map((d) =>
            d.logicalId === "keyboard-apex-pro-gen3"
              ? { ...d, availableModes: ["wireless"], ungrantedSiblingMode: "wired" }
              : d,
          )}
          overviewMode={overviewMode}
          quality={quality}
          activeScenePreset={scenePreset}
          streamingPolicy="smartBattery"
          onOverviewModeChange={setOverviewMode}
          onQualityChange={setQuality}
          onApplyScenePreset={setScenePreset}
          onStreamingPolicyChange={() => undefined}
          onLocaleChange={() => undefined}
          onThemeChange={() => undefined}
          onAccentChange={() => undefined}
          onConnectPrimary={() => undefined}
          onScanGranted={() => undefined}
          onSelectTransportMode={() => undefined}
          onPairSibling={() => undefined}
          onOpenFocus={() => undefined}
          onOpenDrawer={() => undefined}
          onFlushQueue={() => undefined}
        />
      </WebGGStage>
    );
  },
};

export const UnsupportedChromiumGuard: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="crimson">
      <UnsupportedBrowserView locale="tr" onLocaleChange={() => undefined} />
    </WebGGStage>
  ),
};
