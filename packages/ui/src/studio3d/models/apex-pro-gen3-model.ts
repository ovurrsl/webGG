import { ISO_UK_TKL_88_KEYS, type IsoKeyDescriptor } from "@webgg/drivers";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  createBrushedMetalRoughnessTexture,
  createKeycapAtlasTexture,
  createOledTextureSurface,
  disposeObject3DResources,
} from "../textures.js";
import {
  accentToHex,
  type DeviceModelHandle,
  enableShadowSubtree,
  type ModelUpdateContext,
  rgbColorToThree,
} from "./shared.js";

const KEY_UNIT = 0.172;
const BOARD_ORIGIN_X = -1.58;
const BOARD_ORIGIN_Z = -0.52;
const PLATE_TOP_Y = 0.132;
const KEY_BASE_Y = 0.168;

class HelixCurve extends THREE.Curve<THREE.Vector3> {
  private readonly radius: number;
  private readonly height: number;
  private readonly turns: number;

  constructor(radius: number, height: number, turns: number) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns = turns;
  }

  override getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    return optionalTarget.set(
      Math.cos(angle) * this.radius,
      t * this.height,
      Math.sin(angle) * this.radius,
    );
  }
}

function createIsoEnterGeometry(unit: number): THREE.ExtrudeGeometry {
  // L-shaped ISO Enter: Row 2 width 1.5u, Row 3 width 1.25u aligned to right edge (15.0u)
  const topW = 1.5 * unit * 0.92;
  const botW = 1.25 * unit * 0.92;
  const rowH = unit * 0.92;
  const gap = unit * 0.08;
  const rightX = topW * 0.5;
  const leftTopX = -topW * 0.5;
  const leftBotX = rightX - botW;
  const topZ = rowH + gap * 0.5;
  const midZ = -gap * 0.5;
  const botZ = -(rowH + gap * 0.5);

  const shape = new THREE.Shape();
  shape.moveTo(leftTopX, topZ);
  shape.lineTo(rightX, topZ);
  shape.lineTo(rightX, botZ);
  shape.lineTo(leftBotX, botZ);
  shape.lineTo(leftBotX, midZ);
  shape.lineTo(leftTopX, midZ);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geom.rotateX(Math.PI / 2);
  return geom;
}

function keyCenterPosition(key: IsoKeyDescriptor): { readonly x: number; readonly z: number } {
  if (key.isoEnterTop) {
    // Centered on the 1.5u top portion; geometry spans down into row 3
    return {
      x: BOARD_ORIGIN_X + (key.xUnits + key.widthUnits * 0.5) * KEY_UNIT,
      z: BOARD_ORIGIN_Z + (key.row + 0.5) * KEY_UNIT,
    };
  }
  const rowOffset = key.row === 0 ? -0.025 : 0;
  return {
    x: BOARD_ORIGIN_X + (key.xUnits + key.widthUnits * 0.5) * KEY_UNIT,
    z: BOARD_ORIGIN_Z + key.row * KEY_UNIT + rowOffset,
  };
}

interface KeycapEntry {
  readonly descriptor: IsoKeyDescriptor;
  readonly mesh: THREE.Mesh;
  readonly baseX: number;
  readonly baseZ: number;
}

