import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
} from "@webgg/drivers";
import { OLED_HEIGHT, OLED_WIDTH, Oled128x40Buffer } from "@webgg/effects";
import { useState } from "react";
import {
  ApexAnalogAndOledPanel,
  MouseControlPanel,
  NovaProControlPanel,
  WebGGStage,
} from "../index.js";

const INITIAL_KEYS: readonly DecodedSchema19KeyState[] = Array.from({ length: 68 }, (_, idx) => ({
  physicalIndex: idx,
  actuationTenthsMm: idx === 16 || idx === 29 || idx === 30 || idx === 31 ? 4 : 20,
  rtEnabled: idx === 16 || idx === 29 || idx === 30 || idx === 31,
  rtTenthsMm: 2,
  protectionEnabled: true,
}));

const INITIAL_OLED = (() => {
  const b = new Oled128x40Buffer();
  b.drawRect(0, 0, OLED_WIDTH, OLED_HEIGHT, false, true);
  b.drawBitmapText5x7("WEBGG 0.4MM", 10, 16, true);
  return b.packVerticalPages640();
})();

const meta: Meta = {
  title: "webGG/Hardware Panels",
};
export default meta;

export const ApexProIsoUkShowcase: StoryObj = {
  render: () => {
    const [selected, setSelected] = useState<readonly string[]>(["W", "A", "S", "D"]);
    const [actMm, setActMm] = useState(4);
    const [rtOn, setRtOn] = useState(true);
    const [rtMm, setRtMm] = useState(2);
    const [oled, setOled] = useState(INITIAL_OLED);

    const mapped = INITIAL_KEYS.map((k) => {
      const desc = ISO_UK_TKL_88_KEYS.find(
        (d) => d.isAnalog && d.physicalIndex === k.physicalIndex,
      );
      if (desc && selected.includes(desc.id)) {
        return { ...k, actuationTenthsMm: actMm, rtEnabled: rtOn, rtTenthsMm: rtMm };
      }
      return k;
    });

    return (
      <WebGGStage theme="dark" accent="amber">
        <ApexAnalogAndOledPanel
          locale="tr"
          activeSlot={2}
          profileName="Default 1"
          selectedKeyIds={selected}
          keyStates={mapped}
          currentActuationTenthsMm={actMm}
          currentRtEnabled={rtOn}
          currentRtTenthsMm={rtMm}
          currentProtectionEnabled={true}
          rapidTapEnabled={true}
          oledBitmap640={oled}
          onSelectKeys={setSelected}
          onChangeSlot={() => undefined}
          onChangeActuation={setActMm}
          onChangeRapidTrigger={(e, s) => {
            setRtOn(e);
            setRtMm(s);
          }}
          onChangeProtection={() => undefined}
          onToggleRapidTap={() => undefined}
          onOledChange={setOled}
          onSendTemporaryOled={() => undefined}
          onRestoreOled={() => undefined}
        />
      </WebGGStage>
    );
  },
};

export const Aerox3HardwareReadPanel: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="cyan">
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
        requiresFirstWriteConfirm={false}
        allowVariableStages={true}
        minDpi={100}
        maxDpi={26000}
        supportedWirelessRatesHz={[4000, 2000, 1000, 500, 250, 125]}
        supportedWiredRatesHz={[1000, 500, 250, 125]}
        dpiStages={DEFAULT_AEROX3_STAGES.slice(0, 4)}
        activeDpiIndex={1}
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
    </WebGGStage>
  ),
};

export const Aerox5ShadowStatePanel: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="cyan">
      <MouseControlPanel
        locale="tr"
        displayName="Aerox 5 Wireless"
        firmware={null}
        battery={{
          connectionState: "connected",
          percent: 65,
          isCharging: false,
          rawStatus: 0,
          dockBatteryBars: null,
        }}
        firstWriteConfirmed={false}
        requiresFirstWriteConfirm={true}
        allowVariableStages={false}
        minDpi={100}
        maxDpi={18000}
        supportedWirelessRatesHz={[1000, 500, 250, 125]}
        supportedWiredRatesHz={[1000, 500, 250, 125]}
        dpiStages={DEFAULT_AEROX3_STAGES}
        activeDpiIndex={2}
        pollingWirelessHz={1000}
        pollingWiredHz={1000}
        rgbZones={DEFAULT_AEROX3_RGB}
        buttonSlots={null}
        onConfirmFirstWrite={() => undefined}
        onWriteDpiStages={() => undefined}
        onWritePollingRate={() => undefined}
        onWriteRgbZones={() => undefined}
        onCommitFlash={() => undefined}
      />
    </WebGGStage>
  ),
};

export const NovaProAcousticPanel: StoryObj = {
  render: () => (
    <WebGGStage theme="dark" accent="emerald">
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
          sidetoneLevel: 2,
          wheelVolumeByte: 40,
          eqBandsDb: [2, 3, 1, -1, 0, 2, 4, 3, 2, 1],
          autoOffMinutes: 30,
          micVolume: 90,
          micLedBrightness: 5,
          gainMode: "high",
        }}
        onSetAncMode={() => undefined}
        onSetSidetone={() => undefined}
        onChangeEqBands={() => undefined}
        onSetEqPreset={() => undefined}
        onSetGainMode={() => undefined}
      />
    </WebGGStage>
  ),
};
