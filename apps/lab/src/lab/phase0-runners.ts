import {
  type ChannelGate,
  classifyBatteryReply,
  computeSeededCrc32Ieee,
  type ExclusiveChannelSession,
  encodeSenseiRivalDpiPayload,
  encodeSenseiRivalSerialRead,
  extractIsoUkKeyMappingInspection,
  isApexWirelessSleepNackFrame,
  isWirelessSleepNackFrame,
  type PrimaryKeyMappingEntry,
  parseAerox3ButtonMapReply,
  parseAerox3PollingReply,
  parseSenseiRivalBatteryReply,
  parseSenseiRivalClickResponseReply,
  parseSenseiRivalColorReply,
  parseSenseiRivalConnectionReply,
  parseSenseiRivalDpiReply,
  parseSenseiRivalFirmwareReply,
  parseSenseiRivalFlagReply,
  parseSenseiRivalHighEfficiencyReply,
  parseSenseiRivalLedIndicatorReply,
  parseSenseiRivalModelReply,
  parseSenseiRivalPerfReply,
  parseSenseiRivalScrollJumpReply,
  parseSenseiRivalSerialReply,
  parseSenseiRivalSleepTimerReply,
  resolveSenseiRivalIdentity,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
  type WebGGLocalStore,
} from "@webgg/core";
import { detectDualSenseTransportFromSummary, type ITransport } from "@webgg/transport";

export function toHex(bytes: Uint8Array, maxBytes = 24): string {
  const slice = bytes.subarray(0, maxBytes);
  const body = [...slice].map((b) => b.toString(16).padStart(2, "0")).join(" ");
  return bytes.byteLength > maxBytes ? `${body} ... (${bytes.byteLength}B)` : body;
}

export interface RunnerResult {
  readonly ok: boolean;
  readonly summary: string;
  readonly hex?: string;
}

const POLLING_RATE_MAP: ReadonlyMap<number, number> = new Map([
  [4000, 0x00],
  [2000, 0x01],
  [1000, 0x02],
  [500, 0x03],
  [250, 0x04],
  [125, 0x05],
]);

/** 68 analog HID usages from verified Apex Pro Gen 3 live command space (sorted ascending). */
const APEX_GEN3_ANALOG_USAGES: readonly number[] = [
  4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
  30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54,
  55, 56, 57, 100, 135, 136, 137, 138, 139, 224, 225, 226, 227, 228, 229, 230, 231, 240,
];

function isUnsolicitedRgbHeartbeat(data: Uint8Array): boolean {
  const b0 = data[0] ?? 0;
  return b0 === 0x61 || b0 === 0x21;
}

function isLikelyPrintableAsciiPrefix(data: Uint8Array): boolean {
  const b0 = data[0] ?? 0;
  const b1 = data[1] ?? 0;
  return b0 >= 0x30 && b0 <= 0x39 && b1 >= 0x20 && b1 <= 0x7e;
}

function formatPrimaryKeyMatches(matches: readonly PrimaryKeyMappingEntry[]): string {
  if (matches.length === 0) return "none";
  return matches
    .map(
      (entry) =>
        `idx${entry.physicalIndex} (${entry.isAnalog ? "analog" : "digital"}, fn 0x${entry.fnCode.toString(16)}, key 0x${entry.primaryKey.toString(16)})`,
    )
    .join(", ");
}

export async function runAerox3FirmwareTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0xd0 : 0x90;
  const expectedInputReportId = summary.input?.reportId;

  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([cmd, 0x00]),
    expectedOpcode: cmd,
    timeoutMs: 1500,
    matcher: (frame) => {
      if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
        return false;
      }
      if (isUnsolicitedRgbHeartbeat(frame.data)) return false;
      const b0 = frame.data[0] ?? 0;
      return b0 === cmd || isLikelyPrintableAsciiPrefix(frame.data);
    },
  });

  const echoed = reply.data[0] === cmd;
  const start = echoed ? 1 : 0;
  const window = reply.data.subarray(start, start + 12);
  const nul = window.indexOf(0x00);
  const ascii = new TextDecoder("ascii").decode(nul === -1 ? window : window.subarray(0, nul));
  return {
    ok: true,
    summary: `A3-01 Firmware: "${ascii}"`,
    hex: toHex(reply.data, 16),
  };
}

export async function runAerox3BatteryTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0xd2 : 0x92;
  const expectedInputReportId = summary.input?.reportId;

  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([cmd]),
    expectedOpcode: cmd,
    timeoutMs: 1500,
    matcher: (frame) => {
      if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
        return false;
      }
      if (isUnsolicitedRgbHeartbeat(frame.data)) return false;
      if (isWireless && isWirelessSleepNackFrame(frame, expectedInputReportId)) return true;
      const b0 = frame.data[0] ?? 0;
      const b1 = frame.data[1] ?? 0;
      if (b0 === cmd) return true;
      // Accept un-echoed [status, level] where status is small (0..15) and level is 0..100 or 0xFF
      return b0 <= 0x0f && (b1 <= 100 || b1 === 0xff);
    },
  });

  if (isWireless && isWirelessSleepNackFrame(reply, expectedInputReportId)) {
    return {
      ok: true,
      summary: "A3-02 Battery: SLEEPING (0x40 0xFF)",
      hex: toHex(reply.data, 12),
    };
  }

  const parsed = classifyBatteryReply("mouse-aerox3-gen2", reply.data);
  const ok = parsed.kind !== "invalid";
  const text =
    parsed.kind === "sleeping"
      ? "A3-02 Battery: SLEEPING (NACK 0xFF)"
      : parsed.kind === "ok"
        ? `A3-02 Battery: ${parsed.percent}% (rawStatus=0x${parsed.rawStatus.toString(16)})`
        : `A3-02 Battery INVALID: ${parsed.reason}`;
  return { ok, summary: text, hex: toHex(reply.data, 12) };
}

