import type { DpiStageRecord } from "../storage/migrations.js";

export const AEROX3_POLLING_RATES_HZ: readonly [4000, 2000, 1000, 500, 250, 125] = [
  4000, 2000, 1000, 500, 250, 125,
];

export const AEROX3_BUTTON_SLOT_COUNT = 8;
export const AEROX5_BUTTON_SLOT_COUNT = 11;
export const AEROX3_BUTTON_SLOT_BYTES = 5;
export const AEROX3_BUTTON_MAP_MIN_BYTES = 1 + AEROX3_BUTTON_SLOT_COUNT * AEROX3_BUTTON_SLOT_BYTES;
export const AEROX5_BUTTON_MAP_MIN_BYTES = 1 + AEROX5_BUTTON_SLOT_COUNT * AEROX3_BUTTON_SLOT_BYTES;

export const AEROX3_SLOT_NAMES: readonly string[] = [
  "Button 1 (Left)",
  "Button 2 (Right)",
  "Button 3 (Middle)",
  "Button 4 (Back)",
  "Button 5 (Forward)",
  "Button 6 (DPI)",
  "Scroll Up",
  "Scroll Down",
];

export const AEROX5_SLOT_NAMES: readonly string[] = [
  "Button 1 (Left)",
  "Button 2 (Right)",
  "Button 3 (Middle)",
  "Button 4 (Back)",
  "Button 5 (Forward)",
  "Button 6 (DPI)",
  "Button 7 (Flick Up)",
  "Button 8 (Flick Down)",
  "Button 9 (Sniper)",
  "Scroll Up",
  "Scroll Down",
];

export interface CommonHidKeyBinding {
  readonly actionCode: 0x51 | 0x61;
  readonly hidCode: number;
  readonly label: string;
  readonly category: "keyboard" | "media";
}

export const COMMON_HID_KEY_BINDINGS: readonly CommonHidKeyBinding[] = [
  { actionCode: 0x51, hidCode: 0x28, label: "Enter", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x29, label: "Escape", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x2c, label: "Space", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x2b, label: "Tab", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x2a, label: "Backspace", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0xe1, label: "Left Shift", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0xe0, label: "Left Ctrl", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0xe2, label: "Left Alt", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x04, label: "Key A", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x06, label: "Key C", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x19, label: "Key V", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x1b, label: "Key X", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x1d, label: "Key Z", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x15, label: "Key R", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x09, label: "Key F", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x0a, label: "Key G", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x3a, label: "F1", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x3b, label: "F2", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x3c, label: "F3", category: "keyboard" },
  { actionCode: 0x51, hidCode: 0x3d, label: "F4", category: "keyboard" },
  { actionCode: 0x61, hidCode: 0xe9, label: "Volume Up", category: "media" },
  { actionCode: 0x61, hidCode: 0xea, label: "Volume Down", category: "media" },
  { actionCode: 0x61, hidCode: 0xe2, label: "Mute", category: "media" },
  { actionCode: 0x61, hidCode: 0xcd, label: "Play / Pause", category: "media" },
  { actionCode: 0x61, hidCode: 0xb5, label: "Next Track", category: "media" },
  { actionCode: 0x61, hidCode: 0xb6, label: "Previous Track", category: "media" },
  { actionCode: 0x61, hidCode: 0xb7, label: "Stop", category: "media" },
];

export interface Aerox3PollingReply {
  readonly opcode: 0xab | 0xeb;
  readonly wirelessCode: number;
  readonly wiredCode: number;
  readonly wirelessHz: number;
  readonly wiredHz: number;
}

export interface Aerox3ButtonSlotBinding {
  readonly slotIndex: number;
  readonly slotName: string;
  readonly actionCode: number;
  readonly actionName: string;
  readonly paramBytes: readonly [number, number, number, number];
  readonly rawBytes: readonly [number, number, number, number, number];
}

export interface Aerox3ButtonMapReply {
  readonly opcode: 0xaa | 0xea;
  readonly slots: readonly Aerox3ButtonSlotBinding[];
}

export interface Aerox3DpiReadback {
  readonly opcode: 0xad | 0xed;
  readonly activeIndex: number;
  readonly stages: readonly DpiStageRecord[];
}

export type AsyncHardwareEvent =
  | {
      readonly kind: "battery";
      readonly rawStatus: number;
      readonly percent: number | null;
      readonly isCharging: boolean;
    }
  | { readonly kind: "dpiStageChanged"; readonly activeIndex: number }
  | { readonly kind: "pollingChanged"; readonly profileIndex: number }
  | { readonly kind: "wirelessConnection"; readonly connected: boolean };

