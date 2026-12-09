export const AEROX3_POLLING_RATES_HZ: readonly [4000, 2000, 1000, 500, 250, 125] = [
  4000, 2000, 1000, 500, 250, 125,
];

export const AEROX3_BUTTON_SLOT_COUNT = 8;
export const AEROX3_BUTTON_SLOT_BYTES = 5;
export const AEROX3_BUTTON_MAP_MIN_BYTES = 1 + AEROX3_BUTTON_SLOT_COUNT * AEROX3_BUTTON_SLOT_BYTES;

const AEROX3_SLOT_NAMES: readonly string[] = [
  "Button 1 (Left)",
  "Button 2 (Right)",
  "Button 3 (Middle)",
  "Button 4 (Back)",
  "Button 5 (Forward)",
  "Button 6 (DPI)",
  "Scroll Up",
  "Scroll Down",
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
    case 0x51:
      return `Keyboard (${hexByte(param0)})`;
    case 0x61:
      return `Media (${hexByte(param0)})`;
    default:
      return `Unknown (${hexByte(actionCode)})`;
  }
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
