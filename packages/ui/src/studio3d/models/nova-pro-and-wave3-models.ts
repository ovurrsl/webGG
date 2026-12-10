import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  createBrushedMetalRoughnessTexture,
  createClothWeaveTextures,
  createNovaOledTextureSurface,
  createOledTextureSurface,
  disposeObject3DResources,
} from "../textures.js";
import {
  accentToHex,
  type DeviceModelHandle,
  enableShadowSubtree,
  type ModelUpdateContext,
} from "./shared.js";

function createHeadsetStandAndArc(): {
  readonly headsetGroup: THREE.Group;
  readonly leftCupShellMat: THREE.MeshPhysicalMaterial;
  readonly leftPlateMat: THREE.MeshStandardMaterial;
  readonly micMuteLedMat: THREE.MeshStandardMaterial;
  readonly driverCoil: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
} {
  const headsetGroup = new THREE.Group();
  headsetGroup.name = "nova-pro-headset";

  const brushedRoughness = createBrushedMetalRoughnessTexture();
  const steelBandMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.88,
    roughness: 0.24,
    roughnessMap: brushedRoughness,
  });
  const innerStrapMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.85,
    metalness: 0.04,
  });
  const earcupMat = new THREE.MeshStandardMaterial({
    color: 0x161a23,
    roughness: 0.52,
    metalness: 0.14,
  });
  const leftCupShellMat = new THREE.MeshPhysicalMaterial({
    color: 0x161a23,
    roughness: 0.45,
    metalness: 0.18,
    ior: 1.48,
    reflectivity: 0.25,
    clearcoat: 0.08,
    clearcoatRoughness: 0.5,
    transparent: false,
    opacity: 1,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.78,
    metalness: 0.02,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x262f3f,
    metalness: 0.85,
    roughness: 0.28,
  });
  const leftPlateMat = new THREE.MeshStandardMaterial({
    color: 0x262f3f,
    metalness: 0.85,
    roughness: 0.28,
    transparent: false,
    opacity: 1,
  });

  // Spring-steel PVD outer headband arc
  const headbandArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.042, 16, 48, Math.PI * 1.15),
    steelBandMat,
  );
  headbandArc.rotation.z = -Math.PI * 0.075;
  headbandArc.position.set(0, 0.94, 0);
  headsetGroup.add(headbandArc);

  // ComfortMAX suspended inner strap
  const innerStrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.024, 12, 36, Math.PI * 0.95),
    innerStrapMat,
  );
  innerStrap.rotation.z = Math.PI * 0.025;
  innerStrap.position.set(0, 0.91, 0);
  headsetGroup.add(innerStrap);

  // Left & Right Earcups + Cushions + Magnetic Speaker Plates
  const buildCup = (side: -1 | 1) => {
    const cupRoot = new THREE.Group();
    cupRoot.position.set(side * 0.57, 0.54, 0);

    const hanger = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.22, 0.06, 2, 0.01), steelBandMat);
    hanger.position.set(side * 0.05, 0.22, 0);
    cupRoot.add(hanger);

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.16, 32),
      side === -1 ? leftCupShellMat : earcupMat,
    );
    if (side === -1) {
      shell.name = "nova-left-earcup-shell";
    }
    shell.rotation.z = Math.PI / 2;
    cupRoot.add(shell);

    const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.068, 16, 32), cushionMat);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.set(-side * 0.095, 0, 0);
    cupRoot.add(cushion);

    const speakerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.024, 28),
      side === -1 ? leftPlateMat : plateMat,
    );
    speakerPlate.rotation.z = Math.PI / 2;
    speakerPlate.position.set(side * 0.088, 0, 0);
    cupRoot.add(speakerPlate);

    return cupRoot;
  };

  const leftCup = buildCup(-1);
  const rightCup = buildCup(1);
  headsetGroup.add(leftCup, rightCup);

  // Internal 40mm Neodymium Driver + ANC mic + Battery Bay inside Left Earcup (revealed in X-Ray)
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.57, 0.54, 0);

  const driverCoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.15, 0.055, 28),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.35,
      metalness: 0.88,
      roughness: 0.2,
    }),
  );
  driverCoil.rotation.z = Math.PI / 2;
  driverGroup.add(driverCoil);

  const ancMicCapsule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x34d399,
      emissiveIntensity: 0.55,
      metalness: 0.5,
      roughness: 0.3,
    }),
  );
  ancMicCapsule.rotation.z = Math.PI / 2;
  ancMicCapsule.position.set(0.02, 0.1, 0.06);
  driverGroup.add(ancMicCapsule);
  headsetGroup.add(driverGroup);

  // Retractable ClearCast Gen 2 Boom Mic on Left Earcup + Mute LED tip
  const boomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.42, 0.14),
    new THREE.Vector3(-0.58, 0.34, 0.36),
    new THREE.Vector3(-0.4, 0.3, 0.52),
    new THREE.Vector3(-0.22, 0.31, 0.58),
  ]);
  const boomMesh = new THREE.Mesh(
    new THREE.TubeGeometry(boomCurve, 24, 0.016, 10, false),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.4 }),
  );
  headsetGroup.add(boomMesh);

  const micCapsule = new THREE.Mesh(
    new RoundedBoxGeometry(0.042, 0.036, 0.075, 2, 0.012),
    earcupMat,
  );
  micCapsule.position.set(-0.21, 0.31, 0.59);
  headsetGroup.add(micCapsule);

  const micMuteLedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
  });
  const micMuteLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), micMuteLedMat);
  micMuteLed.position.set(-0.19, 0.31, 0.625);
  headsetGroup.add(micMuteLed);

  return { headsetGroup, leftCupShellMat, leftPlateMat, micMuteLedMat, driverCoil };
}