export async function runAerox3ProbeReadback(
  transport: ITransport,
  gate: ChannelGate,
  baseOpcode: 0xab | 0xaa,
  label: string,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? baseOpcode | 0x40 : baseOpcode;
  const expectedInputReportId = summary.input?.reportId;

  // Strictly match echoed opcode (or wireless sleep NACK) so unsolicited RGB heartbeats never match!
  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([cmd]),
    expectedOpcode: cmd,
    timeoutMs: 1200,
    matcher: (frame) => {
      if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
        return false;
      }
      if (isUnsolicitedRgbHeartbeat(frame.data)) return false;
      if (isWireless && isWirelessSleepNackFrame(frame, expectedInputReportId)) return true;
      return frame.data[0] === cmd;
    },
  });

  if (isWireless && isWirelessSleepNackFrame(reply, expectedInputReportId)) {
    return {
      ok: true,
      summary: `${label}: SLEEPING (0x40 0xFF)`,
      hex: toHex(reply.data, 12),
    };
  }

  if (baseOpcode === 0xab) {
    try {
      const parsed = parseAerox3PollingReply(reply.data);
      return {
        ok: true,
        summary: `${label} Polling: wireless=${parsed.wirelessHz}Hz, wired=${parsed.wiredHz}Hz (opcode 0x${cmd.toString(16)})`,
        hex: toHex(reply.data, 32),
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ok: true,
        summary: `${label} replied (opcode 0x${cmd.toString(16)}, ${reply.data.byteLength} B; undecoded: ${detail})`,
        hex: toHex(reply.data, 32),
      };
    }
  }

  try {
    const parsed = parseAerox3ButtonMapReply(reply.data);
    const slotsText = parsed.slots
      .map((slot) => `S${slot.slotIndex + 1}:${slot.actionName}`)
      .join(", ");
    return {
      ok: true,
      summary: `${label} Buttons (${parsed.slots.length} slots): ${slotsText}`,
      hex: toHex(reply.data, 44),
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: true,
      summary: `${label} replied (opcode 0x${cmd.toString(16)}, ${reply.data.byteLength} B; undecoded: ${detail})`,
      hex: toHex(reply.data, 44),
    };
  }
}

function tryDecodeAerox3DpiReply(data: Uint8Array): string | null {
  if (data.byteLength < 8) return null;
  const count = data[1] ?? 0;
  const activeIdx = data[2] ?? -1;
  if (count < 1 || count > 5 || activeIdx < 0 || activeIdx >= count) return null;
  if (data.byteLength < 3 + count * 5) return null;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const stages: string[] = [];
  for (let i = 0; i < count; i++) {
    const base = 3 + i * 5;
    const x = view.getUint16(base, true);
    const y = view.getUint16(base + 2, true);
    if (x < 100 || x > 26000 || x % 50 !== 0 || y < 100 || y > 26000 || y % 50 !== 0) {
      return null;
    }
    const label = x === y ? `${x}` : `${x}x${y}`;
    stages.push(i === activeIdx ? `${label}*` : label);
  }
  return `active=#${activeIdx + 1}, stages=[${stages.join(" / ")}]`;
}

export async function runAerox3DpiReadProbe(
  transport: ITransport,
  gate: ChannelGate,
  timeoutMs = 1200,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0xed : 0xad;
  const expectedInputReportId = summary.input?.reportId;

  let reply: Awaited<ReturnType<ChannelGate["sendAndAwait"]>>;
  try {
    reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs,
      matcher: (frame) => {
        if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
          return false;
        }
        if (isUnsolicitedRgbHeartbeat(frame.data)) return false;
        if (isWireless && isWirelessSleepNackFrame(frame, expectedInputReportId)) return true;
        return frame.data[0] === cmd;
      },
    });
  } catch (err) {
    if (err instanceof Error && /HID reply timeout/i.test(err.message)) {
      return {
        ok: true,
        summary: "A3-04b no reply / write-only DPI",
      };
    }
    throw err;
  }

  if (isWireless && isWirelessSleepNackFrame(reply, expectedInputReportId)) {
    return {
      ok: true,
      summary: "A3-04b DPI Readback: SLEEPING (0x40 0xFF)",
      hex: toHex(reply.data, 12),
    };
  }

  const decoded = tryDecodeAerox3DpiReply(reply.data);
  const hex = toHex(reply.data, 32);
  if (decoded !== null) {
    return {
      ok: true,
      summary: `A3-04b DPI Readback (opcode 0x${cmd.toString(16)}): ${decoded}`,
      hex,
    };
  }
  return {
    ok: true,
    summary: `A3-04b DPI Readback replied (opcode 0x${cmd.toString(16)}, ${reply.data.byteLength} B): ${hex}`,
    hex,
  };
}

export async function runAerox3RamDpiTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1890;
  const cmd = isWireless ? 0x6d : 0x2d;

  // 5 standard presets (400/800/1600/2400/3200), active index 1 (800 DPI), LOD 0, NO Flash Save!
  const presets = [400, 800, 1600, 2400, 3200];
  const bytes: number[] = [cmd, 5, 1];
  for (const dpi of presets) {
    bytes.push(dpi & 0xff, (dpi >> 8) & 0xff, dpi & 0xff, (dpi >> 8) & 0xff, 0x00);
  }

  await gate.sendNoReply({
    reportType: "output",
    payload: new Uint8Array(bytes),
    settleDelayMs: 50,
  });
  return {
    ok: true,
    summary:
      "A3-05 Sent RAM-only 5-stage DPI (400/800*/1600/2400/3200, NO 11/51 Save). Power-cycle mouse to confirm volatility.",
    hex: toHex(new Uint8Array(bytes), 28),
  };
}

