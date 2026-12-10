import { createHardwareFixtureTransport } from "@webgg/transport";
import { describe, expect, it } from "vitest";
import { resolveDeviceByPid, resolveSiblingModePid } from "../registry/device-catalog.js";
import { LogicalDeviceManager } from "../registry/logical-device.js";

describe("LogicalDeviceManager dual-transport coalescing (Karar 2/8)", () => {
  it("coalesces wired and wireless PIDs of the same physical device into one LogicalDevice defaulting to wired", () => {
    const manager = new LogicalDeviceManager();
    const dongle = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    const wired = createHardwareFixtureTransport("apex-pro-gen3-wired");

    manager.attachTransport(dongle);
    expect(manager.listLogicalDevices()).toHaveLength(1);
    expect(manager.listLogicalDevices()[0]?.activeMode).toBe("wireless");

    manager.attachTransport(wired);
    const devices = manager.listLogicalDevices();
    expect(devices).toHaveLength(1);
    expect(devices[0]?.activeMode).toBe("wired");
    expect(devices[0]?.availableModes).toEqual(["wired", "wireless"]);
    expect(devices[0]?.activeTransport.id).toBe(wired.id);
  });

  it("supports manual [USB-C / 2.4 GHz] transport switching and emits receiver-cache warning on Gen 3 switch", () => {
    const manager = new LogicalDeviceManager();
    const dongle = createHardwareFixtureTransport("apex-pro-gen3-dongle");
    const wired = createHardwareFixtureTransport("apex-pro-gen3-wired");

    manager.attachTransport(dongle);
    manager.attachTransport(wired);

    const id = manager.listLogicalDevices()[0]?.logicalId;
    expect(id).toBeDefined();

    const switchResult = manager.selectTransportMode(id as string, "wireless");
    expect(switchResult.activeMode).toBe("wireless");
    expect(switchResult.cacheSyncWarning).toBe(true);
    expect(manager.getLogicalDevice(id as string)?.activeTransport.id).toBe(dongle.id);
  });

  it("falls back automatically to wireless when wired cable is detached", () => {
    const manager = new LogicalDeviceManager();
    const dongle = createHardwareFixtureTransport("aerox-3-gen2-dongle");
    const wired = createHardwareFixtureTransport("aerox-3-gen2-wired");

    manager.attachTransport(dongle);
    manager.attachTransport(wired);
    expect(manager.listLogicalDevices()[0]?.activeMode).toBe("wired");

    manager.detachTransport(wired.id);
    const remaining = manager.listLogicalDevices();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.activeMode).toBe("wireless");
    expect(remaining[0]?.availableModes).toEqual(["wireless"]);
  });

  it("resolves Arena 9 0x1A05 as baseStation (not wireless) and attaches as baseStation (A3)", () => {
    const resolved = resolveDeviceByPid(0x1a05);
    expect(resolved).not.toBeNull();
    expect(resolved?.entry.family).toBe("audio-arena-9");
    expect(resolved?.mode).toBe("baseStation");

    const wired = resolveDeviceByPid(0x1a02);
    expect(wired?.entry.family).toBe("audio-arena-9");
    expect(wired?.mode).toBe("wired");

    const manager = new LogicalDeviceManager();
    const arena9 = createHardwareFixtureTransport("arena-9-base");
    const snap = manager.attachTransport(arena9);
    expect(snap.logicalId).toBe("audio-arena-9");
    expect(snap.activeMode).toBe("baseStation");
  });

  it("resolves sibling mode PIDs for all dual-PID catalog entries and returns null for single-mode/unknown", () => {
    expect(resolveSiblingModePid(0x1890)).toMatchObject({
      currentMode: "wireless",
      siblingMode: "wired",
      siblingPid: 0x1892,
    });
    expect(resolveSiblingModePid(0x1892)).toMatchObject({
      currentMode: "wired",
      siblingMode: "wireless",
      siblingPid: 0x1890,
    });
    expect(resolveSiblingModePid(0x1644)).toMatchObject({
      currentMode: "wireless",
      siblingMode: "wired",
      siblingPid: 0x1646,
    });
    expect(resolveSiblingModePid(0x1646)).toMatchObject({
      currentMode: "wired",
      siblingMode: "wireless",
      siblingPid: 0x1644,
    });
    expect(resolveSiblingModePid(0x1852)).toMatchObject({
      currentMode: "wireless",
      siblingMode: "wired",
      siblingPid: 0x1854,
    });
    expect(resolveSiblingModePid(0x1854)).toMatchObject({
      currentMode: "wired",
      siblingMode: "wireless",
      siblingPid: 0x1852,
    });
    expect(resolveSiblingModePid(0x1a05)).toMatchObject({
      currentMode: "baseStation",
      siblingMode: "wired",
      siblingPid: 0x1a02,
    });
    expect(resolveSiblingModePid(0x1a02)).toMatchObject({
      currentMode: "wired",
      siblingMode: "baseStation",
      siblingPid: 0x1a05,
    });

    expect(resolveSiblingModePid(0x12e0)).toBeNull();
    expect(resolveSiblingModePid(0x150d)).toBeNull();
    expect(resolveSiblingModePid(0x1645)).toBeNull();
    expect(resolveSiblingModePid(0x9999)).toBeNull();
  });
});
