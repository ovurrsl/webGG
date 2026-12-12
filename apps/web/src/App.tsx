import {
  DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS,
  DEFAULT_SENSEI_RIVAL_DPI_STAGES,
  DEFAULT_SENSEI_RIVAL_PERF_PROFILES,
  resolveSenseiRivalIdentity,
} from "@webgg/core";
import { DEFAULT_SENSEI_RIVAL_SETTINGS, ISO_UK_TKL_88_KEYS } from "@webgg/drivers";
import { DUALSENSE_EDGE_PRODUCT_ID, isWebHidSupported } from "@webgg/transport";
import {
  Alert,
  AuditDiffUndoDrawer,
  BentoOverviewGrid,
  Button,
  Card,
  type CockpitNavSection,
  DeviceFocusLayout,
  GlassBandHeader,
  OnboardingHero,
  StatusPill,
  UnsupportedBrowserView,
  WebGGStage,
} from "@webgg/ui/shell";
import { lazy, useEffect, useState } from "react";

const ApexAnalogAndOledPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.ApexAnalogAndOledPanel })),
);
const Arena9ControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.Arena9ControlPanel })),
);
const DualSenseControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.DualSenseControlPanel })),
);
const DualSenseOverlayView = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.DualSenseOverlayView })),
);
const MouseControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.MouseControlPanel })),
);
const NovaProControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.NovaProControlPanel })),
);
const QckPrismControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.QckPrismControlPanel })),
);
const SenseiRivalProControlPanel = lazy(() =>
  import("@webgg/ui/shell").then((m) => ({ default: m.SenseiRivalProControlPanel })),
);

import { getDualSenseOverlayConfig } from "./preview/virtual-preview.js";
import { useWebStore } from "./store/web-store.js";

export interface AppProps {
  readonly webHidSupportedOverride?: boolean;
}

