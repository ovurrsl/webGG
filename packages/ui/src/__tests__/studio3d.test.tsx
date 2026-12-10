import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DEFAULT_AEROX3_RGB,
  DEFAULT_AEROX3_STAGES,
  type DecodedSchema19KeyState,
  ISO_UK_TKL_88_KEYS,
} from "@webgg/drivers";
import {
  NOVA_OLED_HEIGHT,
  NOVA_OLED_WIDTH,
  OLED_HEIGHT,
  OLED_WIDTH,
  Oled128x40Buffer,
  Oled128x64Buffer,
} from "@webgg/effects";
import axe from "axe-core";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebGGStage } from "../primitives/Primitives.js";
import {
  buildHardwareStudioSummary,
  DEFAULT_OLED_BG_RGBA,
  DEFAULT_OLED_FG_RGBA,
  HardwareStudio3DCanvas,
  isSafeLocalGlbUrl,
  loadLocalGlbOverride,
  type StudioDeskDeviceItem,
  StudioOrbitController,
  unpackNovaProOled128x64ToRgba,
  unpackOledBitmapToRgba,
} from "../studio3d/index.js";
import { createAeroxMouseModel } from "../studio3d/models/aerox-mice-model.js";
import { createApexProGen3Model } from "../studio3d/models/apex-pro-gen3-model.js";
import {
  createArena9Model,
  createNovaProModel,
  createQckPrismModel,
} from "../studio3d/models/nova-pro-and-wave3-models.js";

const SAMPLE_KEY_STATES: readonly DecodedSchema19KeyState[] = Array.from(
  { length: 92 },
  (_, idx) => ({
    physicalIndex: idx,
    actuationTenthsMm: idx === 16 ? 4 : 20,
    rtEnabled: idx === 16,
    rtTenthsMm: 2,
    protectionEnabled: idx === 16,
  }),
);

const DESK_DEVICES: readonly StudioDeskDeviceItem[] = [
  {
    logicalId: "keyboard-apex-pro-gen3",
    displayName: "Apex Pro TKL Wireless Gen 3 (ISO UK)",
    family: "keyboard-apex-pro-gen3",
    activeMode: "wireless",
    batteryPercent: 78,
    isCharging: false,
  },
  {
    logicalId: "mouse-aerox3-gen2",
    displayName: "Aerox 3 Wireless Gen 2",
    family: "mouse-aerox3-gen2",
    activeMode: "wireless",
    batteryPercent: 85,
    isCharging: false,
  },
  {
    logicalId: "headset-nova-pro",
    displayName: "Arctis Nova Pro Wireless (PC/PS)",
    family: "headset-nova-pro",
    activeMode: "baseStation",
    batteryPercent: 90,
    isCharging: false,
  },
  {
    logicalId: "mousemat-qck-prism",
    displayName: "SteelSeries QcK Prism Cloth XL",
    family: "mousemat-qck-prism",
    activeMode: "wired",
    isWave3ReadOnly: false,
  },
  {
    logicalId: "audio-arena-9",
    displayName: "SteelSeries Arena 9",
    family: "audio-arena-9",
    activeMode: "baseStation",
    isWave3ReadOnly: true,
  },
];