export async function runAerox3PollingWriteTest(
  transport: ITransport,
  gate: ChannelGate,
  wirelessHz = 1000,
  wiredHz = 1000,
  options?: { readonly verifyAndRestoreOriginal?: boolean },
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0x6b : 0x2b;
  const readCmd = isWireless ? 0xeb : 0xab;
  const expectedInputReportId = summary.input?.reportId;
  const cappedWiredHz = Math.min(1000, wiredHz);

  const sendSingleWrite = async (wHz: number, wdHz: number): Promise<Uint8Array> => {
    const wirelessByte = POLLING_RATE_MAP.get(wHz);
    const wiredByte = POLLING_RATE_MAP.get(wdHz);
    if (wirelessByte === undefined || wiredByte === undefined) {
      throw new Error(`Unsupported polling rate (${wHz}/${wdHz} Hz).`);
    }
    const payload = new Uint8Array([cmd, wirelessByte, wiredByte]);
    await gate.sendNoReply({
      reportType: "output",
      payload,
      settleDelayMs: 300,
    });
    return payload;
  };

  if (!options?.verifyAndRestoreOriginal) {
    const payload = await sendSingleWrite(wirelessHz, cappedWiredHz);
    return {
      ok: true,
      summary: `A3-06 Polling rate written (wireless=${wirelessHz}Hz, wired=${cappedWiredHz}Hz, 300ms settle OK).`,
      hex: toHex(payload, 4),
    };
  }

  return gate.runExclusive(async (session) => {
    const readPolling = async () =>
      session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([readCmd]),
        expectedOpcode: readCmd,
        timeoutMs: 1500,
        matcher: (frame) => {
          if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
            return false;
          }
          if (isUnsolicitedRgbHeartbeat(frame.data)) return false;
          if (isWireless && isWirelessSleepNackFrame(frame, expectedInputReportId)) return true;
          return frame.data[0] === readCmd;
        },
      });

    const origReply = await readPolling();
    if (isWireless && isWirelessSleepNackFrame(origReply, expectedInputReportId)) {
      return {
        ok: true,
        summary: "A3-06 Polling Write skipped: SLEEPING (0x40 0xFF)",
        hex: toHex(origReply.data, 12),
      };
    }

    const orig = parseAerox3PollingReply(origReply.data);
    const targetWirelessHz =
      orig.wirelessHz === wirelessHz ? (wirelessHz === 1000 ? 500 : 1000) : wirelessHz;
    const targetWirelessByte = POLLING_RATE_MAP.get(targetWirelessHz);
    const wiredByte = POLLING_RATE_MAP.get(cappedWiredHz);
    if (targetWirelessByte === undefined || wiredByte === undefined) {
      throw new Error(`Unsupported polling rate (${targetWirelessHz}/${cappedWiredHz} Hz).`);
    }

    const payload = new Uint8Array([cmd, targetWirelessByte, wiredByte]);
    const restorePayload = new Uint8Array([cmd, orig.wirelessCode, orig.wiredCode]);
    let midReply: Awaited<ReturnType<typeof readPolling>> | null = null;

    try {
      await session.sendNoReply({
        reportType: "output",
        payload,
        settleDelayMs: 300,
      });

      midReply = await readPolling();
      if (isWireless && isWirelessSleepNackFrame(midReply, expectedInputReportId)) {
        throw new Error("Device entered wireless sleep during A3-06 readback verification.");
      }
      const mid = parseAerox3PollingReply(midReply.data);
      if (mid.wirelessHz !== targetWirelessHz || mid.wiredHz !== cappedWiredHz) {
        throw new Error(
          `A3-06 readback mismatch: expected ${targetWirelessHz}/${cappedWiredHz}Hz, got ${mid.wirelessHz}/${mid.wiredHz}Hz.`,
        );
      }
    } finally {
      await session.sendNoReply({
        reportType: "output",
        payload: restorePayload,
        settleDelayMs: 300,
      });
    }

    const restoredReply = await readPolling();
    if (isWireless && isWirelessSleepNackFrame(restoredReply, expectedInputReportId)) {
      throw new Error("Device entered wireless sleep while verifying A3-06 original restore.");
    }
    const restored = parseAerox3PollingReply(restoredReply.data);
    if (restored.wirelessHz !== orig.wirelessHz || restored.wiredHz !== orig.wiredHz) {
      throw new Error(
        `A3-06 restore verification failed: expected ${orig.wirelessHz}/${orig.wiredHz}Hz, got ${restored.wirelessHz}/${restored.wiredHz}Hz.`,
      );
    }

    return {
      ok: true,
      summary: `A3-06 Polling roundtrip OK: ${orig.wirelessHz}/${orig.wiredHz}Hz -> ${targetWirelessHz}/${cappedWiredHz}Hz (300ms verified) -> restored ${restored.wirelessHz}/${restored.wiredHz}Hz.`,
      hex: `${toHex(payload, 3)} | ${toHex(midReply.data, 4)} | ${toHex(restorePayload, 3)} | ${toHex(restoredReply.data, 4)}`,
    };
  });
}

export async function runAerox3FlashSaveTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1890;
  const cmd = isWireless ? 0x51 : 0x11;
  const payload = new Uint8Array([cmd, 0x00]);
  await gate.sendNoReply({
    reportType: "output",
    payload,
    settleDelayMs: 50,
  });
  return {
    ok: true,
    summary: `A3-07 Flash Save (0x${cmd.toString(16)} 0x00) sent. Power-cycle mouse to confirm persistence.`,
    hex: toHex(payload, 4),
  };
}