export function createNovaProModel(options?: {
  readonly layout?: "focus" | "desk" | undefined;
}): DeviceModelHandle {
  const isDesk = options?.layout === "desk";
  const group = new THREE.Group();
  group.name = "headset-nova-pro";

  const oledSurface = createNovaOledTextureSurface();
  const { headsetGroup, leftCupShellMat, leftPlateMat, micMuteLedMat, driverCoil } =
    createHeadsetStandAndArc();
  if (isDesk) {
    headsetGroup.position.set(-0.42, 0, 0.42);
    headsetGroup.rotation.y = 0.32;
  } else {
    headsetGroup.position.set(-0.42, 0, -0.05);
  }
  group.add(headsetGroup);

  // Paired Wireless Base Station DAC (positioned cleanly at right in Focus, behind headset on Desk)
  const baseStation = new THREE.Group();
  baseStation.name = "nova-pro-base-station";
  baseStation.position.set(isDesk ? -0.2 : 1.05, 0, isDesk ? -0.85 : 0.2);

  const dacBodyMat = new THREE.MeshStandardMaterial({
    color: 0x121620,
    roughness: 0.36,
    metalness: 0.38,
  });
  const dacBody = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.24, 0.68, 4, 0.028), dacBodyMat);
  dacBody.position.set(0, 0.12, 0);
  baseStation.add(dacBody);

  // Angled Front Face + Live 128x64 OLED Screen
  const oledScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.2),
    new THREE.MeshStandardMaterial({
      map: oledSurface.texture,
      emissiveMap: oledSurface.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.4,
      roughness: 0.16,
    }),
  );
  oledScreen.rotation.x = -0.36;
  oledScreen.position.set(-0.12, 0.16, 0.342);
  baseStation.add(oledScreen);

  // Anodized Aluminum Volume Wheel
  const wheelMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.075, 28),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.2 }),
  );
  wheelMesh.rotation.x = Math.PI / 2 - 0.36;
  wheelMesh.position.set(0.24, 0.155, 0.345);
  baseStation.add(wheelMesh);

  // Spare Battery Dock Bay + LED Indicator on right side of Base Station
  const dockBayLedMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x34d399,
    emissiveIntensity: 1.4,
  });
  const dockBaySlot = new THREE.Mesh(
    new RoundedBoxGeometry(0.06, 0.04, 0.22, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.5 }),
  );
  dockBaySlot.position.set(0.42, 0.14, 0);
  const dockBayLed = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.16), dockBayLedMat);
  dockBayLed.position.set(0.425, 0.165, 0);
  baseStation.add(dockBaySlot, dockBayLed);

  group.add(baseStation);
  enableShadowSubtree(group, true, true);

  let lastStatusKey = "";
  let lastCustomOledRef: Uint8Array | null | undefined;
  let lastXray: boolean | null = null;

  return {
    group,
    interactiveTargets: [headsetGroup, baseStation],
    update(ctx: ModelUpdateContext) {
      const status = ctx.novaProState?.status ?? null;
      const customOled = ctx.novaProState?.oledBitmap128x64;
      const hasCustomOled = Boolean(
        customOled &&
          (customOled.byteLength === 8192 ||
            customOled.byteLength === 1024 ||
            customOled.byteLength === 1034),
      );
      if (hasCustomOled && customOled) {
        if (customOled !== lastCustomOledRef) {
          lastCustomOledRef = customOled;
          lastStatusKey = "";
          oledSurface.updateFromBitmap128x64(customOled);
        }
      } else {
        lastCustomOledRef = null;
        const statusKey = status
          ? `${status.headsetBatteryBars}|${status.dockBatteryBars}|${status.ancMode}|${status.wheelVolumeByte ?? ""}|${status.gainMode}|${status.micMuted}`
          : "standby";
        if (statusKey !== lastStatusKey) {
          lastStatusKey = statusKey;
          oledSurface.updateNovaProStatus(status);
        }
      }

      const isXray = ctx.cameraPreset === "xray";
      if (isXray !== lastXray) {
        lastXray = isXray;
        if (isXray) {
          leftCupShellMat.transparent = true;
          leftCupShellMat.opacity = 0.22;
          leftCupShellMat.roughness = 0.16;
          leftCupShellMat.ior = 1.54;
          leftCupShellMat.reflectivity = 0.65;
          leftCupShellMat.specularIntensity = 0.9;
          leftCupShellMat.clearcoat = 0.78;
          leftCupShellMat.clearcoatRoughness = 0.12;
          leftCupShellMat.depthWrite = false;
        } else {
          leftCupShellMat.transparent = false;
          leftCupShellMat.opacity = 1;
          leftCupShellMat.roughness = 0.45;
          leftCupShellMat.ior = 1.48;
          leftCupShellMat.reflectivity = 0.25;
          leftCupShellMat.specularIntensity = 1.0;
          leftCupShellMat.clearcoat = 0.08;
          leftCupShellMat.clearcoatRoughness = 0.5;
          leftCupShellMat.depthWrite = true;
        }
        leftCupShellMat.needsUpdate = true;

        leftPlateMat.transparent = isXray;
        leftPlateMat.opacity = isXray ? 0.22 : 1;
        leftPlateMat.depthWrite = !isXray;
        leftPlateMat.needsUpdate = true;
      }

      if (isXray && !ctx.reducedMotion) {
        driverCoil.material.emissiveIntensity = 0.55 + 0.35 * Math.sin(ctx.elapsedSeconds * 3.8);
      }

      if (status?.micMuted) {
        micMuteLedMat.color.setHex(0xef4444);
        micMuteLedMat.emissive.setHex(0xef4444);
        micMuteLedMat.emissiveIntensity = 1.6;
      } else {
        micMuteLedMat.color.setHex(0x22d3ee);
        micMuteLedMat.emissive.setHex(0x22d3ee);
        micMuteLedMat.emissiveIntensity = 0.45;
      }

      const dockBars = status?.dockBatteryBars ?? 6;
      if (dockBars <= 1) {
        dockBayLedMat.color.setHex(0xfb7185);
        dockBayLedMat.emissive.setHex(0xfb7185);
      } else {
        dockBayLedMat.color.setHex(0x34d399);
        dockBayLedMat.emissive.setHex(0x34d399);
      }

      if (status?.wheelVolumeByte !== null && status?.wheelVolumeByte !== undefined) {
        wheelMesh.rotation.y = (status.wheelVolumeByte / 100) * Math.PI * 2;
      }
    },
    dispose() {
      oledSurface.dispose();
      disposeObject3DResources(group);
    },
  };
}