export function App({ webHidSupportedOverride }: AppProps = {}) {
  const store = useWebStore();
  const [activeNav, setActiveNav] = useState<CockpitNavSection>("overview");
  const [notifications, setNotifications] = useState<
    readonly { readonly id: string; readonly text: string; readonly timeLabel: string }[]
  >([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  useEffect(() => {
    const msg = store.statusMessage.trim();
    if (!msg) return;
    const now = new Date();
    const timeLabel = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setNotifications((prev) => [
      { id: `${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`, text: msg, timeLabel },
      ...prev.slice(0, 24),
    ]);
    setUnreadNotificationCount((c) => c + 1);
  }, [store.statusMessage]);

  const handleMarkNotificationsRead = () => {
    setUnreadNotificationCount(0);
  };

  const handleClearNotifications = () => {
    setNotifications([]);
    setUnreadNotificationCount(0);
    store.clearStatusMessage();
  };
  const webHidSupported = webHidSupportedOverride ?? isWebHidSupported();
  const overlayConfig = getDualSenseOverlayConfig();

  const handleSelectNav = (section: CockpitNavSection) => {
    if (section === "controllerPreview") {
      const ds = store.devices.find((d) => d.logicalId === "controller-dualsense");
      if (ds) {
        setActiveNav("devices");
        void store.openFocus(ds.logicalId);
        return;
      }
    }
    setActiveNav(section);
    if (section === "overview" || section === "pairing") {
      store.closeFocus();
    } else if (section === "devices" && !store.focusedLogicalId && store.devices[0]) {
      void store.openFocus(store.devices[0].logicalId);
    }
  };

  const handleSelectDevice = (logicalId: string) => {
    setActiveNav("devices");
    void store.openFocus(logicalId);
  };

  useEffect(() => {
    document.documentElement.lang = store.locale;
  }, [store.locale]);

  useEffect(() => {
    if (webHidSupported) {
      void store.initStorageAndReconnect();
    }
  }, [webHidSupported, store.initStorageAndReconnect]);

  if (!webHidSupported && !overlayConfig) {
    return (
      <WebGGStage theme={store.theme} accent={store.accent}>
        <UnsupportedBrowserView locale={store.locale} onLocaleChange={store.setLocale} />
      </WebGGStage>
    );
  }

  if (overlayConfig) {
    return (
      <DualSenseOverlayView
        telemetry={store.activeDualSenseTelemetry}
        outputState={store.activeDualSenseOutput}
        background={overlayConfig.background}
        isEdge={store.dualSenseProductId === DUALSENSE_EDGE_PRODUCT_ID}
      />
    );
  }

  const focusedDevice = store.devices.find((d) => d.logicalId === store.focusedLogicalId) ?? null;

  const renderFocusedPanel = () => {
    if (!focusedDevice) return null;
    switch (focusedDevice.family) {
      case "keyboard-apex-pro-gen3": {
        const selectedApexDesc = ISO_UK_TKL_88_KEYS.find(
          (k) => k.isAnalog && store.selectedKeyIds.includes(k.id),
        );
        const activeKey =
          (selectedApexDesc ? store.decodedKeys[selectedApexDesc.physicalIndex] : undefined) ??
          store.decodedKeys[16] ??
          store.decodedKeys[0];
        return (
          <ApexAnalogAndOledPanel
            locale={store.locale}
            activeSlot={store.activeSlot}
            profileName={store.profileName}
            selectedKeyIds={store.selectedKeyIds}
            keyStates={store.decodedKeys}
            currentActuationTenthsMm={activeKey?.actuationTenthsMm ?? 20}
            currentRtEnabled={activeKey?.rtEnabled ?? false}
            currentRtTenthsMm={activeKey?.rtTenthsMm ?? 2}
            currentProtectionEnabled={activeKey?.protectionEnabled ?? true}
            rapidTapEnabled={store.rapidTapEnabled}
            oledBitmap640={store.oledBitmap640}
            pollingByte={store.pollingByte}
            protectionDurationMs={store.protectionDurationMs}
            primaryBindings={store.primaryBindings}
            fnMetaBindings={store.fnMetaBindings}
            rapidTapPairs={store.rapidTapPairs}
            perKeyRgb={Object.keys(store.perKeyRgb).length > 0 ? store.perKeyRgb : undefined}
            streamingPolicy={store.streamingPolicy}
            streamingActive={store.streamingActive}
            streamingPaused={store.streamingPaused}
            batteryPercent={store.activeBattery?.percent ?? null}
            isCharging={store.activeBattery?.isCharging ?? false}
            canUndo={store.canUndo}
            onUndo={() => void store.undoTimeline()}
            onCommitFlash={() => void store.commitApexFlash()}
            onOpenPrismStudio={() => handleSelectNav("prism")}
            onSelectKeys={store.setSelectedKeys}
            onChangeSlot={(slot) => void store.changeApexSlot(slot)}
            onChangeActuation={(mm) => void store.updateApexActuation(mm)}
            onChangeRapidTrigger={(e, mm) => void store.updateApexRapidTrigger(e, mm)}
            onChangeProtection={(e) => void store.updateApexProtection(e)}
            onToggleRapidTap={(e) => void store.toggleApexRapidTap(e)}
            onOledChange={store.updateApexOled}
            onSendTemporaryOled={(b) => void store.sendTemporaryOled(b)}
            onRestoreOled={() => void store.restoreApexOled()}
            onChangeDualActuation={(patch) => void store.updateApexDualActuation(patch)}
            onChangeRapidTapPairs={(enabled, pairs) =>
              void store.updateApexRapidTapPairs(enabled, pairs)
            }
            onChangeProtectionDetails={(sens, dur) =>
              void store.updateApexProtectionDetails(sens, dur)
            }
            onChangeKeyBinding={(layer, fnCode, p0) =>
              void store.updateApexKeyBinding(layer, fnCode, p0)
            }
            onChangePollingByte={(byte) => void store.updateApexPollingByte(byte)}
            onChangePerKeyRgb={(rgbMap, spec) => void store.updateApexPerKeyRgb(rgbMap, spec)}
            onReleaseTemporaryRgb={() => void store.releaseApexTemporaryRgb()}
            onChangeStreamingPolicy={store.setStreamingPolicy}
            onToggleStreaming={(active) => void store.toggleStreaming(active)}
          />
        );
      }
      case "mouse-sensei-pro":
      case "mouse-rival-pro": {
        const sr = store.activeShadow?.senseiRivalSettings ?? {
          ...DEFAULT_SENSEI_RIVAL_SETTINGS,
          modelCode: focusedDevice.family === "mouse-rival-pro" ? 2 : 0,
        };
        const identity = resolveSenseiRivalIdentity(sr.modelCode, sr.colorCode);
        return (
          <SenseiRivalProControlPanel
            locale={store.locale}
            family={focusedDevice.family}
            identity={identity}
            endpointFirmware={sr.endpointFirmware ?? store.activeFirmware}
            mouseFirmware={sr.mouseFirmware ?? store.activeFirmware}
            endpointSerial={sr.endpointSerial ?? null}
            mouseSerial={sr.mouseSerial ?? null}
            supportsChargerBattery={focusedDevice.activeMode === "baseStation"}
            battery={store.activeBattery}
            dpiStages={sr.dpiStages.length > 0 ? sr.dpiStages : DEFAULT_SENSEI_RIVAL_DPI_STAGES}
            activeDpiIndex={sr.activeDpiIndex}
            perfProfiles={
              sr.perfProfiles.length > 0 ? sr.perfProfiles : DEFAULT_SENSEI_RIVAL_PERF_PROFILES
            }
            activePerfIndex={sr.activePerfIndex}
            buttonSlots={store.activeButtons ?? DEFAULT_SENSEI_RIVAL_BUTTON_SLOTS}
            motionSyncEnabled={sr.motionSyncEnabled}
            lanModeEnabled={sr.lanModeEnabled}
            maxPerformanceEnabled={sr.maxPerformanceEnabled}
            clickResponseMs={sr.clickResponseMs}
            scrollJump={{
              enabled: sr.scrollJumpEnabled,
              delayMs: sr.scrollJumpDelayMs,
            }}
            highEfficiency={{
              batteryThresholdPercent: sr.highEfficiencyThresholdPercent,
              rateCode: sr.highEfficiencyRateCode,
            }}
            sleepMinutes={sr.sleepMinutes}
            ledIndicatorMode={sr.ledIndicatorMode}
            smartMenuDpiEnabled={sr.smartMenuDpiEnabled}
            smartMenuDpiValue={sr.smartMenuDpiValue}
            onWriteDpiAndLodStages={(stages, idx) =>
              void store.writeSenseiRivalDpiStages(stages, idx)
            }
            onWritePerformanceProfiles={(profs, idx) =>
              void store.writeSenseiRivalPerfProfiles(profs, idx)
            }
            onApplySuperSyncPreset={(preset) => void store.applySenseiRivalSuperSync(preset)}
            onWriteButtonMap={(slots) => void store.writeSenseiRivalButtonMap(slots)}
            onWriteMotionSync={(en) => void store.writeSenseiRivalMotionSync(en)}
            onWriteLanMode={(en) => void store.writeSenseiRivalLanMode(en)}
            onWriteMaxPerformance={(en) => void store.writeSenseiRivalMaxPerformance(en)}
            onWriteClickResponseMs={(ms) => void store.writeSenseiRivalClickResponse(ms)}
            onWriteScrollJump={(cfg) => void store.writeSenseiRivalScrollJump(cfg)}
            onWriteHighEfficiency={(cfg) => void store.writeSenseiRivalHighEfficiency(cfg)}
            onWriteSleepTimerMinutes={(min) => void store.writeSenseiRivalSleepMinutes(min)}
            onWriteLedIndicatorMode={(mode) => void store.writeSenseiRivalLedMode(mode)}
            onChangeSmartMenuDpi={(en, val) => void store.setSenseiRivalSmartMenuDpi(en, val)}
            onCommitFlash={() => void store.commitSenseiRivalFlash()}
          />
        );
      }
      case "mouse-aerox3-gen2":
      case "mouse-aerox5-wireless": {
        const isA3 = focusedDevice.family === "mouse-aerox3-gen2";
        const shadow = store.activeShadow;
        return (
          <MouseControlPanel
            locale={store.locale}
            displayName={focusedDevice.displayName}
            firmware={store.activeFirmware}
            battery={store.activeBattery}
            firstWriteConfirmed={shadow?.firstWriteConfirmed ?? false}
            requiresFirstWriteConfirm={!isA3}
            allowVariableStages={isA3}
            minDpi={100}
            maxDpi={isA3 ? 26000 : 18000}
            supportedWirelessRatesHz={
              isA3 ? [4000, 2000, 1000, 500, 250, 125] : [1000, 500, 250, 125]
            }
            supportedWiredRatesHz={[1000, 500, 250, 125]}
            dpiStages={shadow?.dpiStages ?? []}
            activeDpiIndex={shadow?.activeDpiIndex ?? 0}
            pollingWirelessHz={shadow?.pollingWirelessHz ?? (isA3 ? 4000 : 1000)}
            pollingWiredHz={shadow?.pollingWiredHz ?? 1000}
            rgbZones={[
              shadow?.rgbZones[0] ?? { r: 255, g: 107, b: 43 },
              shadow?.rgbZones[1] ?? { r: 34, g: 211, b: 238 },
              shadow?.rgbZones[2] ?? { r: 255, g: 107, b: 43 },
            ]}
            buttonSlots={store.activeButtons}
            sleepMinutes={shadow?.sleepMinutes}
            dimSeconds={shadow?.dimSeconds}
            highEfficiencyMode={shadow?.highEfficiencyMode}
            reactiveColor={shadow?.reactiveColor}
            startupLighting={shadow?.startupLighting}
            rainbowEnabled={shadow?.rainbowEnabled}
            streamingPolicy={store.streamingPolicy}
            streamingActive={store.streamingActive}
            streamingPaused={store.streamingPaused}
            canUndo={store.canUndo}
            onConfirmFirstWrite={store.confirmMouseFirstWrite}
            onWriteDpiStages={store.writeMouseDpiStages}
            onWritePollingRate={store.writeMousePollingRate}
            onWriteRgbZones={store.writeMouseRgbZones}
            onCommitFlash={store.commitMouseFlash}
            onWriteButtonMap={store.writeMouseButtonMap}
            onWriteDimTimerSeconds={store.writeMouseDimTimerSeconds}
            onWriteHighEfficiencyMode={store.writeMouseHighEfficiencyMode}
            onWriteSleepTimerMinutes={isA3 ? undefined : store.writeMouseSleepTimerMinutes}
            onWriteRainbowEffect={isA3 ? undefined : store.writeMouseRainbowEffect}
            onWriteReactiveColor={isA3 ? undefined : store.writeMouseReactiveColor}
            onWriteStartupLighting={isA3 ? undefined : store.writeMouseStartupLighting}
            onChangeStreamingPolicy={store.setStreamingPolicy}
            onToggleStreaming={(active) => void store.toggleStreaming(active)}
            onUndo={() => void store.undoTimeline()}
            onOpenPrismStudio={() => handleSelectNav("prism")}
          />
        );
      }
      case "headset-nova-pro":
        return (
          <NovaProControlPanel
            locale={store.locale}
            status={store.activeNovaStatus}
            oledBitmap128x64={store.novaOledBitmap128x64}
            oledBrightness={store.novaOledBrightness}
            wirelessSpeedMode={store.novaWirelessSpeedMode}
            lineOutMode={store.novaLineOutMode}
            onSetAncMode={(mode, lvl) => void store.setNovaAncMode(mode, lvl)}
            onSetSidetone={(lvl) => void store.setNovaSidetone(lvl)}
            onChangeEqBands={(bands) => void store.setNovaEqBands(bands)}
            onSetEqPreset={(p) => void store.setNovaEqPreset(p)}
            onSetGainMode={(g) => void store.setNovaGainMode(g)}
            onSetMicVolume={(lvl) => void store.setNovaMicVolume(lvl)}
            onSetMicLedBrightness={(lvl) => void store.setNovaMicLedBrightness(lvl)}
            onSetAutoOffMinutes={(min) => void store.setNovaAutoOffMinutes(min)}
            onSetWirelessSpeedMode={(m) => void store.setNovaWirelessSpeedMode(m)}
            onSetLineOutMode={(m) => void store.setNovaLineOutMode(m)}
            onSetLineOutStreamMix={(mix) => void store.setNovaLineOutStreamMix(mix)}
            onSetBluetoothStartup={(enabled) => void store.setNovaBluetoothStartup(enabled)}
            onSetBluetoothCallAutoMode={(mode) => void store.setNovaBluetoothCallAutoMode(mode)}
            onSetHomeScreenType={(mode) => void store.setNovaHomeScreenType(mode)}
            onSetOledBrightness={(lvl) => void store.setNovaOledBrightness(lvl)}
            onSetOledDimTimeout={(lvl) => void store.setNovaOledDimTimeout(lvl)}
            onChangeOledBitmap={store.updateNovaOledBitmap}
            onSendBaseStationOled={(oled) => void store.sendNovaBaseStationOled(oled)}
            onRestoreBaseStationOled={() => void store.restoreNovaBaseStationOled()}
            onSaveOnboard={() => void store.saveNovaProOnboard()}
            onOpenSonar={() => handleSelectNav("sonar")}
            onUndo={() => void store.undoTimeline()}
          />
        );
      case "mousemat-qck-prism":
        return (
          <QckPrismControlPanel
            locale={store.locale}
            displayName={focusedDevice.displayName}
            rgbZones={store.qckPrismRgbZones}
            brightness={store.qckPrismBrightness}
            streamingPolicy={store.streamingPolicy}
            streamingActive={store.streamingActive}
            streamingPaused={store.streamingPaused}
            onWriteTwoZoneRgb={(zones) => void store.writeQckPrismZones(zones)}
            onApplyStaticRgb={(color) => void store.applyQckPrismStaticRgb(color)}
            onSetBrightness={(lvl) => void store.setQckPrismBrightness(lvl)}
            onChangeStreamingPolicy={store.setStreamingPolicy}
            onToggleStreaming={(active) => void store.toggleStreaming(active)}
            onOpenPrism={() => handleSelectNav("prism")}
            onUndo={() => void store.undoTimeline()}
          />
        );
      case "audio-arena-9":
        return (
          <Arena9ControlPanel
            locale={store.locale}
            status={store.activeArena9Status}
            rgbZones={store.arena9RgbZones}
            onChangeEqBands={(bands) => void store.setArena9EqBands(bands)}
            onSetEqPreset={(p) => void store.setArena9EqPreset(p)}
            onSetSurroundUpmix={(en) => void store.setArena9SurroundUpmix(en)}
            onChangeSurroundChannels={(chs) => void store.setArena9SurroundChannels(chs)}
            onWriteFourZoneRgb={(zones) => void store.writeArena9RgbZones(zones)}
            onSetLightingIdleTimeout={(lvl) => void store.setArena9LightingIdleTimeout(lvl)}
            onSetOledBrightness={(lvl) => void store.setArena9OledBrightness(lvl)}
            onSetOledDimTimeout={(lvl) => void store.setArena9OledDimTimeout(lvl)}
            onSaveOnboard={() => void store.saveArena9Onboard()}
            onOpenPrism={() => handleSelectNav("prism")}
            onUndo={() => void store.undoTimeline()}
          />
        );
      case "controller-dualsense":
        return (
          <DualSenseControlPanel
            locale={store.locale}
            transportMode={focusedDevice.activeMode === "wireless" ? "bluetooth" : "usb"}
            telemetry={store.activeDualSenseTelemetry}
            identity={store.activeDualSenseIdentity}
            outputState={store.activeDualSenseOutput}
            audioStatus={store.activeDualSenseAudioStatus}
            nvsUnlocked={store.dualSenseNvsUnlocked}
            isEdge={store.dualSenseProductId === DUALSENSE_EDGE_PRODUCT_ID}
            productId={store.dualSenseProductId}
            polling={store.dualSensePolling}
            dynamicLightbarMode={store.dualSenseDynamicLightbarMode}
            prismSyncEnabled={store.dualSensePrismSync}
            sceneShortcutsEnabled={store.dualSenseSceneShortcuts}
            btSlotAliases={store.dualSenseBtSlotAliases}
            audioToHapticsConfig={store.dualSenseAudioToHapticsConfig}
            audioBands={store.dualSenseAudioBands}
            micLevel={store.dualSenseMicLevel}
            micActive={store.dualSenseMicActive}
            buttonStats={store.dualSenseButtonStats}
            touchSnapshot={store.dualSenseTouchSnapshot}
            onUpdateOutput={(patch) => void store.updateDualSenseOutput(patch)}
            onPulseRumble={(l, r) => void store.pulseDualSenseRumble(l, r)}
            onReleaseLeds={() => void store.releaseDualSenseLeds()}
            onPowerOffBluetooth={() => void store.powerOffDualSenseBt()}
            onResetPolling={store.resetDualSensePollingStats}
            onResetButtonStats={store.resetDualSenseButtonStats}
            onResetTouchpad={store.resetDualSenseTouchpad}
            onChangeDynamicLightbarMode={(m) => void store.setDualSenseDynamicLightbarMode(m)}
            onTogglePrismSync={(en) => void store.setDualSensePrismSync(en)}
            onToggleSceneShortcuts={(en) => void store.setDualSenseSceneShortcuts(en)}
            onChangeBtSlotAlias={(slotIdx, alias) =>
              void store.setDualSenseBtSlotAlias(slotIdx, alias)
            }
            onSelectAudioSink={() => void store.selectDualSenseAudioSink()}
            onPulseVoiceCoil={(side, freq) => void store.pulseDualSenseVoiceCoil(side, freq)}
            onPlayHapticTexture={(tex, freq) => void store.playDualSenseHapticTexture(tex, freq)}
            onStartAudioToHaptics={() => void store.startDualSenseAudioToHaptics()}
            onUpdateAudioToHapticsConfig={store.updateDualSenseAudioToHapticsConfig}
            onStopAudioToHaptics={store.stopDualSenseAudioToHaptics}
            onPlaySpeakerChime={() => void store.playDualSenseSpeakerChime()}
            onStartMicTest={(lb) => void store.startDualSenseMicTest(lb)}
            onStopMicTest={store.stopDualSenseMicTest}
            onRecordAndPlayMic={() => void store.recordAndPlayDualSenseMic()}
            onRefreshIdentity={() => void store.refreshDualSenseIdentity()}
            onToggleNvsUnlock={store.setDualSenseNvsUnlocked}
            onRunCalibration={(kind, commitPermanent) =>
              store.runDualSenseCalibration(kind, commitPermanent)
            }
            edgeProfiles={store.dualSenseEdgeProfiles}
            onRefreshEdgeProfiles={() => store.refreshDualSenseEdgeProfiles()}
            onSaveEdgeProfile={(sel, prof) => store.writeDualSenseEdgeProfile(sel, prof)}
            onClearEdgeProfile={(sel) => store.clearDualSenseEdgeProfile(sel)}
          />
        );
      default:
        return (
          <Card className="p-2">
            <GlassBandHeader
              as="h2"
              tone="indigo"
              title={focusedDevice.displayName}
              subtitle={
                store.locale === "tr"
                  ? "Evrensel Salt-Okunur Cihaz Tanıma (0x1038)"
                  : "Universal Read-Only Device Recognition (0x1038)"
              }
              actions={
                <StatusPill tone="neutral">{focusedDevice.usbPidHex ?? "0x1038"}</StatusPill>
              }
            />
            <Card.Content className="space-y-3 pt-3 text-xs">
              <Alert status="default">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description className="text-xs">
                    {store.locale === "tr"
                      ? "Bu SteelSeries cihazı 401-PID katalogdan salt-okunur meta veri ile tanındı. SafetyFirewall aktif bir WebGG sürücüsü olmayan PID'lere yazmayı kilitler."
                      : "This SteelSeries device was recognized as read-only metadata from the 401-PID catalog. SafetyFirewall locks writes to PIDs without an active WebGG driver."}
                  </Alert.Description>
                </Alert.Content>
              </Alert>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => {
                  setActiveNav("overview");
                  store.closeFocus();
                }}
              >
                {store.locale === "tr" ? "Tüm Cihazlara Dön" : "Back to All Devices"}
              </Button>
            </Card.Content>
          </Card>
        );
    }
  };

  return (
    <WebGGStage theme={store.theme} accent={store.accent}>
      <div className="sr-only" role="status" aria-live="polite">
        {store.statusMessage}
      </div>
      {store.devices.length === 0 ? (
        <OnboardingHero
          locale={store.locale}
          theme={store.theme}
          accent={store.accent}
          pendingSiblingPrompt={store.pendingSiblingPrompt}
          onAuthorizeSibling={() => void store.authorizeSiblingPid()}
          onDismissSibling={store.dismissSiblingPrompt}
          onLocaleChange={store.setLocale}
          onThemeChange={store.setTheme}
          onAccentChange={store.setAccent}
          onConnectPrimary={() => void store.connectControlDevices()}
          onScanGranted={() => void store.scanGrantedDevices()}
          onConnectAsync={() => void store.connectAsyncChannel()}
          onConnectNovaSync={() => void store.connectNovaSyncChannel()}
        />
      ) : focusedDevice ? (
        <DeviceFocusLayout
          locale={store.locale}
          theme={store.theme}
          accent={store.accent}
          device={focusedDevice}
          allDevices={store.devices}
          activeNav={activeNav}
          streamingPolicy={store.streamingPolicy}
          onStreamingPolicyChange={store.setStreamingPolicy}
          dirtyRam={store.dirtyRam}
          activeSlot={store.activeSlot}
          canUndo={store.canUndo}
          hideDefaultDock={true}
          pendingSiblingPrompt={store.pendingSiblingPrompt}
          onAuthorizeSibling={() => void store.authorizeSiblingPid()}
          onDismissSibling={store.dismissSiblingPrompt}
          onLocaleChange={store.setLocale}
          onThemeChange={store.setTheme}
          onAccentChange={store.setAccent}
          onBackToBento={() => {
            setActiveNav("overview");
            store.closeFocus();
          }}
          onSelectTransportMode={(m) => void store.selectTransportMode(focusedDevice.logicalId, m)}
          onPairSibling={() => void store.authorizeSiblingForLogicalDevice(focusedDevice.logicalId)}
          onOpenDrawer={() => void store.openDrawer(!store.drawerOpen)}
          onUndo={() => void store.undoTimeline()}
          onRevertRam={() => void store.revertApexRam()}
          onCommitFlash={() => void store.commitApexFlash()}
          onFlushQueue={() => void store.flushSleepQueue(focusedDevice.logicalId)}
          onSelectNav={handleSelectNav}
          onSelectDevice={handleSelectDevice}
          onConnectPrimary={() => void store.connectControlDevices()}
          onScanGranted={() => void store.scanGrantedDevices()}
          onConnectDualSense={() => void store.connectDualSense()}
          dualSenseTelemetry={store.activeDualSenseTelemetry}
          dualSenseCalibration={store.activeDualSenseIdentity?.calibration ?? null}
          sonarConnectedDevices={store.sonarConnectedDevices}
          onApplySonarDacEq={(logicalId, bands10Db, presetName) =>
            void store.applySonarEqToDac(logicalId, bands10Db, presetName)
          }
          prismTemplateId={store.prismTemplateId}
          prismPlacements={store.prismPlacements}
          prismStreamingActive={store.prismStreamingActive}
          onSelectPrismTemplate={store.setPrismTemplateId}
          onUpdatePrismPlacements={store.setPrismPlacements}
          onPushPrismSpatialFrame={(colors) => void store.pushPrismSpatialFrame(colors)}
          onTogglePrismStreaming={store.setPrismStreamingActive}
          aimConnectedMice={store.aimConnectedMice}
          onApplyDpiToMouse={(logicalId, dpi) => void store.applyAimDpiToMouse(logicalId, dpi)}
          batteryHistory={store.batteryHistory}
          byosDirectoryName={store.byosDirectoryName}
          byosLastSyncedAt={store.byosLastSyncedAt}
          googleDriveClientId={store.googleDriveClientId}
          googleDriveConnected={store.googleDriveConnected}
          googleDriveLastSyncedAt={store.googleDriveLastSyncedAt}
          googleDriveMediaFiles={store.googleDriveMediaFiles}
          onRecordBatterySnapshot={() => void store.recordBatterySnapshotNow()}
          onClearBatteryHistory={() => void store.clearBatteryHistory()}
          onConnectByosDirectory={() => void store.connectByosDirectory()}
          onPushByosSnapshot={() => void store.pushByosSnapshot()}
          onPullByosSnapshot={() => void store.pullByosSnapshot()}
          onSetGoogleDriveClientId={store.setGoogleDriveClientId}
          onConnectGoogleDrive={() => void store.connectGoogleDrive()}
          onDisconnectGoogleDrive={store.disconnectGoogleDrive}
          onPushGoogleDriveSnapshot={() => void store.pushGoogleDriveSnapshot()}
          onPullGoogleDriveSnapshot={() => void store.pullGoogleDriveSnapshot()}
          onUploadGoogleDriveMediaFile={(file, folder) =>
            void store.uploadMediaToGoogleDrive(file, file.name, folder)
          }
          onUploadClipToGoogleDrive={(blob, fileName) =>
            void store.uploadMediaToGoogleDrive(blob, fileName, "Moments")
          }
          notifications={notifications}
          unreadNotificationCount={unreadNotificationCount}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onClearNotifications={handleClearNotifications}
        >
          <AuditDiffUndoDrawer
            locale={store.locale}
            open={store.drawerOpen}
            canUndo={store.canUndo}
            timeline={store.timeline}
            auditLogs={store.auditLogs}
            exportedJson={store.exportedJson}
            schemaDiff={store.schemaDiff}
            onClose={() => void store.openDrawer(false)}
            onUndo={() => void store.undoTimeline()}
            onExportJson={() => void store.exportFocusedJson()}
            onParseIncomingJson={(txt) => void store.previewIncomingJsonDiff(txt)}
            onApplyDiffToRam={() => void store.applyDiffToRam()}
          />
          {renderFocusedPanel()}
        </DeviceFocusLayout>
      ) : (
        <div className="space-y-4">
          <BentoOverviewGrid
            locale={store.locale}
            theme={store.theme}
            accent={store.accent}
            devices={store.devices}
            allDevices={store.devices}
            activeNav={activeNav}
            activeScenePreset={store.activeLoadoutId ?? store.activeScenePreset}
            streamingPolicy={store.streamingPolicy}
            customLoadouts={store.customLoadouts}
            pendingSiblingPrompt={store.pendingSiblingPrompt}
            onAuthorizeSibling={() => void store.authorizeSiblingPid()}
            onDismissSibling={store.dismissSiblingPrompt}
            onApplyScenePreset={(presetId) => void store.applyScenePreset(presetId)}
            onApplyLoadout={(loadout) => void store.applyQuickSetLoadout(loadout)}
            onCreateLoadout={(loadout) => void store.saveCustomQuickSetLoadout(loadout)}
            onDeleteLoadout={(id) => void store.deleteCustomQuickSetLoadout(id)}
            onImportLoadouts={(loadouts) => void store.importQuickSetLoadoutsJson(loadouts)}
            onStreamingPolicyChange={store.setStreamingPolicy}
            onLocaleChange={store.setLocale}
            onThemeChange={store.setTheme}
            onAccentChange={store.setAccent}
            onConnectPrimary={() => void store.connectControlDevices()}
            onScanGranted={() => void store.scanGrantedDevices()}
            onSelectTransportMode={(id, mode) => void store.selectTransportMode(id, mode)}
            onPairSibling={(id) => void store.authorizeSiblingForLogicalDevice(id)}
            onOpenFocus={handleSelectDevice}
            onOpenDrawer={() => void store.openDrawer(!store.drawerOpen)}
            onFlushQueue={(id) => void store.flushSleepQueue(id)}
            onSelectNav={handleSelectNav}
            onSelectDevice={handleSelectDevice}
            onConnectDualSense={() => void store.connectDualSense()}
            dualSenseTelemetry={store.activeDualSenseTelemetry}
            dualSenseCalibration={store.activeDualSenseIdentity?.calibration ?? null}
            sonarConnectedDevices={store.sonarConnectedDevices}
            onApplySonarDacEq={(logicalId, bands10Db, presetName) =>
              void store.applySonarEqToDac(logicalId, bands10Db, presetName)
            }
            prismTemplateId={store.prismTemplateId}
            prismPlacements={store.prismPlacements}
            prismStreamingActive={store.prismStreamingActive}
            onSelectPrismTemplate={store.setPrismTemplateId}
            onUpdatePrismPlacements={store.setPrismPlacements}
            onPushPrismSpatialFrame={(colors) => void store.pushPrismSpatialFrame(colors)}
            onTogglePrismStreaming={store.setPrismStreamingActive}
            aimConnectedMice={store.aimConnectedMice}
            onApplyDpiToMouse={(logicalId, dpi) => void store.applyAimDpiToMouse(logicalId, dpi)}
            batteryHistory={store.batteryHistory}
            byosDirectoryName={store.byosDirectoryName}
            byosLastSyncedAt={store.byosLastSyncedAt}
            googleDriveClientId={store.googleDriveClientId}
            googleDriveConnected={store.googleDriveConnected}
            googleDriveLastSyncedAt={store.googleDriveLastSyncedAt}
            googleDriveMediaFiles={store.googleDriveMediaFiles}
            onRecordBatterySnapshot={() => void store.recordBatterySnapshotNow()}
            onClearBatteryHistory={() => void store.clearBatteryHistory()}
            onConnectByosDirectory={() => void store.connectByosDirectory()}
            onPushByosSnapshot={() => void store.pushByosSnapshot()}
            onPullByosSnapshot={() => void store.pullByosSnapshot()}
            onSetGoogleDriveClientId={store.setGoogleDriveClientId}
            onConnectGoogleDrive={() => void store.connectGoogleDrive()}
            onDisconnectGoogleDrive={store.disconnectGoogleDrive}
            onPushGoogleDriveSnapshot={() => void store.pushGoogleDriveSnapshot()}
            onPullGoogleDriveSnapshot={() => void store.pullGoogleDriveSnapshot()}
            onUploadGoogleDriveMediaFile={(file, folder) =>
              void store.uploadMediaToGoogleDrive(file, file.name, folder)
            }
            onUploadClipToGoogleDrive={(blob, fileName) =>
              void store.uploadMediaToGoogleDrive(blob, fileName, "Moments")
            }
            notifications={notifications}
            unreadNotificationCount={unreadNotificationCount}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onClearNotifications={handleClearNotifications}
          />
          <AuditDiffUndoDrawer
            locale={store.locale}
            open={store.drawerOpen}
            canUndo={store.canUndo}
            timeline={store.timeline}
            auditLogs={store.auditLogs}
            exportedJson={store.exportedJson}
            schemaDiff={store.schemaDiff}
            onClose={() => void store.openDrawer(false)}
            onUndo={() => void store.undoTimeline()}
            onExportJson={() => void store.exportFocusedJson()}
            onParseIncomingJson={(txt) => void store.previewIncomingJsonDiff(txt)}
            onApplyDiffToRam={() => void store.applyDiffToRam()}
          />
        </div>
      )}
    </WebGGStage>
  );
}
