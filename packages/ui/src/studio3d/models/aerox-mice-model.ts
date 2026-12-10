import { DEFAULT_AEROX3_RGB, type RgbColor } from "@webgg/drivers";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  createHoneycombMaskTextures,
  createUndersideSensorDecalTexture,
  disposeObject3DResources,
} from "../textures.js";
import {
  type DeviceModelHandle,
  enableShadowSubtree,
  type ModelUpdateContext,
  rgbColorToThree,
} from "./shared.js";

function createMouseFootprintShape(isAerox5: boolean): THREE.Shape {
  const wFront = isAerox5 ? 0.34 : 0.31;
  const wWaist = isAerox5 ? 0.31 : 0.285;
  const wPalm = isAerox5 ? 0.37 : 0.33;
  const lenFront = isAerox5 ? -0.66 : -0.58;
  const lenBack = isAerox5 ? 0.66 : 0.58;

  const shape = new THREE.Shape();
  shape.moveTo(0, lenFront);
  shape.bezierCurveTo(wFront, lenFront, wFront * 1.05, -0.25, wWaist, 0.02);
  shape.bezierCurveTo(wWaist, 0.28, wPalm * 1.06, 0.45, wPalm * 0.65, lenBack);
  shape.bezierCurveTo(0.18, lenBack * 1.04, -0.18, lenBack * 1.04, -wPalm * 0.65, lenBack);
  shape.bezierCurveTo(
    -(isAerox5 ? wPalm * 1.12 : wPalm * 1.06),
    0.45,
    -(isAerox5 ? wWaist * 1.1 : wWaist),
    0.28,
    -wWaist,
    0.02,
  );
  shape.bezierCurveTo(-wFront * 1.05, -0.25, -wFront, lenFront, 0, lenFront);
  return shape;
}

