import { describe, expect, it } from "vitest";
import { resolveChannelLayout } from "../descriptor.js";
import { WebHidTransport } from "../webhid-transport.js";

describe("Review Fixes: novaSync usage relaxation, unique IDs, and Linux reportId isolation", () => {
  it("resolves novaSync (0xFF00) even when vendor usage is not 0x0001 (#6)", () => {
    const collections: HIDCollectionInfo[] = [
      {
        usagePage: 0xff00,
        usage: 0x0002,
        type: 1,
        children: [],
        inputReports: [
          { reportId: 0x07, items: [{ reportSize: 8, reportCount: 63 } as HIDReportItem] },
        ],
        outputReports: [],
        featureReports: [],
      },
    ];
    const layout = resolveChannelLayout(collections, "novaSync");
    expect(layout).not.toBeNull();
    expect(layout?.usage).toBe(0x0002);
    expect(layout?.input).toEqual({ reportId: 0x07, byteLength: 63 });
  });

  it("assigns distinct transport IDs to two identical WebHID devices and filters inputreport by collection reportId (#2, #5)", async () => {
    const listeners = new Set<(ev: Event) => void>();
    const makeFakeDevice = (): HIDDevice =>
      ({
        vendorId: 0x1038,
        productId: 0x12e0,
        productName: "Arctis Nova Pro Wireless",
        opened: false,
        collections: [
          {
            usagePage: 0xffc0,
            usage: 0x0001,
            type: 1,
            children: [],
            inputReports: [
              { reportId: 0x06, items: [{ reportSize: 8, reportCount: 63 } as HIDReportItem] },
            ],
            outputReports: [
              { reportId: 0x06, items: [{ reportSize: 8, reportCount: 63 } as HIDReportItem] },
            ],
            featureReports: [],
          },
          {
            usagePage: 0xff00,
            usage: 0x0001,
            type: 1,
            children: [],
            inputReports: [
              { reportId: 0x07, items: [{ reportSize: 8, reportCount: 63 } as HIDReportItem] },
            ],
            outputReports: [],
            featureReports: [],
          },
        ],
        open: async function () {
          (this as { opened: boolean }).opened = true;
        },
        close: async function () {
          (this as { opened: boolean }).opened = false;
        },
        addEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
          listeners.add(fn as (ev: Event) => void);
        },
        removeEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
          listeners.delete(fn as (ev: Event) => void);
        },
      }) as unknown as HIDDevice;

    const t1 = new WebHidTransport(makeFakeDevice(), "control");
    const t2 = new WebHidTransport(makeFakeDevice(), "control");
    expect(t1.id).not.toBe(t2.id);

    await t1.open();
    const seenIds: number[] = [];
    t1.onInputReport((frame) => seenIds.push(frame.reportId));

    // Simulate Linux multi-collection device emitting BOTH ReportID 0x07 and ReportID 0x06
    for (const fn of listeners) {
      fn({ reportId: 0x07, data: new DataView(new Uint8Array(63).buffer) } as unknown as Event);
      fn({ reportId: 0x06, data: new DataView(new Uint8Array(63).buffer) } as unknown as Event);
    }

    expect(seenIds).toEqual([0x06]);
    await t1.close();
  });
});
