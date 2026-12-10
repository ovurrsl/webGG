import { type DeviceFamilyId, type Locale, translate } from "@webgg/core";
import type {
  HardwareStudio3DCanvasProps,
  HardwareStudioSummary,
  StudioCameraPreset,
  StudioDeskDeviceItem,
  StudioQualityTier,
} from "./types.js";

function isWave3Family(family: DeviceFamilyId | null): boolean {
  return family === "audio-arena-9";
}

function getPresetLabel(locale: Locale, preset: StudioCameraPreset): string {
  switch (preset) {
    case "overview":
      return translate(locale, "web.presetOverview");
    case "xray":
      return translate(locale, "web.presetXray");
    case "oled":
      return translate(locale, "web.presetOled");
    case "underside":
      return translate(locale, "web.presetUnderside");
  }
}

function getQualityLabel(locale: Locale, quality: StudioQualityTier): string {
  switch (quality) {
    case "ultra":
      return translate(locale, "web.qualityUltra");
    case "balanced":
      return translate(locale, "web.qualityBalanced");
    case "eco":
      return translate(locale, "web.qualityEco");
  }
}

function formatDeviceTelemetry(locale: Locale, device: StudioDeskDeviceItem): string {
  const battery =
    device.batteryPercent !== null && device.batteryPercent !== undefined
      ? `${device.batteryPercent}%${device.isCharging ? " ⚡" : ""}`
      : locale === "tr"
        ? "Kablolu / Hazır"
        : "Wired / Ready";
  return `${device.displayName} · ${battery}`;
}

export function buildHardwareStudioSummary(
  props: Pick<
    HardwareStudio3DCanvasProps,
    | "locale"
    | "mode"
    | "quality"
    | "cameraPreset"
    | "focusedDevice"
    | "deskDevices"
    | "apexState"
    | "mouseState"
    | "novaProState"
    | "qckPrismState"
    | "ariaLabel"
  >,
): HardwareStudioSummary {
  const locale = props.locale;
  const quality: StudioQualityTier = props.quality ?? "balanced";
  const cameraPreset: StudioCameraPreset = props.cameraPreset ?? "overview";
  const deskDevices = props.deskDevices ?? [];
  const focused = props.focusedDevice ?? deskDevices[0] ?? null;

  const presetLabel = getPresetLabel(locale, cameraPreset);
  const qualityLabel = getQualityLabel(locale, quality);
  const focusedFamily = focused?.family ?? null;
  const isWave3ReadOnly =
    Boolean(focused?.isWave3ReadOnly) ||
    isWave3Family(focusedFamily) ||
    (props.mode === "desk" &&
      deskDevices.some((d) => Boolean(d.isWave3ReadOnly) || isWave3Family(d.family)));

  const wave3BadgeLabel = isWave3ReadOnly ? translate(locale, "web.wave3PreviewBadge") : null;

  const focusedTitle =
    props.mode === "desk"
      ? `${translate(locale, "web.viewDesk3d")} (${deskDevices.length})`
      : (focused?.displayName ?? translate(locale, "web.viewDesk3d"));

  const telemetryLines: string[] = [];

  if (props.mode === "desk") {
    for (const dev of deskDevices) {
      telemetryLines.push(formatDeviceTelemetry(locale, dev));
    }
    if (deskDevices.length === 0) {
      telemetryLines.push(
        locale === "tr"
          ? "QcK Prism XL Studio Masası · Cihaz bekleniyor"
          : "QcK Prism XL Studio Desk · Waiting for devices",
      );
    }
  } else if (focused) {
    telemetryLines.push(formatDeviceTelemetry(locale, focused));
    if (focused.family === "keyboard-apex-pro-gen3" && props.apexState) {
      const mm = ((props.apexState.currentActuationTenthsMm ?? 20) / 10).toFixed(1);
      const selectedCount = props.apexState.selectedKeyIds?.length ?? 0;
      const rtSuffix = props.apexState.currentRtEnabled
        ? ` · RT ${((props.apexState.currentRtTenthsMm ?? 2) / 10).toFixed(1)} mm`
        : "";
      telemetryLines.push(
        locale === "tr"
          ? `Actuation ${mm} mm${rtSuffix} · ${selectedCount} tuş seçili`
          : `Actuation ${mm} mm${rtSuffix} · ${selectedCount} keys selected`,
      );
    } else if (
      (focused.family === "mouse-aerox3-gen2" || focused.family === "mouse-aerox5-wireless") &&
      props.mouseState
    ) {
      const stages = props.mouseState.dpiStages ?? [];
      const activeIdx = props.mouseState.activeDpiIndex ?? 0;
      const activeStage = stages[activeIdx];
      if (activeStage) {
        telemetryLines.push(`CPI ${activeStage.x} (Stage #${activeIdx + 1})`);
      }
    } else if (focused.family === "headset-nova-pro" && props.novaProState?.status) {
      const st = props.novaProState.status;
      telemetryLines.push(
        `HS ${st.headsetBatteryBars}/8 · Dock ${st.dockBatteryBars}/8 · ANC ${st.ancMode.toUpperCase()}`,
      );
    } else if (focused.family === "mousemat-qck-prism" && props.qckPrismState?.rgbZones) {
      const [z0, z1] = props.qckPrismState.rgbZones;
      telemetryLines.push(`Z1 rgb(${z0.r},${z0.g},${z0.b}) · Z2 rgb(${z1.r},${z1.g},${z1.b})`);
    }
  }

  const defaultAriaLabel =
    props.mode === "desk"
      ? locale === "tr"
        ? `3B Masa Stüdyosu: ${deskDevices.length} cihaz, kamera ${presetLabel}, kalite ${qualityLabel}`
        : `3D Desk Studio: ${deskDevices.length} devices, camera ${presetLabel}, quality ${qualityLabel}`
      : locale === "tr"
        ? `3B Donanım Önizleme (${focusedTitle}): kamera ${presetLabel}, kalite ${qualityLabel}${wave3BadgeLabel ? `, ${wave3BadgeLabel}` : ""}`
        : `3D Hardware Preview (${focusedTitle}): camera ${presetLabel}, quality ${qualityLabel}${wave3BadgeLabel ? `, ${wave3BadgeLabel}` : ""}`;

  return {
    mode: props.mode,
    quality,
    cameraPreset,
    presetLabel,
    qualityLabel,
    deviceCount: props.mode === "desk" ? deskDevices.length : focused ? 1 : 0,
    focusedTitle,
    focusedFamily,
    isWave3ReadOnly,
    wave3BadgeLabel,
    telemetryLines,
    ariaLabel: props.ariaLabel ?? defaultAriaLabel,
  };
}
