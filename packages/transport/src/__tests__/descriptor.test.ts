import { describe, expect, it } from "vitest";
import {
  calculateReportByteLength,
  inspectHidCollections,
  padPayload,
  resolveChannelLayout,
} from "../descriptor.js";
import { TransportError } from "../types.js";

function makeCollection(opts: {
  usagePage: number;
  usage: number;
  inputBytes?: number;
  outputBytes?: number;
  featureBytes?: number;
  reportId?: number;
}): HIDCollectionInfo {
  const id = opts.reportId ?? 0;
  const makeReports = (bytes?: number): HIDReportInfo[] =>
    bytes === undefined
      ? []
      : [
          {
            reportId: id,
            items: [{ reportSize: 8, reportCount: bytes } as HIDReportItem],
          },
        ];

  return {
    usagePage: opts.usagePage,
    usage: opts.usage,
    type: 1,
    children: [],
    inputReports: makeReports(opts.inputBytes),
    outputReports: makeReports(opts.outputBytes),
    featureReports: makeReports(opts.featureBytes),
  };
}

describe("HID descriptor parser and exact payload sizing", () => {
  it("calculates byte length from arbitrary bit-sized items rounding up to full bytes", () => {
    const report: HIDReportInfo = {
      reportId: 0,
      items: [
        { reportSize: 8, reportCount: 63 } as HIDReportItem,
        { reportSize: 1, reportCount: 8 } as HIDReportItem,
      ],
    };
    expect(calculateReportByteLength(report)).toBe(64);
  });

  it("resolves Apex Pro TKL Gen 3 0xFFC0 control channel with exact 641 B feature length", () => {
    const collections = [
      makeCollection({
        usagePage: 0xffc0,
        usage: 0x0001,
        reportId: 0x00,
        inputBytes: 64,
        outputBytes: 64,
        featureBytes: 641,
      }),
    ];

    const layout = resolveChannelLayout(collections, "control");
    expect(layout).toEqual({
      channel: "control",
      usagePage: 0xffc0,
      usage: 0x0001,
      input: { reportId: 0x00, byteLength: 64 },
      output: { reportId: 0x00, byteLength: 64 },
      feature: { reportId: 0x00, byteLength: 641 },
    });
  });

  it("resolves Arctis Nova Pro 0xFFC0 control channel with ReportID 0x06 and 63 B In/Out + 1023 B Feature", () => {
    const collections = [
      makeCollection({
        usagePage: 0xffc0,
        usage: 0x0001,
        reportId: 0x06,
        inputBytes: 63,
        outputBytes: 63,
        featureBytes: 1023,
      }),
      makeCollection({
        usagePage: 0xff00,
        usage: 0x0001,
        reportId: 0x07,
        inputBytes: 63,
        outputBytes: 63,
        featureBytes: 63,
      }),
    ];

    const control = resolveChannelLayout(collections, "control");
    expect(control?.output).toEqual({ reportId: 0x06, byteLength: 63 });
    expect(control?.feature).toEqual({ reportId: 0x06, byteLength: 1023 });

    const novaSync = resolveChannelLayout(collections, "novaSync");
    expect(novaSync?.input).toEqual({ reportId: 0x07, byteLength: 63 });
  });

  it("resolves 0xFFC1 read-only async event channel (64 B input, no output/feature)", () => {
    const collections = [
      makeCollection({
        usagePage: 0xffc1,
        usage: 0x0001,
        reportId: 0x00,
        inputBytes: 64,
      }),
    ];

    const layout = resolveChannelLayout(collections, "asyncEvent");
    expect(layout).toEqual({
      channel: "asyncEvent",
      usagePage: 0xffc1,
      usage: 0x0001,
      input: { reportId: 0x00, byteLength: 64 },
      output: null,
      feature: null,
    });
  });

  it("summarizes multi-collection Linux-style HIDDevice into structured inspection rows", () => {
    const collections = [
      makeCollection({
        usagePage: 0xffc0,
        usage: 0x0001,
        inputBytes: 64,
        outputBytes: 64,
        featureBytes: 512,
      }),
      makeCollection({
        usagePage: 0xffc1,
        usage: 0x0001,
        inputBytes: 64,
      }),
    ];

    const rows = inspectHidCollections(collections);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.usagePage).toBe(0xffc0);
    expect(rows[0]?.feature?.byteLength).toBe(512);
    expect(rows[1]?.usagePage).toBe(0xffc1);
    expect(rows[1]?.output).toBeNull();
  });

  it("zero-pads short payloads to exact descriptor length and rejects oversized payloads", () => {
    const padded = padPayload(new Uint8Array([0x90, 0x00]), 64);
    expect(padded.length).toBe(64);
    expect(padded[0]).toBe(0x90);
    expect(padded[1]).toBe(0x00);
    expect(padded[63]).toBe(0x00);

    expect(() => padPayload(new Uint8Array(642), 641)).toThrow(TransportError);
    expect(() => padPayload(new Uint8Array(64), 63)).toThrow(TransportError);
  });
});
