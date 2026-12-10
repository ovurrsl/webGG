import { isWebHidSupported } from "@webgg/transport";
import {
  ApexAnalogAndOledPanel,
  type ApexStudioState,
  AuditDiffUndoDrawer,
  BentoOverviewGrid,
  DeskStageOverview,
  DeviceFocusLayout,
  MouseControlPanel,
  type MouseStudioState,
  NovaProControlPanel,
  type NovaProStudioState,
  OnboardingHero,
  UnsupportedBrowserView,
  Wave3StudioPreviewPanel,
  WebGGStage,
} from "@webgg/ui";
import { useEffect } from "react";
import { useWebStore } from "./store/web-store.js";

export interface AppProps {
  readonly webHidSupportedOverride?: boolean;
}

export function App({ webHidSupportedOverride }: AppProps = {}) {
  const store = useWebStore();
  const webHidSupported = webHidSupportedOverride ?? isWebHidSupported();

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
      <WebGGStage theme={store.theme} accent={store.accent}>
        <UnsupportedBrowserView locale={store.locale} onLocaleChange={store.setLocale} />
      </WebGGStage>
    );
  }

  const focusedDevice = store.devices.find((d) => d.logicalId === store.focusedLogicalId) ?? null;

  const renderFocusedPanel = () => {
    if (!focusedDevice) return null;
    switch (focusedDevice.family) {
      case "keyboard-apex-pro-gen3": {
        const activeKey = store.decodedKeys[16] ?? store.decodedKeys[0];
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
            onSelectKeys={store.setSelectedKeys}
            onChangeSlot={(slot) => void store.changeApexSlot(slot)}
            onChangeActuation={(mm) => void store.updateApexActuation(mm)}
            onChangeRapidTrigger={(e, mm) => void store.updateApexRapidTrigger(e, mm)}
            onChangeProtection={(e) => void store.updateApexProtection(e)}
            onToggleRapidTap={(e) => void store.toggleApexRapidTap(e)}
            onOledChange={store.updateApexOled}
            onSendTemporaryOled={(b) => void store.sendTemporaryOled(b)}
            onRestoreOled={() => void store.restoreApexOled()}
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
            onConfirmFirstWrite={store.confirmMouseFirstWrite}
            onWriteDpiStages={store.writeMouseDpiStages}
            onWritePollingRate={store.writeMousePollingRate}
            onWriteRgbZones={store.writeMouseRgbZones}
            onCommitFlash={store.commitMouseFlash}
          />
        );
      }
      case "headset-nova-pro":
        return (
          <NovaProControlPanel
            locale={store.locale}
            status={store.activeNovaStatus}
            onSetAncMode={(mode) => void store.setNovaAncMode(mode)}
            onSetSidetone={(lvl) => void store.setNovaSidetone(lvl)}
            onChangeEqBands={(bands) => void store.setNovaEqBands(bands)}
            onSetEqPreset={(p) => void store.setNovaEqPreset(p)}
            onSetGainMode={(g) => void store.setNovaGainMode(g)}
          />
        );
      case "audio-arena-9":
      case "mousemat-qck-prism":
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

  const activeApexKey = store.decodedKeys[16] ?? store.decodedKeys[0];
  const focusedApexState: ApexStudioState | undefined =
    focusedDevice?.family === "keyboard-apex-pro-gen3"
      ? {
          selectedKeyIds: store.selectedKeyIds,
          keyStates: store.decodedKeys,
          currentActuationTenthsMm: activeApexKey?.actuationTenthsMm ?? 20,
          currentRtEnabled: activeApexKey?.rtEnabled ?? false,
          currentRtTenthsMm: activeApexKey?.rtTenthsMm ?? 2,
          currentProtectionEnabled: activeApexKey?.protectionEnabled ?? true,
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
    focusedDevice?.family === "headset-nova-pro" ? { status: store.activeNovaStatus } : undefined;

  return (
    <WebGGStage theme={store.theme} accent={store.accent}>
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
          dirtyRam={store.dirtyRam}
          activeSlot={store.activeSlot}
          canUndo={store.canUndo}
          studioQuality={store.studioQuality}
          cameraPreset={store.cameraPreset}
          apexState={focusedApexState}
          mouseState={focusedMouseState}
          novaProState={focusedNovaProState}
          pendingSiblingPrompt={store.pendingSiblingPrompt}
          onAuthorizeSibling={() => void store.authorizeSiblingPid()}
          onDismissSibling={store.dismissSiblingPrompt}
          onQualityChange={store.setStudioQuality}
          onCameraPresetChange={store.setCameraPreset}
          onLocaleChange={store.setLocale}
          onThemeChange={store.setTheme}
          onAccentChange={store.setAccent}
          onBackToBento={store.closeFocus}
          onSelectTransportMode={(m) => void store.selectTransportMode(focusedDevice.logicalId, m)}
          onPairSibling={() => void store.authorizeSiblingForLogicalDevice(focusedDevice.logicalId)}
          onOpenDrawer={() => void store.openDrawer(!store.drawerOpen)}
          onUndo={() => void store.undoTimeline()}
          onRevertRam={() => void store.revertApexRam()}
          onCommitFlash={() => void store.commitApexFlash()}
          onFlushQueue={() => void store.flushSleepQueue(focusedDevice.logicalId)}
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
          {store.overviewMode === "desk" ? (
            <DeskStageOverview
              locale={store.locale}
              theme={store.theme}
              accent={store.accent}
              devices={store.devices}
              overviewMode={store.overviewMode}
              quality={store.studioQuality}
              apexState={store.deskApexState}
              mouseState={store.deskMouseState}
              novaProState={store.deskNovaProState}
              pendingSiblingPrompt={store.pendingSiblingPrompt}
              onAuthorizeSibling={() => void store.authorizeSiblingPid()}
              onDismissSibling={store.dismissSiblingPrompt}
              onOverviewModeChange={store.setOverviewMode}
              onQualityChange={store.setStudioQuality}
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
              overviewMode={store.overviewMode}
              quality={store.studioQuality}
              pendingSiblingPrompt={store.pendingSiblingPrompt}
              onAuthorizeSibling={() => void store.authorizeSiblingPid()}
              onDismissSibling={store.dismissSiblingPrompt}
              onOverviewModeChange={store.setOverviewMode}
              onQualityChange={store.setStudioQuality}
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
