import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import {
  buildArcadeBuilding,
  buildExteriorBlastDoor,
  buildFoliageTree,
  buildGonkDroid,
  buildMarketStall,
  buildMosEisleyGateArch,
  buildOrnateStreetlamp,
  buildSpeederModel,
  buildStreetCanopy,
  buildVaporator,
} from './architecture';
import { buildAlienNPC, buildStarWarsDroid } from './aliensAndDroids';
import { buildCitizenNPC, buildTwilekCitizenNPC, type TwilekPaletteVariant } from './actors';

type CitizenVariant = 'lady_teal' | 'lady_olive' | 'merchant_sand' | 'noble_teal';
import {
  buildSculptedCargoCrate,
  createBeveledBoxGeo,
  createBrassLanternGeo,
  createDesertJarGeo,
  createRoundedBenchCushionGeo,
} from './sculptedProps';
import { addGroundContactShadow, applyWorldBoxUVs, TILE_METERS } from './uvTiling';
import { bakeVerticalAO } from './vertexAO';
import { buildPodracerModel, PODRACER_ROSTER } from './podrace';
import type { BoxCollider, CircleCollider } from './wastesAndArena';

// ============================================================================
// MOS ESPA CITY COORDINATES & SHARED PORTAL CONSTANTS
// ============================================================================

export const MOS_ESPA_WASTES_GATE_POS = { x: 0, z: 130.5 } as const;
export const MOS_ESPA_SPAWN_POS = [0, 0, 118.5] as [number, number, number];
export const MOS_ESPA_FOUNTAIN_POS = { x: 0, z: 88.0 } as const;

export const MOS_ESPA_WATTOS_DOOR_POS = { x: 36.0, z: 72.1 } as const;
export const MOS_ESPA_WATTOS_RETURN_POS = [36.0, 0, 75.4] as [number, number, number];

export const MOS_ESPA_CANTINA_DOOR_POS = { x: -44.0, z: 99.6 } as const;
export const MOS_ESPA_CANTINA_RETURN_POS = [-44.0, 0, 96.4] as [number, number, number];

export const MOS_ESPA_ARMORY_DOOR_POS = { x: 42.0, z: 99.6 } as const;
export const MOS_ESPA_ARMORY_RETURN_POS = [42.0, 0, 96.4] as [number, number, number];

export const MOS_ESPA_MARKET_VENDOR_POS = { x: -22.5, z: 88.5 } as const;
export const MOS_ESPA_SPEEDER_STALL_POS = { x: 22.5, z: 88.5 } as const;

export const MOS_ESPA_CITY_CLAMP = {
  minX: -79.2,
  maxX: 79.2,
  minZ: 41.3,
  maxZ: 129.6,
  gateMaxZ: 131.6,
} as const;

export const WATTOS_INTERIOR_BOUNDS = {
  minX: -12.2,
  maxX: 12.2,
  minZ: -12.2,
  maxZ: 12.2,
  exitDoorPos: { x: 0, z: 12.2 },
  spawnPos: [0, 0, 9.6] as [number, number, number],
  wattoNpcPos: [0, 0, -4.6] as [number, number, number],
} as const;

export const MOS_ESPA_CANTINA_BOUNDS = {
  minX: -13.6,
  maxX: 13.6,
  minZ: -13.6,
  maxZ: 13.6,
  exitDoorPos: { x: 0, z: 13.4 },
  spawnPos: [0, 0, 10.6] as [number, number, number],
  barkeepNpcPos: [0, 0, -3.6] as [number, number, number],
} as const;

export const MOS_ESPA_ARMORY_BOUNDS = {
  minX: -11.8,
  maxX: 11.8,
  minZ: -11.8,
  maxZ: 11.8,
  exitDoorPos: { x: 0, z: 11.6 },
  spawnPos: [0, 0, 8.9] as [number, number, number],
  armorerNpcPos: [0, 0, -4.3] as [number, number, number],
} as const;

export interface MosEspaCityCitizenEntry {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  head: THREE.Object3D;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  angle: number;
  speed: number;
  hasParasol?: boolean;
  parasol?: THREE.Object3D;
}

export interface MosEspaCityDistrictBuildOpts {
  group: THREE.Group;
  lobbyInteriorGroup: THREE.Group;
  tex: TextureLibrary;
  boxes: BoxCollider[];
  circles: CircleCollider[];
  citizens: MosEspaCityCitizenEntry[];
  buildTaxiStand?: (tex: TextureLibrary, opts?: { withArchway?: boolean; beaconHex?: number }) => THREE.Group;
}

export interface WattosShopInteriorBuild {
  group: THREE.Group;
  boxes: BoxCollider[];
  circles: CircleCollider[];
  excludeFromBatch: THREE.Object3D[];
  wattoRig: {
    group: THREE.Group;
    wingL: THREE.Object3D;
    wingR: THREE.Object3D;
    bodyGroup: THREE.Group;
  };
  holoEngineSpin: THREE.Group;
  pitDroidArm: THREE.Object3D;
  pointLights: THREE.PointLight[];
}

export interface MosEspaCantinaInteriorBuild {
  group: THREE.Group;
  boxes: BoxCollider[];
  circles: CircleCollider[];
  excludeFromBatch: THREE.Object3D[];
  holoStageSpin: THREE.Group;
  pointLights: THREE.PointLight[];
}

export interface MosEspaArmoryInteriorBuild {
  group: THREE.Group;
  boxes: BoxCollider[];
  circles: CircleCollider[];
  excludeFromBatch: THREE.Object3D[];
  holoRangeTarget: THREE.Group;
  pointLights: THREE.PointLight[];
}

function makeSandstoneMat(tex: TextureLibrary, colorHex: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: colorHex,
  });
}

function makeMetalMat(tex: TextureLibrary, colorHex: number, shininess = 46): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: colorHex,
    specular: 0x94a3b8,
    shininess,
  });
}

function makeCrateGroup(w: number, h: number, d: number, tex: TextureLibrary, colorHex: number): THREE.Group {
  return buildSculptedCargoCrate(
    w,
    h,
    d,
    makeMetalMat(tex, colorHex, 36),
    makeMetalMat(tex, 0x475569, 48),
    new THREE.MeshPhongMaterial({ color: 0xf59e0b, specular: 0xfef08a, shininess: 65 })
  );
}

function addPavedStrip(
  parent: THREE.Group,
  cx: number,
  cz: number,
  w: number,
  d: number,
  y: number,
  mat: THREE.Material
) {
  const slab = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(w, 0.14, d), -0.07, 0.07, 0.9, 1.02),
      w,
      0.14,
      d,
      TILE_METERS.PAVING
    ),
    mat
  );
  slab.position.set(cx, y, cz);
  slab.receiveShadow = true;
  parent.add(slab);
}

function addBench(parent: THREE.Group, x: number, z: number, yaw: number, tex: TextureLibrary, circles: CircleCollider[]) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  const stoneMat = makeSandstoneMat(tex, 0xd8c3a5);
  const cushionMat = new THREE.MeshPhongMaterial({ color: 0x8a3b20, shininess: 18 });
  const base = new THREE.Mesh(
    createBeveledBoxGeo(2.4, 0.42, 0.78, 0.08, 0.03, 1, TILE_METERS.STONE_WALL),
    stoneMat
  );
  base.position.y = 0.21;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  const pad = new THREE.Mesh(createRoundedBenchCushionGeo(2.2, 0.16, 0.68), cushionMat);
  pad.position.y = 0.48;
  g.add(pad);
  addGroundContactShadow(g, tex.blobShadow, 1.5, 0.65, 0.42);
  parent.add(g);
  circles.push({ x, z, r: 1.05 });
}

function addAurebeshSignboard(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number,
  w: number,
  h: number,
  tex: TextureLibrary,
  emissiveHex: number,
  useCyan = false
) {
  const mapTex = useCyan ? tex.aurebeshSignCyan : tex.aurebeshSignAmber;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.22),
    new THREE.MeshPhongMaterial({
      map: mapTex,
      emissiveMap: mapTex,
      emissive: emissiveHex,
      emissiveIntensity: 1.15,
    })
  );
  board.position.set(x, y, z);
  board.rotation.y = yaw;
  parent.add(board);
}

// ============================================================================
// EXPANDED MOS ESPA FULL CITY BUILDER
// ============================================================================

