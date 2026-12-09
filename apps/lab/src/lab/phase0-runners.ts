import {
  ChannelGate,
  classifyBatteryReply,
  extractIsoUkKeyMappingInspection,
  PacketDemuxer,
  SafetyFirewall,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
  type WebGGLocalStore,
} from "@webgg/core";
import type { ITransport } from "@webgg/transport";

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

function createRunnerChannel(
  transport: ITransport,
  minIntervalMs: number,
  rgbReleaseOpcode?: number,
): { gate: ChannelGate; demuxer: PacketDemuxer } {
  const demuxer = new PacketDemuxer(transport);
  const firewall = new SafetyFirewall();
  const gate = new ChannelGate(
    transport,
    demuxer,
    firewall,
    rgbReleaseOpcode !== undefined ? { minIntervalMs, rgbReleaseOpcode } : { minIntervalMs },
  );
  return { gate, demuxer };
}

export async function runAerox3FirmwareTest(transport: ITransport): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0xd0 : 0x90;
  const { gate, demuxer } = createRunnerChannel(transport, 50);

  try {
    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd, 0x00]),
      expectedOpcode: cmd,
      timeoutMs: 1500,
      matcher: (frame) => frame.data.byteLength >= 12,
    });
    const nul = reply.data.indexOf(0x00);
    const ascii = new TextDecoder("ascii").decode(
      reply.data.subarray(0, nul === -1 ? 12 : Math.min(nul, 12)),
    );
    return {
      ok: true,
      summary: `A3-01 Firmware: "${ascii}"`,
      hex: toHex(reply.data, 16),
    };
  } finally {
    demuxer.dispose();
  }
}

export async function runAerox3BatteryTest(transport: ITransport): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1890;
  const cmd = isWireless ? 0xd2 : 0x92;
  const { gate, demuxer } = createRunnerChannel(transport, 50);

  try {
    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1500,
      matcher: (frame) => frame.data.byteLength >= 2,
    });
    const parsed = classifyBatteryReply("mouse-aerox3-gen2", reply.data);
    const text =
      parsed.kind === "sleeping"
        ? "A3-02 Battery: SLEEPING (NACK 0xFF)"
        : parsed.kind === "ok"
          ? `A3-02 Battery: ${parsed.percent}% (rawStatus=0x${parsed.rawStatus.toString(16)})`
          : `A3-02 Battery: ${parsed.reason}`;
    return { ok: true, summary: text, hex: toHex(reply.data, 12) };
  } finally {
    demuxer.dispose();
  }
}

export async function runAerox3ProbeReadback(
  transport: ITransport,
  baseOpcode: 0xab | 0xaa,
  label: string,
): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1890;
  const cmd = isWireless ? baseOpcode | 0x40 : baseOpcode;
  const { gate, demuxer } = createRunnerChannel(transport, 50);

  try {
    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1200,
      matcher: (frame) => frame.data.byteLength >= 2,
    });
    return {
      ok: true,
      summary: `${label} replied (${reply.data.byteLength} B)`,
      hex: toHex(reply.data, 32),
    };
  } finally {
    demuxer.dispose();
  }
}

export async function runAerox3RamDpiTest(transport: ITransport): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1890;
  const cmd = isWireless ? 0x6d : 0x2d;
  const { gate, demuxer } = createRunnerChannel(transport, 50);

  // 5 standard presets (400/800/1600/2400/3200), active index 1 (800 DPI), LOD 0, NO Flash Save!
  const presets = [400, 800, 1600, 2400, 3200];
  const bytes: number[] = [cmd, 5, 1];
  for (const dpi of presets) {
    bytes.push(dpi & 0xff, (dpi >> 8) & 0xff, dpi & 0xff, (dpi >> 8) & 0xff, 0x00);
  }

  try {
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
  } finally {
    demuxer.dispose();
  }
}

export async function runApexConnectionAndBattery(transport: ITransport): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1644;
  const { gate, demuxer } = createRunnerChannel(transport, 31, isWireless ? 0x62 : 0x22);

  try {
    const notes: string[] = [];
    if (isWireless) {
      const bc = await gate.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0xbc]),
        expectedOpcode: 0xbc,
        timeoutMs: 2000,
      });
      notes.push(`BC=[${toHex(bc.data, 4)}]`);
    }
    const batOpcode = isWireless ? 0xd2 : 0x92;
    const bat = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([batOpcode]),
      expectedOpcode: batOpcode,
      timeoutMs: 2000,
    });
    notes.push(`BAT=[${toHex(bat.data, 6)}]`);
    return { ok: true, summary: `AP-01 ${notes.join(" | ")}`, hex: toHex(bat.data, 12) };
  } finally {
    demuxer.dispose();
  }
}