export async function runApexConnectionAndBattery(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1644;
  const expectedInputReportId = summary.input?.reportId;
  const batOpcode = isWireless ? 0xd2 : 0x92;

  return gate.runExclusive(async (session) => {
    const notes: string[] = [];
    if (isWireless) {
      const bcReply = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0xbc]),
        expectedOpcode: 0xbc,
        timeoutMs: 2000,
        matcher: (frame) => {
          if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
            return false;
          }
          return (
            frame.data[0] === 0xbc || isApexWirelessSleepNackFrame(frame, expectedInputReportId)
          );
        },
      });
      if (isApexWirelessSleepNackFrame(bcReply, expectedInputReportId)) {
        return {
          ok: true,
          summary: "AP-01 Keyboard SLEEPING (BC=0x40 0x0F/0xFF)",
          hex: toHex(bcReply.data, 12),
        };
      }
      const connByte = bcReply.data[1] ?? 0;
      if (connByte === 0x00) {
        return {
          ok: true,
          summary: "AP-01 Keyboard SLEEPING / Disconnected (BC=0x00)",
          hex: toHex(bcReply.data, 12),
        };
      }
      const connected = connByte === 0x01;
      notes.push(`connected=${String(connected)} (BC=0x${connByte.toString(16).padStart(2, "0")})`);
    }

    const batReply = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([batOpcode]),
      expectedOpcode: batOpcode,
      timeoutMs: 2000,
      matcher: (frame) => {
        if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
          return false;
        }
        if (isWireless && isApexWirelessSleepNackFrame(frame, expectedInputReportId)) {
          return true;
        }
        return frame.data[0] === batOpcode;
      },
    });

    if (isWireless && isApexWirelessSleepNackFrame(batReply, expectedInputReportId)) {
      return {
        ok: true,
        summary: "AP-01 BC=connected | BAT=SLEEPING (0x40 0x0F/0xFF)",
        hex: toHex(batReply.data, 12),
      };
    }

    if ((batReply.data[1] ?? 0) === 0xff) {
      notes.push(`BAT=SLEEPING (0x${batOpcode.toString(16)} 0xFF)`);
    } else {
      const rawBat = batReply.data[1] ?? 0;
      const trailingTail = batReply.data.subarray(2, 6);
      notes.push(
        `rawBat=0x${rawBat.toString(16).padStart(2, "0")} (${rawBat}) [tail: ${toHex(trailingTail, 4)}]`,
      );
    }

    return { ok: true, summary: `AP-01 ${notes.join(" | ")}`, hex: toHex(batReply.data, 12) };
  });
}

async function readApexSlotInSession(
  transport: ITransport,
  session: ExclusiveChannelSession,
  slot: number,
): Promise<Uint8Array> {
  const isWireless = transport.getSummary().productId === 0x1644;
  const namespace = isWireless ? 0x01 : 0x03;
  // Decimal 10 + slot (11..15 => 0x0B..0x0F), NEVER hex 0x12!
  const fileId = isWireless ? 10 + slot : slot;
  const assembled = new Uint8Array(SCHEMA19_PROFILE_SIZE);

  for (let block = 0; block < SCHEMA19_BLOCK_COUNT; block++) {
    const offset = block * SCHEMA19_BLOCK_SIZE;
    const req = new Uint8Array(9);
    const view = new DataView(req.buffer);
    req[0] = 0x83;
    req[1] = namespace;
    req[2] = fileId;
    view.setUint16(3, SCHEMA19_BLOCK_SIZE, true);
    view.setUint32(5, offset, true);

    const ack = await session.sendAndAwait({
      reportType: "feature",
      payload: req,
      expectedOpcode: 0x83,
      timeoutMs: 5000,
    });
    if (ack.data[1] !== 0x00) {
      throw new Error(
        `Slot ${slot} block ${block} rejected with status 0x${(ack.data[1] ?? 0).toString(16)}.`,
      );
    }

    const feat = await session.receiveFeature();
    let dataStart = 2;
    if (feat[0] === 0x00 && feat[1] === 0x83 && feat[2] === 0x00) {
      dataStart = 3;
    } else if (!(feat[0] === 0x83 && feat[1] === 0x00)) {
      throw new Error(`Unexpected 0x83 feature header: ${toHex(feat, 8)}`);
    }
    if (feat.byteLength < dataStart + SCHEMA19_BLOCK_SIZE) {
      throw new Error(`Truncated 0x83 feature reply (${feat.byteLength} B).`);
    }
    assembled.set(feat.subarray(dataStart, dataStart + SCHEMA19_BLOCK_SIZE), offset);
  }
  return assembled;
}

export async function runApexReadSlot2AndBackup(
  transport: ITransport,
  gate: ChannelGate,
  localStore: WebGGLocalStore,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const slot = 2;
  const assembled = await gate.runExclusive((session) =>
    readApexSlotInSession(transport, session, slot),
  );

  const validation = validateSchema19Profile(assembled);
  if (!validation.valid) {
    return { ok: false, summary: `AP-02 Validation FAILED: ${validation.reason}` };
  }

  const iso = extractIsoUkKeyMappingInspection(assembled);
  const backup = await localStore.saveProfileBackup({
    deviceFamily: "keyboard-apex-pro-gen3",
    productId: summary.productId,
    slot,
    blob: assembled,
    note: "Phase 0 AP-02/AP-03 verified readback",
  });

  const hashSummary = formatPrimaryKeyMatches(iso.nonUsHashMatches);
  const backslashSummary = formatPrimaryKeyMatches(iso.nonUsBackslashMatches);

  return {
    ok: true,
    summary: `AP-02/03 OK: "${validation.profileName}" Schema 19 CRC=0x${validation.computedCrc.toString(16)} (${iso.allPrimaryMappings.length} keys) | 0x32(#~)=[${hashSummary}] | 0x64(\\|)=[${backslashSummary}] | idx0=(fn 0x${iso.index0.fnCode.toString(16)}, key 0x${iso.index0.primaryKey.toString(16)}) | idx41=(fn 0x${iso.enterIndex41.fnCode.toString(16)}, key 0x${iso.enterIndex41.primaryKey.toString(16)}) | Backup ${backup.id.slice(0, 8)}`,
  };
}

