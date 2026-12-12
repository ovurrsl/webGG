export {
  AuditDiffUndoDrawer,
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  type CockpitNavSection,
  DeviceFocusLayout,
  LockedModulePreviewCard,
  OnboardingHero,
  type PendingSiblingBannerPayload,
  type ScenePresetId,
  ScenePresetsBar,
  type ScenePresetsBarProps,
  SiblingCablePromptBanner,
  type SiblingCablePromptBannerProps,
  type StudioSlotProps,
  UnsupportedBrowserView,
  WebHidPairingView,
} from "./chrome/ChromeViews.js";
export {
  type SettingsSectionId,
  SettingsWorkspace,
  type SettingsWorkspaceProps,
} from "./chrome/SettingsWorkspace.js";
export {
  ApexAnalogAndOledPanel,
  type ApexAnalogAndOledPanelProps,
  type ApexStudioTabId,
} from "./hardware/ApexAnalogAndOledPanel.js";
export type { DualActuationUpdate, RapidTapPair } from "./hardware/ApexDualAndSocdPanels.js";
export {
  Arena9ControlPanel,
  type Arena9ControlPanelProps,
  type Arena9StudioTabId,
} from "./hardware/Arena9ControlPanel.js";
export {
  DualSenseControlPanel,
  type DualSenseControlPanelProps,
  type DualSenseStudioTabId,
} from "./hardware/DualSenseControlPanel.js";
export {
  type DualSenseOverlayBackground,
  DualSenseOverlayView,
  type DualSenseOverlayViewProps,
} from "./hardware/DualSenseOverlayView.js";
export {
  MouseControlPanel,
  type MouseControlPanelProps,
  type MouseStudioTabId,
} from "./hardware/MouseControlPanel.js";
export {
  NovaProControlPanel,
  type NovaProControlPanelProps,
  type NovaStudioTabId,
} from "./hardware/NovaProControlPanel.js";
export {
  QckPrismControlPanel,
  type QckPrismControlPanelProps,
} from "./hardware/QckPrismControlPanel.js";
export {
  SenseiRivalProControlPanel,
  type SenseiRivalProControlPanelProps,
  type SenseiRivalStudioTabId,
} from "./hardware/SenseiRivalProControlPanel.js";
export {
  AngleProtractorWidget,
  type AngleProtractorWidgetProps,
  BottomActionCapsule,
  type BottomActionCapsuleProps,
  GlassBandHeader,
  ParametricEqChart,
  type ParametricEqChartProps,
  RotaryBrightnessDial,
  type RotaryBrightnessDialProps,
  SecondaryContextCapsule,
  type SecondaryContextCapsuleProps,
  SpatialHardwareStage,
  type SpatialHardwareStageProps,
  SpatialLeaderOverlay,
  type SpatialLeaderOverlayProps,
  type SpatialLeaderVariant,
  StatusPill,
  TopDoubleRowCapsule,
  type TopDoubleRowCapsuleProps,
  type WebGGAccent,
  WebGGStage,
  type WebGGThemeMode,
} from "./primitives/Primitives.js";
export { Alert, Button, Card } from "./primitives/ui-kit.js";
export type { AimConnectedMouse } from "./studios/AimAndSensorStudioView.js";
export { buildDefaultDeskPlacements } from "./studios/prism-desk-defaults.js";
export type { SonarConnectedAudioDevice } from "./studios/SonarStudioView.js";