export async function runApexReadSlot2AndBackup(
  transport: ITransport,
  localStore: WebGGLocalStore,
): Promise<RunnerResult> {
  const summary = transport.getSummary();
  const isWireless = summary.productId === 0x1644;
  const slot = 2;
  const namespace = isWireless ? 0x01 : 0x03;
  // CRITICAL: decimal 10 + slot (12 = 0x0C), NEVER hex 0x12!
  const fileId = isWireless ? 10 + slot : slot;
  const { gate, demuxer } = createRunnerChannel(transport, 31, isWireless ? 0x62 : 0x22);

  try {
    const assembled = new Uint8Array(SCHEMA19_PROFILE_SIZE);

    await gate.runExclusive(async (session) => {
      for (let block = 0; block < SCHEMA19_BLOCK_COUNT; block++) {
        const offset = block * SCHEMA19_BLOCK_SIZE;
        const req = new Uint8Array(10);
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
            `AP-02 block ${block} rejected with status 0x${(ack.data[1] ?? 0).toString(16)}.`,
          );
        }

        const feat = await transport.receiveFeature(0x00);
        // WebHID reportId=0 strips leading 0x00: [0x83, 0x00, data512...] -> slice(2, 514)
        // Guard dynamically in case a platform keeps leading 0x00: [0x00, 0x83, 0x00, data512...]
        let dataStart = 2;
        if (feat[0] === 0x00 && feat[1] === 0x83 && feat[2] === 0x00) {
          dataStart = 3;
        } else if (!(feat[0] === 0x83 && feat[1] === 0x00)) {
          throw new Error(`Unexpected 0x83 feature header: ${toHex(feat, 8)}`);
        }
        assembled.set(feat.subarray(dataStart, dataStart + SCHEMA19_BLOCK_SIZE), offset);
      }
    });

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

    return {
      ok: true,
      summary: `AP-02/03 OK: "${validation.profileName}" Schema 19 CRC=0x${validation.computedCrc.toString(16)} | ISO UK idx0=0x${iso.nonUsHashIndex0.primaryKey.toString(16)} idx43=0x${iso.nonUsBackslashIndex43.primaryKey.toString(16)} idx41=0x${iso.enterIndex41.primaryKey.toString(16)} | Backup ${backup.id.slice(0, 8)}`,
    };
  } finally {
    demuxer.dispose();
  }
}

export async function runApexOledRamTest(transport: ITransport): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1644;
  const drawOp = isWireless ? 0x4a : 0x0a;
  const restoreOp = isWireless ? 0x4b : 0x0b;
  const { gate, demuxer } = createRunnerChannel(transport, 31, isWireless ? 0x62 : 0x22);

  // Build 128x40 vertical-page LSB-first checkerboard border (640 B + 1 B opcode = 641 B)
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

  try {
    gate.markTemporaryRgbActive();
    await gate.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: drawOp,
      timeoutMs: 3000,
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await gate.sendAndAwait({
      reportType: "feature",
      payload: new Uint8Array([restoreOp]),
      expectedOpcode: restoreOp,
      timeoutMs: 3000,
    });
    return {
      ok: true,
      summary: `AP-04 OLED temporary pattern (0x${drawOp.toString(16)}) + restore (0x${restoreOp.toString(16)}) ACK OK.`,
    };
  } finally {
    demuxer.dispose();
  }
}

export async function runAerox5BatteryTest(transport: ITransport): Promise<RunnerResult> {
  const isWireless = transport.getSummary().productId === 0x1852;
  const cmd = isWireless ? 0xd2 : 0x92;
  const { gate, demuxer } = createRunnerChannel(transport, 50);

  try {
    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([cmd]),
      expectedOpcode: cmd,
      timeoutMs: 1500,
    });
    const parsed = classifyBatteryReply("mouse-aerox5-wireless", reply.data);
    const summary =
      parsed.kind === "sleeping"
        ? "Aerox 5 Battery: SLEEPING (NACK 0xFF)"
        : parsed.kind === "ok"
          ? `Aerox 5 Battery: ${parsed.percent}% (charging=${String(parsed.isCharging)})`
          : `Aerox 5 Battery: ${parsed.reason}`;
    return { ok: true, summary, hex: toHex(reply.data, 12) };
  } finally {
    demuxer.dispose();
  }
}

export async function runNovaProStatusTest(transport: ITransport): Promise<RunnerResult> {
  const { gate, demuxer } = createRunnerChannel(transport, 50);
  try {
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
  } finally {
    demuxer.dispose();
  }
}

export async function runNovaProVolumeTest(transport: ITransport): Promise<RunnerResult> {
  const { gate, demuxer } = createRunnerChannel(transport, 50);
  try {
    const reply = await gate.sendAndAwait({
      reportType: "output",
      payload: new Uint8Array([0x20]),
      expectedOpcode: 0x20,
      timeoutMs: 2000,
    });
    return {
      ok: true,
      summary: `Nova Pro 0x06 20 -> wheelVolumeByte=${reply.data[2] ?? 0}`,
      hex: toHex(reply.data, 12),
    };
  } finally {
    demuxer.dispose();
  }
}