export async function runApexOledRamTest(
  transport: ITransport,
  gate: ChannelGate,
  displayDurationMs = 1500,
): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1644;
  const drawOp = isWireless ? 0x4a : 0x0a;
  const restoreOp = isWireless ? 0x4b : 0x0b;

  const payload = new Uint8Array(641);
  payload[0] = drawOp;
  for (let x = 0; x < 128; x++) {
    for (let y = 0; y < 40; y++) {
      const isBorder = x < 2 || x > 125 || y < 2 || y > 37;
      const isDiag = x % 16 === y % 16;
      if (isBorder || isDiag) {
        const idx = 1 + (y >> 3) * 128 + x;
        payload[idx] = (payload[idx] ?? 0) | (1 << (y & 7));
      }
    }
  }

  return gate.runExclusive(async (session) => {
    gate.markTemporaryRgbActive();
    const drawAck = await session.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: drawOp,
      timeoutMs: 3000,
    });
    if (drawAck.data[1] !== 0x00) {
      throw new Error(
        `AP-04 OLED draw (0x${drawOp.toString(16)}) rejected with status 0x${(drawAck.data[1] ?? 0).toString(16)}.`,
      );
    }
    if (displayDurationMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, displayDurationMs));
    }
    const restoreAck = await session.sendAndAwait({
      reportType: "feature",
      payload: new Uint8Array([restoreOp]),
      expectedOpcode: restoreOp,
      timeoutMs: 3000,
    });
    if (restoreAck.data[1] !== 0x00) {
      throw new Error(
        `AP-04 OLED restore (0x${restoreOp.toString(16)}) rejected with status 0x${(restoreAck.data[1] ?? 0).toString(16)}.`,
      );
    }
    return {
      ok: true,
      summary: `AP-04 OLED temporary pattern (0x${drawOp.toString(16)}) + restore (0x${restoreOp.toString(16)}) ACK OK.`,
    };
  });
}

export async function runApexLiveActuationTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1644;
  const actOp = isWireless ? 0x6f : 0x2f;
  const selectOp = isWireless ? 0x53 : 0x13;
  const persistOp = isWireless ? 0x68 : 0x28;

  // 68 entries: default 2.0mm (45/49), W (usage 0x1A = 26) at 1.5mm (28/31)
  const payload = new Uint8Array(3 + APEX_GEN3_ANALOG_USAGES.length * 3);
  payload[0] = actOp;
  payload[1] = 0x00; // Layer 0 primary
  payload[2] = APEX_GEN3_ANALOG_USAGES.length;
  for (let i = 0; i < APEX_GEN3_ANALOG_USAGES.length; i++) {
    const usage = APEX_GEN3_ANALOG_USAGES[i] ?? 0;
    const isW = usage === 26;
    payload[3 + i * 3] = usage;
    payload[3 + i * 3 + 1] = isW ? 28 : 45;
    payload[3 + i * 3 + 2] = isW ? 31 : 49;
  }

  await gate.runExclusive(async (session) => {
    const ack = await session.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: actOp,
      timeoutMs: 3000,
    });
    if (ack.data[1] !== 0x00) {
      throw new Error(
        `AP-05 live actuation rejected (status=0x${(ack.data[1] ?? 0).toString(16)}).`,
      );
    }
    // Reload stored Slot 2 (zero-based index 1) so no volatile state remains
    const selectAck = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([selectOp, 1]),
      expectedOpcode: selectOp,
      timeoutMs: 3000,
    });
    if (selectAck.data[1] !== 0x00) {
      throw new Error(
        `AP-05 slot reload (0x${selectOp.toString(16)}) rejected (status=0x${(selectAck.data[1] ?? 0).toString(16)}).`,
      );
    }
    const persistAck = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([persistOp, 0x00]),
      expectedOpcode: persistOp,
      timeoutMs: 3000,
    });
    if (persistAck.data[1] !== 0x00) {
      throw new Error(
        `AP-05 persist reload (0x${persistOp.toString(16)}) rejected (status=0x${(persistAck.data[1] ?? 0).toString(16)}).`,
      );
    }
  });

  return {
    ok: true,
    summary: `AP-05 Live Actuation (0x${actOp.toString(16)}, 68 keys) ACK OK + Slot 2 reloaded cleanly.`,
  };
}

export async function runApexSlot5NoOpFlashTest(
  transport: ITransport,
  gate: ChannelGate,
  localStore: WebGGLocalStore,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1644;
  const slot = 5;
  const slotZeroIdx = slot - 1; // 4
  const validateOp = isWireless ? 0xe6 : 0xa6;

  return gate.runExclusive(async (session) => {
    // 1. Read baseline & validate Schema 19 + IEEE CRC-32 BEFORE any erase
    const original = await readApexSlotInSession(transport, session, slot);
    const check = validateSchema19Profile(original);
    if (!check.valid) {
      throw new Error(`AP-06 aborted before erase — Slot 5 invalid: ${check.reason}`);
    }

    // 2. Mandatory backup to IndexedDB with SHA-256 BEFORE any erase
    const backup = await localStore.saveProfileBackup({
      deviceFamily: "keyboard-apex-pro-gen3",
      productId: summary.productId,
      slot,
      blob: original,
      note: "AP-06 pre-write mandatory backup (no-op roundtrip)",
    });

    // 3. Erase + write 24 blocks + validate (dual-namespace on wireless 0x1644, single on USB 0x1646)
    const targets: readonly { ns: number; fileId: number; eraseOp: number; writeOp: number }[] =
      isWireless
        ? [
            { ns: 0x03, fileId: slot, eraseOp: 0x42, writeOp: 0x43 },
            { ns: 0x01, fileId: 10 + slot, eraseOp: 0x02, writeOp: 0x03 },
          ]
        : [{ ns: 0x03, fileId: slot, eraseOp: 0x02, writeOp: 0x03 }];

    for (const target of targets) {
      const eraseAck = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([target.eraseOp, target.ns, target.fileId]),
        expectedOpcode: target.eraseOp,
        timeoutMs: 5000,
      });
      if (eraseAck.data[1] !== 0x00) {
        throw new Error(
          `AP-06 stopped on erase (ns=${target.ns}, file=${target.fileId}). Backup ID: ${backup.id}`,
        );
      }

      for (let block = 0; block < SCHEMA19_BLOCK_COUNT; block++) {
        const offset = block * SCHEMA19_BLOCK_SIZE;
        const frame = new Uint8Array(9 + SCHEMA19_BLOCK_SIZE);
        const view = new DataView(frame.buffer);
        frame[0] = target.writeOp;
        frame[1] = target.ns;
        frame[2] = target.fileId;
        view.setUint16(3, SCHEMA19_BLOCK_SIZE, true);
        view.setUint32(5, offset, true);
        frame.set(original.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 9);

        const writeAck = await session.sendAndAwait({
          reportType: "feature",
          payload: frame,
          expectedOpcode: target.writeOp,
          timeoutMs: 5000,
        });
        if (writeAck.data[1] !== 0x00) {
          throw new Error(
            `AP-06 stopped on block ${block} (ns=${target.ns}, file=${target.fileId}). Backup ID: ${backup.id}`,
          );
        }
      }

      const valAck = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([validateOp, slotZeroIdx]),
        expectedOpcode: validateOp,
        timeoutMs: 5000,
      });
      if (valAck.data[1] !== 0x00) {
        throw new Error(`AP-06 validate failed (ns=${target.ns}). Backup ID: ${backup.id}`);
      }
    }

    // 4. Full 12,288-byte readback comparison
    const readback = await readApexSlotInSession(transport, session, slot);
    for (let i = 0; i < SCHEMA19_PROFILE_SIZE; i++) {
      if (readback[i] !== original[i]) {
        throw new Error(`AP-06 readback mismatch at byte ${i}. Backup ID: ${backup.id}`);
      }
    }

    return {
      ok: true,
      summary: `AP-06 Slot 5 No-Op Flash VERIFIED byte-for-byte (12,288 B, SHA ${backup.sha256Hex.slice(0, 12)}, Backup ${backup.id.slice(0, 8)}).`,
    };
  });
}