export function populateMosEspaCityDistrict(opts: MosEspaCityDistrictBuildOpts): void {
  const { group, lobbyInteriorGroup, tex, boxes, circles, citizens, buildTaxiStand } = opts;

  const sandstoneMat = makeSandstoneMat(tex, 0xead8be);
  const trimSandMat = makeSandstoneMat(tex, 0xd4b68c);
  const plazaMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xe6d4ba,
  });
  const cobbleAccentMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xc9af8a,
  });
  const metalMat = makeMetalMat(tex, 0x8e99a6);

  // --------------------------------------------------------------------------
  // 1. FULL CITY PAVED STREET NETWORK (North-South Blvd + Cross-Avenues + Ring)
  // --------------------------------------------------------------------------
  // Grand Arena Boulevard (x = -16..16, z = 56..131)
  addPavedStrip(group, 0, 93.5, 32, 75, 0.02, plazaMat);
  // Central Market & Plaza Apron around Fountain (x = -34..34, z = 72..100)
  addPavedStrip(group, 0, 86.0, 68, 28, 0.025, cobbleAccentMat);
  // West Bazaar Square around Villa & Espa Bazaar (x = -54..-14, z = 57..74)
  addPavedStrip(group, -34, 65.5, 40, 17, 0.018, plazaMat);
  // East Watto Salvage Avenue (x = 16..68, z = 57..74)
  addPavedStrip(group, 42, 65.5, 52, 17, 0.018, plazaMat);
  // North Cross-Street (full city width)
  addPavedStrip(group, 0, 77.5, 146, 11, 0.02, plazaMat);
  // South Cantina/Armory Cross-Street (full city width)
  addPavedStrip(group, 0, 94.5, 146, 11, 0.02, plazaMat);
  // West Outer Ring Avenue
  addPavedStrip(group, -61, 92, 12, 64, 0.015, plazaMat);
  // East Outer Ring Avenue
  addPavedStrip(group, 61, 92, 12, 64, 0.015, plazaMat);
  // South Gate Avenue
  addPavedStrip(group, 0, 117, 134, 11, 0.016, plazaMat);

  // --------------------------------------------------------------------------
  // 2. CENTRAL PODRACER MEMORIAL FOUNTAIN PLAZA (0, 0, 88.0)
  // --------------------------------------------------------------------------
  const fountain = new THREE.Group();
  fountain.position.set(MOS_ESPA_FOUNTAIN_POS.x, 0, MOS_ESPA_FOUNTAIN_POS.z);
  group.add(fountain);

  const fBase = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(2.85, 3.15, 0.55, 12), -0.27, 0.27, 0.72, 1.03),
    trimSandMat
  );
  fBase.position.y = 0.27;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fountain.add(fBase);

  const fRim = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.24, 8, 16), sandstoneMat);
  fRim.rotation.x = Math.PI / 2;
  fRim.position.y = 0.62;
  fRim.castShadow = true;
  fountain.add(fRim);

  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.45, 2.45, 0.14, 16),
    new THREE.MeshPhongMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.48,
      shininess: 85,
      specular: 0xbae6fd,
    })
  );
  fWater.position.y = 0.52;
  fountain.add(fWater);

  const fPedestal = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.76, 1.22, 2.35, 8), -1.18, 1.18, 0.66, 1.04),
    trimSandMat
  );
  fPedestal.position.y = 1.62;
  fPedestal.castShadow = true;
  fountain.add(fPedestal);

  // Carved bronze capital cap & twin swept mounting struts anchoring the podracer statue
  const bronzeHullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xb07d44,
    specular: 0xfde68a,
    shininess: 62,
  });
  const bronzeGoldMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xdca03d,
    specular: 0xfffbeb,
    shininess: 78,
  });
  const bronzeDarkMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x5c4631,
    specular: 0xd6b588,
    shininess: 44,
  });
  const statueBinderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const pedCap = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.82, 0.28, 8), bronzeDarkMat);
  pedCap.position.y = 2.84;
  pedCap.castShadow = true;
  fountain.add(pedCap);

  const statueMount = new THREE.Group();
  statueMount.position.set(0, 3.62, 0);
  statueMount.rotation.y = Math.PI * 0.22;
  fountain.add(statueMount);

  // Swept bronze support pylons connecting pedestal cap cleanly up into cockpit & forward nacelles
  const rearStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 1.65, 8), bronzeDarkMat);
  rearStrut.position.set(0, -0.35, -0.78);
  rearStrut.rotation.x = 0.68;
  rearStrut.castShadow = true;
  statueMount.add(rearStrut);

  for (const sx of [-1, 1]) {
    const frontStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 1.65, 8), bronzeDarkMat);
    frontStrut.position.set(sx * 0.52, -0.22, 0.54);
    frontStrut.rotation.x = -0.46;
    frontStrut.rotation.z = sx * -0.42;
    frontStrut.castShadow = true;
    statueMount.add(frontStrut);
  }

  // Actual Full Sculpted Podracer Statue (twin radial turbines, cooling flaps, harness cables, cockpit pod & energy binder)
  const monumentPod = buildPodracerModel(PODRACER_ROSTER[0], tex);
  monumentPod.flameL.visible = false;
  monumentPod.flameR.visible = false;
  let monumentMeshIdx = 0;
  monumentPod.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj === monumentPod.flameL || obj === monumentPod.flameR) return;
      if (obj === monumentPod.binder) {
        obj.material = statueBinderMat;
      } else {
        const oldMat = obj.material as THREE.MeshPhongMaterial | THREE.MeshBasicMaterial;
        const hex = oldMat && 'color' in oldMat && oldMat.color ? oldMat.color.getHex() : 0;
        if (hex === PODRACER_ROSTER[0].accentHex || hex === 0xdbeafe) {
          obj.material = bronzeGoldMat;
        } else if (hex === 0x7e8792 || hex === 0x1e293b) {
          obj.material = bronzeDarkMat;
        } else {
          obj.material = monumentMeshIdx % 5 === 0 ? bronzeGoldMat : bronzeHullMat;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      monumentMeshIdx += 1;
    }
  });
  monumentPod.group.scale.setScalar(0.92);
  monumentPod.group.position.set(0, 0.18, 0.24);
  monumentPod.group.rotation.set(-0.2, 0, 0.12);
  statueMount.add(monumentPod.group);

  addGroundContactShadow(fountain, tex.blobShadow, 3.6, 3.6, 0.52, 0.03);
  circles.push({ x: MOS_ESPA_FOUNTAIN_POS.x, z: MOS_ESPA_FOUNTAIN_POS.z, r: 3.15 });

  // Benches & Palms framing the Fountain Plaza
  addBench(group, -5.8, 83.2, Math.PI * 0.25, tex, circles);
  addBench(group, 5.8, 83.2, -Math.PI * 0.25, tex, circles);
  addBench(group, -5.8, 92.8, Math.PI * 0.75, tex, circles);
  addBench(group, 5.8, 92.8, -Math.PI * 0.75, tex, circles);

  // --------------------------------------------------------------------------
  // 3. WATTO'S JUNK & SCRAP SHOP EXTERIOR + PODRACER ENGINE YARD
  // --------------------------------------------------------------------------
  const wattoExt = buildArcadeBuilding(14.0, 6.4, 12.5, tex, {
    wallTint: 0xdec49e,
    domeCount: 2,
    hasBanners: true,
  });
  wattoExt.position.set(36.0, 0, 65.5);
  group.add(wattoExt);
  boxes.push({ minX: 28.9, maxX: 43.1, minZ: 59.1, maxZ: 71.9 });

  // South-facing Blast Door on Watto's Junkshop (36.0, 0, 72.1)
  const wattosDoor = buildExteriorBlastDoor(3.2, 3.4, tex, {
    leafTint: 0x8f7a62,
    frameTint: 0x625a52,
    trimTint: 0xf59e0b,
    keypadColor: 0x38bdf8,
  });
  wattosDoor.position.set(MOS_ESPA_WATTOS_DOOR_POS.x, 0, MOS_ESPA_WATTOS_DOOR_POS.z - 0.12);
  group.add(wattosDoor);
  const wattoDoorGlow = new THREE.PointLight(0xffb347, 1.8, 13, 1.5);
  wattoDoorGlow.position.set(MOS_ESPA_WATTOS_DOOR_POS.x, 3.3, MOS_ESPA_WATTOS_DOOR_POS.z + 1.4);
  group.add(wattoDoorGlow);

  addAurebeshSignboard(group, 36.0, 4.9, 72.0, 0, 5.4, 1.15, tex, 0xf59e0b, false);
  const wattoCanopy = buildStreetCanopy(6.4, 3.2, tex, 0xb45309);
  wattoCanopy.position.set(36.0, 3.85, 73.2);
  group.add(wattoCanopy);

  // Outdoor Podracer Engine Yard (x = 46..64, z = 60..70)
  const yardGroup = new THREE.Group();
  yardGroup.position.set(53.0, 0, 64.5);
  group.add(yardGroup);
  // Salvaged half-assembled podracer turbine resting on durasteel cradles
  for (const tz of [-1.4, 1.4]) {
    const cradle = new THREE.Mesh(
      createBeveledBoxGeo(1.1, 0.85, 0.55, 0.06, 0.02, 1, TILE_METERS.METAL),
      metalMat
    );
    cradle.position.set(0, 0.42, tz);
    yardGroup.add(cradle);
  }
  const salvagedEngine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.15, 5.4, 12),
    makeMetalMat(tex, 0x7a8594, 52)
  );
  salvagedEngine.rotation.z = Math.PI / 2;
  salvagedEngine.rotation.y = 0.24;
  salvagedEngine.position.set(0, 1.45, 0);
  salvagedEngine.castShadow = true;
  yardGroup.add(salvagedEngine);

  const cowlingRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.14, 8, 16),
    new THREE.MeshPhongMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.4 })
  );
  cowlingRing.rotation.y = Math.PI / 2 + 0.24;
  cowlingRing.position.set(2.4, 1.45, -0.58);
  yardGroup.add(cowlingRing);
  circles.push({ x: 53.0, z: 64.5, r: 2.9 });

  // Stacked Gonk droid, crate & droid scrap heap in Watto's yard
  const yardGonk = buildGonkDroid(tex);
  yardGonk.position.set(47.2, 0, 68.5);
  yardGonk.rotation.y = -0.7;
  group.add(yardGonk);
  circles.push({ x: 47.2, z: 68.5, r: 0.85 });

  const yardCrate = makeCrateGroup(1.5, 1.1, 1.2, tex, 0xb45309);
  yardCrate.position.set(45.6, 0.0, 62.5);
  group.add(yardCrate);
  circles.push({ x: 45.6, z: 62.5, r: 1.05 });

  // --------------------------------------------------------------------------
  // 4. DEWBACK'S REST CANTINA EXTERIOR (West Cross-Street, -44, 0, 106.5)
  // --------------------------------------------------------------------------
  const cantinaExt = buildArcadeBuilding(16.0, 6.8, 13.0, tex, {
    wallTint: 0xebd7b8,
    domeCount: 2,
    hasBanners: true,
  });
  cantinaExt.position.set(-44.0, 0, 106.5);
  cantinaExt.rotation.y = Math.PI;
  group.add(cantinaExt);
  boxes.push({ minX: -52.1, maxX: -35.9, minZ: 99.9, maxZ: 113.1 });

  // North-facing Blast Door on Dewback's Rest Cantina (-44.0, 0, 99.6)
  const cantinaDoor = buildExteriorBlastDoor(3.4, 3.5, tex, {
    leafTint: 0x86705c,
    frameTint: 0x5c4f44,
    trimTint: 0x2dd4bf,
    keypadColor: 0xf59e0b,
  });
  cantinaDoor.position.set(MOS_ESPA_CANTINA_DOOR_POS.x, 0, MOS_ESPA_CANTINA_DOOR_POS.z + 0.14);
  cantinaDoor.rotation.y = Math.PI;
  group.add(cantinaDoor);

  const cantinaDoorGlow = new THREE.PointLight(0x38bdf8, 1.8, 13, 1.5);
  cantinaDoorGlow.position.set(MOS_ESPA_CANTINA_DOOR_POS.x, 3.4, MOS_ESPA_CANTINA_DOOR_POS.z - 1.4);
  group.add(cantinaDoorGlow);

  addAurebeshSignboard(group, -44.0, 5.1, 99.7, Math.PI, 5.8, 1.25, tex, 0x2dd4bf, true);
  const cantinaCanopy = buildStreetCanopy(6.8, 3.4, tex, 0x0f766e);
  cantinaCanopy.position.set(-44.0, 3.9, 98.4);
  group.add(cantinaCanopy);

  addBench(group, -51.0, 97.8, 0.2, tex, circles);
  addBench(group, -37.0, 97.8, -0.2, tex, circles);

  // --------------------------------------------------------------------------
  // 5. KRAYT FANG ARMORY & GEAR SUPPLY EXTERIOR (East Cross-Street, 42, 0, 106.5)
  // --------------------------------------------------------------------------
  const armoryExt = buildArcadeBuilding(15.0, 6.6, 13.0, tex, {
    wallTint: 0xd6c3ad,
    domeCount: 1,
    hasBanners: true,
  });
  armoryExt.position.set(42.0, 0, 106.5);
  armoryExt.rotation.y = Math.PI;
  group.add(armoryExt);
  boxes.push({ minX: 34.4, maxX: 49.6, minZ: 99.9, maxZ: 113.1 });

  // North-facing Blast Door on Krayt Fang Armory (42.0, 0, 99.6)
  const armoryDoor = buildExteriorBlastDoor(3.2, 3.4, tex, {
    leafTint: 0x64748b,
    frameTint: 0x334155,
    trimTint: 0xf97316,
    keypadColor: 0xfbbf24,
  });
  armoryDoor.position.set(MOS_ESPA_ARMORY_DOOR_POS.x, 0, MOS_ESPA_ARMORY_DOOR_POS.z + 0.14);
  armoryDoor.rotation.y = Math.PI;
  group.add(armoryDoor);

  const armoryDoorGlow = new THREE.PointLight(0xf97316, 1.8, 13, 1.5);
  armoryDoorGlow.position.set(MOS_ESPA_ARMORY_DOOR_POS.x, 3.3, MOS_ESPA_ARMORY_DOOR_POS.z - 1.4);
  group.add(armoryDoorGlow);

  addAurebeshSignboard(group, 42.0, 5.0, 99.7, Math.PI, 5.4, 1.15, tex, 0xf97316, false);
  const armoryCanopy = buildStreetCanopy(6.2, 3.2, tex, 0x9a3412);
  armoryCanopy.position.set(42.0, 3.85, 98.4);
  group.add(armoryCanopy);

  // --------------------------------------------------------------------------
  // 6. OUTDOOR SHOPS & MARKET STALLS (Provisons Stall + Speeder Showroom + Bazaar)
  // --------------------------------------------------------------------------
  // West Plaza Provisions Stall (Jora Tahn)
  const provStall = buildMarketStall(tex, 0xb24f20);
  provStall.position.set(MOS_ESPA_MARKET_VENDOR_POS.x, 0, MOS_ESPA_MARKET_VENDOR_POS.z);
  provStall.rotation.y = Math.PI * 0.45;
  group.add(provStall);
  circles.push({ x: MOS_ESPA_MARKET_VENDOR_POS.x, z: MOS_ESPA_MARKET_VENDOR_POS.z, r: 1.75 });

  // East Plaza Speeder & Parts Stall (Kip Vane)
  const speederStall = buildMarketStall(tex, 0x3b635c);
  speederStall.position.set(MOS_ESPA_SPEEDER_STALL_POS.x, 0, MOS_ESPA_SPEEDER_STALL_POS.z);
  speederStall.rotation.y = -Math.PI * 0.45;
  group.add(speederStall);
  circles.push({ x: MOS_ESPA_SPEEDER_STALL_POS.x, z: MOS_ESPA_SPEEDER_STALL_POS.z, r: 1.75 });

  // Parked Display X-34 Speeder outside Speeder & Parts Stall
  const displaySpeeder = buildSpeederModel(tex);
  displaySpeeder.position.set(24.5, 0, 82.0);
  displaySpeeder.rotation.y = -0.55;
  group.add(displaySpeeder);
  circles.push({ x: 24.5, z: 82.0, r: 2.15 });

  // Extra West Bazaar Square market stalls framing Espa Bazaar Furniture Shop (-31.5, 62.5)
  [
    { x: -38.5, z: 68.5, yaw: 0.35, col: 0xe07b34 },
    { x: -45.5, z: 73.5, yaw: 0.0, col: 0x0f766e },
    { x: -24.5, z: 97.0, yaw: Math.PI * 0.72, col: 0xb45309 },
    { x: 24.5, z: 97.0, yaw: -Math.PI * 0.72, col: 0x7c2d12 },
  ].forEach((st) => {
    const m = buildMarketStall(tex, st.col);
    m.position.set(st.x, 0, st.z);
    m.rotation.y = st.yaw;
    group.add(m);
    circles.push({ x: st.x, z: st.z, r: 1.55 });
  });

  // Draped overhead street canopies across West Bazaar & Cross-Street alleys
  const bazaarCanopy = buildStreetCanopy(6.0, 9.5, tex, 0xe07b34);
  bazaarCanopy.position.set(-34.0, 4.5, 68.0);
  group.add(bazaarCanopy);

  const southBazaarCanopy = buildStreetCanopy(8.0, 5.2, tex, 0x0f766e);
  southBazaarCanopy.position.set(-44.0, 4.6, 86.0);
  group.add(southBazaarCanopy);

  // --------------------------------------------------------------------------
  // 7. DENSE SUPPORTING TATOOINE CITY BLOCKS (Adobe Rowhouses & Slave Quarters)
  // --------------------------------------------------------------------------
  const cityBlocks: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    yaw: number;
    domes: number;
    banners: boolean;
    tint: number;
  }> = [
    // North-West Bazaar Quarter (strictly west of Villa & Espa Bazaar)
    { x: -47.0, z: 62.0, w: 12.0, h: 6.2, d: 10.5, yaw: 0, domes: 2, banners: true, tint: 0xecdbbe },
    { x: -65.0, z: 63.0, w: 13.0, h: 7.4, d: 11.5, yaw: Math.PI * 0.5, domes: 2, banners: false, tint: 0xdfc6a4 },
    // Outer West Avenue Rowhouses
    { x: -72.0, z: 82.0, w: 10.0, h: 6.8, d: 12.0, yaw: Math.PI * 0.5, domes: 1, banners: true, tint: 0xe6d0b1 },
    { x: -72.0, z: 103.0, w: 10.0, h: 7.2, d: 13.0, yaw: Math.PI * 0.5, domes: 2, banners: false, tint: 0xd9bf9a },
    // Outer East Avenue Rowhouses
    { x: 72.0, z: 64.0, w: 11.0, h: 7.0, d: 12.0, yaw: -Math.PI * 0.5, domes: 2, banners: true, tint: 0xe8d4b7 },
    { x: 72.0, z: 84.0, w: 10.5, h: 6.4, d: 12.0, yaw: -Math.PI * 0.5, domes: 1, banners: false, tint: 0xdac19c },
    { x: 72.0, z: 104.0, w: 10.5, h: 7.6, d: 13.0, yaw: -Math.PI * 0.5, domes: 2, banners: true, tint: 0xeedcc2 },
    // South-West Residential & Slave-Quarters Courtyard
    { x: -21.5, z: 106.5, w: 12.0, h: 6.0, d: 10.5, yaw: Math.PI, domes: 2, banners: true, tint: 0xead6b8 },
    { x: -45.0, z: 123.5, w: 14.0, h: 5.8, d: 9.0, yaw: 0, domes: 2, banners: false, tint: 0xdcc3a0 },
    { x: -67.0, z: 122.0, w: 12.5, h: 6.8, d: 10.0, yaw: 0, domes: 1, banners: true, tint: 0xe7d2b5 },
    { x: -22.0, z: 123.5, w: 10.5, h: 5.5, d: 9.0, yaw: 0, domes: 1, banners: false, tint: 0xe5ceb0 },
    // South-East Residential & Gatehouse Quarter
    { x: 21.5, z: 106.5, w: 12.0, h: 6.2, d: 10.5, yaw: Math.PI, domes: 2, banners: true, tint: 0xe7d3b4 },
    { x: 44.0, z: 123.5, w: 14.0, h: 6.0, d: 9.0, yaw: 0, domes: 2, banners: false, tint: 0xdac19e },
    { x: 67.0, z: 122.0, w: 12.5, h: 7.0, d: 10.0, yaw: 0, domes: 2, banners: true, tint: 0xecdbbf },
    { x: 22.0, z: 123.5, w: 10.5, h: 5.5, d: 9.0, yaw: 0, domes: 1, banners: false, tint: 0xe2cba9 },
    // Twin Arch Rowhouses framing the South Wastes Return Boulevard (x = +-11.5 -> +-7 clear!)
    { x: -12.0, z: 118.0, w: 8.4, h: 5.8, d: 8.8, yaw: Math.PI * 0.5, domes: 1, banners: true, tint: 0xeddcc0 },
    { x: 12.0, z: 118.0, w: 8.4, h: 5.8, d: 8.8, yaw: -Math.PI * 0.5, domes: 1, banners: true, tint: 0xeddcc0 },
  ];

  cityBlocks.forEach((b) => {
    const bldg = buildArcadeBuilding(b.w, b.h, b.d, tex, {
      wallTint: b.tint,
      domeCount: b.domes,
      hasBanners: b.banners,
    });
    bldg.position.set(b.x, 0, b.z);
    bldg.rotation.y = b.yaw;
    group.add(bldg);
    const halfX = Math.abs(Math.cos(b.yaw)) * (b.w * 0.52) + Math.abs(Math.sin(b.yaw)) * (b.d * 0.52);
    const halfZ = Math.abs(Math.sin(b.yaw)) * (b.w * 0.52) + Math.abs(Math.cos(b.yaw)) * (b.d * 0.52);
    boxes.push({
      minX: b.x - halfX,
      maxX: b.x + halfX,
      minZ: b.z - halfZ,
      maxZ: b.z + halfZ,
    });
  });

  // --------------------------------------------------------------------------
  // 8. CITY WALLS, CORNER BASTIONS & SOUTH WASTES RETURN GATE (z = 130.5)
  // --------------------------------------------------------------------------
  // South Gate Archway (leads back to Jundland Wastes)
  const wastesGate = buildMosEisleyGateArch(tex, { omitWalls: true });
  wastesGate.position.set(MOS_ESPA_WASTES_GATE_POS.x, 0, MOS_ESPA_WASTES_GATE_POS.z);
  group.add(wastesGate);
  boxes.push({ minX: -82.0, maxX: -4.1, minZ: 129.3, maxZ: 132.2 });
  boxes.push({ minX: 4.1, maxX: 82.0, minZ: 129.3, maxZ: 132.2 });

  for (const sx of [-1, 1]) {
    const sWall = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(77.5, 4.8, 1.8), -2.4, 2.4, 0.58, 1.04),
        77.5,
        4.8,
        1.8,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    sWall.position.set(sx * 42.9, 2.4, MOS_ESPA_WASTES_GATE_POS.z);
    sWall.castShadow = true;
    sWall.receiveShadow = true;
    group.add(sWall);

    // East & West City Perimeter Walls (z = 54..131)
    const sideWall = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(1.8, 5.2, 77.5), -2.6, 2.6, 0.58, 1.04),
        1.8,
        5.2,
        77.5,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    sideWall.position.set(sx * 81.2, 2.6, 92.2);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
    boxes.push({ minX: sx * 81.2 - 1.1, maxX: sx * 81.2 + 1.1, minZ: 53.5, maxZ: 131.0 });

    // Bastion Corner Towers
    for (const cz of [55.0, MOS_ESPA_WASTES_GATE_POS.z]) {
      const tower = new THREE.Mesh(
        bakeVerticalAO(new THREE.CylinderGeometry(2.8, 3.3, 8.2, 10), -4.1, 4.1, 0.56, 1.04),
        trimSandMat
      );
      tower.position.set(sx * 80.5, 4.1, cz);
      tower.castShadow = true;
      group.add(tower);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.65, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
        sandstoneMat
      );
      dome.position.set(sx * 80.5, 8.0, cz);
      group.add(dome);
      circles.push({ x: sx * 80.5, z: cz, r: 3.1 });
    }
  }

  addAurebeshSignboard(group, 0, 5.1, MOS_ESPA_WASTES_GATE_POS.z - 1.2, 0, 3.6, 0.95, tex, 0xf59e0b, false);

  // --------------------------------------------------------------------------
  // 9. FOLIAGE PALMS, MOISTURE VAPORATORS, STREETLAMPS & ARENA TAXI STAND
  // --------------------------------------------------------------------------
  const palmCoords: Array<[number, number, number]> = [
    [-11.8, 60.5, 0.92],
    [11.8, 59.5, 0.95],
    [-6.2, 81.8, 0.94],
    [6.2, 81.8, 0.94],
    [-6.2, 94.2, 0.92],
    [6.2, 94.2, 0.92],
    [-28.5, 72.5, 0.88],
    [-55.5, 96.5, 0.96],
    [28.5, 72.5, 0.90],
    [54.5, 96.5, 0.94],
    [-7.5, 123.5, 0.92],
    [7.5, 123.5, 0.92],
  ];
  for (const [px, pz, sc] of palmCoords) {
    const palm = buildFoliageTree(sc, tex);
    palm.position.set(px, 0, pz);
    group.add(palm);
    circles.push({ x: px, z: pz, r: 0.72 });
  }

  // City Moisture Vaporators
  for (const [vx, vz] of [
    [-56.0, 59.5],
    [58.5, 114.0],
    [-58.0, 115.0],
  ] as [number, number][]) {
    const vap = buildVaporator(tex);
    vap.group.position.set(vx, 0, vz);
    group.add(vap.group);
    circles.push({ x: vx, z: vz, r: 1.05 });
  }

  // City & Arena Lobby Streetlamps
  const lampCoords: Array<[number, number, number]> = [
    [-8.5, 0, 59.5],
    [8.5, 0, 59.5],
    [-9.5, 0, 74.5],
    [9.5, 0, 74.5],
    [-14.5, 0, 88.0],
    [14.5, 0, 88.0],
    [-33.5, 0, 75.5],
    [33.5, 0, 75.5],
    [-44.0, 0, 94.0],
    [42.0, 0, 94.0],
    [-9.5, 0, 102.0],
    [9.5, 0, 102.0],
    [-6.5, 0, 124.5],
    [6.5, 0, 124.5],
    [-3.2, 0, 44.0],
    [3.2, 0, 44.0],
  ];
  lampCoords.forEach(([lx, ly, lz]) => {
    const lamp = buildOrnateStreetlamp(tex);
    lamp.position.set(lx, ly, lz);
    if (lz < 56) lobbyInteriorGroup.add(lamp);
    else group.add(lamp);
    circles.push({ x: lx, z: lz, r: 0.45 });
  });

  // Mos Espa City Ground-Floor Speeder Taxi Stand at (10.5, 0, 75.5)
  const arenaTaxi = buildTaxiStand
    ? buildTaxiStand(tex, { withArchway: false, beaconHex: 0x38bdf8 })
    : buildSpeederModel(tex);
  arenaTaxi.position.set(10.5, 0, 75.5);
  arenaTaxi.rotation.y = -Math.PI * 0.65;
  group.add(arenaTaxi);
  circles.push({ x: 10.5, z: 75.5, r: 2.7 });

  // --------------------------------------------------------------------------
  // 10. STROLLING CITIZENS & MARKET VENDORS
  // --------------------------------------------------------------------------
  const citizenSpecs: Array<{
    variant: CitizenVariant;
    x: number;
    z: number;
    yaw: number;
    patrol: number;
    inLobby: boolean;
  }> = [
    { variant: 'lady_teal', x: -5.5, z: 68.0, yaw: 0.2, patrol: 1.3, inLobby: false },
    { variant: 'lady_olive', x: 4.8, z: 63.5, yaw: -0.4, patrol: 1.1, inLobby: false },
    { variant: 'merchant_sand', x: -3.5, z: 80.0, yaw: 0.5, patrol: 1.2, inLobby: false },
    { variant: 'noble_teal', x: 0.0, z: 45.0, yaw: 0.0, patrol: 1.2, inLobby: true },
    // Expanded Market / Cantina / Armory / South Gate Vendors & Citizens
    { variant: 'merchant_sand', x: MOS_ESPA_MARKET_VENDOR_POS.x, z: MOS_ESPA_MARKET_VENDOR_POS.z, yaw: Math.PI * 0.45, patrol: 0, inLobby: false },
    { variant: 'noble_teal', x: MOS_ESPA_SPEEDER_STALL_POS.x, z: MOS_ESPA_SPEEDER_STALL_POS.z, yaw: -Math.PI * 0.45, patrol: 0, inLobby: false },
    { variant: 'lady_olive', x: -34.0, z: 92.0, yaw: 0.6, patrol: 1.6, inLobby: false },
    { variant: 'lady_teal', x: 33.5, z: 92.0, yaw: -0.8, patrol: 1.5, inLobby: false },
    { variant: 'merchant_sand', x: 3.5, z: 110.5, yaw: 0.3, patrol: 1.4, inLobby: false },
    { variant: 'noble_teal', x: -38.0, z: 75.5, yaw: -0.5, patrol: 1.4, inLobby: false },
  ];

  const twilekPalettes: TwilekPaletteVariant[] = ['rutian_blue', 'amber_dancer', 'lethan_crimson', 'teal_spacer'];
  let twilekIdx = 0;

  citizenSpecs.forEach((p, idx) => {
    const isTwilek = p.variant === 'lady_teal' || p.variant === 'lady_olive';
    const c = isTwilek
      ? buildTwilekCitizenNPC(tex, twilekPalettes[twilekIdx++ % twilekPalettes.length])
      : buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, 0, p.z);
    c.group.rotation.y = p.yaw;
    if (p.inLobby) lobbyInteriorGroup.add(c.group);
    else group.add(c.group);
    citizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 1.4,
      speed: p.patrol > 0 ? (isTwilek ? 0.95 : 0.5) : 0,
      hasParasol: false,
      ...(isTwilek ? { role: 'twilek' as const } : {}),
    });
  });
}

