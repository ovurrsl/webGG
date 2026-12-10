export {
  AuditDiffUndoDrawer,
  type BentoDeviceCardItem,
  BentoOverviewGrid,
  DeskStageOverview,
  type DeskStageOverviewProps,
  DeviceFocusLayout,
  OnboardingHero,
  type PendingSiblingBannerPayload,
  type ScenePresetId,
  ScenePresetsBar,
  type ScenePresetsBarProps,
  SiblingCablePromptBanner,
  type SiblingCablePromptBannerProps,
  UnsupportedBrowserView,
} from "./chrome/ChromeViews.js";
export {
  Alert,
  AlertDescription,
  type AlertProps,
  AlertTitle,
  alertVariants,
} from "./components/ui/alert.js";
export { Badge, type BadgeProps, badgeVariants } from "./components/ui/badge.js";
export { Button, type ButtonProps, buttonVariants } from "./components/ui/button.js";
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/ui/card.js";
export {
  type CockpitDeviceSummary,
  type CockpitNavSection,
  CockpitSidebar,
  type CockpitSidebarProps,
  DeviceHeroThumb,
  InsetPillCard,
  type InsetPillCardProps,
  LockedModulePreviewCard,
  MouseSilhouetteStage,
  type MouseSilhouetteStageProps,
  PollingWaveVisualizer,
  StudioSlider,
  type StudioSliderProps,
} from "./components/ui/dfux-primitives.js";
export { Separator, type SeparatorProps } from "./components/ui/separator.js";
export { Switch, type SwitchProps } from "./components/ui/switch.js";
export {
  Tabs,
  TabsContent,
  type TabsContentProps,
  TabsList,
  type TabsListProps,
  type TabsProps,
  TabsTrigger,
  type TabsTriggerProps,
} from "./components/ui/tabs.js";
export {
  ApexAnalogAndOledPanel,
  type ApexAnalogAndOledPanelProps,
  type ApexStudioTabId,
} from "./hardware/ApexAnalogAndOledPanel.js";
export {
  ApexKeybindingsTab,
  ApexPerKeyRgbTab,
} from "./hardware/ApexBindingsAndRgbPanels.js";
export {
  APEX_DUAL_ACTUATION_MAX_KEYS,
  APEX_RAPID_TAP_MAX_PAIRS,
  ApexDualActuationSection,
  ApexRapidTapProtectionTab,
  type DualActuationUpdate,
  type RapidTapPair,
} from "./hardware/ApexDualAndSocdPanels.js";
export { ApexOledTab } from "./hardware/ApexOledTab.js";
export { IsoUkKeyboardMap, type IsoUkKeyboardMapProps } from "./hardware/IsoUkKeyboardMap.js";
export {
  MouseButtonsTab,
  MouseRgbAndPowerTab,
} from "./hardware/MouseButtonsAndPowerTabs.js";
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
  OledImageDitherUploader,
  type OledImageDitherUploaderProps,
} from "./hardware/OledImageDitherUploader.js";
export {
  QckPrismControlPanel,
  type QckPrismControlPanelProps,
} from "./hardware/QckPrismControlPanel.js";
export {
  Wave3StudioPreviewPanel,
  type Wave3StudioPreviewPanelProps,
} from "./hardware/Wave3StudioPreviewPanel.js";
export { cn } from "./lib/utils.js";
export {
  GlassCard,
  NativeConfirmDialog,
  type NativeConfirmDialogProps,
  RamDirtyBanner,
  type RamDirtyBannerProps,
  StatusPill,
  type StatusTone,
  StreamingPolicyBar,
  type StreamingPolicyBarProps,
  StudioTabBar,
  type StudioTabBarProps,
  type StudioTabItem,
  ThemeAndLocaleToolbar,
  TransportSwitchPill,
  type TransportSwitchPillProps,
  type WebGGAccent,
  type WebGGMotionProfile,
  WebGGStage,
  type WebGGStageProps,
  type WebGGThemeMode,
  type WebGGTypographyMode,
} from "./primitives/Primitives.js";
export {
  type ApexStudioState,
  buildHardwareStudioSummary,
  type CameraPresetPose,
  DEFAULT_OLED_BG_RGBA,
  DEFAULT_OLED_FG_RGBA,
  getCameraPresetPose,
  HardwareStudio3DCanvas,
  type HardwareStudio3DCanvasProps,
  HardwareStudioEngine,
  type HardwareStudioSummary,
  isSafeLocalGlbUrl,
  loadLocalGlbOverride,
  type MouseStudioState,
  type NovaProStudioState,
  probeWebGL2Support,
  type QckPrismStudioState,
  type StudioCameraPreset,
  type StudioDeskDeviceItem,
  StudioOrbitController,
  type StudioOrbitOptions,
  type StudioOrbitState,
  type StudioQualityTier,
  type StudioViewMode,
  unpackNovaProOled128x64ToRgba,
  unpackOledBitmapToRgba,
} from "./studio3d/index.js";