export function createArena9Model(options?: {
  readonly layout?: "focus" | "desk" | undefined;
}): DeviceModelHandle {
  const isDesk = options?.layout === "desk";
  const group = new THREE.Group();
  group.name = "audio-arena-9";

  const oledSurface = createOledTextureSurface();
  oledSurface.updateTextLines("ARENA 9 5.1", "WAVE 3 PREVIEW");

  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.44,
    metalness: 0.22,
  });
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.28,
  });
  const prismMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  const buildSatellite = (x: number, y: number, z: number, yaw: number): THREE.Group => {
    const sat = new THREE.Group();
    sat.position.set(x, y, z);
    sat.rotation.y = yaw;

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.05, 24), cabinetMat);
    stand.position.set(0, 0.025, 0);
    sat.add(stand);

    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 10, 28), prismMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.set(0, 0.05, 0);
    sat.add(baseRing);

    const body = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.56, 0.22, 4, 0.03), cabinetMat);
    body.position.set(0, 0.34, 0);
    sat.add(body);

    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24), coneMat);
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(0, 0.29, 0.112);
    sat.add(woofer);

    const tweeter = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), coneMat);
    tweeter.position.set(0, 0.48, 0.105);
    sat.add(tweeter);

    const rearGlow = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.42, 0.02, 2, 0.008), prismMat);
    rearGlow.position.set(0, 0.34, -0.112);
    sat.add(rearGlow);

    return sat;
  };

  // Front L/R, Rear Wireless L/R
  if (isDesk) {
    group.add(
      buildSatellite(-1.65, 0.034, -1.0, 0.24),
      buildSatellite(1.35, 0.034, -1.0, -0.24),
      buildSatellite(-3.55, 0, 0.75, 1.95),
      buildSatellite(3.55, 0, 0.75, -1.95),
    );
  } else {
    group.add(
      buildSatellite(-1.45, 0, -0.45, 0.28),
      buildSatellite(1.45, 0, -0.45, -0.28),
      buildSatellite(-1.65, 0, 0.95, 2.35),
      buildSatellite(1.65, 0, 0.95, -2.35),
    );
  }

  // Center Channel Bar
  const centerGroup = new THREE.Group();
  centerGroup.name = "arena9-center-bar";
  if (isDesk) {
    centerGroup.position.set(-0.2, 0.034, -0.88);
  } else {
    centerGroup.position.set(0, 0, -0.58);
  }
  const centerBar = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.19, 0.22, 3, 0.024), cabinetMat);
  centerBar.position.set(0, 0.12, 0);
  centerGroup.add(centerBar);
  for (const cx of [-0.34, 0, 0.34]) {
    const driver = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), coneMat);
    driver.rotation.x = Math.PI / 2;
    driver.position.set(cx, 0.12, 0.112);
    centerGroup.add(driver);
  }
  group.add(centerGroup);

  // Down-firing 6.5" Subwoofer
  const subGroup = new THREE.Group();
  subGroup.name = "arena9-subwoofer";
  if (isDesk) {
    subGroup.position.set(-3.65, 0, -1.25);
  } else {
    subGroup.position.set(-0.68, 0, 0.42);
  }
  const subCab = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.72, 0.68, 4, 0.035), cabinetMat);
  subCab.position.set(0, 0.42, 0);
  const subGlow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 10, 32), prismMat);
  subGlow.rotation.x = Math.PI / 2;
  subGlow.position.set(0, 0.04, 0);
  subGroup.add(subCab, subGlow);
  group.add(subGroup);

  // Angled OLED Control Pod
  const podGroup = new THREE.Group();
  podGroup.name = "arena9-control-pod";
  if (isDesk) {
    podGroup.position.set(2.35, 0.034, -0.58);
  } else {
    podGroup.position.set(0.85, 0, 0.75);
  }
  const podBody = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.14, 0.34, 3, 0.022), cabinetMat);
  podBody.position.set(0, 0.08, 0);
  const podScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.075),
    new THREE.MeshStandardMaterial({
      map: oledSurface.texture,
      emissiveMap: oledSurface.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.35,
    }),
  );
  podScreen.rotation.x = -Math.PI / 3;
  podScreen.position.set(0, 0.155, -0.02);
  const podDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.045, 24),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.22 }),
  );
  podDial.position.set(0, 0.165, 0.08);
  podGroup.add(podBody, podScreen, podDial);
  group.add(podGroup);

  enableShadowSubtree(group, true, true);
  const tmpColor = new THREE.Color();

  return {
    group,
    interactiveTargets: [group],
    update(ctx: ModelUpdateContext) {
      if (ctx.reducedMotion) {
        prismMat.emissive.setHex(accentToHex(ctx.accent));
        prismMat.color.setHex(accentToHex(ctx.accent));
      } else {
        const hue = (ctx.elapsedSeconds * 0.08) % 1;
        tmpColor.setHSL(hue, 0.85, 0.56);
        prismMat.emissive.copy(tmpColor);
        prismMat.color.copy(tmpColor);
      }
    },
    dispose() {
      oledSurface.dispose();
      disposeObject3DResources(group);
    },
  };
}