// ============================================================================
// INTERIOR BUILDER #1: WATTO'S JUNK & SCRAP SHOP (`wattos_shop`)
// ============================================================================

export function buildWattosShopInterior(tex: TextureLibrary): WattosShopInteriorBuild {
  const group = new THREE.Group();
  group.name = 'wattos_shop_interior';
  const boxes: BoxCollider[] = [];
  const circles: CircleCollider[] = [];
  const excludeFromBatch: THREE.Object3D[] = [];
  const pointLights: THREE.PointLight[] = [];

  const wallMat = makeSandstoneMat(tex, 0xd8bd96);
  const floorMat = new THREE.MeshLambertMaterial({ map: tex.cobblestonePaving, color: 0xc4a985 });
  const benchMat = makeMetalMat(tex, 0x7b8694, 48);
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xd97706, specular: 0xfef08a, shininess: 68 });
  const darkIronMat = makeMetalMat(tex, 0x4b5563, 38);

  // Room shell: 26m x 26m rounded-corner sandstone workshop
  const floor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(26, 0.24, 26), 26, 0.24, 26, TILE_METERS.PAVING),
    floorMat
  );
  floor.position.set(0, -0.12, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingDome = new THREE.Mesh(
    new THREE.SphereGeometry(17.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0xb0906c, side: THREE.BackSide })
  );
  ceilingDome.scale.set(1.0, 0.56, 1.0);
  ceilingDome.position.set(0, 1.8, 0);
  group.add(ceilingDome);

  // Perimeter Walls
  const northWall = new THREE.Mesh(
    applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(26.4, 7.6, 1.0), -3.8, 3.8, 0.6, 1.04), 26.4, 7.6, 1.0, TILE_METERS.STONE_WALL),
    wallMat
  );
  northWall.position.set(0, 3.8, -13.0);
  group.add(northWall);

  for (const sx of [-1, 1]) {
    const sWall = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(1.0, 7.6, 26.4), -3.8, 3.8, 0.6, 1.04), 1.0, 7.6, 26.4, TILE_METERS.STONE_WALL),
      wallMat
    );
    sWall.position.set(sx * 13.0, 3.8, 0);
    group.add(sWall);
  }

  // South Exit Wall with doorway opening at x = 0, z = 12.6
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(10.8, 7.6, 1.0), -3.8, 3.8, 0.6, 1.04), 10.8, 7.6, 1.0, TILE_METERS.STONE_WALL),
      wallMat
    );
    wing.position.set(sx * 7.6, 3.8, 12.8);
    group.add(wing);
  }
  const southHeader = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(5.6, 3.6, 1.0), 5.6, 3.6, 1.0, TILE_METERS.STONE_WALL),
    wallMat
  );
  southHeader.position.set(0, 5.8, 12.8);
  group.add(southHeader);

  const exitDoor = buildExteriorBlastDoor(3.2, 3.5, tex, {
    leafTint: 0x8f7a62,
    frameTint: 0x5c534a,
    trimTint: 0xf59e0b,
    keypadColor: 0x38bdf8,
  });
  exitDoor.position.set(0, 0, 12.3);
  exitDoor.rotation.y = Math.PI;
  group.add(exitDoor);
  addAurebeshSignboard(group, 0, 4.3, 12.15, Math.PI, 3.4, 0.72, tex, 0xf59e0b, false);

  // Main Shop Counter (center-north)
  const counter = new THREE.Mesh(
    createBeveledBoxGeo(6.4, 1.15, 1.55, 0.1, 0.04, 2, TILE_METERS.METAL),
    benchMat
  );
  counter.position.set(0, 0.57, -2.9);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);
  boxes.push({ minX: -3.4, maxX: 3.4, minZ: -3.9, maxZ: -2.0 });

  // Watto's Hovering Stool & Datapad Console
  const deskLamp = new THREE.Mesh(createBrassLanternGeo(0.18, 0.42), brassMat);
  deskLamp.position.set(-2.3, 1.36, -2.6);
  group.add(deskLamp);
  const scalePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.14, 12), brassMat);
  scalePlate.position.set(2.1, 1.22, -2.7);
  group.add(scalePlate);

  // 3D Animated Toydarian Watto NPC behind the counter
  const wattoRigGroup = new THREE.Group();
  wattoRigGroup.position.set(
    WATTOS_INTERIOR_BOUNDS.wattoNpcPos[0],
    0,
    WATTOS_INTERIOR_BOUNDS.wattoNpcPos[2]
  );
  group.add(wattoRigGroup);
  excludeFromBatch.push(wattoRigGroup);

  const wattoBodyGroup = new THREE.Group();
  wattoBodyGroup.position.y = 1.15;
  wattoRigGroup.add(wattoBodyGroup);

  const blueSkinMat = new THREE.MeshPhongMaterial({ color: 0x5c7c99, shininess: 24 });
  const vestMat = new THREE.MeshLambertMaterial({ color: 0x5c3d28 });
  const eyeYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const wingMat = new THREE.MeshPhongMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    shininess: 90,
  });

  // Stout pear torso + leather shop vest
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), blueSkinMat);
  torso.scale.set(1.0, 1.18, 0.95);
  wattoBodyGroup.add(torso);
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.43, 0.62, 10), vestMat);
  vest.position.y = 0.04;
  wattoBodyGroup.add(vest);

  // Toydarian head, crest & snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), blueSkinMat);
  head.position.set(0, 0.62, 0.06);
  wattoBodyGroup.add(head);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.34, 8), blueSkinMat);
  snout.rotation.x = Math.PI * 0.44;
  snout.position.set(0, 0.56, 0.28);
  wattoBodyGroup.add(snout);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeYellowMat);
    eye.position.set(sx * 0.12, 0.68, 0.24);
    wattoBodyGroup.add(eye);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 6), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
    tusk.position.set(sx * 0.07, 0.51, 0.41);
    tusk.rotation.x = Math.PI * 0.7;
    wattoBodyGroup.add(tusk);

    // Arms & stubby hanging legs
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.52, 8), blueSkinMat);
    arm.position.set(sx * 0.42, 0.06, 0.12);
    arm.rotation.z = sx * 0.35;
    arm.rotation.x = -0.35;
    wattoBodyGroup.add(arm);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.46, 8), blueSkinMat);
    leg.position.set(sx * 0.18, -0.58, 0.04);
    leg.rotation.x = 0.22;
    wattoBodyGroup.add(leg);
  }

  // Translucent Fluttering Toydarian Wings (left & right pivots)
  const wingGeo = new THREE.CircleGeometry(0.42, 10);
  const wingL = new THREE.Group();
  wingL.position.set(-0.26, 0.24, -0.26);
  const wingLMesh = new THREE.Mesh(wingGeo, wingMat);
  wingLMesh.scale.set(1.45, 0.62, 1);
  wingLMesh.position.set(-0.36, 0.1, -0.08);
  wingL.add(wingLMesh);
  wattoBodyGroup.add(wingL);

  const wingR = new THREE.Group();
  wingR.position.set(0.26, 0.24, -0.26);
  const wingRMesh = new THREE.Mesh(wingGeo, wingMat);
  wingRMesh.scale.set(1.45, 0.62, 1);
  wingRMesh.position.set(0.36, 0.1, -0.08);
  wingR.add(wingRMesh);
  wattoBodyGroup.add(wingR);
  addGroundContactShadow(wattoRigGroup, tex.blobShadow, 0.95, 0.95, 0.48);

  // West Holographic Podracer Workbench (-7.2, 0, -2.2)
  const holoBench = new THREE.Mesh(
    createBeveledBoxGeo(3.4, 1.05, 2.2, 0.1, 0.04, 2, TILE_METERS.METAL),
    darkIronMat
  );
  holoBench.position.set(-7.2, 0.52, -2.2);
  group.add(holoBench);
  boxes.push({ minX: -9.1, maxX: -5.3, minZ: -3.5, maxZ: -0.9 });

  // Recessed glowing holoprojector lens disc seated flush on workbench top
  const emitterPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.86, 0.08, 16),
    makeMetalMat(tex, 0x334155, 64)
  );
  emitterPad.position.set(-7.2, 1.08, -2.2);
  group.add(emitterPad);
  const emitterLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  emitterLens.position.set(-7.2, 1.12, -2.2);
  group.add(emitterLens);

  const holoEngineSpin = new THREE.Group();
  holoEngineSpin.position.set(-7.2, 1.96, -2.2);
  group.add(holoEngineSpin);
  excludeFromBatch.push(holoEngineSpin);

  const holoWireMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    wireframe: true,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const holoFillMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const holoBinderMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Upward projection light cone + emitter calibration ring
  const projCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.42, 0.82, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  projCone.position.y = -0.44;
  holoEngineSpin.add(projCone);

  const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.025, 6, 24), holoWireMat);
  hRing.rotation.x = Math.PI / 2;
  hRing.position.y = -0.78;
  holoEngineSpin.add(hRing);

  // Actual Full 3D Holographic Podracer (cockpit pod, twin turbines, rotors, cooling flaps, harness cables & energy binder)
  const holoPod = buildPodracerModel(PODRACER_ROSTER[0], tex);
  holoPod.flameL.visible = false;
  holoPod.flameR.visible = false;
  const wireOverlays: Array<{ parent: THREE.Object3D; mesh: THREE.Mesh }> = [];
  holoPod.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj === holoPod.flameL || obj === holoPod.flameR) return;
      if (obj === holoPod.binder) {
        obj.material = holoBinderMat;
      } else {
        obj.material = holoFillMat;
        if (obj.parent) {
          const wireMesh = new THREE.Mesh(obj.geometry, holoWireMat);
          wireMesh.position.copy(obj.position);
          wireMesh.rotation.copy(obj.rotation);
          wireMesh.scale.copy(obj.scale).multiplyScalar(1.015);
          wireOverlays.push({ parent: obj.parent, mesh: wireMesh });
        }
      }
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  for (const ov of wireOverlays) {
    ov.parent.add(ov.mesh);
  }
  holoPod.group.scale.setScalar(0.5);
  holoPod.group.position.set(0, 0.08, 0.14);
  holoPod.group.rotation.set(-0.08, 0, 0.06);
  holoEngineSpin.add(holoPod.group);

  // Tinkering Pit Droid at East Bench (7.5, 0, -1.8)
  const eastBench = new THREE.Mesh(
    createBeveledBoxGeo(3.2, 1.05, 2.2, 0.1, 0.04, 2, TILE_METERS.METAL),
    benchMat
  );
  eastBench.position.set(7.5, 0.52, -1.8);
  group.add(eastBench);
  boxes.push({ minX: 5.7, maxX: 9.3, minZ: -3.1, maxZ: -0.5 });

  const pitDroid = new THREE.Group();
  pitDroid.position.set(5.2, 0, -1.8);
  pitDroid.rotation.y = Math.PI * 0.5;
  group.add(pitDroid);
  const pdOrange = new THREE.MeshPhongMaterial({ color: 0xea580c, shininess: 48 });
  const pdBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8), pdOrange);
  pdBody.position.y = 0.72;
  pitDroid.add(pdBody);
  const pdHead = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 10), pdOrange);
  pdHead.position.y = 1.24;
  pitDroid.add(pdHead);
  const pdEye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  pdEye.position.set(0, 1.18, 0.2);
  pitDroid.add(pdEye);
  const pdLegGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.45, 6);
  for (const sx of [-0.12, 0.12]) {
    const l = new THREE.Mesh(pdLegGeo, darkIronMat);
    l.position.set(sx, 0.22, 0);
    pitDroid.add(l);
  }
  const pitDroidArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.52, 6), darkIronMat);
  pitDroidArm.position.set(0.24, 0.92, 0.18);
  pitDroidArm.rotation.x = -0.7;
  pitDroid.add(pitDroidArm);
  excludeFromBatch.push(pitDroidArm);
  circles.push({ x: 5.2, z: -1.8, r: 0.7 });

  // Junk Shelves, Gonk Droids, Turbine Engines & Salvage Crates along walls
  for (const sx of [-10.4, 10.4]) {
    for (const sz of [-8.0, 4.5]) {
      const rack = new THREE.Mesh(
        createBeveledBoxGeo(2.2, 3.2, 5.2, 0.08, 0.03, 1, TILE_METERS.METAL),
        darkIronMat
      );
      rack.position.set(sx, 1.6, sz);
      group.add(rack);
      boxes.push({ minX: sx - 1.25, maxX: sx + 1.25, minZ: sz - 2.75, maxZ: sz + 2.75 });
    }
  }

  // Back wall droid & engine salvage piles
  const gonk = buildGonkDroid(tex);
  gonk.position.set(-7.6, 0, -9.2);
  gonk.rotation.y = 0.5;
  group.add(gonk);
  circles.push({ x: -7.6, z: -9.2, r: 0.9 });

  const astroJunk = buildStarWarsDroid('astromech_ochre', tex);
  astroJunk.group.position.set(7.8, 0, -9.2);
  astroJunk.group.rotation.y = -0.4;
  group.add(astroJunk.group);
  circles.push({ x: 7.8, z: -9.2, r: 0.85 });

  for (const [cx, cz, col] of [
    [-7.6, 5.8, 0xb45309],
    [7.8, 5.8, 0x0f766e],
    [0.0, -9.2, 0x92400e],
  ] as [number, number, number][]) {
    const cr = makeCrateGroup(1.6, 1.15, 1.25, tex, col);
    cr.position.set(cx, 0, cz);
    group.add(cr);
    circles.push({ x: cx, z: cz, r: 1.05 });
  }

  // Capped <= 3 PointLights (warm shop key, cyan holo-engine glow, exit lantern)
  const mainLamp = new THREE.PointLight(0xffb866, 3.2, 24, 1.35);
  mainLamp.position.set(0, 5.0, -1.5);
  group.add(mainLamp);
  pointLights.push(mainLamp);

  const holoGlow = new THREE.PointLight(0x38bdf8, 2.3, 14, 1.45);
  holoGlow.position.set(-7.2, 2.9, -2.2);
  group.add(holoGlow);
  pointLights.push(holoGlow);

  const doorLantern = new THREE.PointLight(0xffaa55, 2.1, 14, 1.45);
  doorLantern.position.set(0, 4.0, 9.6);
  group.add(doorLantern);
  pointLights.push(doorLantern);
  pointLights.forEach((l) => excludeFromBatch.push(l));

  return {
    group,
    boxes,
    circles,
    excludeFromBatch,
    wattoRig: { group: wattoRigGroup, wingL, wingR, bodyGroup: wattoBodyGroup },
    holoEngineSpin,
    pitDroidArm,
    pointLights,
  };
}