export async function runAerox5BatteryTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1852;
  const cmd = isWireless ? 0xd2 : 0x92;
  const expectedInputReportId = summary.input?.reportId;

  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([cmd]),
    expectedOpcode: cmd,
    timeoutMs: 1500,
    matcher: (frame) => {
      if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
        return false;
      }
      if (isWireless && isWirelessSleepNackFrame(frame, expectedInputReportId)) {
        return true;
      }
      return frame.data[0] === cmd;
    },
  });

  if (isWireless && isWirelessSleepNackFrame(reply, expectedInputReportId)) {
    return {
      ok: true,
      summary: "Aerox 5 Battery: SLEEPING (0x40 0xFF)",
      hex: toHex(reply.data, 12),
    };
  }

  const parsed = classifyBatteryReply("mouse-aerox5-wireless", reply.data);
  const ok = parsed.kind !== "invalid";
  const text =
    parsed.kind === "sleeping"
      ? "Aerox 5 Battery: SLEEPING (NACK 0xFF)"
      : parsed.kind === "ok"
        ? `Aerox 5 Battery: ${parsed.percent}% (charging=${String(parsed.isCharging)})`
        : `Aerox 5 Battery INVALID: ${parsed.reason}`;
  return { ok, summary: text, hex: toHex(reply.data, 12) };
}

export async function runNovaProStatusTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([0xb0]),
    expectedOpcode: 0xb0,
    timeoutMs: 2000,
  });
  const headsetBat = reply.data[5] ?? 0;
  const dockBat = reply.data[6] ?? 0;
  const powerState = reply.data[14] ?? 0;
  return {
    ok: true,
    summary: `Nova Pro 0x06 B0 -> headsetBat=${headsetBat}, dockBat=${dockBat}, power=0x${powerState.toString(16)}`,
    hex: toHex(reply.data, 20),
  };
}

export async function runNovaProVolumeTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const reply = await gate.sendAndAwait({
    reportType: "output",
    payload: new Uint8Array([0x20]),
    expectedOpcode: 0x20,
    timeoutMs: 2000,
  });
  return {
    ok: true,
    summary: `Nova Pro 0x06 20 -> wheelVolumeByte=${reply.data[2] ?? 0}`,
    hex: toHex(reply.data, 20),
  };
}

function buildDualSenseLabOutput(
  transport: ITransport,
  patchFn: (common47: Uint8Array) => void,
): { readonly reportId: number; readonly payload: Uint8Array } {
  const mode = detectDualSenseTransportFromSummary(transport.getSummary());
  const common = new Uint8Array(47);
  common[0] = 0xff;
  common[1] = 0x17;
  common[41] = 0x02;
  common[43] = 0x24; // P1 LED
  patchFn(common);

  if (mode === "usb") {
    return { reportId: 0x02, payload: common };
  }
  const bt = new Uint8Array(77);
  bt[0] = 0x00;
  bt[1] = 0x10;
  bt.set(common, 2);
  const crc = computeSeededCrc32Ieee([0xa2, 0x31], bt.subarray(0, 73));
  bt[73] = crc & 0xff;
  bt[74] = (crc >>> 8) & 0xff;
  bt[75] = (crc >>> 16) & 0xff;
  bt[76] = (crc >>> 24) & 0xff;
  return { reportId: 0x31, payload: bt };
}

export async function runDualSenseIdentityTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const mode = detectDualSenseTransportFromSummary(transport.getSummary());
  const cal = await gate.receiveFeature(0x05);
  const fw = await gate.receiveFeature(0x20);
  const mac = await gate.receiveFeature(0x09);
  const fwOff = fw[0] === 0x20 ? 1 : 0;
  const macOff = mac[0] === 0x09 ? 1 : 0;
  const buildDate = new TextDecoder("ascii").decode(fw.subarray(fwOff, fwOff + 11)).trim();
  const hwInfo =
    ((fw[fwOff + 23] ?? 0) |
      ((fw[fwOff + 24] ?? 0) << 8) |
      ((fw[fwOff + 25] ?? 0) << 16) |
      ((fw[fwOff + 26] ?? 0) << 24)) >>>
    0;
  const macStr = [...Array(6).keys()]
    .map((i) => (mac[macOff + 5 - i] ?? 0).toString(16).toUpperCase().padStart(2, "0"))
    .join(":");
  return {
    ok: true,
    summary: `DS-01 (${mode.toUpperCase()}): Build "${buildDate}", HW=0x${hwInfo.toString(16).padStart(8, "0")}, MAC=${macStr}, IMU0x05=${cal.byteLength}B`,
    hex: toHex(fw, 32),
  };
}

export async function runDualSenseUsbStatusTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const mode = detectDualSenseTransportFromSummary(transport.getSummary());
  if (mode !== "usb") {
    return {
      ok: false,
      summary: "DS-02 SKIP: USB 0x80->0x81 queries require wired USB connection.",
    };
  }
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x80,
    payload: new Uint8Array([0x03, 0x03]),
  });
  const nvs = await gate.receiveFeature(0x81);
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x80,
    payload: new Uint8Array([0x01, 0x13]),
  });
  const ser = await gate.receiveFeature(0x81);
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x80,
    payload: new Uint8Array([0x04, 0x03]),
  });
  const bat = await gate.receiveFeature(0x81);
  const batOff = bat[0] === 0x81 ? 1 : 0;
  const mv = (bat[batOff + 3] ?? 0) | ((bat[batOff + 4] ?? 0) << 8);
  return {
    ok: true,
    summary: `DS-02: NVS=0x${(nvs[nvs[0] === 0x81 ? 4 : 3] ?? 0).toString(16).padStart(2, "0")}, Serial=${ser.byteLength}B, Battery=${mv}mV`,
    hex: toHex(nvs, 12),
  };
}

export async function runDualSenseLightbarTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const pkt = buildDualSenseLabOutput(transport, (c) => {
    c[44] = 0x00;
    c[45] = 0xe5;
    c[46] = 0xff;
  });
  await gate.sendNoReply({ reportType: "output", reportId: pkt.reportId, payload: pkt.payload });
  return {
    ok: true,
    summary: `DS-03: Lightbar Cyan (#00E5FF) + P1 LED sent via ReportID 0x${pkt.reportId.toString(16)}`,
    hex: toHex(pkt.payload, 24),
  };
}

export async function runDualSenseTriggerWeaponTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const apply = buildDualSenseLabOutput(transport, (c) => {
    c[10] = 0x25; // R2 Weapon
    c[11] = (1 << 2) | (1 << 6);
    c[12] = 0x00;
    c[13] = 0x06;
    c[21] = 0x05; // L2 Off
  });
  await gate.sendNoReply({
    reportType: "output",
    reportId: apply.reportId,
    payload: apply.payload,
  });
  return {
    ok: true,
    summary: `DS-04: R2 Adaptive Trigger Weapon (0x25, zones 2..6, force 7) applied on 0x${apply.reportId.toString(16)}`,
    hex: toHex(apply.payload, 32),
  };
}

export async function runDualSenseRumblePulseTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const start = buildDualSenseLabOutput(transport, (c) => {
    c[2] = 150;
    c[3] = 150;
  });
  await gate.sendNoReply({
    reportType: "output",
    reportId: start.reportId,
    payload: start.payload,
  });
  await new Promise((r) => setTimeout(r, 250));
  const stop = buildDualSenseLabOutput(transport, (c) => {
    c[2] = 0;
    c[3] = 0;
  });
  await gate.sendNoReply({ reportType: "output", reportId: stop.reportId, payload: stop.payload });
  return {
    ok: true,
    summary: `DS-05: 250ms dual-motor rumble pulse (150/150 -> 0/0) completed on 0x${start.reportId.toString(16)}`,
    hex: toHex(start.payload, 16),
  };
}

export async function runDualSenseBlockedResetTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  try {
    await gate.sendNoReply({
      reportType: "feature",
      reportId: 0x80,
      payload: new Uint8Array([0x01, 0x01]),
    });
    return {
      ok: false,
      summary: "DS-06 FAIL: Factory reset 0x80 [1,1] was NOT blocked by SafetyFirewall!",
    };
  } catch (err) {
    return {
      ok: true,
      summary: `DS-06 PASS: SafetyFirewall blocked 0x80 [1,1] (${err instanceof Error ? err.message : String(err)})`,
    };
  }
}

export async function runDualSenseNvsCalibrationTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const mode = detectDualSenseTransportFromSummary(transport.getSummary());
  if (mode !== "usb") {
    return { ok: false, summary: "DS-07 FAIL: Stick calibration 0x82 is USB-only." };
  }
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x82,
    payload: new Uint8Array([0x01, 0x01, 0x01]),
  });
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x82,
    payload: new Uint8Array([0x03, 0x01, 0x01]),
  });
  await gate.sendNoReply({
    reportType: "feature",
    reportId: 0x82,
    payload: new Uint8Array([0x02, 0x01, 0x01]),
  });
  const reply = await gate.receiveFeature(0x83);
  return {
    ok: true,
    summary: `DS-07: Temporary RAM stick center calibration (0x82->0x83) completed.`,
    hex: toHex(reply, 12),
  };
}

export async function runSenseiRivalIdentityTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  return gate.runExclusive(async (session) => {
    const query = (opcode: number, extra: readonly number[] = []) =>
      session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([opcode, ...extra]),
        expectedOpcode: opcode,
        timeoutMs: 2000,
      });
    const model = parseSenseiRivalModelReply((await query(0xc4)).data);
    const color = parseSenseiRivalColorReply((await query(0xc3)).data);
    const id = resolveSenseiRivalIdentity(model, color);
    const fw = parseSenseiRivalFirmwareReply((await query(0x90)).data);
    const epReq = encodeSenseiRivalSerialRead("endpoint");
    const msReq = encodeSenseiRivalSerialRead("mouse");
    const epSn = parseSenseiRivalSerialReply(
      (await query(epReq[0] ?? 0xb0, [epReq[1] ?? 0x00])).data,
    );
    const msSn = parseSenseiRivalSerialReply(
      (await query(msReq[0] ?? 0xb0, [msReq[1] ?? 0x01])).data,
    );

    return {
      ok: true,
      summary: `SR-01 ${id.modelName} (${id.colorName}) | Endpoint FW=${fw.endpointFirmware} (${epSn}) | Mouse FW=${fw.mouseFirmware} (${msSn})`,
    };
  });
}