async function runAxe(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe("Heavy 3D Hardware Studio (studio3d)", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders accessible WebGL-unavailable fallback in desk and focus modes with 0 inline styles and 0 axe violations", async () => {
    for (const theme of ["dark", "light"] as const) {
      const deskView = render(
        <WebGGStage theme={theme} accent="amber">
          <HardwareStudio3DCanvas
            locale="en"
            theme={theme}
            accent="amber"
            mode="desk"
            quality="balanced"
            cameraPreset="overview"
            deskDevices={DESK_DEVICES}
          />
        </WebGGStage>,
      );

      const deskFallback = screen.getByTestId("webgg-studio-3d");
      expect(deskFallback.getAttribute("role")).toBe("img");
      expect(deskFallback.className).toContain("webgg-3d-fallback");
      expect(deskFallback.getAttribute("aria-label")).toContain("3D Desk Studio");
      expect(deskView.container.querySelector("[style]")).toBeNull();
      expect(screen.getByText(/Studio Overview/i)).toBeTruthy();
      expect(screen.getByText(/Wave 3 Read-Only 3D Preview/i)).toBeTruthy();
      await runAxe(deskView.container);
      deskView.unmount();

      const focusView = render(
        <WebGGStage theme={theme} accent="cyan">
          <HardwareStudio3DCanvas
            locale="tr"
            theme={theme}
            accent="cyan"
            mode="focus"
            quality="ultra"
            cameraPreset="xray"
            focusedDevice={DESK_DEVICES[0]}
            apexState={{
              selectedKeyIds: ["W", "A", "S", "D"],
              keyStates: SAMPLE_KEY_STATES,
              currentActuationTenthsMm: 4,
              currentRtEnabled: true,
              currentRtTenthsMm: 2,
              currentProtectionEnabled: true,
              oledBitmap640: new Uint8Array(640),
            }}
          />
        </WebGGStage>,
      );

      const focusFallback = screen.getByTestId("webgg-studio-3d");
      expect(focusFallback.getAttribute("role")).toBe("img");
      expect(focusFallback.className).toContain("webgg-3d-fallback");
      expect(focusView.container.querySelector("[style]")).toBeNull();
      expect(screen.getByText(/X-Ray Switch Kesiti/i)).toBeTruthy();
      expect(screen.getByText(/Actuation 0\.4 mm/i)).toBeTruthy();
      await runAxe(focusView.container);
      focusView.unmount();
    }
  });

  it("renders mouse and Wave 3 Arena 9 focus summaries cleanly", () => {
    const mouseSummary = buildHardwareStudioSummary({
      locale: "en",
      mode: "focus",
      quality: "eco",
      cameraPreset: "underside",
      focusedDevice: DESK_DEVICES[1],
      mouseState: {
        dpiStages: DEFAULT_AEROX3_STAGES,
        activeDpiIndex: 2,
        rgbZones: DEFAULT_AEROX3_RGB,
      },
    });
    expect(mouseSummary.isWave3ReadOnly).toBe(false);
    expect(mouseSummary.telemetryLines.some((l) => l.includes("CPI 1600"))).toBe(true);

    const arenaSummary = buildHardwareStudioSummary({
      locale: "en",
      mode: "focus",
      quality: "balanced",
      cameraPreset: "overview",
      focusedDevice: {
        logicalId: "audio-arena-9",
        displayName: "SteelSeries Arena 9",
        family: "audio-arena-9",
      },
    });
    expect(arenaSummary.isWave3ReadOnly).toBe(true);
    expect(arenaSummary.wave3BadgeLabel).toBe("Wave 3 Read-Only 3D Preview");

    const qckSummary = buildHardwareStudioSummary({
      locale: "en",
      mode: "focus",
      quality: "balanced",
      cameraPreset: "overview",
      focusedDevice: DESK_DEVICES[3],
      qckPrismState: {
        rgbZones: [
          { r: 255, g: 82, b: 0 },
          { r: 0, g: 168, b: 255 },
        ],
      },
    });
    expect(qckSummary.isWave3ReadOnly).toBe(false);
    expect(qckSummary.wave3BadgeLabel).toBeNull();
    expect(qckSummary.telemetryLines.some((l) => l.includes("rgb(255,82,0)"))).toBe(true);
  });

  it("enforces same-origin and local-only GLB override URL validation", async () => {
    expect(isSafeLocalGlbUrl("/models/foo.glb")).toBe(true);
    expect(isSafeLocalGlbUrl("/models/keyboard-apex-pro-gen3.glb?v=2")).toBe(true);
    expect(
      isSafeLocalGlbUrl("blob:http://localhost:3000/123e4567-e89b-12d3-a456-426614174000"),
    ).toBe(true);
    expect(isSafeLocalGlbUrl("blob:https://webgg.local/abc-123")).toBe(true);

    expect(isSafeLocalGlbUrl("https://evil.com/foo.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("http://evil.com/models/foo.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("//evil.com/models/foo.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLocalGlbUrl("data:model/gltf-binary;base64,AAAA")).toBe(false);
    expect(isSafeLocalGlbUrl("file:///C:/models/foo.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("/models/../secret.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("/other/foo.glb")).toBe(false);
    expect(isSafeLocalGlbUrl("")).toBe(false);

    await expect(loadLocalGlbOverride("https://evil.com/foo.glb")).rejects.toThrow(
      /Blocked unsafe or cross-origin GLB override URL/i,
    );
  });

  it("clamps spherical coordinates, interpolates presets, and never mutates DOM .style in StudioOrbitController", () => {
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 50);
    const el = document.createElement("div");

    // Trap any write to el.style.*
    Object.defineProperty(el, "style", {
      get() {
        throw new Error("CSP Violation: StudioOrbitController must never touch element.style");
      },
    });

    const invalidateSpy = vi.fn();
    const controller = new StudioOrbitController(camera, el, {
      minPhi: 0.2,
      maxPhi: 2.6,
      minRadius: 1.0,
      maxRadius: 8.0,
      damping: 12,
      onInvalidate: invalidateSpy,
    });

    // Clamp upper/lower phi and radius
    controller.setSphericalTarget(0, 10, 99, [0, 0, 0], true);
    let state = controller.getState();
    expect(state.phi).toBeCloseTo(2.6, 5);
    expect(state.radius).toBeCloseTo(8.0, 5);

    controller.setSphericalTarget(0, -3, 0.05, [0, 0, 0], true);
    state = controller.getState();
    expect(state.phi).toBeCloseTo(0.2, 5);
    expect(state.radius).toBeCloseTo(1.0, 5);

    // Preset smooth interpolation
    controller.setPreset("xray", "focus", "keyboard-apex-pro-gen3", false);
    expect(invalidateSpy).toHaveBeenCalled();

    let moving = true;
    for (let i = 0; i < 120 && moving; i++) {
      moving = controller.step(1 / 60);
    }
    expect(moving).toBe(false);
    const settled = controller.getState();
    expect(settled.target.x).toBeCloseTo(2.15, 2);
    expect(settled.radius).toBeCloseTo(1.45, 2);

    // Keyboard orbit & zoom accessibility
    fireEvent.keyDown(el, { key: "ArrowLeft" });
    fireEvent.keyDown(el, { key: "+" });
    controller.step(0.1);
    expect(controller.getState().theta).not.toBeCloseTo(settled.theta, 4);

    // Wheel zoom with passive: false preventDefault
    const wheelEvt = new WheelEvent("wheel", { deltaY: 120, cancelable: true });
    el.dispatchEvent(wheelEvt);
    expect(wheelEvt.defaultPrevented).toBe(true);

    // Pointer drag (jsdom lacks global PointerEvent, so use MouseEvent with pointerId)
    const beforeDrag = controller.getState();
    const makePointer = (type: string, clientX: number, clientY: number) =>
      Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }), {
        pointerId: 1,
      });
    el.dispatchEvent(makePointer("pointerdown", 100, 100));
    el.dispatchEvent(makePointer("pointermove", 160, 120));
    el.dispatchEvent(makePointer("pointerup", 160, 120));
    controller.step(0.1);
    const afterDrag = controller.getState();
    expect(afterDrag.theta).not.toBeCloseTo(beforeDrag.theta, 4);
    expect(afterDrag.phi).not.toBeCloseTo(beforeDrag.phi, 4);

    controller.dispose();
  });

  it("accurately unpacks 640-byte vertical-page OLED bitmaps into 128x40 RGBA textures", () => {
    const oled = new Oled128x40Buffer();
    oled.clear();
    oled.setPixel(0, 0, true);
    oled.setPixel(127, 39, true);
    oled.setPixel(10, 15, true);

    const packed = oled.packVerticalPages640();
    const rgba = new Uint8ClampedArray(OLED_WIDTH * OLED_HEIGHT * 4);
    unpackOledBitmapToRgba(packed, rgba);

    // Pixel (0, 0) ON -> foreground RGBA
    expect(Array.from(rgba.slice(0, 4))).toEqual([...DEFAULT_OLED_FG_RGBA]);
    // Pixel (1, 0) OFF -> background RGBA
    expect(Array.from(rgba.slice(4, 8))).toEqual([...DEFAULT_OLED_BG_RGBA]);
    // Pixel (10, 15) ON
    const idx10_15 = (15 * OLED_WIDTH + 10) * 4;
    expect(Array.from(rgba.slice(idx10_15, idx10_15 + 4))).toEqual([...DEFAULT_OLED_FG_RGBA]);
    // Pixel (127, 39) ON
    const idxLast = (39 * OLED_WIDTH + 127) * 4;
    expect(Array.from(rgba.slice(idxLast, idxLast + 4))).toEqual([...DEFAULT_OLED_FG_RGBA]);
  });

  it("unpacks 128x64 Nova Pro OLED bitmaps (both 8192 B pixel flags and 1024 B packed strips) into RGBA textures", () => {
    const pixelFlags = new Uint8Array(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT);
    pixelFlags[0] = 1; // (0, 0)
    pixelFlags[63 * NOVA_OLED_WIDTH + 127] = 1; // (127, 63)

    const rgbaFromFlags = new Uint8ClampedArray(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4);
    unpackNovaProOled128x64ToRgba(pixelFlags, rgbaFromFlags);
    expect(Array.from(rgbaFromFlags.slice(0, 4))).toEqual([...DEFAULT_OLED_FG_RGBA]);
    expect(Array.from(rgbaFromFlags.slice(4, 8))).toEqual([...DEFAULT_OLED_BG_RGBA]);
    const lastOffset = (63 * NOVA_OLED_WIDTH + 127) * 4;
    expect(Array.from(rgbaFromFlags.slice(lastOffset, lastOffset + 4))).toEqual([
      ...DEFAULT_OLED_FG_RGBA,
    ]);

    const buf = new Oled128x64Buffer();
    buf.clear();
    buf.setPixel(5, 10, true);
    buf.setPixel(90, 42, true);
    const [leftStrip, rightStrip] = buf.packNovaProFeatureStrips();
    const packed1024 = new Uint8Array(1024);
    packed1024.set(leftStrip.subarray(5), 0);
    packed1024.set(rightStrip.subarray(5), 512);

    const rgbaFromPacked = new Uint8ClampedArray(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT * 4);
    unpackNovaProOled128x64ToRgba(packed1024, rgbaFromPacked);
    const off5_10 = (10 * NOVA_OLED_WIDTH + 5) * 4;
    const off90_42 = (42 * NOVA_OLED_WIDTH + 90) * 4;
    expect(Array.from(rgbaFromPacked.slice(off5_10, off5_10 + 4))).toEqual([
      ...DEFAULT_OLED_FG_RGBA,
    ]);
    expect(Array.from(rgbaFromPacked.slice(off90_42, off90_42 + 4))).toEqual([
      ...DEFAULT_OLED_FG_RGBA,
    ]);
  });

  it("syncs Apex Pro perKeyRgb + Dual Actuation laser plane and Nova Pro live 128x64 OLED bitmap", () => {
    const apex = createApexProGen3Model({ includeXrayCutaway: true });
    apex.update({
      elapsedSeconds: 0.4,
      reducedMotion: false,
      cameraPreset: "xray",
      accent: "amber",
      apexState: {
        selectedKeyIds: ["W"],
        keyStates: SAMPLE_KEY_STATES,
        currentActuationTenthsMm: 4,
        currentRtEnabled: true,
        currentRtTenthsMm: 2,
        dualActuationEnabled: true,
        secondaryActuationTenthsMm: 36,
        perKeyRgb: { W: { r: 255, g: 0, b: 128 }, D: { r: 0, g: 255, b: 128 } },
      },
    });
    const dualPlane = apex.group.getObjectByName("omnipoint-dual-actuation-plane");
    expect(dualPlane).toBeDefined();
    expect(dualPlane?.visible).toBe(true);
    expect(dualPlane?.position.y).toBeLessThan(0.3);

    apex.update({
      elapsedSeconds: 0.5,
      reducedMotion: false,
      cameraPreset: "xray",
      accent: "amber",
      apexState: {
        selectedKeyIds: ["W"],
        keyStates: SAMPLE_KEY_STATES,
        dualActuationEnabled: false,
      },
    });
    expect(dualPlane?.visible).toBe(false);
    apex.dispose();

    const customBitmap = new Uint8Array(NOVA_OLED_WIDTH * NOVA_OLED_HEIGHT);
    customBitmap[10] = 1;
    const nova = createNovaProModel();
    nova.update({
      elapsedSeconds: 0.2,
      reducedMotion: false,
      cameraPreset: "oled",
      accent: "cyan",
      novaProState: {
        status: null,
        oledBitmap128x64: customBitmap,
      },
    });
    // Fallback back to status when oledBitmap128x64 is null
    nova.update({
      elapsedSeconds: 0.4,
      reducedMotion: false,
      cameraPreset: "oled",
      accent: "cyan",
      novaProState: {
        status: null,
        oledBitmap128x64: null,
      },
    });
    nova.dispose();
  });

  it("instantiates, updates, raycast-interacts, and cleanly disposes all 6 SteelSeries 3D models", () => {
    const onSelectKeys = vi.fn();
    const apex = createApexProGen3Model({ includeXrayCutaway: true });
    expect(apex.interactiveTargets.length).toBe(ISO_UK_TKL_88_KEYS.length * 2);

    const ctx = {
      elapsedSeconds: 1.25,
      reducedMotion: false,
      cameraPreset: "xray" as const,
      accent: "cyan" as const,
      apexState: {
        selectedKeyIds: ["W"],
        keyStates: SAMPLE_KEY_STATES,
        currentActuationTenthsMm: 4,
        currentRtEnabled: true,
        currentRtTenthsMm: 2,
        currentProtectionEnabled: true,
        oledBitmap640: new Uint8Array(640),
        onSelectKeys,
      },
    };
    apex.update(ctx);

    const apexHousing = apex.group.getObjectByName("omnipoint-xray-housing") as
      | THREE.Mesh
      | undefined;
    expect(apexHousing).toBeDefined();
    expect(apexHousing?.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const apexHousingMat = apexHousing?.material as THREE.MeshPhysicalMaterial;
    expect(apexHousingMat.ior).toBeGreaterThanOrEqual(1.5);
    expect(apexHousingMat.clearcoat).toBeGreaterThanOrEqual(0.7);

    // Simulate raycast click + Shift+click on analog key 'D'
    const dKeyMesh = apex.interactiveTargets.find((t) => t.userData.keyId === "D");
    expect(dKeyMesh).toBeDefined();
    if (dKeyMesh) {
      const handled = apex.handleRaycastHit?.(
        { distance: 1, point: new THREE.Vector3(), object: dKeyMesh },
        true,
        ctx,
      );
      expect(handled).toBe(true);
      expect(onSelectKeys).toHaveBeenCalledWith(["W", "D"]);
    }
    apex.dispose();

    const aerox3 = createAeroxMouseModel("mouse-aerox3-gen2");
    aerox3.update({
      elapsedSeconds: 0.5,
      reducedMotion: false,
      cameraPreset: "underside",
      accent: "amber",
      mouseState: { rgbZones: DEFAULT_AEROX3_RGB, batteryPercent: 18 },
    });
    const aerox3Shell = aerox3.group.getObjectByName("aerox-shell") as THREE.Mesh | undefined;
    expect(aerox3Shell?.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((aerox3Shell?.material as THREE.MeshPhysicalMaterial | undefined)?.transparent).toBe(
      false,
    );
    aerox3.dispose();

    const aerox5 = createAeroxMouseModel("mouse-aerox5-wireless");
    aerox5.update({
      elapsedSeconds: 0.5,
      reducedMotion: true,
      cameraPreset: "xray",
      accent: "emerald",
      mouseState: { rgbZones: DEFAULT_AEROX3_RGB, batteryPercent: 90 },
    });
    const aerox5Shell = aerox5.group.getObjectByName("aerox-shell") as THREE.Mesh | undefined;
    expect(aerox5Shell?.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const aerox5ShellMat = aerox5Shell?.material as THREE.MeshPhysicalMaterial;
    expect(aerox5ShellMat.transparent).toBe(true);
    expect(aerox5ShellMat.ior).toBeGreaterThanOrEqual(1.5);
    expect(aerox5ShellMat.clearcoat).toBeGreaterThanOrEqual(0.7);
    aerox5.dispose();

    const nova = createNovaProModel();
    nova.update({
      elapsedSeconds: 0.8,
      reducedMotion: false,
      cameraPreset: "xray",
      accent: "violet",
      novaProState: {
        status: {
          connectionState: "connected",
          headsetBatteryBars: 6,
          headsetBatteryPercent: 75,
          dockBatteryBars: 8,
          powerByte: 0x08,
          micMuted: true,
          ancMode: "anc",
          sidetoneLevel: 2,
          wheelVolumeByte: 55,
          eqBandsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          autoOffMinutes: 30,
          micVolume: 100,
          micLedBrightness: 5,
          gainMode: "high",
        },
      },
    });
    const novaShell = nova.group.getObjectByName("nova-left-earcup-shell") as
      | THREE.Mesh
      | undefined;
    expect(novaShell?.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const novaShellMat = novaShell?.material as THREE.MeshPhysicalMaterial;
    expect(novaShellMat.transparent).toBe(true);
    expect(novaShellMat.ior).toBeGreaterThanOrEqual(1.5);
    expect(novaShellMat.clearcoat).toBeGreaterThanOrEqual(0.7);
    nova.dispose();

    const arena = createArena9Model();
    arena.update({
      elapsedSeconds: 1.0,
      reducedMotion: false,
      cameraPreset: "overview",
      accent: "ice",
    });
    expect(arena.group.getObjectByName("arena9-subwoofer")?.position.toArray()).toEqual([
      -0.68, 0, 0.42,
    ]);
    arena.dispose();

    const arenaDesk = createArena9Model({ layout: "desk" });
    arenaDesk.update({
      elapsedSeconds: 1.0,
      reducedMotion: false,
      cameraPreset: "overview",
      accent: "amber",
    });
    expect(arenaDesk.group.getObjectByName("arena9-center-bar")?.position.toArray()).toEqual([
      -0.2, 0.034, -0.88,
    ]);
    expect(arenaDesk.group.getObjectByName("arena9-subwoofer")?.position.toArray()).toEqual([
      -3.65, 0, -1.25,
    ]);
    expect(arenaDesk.group.getObjectByName("arena9-control-pod")?.position.toArray()).toEqual([
      2.35, 0.034, -0.58,
    ]);
    arenaDesk.dispose();

    const novaDesk = createNovaProModel({ layout: "desk" });
    const baseStation = novaDesk.group.getObjectByName("nova-pro-base-station");
    expect(baseStation?.position.x).toBeLessThanOrEqual(0);
    expect(baseStation?.position.z).toBeLessThan(0);
    novaDesk.dispose();

    const qck = createQckPrismModel();
    qck.update({
      elapsedSeconds: 1.0,
      reducedMotion: true,
      cameraPreset: "overview",
      accent: "amber",
      qckPrismState: {
        rgbZones: [
          { r: 10, g: 20, b: 30 },
          { r: 40, g: 50, b: 60 },
        ],
      },
    });
    qck.dispose();
  });
});
