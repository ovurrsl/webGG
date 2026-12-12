import {
  computeCrc32Ieee,
  encodeTenthsMmToActuationPair,
  SCHEMA19_BODY_END,
  SCHEMA19_BODY_START,
  SCHEMA19_PROFILE_SIZE,
} from "@webgg/core";
import {
  createDualSenseUsbMock,
  createHardwareFixtureTransport,
  DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD,
  type MockTransport,
} from "@webgg/transport";

export function isUiPreviewModeRequested(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("preview") === "ui";
}

export function getDualSenseOverlayConfig(): {
  readonly enabled: boolean;
  readonly background: "transparent" | "chroma" | "dark";
} | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("overlay") !== "dualsense") return null;
  const rawBg = params.get("bg");
  const background: "transparent" | "chroma" | "dark" =
    rawBg === "chroma" || rawBg === "dark" ? rawBg : "transparent";
  return { enabled: true, background };
}

function makePreviewSchema19Blob(
  name: string,
  actuationTenthsMm = 9,
  rtEnabled = true,
): Uint8Array {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);

  const pair = encodeTenthsMmToActuationPair(actuationTenthsMm);
  for (let idx = 0; idx < 68; idx++) {
    const actOff = 10_998 + idx * 2;
    blob[actOff] = pair.actuationByte;
    blob[actOff + 1] = pair.releaseByte;

    if (rtEnabled) {
      const byteIdx = Math.floor(idx / 8);
      const bitIdx = idx % 8;
      blob[12_055 + byteIdx] = (blob[12_055 + byteIdx] ?? 0) | (1 << bitIdx);
    }
    blob[12_068 + idx] = 2; // 0.2 mm Rapid Trigger sensitivity
    const protByteIdx = Math.floor(idx / 8);
    const protBitIdx = idx % 8;
    blob[12_138 + protByteIdx] = (blob[12_138 + protByteIdx] ?? 0) | (1 << protBitIdx);
  }
  blob[11_414] = 0x01; // 1000 Hz polling rate
  view.setUint32(12_152, 120, true); // 120 ms protection duration

  blob.fill(0xff, SCHEMA19_BODY_END, SCHEMA19_PROFILE_SIZE);
  view.setUint32(0, computeCrc32Ieee(blob.subarray(SCHEMA19_BODY_START, SCHEMA19_BODY_END)), true);
  return blob;
}

function makeAerox3DpiReply(
  stages: readonly { readonly x: number; readonly y: number; readonly lod: number }[],
  activeIndex: number,
): Uint8Array {
  const out = new Uint8Array(64);
  const view = new DataView(out.buffer);
  out[0] = 0xed;
  out[1] = stages.length;
  out[2] = activeIndex;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (!s) continue;
    const base = 3 + i * 5;
    view.setUint16(base, s.x, true);
    view.setUint16(base + 2, s.y, true);
    out[base + 4] = s.lod;
  }
  return out;
}

/**
 * Opt-in `?preview=ui` virtual SteelSeries devices backed by clean in-memory MockTransports
 * so mobile/tablet browsers (which lack WebHID) can explore all hardware studios cleanly.
 */
