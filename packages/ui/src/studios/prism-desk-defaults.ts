import type { DeviceDeskPlacement } from "@webgg/effects";
import type { BentoDeviceCardItem } from "../chrome/ChromeViews.js";

export function buildDefaultDeskPlacements(
  devices: readonly BentoDeviceCardItem[],
): DeviceDeskPlacement[] {
  return devices.map((dev, idx) => {
    const isKeyboard = dev.family?.includes("keyboard");
    const isMousepad = dev.family?.includes("mousemat");
    const isMouse = dev.family?.includes("mouse") && !isMousepad;
    const isSpeaker = dev.family?.includes("audio") || dev.family?.includes("speaker");
    if (isMousepad) {
      return { logicalId: dev.logicalId, x: 140, y: 200, width: 720, height: 290 };
    }
    if (isKeyboard) {
      return { logicalId: dev.logicalId, x: 240, y: 255, width: 340, height: 155 };
    }
    if (isMouse) {
      return { logicalId: dev.logicalId, x: 640, y: 270, width: 135, height: 120 };
    }
    if (isSpeaker) {
      return { logicalId: dev.logicalId, x: 165, y: 45, width: 180, height: 140 };
    }
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      logicalId: dev.logicalId,
      x: 100 + col * 280,
      y: 70 + row * 190,
      width: 170,
      height: 125,
    };
  });
}
