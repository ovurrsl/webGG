import { ISO_UK_TKL_88_KEYS } from "@webgg/drivers";
import { isWebHidSupported } from "@webgg/transport";
import {
  ApexAnalogAndOledPanel,
  type ApexStudioState,
  AuditDiffUndoDrawer,
  BentoOverviewGrid,
  type CockpitNavSection,
  DeskStageOverview,
  DeviceFocusLayout,
  MouseControlPanel,
  type MouseStudioState,
  NovaProControlPanel,
  type NovaProStudioState,
  OnboardingHero,
  QckPrismControlPanel,
  type QckPrismStudioState,
  UnsupportedBrowserView,
  Wave3StudioPreviewPanel,
  WebGGStage,
} from "@webgg/ui";
import { useEffect, useState } from "react";
import { useWebStore } from "./store/web-store.js";

export interface AppProps {
  readonly webHidSupportedOverride?: boolean;
  readonly studio3dEnabledOverride?: boolean;
}

export function App({ webHidSupportedOverride, studio3dEnabledOverride }: AppProps = {}) {
  const store = useWebStore();
  const [activeNav, setActiveNav] = useState<CockpitNavSection>("overview");
  const webHidSupported = webHidSupportedOverride ?? isWebHidSupported();
  const studio3dEnabled = studio3dEnabledOverride ?? store.studio3dEnabled;

  const handleSelectNav = (section: CockpitNavSection) => {
    setActiveNav(section);
    if (section === "overview") {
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

  if (!webHidSupported) {
    return (
      <WebGGStage theme={store.theme} accent={store.accent} quality={store.studioQuality}>
        <UnsupportedBrowserView locale={store.locale} onLocaleChange={store.setLocale} />
      </WebGGStage>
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
            onConfirmFirstWrite={store.confirmMouseFirstWrite}
            onWriteDpiStages={store.writeMouseDpiStages}
            onWritePollingRate={store.writeMousePollingRate}
            onWriteRgbZones={store.writeMouseRgbZones}
            onCommitFlash={store.commitMouseFlash}
            onWriteButtonMap={store.writeMouseButtonMap}
            onWriteDimTimerSeconds={store.writeMouseDimTimerSeconds}
            onWriteHighEfficiencyMode={isA3 ? store.writeMouseHighEfficiencyMode : undefined}
            onWriteSleepTimerMinutes={isA3 ? undefined : store.writeMouseSleepTimerMinutes}
            onWriteRainbowEffect={isA3 ? undefined : store.writeMouseRainbowEffect}
            onWriteReactiveColor={isA3 ? undefined : store.writeMouseReactiveColor}
            onWriteStartupLighting={isA3 ? undefined : store.writeMouseStartupLighting}
            onChangeStreamingPolicy={store.setStreamingPolicy}
            onToggleStreaming={(active) => void store.toggleStreaming(active)}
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
            onSetOledBrightness={(lvl) => void store.setNovaOledBrightness(lvl)}
            onChangeOledBitmap={store.updateNovaOledBitmap}
            onSendBaseStationOled={(oled) => void store.sendNovaBaseStationOled(oled)}
            onRestoreBaseStationOled={() => void store.restoreNovaBaseStationOled()}
          />
        );
      case "mousemat-qck-prism":
        return (
          <QckPrismControlPanel
            locale={store.locale}
            displayName={focusedDevice.displayName}
            rgbZones={store.qckPrismRgbZones}
            streamingPolicy={store.streamingPolicy}
            streamingActive={store.streamingActive}
            streamingPaused={store.streamingPaused}
            onWriteTwoZoneRgb={(zones) => void store.writeQckPrismZones(zones)}
            onApplyStaticRgb={(color) => void store.applyQckPrismStaticRgb(color)}
            onChangeStreamingPolicy={store.setStreamingPolicy}
            onToggleStreaming={(active) => void store.toggleStreaming(active)}
          />
        );
      case "audio-arena-9":
        return (
          <Wave3StudioPreviewPanel
            locale={store.locale}
            family={focusedDevice.family}
            displayName={focusedDevice.displayName}
            activeMode={focusedDevice.activeMode}
            firmware={store.activeFirmware}
          />
        );
      default:
        return null;
    }
  };

  const selectedFocusApexDesc = ISO_UK_TKL_88_KEYS.find(
    (k) => k.isAnalog && store.selectedKeyIds.includes(k.id),
  );
  const activeApexKey =
    (selectedFocusApexDesc ? store.decodedKeys[selectedFocusApexDesc.physicalIndex] : undefined) ??
    store.decodedKeys[16] ??
    store.decodedKeys[0];
  const focusedApexState: ApexStudioState | undefined =
    focusedDevice?.family === "keyboard-apex-pro-gen3"
      ? {
          selectedKeyIds: store.selectedKeyIds,
          keyStates: store.decodedKeys,
          currentActuationTenthsMm: activeApexKey?.actuationTenthsMm ?? 20,
          currentRtEnabled: activeApexKey?.rtEnabled ?? false,
          currentRtTenthsMm: activeApexKey?.rtTenthsMm ?? 2,
          currentProtectionEnabled: activeApexKey?.protectionEnabled ?? true,
          dualActuationEnabled: activeApexKey?.dualActuationEnabled ?? false,
          secondaryActuationTenthsMm: activeApexKey?.secondaryActuationTenthsMm ?? 36,
          perKeyRgb: Object.keys(store.perKeyRgb).length > 0 ? store.perKeyRgb : undefined,
          oledBitmap640: store.oledBitmap640,
          onSelectKeys: store.setSelectedKeys,
        }
      : undefined;

  const focusedMouseState: MouseStudioState | undefined =
    focusedDevice?.family === "mouse-aerox3-gen2" ||
    focusedDevice?.family === "mouse-aerox5-wireless"
      ? {
          dpiStages: store.activeShadow?.dpiStages,
          activeDpiIndex: store.activeShadow?.activeDpiIndex,
          rgbZones: [
            store.activeShadow?.rgbZones[0] ?? { r: 255, g: 107, b: 43 },
            store.activeShadow?.rgbZones[1] ?? { r: 34, g: 211, b: 238 },
            store.activeShadow?.rgbZones[2] ?? { r: 255, g: 107, b: 43 },
          ],
          batteryPercent: store.activeBattery?.percent ?? null,
          isCharging: store.activeBattery?.isCharging ?? false,
        }
      : undefined;

  const focusedNovaProState: NovaProStudioState | undefined =
    focusedDevice?.family === "headset-nova-pro"
      ? { status: store.activeNovaStatus, oledBitmap128x64: store.novaOledBitmap128x64 }
      : undefined;

  const focusedQckPrismState: QckPrismStudioState | undefined =
    focusedDevice?.family === "mousemat-qck-prism"
      ? { rgbZones: store.qckPrismRgbZones }
      : undefined;

  return (
    <WebGGStage theme={store.theme} accent={store.accent} quality={store.studioQuality}>
      {store.statusMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="webgg-status-banner"
          className="webgg-glass-card px-4 py-2.5 mb-3 flex items-center justify-between gap-3 text-xs"
        >
          <span>{store.statusMessage}</span>
          <button
            type="button"
            className="webgg-btn px-2 py-0.5"
            aria-label={store.locale === "tr" ? "Bildirimi Kapat" : "Dismiss Status"}
            onClick={store.clearStatusMessage}
          >
            ✕
          </button>
        </div>
      )}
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
          dirtyRam={store.dirtyRam}
          activeSlot={store.activeSlot}
          canUndo={store.canUndo}
          studioQuality={store.studioQuality}
          cameraPreset={store.cameraPreset}
          apexState={focusedApexState}
          mouseState={focusedMouseState}
          novaProState={focusedNovaProState}
          qckPrismState={focusedQckPrismState}
          pendingSiblingPrompt={store.pendingSiblingPrompt}
          onAuthorizeSibling={() => void store.authorizeSiblingPid()}
          onDismissSibling={store.dismissSiblingPrompt}
          showStudio3D={studio3dEnabled}
          onQualityChange={store.setStudioQuality}
          onCameraPresetChange={store.setCameraPreset}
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
          {studio3dEnabled && store.overviewMode === "desk" ? (
            <DeskStageOverview
              locale={store.locale}
              theme={store.theme}
              accent={store.accent}
              devices={store.devices}
              overviewMode={store.overviewMode}
              quality={store.studioQuality}
              activeScenePreset={store.activeScenePreset}
              streamingPolicy={store.streamingPolicy}
              apexState={store.deskApexState}
              mouseState={store.deskMouseState}
              novaProState={store.deskNovaProState}
              qckPrismState={store.deskQckPrismState}
              pendingSiblingPrompt={store.pendingSiblingPrompt}
              onAuthorizeSibling={() => void store.authorizeSiblingPid()}
              onDismissSibling={store.dismissSiblingPrompt}
              onOverviewModeChange={store.setOverviewMode}
              onQualityChange={store.setStudioQuality}
              onApplyScenePreset={(presetId) => void store.applyScenePreset(presetId)}
              onStreamingPolicyChange={store.setStreamingPolicy}
              onLocaleChange={store.setLocale}
              onThemeChange={store.setTheme}
              onAccentChange={store.setAccent}
              onConnectPrimary={() => void store.connectControlDevices()}
              onScanGranted={() => void store.scanGrantedDevices()}
              onSelectTransportMode={(id, mode) => void store.selectTransportMode(id, mode)}
              onPairSibling={(id) => void store.authorizeSiblingForLogicalDevice(id)}
              onOpenFocus={(id) => void store.openFocus(id)}
              onOpenDrawer={() => void store.openDrawer(!store.drawerOpen)}
              onFlushQueue={(id) => void store.flushSleepQueue(id)}
            />
          ) : (
            <BentoOverviewGrid
              locale={store.locale}
              theme={store.theme}
              accent={store.accent}
              devices={store.devices}
              allDevices={store.devices}
              activeNav={activeNav}
              overviewMode={studio3dEnabled ? store.overviewMode : "bento"}
              quality={store.studioQuality}
              activeScenePreset={store.activeScenePreset}
              streamingPolicy={store.streamingPolicy}
              pendingSiblingPrompt={store.pendingSiblingPrompt}
              onAuthorizeSibling={() => void store.authorizeSiblingPid()}
              onDismissSibling={store.dismissSiblingPrompt}
              onOverviewModeChange={studio3dEnabled ? store.setOverviewMode : undefined}
              onQualityChange={studio3dEnabled ? store.setStudioQuality : undefined}
              onApplyScenePreset={(presetId) => void store.applyScenePreset(presetId)}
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
            />
          )}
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
