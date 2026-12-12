/**
 * Test-only Playwright/Visual-Audit transport injector (`window.__WEBGG_E2E_MOCKS__`).
 * Production `apps/web` has NO `?preview=ui` mode and never seeds fake devices.
 * Both `e2e/web-app.spec.ts` and `scripts/visual-reference-audit.mjs` call this
 * helper via `page.addInitScript(...)` so full 9-device hardware flows can be
 * audited deterministically without physical USB devices attached.
 */

const SCHEMA19_PROFILE_SIZE = 12_288;
const SCHEMA19_BODY_START = 4;
const SCHEMA19_BODY_END = 12_156;

function computeCrc32Ieee(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeSchema19BlobBytes(name, actuationTenthsMm = 9, rtEnabled = true) {
  const blob = new Uint8Array(SCHEMA19_PROFILE_SIZE);
  const view = new DataView(blob.buffer);
  view.setUint32(4, 19, true);
  blob.set(new TextEncoder().encode(name).slice(0, 21), 10);

  // Match encodeTenthsMmToActuationPair(9) -> act=10, rel=11 (or tenths + 1 / + 2)
  const actByte = Math.max(1, Math.min(40, Math.round(actuationTenthsMm)));
  const relByte = Math.min(40, actByte + 1);
  for (let idx = 0; idx < 68; idx++) {
    const actOff = 10_998 + idx * 2;
    blob[actOff] = actByte;
    blob[actOff + 1] = relByte;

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
  return Array.from(blob);
}

/**
 * Injects the canonical 9-device test suite onto `window.__WEBGG_E2E_MOCKS__`.
 * @param {import("@playwright/test").Page} page
 */
export async function injectFullSuiteE2eMocks(page) {
  const apexSlotBlobs = [
    makeSchema19BlobBytes("Default 1", 9, true),
    makeSchema19BlobBytes("Default 1", 9, true),
    makeSchema19BlobBytes("CS2 Precision", 4, true),
    makeSchema19BlobBytes("Work", 20, false),
    makeSchema19BlobBytes("Night", 16, false),
  ];

  await page.addInitScript((blobsRaw) => {
    const apexBlobs = blobsRaw.map((arr) => new Uint8Array(arr));

    function makeTransport(cfg) {
      let openState = false;
      const listeners = new Set();
      const featQueue = [];
      const emit = (reportId, data) => {
        const buf = new Uint8Array(cfg.ioBytes);
        buf.set(data.subarray(0, cfg.ioBytes));
        for (const fn of [...listeners]) {
          fn({ reportId, data: buf, timestampMs: Date.now() });
        }
      };
      const enqueueFeat = (d) => featQueue.push(d);

      return {
        id: cfg.id,
        open: async () => {
          openState = true;
          cfg.onOpen?.(emit);
        },
        close: async () => {
          openState = false;
        },
        isOpen: () => openState,
        getSummary: () => ({
          vendorId: cfg.vendorId ?? 0x1038,
          productId: cfg.productId,
          productName: cfg.productName,
          channel: cfg.channel ?? "control",
          usagePage: cfg.usagePage ?? 0xffc0,
          usage: cfg.usage ?? 0x0001,
          input: { reportId: cfg.inputReportId ?? cfg.reportId, byteLength: cfg.ioBytes },
          output: {
            reportId: cfg.outputReportId ?? cfg.reportId,
            byteLength: cfg.outputBytes ?? cfg.ioBytes,
          },
          feature: { reportId: cfg.featureReportId ?? cfg.reportId, byteLength: cfg.featureBytes },
          ...(cfg.inputReports ? { inputReports: cfg.inputReports } : {}),
          ...(cfg.outputReports ? { outputReports: cfg.outputReports } : {}),
          ...(cfg.featureReports ? { featureReports: cfg.featureReports } : {}),
          allCollections: [],
        }),
        sendOutput: async (payload, reportId) =>
          cfg.onOutput?.(payload, emit, enqueueFeat, reportId),
        sendFeature: async (payload, reportId) =>
          cfg.onFeature?.(payload, emit, enqueueFeat, reportId),
        receiveFeature: async (reportId) => {
          if (cfg.onReceiveFeature) return cfg.onReceiveFeature(reportId);
          return featQueue.shift() ?? new Uint8Array(cfg.featureBytes);
        },
        onInputReport: (handler) => {
          listeners.add(handler);
          return () => listeners.delete(handler);
        },
      };
    }

    function makeAeroxDpiReply(stages, activeIndex) {
      const out = new Uint8Array(64);
      const view = new DataView(out.buffer);
      out[0] = 0xed;
      out[1] = stages.length;
      out[2] = activeIndex;
      for (let i = 0; i < stages.length; i++) {
        const s = stages[i];
        const base = 3 + i * 5;
        view.setUint16(base, s.x, true);
        view.setUint16(base + 2, s.y, true);
        out[base + 4] = s.lod;
      }
      return out;
    }

    function makeSenseiRivalTransport(initial) {
      const dpiPayload = new Uint8Array(32);
      const dpiView = new DataView(dpiPayload.buffer);
      dpiPayload[0] = 5;
      dpiPayload[1] = 1;
      const defaultDpis = [400, 800, 1600, 3200, 6400];
      for (let i = 0; i < 5; i++) {
        const base = 2 + i * 6;
        dpiView.setUint16(base, defaultDpis[i], true);
        dpiView.setUint16(base + 2, defaultDpis[i], true);
        dpiPayload[base + 4] = 3; // 1.0 mm
        dpiPayload[base + 5] = 3; // 1.0 mm
      }

      const perfPayload = new Uint8Array(12);
      perfPayload[0] = 4;
      perfPayload[1] = initial.activePerfIndex;
      // [reportCode, pollingCode]: (1000/1000), (1000/2000), (2000/4000), (8000/8000), fallback
      const perfPairs = [
        [3, 3],
        [3, 2],
        [2, 1],
        [0, 0],
        [0, 0],
      ];
      for (let i = 0; i < 5; i++) {
        perfPayload[2 + i * 2] = perfPairs[i][0];
        perfPayload[3 + i * 2] = perfPairs[i][1];
      }

      const buttonBytes = new Uint8Array(40);
      const defaultBtns = [0x01, 0x02, 0x03, 0x04, 0x05, 0x30, 0x31, 0x32];
      for (let i = 0; i < defaultBtns.length; i++) {
        buttonBytes[i * 5] = defaultBtns[i];
      }

      let motionSync = true;
      let lanMode = false;
      let maxPerf = initial.activePerfIndex === 3;
      let clickMs = initial.activePerfIndex === 3 ? 1 : 4;
      let scrollJumpEn = true;
      let scrollJumpMs = 500;
      let highEffThresh = 10;
      let highEffRate = 6;
      let sleepMs = 300_000;
      let ledMode = 0;

      return makeTransport({
        id: initial.id,
        productId: initial.productId,
        productName: initial.productName,
        ioBytes: 64,
        reportId: 0x00,
        featureBytes: 512,
        onOutput: (payload, emit) => {
          const op = payload[0] ?? 0;
          const out = new Uint8Array(64);
          out[0] = op;
          out[1] = 0x00;
          switch (op) {
            case 0xc4:
              out[2] = initial.modelCode;
              break;
            case 0xc3:
              out[2] = initial.colorCode;
              break;
            case 0x90:
              out.set(new TextEncoder().encode(initial.endpointFw), 2);
              out.set(new TextEncoder().encode(initial.mouseFw), 32);
              break;
            case 0xb0:
              out.set(
                new TextEncoder().encode(
                  (payload[1] ?? 0) === 0 ? initial.endpointSerial : initial.mouseSerial,
                ),
                2,
              );
              break;
            case 0xbc:
              out[2] = 1;
              break;
            case 0x92:
              out[2] = initial.mouseBattery;
              out[3] = 0;
              out[4] = initial.chargerBattery;
              break;
            case 0xb4:
              out.set(dpiPayload, 2);
              break;
            case 0x34:
              dpiPayload.set(payload.subarray(1, 33));
              break;
            case 0xad:
              out.set(perfPayload, 2);
              break;
            case 0x2d:
              perfPayload.set(payload.subarray(1, 13));
              break;
            case 0xaa:
              out.set(buttonBytes, 2);
              break;
            case 0x2a:
              buttonBytes.set(payload.subarray(1, 41));
              break;
            case 0x98:
              out[2] = motionSync ? 1 : 0;
              break;
            case 0x18:
              motionSync = (payload[1] ?? 0) !== 0;
              break;
            case 0x9a:
              out[2] = lanMode ? 1 : 0;
              break;
            case 0x1a:
              lanMode = (payload[1] ?? 0) !== 0;
              break;
            case 0x9b:
              out[2] = maxPerf ? 1 : 0;
              break;
            case 0x1b:
              maxPerf = (payload[1] ?? 0) !== 0;
              break;
            case 0x9c:
              new DataView(out.buffer).setUint32(2, clickMs, true);
              break;
            case 0x1c:
              clickMs = new DataView(
                payload.buffer,
                payload.byteOffset,
                payload.byteLength,
              ).getUint32(1, true);
              break;
            case 0x96:
              out[2] = 0;
              out[3] = scrollJumpEn ? 1 : 0;
              new DataView(out.buffer).setUint16(4, scrollJumpMs, true);
              break;
            case 0x16:
              scrollJumpEn = (payload[1] ?? 0) !== 0;
              scrollJumpMs = new DataView(
                payload.buffer,
                payload.byteOffset,
                payload.byteLength,
              ).getUint16(2, true);
              break;
            case 0x99:
              out[2] = 0;
              out[3] = highEffThresh;
              out[4] = highEffRate;
              break;
            case 0x19:
              highEffThresh = payload[2] ?? highEffThresh;
              highEffRate = payload[3] ?? highEffRate;
              break;
            case 0xa9:
              new DataView(out.buffer).setUint32(2, sleepMs, true);
              break;
            case 0x29:
              sleepMs = new DataView(
                payload.buffer,
                payload.byteOffset,
                payload.byteLength,
              ).getUint32(1, true);
              break;
            case 0xa5:
              out[2] = ledMode;
              break;
            case 0x25:
              ledMode = payload[1] ?? ledMode;
              break;
          }
          emit(0x00, out);
        },
      });
    }

    let apexSlot = 2;
    const handleApexReport = (payload, emit, enqueueFeat) => {
      const op = payload[0] ?? 0;
      if (op === 0xbc) emit(0x00, new Uint8Array([0xbc, 0x01]));
      else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x08]));
      else if (op === 0x83) {
        const fileId = payload[2] ?? 12;
        const slot = Math.min(4, Math.max(0, (fileId >= 10 ? fileId - 10 : fileId) - 1));
        const offset = new DataView(
          payload.buffer,
          payload.byteOffset,
          payload.byteLength,
        ).getUint32(5, true);
        const blob = apexBlobs[slot] ?? apexBlobs[0];
        const feat = new Uint8Array(641);
        feat[0] = 0x83;
        feat[1] = 0x00;
        feat.set(blob.subarray(offset, offset + 512), 2);
        enqueueFeat(feat);
        emit(0x00, new Uint8Array([0x83, 0x00]));
      } else if (op === 0x53 || op === 0x13) {
        apexSlot = Math.min(4, Math.max(0, payload[1] ?? apexSlot));
        emit(0x00, new Uint8Array([op, 0x00]));
      } else {
        emit(0x00, new Uint8Array([op, 0x00]));
      }
    };
    const apex = makeTransport({
      id: "e2e-apex-pro-gen3",
      productId: 0x1644,
      productName: "SteelSeries Apex Pro TKL Wireless Gen 3",
      ioBytes: 64,
      reportId: 0x00,
      featureBytes: 641,
      onOutput: handleApexReport,
      onFeature: handleApexReport,
    });

    let a3Stages = [
      { x: 1000, y: 1000, lod: 0 },
      { x: 1600, y: 1600, lod: 0 },
      { x: 2400, y: 2400, lod: 0 },
      { x: 3000, y: 3000, lod: 0 },
    ];
    let a3Active = 3;
    let a3HighEff = false;
    const aerox3 = makeTransport({
      id: "e2e-aerox-3-gen2",
      productId: 0x1890,
      productName: "SteelSeries Aerox 3 Wireless Gen 2",
      ioBytes: 64,
      reportId: 0x00,
      featureBytes: 512,
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31, 0x2e, 0x36]));
        else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x00, 0x64]));
        else if (op === 0xed) emit(0x00, makeAeroxDpiReply(a3Stages, a3Active));
        else if (op === 0xeb) emit(0x00, new Uint8Array([0xeb, 0x00, 0x02]));
        else if (op === 0xea) emit(0x00, new Uint8Array([0xea]));
        else if (op === 0xe8) emit(0x00, new Uint8Array([0xe8, a3HighEff ? 1 : 0]));
        else if (op === 0x6d) {
          const cnt = Math.min(5, Math.max(1, payload[1] ?? 4));
          a3Active = Math.min(cnt - 1, payload[2] ?? 0);
          a3Stages = a3Stages.slice(0, cnt);
        } else if (op === 0x68) {
          a3HighEff = (payload[1] ?? 0) !== 0;
        }
      },
    });

    const a5Stages = [
      { x: 400, y: 400, lod: 0 },
      { x: 800, y: 800, lod: 0 },
      { x: 1200, y: 1200, lod: 0 },
      { x: 2400, y: 2400, lod: 0 },
      { x: 3200, y: 3200, lod: 0 },
    ];
    const aerox5 = makeTransport({
      id: "e2e-aerox-5",
      productId: 0x1852,
      productName: "SteelSeries Aerox 5 Wireless",
      ioBytes: 64,
      reportId: 0x00,
      featureBytes: 512,
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xd0) emit(0x00, new Uint8Array([0xd0, 0x31, 0x2e, 0x31, 0x31, 0x2e, 0x34]));
        else if (op === 0xd2) emit(0x00, new Uint8Array([0xd2, 0x13]));
        else if (op === 0xed) emit(0x00, makeAeroxDpiReply(a5Stages, 2));
      },
    });

    let novaAnc = 0x02;
    let novaEqPreset = 0;
    const nova = makeTransport({
      id: "e2e-nova-pro",
      productId: 0x12e0,
      productName: "SteelSeries Arctis Nova Pro Wireless",
      ioBytes: 63,
      reportId: 0x06,
      featureBytes: 1023,
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
        if (op === 0xb0) {
          const rep = new Uint8Array(63);
          rep[0] = 0xb0;
          rep[2] = novaAnc;
          rep[5] = 8;
          rep[6] = 8;
          rep[14] = 0x08;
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
          emit(0x06, rep);
        } else if (op === 0xbd) {
          novaAnc = payload[1] ?? novaAnc;
        } else if (op === 0x2e) {
          novaEqPreset = payload[1] ?? novaEqPreset;
        }
      },
    });

    const qck = makeTransport({
      id: "e2e-qck-prism-xl",
      productId: 0x150d,
      productName: "SteelSeries QcK Prism Cloth XL",
      ioBytes: 64,
      reportId: 0x00,
      featureBytes: 524,
    });

    const arena = makeTransport({
      id: "e2e-arena-9",
      productId: 0x1a05,
      productName: "SteelSeries Arena 9",
      ioBytes: 63,
      reportId: 0x06,
      featureBytes: 520,
      onOutput: (payload, emit) => {
        const op = payload[0] ?? 0;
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
      },
    });

    const DS_FEATURE_0X20 = new Uint8Array([
      0x20, 0x4a, 0x75, 0x6c, 0x20, 0x20, 0x34, 0x20, 0x32, 0x30, 0x32, 0x35, 0x31, 0x30, 0x3a,
      0x31, 0x30, 0x3a, 0x33, 0x32, 0x02, 0x00, 0x04, 0x00, 0x21, 0x06, 0x00, 0x00, 0x2a, 0x00,
      0x10, 0x01, 0x00, 0xb8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x30,
      0x06, 0x00, 0x00, 0x3c, 0x00, 0x01, 0x00, 0x0a, 0x00, 0x02, 0x00, 0x06, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
    ]);
    const DS_FEATURE_0X05 = new Uint8Array([
      0x05, 0xfe, 0xff, 0x00, 0x00, 0x02, 0x00, 0x31, 0x22, 0xcb, 0xdd, 0xb5, 0x22, 0x43, 0xdd,
      0x01, 0x23, 0xfa, 0xdc, 0x1c, 0x02, 0x1c, 0x02, 0xe1, 0x1f, 0xf3, 0xdf, 0xca, 0x1f, 0xaf,
      0xdf, 0x34, 0x20, 0x37, 0xe0, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    const DS_FEATURE_0X09 = new Uint8Array([
      0x09, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x08, 0x25, 0x00, 0xa4, 0x97, 0x22, 0x4c, 0x8f,
      0xe0, 0x00, 0x00, 0x00, 0x00,
    ]);
    const DS_FEATURE_0X0B = new Uint8Array([
      0x0b, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x08, 0x25, 0x00, 0x01, 0xf2, 0x38, 0x2e, 0x93,
      0xd7, 0xf0, 0x00, 0xa4, 0x97, 0x22, 0x4c, 0x8f, 0xe0, 0x02, 0x31, 0x27, 0xf3, 0xdd, 0x50,
      0x4c, 0x03, 0x23, 0x97, 0xe8, 0xcd, 0xb5, 0x14, 0x00, 0x00, 0x00, 0x00,
    ]);
    const DS_FEATURE_0X22 = new Uint8Array([
      0x22, 0x02, 0x00, 0x21, 0x06, 0x00, 0x00, 0x2a, 0x00, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x4d, 0x50, 0xf6, 0x49, 0x18, 0x10, 0x0a, 0x00, 0x02, 0x00, 0x06, 0x00, 0x00,
      0x00, 0x19, 0x00, 0x00, 0x00, 0x21, 0x28, 0x01, 0x00, 0x04, 0x00, 0x02, 0x02, 0x00, 0x00,
      0x7a, 0x5f, 0x32, 0x08, 0x1c, 0x1b, 0x0b, 0x00, 0x3c, 0x00, 0x01, 0x00, 0x02, 0x04, 0x00,
      0x00, 0x00, 0x00, 0x00,
    ]);
    const DS_INPUT_0X01 = new Uint8Array([
      0x82, 0x80, 0x81, 0x7c, 0x00, 0x00, 0xa2, 0x08, 0x00, 0x00, 0x00, 0xba, 0xc9, 0x5c, 0x02,
      0xff, 0xff, 0x01, 0x00, 0xfd, 0xff, 0xcb, 0xfd, 0x0e, 0x1f, 0x49, 0x05, 0x25, 0x04, 0x6b,
      0xfd, 0x09, 0x85, 0x46, 0x72, 0x18, 0x80, 0x00, 0x00, 0x00, 0x16, 0x09, 0x09, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x16, 0x17, 0x6b, 0xfd, 0x11, 0x08, 0x00, 0x14, 0x13, 0xf6, 0x26, 0x75,
      0xd9, 0xb1, 0xa4,
    ]);
    let dsNvsUnlocked = false;
    let dsLastTestCmd = { deviceId: 3, actionId: 3 };
    let dsLastCalibReply = new Uint8Array([0x83, 0x01, 0x01, 0x02]);

    const dualsense = makeTransport({
      id: "e2e-dualsense-usb",
      vendorId: 0x054c,
      productId: 0x0ce6,
      productName: "DualSense Wireless Controller",
      channel: "gamepad",
      usagePage: 0x0001,
      usage: 0x0005,
      ioBytes: 63,
      outputBytes: 47,
      inputReportId: 0x01,
      outputReportId: 0x02,
      featureReportId: 0x05,
      featureBytes: 40,
      inputReports: [{ reportId: 0x01, byteLength: 63 }],
      outputReports: [{ reportId: 0x02, byteLength: 47 }],
      featureReports: [
        { reportId: 0x05, byteLength: 40 },
        { reportId: 0x08, byteLength: 46 },
        { reportId: 0x09, byteLength: 19 },
        { reportId: 0x0b, byteLength: 41 },
        { reportId: 0x20, byteLength: 63 },
        { reportId: 0x22, byteLength: 63 },
        { reportId: 0x80, byteLength: 63 },
        { reportId: 0x81, byteLength: 63 },
        { reportId: 0x82, byteLength: 9 },
      ],
      onOpen: (emit) => {
        for (let step = 0; step < 6; step++) {
          setTimeout(
            () => {
              const frame = DS_INPUT_0X01.slice();
              frame[6] = ((frame[6] ?? 0) + step) & 0xff;
              const nextTicks = (0x01d4c000 + step * 60_000) >>> 0;
              frame[27] = nextTicks & 0xff;
              frame[28] = (nextTicks >>> 8) & 0xff;
              frame[29] = (nextTicks >>> 16) & 0xff;
              frame[30] = (nextTicks >>> 24) & 0xff;
              emit(0x01, frame);
            },
            20 * (step + 1),
          );
        }
      },
      onFeature: (payload, _emit, _enq, reportId) => {
        if (reportId === 0x80) {
          const devId = payload[0] ?? 0;
          const actId = payload[1] ?? 0;
          dsLastTestCmd = { deviceId: devId, actionId: actId };
          if (devId === 3 && actId === 2) dsNvsUnlocked = true;
          else if (devId === 3 && actId === 1) dsNvsUnlocked = false;
        } else if (reportId === 0x82) {
          const action = payload[0] ?? 1;
          const calibType = payload[2] ?? 1;
          dsLastCalibReply = new Uint8Array([0x83, 0x01, calibType, action === 2 ? 2 : 1]);
        }
      },
      onReceiveFeature: (reportId) => {
        if (reportId === 0x20) return DS_FEATURE_0X20.slice();
        if (reportId === 0x22) return DS_FEATURE_0X22.slice();
        if (reportId === 0x05) return DS_FEATURE_0X05.slice();
        if (reportId === 0x09) return DS_FEATURE_0X09.slice();
        if (reportId === 0x0b) return DS_FEATURE_0X0B.slice();
        if (reportId === 0x81) {
          const resp = new Uint8Array(64);
          resp[0] = 0x81;
          resp[1] = dsLastTestCmd.deviceId;
          resp[2] = dsLastTestCmd.actionId;
          resp[3] = 0x02;
          if (dsLastTestCmd.deviceId === 3 && dsLastTestCmd.actionId === 3) {
            resp[4] = dsNvsUnlocked ? 0x00 : 0x01;
          } else if (dsLastTestCmd.deviceId === 1 && dsLastTestCmd.actionId === 19) {
            resp.set(new TextEncoder().encode("E442080CM10342049"), 4);
          } else if (dsLastTestCmd.deviceId === 4 && dsLastTestCmd.actionId === 3) {
            resp[4] = 0xfb;
            resp[5] = 0x0c;
          }
          return resp;
        }
        if (reportId === 0x83) {
          const resp = new Uint8Array(64);
          resp.set(dsLastCalibReply, 0);
          return resp;
        }
        return new Uint8Array(40);
      },
    });

    const senseiPro = makeSenseiRivalTransport({
      id: "e2e-sensei-pro-base",
      productId: 0x1880,
      productName: "SteelSeries Sensei Pro Base Station",
      modelCode: 0,
      colorCode: 0,
      endpointFw: "2.15.1",
      mouseFw: "2.16.0",
      endpointSerial: "SS-UWB-BASE01",
      mouseSerial: "SS-SENSEI-8K01",
      mouseBattery: 94,
      chargerBattery: 100,
      activePerfIndex: 3,
    });

    const rivalPro = makeSenseiRivalTransport({
      id: "e2e-rival-pro-dongle",
      productId: 0x1882,
      productName: "SteelSeries Rival Pro 8K Dongle",
      modelCode: 2,
      colorCode: 1,
      endpointFw: "2.15.1",
      mouseFw: "2.16.0",
      endpointSerial: "SS-UWB-DONGLE02",
      mouseSerial: "SS-RIVAL-8K02",
      mouseBattery: 88,
      chargerBattery: 255,
      activePerfIndex: 2,
    });

    const transports = [apex, aerox3, aerox5, nova, qck, arena, dualsense, senseiPro, rivalPro];
    if (!("hid" in navigator) || !navigator.hid) {
      try {
        Object.defineProperty(Navigator.prototype, "hid", {
          get: () => ({
            getDevices: async () => [],
            requestDevice: async () => [],
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
          }),
          configurable: true,
        });
      } catch {
        // ignore
      }
    }

    window.__WEBGG_E2E_MOCKS__ = {
      getTransports: () => transports,
    };
  }, apexSlotBlobs);
}