export function createQckPrismModel(options?: {
  readonly width?: number | undefined;
  readonly depth?: number | undefined;
}): DeviceModelHandle {
  const width = options?.width ?? 4.6;
  const depth = options?.depth ?? 2.35;
  const group = new THREE.Group();
  group.name = "mousemat-qck-prism";

  const { bumpMap, roughnessMap } = createClothWeaveTextures();

  // Rubber anti-slip base
  const rubberBase = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.04, 0.022, depth + 0.04, 2, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x070a0f, roughness: 0.85, metalness: 0.05 }),
  );
  rubberBase.position.set(0, 0.011, 0);
  group.add(rubberBase);

  // Micro-woven cloth surface
  const clothSurface = new THREE.Mesh(
    new RoundedBoxGeometry(width, 0.018, depth, 2, 0.008),
    new THREE.MeshStandardMaterial({
      color: 0x131722,
      roughness: 0.82,
      metalness: 0.04,
      bumpMap,
      bumpScale: 0.008,
      roughnessMap,
    }),
  );
  clothSurface.position.set(0, 0.024, 0);
  group.add(clothSurface);

  // 360-degree 2-zone neon RGB edge light-guide tube (split into left & right halves for 2 zones)
  const hw = width * 0.5 + 0.016;
  const hd = depth * 0.5 + 0.016;
  const r = 0.08;

  const zone0Points = [
    new THREE.Vector3(0, 0.028, -hd),
    new THREE.Vector3(-hw + r, 0.028, -hd),
    new THREE.Vector3(-hw, 0.028, -hd + r),
    new THREE.Vector3(-hw, 0.028, hd - r),
    new THREE.Vector3(-hw + r, 0.028, hd),
    new THREE.Vector3(0, 0.028, hd),
  ];
  const zone1Points = [
    new THREE.Vector3(0, 0.028, hd),
    new THREE.Vector3(hw - r, 0.028, hd),
    new THREE.Vector3(hw, 0.028, hd - r),
    new THREE.Vector3(hw, 0.028, -hd + r),
    new THREE.Vector3(hw - r, 0.028, -hd),
    new THREE.Vector3(0, 0.028, -hd),
  ];

  const zone0Mat = new THREE.MeshStandardMaterial({
    color: 0xff6b2b,
    emissive: 0xff6b2b,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const zone1Mat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  const tube0 = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zone0Points), 48, 0.018, 10, false),
    zone0Mat,
  );
  const tube1 = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zone1Points), 48, 0.018, 10, false),
    zone1Mat,
  );
  group.add(tube0, tube1);

  // Top-left USB Cable Junction Box
  const junctionBox = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.055, 0.14, 2, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x0f141e, roughness: 0.45, metalness: 0.25 }),
  );
  junctionBox.position.set(-hw + 0.22, 0.042, -hd + 0.04);
  group.add(junctionBox);

  enableShadowSubtree(group, false, true);
  tube0.castShadow = false;
  tube1.castShadow = false;
  const c0 = new THREE.Color();
  const c1 = new THREE.Color();

  return {
    group,
    interactiveTargets: [clothSurface, rubberBase],
    update(ctx: ModelUpdateContext) {
      const liveZones = ctx.qckPrismState?.rgbZones;
      if (liveZones && liveZones.length >= 2) {
        const [z0, z1] = liveZones;
        if (z0) {
          c0.setRGB(z0.r / 255, z0.g / 255, z0.b / 255);
          zone0Mat.emissive.copy(c0);
          zone0Mat.color.copy(c0);
        }
        if (z1) {
          c1.setRGB(z1.r / 255, z1.g / 255, z1.b / 255);
          zone1Mat.emissive.copy(c1);
          zone1Mat.color.copy(c1);
        }
        return;
      }
      if (ctx.reducedMotion) {
        const hex = accentToHex(ctx.accent);
        zone0Mat.emissive.setHex(hex);
        zone0Mat.color.setHex(hex);
        zone1Mat.emissive.setHex(0x22d3ee);
        zone1Mat.color.setHex(0x22d3ee);
      } else {
        const h0 = (ctx.elapsedSeconds * 0.07) % 1;
        const h1 = (h0 + 0.35) % 1;
        c0.setHSL(h0, 0.88, 0.54);
        c1.setHSL(h1, 0.88, 0.54);
        zone0Mat.emissive.copy(c0);
        zone0Mat.color.copy(c0);
        zone1Mat.emissive.copy(c1);
        zone1Mat.color.copy(c1);
      }
    },
    dispose() {
      disposeObject3DResources(group);
    },
  };
}