export function createApexProGen3Model(options?: {
  readonly includeXrayCutaway?: boolean | undefined;
}): DeviceModelHandle {
  const includeXrayCutaway = options?.includeXrayCutaway ?? true;
  const group = new THREE.Group();
  group.name = "keyboard-apex-pro-gen3";

  const brushedRoughness = createBrushedMetalRoughnessTexture();
  const {
    texture: atlasTexture,
    cols: atlasCols,
    rows: atlasRows,
  } = createKeycapAtlasTexture(ISO_UK_TKL_88_KEYS);
  const oledSurface = createOledTextureSurface();

  // Chassis & Brushed Anodized Aluminum Top Plate
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    metalness: 0.25,
    roughness: 0.62,
  });
  const chassisMesh = new THREE.Mesh(new RoundedBoxGeometry(3.42, 0.09, 1.32, 4, 0.028), baseMat);
  chassisMesh.position.set(0, 0.06, 0.02);
  group.add(chassisMesh);

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x202736,
    metalness: 0.85,
    roughness: 0.34,
    roughnessMap: brushedRoughness,
  });
  const plateMesh = new THREE.Mesh(new RoundedBoxGeometry(3.34, 0.036, 1.24, 3, 0.014), plateMat);
  plateMesh.position.set(0, 0.114, 0.02);
  group.add(plateMesh);

  // Flip-out underside feet & USB-C port recess + 2.4 GHz dongle silhouette
  const footMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.55 });
  for (const fx of [-1.25, 1.25]) {
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.035, 0.12, 2, 0.008), footMat);
    foot.position.set(fx, 0.015, -0.45);
    group.add(foot);
  }
  const usbcPort = new THREE.Mesh(
    new RoundedBoxGeometry(0.14, 0.03, 0.04, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9, roughness: 0.2 }),
  );
  usbcPort.position.set(-0.9, 0.075, -0.64);
  group.add(usbcPort);

  const dongleGroup = new THREE.Group();
  dongleGroup.position.set(-1.32, 0.045, -0.82);
  const dongleBody = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.065, 0.13, 3, 0.012), baseMat);
  const dongleLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
    }),
  );
  dongleLed.position.set(0, 0.034, 0);
  dongleGroup.add(dongleBody, dongleLed);
  group.add(dongleGroup);

  // Top-right 128x40 OLED Screen + Curved Glass + Knurled Volume Roller + Menu Key
  const oledBezel = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.06, 0.24, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x0b0f17, metalness: 0.6, roughness: 0.25 }),
  );
  oledBezel.position.set(1.24, 0.155, -0.46);
  group.add(oledBezel);

  const oledScreenMat = new THREE.MeshStandardMaterial({
    map: oledSurface.texture,
    emissiveMap: oledSurface.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.05,
  });
  const oledScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.1125), oledScreenMat);
  oledScreen.rotation.x = -Math.PI / 2 + 0.12;
  oledScreen.position.set(1.22, 0.188, -0.46);
  group.add(oledScreen);

  const oledGlass = new THREE.Mesh(
    new RoundedBoxGeometry(0.38, 0.008, 0.13, 2, 0.003),
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.2,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1,
    }),
  );
  oledGlass.rotation.x = 0.12;
  oledGlass.position.set(1.22, 0.194, -0.46);
  group.add(oledGlass);

  const rollerMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.92,
    roughness: 0.24,
  });
  const rollerGroup = new THREE.Group();
  rollerGroup.position.set(1.52, 0.165, -0.49);
  const rollerCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.11, 20),
    rollerMat,
  );
  rollerCylinder.rotation.z = Math.PI / 2;
  rollerGroup.add(rollerCylinder);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const knurl = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.008, 0.008), rollerMat);
    knurl.position.set(0, Math.cos(angle) * 0.042, Math.sin(angle) * 0.042);
    rollerGroup.add(knurl);
  }
  group.add(rollerGroup);

  const oledMenuKey = new THREE.Mesh(
    new RoundedBoxGeometry(0.065, 0.028, 0.065, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 }),
  );
  oledMenuKey.position.set(1.52, 0.155, -0.36);
  group.add(oledMenuKey);

  // Per-Key RGB Collar InstancedMesh (88 keys)
  const collarGeom = new RoundedBoxGeometry(KEY_UNIT * 0.88, 0.016, KEY_UNIT * 0.88, 2, 0.008);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });
  const collarInstanced = new THREE.InstancedMesh(collarGeom, collarMat, ISO_UK_TKL_88_KEYS.length);
  collarInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(collarInstanced);

  // Protection Mode Shield Rings (88 instances, scaled to 0 when inactive)
  const shieldGeom = new THREE.RingGeometry(KEY_UNIT * 0.42, KEY_UNIT * 0.47, 16);
  shieldGeom.rotateX(-Math.PI / 2);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const shieldInstanced = new THREE.InstancedMesh(shieldGeom, shieldMat, ISO_UK_TKL_88_KEYS.length);
  shieldInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(shieldInstanced);

  // Cached keycap geometries by width + shared keycap body material + legend overlay
  const keycapBodyGeomCache = new Map<string, THREE.BufferGeometry>();
  const keycapTopGeomCache = new Map<string, THREE.BufferGeometry>();

  const keycapBodyMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.56,
    metalness: 0.08,
  });
  const keycapSelectedMat = new THREE.MeshStandardMaterial({
    color: 0x242c3a,
    emissive: 0xff6b2b,
    emissiveIntensity: 0.45,
    roughness: 0.42,
    metalness: 0.12,
  });
  const keycapRtMat = new THREE.MeshStandardMaterial({
    color: 0x1a2634,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.35,
    roughness: 0.44,
    metalness: 0.12,
  });

  const getBodyGeom = (key: IsoKeyDescriptor): THREE.BufferGeometry => {
    if (key.isoEnterTop) {
      const existing = keycapBodyGeomCache.get("ISO_ENT");
      if (existing) return existing;
      const g = createIsoEnterGeometry(KEY_UNIT);
      keycapBodyGeomCache.set("ISO_ENT", g);
      return g;
    }
    const wKey = String(key.widthUnits);
    const existing = keycapBodyGeomCache.get(wKey);
    if (existing) return existing;
    const g = new RoundedBoxGeometry(
      key.widthUnits * KEY_UNIT * 0.88,
      0.068,
      KEY_UNIT * 0.88,
      2,
      0.012,
    );
    keycapBodyGeomCache.set(wKey, g);
    return g;
  };

  const getTopLegendGeom = (idx: number, widthUnits: number): THREE.BufferGeometry => {
    const geom = new THREE.PlaneGeometry(widthUnits * KEY_UNIT * 0.72, KEY_UNIT * 0.72);
    geom.rotateX(-Math.PI / 2);
    const col = idx % atlasCols;
    const row = Math.floor(idx / atlasCols);
    const u0 = col / atlasCols + 0.004;
    const u1 = (col + 1) / atlasCols - 0.004;
    const v1 = 1 - row / atlasRows - 0.004;
    const v0 = 1 - (row + 1) / atlasRows + 0.004;

    const uvAttr = geom.getAttribute("uv");
    if (uvAttr instanceof THREE.BufferAttribute) {
      uvAttr.setXY(0, u0, v1);
      uvAttr.setXY(1, u1, v1);
      uvAttr.setXY(2, u0, v0);
      uvAttr.setXY(3, u1, v0);
      uvAttr.needsUpdate = true;
    }
    keycapTopGeomCache.set(String(idx), geom);
    return geom;
  };

  const legendMat = new THREE.MeshStandardMaterial({
    map: atlasTexture,
    roughness: 0.5,
    metalness: 0.05,
  });

  const keyEntries: KeycapEntry[] = [];
  const interactiveTargets: THREE.Object3D[] = [];
  const dummyObj = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  ISO_UK_TKL_88_KEYS.forEach((key, idx) => {
    const { x, z } = keyCenterPosition(key);
    const mesh = new THREE.Mesh(getBodyGeom(key), keycapBodyMat);
    mesh.position.set(x, KEY_BASE_Y, z);
    mesh.userData.keyId = key.id;
    mesh.userData.physicalIndex = key.physicalIndex;
    mesh.userData.isAnalog = key.isAnalog;

    const legendPlane = new THREE.Mesh(getTopLegendGeom(idx, key.widthUnits), legendMat);
    legendPlane.position.set(key.isoEnterTop ? 0.01 : 0, key.isoEnterTop ? 0.009 : 0.036, 0);
    legendPlane.userData.keyId = key.id;
    legendPlane.userData.isAnalog = key.isAnalog;
    mesh.add(legendPlane);

    group.add(mesh);
    keyEntries.push({ descriptor: key, mesh, baseX: x, baseZ: z });
    interactiveTargets.push(mesh, legendPlane);

    // Initial collar matrix
    dummyObj.position.set(x, PLATE_TOP_Y + 0.008, z);
    dummyObj.scale.set(key.widthUnits, 1, 1);
    dummyObj.updateMatrix();
    collarInstanced.setMatrixAt(idx, dummyObj.matrix);
    collarInstanced.setColorAt(idx, tmpColor.setHex(0x38bdf8));

    dummyObj.position.set(x, PLATE_TOP_Y + 0.02, z);
    dummyObj.scale.set(0.0001, 0.0001, 0.0001);
    dummyObj.updateMatrix();
    shieldInstanced.setMatrixAt(idx, dummyObj.matrix);
  });
  collarInstanced.instanceMatrix.needsUpdate = true;
  if (collarInstanced.instanceColor) collarInstanced.instanceColor.needsUpdate = true;
  shieldInstanced.instanceMatrix.needsUpdate = true;

  // Macro X-Ray OmniPoint 3.0 Hall-Effect Switch Cutaway Assembly
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = "omnipoint-xray-cutaway";
  cutawayGroup.position.set(2.15, 0.14, -0.1);
  cutawayGroup.visible = includeXrayCutaway;

  const plinth = new THREE.Mesh(
    new RoundedBoxGeometry(0.66, 0.06, 0.66, 3, 0.018),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.3 }),
  );
  plinth.position.set(0, 0.03, 0);
  cutawayGroup.add(plinth);

  const pcbMesh = new THREE.Mesh(
    new RoundedBoxGeometry(0.56, 0.028, 0.56, 2, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x064e3b, metalness: 0.35, roughness: 0.45 }),
  );
  pcbMesh.position.set(0, 0.075, 0);
  cutawayGroup.add(pcbMesh);

  const hallSensorIc = new THREE.Mesh(
    new RoundedBoxGeometry(0.14, 0.025, 0.14, 2, 0.004),
    new THREE.MeshStandardMaterial({
      color: 0x090d16,
      emissive: 0x0891b2,
      emissiveIntensity: 0.55,
      metalness: 0.45,
      roughness: 0.32,
    }),
  );
  hallSensorIc.position.set(0, 0.098, 0);
  cutawayGroup.add(hallSensorIc);

  // Smoky-clear optical polycarbonate housing tuned with Fresnel IOR below UnrealBloomPass threshold
  const housingMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    transparent: true,
    opacity: 0.24,
    roughness: 0.18,
    metalness: 0.02,
    ior: 1.58,
    reflectivity: 0.55,
    specularIntensity: 0.85,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.15,
    depthWrite: false,
  });
  const housingGeom = new RoundedBoxGeometry(0.42, 0.38, 0.42, 3, 0.02);
  const switchHousing = new THREE.Mesh(housingGeom, housingMat);
  switchHousing.name = "omnipoint-xray-housing";
  switchHousing.position.set(0, 0.29, 0);
  const housingEdgeMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const housingEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(housingGeom, 28),
    housingEdgeMat,
  );
  switchHousing.add(housingEdges);
  cutawayGroup.add(switchHousing);

  // Copper spring helix inside switch housing
  const springGeom = new THREE.TubeGeometry(new HelixCurve(0.075, 0.24, 5.5), 48, 0.011, 8, false);
  const springMesh = new THREE.Mesh(
    springGeom,
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.18,
      metalness: 0.86,
      roughness: 0.3,
    }),
  );
  springMesh.position.set(0, 0.115, 0);
  cutawayGroup.add(springMesh);

  // Moving POM stem + neodymium magnet (albedo tuned below 0.88 bloom threshold for razor-sharp edges)
  const stemGroup = new THREE.Group();
  stemGroup.position.set(0, 0.48, 0);
  const stemCore = new THREE.Mesh(
    new RoundedBoxGeometry(0.22, 0.24, 0.22, 2, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x717d8c, roughness: 0.48, metalness: 0.06 }),
  );
  const stemCross = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.11, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.08 }),
  );
  stemCross.position.set(0, 0.16, 0);
  const stemCrossPerp = stemCross.clone();
  stemCrossPerp.rotation.y = Math.PI / 2;

  const magnetMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.07, 20),
    new THREE.MeshStandardMaterial({ color: 0x8b95a5, metalness: 0.88, roughness: 0.28 }),
  );
  magnetMesh.position.set(0, -0.145, 0);
  stemGroup.add(stemCore, stemCross, stemCrossPerp, magnetMesh);
  cutawayGroup.add(stemGroup);

  // Glowing horizontal Actuation Laser Plane + Rapid Trigger Delta Plane (subdued fill + crisp laser rim)
  const laserPlaneGeom = new THREE.PlaneGeometry(0.5, 0.5);
  const laserRimGeom = new THREE.EdgesGeometry(laserPlaneGeom);

  const actuationPlaneMat = new THREE.MeshBasicMaterial({
    color: 0xd95b24,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const actuationRimMat = new THREE.LineBasicMaterial({
    color: 0xff6b2b,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const actuationPlane = new THREE.Mesh(laserPlaneGeom, actuationPlaneMat);
  actuationPlane.rotation.x = -Math.PI / 2;
  actuationPlane.position.set(0, 0.32, 0);
  const actuationRim = new THREE.LineSegments(laserRimGeom, actuationRimMat);
  actuationPlane.add(actuationRim);
  cutawayGroup.add(actuationPlane);

  const rtPlaneMat = new THREE.MeshBasicMaterial({
    color: 0x0891b2,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rtRimMat = new THREE.LineBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const rtPlane = new THREE.Mesh(laserPlaneGeom, rtPlaneMat);
  rtPlane.rotation.x = -Math.PI / 2;
  rtPlane.position.set(0, 0.36, 0);
  const rtRim = new THREE.LineSegments(laserRimGeom, rtRimMat);
  rtPlane.add(rtRim);
  cutawayGroup.add(rtPlane);

  // 2-in-1 Dual Actuation secondary laser plane (violet/cyan rim)
  const dualPlaneMat = new THREE.MeshBasicMaterial({
    color: 0x7c3aed,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dualRimMat = new THREE.LineBasicMaterial({
    color: 0xa78bfa,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const dualPlane = new THREE.Mesh(laserPlaneGeom, dualPlaneMat);
  dualPlane.name = "omnipoint-dual-actuation-plane";
  dualPlane.rotation.x = -Math.PI / 2;
  dualPlane.position.set(0, 0.25, 0);
  dualPlane.visible = false;
  const dualRim = new THREE.LineSegments(laserRimGeom, dualRimMat);
  dualPlane.add(dualRim);
  cutawayGroup.add(dualPlane);

  group.add(cutawayGroup);
  enableShadowSubtree(group, true, true);
  // Transparent cutaway planes/housing should not cast shadows
  switchHousing.castShadow = false;
  actuationPlane.castShadow = false;
  rtPlane.castShadow = false;
  dualPlane.castShadow = false;

  let lastBitmapRef: Uint8Array | undefined;

  return {
    group,
    interactiveTargets,
    update(ctx: ModelUpdateContext) {
      const apex = ctx.apexState;
      const selectedSet = new Set(apex?.selectedKeyIds ?? []);
      const keyStates = apex?.keyStates ?? [];
      const globalActuationTenths = apex?.currentActuationTenthsMm ?? 20;
      const globalRtEnabled = apex?.currentRtEnabled ?? false;
      const globalRtTenths = apex?.currentRtTenthsMm ?? 2;
      const globalProtEnabled = apex?.currentProtectionEnabled ?? false;
      const perKeyRgb = apex?.perKeyRgb;
      const accentHex = accentToHex(ctx.accent);

      if (apex?.oledBitmap640 !== lastBitmapRef) {
        lastBitmapRef = apex?.oledBitmap640;
        oledSurface.updateFromBitmap(lastBitmapRef);
      }

      const pulse = ctx.reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(ctx.elapsedSeconds * 3.4);
      keycapSelectedMat.emissive.setHex(accentHex);

      for (let i = 0; i < keyEntries.length; i++) {
        const entry = keyEntries[i];
        if (!entry) continue;
        const { descriptor, mesh, baseX, baseZ } = entry;
        const kState = descriptor.isAnalog ? keyStates[descriptor.physicalIndex] : undefined;
        const isSelected = selectedSet.has(descriptor.id);
        const actuationTenths = kState?.actuationTenthsMm ?? globalActuationTenths;
        const rtActive = kState?.rtEnabled ?? (isSelected && globalRtEnabled);
        const protActive = kState?.protectionEnabled ?? (isSelected && globalProtEnabled);

        // Travel depth responds visually to actuation (0.1mm..4.0mm -> subtle 0..0.022 vertical offset)
        const travelNorm = THREE.MathUtils.clamp((actuationTenths - 1) / 39, 0, 1);
        const targetY = KEY_BASE_Y - travelNorm * 0.018 + (isSelected ? 0.012 : 0);
        mesh.position.y = targetY;

        if (isSelected) {
          mesh.material = keycapSelectedMat;
        } else if (rtActive) {
          mesh.material = keycapRtMat;
        } else {
          mesh.material = keycapBodyMat;
        }

        // Collar glow (live perKeyRgb overrides wave when supplied)
        const customRgb = perKeyRgb?.[descriptor.id];
        if (customRgb) {
          rgbColorToThree(customRgb, tmpColor);
          if (isSelected) {
            tmpColor.multiplyScalar(1.22);
          }
        } else if (isSelected) {
          tmpColor.setHex(accentHex).multiplyScalar(1.25 * pulse);
        } else if (rtActive) {
          tmpColor.setHex(0x22d3ee).multiplyScalar(1.05 * pulse);
        } else if (descriptor.isAnalog) {
          const waveHue =
            (descriptor.xUnits / 18.5 + (ctx.reducedMotion ? 0 : ctx.elapsedSeconds * 0.06)) % 1;
          tmpColor.setHSL(waveHue, 0.78, 0.45);
        } else {
          tmpColor.setHex(0x64748b).multiplyScalar(0.5);
        }
        collarInstanced.setColorAt(i, tmpColor);

        // Protection mode shield ring
        dummyObj.position.set(baseX, PLATE_TOP_Y + 0.014, baseZ);
        if (protActive && descriptor.isAnalog) {
          dummyObj.scale.set(descriptor.widthUnits, 1, 1);
        } else {
          dummyObj.scale.set(0.0001, 0.0001, 0.0001);
        }
        dummyObj.updateMatrix();
        shieldInstanced.setMatrixAt(i, dummyObj.matrix);
      }

      if (collarInstanced.instanceColor) collarInstanced.instanceColor.needsUpdate = true;
      shieldInstanced.instanceMatrix.needsUpdate = true;

      // Update Macro X-Ray OmniPoint 3.0 Switch Cutaway
      if (includeXrayCutaway) {
        const actNorm = THREE.MathUtils.clamp((globalActuationTenths - 1) / 39, 0, 1);
        const xrayHighlight = ctx.cameraPreset === "xray";
        housingMat.opacity = xrayHighlight ? 0.16 : 0.24;
        housingEdgeMat.opacity = xrayHighlight ? 0.44 : 0.28;

        // Stem moves down slightly as actuation deepens (plus gentle press demo in xray mode when motion allowed)
        const pressWave =
          xrayHighlight && !ctx.reducedMotion
            ? 0.5 * (1 - Math.cos(ctx.elapsedSeconds * 2.2)) * 0.09
            : 0;
        const stemDrop = actNorm * 0.14 + pressWave;
        stemGroup.position.y = 0.51 - stemDrop;

        const springCompression = THREE.MathUtils.clamp(1 - stemDrop * 1.9, 0.42, 1);
        springMesh.scale.set(1, springCompression, 1);

        // Actuation plane tracks currentActuationTenthsMm
        const actPlaneY = 0.41 - actNorm * 0.18;
        actuationPlane.position.y = actPlaneY;
        tmpColor.setHex(accentHex).multiplyScalar(0.78);
        actuationPlaneMat.color.copy(tmpColor);
        actuationPlaneMat.opacity = xrayHighlight ? 0.34 : 0.22;
        actuationRimMat.color.setHex(accentHex);
        actuationRimMat.opacity = xrayHighlight ? 0.92 : 0.58;

        // Rapid Trigger delta plane tracks currentRtTenthsMm
        rtPlane.visible = globalRtEnabled;
        if (globalRtEnabled) {
          const rtDeltaNorm = THREE.MathUtils.clamp(globalRtTenths / 40, 0.02, 0.5);
          rtPlane.position.y = Math.min(0.46, actPlaneY + rtDeltaNorm * 0.16);
          rtPlaneMat.opacity = xrayHighlight ? 0.26 * pulse : 0.18;
          rtRimMat.opacity = xrayHighlight ? 0.88 * pulse : 0.52;
        }

        // 2-in-1 Dual Actuation plane tracks secondaryActuationTenthsMm
        const selectedDual =
          (apex?.dualActuationEnabled ?? false) ||
          Boolean(
            apex?.selectedKeyIds?.some((id) => {
              const entry = keyEntries.find((k) => k.descriptor.id === id);
              return entry?.descriptor.isAnalog
                ? Boolean(keyStates[entry.descriptor.physicalIndex]?.dualActuationEnabled)
                : false;
            }),
          );
        dualPlane.visible = selectedDual;
        if (selectedDual) {
          const secTenths = apex?.secondaryActuationTenthsMm ?? 36;
          const dualNorm = THREE.MathUtils.clamp((secTenths - 1) / 39, 0, 1);
          dualPlane.position.y = 0.41 - dualNorm * 0.18;
          dualPlaneMat.opacity = xrayHighlight ? 0.26 * pulse : 0.16;
          dualRimMat.opacity = xrayHighlight ? 0.9 * pulse : 0.55;
        }
      }

      // Subtle volume roller rotation indicator in focus
      if (!ctx.reducedMotion && ctx.cameraPreset === "oled") {
        rollerGroup.rotation.x = Math.sin(ctx.elapsedSeconds * 0.8) * 0.15;
      }
    },
    handleRaycastHit(hit, multiSelect, ctx) {
      const keyId = hit.object.userData.keyId as string | undefined;
      const isAnalog = hit.object.userData.isAnalog as boolean | undefined;
      const onSelectKeys = ctx.apexState?.onSelectKeys;
      if (!keyId || !isAnalog || !onSelectKeys) return false;

      const current = ctx.apexState?.selectedKeyIds ?? [];
      if (!multiSelect) {
        onSelectKeys([keyId]);
        return true;
      }
      const exists = current.includes(keyId);
      if (exists && current.length > 1) {
        onSelectKeys(current.filter((id) => id !== keyId));
      } else if (!exists) {
        onSelectKeys([...current, keyId]);
      }
      return true;
    },
    dispose() {
      oledSurface.dispose();
      disposeObject3DResources(group);
    },
  };
}