// ============================================================================
// INTERIOR BUILDER #2: DEWBACK'S REST CANTINA (`mos_espa_cantina`)
// ============================================================================

export function buildMosEspaCantinaInterior(tex: TextureLibrary): MosEspaCantinaInteriorBuild {
  const group = new THREE.Group();
  group.name = 'mos_espa_cantina_interior';
  const boxes: BoxCollider[] = [];
  const circles: CircleCollider[] = [];
  const excludeFromBatch: THREE.Object3D[] = [];
  const pointLights: THREE.PointLight[] = [];

  const wallMat = makeSandstoneMat(tex, 0xdec4a0);
  const floorMat = new THREE.MeshLambertMaterial({ map: tex.cantinaMosaic, color: 0x9c7b59 });
  const barMat = new THREE.MeshPhongMaterial({ color: 0x5c3620, map: tex.barkWood, shininess: 32 });
  const boothCushionMat = new THREE.MeshPhongMaterial({ color: 0x7c2d12, shininess: 22 });

  const floor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(28.5, 0.24, 28.5), 28.5, 0.24, 28.5, TILE_METERS.PAVING),
    floorMat
  );
  floor.position.set(0, -0.12, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingDome = new THREE.Mesh(
    new THREE.SphereGeometry(19.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0x9e7d5d, side: THREE.BackSide })
  );
  ceilingDome.scale.set(1.0, 0.54, 1.0);
  ceilingDome.position.set(0, 1.6, 0);
  group.add(ceilingDome);

  // Perimeter Walls
  const nWall = new THREE.Mesh(
    applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(28.8, 7.6, 1.0), -3.8, 3.8, 0.58, 1.04), 28.8, 7.6, 1.0, TILE_METERS.STONE_WALL),
    wallMat
  );
  nWall.position.set(0, 3.8, -14.2);
  group.add(nWall);

  for (const sx of [-1, 1]) {
    const sWall = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(1.0, 7.6, 28.8), -3.8, 3.8, 0.58, 1.04), 1.0, 7.6, 28.8, TILE_METERS.STONE_WALL),
      wallMat
    );
    sWall.position.set(sx * 14.2, 3.8, 0);
    group.add(sWall);
  }

  for (const sx of [-1, 1]) {
    const sWing = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(11.6, 7.6, 1.0), -3.8, 3.8, 0.58, 1.04), 11.6, 7.6, 1.0, TILE_METERS.STONE_WALL),
      wallMat
    );
    sWing.position.set(sx * 8.4, 3.8, 14.0);
    group.add(sWing);
  }
  const doorHeader = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(5.8, 3.6, 1.0), 5.8, 3.6, 1.0, TILE_METERS.STONE_WALL),
    wallMat
  );
  doorHeader.position.set(0, 5.8, 14.0);
  group.add(doorHeader);

  const exitDoor = buildExteriorBlastDoor(3.4, 3.5, tex, {
    leafTint: 0x86705c,
    frameTint: 0x5c4f44,
    trimTint: 0x2dd4bf,
    keypadColor: 0xf59e0b,
  });
  exitDoor.position.set(0, 0, 13.45);
  exitDoor.rotation.y = Math.PI;
  group.add(exitDoor);
  addAurebeshSignboard(group, 0, 4.3, 13.3, Math.PI, 3.6, 0.72, tex, 0x2dd4bf, true);

  // Curved Horseshoe Bar Counter at center-north (z = -2.2)
  const barFront = new THREE.Mesh(
    createBeveledBoxGeo(6.8, 1.18, 1.35, 0.1, 0.04, 2, TILE_METERS.CARGO),
    barMat
  );
  barFront.position.set(0, 0.59, -2.1);
  barFront.castShadow = true;
  group.add(barFront);
  boxes.push({ minX: -3.6, maxX: 3.6, minZ: -3.0, maxZ: -1.3 });

  for (const sx of [-3.1, 3.1]) {
    const barSide = new THREE.Mesh(
      createBeveledBoxGeo(1.1, 1.18, 3.4, 0.08, 0.04, 1, TILE_METERS.CARGO),
      barMat
    );
    barSide.position.set(sx, 0.59, -3.7);
    group.add(barSide);
    boxes.push({ minX: sx - 0.7, maxX: sx + 0.7, minZ: -5.5, maxZ: -1.9 });
  }

  // Glowing spice-drink canister dispenser behind the bar
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 2.2, 10), makeMetalMat(tex, 0x8b93a0));
  tower.position.set(0, 1.85, -4.8);
  group.add(tower);
  for (let i = 0; i < 4; i++) {
    const jar = new THREE.Mesh(
      createDesertJarGeo(0.18, 0.45),
      new THREE.MeshPhongMaterial({
        color: i % 2 === 0 ? 0x2dd4bf : 0xfbbf24,
        emissive: i % 2 === 0 ? 0x0d9488 : 0xd97706,
        emissiveIntensity: 0.65,
      })
    );
    jar.position.set(-1.35 + i * 0.9, 1.45, -2.05);
    group.add(jar);
  }

  // Barkeep Sela Venn standing behind the bar
  const barkeep = buildTwilekCitizenNPC(tex, 'teal_spacer');
  barkeep.group.position.set(
    MOS_ESPA_CANTINA_BOUNDS.barkeepNpcPos[0],
    0,
    MOS_ESPA_CANTINA_BOUNDS.barkeepNpcPos[2]
  );
  barkeep.group.rotation.y = Math.PI;
  group.add(barkeep.group);
  excludeFromBatch.push(barkeep.group);

  // Cozy Cantina Booths lining West & East Alcoves
  for (const sx of [-10.2, 10.2]) {
    for (const sz of [-6.5, 0.5, 7.5]) {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.45, 0.85, 10), makeMetalMat(tex, 0x64748b));
      table.position.set(sx, 0.42, sz);
      group.add(table);
      const tableGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 0.04, 10),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      tableGlow.position.set(sx, 0.86, sz);
      group.add(tableGlow);
      for (const dz of [-1.45, 1.45]) {
        const seat = new THREE.Mesh(createRoundedBenchCushionGeo(2.3, 0.55, 0.72), boothCushionMat);
        seat.position.set(sx, 0.35, sz + dz);
        group.add(seat);
      }
      boxes.push({ minX: sx - 1.45, maxX: sx + 1.45, minZ: sz - 2.0, maxZ: sz + 2.0 });
    }
  }

  // Holographic Band & Stage Alcove against North Wall (0, 0, -10.8)
  const stageDeck = new THREE.Mesh(
    createBeveledBoxGeo(6.8, 0.55, 3.6, 0.12, 0.04, 1, TILE_METERS.STONE_WALL),
    makeSandstoneMat(tex, 0xc9ab84)
  );
  stageDeck.position.set(0, 0.27, -11.0);
  group.add(stageDeck);
  boxes.push({ minX: -3.5, maxX: 3.5, minZ: -12.9, maxZ: -9.1 });

  const holoStageSpin = new THREE.Group();
  holoStageSpin.position.set(0, 1.5, -10.8);
  group.add(holoStageSpin);
  excludeFromBatch.push(holoStageSpin);
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.05, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, wireframe: true })
  );
  holoRing.rotation.x = Math.PI / 2;
  holoStageSpin.add(holoRing);

  // Alien Patrons (animated NPCs)
  const rodian = buildAlienNPC('rodian', tex, { yaw: Math.PI * 0.4 });
  rodian.group.position.set(-8.2, 0, 0.5);
  group.add(rodian.group);
  excludeFromBatch.push(rodian.group);

  const twilek = buildAlienNPC('twilek', tex, { yaw: -Math.PI * 0.45 });
  twilek.group.position.set(8.2, 0, -6.5);
  group.add(twilek.group);
  excludeFromBatch.push(twilek.group);

  // Capped <= 3 PointLights
  const barGlow = new THREE.PointLight(0xffb866, 3.1, 24, 1.35);
  barGlow.position.set(0, 4.8, -2.0);
  group.add(barGlow);
  pointLights.push(barGlow);

  const stageGlow = new THREE.PointLight(0x2dd4bf, 2.3, 18, 1.45);
  stageGlow.position.set(0, 4.2, -10.5);
  group.add(stageGlow);
  pointLights.push(stageGlow);

  const doorGlow = new THREE.PointLight(0xf59e0b, 2.1, 16, 1.45);
  doorGlow.position.set(0, 4.0, 10.2);
  group.add(doorGlow);
  pointLights.push(doorGlow);
  pointLights.forEach((l) => excludeFromBatch.push(l));

  return { group, boxes, circles, excludeFromBatch, holoStageSpin, pointLights };
}