function hexByte(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(2, "0")}`;
}

export function describeAerox3ButtonAction(actionCode: number, param0 = 0): string {
  switch (actionCode) {
    case 0x00:
      return "Disabled";
    case 0x01:
      return "Left Click";
    case 0x02:
      return "Right Click";
    case 0x03:
      return "Middle Click";
    case 0x04:
      return "Button 4 (Back)";
    case 0x05:
      return "Button 5 (Forward)";
    case 0x06:
      return "Button 6";
    case 0x30:
      return "DPI Cycle";
    case 0x31:
      return "Scroll Up";
    case 0x32:
      return "Scroll Down";
    case 0x51: {
      const known = COMMON_HID_KEY_BINDINGS.find(
        (b) => b.actionCode === 0x51 && b.hidCode === param0,
      );
      return known
        ? `Keyboard (${known.label} · ${hexByte(param0)})`
        : `Keyboard (${hexByte(param0)})`;
    }
    case 0x61: {
      const known = COMMON_HID_KEY_BINDINGS.find(
        (b) => b.actionCode === 0x61 && b.hidCode === param0,
      );
      return known ? `Media (${known.label} · ${hexByte(param0)})` : `Media (${hexByte(param0)})`;
    }
    default:
      return `Unknown (${hexByte(actionCode)})`;
  }
}

function buildDefaultButtonSlots(
  slotNames: readonly string[],
  actionCodes: readonly number[],
): readonly Aerox3ButtonSlotBinding[] {
  return slotNames.map((slotName, slotIndex) => {
    const actionCode = actionCodes[slotIndex] ?? 0x00;
    return {
      slotIndex,
      slotName,
      actionCode,
      actionName: describeAerox3ButtonAction(actionCode, 0),
      paramBytes: [0, 0, 0, 0],
      rawBytes: [actionCode, 0, 0, 0, 0],
    };
  });
}

export const DEFAULT_AEROX3_BUTTON_SLOTS: readonly Aerox3ButtonSlotBinding[] =
  buildDefaultButtonSlots(AEROX3_SLOT_NAMES, [0x01, 0x02, 0x03, 0x04, 0x05, 0x30, 0x31, 0x32]);

export const DEFAULT_AEROX5_BUTTON_SLOTS: readonly Aerox3ButtonSlotBinding[] =
  buildDefaultButtonSlots(
    AEROX5_SLOT_NAMES,
    [0x01, 0x02, 0x03, 0x04, 0x05, 0x30, 0x00, 0x00, 0x00, 0x31, 0x32],
  );

export type MouseButtonSlotWriteInput = Pick<Aerox3ButtonSlotBinding, "actionCode" | "paramBytes">;

export function buildMouseButtonSlotBindings(
  slotNames: readonly string[],
  slots: readonly MouseButtonSlotWriteInput[],
): Aerox3ButtonSlotBinding[] {
  return slots.map((s, idx) => {
    const code = s.actionCode & 0xff;
    const p0 = (s.paramBytes[0] ?? 0) & 0xff;
    const p1 = (s.paramBytes[1] ?? 0) & 0xff;
    const p2 = (s.paramBytes[2] ?? 0) & 0xff;
    const p3 = (s.paramBytes[3] ?? 0) & 0xff;
    return {
      slotIndex: idx,
      slotName: slotNames[idx] ?? `Slot ${idx}`,
      actionCode: code,
      actionName: describeAerox3ButtonAction(code, p0),
      paramBytes: [p0, p1, p2, p3],
      rawBytes: [code, p0, p1, p2, p3],
    };
  });
}

export function encodeMouseButtonMapPayload(
  opcode: 0x2a | 0x6a,
  slots: readonly MouseButtonSlotWriteInput[],
): Uint8Array {
  if (slots.length !== AEROX3_BUTTON_SLOT_COUNT && slots.length !== AEROX5_BUTTON_SLOT_COUNT) {
    throw new Error(
      `Mouse button map requires ${AEROX3_BUTTON_SLOT_COUNT} or ${AEROX5_BUTTON_SLOT_COUNT} slots, received ${slots.length}.`,
    );
  }
  const hasLeftClick = slots.some((s) => (s.actionCode & 0xff) === 0x01);
  if (!hasLeftClick) {
    throw new Error("At least one mouse button slot must retain Left Click (0x01).");
  }
  const out = new Uint8Array(1 + slots.length * AEROX3_BUTTON_SLOT_BYTES);
  out[0] = opcode;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot) continue;
    const base = 1 + i * AEROX3_BUTTON_SLOT_BYTES;
    out[base] = slot.actionCode & 0xff;
    out[base + 1] = (slot.paramBytes[0] ?? 0) & 0xff;
    out[base + 2] = (slot.paramBytes[1] ?? 0) & 0xff;
    out[base + 3] = (slot.paramBytes[2] ?? 0) & 0xff;
    out[base + 4] = (slot.paramBytes[3] ?? 0) & 0xff;
  }
  return out;
}

export function encodeLittleEndian24(ms: number): readonly [number, number, number] {
  const clamped = Math.max(0, Math.min(0xffffff, Math.round(ms)));
  return [clamped & 0xff, (clamped >> 8) & 0xff, (clamped >> 16) & 0xff];
}

export function parseAerox3PollingReply(data: Uint8Array): Aerox3PollingReply {
  if (data.byteLength < 3) {
    throw new Error(`Aerox 3 polling reply too short (${data.byteLength} B; need >= 3 B).`);
  }
  const opcode = data[0];
  if (opcode !== 0xab && opcode !== 0xeb) {
    throw new Error(
      `Unexpected Aerox 3 polling reply opcode ${hexByte(opcode ?? 0)} (expected 0xAB or 0xEB).`,
    );
  }
  const wirelessCode = data[1] ?? -1;
  const wiredCode = data[2] ?? -1;
  const wirelessHz = AEROX3_POLLING_RATES_HZ[wirelessCode];
  const wiredHz = AEROX3_POLLING_RATES_HZ[wiredCode];
  if (wirelessHz === undefined || wiredHz === undefined) {
    throw new Error(
      `Invalid Aerox 3 polling rate code (wireless=${hexByte(wirelessCode)}, wired=${hexByte(wiredCode)}; valid 0x00..0x05).`,
    );
  }
  return {
    opcode,
    wirelessCode,
    wiredCode,
    wirelessHz,
    wiredHz,
  };
}

export function parseAerox3ButtonMapReply(data: Uint8Array): Aerox3ButtonMapReply {
  if (data.byteLength < AEROX3_BUTTON_MAP_MIN_BYTES) {
    throw new Error(
      `Aerox 3 button map reply too short (${data.byteLength} B; need >= ${AEROX3_BUTTON_MAP_MIN_BYTES} B).`,
    );
  }
  const opcode = data[0];
  if (opcode !== 0xaa && opcode !== 0xea) {
    throw new Error(
      `Unexpected Aerox 3 button map reply opcode ${hexByte(opcode ?? 0)} (expected 0xAA or 0xEA).`,
    );
  }

  const slots: Aerox3ButtonSlotBinding[] = [];
  for (let i = 0; i < AEROX3_BUTTON_SLOT_COUNT; i++) {
    const base = 1 + i * AEROX3_BUTTON_SLOT_BYTES;
    const b0 = data[base] ?? 0;
    const b1 = data[base + 1] ?? 0;
    const b2 = data[base + 2] ?? 0;
    const b3 = data[base + 3] ?? 0;
    const b4 = data[base + 4] ?? 0;
    slots.push({
      slotIndex: i,
      slotName: AEROX3_SLOT_NAMES[i] ?? `Slot ${i}`,
      actionCode: b0,
      actionName: describeAerox3ButtonAction(b0, b1),
      paramBytes: [b1, b2, b3, b4],
      rawBytes: [b0, b1, b2, b3, b4],
    });
  }

  return { opcode, slots };
}

export function parseAerox3DpiReply(data: Uint8Array): Aerox3DpiReadback {
  if (data.byteLength < 3) {
    throw new Error(`Aerox 3 DPI reply too short (${data.byteLength} B; need >= 3 B).`);
  }
  const opcode = data[0];
  if (opcode !== 0xad && opcode !== 0xed) {
    throw new Error(
      `Unexpected Aerox 3 DPI reply opcode ${hexByte(opcode ?? 0)} (expected 0xAD or 0xED).`,
    );
  }
  const count = data[1] ?? 0;
  if (count < 1 || count > 5) {
    throw new Error(`Invalid Aerox 3 DPI stage count ${count} (expected 1..5).`);
  }
  const activeIndex = data[2] ?? -1;
  if (activeIndex < 0 || activeIndex >= count) {
    throw new Error(`Invalid Aerox 3 active DPI index ${activeIndex} for ${count} stages.`);
  }
  const minBytes = 3 + count * 5;
  if (data.byteLength < minBytes) {
    throw new Error(
      `Aerox 3 DPI reply too short (${data.byteLength} B; need >= ${minBytes} B for ${count} stages).`,
    );
  }

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const stages: DpiStageRecord[] = [];
  for (let i = 0; i < count; i++) {
    const base = 3 + i * 5;
    const x = view.getUint16(base, true);
    const y = view.getUint16(base + 2, true);
    const lod = data[base + 4] ?? 0;
    if (x < 100 || x > 26000 || y < 100 || y > 26000) {
      throw new Error(`Aerox 3 DPI stage ${i} out of 100..26000 range (x=${x}, y=${y}).`);
    }
    stages.push({ x, y, lod });
  }

  return { opcode, activeIndex, stages };
}

export function parseAsyncHardwareEvent(data: Uint8Array): AsyncHardwareEvent | null {
  if (data.byteLength < 2) {
    return null;
  }
  const opcode = data[0];
  const arg1 = data[1] ?? 0;
  switch (opcode) {
    case 0x12: {
      const rawPercent = data[2];
      const percent = rawPercent !== undefined && rawPercent <= 100 ? rawPercent : null;
      return {
        kind: "battery",
        rawStatus: arg1,
        percent,
        isCharging: arg1 === 1 || Boolean(arg1 & 0x80),
      };
    }
    case 0x2e:
      return { kind: "dpiStageChanged", activeIndex: arg1 };
    case 0x2f:
      return { kind: "pollingChanged", profileIndex: arg1 };
    case 0x3c:
      return { kind: "wirelessConnection", connected: arg1 === 0x01 };
    default:
      return null;
  }
}