export function createAeroxMouseModel(
  variant: "mouse-aerox3-gen2" | "mouse-aerox5-wireless",
): DeviceModelHandle {
  const isAerox5 = variant === "mouse-aerox5-wireless";
  const group = new THREE.Group();
  group.name = variant;

  const { alphaMap: honeycombAlpha, bumpMap: honeycombBump } = createHoneycombMaskTextures();
  const undersideDecal = createUndersideSensorDecalTexture(
    isAerox5 ? "AEROX 5 WL" : "AEROX 3 GEN 2",
  );

  const footprint = createMouseFootprintShape(isAerox5);

  // Lower Base Chassis (supports RGB diffuser + underside skates)
  const baseGeom = new THREE.ExtrudeGeometry(footprint, {
    depth: 0.085,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  baseGeom.rotateX(Math.PI / 2);

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0e1219,
    roughness: 0.52,
    metalness: 0.16,
  });
  const baseMesh = new THREE.Mesh(baseGeom, baseMat);
  baseMesh.position.set(0, 0.115, 0);
  group.add(baseMesh);

  // 3-Zone Inner Frosted RGB Diffuser (Front / Mid / Rear)
  const zoneMats: [
    THREE.MeshStandardMaterial,
    THREE.MeshStandardMaterial,
    THREE.MeshStandardMaterial,
  ] = [
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xff6b2b,
      emissiveIntensity: 1.3,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
    }),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.3,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
    }),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xa78bfa,
      emissiveIntensity: 1.3,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
    }),
  ];

  // Zone 0: Front underglow & scroll wheel illumination
  const zone0Strip = new THREE.Mesh(
    new RoundedBoxGeometry(isAerox5 ? 0.46 : 0.42, 0.03, 0.34, 2, 0.01),
    zoneMats[0],
  );
  zone0Strip.position.set(0, 0.08, -0.34);
  group.add(zone0Strip);

  // Zone 1: Mid internal frosted diffuser visible through honeycomb shell
  const zone1Core = new THREE.Mesh(
    new RoundedBoxGeometry(isAerox5 ? 0.42 : 0.38, 0.045, 0.44, 3, 0.018),
    zoneMats[1],
  );
  zone1Core.position.set(0, 0.145, 0.06);
  group.add(zone1Core);

  // Zone 2: Rear wraparound prism diffuser
  const zone2Rear = new THREE.Mesh(
    new THREE.TorusGeometry(isAerox5 ? 0.27 : 0.24, 0.02, 10, 28, Math.PI),
    zoneMats[2],
  );
  zone2Rear.rotation.x = Math.PI / 2;
  zone2Rear.rotation.z = Math.PI;
  zone2Rear.position.set(0, 0.065, isAerox5 ? 0.36 : 0.31);
  group.add(zone2Rear);

  // Internal X-Ray PCB, Golden Micro IP54 switches, Battery Pouch & TrueMove Sensor IC
  const internalGroup = new THREE.Group();
  internalGroup.name = "aerox-internal-xray";

  const pcb = new THREE.Mesh(
    new RoundedBoxGeometry(isAerox5 ? 0.44 : 0.4, 0.018, isAerox5 ? 0.92 : 0.82, 2, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x0b3b2c, metalness: 0.35, roughness: 0.45 }),
  );
  pcb.position.set(0, 0.12, 0.02);
  internalGroup.add(pcb);

  const microSwitchMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.8,
    roughness: 0.25,
  });
  for (const sx of [-0.11, 0.11]) {
    const sw = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.045, 0.09, 2, 0.006), microSwitchMat);
    sw.position.set(sx, 0.15, -0.34);
    internalGroup.add(sw);
  }

  const sensorIc = new THREE.Mesh(
    new RoundedBoxGeometry(0.09, 0.025, 0.09, 2, 0.004),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xef4444,
      emissiveIntensity: 0.7,
      metalness: 0.5,
      roughness: 0.3,
    }),
  );
  sensorIc.position.set(0, 0.135, 0.02);
  internalGroup.add(sensorIc);

  const batteryMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x34d399,
    emissiveIntensity: 0.3,
    metalness: 0.3,
    roughness: 0.4,
  });
  const batteryPouch = new THREE.Mesh(
    new RoundedBoxGeometry(0.22, 0.045, 0.32, 2, 0.01),
    batteryMat,
  );
  batteryPouch.position.set(0, 0.155, 0.28);
  internalGroup.add(batteryPouch);
  group.add(internalGroup);

  // Sculpted Upper Honeycomb Perforated Shell
  const shellGeom = new THREE.ExtrudeGeometry(footprint, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.055,
  });
  shellGeom.rotateX(Math.PI / 2);
  // Subtle ergonomic dome taper along Z
  const posAttr = shellGeom.getAttribute("position");
  if (posAttr instanceof THREE.BufferAttribute) {
    for (let i = 0; i < posAttr.count; i++) {
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      const dome = Math.max(0, 1 - ((pz - 0.05) / 0.75) ** 2) * 0.14;
      if (py > -0.08) {
        posAttr.setY(i, py + dome);
      }
    }
    shellGeom.computeVertexNormals();
  }

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x181c26,
    roughness: 0.48,
    metalness: 0.14,
    ior: 1.48,
    reflectivity: 0.25,
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    alphaMap: honeycombAlpha,
    bumpMap: honeycombBump,
    bumpScale: 0.015,
    alphaTest: 0.45,
    transparent: false,
    opacity: 1,
    side: THREE.DoubleSide,
  });

  const shellMesh = new THREE.Mesh(shellGeom, shellMat);
  shellMesh.name = "aerox-shell";
  shellMesh.position.set(0, 0.24, 0);
  group.add(shellMesh);

  // Scroll Wheel + CPI Button + Main L/R Paddles
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.35,
  });
  const scrollWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 24), wheelMat);
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.295, -0.36);
  group.add(scrollWheel);

  const cpiButton = new THREE.Mesh(
    new RoundedBoxGeometry(0.04, 0.025, 0.075, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.4 }),
  );
  cpiButton.position.set(0, 0.332, -0.2);
  group.add(cpiButton);

  // Side Buttons (Aerox 3: 2 thumb buttons; Aerox 5: 4 thumb buttons + metallic up/down flick + sniper paddle)
  const sideBtnMat = new THREE.MeshStandardMaterial({
    color: 0x2a3342,
    roughness: 0.32,
    metalness: 0.45,
  });
  const flickMetalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });

  if (isAerox5) {
    // 2 main side buttons + metallic up/down flick switch + silver thumb sniper paddle
    for (const bz of [-0.14, 0.04]) {
      const btn = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.038, 0.12, 2, 0.008), sideBtnMat);
      btn.position.set(-0.33, 0.19, bz);
      group.add(btn);
    }
    const flickSwitch = new THREE.Mesh(
      new RoundedBoxGeometry(0.04, 0.065, 0.085, 2, 0.008),
      flickMetalMat,
    );
    flickSwitch.position.set(-0.335, 0.215, -0.05);
    group.add(flickSwitch);

    const sniperPaddle = new THREE.Mesh(
      new RoundedBoxGeometry(0.042, 0.042, 0.14, 2, 0.01),
      flickMetalMat,
    );
    sniperPaddle.position.set(-0.335, 0.15, -0.32);
    group.add(sniperPaddle);
  } else {
    for (const bz of [-0.14, 0.04]) {
      const btn = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.034, 0.11, 2, 0.008), sideBtnMat);
      btn.position.set(-0.295, 0.175, bz);
      group.add(btn);
    }
  }

  // Underside PTFE Skates + TrueMove Air Optical Sensor Ring + Spec Decal
  const ptfeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.16,
    metalness: 0.02,
  });
  const frontSkate = new THREE.Mesh(
    new RoundedBoxGeometry(isAerox5 ? 0.38 : 0.34, 0.014, 0.16, 2, 0.006),
    ptfeMat,
  );
  frontSkate.position.set(0, 0.008, isAerox5 ? -0.45 : -0.39);
  group.add(frontSkate);

  const rearSkate = new THREE.Mesh(
    new RoundedBoxGeometry(isAerox5 ? 0.4 : 0.36, 0.014, 0.18, 2, 0.006),
    ptfeMat,
  );
  rearSkate.position.set(0, 0.008, isAerox5 ? 0.45 : 0.39);
  group.add(rearSkate);

  const sensorRingSkate = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.135, 28), ptfeMat);
  sensorRingSkate.rotation.x = Math.PI / 2;
  sensorRingSkate.position.set(0, 0.004, 0.02);
  group.add(sensorRingSkate);

  const sensorLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.016, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0xef4444,
      emissiveIntensity: 0.5,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1,
    }),
  );
  sensorLens.position.set(0, 0.01, 0.02);
  group.add(sensorLens);

  const decalPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshStandardMaterial({
      map: undersideDecal,
      roughness: 0.45,
      metalness: 0.1,
    }),
  );
  decalPlane.rotation.x = Math.PI / 2;
  decalPlane.position.set(0, 0.011, 0.22);
  group.add(decalPlane);

  enableShadowSubtree(group, true, true);
  const tmpColor = new THREE.Color();
  let lastXray: boolean | null = null;

  return {
    group,
    interactiveTargets: [shellMesh, baseMesh],
    update(ctx: ModelUpdateContext) {
      const rgbZones: readonly [RgbColor, RgbColor, RgbColor] =
        ctx.mouseState?.rgbZones ?? DEFAULT_AEROX3_RGB;

      for (let i = 0; i < 3; i++) {
        const zColor = rgbZones[i] ?? DEFAULT_AEROX3_RGB[i];
        const mat = zoneMats[i];
        if (mat && zColor) {
          rgbColorToThree(zColor, tmpColor);
          mat.emissive.copy(tmpColor);
          mat.color.copy(tmpColor);
        }
      }

      // Translucent Fresnel polycarbonate X-Ray cutaway toggle (update only on state change)
      const isXray = ctx.cameraPreset === "xray";
      if (isXray !== lastXray) {
        lastXray = isXray;
        if (isXray) {
          shellMat.transparent = true;
          shellMat.opacity = 0.24;
          shellMat.roughness = 0.18;
          shellMat.ior = 1.54;
          shellMat.reflectivity = 0.65;
          shellMat.specularIntensity = 0.9;
          shellMat.clearcoat = 0.75;
          shellMat.clearcoatRoughness = 0.12;
          shellMat.alphaTest = 0.05;
          shellMat.depthWrite = false;
        } else {
          shellMat.transparent = false;
          shellMat.opacity = 1;
          shellMat.roughness = 0.48;
          shellMat.ior = 1.48;
          shellMat.reflectivity = 0.25;
          shellMat.specularIntensity = 1.0;
          shellMat.clearcoat = 0.08;
          shellMat.clearcoatRoughness = 0.55;
          shellMat.alphaTest = 0.45;
          shellMat.depthWrite = true;
        }
        shellMat.needsUpdate = true;
      }

      // Live battery percentage color on internal pouch
      const pct = ctx.mouseState?.batteryPercent ?? ctx.device?.batteryPercent ?? 85;
      if (pct !== null && pct < 20) {
        batteryMat.color.setHex(0xfb7185);
        batteryMat.emissive.setHex(0xfb7185);
      } else if (ctx.mouseState?.isCharging || ctx.device?.isCharging) {
        batteryMat.color.setHex(0xfbbf24);
        batteryMat.emissive.setHex(0xfbbf24);
      } else {
        batteryMat.color.setHex(0x34d399);
        batteryMat.emissive.setHex(0x34d399);
      }

      if (!ctx.reducedMotion && ctx.cameraPreset === "underside") {
        sensorLens.material.emissiveIntensity = 0.55 + 0.35 * Math.sin(ctx.elapsedSeconds * 4.5);
      }
    },
    dispose() {
      disposeObject3DResources(group);
    },
  };
}