// ============================================================================
// INTERIOR BUILDER #3: KRAYT FANG ARMORY (`mos_espa_armory`)
// ============================================================================

export function buildMosEspaArmoryInterior(tex: TextureLibrary): MosEspaArmoryInteriorBuild {
  const group = new THREE.Group();
  group.name = 'mos_espa_armory_interior';
  const boxes: BoxCollider[] = [];
  const circles: CircleCollider[] = [];
  const excludeFromBatch: THREE.Object3D[] = [];
  const pointLights: THREE.PointLight[] = [];

  const wallMat = makeSandstoneMat(tex, 0xcab8a2);
  const floorMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x525c68, shininess: 35 });
  const rackMat = makeMetalMat(tex, 0x334155, 56);
  const counterMat = makeMetalMat(tex, 0x475569, 52);

  const floor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(25, 0.24, 25), 25, 0.24, 25, TILE_METERS.METAL),
    floorMat
  );
  floor.position.set(0, -0.12, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceilingDome = new THREE.Mesh(
    new THREE.SphereGeometry(17.0, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0x6b645c, side: THREE.BackSide })
  );
  ceilingDome.scale.set(1.0, 0.54, 1.0);
  ceilingDome.position.set(0, 1.8, 0);
  group.add(ceilingDome);

  const nWall = new THREE.Mesh(
    applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(25.4, 7.6, 1.0), -3.8, 3.8, 0.58, 1.04), 25.4, 7.6, 1.0, TILE_METERS.STONE_WALL),
    wallMat
  );
  nWall.position.set(0, 3.8, -12.4);
  group.add(nWall);

  for (const sx of [-1, 1]) {
    const sWall = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(1.0, 7.6, 25.4), -3.8, 3.8, 0.58, 1.04), 1.0, 7.6, 25.4, TILE_METERS.STONE_WALL),
      wallMat
    );
    sWall.position.set(sx * 12.4, 3.8, 0);
    group.add(sWall);
  }
  for (const sx of [-1, 1]) {
    const sWing = new THREE.Mesh(
      applyWorldBoxUVs(bakeVerticalAO(new THREE.BoxGeometry(10.2, 7.6, 1.0), -3.8, 3.8, 0.58, 1.04), 10.2, 7.6, 1.0, TILE_METERS.STONE_WALL),
      wallMat
    );
    sWing.position.set(sx * 7.3, 3.8, 12.2);
    group.add(sWing);
  }
  const sHdr = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(5.2, 3.6, 1.0), 5.2, 3.6, 1.0, TILE_METERS.STONE_WALL), wallMat);
  sHdr.position.set(0, 5.8, 12.2);
  group.add(sHdr);

  const exitDoor = buildExteriorBlastDoor(3.2, 3.4, tex, {
    leafTint: 0x64748b,
    frameTint: 0x334155,
    trimTint: 0xf97316,
    keypadColor: 0xfbbf24,
  });
  exitDoor.position.set(0, 0, 11.75);
  exitDoor.rotation.y = Math.PI;
  group.add(exitDoor);
  addAurebeshSignboard(group, 0, 4.2, 11.6, Math.PI, 3.4, 0.72, tex, 0xf97316, false);

  // Quartermaster Counter at center-north
  const counter = new THREE.Mesh(
    createBeveledBoxGeo(6.0, 1.15, 1.45, 0.1, 0.04, 2, TILE_METERS.METAL),
    counterMat
  );
  counter.position.set(0, 0.57, -2.7);
  group.add(counter);
  boxes.push({ minX: -3.2, maxX: 3.2, minZ: -3.6, maxZ: -1.8 });

  // Quartermaster Garrick Vance behind counter
  const armorer = buildCitizenNPC(tex, 'noble_teal');
  armorer.group.position.set(
    MOS_ESPA_ARMORY_BOUNDS.armorerNpcPos[0],
    0,
    MOS_ESPA_ARMORY_BOUNDS.armorerNpcPos[2]
  );
  armorer.group.rotation.y = Math.PI;
  group.add(armorer.group);
  excludeFromBatch.push(armorer.group);

  // Illuminated Blaster & Armor Display Racks on East/West walls
  const beskarMat = makeMetalMat(tex, 0x94a3b8, 72);
  const gunNeonMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  for (const sx of [-9.8, 9.8]) {
    for (const sz of [-6.0, 2.5]) {
      const locker = new THREE.Mesh(
        createBeveledBoxGeo(1.8, 3.3, 4.8, 0.08, 0.03, 1, TILE_METERS.METAL),
        rackMat
      );
      locker.position.set(sx, 1.65, sz);
      group.add(locker);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 4.2), gunNeonMat);
      strip.position.set(sx > 0 ? sx - 0.92 : sx + 0.92, 2.8, sz);
      group.add(strip);
      // Display rifle silhouettes on rack face
      for (const dz of [-1.2, 0, 1.2]) {
        const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.95), beskarMat);
        rifle.position.set(sx > 0 ? sx - 0.95 : sx + 0.95, 1.75, sz + dz);
        group.add(rifle);
      }
      boxes.push({ minX: sx - 1.15, maxX: sx + 1.15, minZ: sz - 2.55, maxZ: sz + 2.55 });
    }
  }

  // Beskar Armor Display Plinths flanking Quartermaster
  for (const sx of [-5.2, 5.2]) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.4, 10), counterMat);
    plinth.position.set(sx, 0.2, -5.2);
    group.add(plinth);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.38), beskarMat);
    chest.position.set(sx, 1.35, -5.2);
    group.add(chest);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), beskarMat);
    helm.position.set(sx, 1.98, -5.2);
    group.add(helm);
    circles.push({ x: sx, z: -5.2, r: 1.05 });
  }

  // Holographic Blaster Calibration Target in Back Center (0, 0, -9.0)
  const holoRangeTarget = new THREE.Group();
  holoRangeTarget.position.set(0, 1.9, -9.2);
  group.add(holoRangeTarget);
  excludeFromBatch.push(holoRangeTarget);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true });
  holoRangeTarget.add(new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 8, 18), ringMat));
  holoRangeTarget.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true })));

  // Capped <= 3 PointLights
  const mainKey = new THREE.PointLight(0xffcb8c, 3.0, 22, 1.35);
  mainKey.position.set(0, 5.0, -1.5);
  group.add(mainKey);
  pointLights.push(mainKey);

  const rangeGlow = new THREE.PointLight(0xf97316, 2.2, 16, 1.45);
  rangeGlow.position.set(0, 3.8, -8.5);
  group.add(rangeGlow);
  pointLights.push(rangeGlow);

  const doorLantern = new THREE.PointLight(0x93c5fd, 2.0, 14, 1.45);
  doorLantern.position.set(0, 3.8, 9.2);
  group.add(doorLantern);
  pointLights.push(doorLantern);
  pointLights.forEach((l) => excludeFromBatch.push(l));

  return { group, boxes, circles, excludeFromBatch, holoRangeTarget, pointLights };
}