export async function runSenseiRivalBatteryTest(
  transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  const pid = transport.getSummary().productId;
  return gate.runExclusive(async (session) => {
    const conn =
      pid === 0x1884
        ? true
        : parseSenseiRivalConnectionReply(
            (
              await session.sendAndAwait({
                reportType: "output",
                payload: new Uint8Array([0xbc]),
                expectedOpcode: 0xbc,
                timeoutMs: 2000,
              })
            ).data,
          );
    const batFrame = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0x92]),
      expectedOpcode: 0x92,
      timeoutMs: 2000,
    });
    const bat = parseSenseiRivalBatteryReply(batFrame.data);
    return {
      ok: true,
      summary: `SR-02 connected=${String(conn)} | mouse=${bat.mousePercent ?? "SLEEP"}% (chg=${String(bat.isCharging)}) | baseSpare=${pid === 0x1880 ? (bat.chargerPercent ?? "N/A") : "N/A"}%`,
      hex: toHex(batFrame.data, 10),
    };
  });
}

export async function runSenseiRivalDpiAndPerfReadTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  return gate.runExclusive(async (session) => {
    const dpiFrame = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0xb4]),
      expectedOpcode: 0xb4,
      timeoutMs: 2000,
    });
    const perfFrame = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0xad]),
      expectedOpcode: 0xad,
      timeoutMs: 2000,
    });
    const dpi = parseSenseiRivalDpiReply(dpiFrame.data);
    const perf = parseSenseiRivalPerfReply(perfFrame.data);
    const activeStage = dpi.stages[dpi.activeIndex];
    const activePerf = perf.profiles[perf.activeIndex];
    return {
      ok: true,
      summary: `SR-03 DPI[${dpi.activeIndex + 1}/${dpi.stages.length}]=${activeStage?.x}/${activeStage?.y} (LOD ${(activeStage?.lodTenthsMm ?? 10) / 10}mm, LAD ${(activeStage?.ladTenthsMm ?? 10) / 10}mm) | Perf[${perf.activeIndex + 1}/${perf.profiles.length}]=${activePerf?.pollingHz}/${activePerf?.reportHz}Hz`,
      hex: `${toHex(dpiFrame.data, 12)} | ${toHex(perfFrame.data, 12)}`,
    };
  });
}

export async function runSenseiRivalSensorAndPowerReadTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  return gate.runExclusive(async (session) => {
    const q = async (op: number) =>
      (
        await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([op]),
          expectedOpcode: op,
          timeoutMs: 2000,
        })
      ).data;
    const msync = parseSenseiRivalFlagReply(await q(0x98), 0x98);
    const lan = parseSenseiRivalFlagReply(await q(0x9a), 0x9a);
    const maxP = parseSenseiRivalFlagReply(await q(0x9b), 0x9b);
    const clickMs = parseSenseiRivalClickResponseReply(await q(0x9c));
    const sj = parseSenseiRivalScrollJumpReply(await q(0x96));
    const he = parseSenseiRivalHighEfficiencyReply(await q(0x99));
    const sleepMin = parseSenseiRivalSleepTimerReply(await q(0xa9));
    const led = parseSenseiRivalLedIndicatorReply(await q(0xa5));
    return {
      ok: true,
      summary: `SR-04 MotionSync=${String(msync)} LAN=${String(lan)} MaxPerf=${String(maxP)} Click=${clickMs}ms ScrollJump=${String(sj.enabled)}(${sj.delayMs}ms) LowPower=${he.batteryThresholdPercent}%/${he.rateCode} Sleep=${sleepMin}m LED=${led}`,
    };
  });
}

export async function runSenseiRivalLiveRamDpiTest(
  _transport: ITransport,
  gate: ChannelGate,
): Promise<RunnerResult> {
  return gate.runExclusive(async (session) => {
    const origFrame = await session.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0xb4]),
      expectedOpcode: 0xb4,
      timeoutMs: 2000,
    });
    const orig = parseSenseiRivalDpiReply(origFrame.data);
    const targetDpi = orig.stages[orig.activeIndex]?.x === 3200 ? 1600 : 3200;
    const patched = orig.stages.map((s, idx) =>
      idx === orig.activeIndex ? { ...s, x: targetDpi, y: targetDpi } : s,
    );
    const writePkt = encodeSenseiRivalDpiPayload(patched, orig.activeIndex);
    const restorePkt = encodeSenseiRivalDpiPayload(orig.stages, orig.activeIndex);

    try {
      await session.sendAndAwait({
        reportType: "output",
        payload: writePkt,
        expectedOpcode: 0x34,
        timeoutMs: 2000,
      });
      const verifyFrame = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0xb4]),
        expectedOpcode: 0xb4,
        timeoutMs: 2000,
      });
      const verified = parseSenseiRivalDpiReply(verifyFrame.data);
      if (verified.stages[verified.activeIndex]?.x !== targetDpi) {
        throw new Error(
          `SR-05 readback mismatch: expected ${targetDpi} CPI, got ${verified.stages[verified.activeIndex]?.x}`,
        );
      }
    } finally {
      await session.sendAndAwait({
        reportType: "output",
        payload: restorePkt,
        expectedOpcode: 0x34,
        timeoutMs: 2000,
      });
    }

    return {
      ok: true,
      summary: `SR-05 Live RAM 0x34 roundtrip verified (${targetDpi} CPI -> restored original, 0x09 Flash untouched).`,
      hex: toHex(writePkt, 16),
    };
  });
}
