import { describe, expect, it, vi } from "vitest";
import { resolveChannelLayout } from "../descriptor.js";
import { TransportError } from "../types.js";
import {
  listDeviceChannels,
  requestSteelSeriesDevice,
  subscribeWebHidHotplug,
  WebHidTransport,
} from "../webhid-transport.js";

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

  it("wraps browser DOMException errors into TransportError(IO_FAILED) preserving cause across WebHID operations (A7)", async () => {
    const domErr = new DOMException("Failed to write the report.", "NotAllowedError");
    const makeFailingDevice = (overrides: Partial<HIDDevice> = {}): HIDDevice =>
      ({
        vendorId: 0x1038,
        productId: 0x1644,
        productName: "Apex Pro TKL Gen 3",
        opened: false,
        collections: [
          {
            usagePage: 0xffc0,
            usage: 0x0001,
            type: 1,
            children: [],
            inputReports: [
              { reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 } as HIDReportItem] },
            ],
            outputReports: [
              { reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 } as HIDReportItem] },
            ],
            featureReports: [
              { reportId: 0x00, items: [{ reportSize: 8, reportCount: 641 } as HIDReportItem] },
            ],
          },
        ],
        open: async function () {
          (this as { opened: boolean }).opened = true;
        },
        close: async function () {
          (this as { opened: boolean }).opened = false;
        },
        sendReport: async () => {
          throw domErr;
        },
        sendFeatureReport: async () => {
          throw domErr;
        },
        receiveFeatureReport: async () => {
          throw domErr;
        },
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        ...overrides,
      }) as unknown as HIDDevice;

    const failOpen = new WebHidTransport(
      makeFailingDevice({
        open: async () => {
          throw domErr;
        },
      }),
      "control",
    );
    await expect(failOpen.open()).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
      cause: domErr,
    });

    const t = new WebHidTransport(makeFailingDevice(), "control");
    await t.open();

    await expect(t.sendOutput(new Uint8Array([0xbc]))).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
      cause: domErr,
    });
    await expect(t.sendFeature(new Uint8Array([0x83]))).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
      cause: domErr,
    });
    await expect(t.receiveFeature()).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
      cause: domErr,
    });
    await expect(t.receiveFeature(0x06)).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
    });

    const failClose = new WebHidTransport(
      makeFailingDevice({
        close: async () => {
          throw domErr;
        },
      }),
      "control",
    );
    await failClose.open();
    await expect(failClose.close()).rejects.toMatchObject({
      name: "TransportError",
      code: "IO_FAILED",
      cause: domErr,
    });

    const origNav = globalThis.navigator;
    vi.stubGlobal("navigator", {
      hid: {
        requestDevice: async () => {
          throw domErr;
        },
      },
    });
    try {
      await expect(requestSteelSeriesDevice("control")).rejects.toMatchObject({
        name: "TransportError",
        code: "IO_FAILED",
        cause: domErr,
      });
    } finally {
      vi.stubGlobal("navigator", origNav);
    }
  });

  it("drops inputreport events when a collection has no input report (layout.input === null) (A7)", async () => {
    const listeners = new Set<(ev: Event) => void>();
    const fakeDevice = {
      vendorId: 0x1038,
      productId: 0x12e0,
      productName: "Output-Only Collection Device",
      opened: false,
      collections: [
        {
          usagePage: 0xffc0,
          usage: 0x0001,
          type: 1,
          children: [],
          inputReports: [],
          outputReports: [
            { reportId: 0x06, items: [{ reportSize: 8, reportCount: 63 } as HIDReportItem] },
          ],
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
    } as unknown as HIDDevice;

    const transport = new WebHidTransport(fakeDevice, "control");
    await transport.open();
    const seen: number[] = [];
    transport.onInputReport((frame) => seen.push(frame.reportId));

    for (const fn of listeners) {
      fn({ reportId: 0x06, data: new DataView(new Uint8Array(63).buffer) } as unknown as Event);
      fn({ reportId: 0x07, data: new DataView(new Uint8Array(63).buffer) } as unknown as Event);
    }

    expect(seen).toEqual([]);
    await transport.close();
  });

  it("refcounts shared Linux HIDDevice across multiple WebHidTransport collections on open/close (A7)", async () => {
    let openCalls = 0;
    let closeCalls = 0;
    const sharedDevice = {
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
        openCalls++;
        (this as { opened: boolean }).opened = true;
      },
      close: async function () {
        closeCalls++;
        (this as { opened: boolean }).opened = false;
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as HIDDevice;

    const control = new WebHidTransport(sharedDevice, "control");
    const sync = new WebHidTransport(sharedDevice, "novaSync");

    await control.open();
    await sync.open();
    expect(openCalls).toBe(1);
    expect(sharedDevice.opened).toBe(true);
    expect(control.isOpen()).toBe(true);
    expect(sync.isOpen()).toBe(true);

    // Closing one channel must keep shared HIDDevice open for the sibling channel
    await control.close();
    expect(closeCalls).toBe(0);
    expect(sharedDevice.opened).toBe(true);
    expect(control.isOpen()).toBe(false);
    expect(sync.isOpen()).toBe(true);

    // Closing an already-closed channel again must not decrement sibling's refcount
    await control.close();
    expect(closeCalls).toBe(0);
    expect(sharedDevice.opened).toBe(true);

    // Closing the last open channel closes the shared HIDDevice exactly once
    await sync.close();
    expect(closeCalls).toBe(1);
    expect(sharedDevice.opened).toBe(false);
    expect(sync.isOpen()).toBe(false);
  });

  it("validates receiveFeature reportId against channel feature reportId (A7)", async () => {
    const fakeDevice = {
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
          featureReports: [
            { reportId: 0x06, items: [{ reportSize: 8, reportCount: 1023 } as HIDReportItem] },
          ],
        },
      ],
      open: async function () {
        (this as { opened: boolean }).opened = true;
      },
      close: async function () {
        (this as { opened: boolean }).opened = false;
      },
      receiveFeatureReport: async () => new DataView(new Uint8Array(1023).buffer),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as HIDDevice;

    const transport = new WebHidTransport(fakeDevice, "control");
    await transport.open();
    await expect(transport.receiveFeature(0x07)).rejects.toThrow(TransportError);
    const ok = await transport.receiveFeature(0x06);
    expect(ok.byteLength).toBe(1023);
    await transport.close();
  });

  it("lists available device channels and manages SteelSeries-filtered WebHID hotplug subscriptions", () => {
    const fakeDevice = {
      vendorId: 0x1038,
      productId: 0x1644,
      collections: [
        {
          usagePage: 0xffc0,
          usage: 0x0001,
          type: 1,
          children: [],
          inputReports: [],
          outputReports: [],
          featureReports: [],
        },
        {
          usagePage: 0xffc1,
          usage: 0x0001,
          type: 1,
          children: [],
          inputReports: [],
          outputReports: [],
          featureReports: [],
        },
      ],
    } as unknown as HIDDevice;

    expect(listDeviceChannels(fakeDevice)).toEqual(["control", "asyncEvent"]);

    // Safe no-op disposer when WebHID is unsupported
    const noopDispose = subscribeWebHidHotplug({ onConnect: () => undefined });
    expect(() => noopDispose()).not.toThrow();

    const listeners = new Map<string, Set<(ev: Event) => void>>();
    const origNav = globalThis.navigator;
    vi.stubGlobal("navigator", {
      hid: {
        requestDevice: async () => [],
        addEventListener: (type: string, fn: (ev: Event) => void) => {
          const set = listeners.get(type) ?? new Set<(ev: Event) => void>();
          set.add(fn);
          listeners.set(type, set);
        },
        removeEventListener: (type: string, fn: (ev: Event) => void) => {
          listeners.get(type)?.delete(fn);
        },
      },
    });
    try {
      const connected: number[] = [];
      const disconnected: number[] = [];
      const dispose = subscribeWebHidHotplug({
        onConnect: (d) => connected.push(d.productId),
        onDisconnect: (d) => disconnected.push(d.productId),
      });

      const emitHotplug = (type: string, vendorId: number, productId: number) => {
        for (const fn of listeners.get(type) ?? []) {
          fn({ device: { vendorId, productId } } as unknown as Event);
        }
      };

      emitHotplug("connect", 0x1038, 0x1892);
      emitHotplug("connect", 0x046d, 0xc52b); // non-SteelSeries ignored
      emitHotplug("disconnect", 0x1038, 0x1890);
      emitHotplug("disconnect", 0x1234, 0x5678);

      expect(connected).toEqual([0x1892]);
      expect(disconnected).toEqual([0x1890]);

      dispose();
      emitHotplug("connect", 0x1038, 0x1646);
      expect(connected).toEqual([0x1892]);
    } finally {
      vi.stubGlobal("navigator", origNav);
    }
  });

  it("serializes concurrent open() calls on the same HIDDevice to prevent Chrome state-in-progress errors", async () => {
    let openCalls = 0;
    let releaseOpen!: () => void;
    const sharedDevice = {
      vendorId: 0x1038,
      productId: 0x1644,
      productName: "Apex Pro TKL Wireless Gen 3",
      opened: false,
      collections: [
        {
          usagePage: 0xffc0,
          usage: 0x0001,
          type: 1,
          children: [],
          inputReports: [
            { reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 } as HIDReportItem] },
          ],
          outputReports: [
            { reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 } as HIDReportItem] },
          ],
          featureReports: [],
        },
        {
          usagePage: 0xffc1,
          usage: 0x0001,
          type: 1,
          children: [],
          inputReports: [
            { reportId: 0x00, items: [{ reportSize: 8, reportCount: 64 } as HIDReportItem] },
          ],
          outputReports: [],
          featureReports: [],
        },
      ],
      open: async function () {
        openCalls++;
        await new Promise<void>((resolve) => {
          releaseOpen = resolve;
        });
        (this as { opened: boolean }).opened = true;
      },
      close: async function () {
        (this as { opened: boolean }).opened = false;
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as HIDDevice;

    const tCtrl = new WebHidTransport(sharedDevice, "control");
    const tAsync = new WebHidTransport(sharedDevice, "asyncEvent");

    const p1 = tCtrl.open();
    const p2 = tCtrl.open();
    const p3 = tAsync.open();
    await Promise.resolve();
    expect(openCalls).toBe(1);
    releaseOpen();
    await Promise.all([p1, p2, p3]);
    expect(openCalls).toBe(1);
    expect(tCtrl.isOpen()).toBe(true);
    expect(tAsync.isOpen()).toBe(true);
  });
});