export function createVirtualPreviewTransports(): readonly MockTransport[] {
  let apexSlot = 1;
  const apexBlobs = new Map<number, Uint8Array>([
    [0, makePreviewSchema19Blob("Default 1", 9, true)],
    [1, makePreviewSchema19Blob("Default 1", 9, true)],
    [2, makePreviewSchema19Blob("CS2 Precision", 4, true)],
    [3, makePreviewSchema19Blob("Work", 20, false)],
    [4, makePreviewSchema19Blob("Night", 16, false)],
  ]);

  const apexMock = createHardwareFixtureTransport("apex-pro-gen3-dongle");
  apexMock.setAutoResponder((report, emit) => {
    const op = report.payload[0] ?? 0;
    if (op === 0xbc) {
      emit(0x00, new Uint8Array([0xbc, 0x01]));
    } else if (op === 0xd2) {
      emit(0x00, new Uint8Array([0xd2, 0x08])); // step 8 -> 35%
    } else if (op === 0x83) {
      const fileId = report.payload[2] ?? 12;
      const slot = Math.min(4, Math.max(0, (fileId >= 10 ? fileId - 10 : fileId) - 1));
      const offset = new DataView(
        report.payload.buffer,
        report.payload.byteOffset,
        report.payload.byteLength,
      ).getUint32(5, true);
      const blob = apexBlobs.get(slot) ?? makePreviewSchema19Blob(`Slot ${slot + 1}`);
      const feat = new Uint8Array(641);
      feat[0] = 0x83;
      feat[1] = 0x00;
      feat.set(blob.subarray(offset, offset + 512), 2);
      apexMock.enqueueFeatureResponse(feat);
      emit(0x00, new Uint8Array([0x83, 0x00]));
    } else if (op === 0x53 || op === 0x13) {
      apexSlot = Math.min(4, Math.max(0, report.payload[1] ?? apexSlot));
      emit(0x00, new Uint8Array([op, 0x00]));
    } else {
      emit(0x00, new Uint8Array([op, 0x00]));
    }
  });

  const aerox3Mock = createHardwareFixtureTransport("aerox-3-gen2-dongle");
  let a3Stages = [
    { x: 1000, y: 1000, lod: 0 },
    { x: 1600, y: 1600, lod: 0 },
    { x: 2400, y: 2400, lod: 0 },
    { x: 3000, y: 3000, lod: 0 },
  ];
  let a3Active = 3;
  let a3HighEff = false;
  aerox3Mock.setAutoResponder((report, emit) => {
    const op = report.payload[0] ?? 0;
    if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31, 0x2e, 0x36]));
    else if (op === 0xd2)
      emit(0x00, new Uint8Array([0xd2, 0x00, 0x64])); // 100%
    else if (op === 0xed) emit(0x00, makeAerox3DpiReply(a3Stages, a3Active));
    else if (op === 0xeb)
      emit(0x00, new Uint8Array([0xeb, 0x00, 0x02])); // 4000 Hz wireless, 1000 Hz wired
    else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
    else if (op === 0xe8) emit(0x00, new Uint8Array([0xe8, a3HighEff ? 1 : 0]));
    else if (op === 0x6d) {
      const cnt = Math.min(5, Math.max(1, report.payload[1] ?? 4));
      a3Active = Math.min(cnt - 1, report.payload[2] ?? 0);
      a3Stages = a3Stages.slice(0, cnt);
    } else if (op === 0x68) {
      a3HighEff = (report.payload[1] ?? 0) !== 0;
    }
  });

  const aerox5Mock = createHardwareFixtureTransport("aerox-5-dongle");
  const a5Stages = [
    { x: 400, y: 400, lod: 0 },
    { x: 800, y: 800, lod: 0 },
    { x: 1200, y: 1200, lod: 0 },
    { x: 2400, y: 2400, lod: 0 },
    { x: 3200, y: 3200, lod: 0 },
  ];
  aerox5Mock.setAutoResponder((report, emit) => {
    const op = report.payload[0] ?? 0;
    if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31, 0x31, 0x2e, 0x34]));
    else if (op === 0xd2)
      emit(0x00, new Uint8Array([0xd2, 0x13])); // step 19 -> 90%
    else if (op === 0xed) emit(0x00, makeAerox3DpiReply(a5Stages, 2)); // 1200 CPI (Seviye 3)
  });

  const novaMock = createHardwareFixtureTransport("nova-pro-base");
  let novaAnc = 0x02;
  let novaEqPreset = 0;
  novaMock.setAutoResponder((report, emit) => {
    const op = report.payload[0] ?? 0;
    if (op === 0xb0) {
      const rep = new Uint8Array(63);
      rep[0] = 0xb0;
      rep[2] = novaAnc;
      rep[5] = 8; // 100% headset (8/8 bars)
      rep[6] = 8; // 100% dock spare (8/8 bars)
      rep[12] = 0;
      rep[14] = 0x08; // headset ON
      emit(0x06, rep);
    } else if (op === 0x20) {
      const rep = new Uint8Array(63);
      rep[0] = 0x20;
      rep[2] = 44;
      rep[5] = novaEqPreset;
      for (let i = 0; i < 10; i++) rep[6 + i] = 20;
      rep[17] = 8;
      rep[18] = 4;
      rep[21] = 100;
      rep[23] = 100;
      rep[24] = 100;
      emit(0x06, rep);
    } else if (op === 0x80) {
      const rep = new Uint8Array(63);
      rep[0] = 0x80;
      rep[1] = 2;
      rep[2] = 7;
      rep[3] = 0;
      emit(0x06, rep);
    } else if (op === 0xbd) {
      novaAnc = report.payload[1] ?? novaAnc;
    } else if (op === 0x2e) {
      novaEqPreset = report.payload[1] ?? novaEqPreset;
    }
  });

  const qckMock = createHardwareFixtureTransport("qck-prism-xl");

  const arenaMock = createHardwareFixtureTransport("arena-9-base");
  arenaMock.setAutoResponder((report, emit) => {
    const op = report.payload[0] ?? 0;
    if (op === 0x10) {
      const fw = new Uint8Array(63);
      fw[0] = 0x10;
      fw.set(new TextEncoder().encode("2.7.11\x00\x002.2.17"), 1);
      emit(0x06, fw);
    } else if (op === 0x20) {
      const rep = new Uint8Array(63);
      rep[0] = 0x20;
      for (let i = 0; i < 10; i++) rep[4 + i] = 20;
      rep[17] = 100;
      rep[18] = 100;
      rep[19] = 100;
      rep[20] = 85;
      rep[21] = 85;
      rep[22] = 100;
      rep[24] = 1;
      emit(0x06, rep);
    } else if (op === 0x80) {
      const rep = new Uint8Array(63);
      rep[0] = 0x80;
      rep[1] = 2;
      rep[2] = 1;
      emit(0x06, rep);
    }
  });

  const dualSenseMock = createDualSenseUsbMock();
  const origDualSenseOpen = dualSenseMock.open.bind(dualSenseMock);
  dualSenseMock.open = async () => {
    await origDualSenseOpen();
    for (let step = 0; step < 6; step++) {
      setTimeout(
        () => {
          if (!dualSenseMock.isOpen()) return;
          const frame = DUALSENSE_CAPTURED_INPUT_0X01_PAYLOAD.slice();
          frame[6] = ((frame[6] ?? 0) + step) & 0xff;
          const nextTicks = (0x01d4c000 + step * 60_000) >>> 0;
          frame[27] = nextTicks & 0xff;
          frame[28] = (nextTicks >>> 8) & 0xff;
          frame[29] = (nextTicks >>> 16) & 0xff;
          frame[30] = (nextTicks >>> 24) & 0xff;
          dualSenseMock.emitInputReport(0x01, frame);
        },
        20 * (step + 1),
      );
    }
  };

  return [apexMock, aerox3Mock, aerox5Mock, novaMock, qckMock, arenaMock, dualSenseMock];
}
