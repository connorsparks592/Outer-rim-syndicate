import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { createRustCanyonSandMaterial, type RustSandMaterialHandle } from './desertSand';
import {
  TILE_METERS,
  addGroundContactShadow,
  applyTriplanarWorldUVs,
  applyWorldBoxUVs,
  applyWorldCylinderUVs,
  applyWorldPlaneUVs,
} from './uvTiling';
import { createPodraceTrackCurve } from './podrace';
import {
  MOS_ESPA_SEATS,
  SEAT_SLOT_SPACING,
  getSeatSlotTransform,
  type SeatAnchorDef,
} from './seats';
import {
  buildArcadeBuilding,
  buildBalustradeRun,
  buildMesaButte,
  buildMosEisleyGateArch,
  buildOrnateStreetlamp,
  buildSkylineBackdrop,
  buildSpeederModel,
  buildStreetCanopy,
  buildVaporator,
} from './architecture';
import { populateMosEspaCityDistrict } from './mosEspaCity';
import {
  buildCitizenNPC,
  buildRaiderModel,
  buildTwilekCitizenNPC,
  type CitizenActor,
  type JointedActorRig,
} from './actors';
import { buildStarWarsAircraft } from './starWarsAircraft';
import { buildSpeederGaragePad } from './vehicles';
import { buildTimeTrialTrackVisuals, TIME_TRIAL_PYLON_POS, type TimeTrialWorldRig } from './timeTrial';
import {
  CANYON_WAYSTATION_POS,
  CARKOON_PIT_POS,
  CARKOON_STRONGBOX_POS,
  CARTEL_CHECKPOST_POS,
  CRASHED_POD_POS,
  DROID_SHIPMENT_POS,
  JABBA_ANCHOR_POS,
  JABBA_CITADEL_MESA_POS,
  JABBA_COURTYARD_POS,
  JABBA_PALACE_DOOR_POS,
  JABBA_WARDEN_POS,
  JUNDLAND_GARAGE_SPOTS,
  JUNDLAND_HOMESTEAD_POS,
  JUNDLAND_LANDMARKS,
  JUNDLAND_NORTH_GATE_POS,
  JUNDLAND_SOUTH_GATE_POS,
  JUNDLAND_TAXI_STOPS,
  JUNDLAND_WORLD_BOUNDS,
  KENOBI_HUT_POS,
  KRAYT_BONES_POS,
  KRAYT_BOSS_HOME,
  MOISTURE_FARM_POS,
  NOMAD_COLONY_POS,
  REPUBLIC_RELAY_POS,
  SALT_FLATS_POS,
  SANDCRAWLER_POS,
  TUSKEN_CAMP_POS,
  getBranchRoadDistance,
  getHighwayCenterX,
  getJundlandBiomeWeights,
  getJundlandTerrainHeight,
  getJundlandTerrainNormal,
  type JundlandLandmarkDef,
  type JundlandTaxiStopDef,
} from './jundlandLayout';
import {
  buildSculptedCargoCrate,
  createBeveledBoxGeo,
  createDrapedAwningGeo,
  createSculptedArchGeo,
  createSkiffHullGeo,
  createStratifiedRockGeo,
  createTurnedPostGeo,
} from './sculptedProps';

export {
  CANYON_WAYSTATION_POS,
  CARKOON_PIT_POS,
  CARKOON_STRONGBOX_POS,
  CARTEL_CHECKPOST_POS,
  CRASHED_POD_POS,
  DROID_SHIPMENT_POS,
  JABBA_COURTYARD_POS,
  JABBA_PALACE_DOOR_POS,
  JABBA_WARDEN_POS,
  JUNDLAND_LANDMARKS,
  JUNDLAND_NORTH_GATE_POS,
  JUNDLAND_SOUTH_GATE_POS,
  JUNDLAND_TAXI_STOPS,
  JUNDLAND_WORLD_BOUNDS,
  KENOBI_HUT_POS,
  KRAYT_BONES_POS,
  KRAYT_BOSS_HOME,
  MOISTURE_FARM_POS,
  MOS_ESPA_SEATS,
  NOMAD_COLONY_POS,
  REPUBLIC_RELAY_POS,
  SALT_FLATS_POS,
  SANDCRAWLER_POS,
  TUSKEN_CAMP_POS,
  type JundlandLandmarkDef,
  type JundlandTaxiStopDef,
  type SeatAnchorDef,
};

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  minY?: number;
  maxY?: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export interface WastesCrate {
  id: string;
  mesh: THREE.Object3D;
  x: number;
  z: number;
  hp: number;
  looted: boolean;
  reward: 'credits' | 'bacta';
}

export interface WastesEnemy {
  id: string;
  name: string;
  isDroid: boolean;
  rig: JointedActorRig;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
  hitFlash: number;
  stridePhase: number;
  dropReward: 'credits' | 'bacta';
}

export interface SarlaccTentacle {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
  baseYaw: number;
  phase: number;
}

export interface SarlaccPitRig {
  group: THREE.Group;
  tentacles: SarlaccTentacle[];
  beaks: THREE.Mesh[];
  mawLight: THREE.PointLight;
  x: number;
  z: number;
}

export interface CarkoonStrongboxRig {
  group: THREE.Group;
  beaconPillar: THREE.Mesh;
  light: THREE.PointLight;
  x: number;
  z: number;
}

export interface JabbaBlastDoorRig {
  doorPivot: THREE.Group;
  eyeGroup: THREE.Group;
  doorLight: THREE.PointLight;
  portalPos: { x: number; y: number; z: number };
}

// SeatAnchorDef & MOS_ESPA_SEATS moved to ./seats to share cleanly across engine & multiplayer protocol

/**
 * Procedural Rogue Security / Assassin Droid Model for Jundland Wastes encounters.
 */
export function buildRogueDroidModel(tex: TextureLibrary): JointedActorRig {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x9ca6b2,
    specular: 0xcbd5e1,
    shininess: 56,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xb87556,
    shininess: 28,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 12),
    new THREE.MeshBasicMaterial({ map: tex.blobShadow, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const torso = new THREE.Group();
  torso.position.y = 0.96;
  group.add(torso);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.34), metalMat);
  chassis.position.y = 0.28;
  chassis.castShadow = true;
  torso.add(chassis);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 8), eyeMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.34, 0.02);
  torso.add(chestCore);

  const pauldrons = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.32), rustMat);
  pauldrons.position.y = 0.56;
  torso.add(pauldrons);

  const head = new THREE.Group();
  head.position.y = 0.72;
  torso.add(head);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.32, 8), metalMat);
  dome.position.y = 0.14;
  head.add(dome);

  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.1), eyeMat);
  optic.position.set(0, 0.18, 0.16);
  head.add(optic);

  const makeLimb = (sx: number, isLeg: boolean) => {
    const g = new THREE.Group();
    if (isLeg) {
      g.position.set(sx * 0.16, 0.88, 0);
      group.add(g);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.44, 6), metalMat);
      upper.position.y = -0.22;
      g.add(upper);
      const shin = new THREE.Group();
      shin.position.y = -0.44;
      g.add(shin);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.16), rustMat);
      lower.position.y = -0.21;
      shin.add(lower);
      return { limb: g, sub: shin };
    }
    g.position.set(sx * 0.38, 0.54, 0);
    torso.add(g);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.38, 6), metalMat);
    arm.position.y = -0.18;
    g.add(arm);
    const forearm = new THREE.Group();
    forearm.position.y = -0.36;
    g.add(forearm);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), rustMat);
    gun.position.set(0, -0.06, 0.12);
    forearm.add(gun);
    return { limb: g, sub: forearm };
  };

  const lLeg = makeLimb(-1, true);
  const rLeg = makeLimb(1, true);
  const lArm = makeLimb(-1, false);
  const rArm = makeLimb(1, false);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.06, 0.3);
  rArm.sub.add(muzzlePoint);

  return {
    group,
    torso,
    head,
    leftArm: lArm.limb,
    rightArm: rArm.limb,
    leftForearm: lArm.sub,
    rightForearm: rArm.sub,
    leftLeg: lLeg.limb,
    rightLeg: rLeg.limb,
    leftShin: lLeg.sub,
    rightShin: rLeg.sub,
    blobShadow: shadow,
    muzzlePoint,
  };
}

/**
 * Speeder Taxi Stand & Gate Archway + Dispatch Holo-Terminal + Parked Repulsor Taxi.
 */
export function buildTaxiStand(
  tex: TextureLibrary,
  opts?: { withArchway?: boolean; beaconHex?: number }
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xede0cf,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xa0a8b2,
    shininess: 46,
  });
  const beaconHex = opts?.beaconHex ?? 0x38bdf8;

  // Beveled sandstone platform pad with -0.56m subterranean skirt for uneven desert grading
  const pad = new THREE.Mesh(
    createBeveledBoxGeo(6.8, 0.8, 5.4, 0.35, 0.08, 2, TILE_METERS.STONE_WALL),
    stoneMat
  );
  pad.position.y = -0.16;
  pad.receiveShadow = true;
  g.add(pad);

  // Parked Speeder Taxi on right side of pad
  const taxi = buildSpeederModel(tex);
  taxi.scale.setScalar(0.95);
  taxi.position.set(1.25, 0.24, 0.2);
  taxi.rotation.y = Math.PI * 0.08;
  g.add(taxi);

  // Striped Taxi Canopy Awning
  const awning = buildStreetCanopy(4.2, 3.2, tex, 0xf29f54);
  awning.position.set(-1.3, 3.6, 0);
  g.add(awning);

  // Turned Dispatch Terminal Console (left front of pad)
  const kioskBase = new THREE.Mesh(createTurnedPostGeo(0.42, 1.18, 12), metalMat);
  kioskBase.position.set(-1.6, 0.22, -0.7);
  kioskBase.castShadow = true;
  g.add(kioskBase);

  const screenFrame = new THREE.Mesh(
    createBeveledBoxGeo(0.86, 0.56, 0.16, 0.08, 0.03, 2, TILE_METERS.METAL),
    metalMat
  );
  screenFrame.position.set(-1.6, 1.48, -0.66);
  screenFrame.rotation.x = -0.35;
  g.add(screenFrame);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.42),
    new THREE.MeshPhongMaterial({
      map: tex.holoScreen,
      emissive: beaconHex,
      emissiveIntensity: 0.95,
    })
  );
  screen.position.set(-1.6, 1.48, -0.57);
  screen.rotation.x = -0.35;
  g.add(screen);

  // Taxi Driver NPC standing beside terminal
  const driver = buildCitizenNPC(tex, 'merchant_sand');
  driver.group.position.set(-1.8, 0.2, 0.7);
  driver.group.rotation.y = Math.PI * 0.2;
  g.add(driver.group);

  // Glowing Aurebesh TAXI Sign Post
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), metalMat);
  signPost.position.set(-2.5, 1.8, -1.6);
  g.add(signPost);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.75, 0.18),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: beaconHex,
      emissiveIntensity: 1.1,
    })
  );
  signBoard.position.set(-1.5, 3.45, -1.6);
  g.add(signBoard);

  if (opts?.withArchway) {
    for (const sz of [-2.4, 2.4]) {
      const pylon = new THREE.Mesh(
        applyWorldCylinderUVs(
          bakeVerticalAO(new THREE.CylinderGeometry(0.65, 0.95, 5.2, 8), -2.6, 2.6, 0.56, 1.04),
          0.8,
          5.2,
          TILE_METERS.STONE_WALL
        ),
        stoneMat
      );
      pylon.position.set(2.9, 2.6, sz);
      pylon.castShadow = true;
      g.add(pylon);
    }
    const lintel = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(1.3, 1.1, 6.4), -0.55, 0.55, 0.72, 1.05),
        1.3,
        1.1,
        6.4,
        TILE_METERS.STONE_WALL
      ),
      stoneMat
    );
    lintel.position.set(2.9, 4.9, 0);
    g.add(lintel);
  }

  addGroundContactShadow(g, tex.blobShadow, 3.6, 2.9, 0.45, 0.02);
  return g;
}

/**
 * Carved Desert Sandstone Rock Arch spanning canyon trails or podrace turns.
 */
export function buildRockArch(spanWidth: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe0ceb8,
    vertexColors: true,
  });

  // Single continuous parabolic sculpted canyon arch with beveled erosion & strata
  const archMesh = new THREE.Mesh(
    createSculptedArchGeo(spanWidth, height, 4.4, Math.max(1.8, height * 0.22)),
    stoneMat
  );
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  g.add(archMesh);

  // Wind-carved stratified sandstone crest outcrops seated deeply inside arch shoulders & crown
  for (const [cx, cy, r, sy, seed] of [
    [-spanWidth * 0.34, height * 0.74, Math.max(1.9, spanWidth * 0.10), 0.85, 2],
    [spanWidth * 0.32, height * 0.76, Math.max(1.85, spanWidth * 0.095), 0.88, 5],
    [0.3, height * 0.97, Math.max(1.7, spanWidth * 0.09), 0.62, 8],
  ] as [number, number, number, number, number][]) {
    const outcrop = new THREE.Mesh(createStratifiedRockGeo(r, sy, seed, 2), stoneMat);
    outcrop.position.set(cx, cy, 0);
    outcrop.castShadow = true;
    outcrop.receiveShadow = true;
    g.add(outcrop);
  }

  // Deep subterranean bedrock leg footings (-2.8m) so arch piers never hover on canyon slopes
  for (const lx of [-spanWidth * 0.52, spanWidth * 0.52]) {
    const footing = new THREE.Mesh(createStratifiedRockGeo(3.1, 1.25, lx > 0 ? 7 : 3, 2), stoneMat);
    footing.position.set(lx, -0.85, 0);
    footing.scale.set(1.1, 1.25, 1.35);
    footing.receiveShadow = true;
    g.add(footing);
  }

  return g;
}

/**
 * Wrecked Tatooine Sky-Skiff half-buried in Jundland sand for combat cover & looting.
 */
function buildWreckedSkiff(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0xc29c80,
    shininess: 26,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0x9a3412,
    shininess: 18,
  });
  const railMat = new THREE.MeshPhongMaterial({ color: 0x3f3f46, shininess: 48, specular: 0x94a3b8 });

  // Tilted curved hull wrapper buried naturally in drifted desert crust
  const hullWrap = new THREE.Group();
  hullWrap.rotation.set(0.16, 0.25, -0.28);
  hullWrap.position.y = 0.22;

  const hull = new THREE.Mesh(createSkiffHullGeo(3.2, 6.8, 1.08), hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  hullWrap.add(hull);

  // Recessed deck plank inset & beveled steering vane
  const deck = new THREE.Mesh(
    createBeveledBoxGeo(2.35, 0.14, 4.9, 0.28, 0.04, 2, TILE_METERS.METAL),
    rustMat
  );
  deck.position.set(0, 0.56, 0.2);
  hullWrap.add(deck);

  // Bent tubular side deck railing
  for (const sx of [-1, 1]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.18, 0.62, -2.0),
      new THREE.Vector3(sx * 1.24, 1.22, -1.6),
      new THREE.Vector3(sx * 1.28, 1.15, 0.4),
      new THREE.Vector3(sx * 1.12, 1.2, 2.3),
      new THREE.Vector3(sx * 1.02, 0.62, 2.65),
    ]);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 12, 0.055, 6, false), railMat);
    hullWrap.add(rail);
  }

  // Beveled rudder fin on port stern
  const fin = new THREE.Mesh(
    createBeveledBoxGeo(0.18, 1.55, 2.2, 0.06, 0.04, 2, TILE_METERS.METAL),
    rustMat
  );
  fin.position.set(-1.18, 0.85, 1.9);
  fin.rotation.z = 0.45;
  fin.castShadow = true;
  hullWrap.add(fin);

  // Exposed curved bow ribs where hull armor peeled off
  for (const rz of [-1.4, -0.8, -0.2]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 6, 12, Math.PI),
      railMat
    );
    rib.position.set(0, 0.42, rz);
    rib.rotation.x = Math.PI * 0.1;
    hullWrap.add(rib);
  }

  const emberPanel = new THREE.Mesh(
    createBeveledBoxGeo(0.12, 0.48, 0.82, 0.04, 0.02, 1),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  emberPanel.position.set(1.22, 0.25, -0.9);
  hullWrap.add(emberPanel);

  g.add(hullWrap);
  addGroundContactShadow(g, tex.blobShadow, 2.25, 3.85, 0.58);
  return g;
}

// ============================================================================
// ZONE 3: JUNDLAND WASTES (canyon trail connecting Mos Eisley <-> Mos Espa)
// ============================================================================

export interface JundlandGaragePadDef {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export function getJundlandHeight(x: number, z: number): number {
  return getJundlandTerrainHeight(x, z);
}

export function buildJundlandWastesGroup(tex: TextureLibrary): {
  group: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  vaporatorVanes: THREE.Group[];
  crates: WastesCrate[];
  enemies: WastesEnemy[];
  skySkiffs: { group: THREE.Group; baseZ: number; baseY: number; speed: number; dir: number }[];
  shipmentBeacon: THREE.Group;
  garagePads: JundlandGaragePadDef[];
  jawaShopTrigger: { x: number; y: number; z: number; radius: number };
  sandcrawlerHullGroup: THREE.Group;
  sarlaccRig: SarlaccPitRig;
  carkoonStrongbox: CarkoonStrongboxRig;
  timeTrialRig: TimeTrialWorldRig;
  jabbaDoorRig: JabbaBlastDoorRig;
  sandMaterial: RustSandMaterialHandle;
} {
  const group = new THREE.Group();
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const vaporatorVanes: THREE.Group[] = [];
  const crates: WastesCrate[] = [];
  const enemies: WastesEnemy[] = [];
  const garagePads: JundlandGaragePadDef[] = [];

  // ==========================================================================
  // 1. ULTRA-MASSIVE 1520m x 1520m HIGH-DEF OPEN-WORLD TERRAIN MESH (4x4 Frustum-Culled Tiles)
  // ==========================================================================
  const gridSegs = 256; // 256x256 (~131k tris total across 16 frustum-culled tiles, 64x64 cells per tile -> 5.9m grid)
  const stride = gridSegs + 1;
  const totalVerts = stride * stride;
  const tw = JUNDLAND_WORLD_BOUNDS.terrainWidth;
  const td = JUNDLAND_WORLD_BOUNDS.terrainDepth;
  const tcZ = JUNDLAND_WORLD_BOUNDS.terrainCenterZ;

  // Helper: sample lowest elevation across an 8-point footprint (outer rim + mid ring) so wide structures never overhang slopes
  const sampleMinGroundY = (cx: number, cz: number, radius: number): number => {
    let minH = getJundlandHeight(cx, cz);
    if (radius > 0.5) {
      const diag = radius * 0.7071;
      const mid = radius * 0.55;
      minH = Math.min(
        minH,
        getJundlandHeight(cx + radius, cz),
        getJundlandHeight(cx - radius, cz),
        getJundlandHeight(cx, cz + radius),
        getJundlandHeight(cx, cz - radius),
        getJundlandHeight(cx + diag, cz + diag),
        getJundlandHeight(cx - diag, cz + diag),
        getJundlandHeight(cx + diag, cz - diag),
        getJundlandHeight(cx - diag, cz - diag),
        getJundlandHeight(cx + mid, cz),
        getJundlandHeight(cx - mid, cz),
        getJundlandHeight(cx, cz + mid),
        getJundlandHeight(cx, cz - mid)
      );
    }
    return minH;
  };

  // Helper: align an Object3D subtly to local terrain normal (maxTiltRad caps steep distortion)
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _nVec = new THREE.Vector3();
  const orientToSlope = (obj: THREE.Object3D, x: number, z: number, blend = 0.75) => {
    const [nx, ny, nz] = getJundlandTerrainNormal(x, z, 1.4);
    _nVec.set(nx * blend, THREE.MathUtils.lerp(1, ny, blend), nz * blend).normalize();
    obj.quaternion.setFromUnitVectors(_upAxis, _nVec);
  };

  // Compute one continuous grid first so normals & vertex colors match 100% seamlessly across tile seams
  const fullPositions = new Float32Array(totalVerts * 3);
  const fullColors = new Float32Array(totalVerts * 3);
  const fullUvs = new Float32Array(totalVerts * 2);
  const uScale = tw / TILE_METERS.SAND;
  const vScale = td / TILE_METERS.SAND;

  for (let iz = 0; iz <= gridSegs; iz++) {
    const tz = iz / gridSegs;
    const vz = (tz - 0.5) * td + tcZ;
    const vCoord = (1 - tz) * vScale;
    for (let ix = 0; ix <= gridSegs; ix++) {
      const tx = ix / gridSegs;
      const vx = (tx - 0.5) * tw;
      const vy = getJundlandHeight(vx, vz);
      const idx = iz * stride + ix;

      fullPositions[idx * 3] = vx;
      fullPositions[idx * 3 + 1] = vy;
      fullPositions[idx * 3 + 2] = vz;
      fullUvs[idx * 2] = tx * uScale;
      fullUvs[idx * 2 + 1] = vCoord;

      const biomes = getJundlandBiomeWeights(vx, vz);
      const roadWeight = Math.max(biomes.highway, biomes.branchTrail * 0.85);
      const trailFade = 1.0 - roadWeight * 0.12;
      const peakHighlight = Math.min(1.22, 0.86 + vy * 0.016);
      const shade = THREE.MathUtils.clamp(peakHighlight * trailFade, 0.72, 1.18);

      let r = shade;
      let g = shade * 0.94;
      let b = shade * 0.85;

      // Compacted sunlit hardpan dust along canyon highway & branch trails
      if (roadWeight > 0.02) {
        r = THREE.MathUtils.lerp(r, shade * 1.04, roadWeight * 0.55);
        g = THREE.MathUtils.lerp(g, shade * 1.01, roadWeight * 0.55);
        b = THREE.MathUtils.lerp(b, shade * 0.94, roadWeight * 0.55);
      }

      if (biomes.saltFlats > 0.01) {
        const sf = biomes.saltFlats;
        r = THREE.MathUtils.lerp(r, 1.24, sf * 0.85);
        g = THREE.MathUtils.lerp(g, 1.22, sf * 0.88);
        b = THREE.MathUtils.lerp(b, 1.18, sf * 0.92);
      }
      if (biomes.eastNeedles > 0.05) {
        const en = biomes.eastNeedles;
        r = THREE.MathUtils.lerp(r, shade * 1.1, en * 0.5);
        g = THREE.MathUtils.lerp(g, shade * 0.85, en * 0.5);
        b = THREE.MathUtils.lerp(b, shade * 0.72, en * 0.5);
      }
      // Scorched crater ash around Sarlacc pit rim
      const dCarkoon = Math.hypot(vx - CARKOON_PIT_POS.x, vz - CARKOON_PIT_POS.z);
      if (dCarkoon < 18) {
        const dark = 1.0 - THREE.MathUtils.smoothstep(dCarkoon, 3.0, 18.0);
        r *= 1.0 - dark * 0.24;
        g *= 1.0 - dark * 0.28;
        b *= 1.0 - dark * 0.3;
      }

      fullColors[idx * 3] = r;
      fullColors[idx * 3 + 1] = g;
      fullColors[idx * 3 + 2] = b;
    }
  }

  const fullGeoForNormals = new THREE.BufferGeometry();
  fullGeoForNormals.setAttribute('position', new THREE.BufferAttribute(fullPositions, 3));
  const fullIndices: number[] = [];
  for (let iz = 0; iz < gridSegs; iz++) {
    for (let ix = 0; ix < gridSegs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = (iz + 1) * stride + ix;
      const d = c + 1;
      fullIndices.push(a, c, b);
      fullIndices.push(b, c, d);
    }
  }
  fullGeoForNormals.setIndex(fullIndices);
  fullGeoForNormals.computeVertexNormals();
  const fullNormals = fullGeoForNormals.getAttribute('normal').array as Float32Array;

  const sandMaterial = createRustCanyonSandMaterial(tex.desertSand, {
    baseColor: 0xffffff,
    vertexColorStrength: 0.78,
    rippleStrength: 1.15,
    sparkleStrength: 1.0,
  });

  const tileCount = 4;
  const tileSegs = gridSegs / tileCount; // 64 cells per tile
  const tileStride = tileSegs + 1;
  const tileVertCount = tileStride * tileStride;

  for (let tz = 0; tz < tileCount; tz++) {
    for (let tx = 0; tx < tileCount; tx++) {
      const startX = tx * tileSegs;
      const startZ = tz * tileSegs;
      const tPos = new Float32Array(tileVertCount * 3);
      const tNorm = new Float32Array(tileVertCount * 3);
      const tCol = new Float32Array(tileVertCount * 3);
      const tUv = new Float32Array(tileVertCount * 2);

      for (let lz = 0; lz <= tileSegs; lz++) {
        for (let lx = 0; lx <= tileSegs; lx++) {
          const srcIdx = (startZ + lz) * stride + (startX + lx);
          const dstIdx = lz * tileStride + lx;
          tPos[dstIdx * 3] = fullPositions[srcIdx * 3];
          tPos[dstIdx * 3 + 1] = fullPositions[srcIdx * 3 + 1];
          tPos[dstIdx * 3 + 2] = fullPositions[srcIdx * 3 + 2];
          tNorm[dstIdx * 3] = fullNormals[srcIdx * 3];
          tNorm[dstIdx * 3 + 1] = fullNormals[srcIdx * 3 + 1];
          tNorm[dstIdx * 3 + 2] = fullNormals[srcIdx * 3 + 2];
          tCol[dstIdx * 3] = fullColors[srcIdx * 3];
          tCol[dstIdx * 3 + 1] = fullColors[srcIdx * 3 + 1];
          tCol[dstIdx * 3 + 2] = fullColors[srcIdx * 3 + 2];
          tUv[dstIdx * 2] = fullUvs[srcIdx * 2];
          tUv[dstIdx * 2 + 1] = fullUvs[srcIdx * 2 + 1];
        }
      }

      const tIdx: number[] = [];
      for (let lz = 0; lz < tileSegs; lz++) {
        for (let lx = 0; lx < tileSegs; lx++) {
          const a = lz * tileStride + lx;
          const b = a + 1;
          const c = (lz + 1) * tileStride + lx;
          const d = c + 1;
          tIdx.push(a, c, b);
          tIdx.push(b, c, d);
        }
      }

      const tileGeo = new THREE.BufferGeometry();
      tileGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
      tileGeo.setAttribute('normal', new THREE.BufferAttribute(tNorm, 3));
      tileGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
      tileGeo.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
      tileGeo.setIndex(tIdx);
      tileGeo.computeBoundingBox();
      tileGeo.computeBoundingSphere();

      const tileMesh = new THREE.Mesh(tileGeo, sandMaterial.material);
      tileMesh.receiveShadow = true;
      tileMesh.frustumCulled = true;
      group.add(tileMesh);
    }
  }
  fullGeoForNormals.dispose();

  // Towering Distant Perimeter Horizon Mesas ringing the 1400m desert frontier
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + 0.14;
    const rx = Math.cos(angle) * 710;
    const rz = Math.sin(angle) * 660 + JUNDLAND_WORLD_BOUNDS.terrainCenterZ;
    const sx = 46 + (i % 4) * 14;
    const sy = 44 + (i % 5) * 12;
    const sz = 44 + ((i + 2) % 4) * 14;
    const horizonMesa = buildMesaButte(sx, sy, sz, tex);
    horizonMesa.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = false;
      }
    });
    const minMesaY = sampleMinGroundY(rx, rz, Math.max(sx, sz) * 1.15);
    horizonMesa.position.set(rx, minMesaY - 2.4, rz);
    horizonMesa.rotation.y = angle + 0.5;
    group.add(horizonMesa);
  }

  // High-altitude desert air patrols crossing the expanded sky
  const skySkiffs = [
    { group: buildStarWarsAircraft('xwing', tex, 1.15), baseZ: -110, baseY: 34, speed: 24.0, dir: 1 },
    { group: buildStarWarsAircraft('lambda_shuttle', tex, 1.05), baseZ: -320, baseY: 42, speed: 20.0, dir: -1 },
    { group: buildStarWarsAircraft('tie_fighter', tex, 1.05), baseZ: 140, baseY: 36, speed: 28.0, dir: 1 },
  ];
  skySkiffs.forEach((sk, idx) => {
    sk.group.position.set(-180 + idx * 140, sk.baseY, sk.baseZ);
    sk.group.rotation.y = sk.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(sk.group);
  });

  // ==========================================================================
  // 2. SPEEDER GARAGE OUTPOST BAYS (6 Pads) & TAXI FAST-TRAVEL NETWORK (6 Stands)
  // ==========================================================================
  for (const padDef of JUNDLAND_GARAGE_SPOTS) {
    const pad = buildSpeederGaragePad(tex, { beaconHex: padDef.beaconHex });
    const py = getJundlandHeight(padDef.x, padDef.z);
    pad.group.position.set(padDef.x, py, padDef.z);
    pad.group.rotation.y = padDef.yaw;
    group.add(pad.group);
    circles.push({ x: padDef.x, z: padDef.z, r: 4.5 });
    garagePads.push({
      id: padDef.id,
      name: padDef.name,
      x: padDef.x,
      y: py,
      z: padDef.z,
      yaw: padDef.yaw,
    });
  }

  for (const stop of JUNDLAND_TAXI_STOPS) {
    const stand = buildTaxiStand(tex, { withArchway: false, beaconHex: stop.beaconHex });
    stand.position.set(stop.x, getJundlandHeight(stop.x, stop.z), stop.z);
    stand.rotation.y = stop.spawnYaw + Math.PI * 0.18;
    group.add(stand);
    circles.push({ x: stop.x, z: stop.z, r: 2.7 });
  }

  // South Mos Eisley Gate flanking canyon walls (blocks clipping behind gate arch while keeping W/E open desert wide)
  boxes.push({ minX: -24, maxX: -4.2, minZ: 45.4, maxZ: 48.2 });
  boxes.push({ minX: 4.2, maxX: 24, minZ: 45.4, maxZ: 48.2 });
  boxes.push({ minX: -24, maxX: 24, minZ: 51.4, maxZ: 54.0 });

  // Marked Trail Cairns & Amber Lanterns guiding the 600m Beggar's Canyon Highway
  const cairnRockMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xd8c6b0,
    vertexColors: true,
  });
  for (let lz = 32; lz >= -516; lz -= 46) {
    const side = Math.abs(Math.round(lz / 46)) % 2 === 0 ? -6.8 : 6.8;
    const trailX = getHighwayCenterX(lz) + side;
    const ly = getJundlandHeight(trailX, lz);
    const lamp = buildOrnateStreetlamp(tex);
    lamp.scale.setScalar(0.9);
    lamp.position.set(trailX, ly, lz);
    group.add(lamp);
    // Natural sandstone cairn rocks piled snugly around every milepost lantern base
    const cairnMinY = Math.min(ly, sampleMinGroundY(trailX, lz, 0.75));
    const cairnBase = new THREE.Mesh(createStratifiedRockGeo(0.75, 0.55, Math.abs(lz) % 11, 1), cairnRockMat);
    cairnBase.position.set(trailX, cairnMinY + 0.02, lz);
    cairnBase.receiveShadow = true;
    group.add(cairnBase);
    circles.push({ x: trailX, z: lz, r: 0.55 });
  }

  // Dramatic Beggar's Canyon Rock Arches spanning major highways & regional passes
  [
    { z: 10, span: 18.0, h: 12.0 },
    { z: -76, span: 19.0, h: 12.5 },
    { z: -198, span: 20.0, h: 13.5 },
    { z: -332, span: 19.0, h: 12.5 },
    { z: -454, span: 18.5, h: 12.0 },
    { x: 185, z: -135, span: 17.5, h: 11.5, yaw: Math.PI * 0.32 },
    { x: -165, z: 110, span: 18.0, h: 11.8, yaw: -Math.PI * 0.25 },
  ].forEach((a) => {
    const cx = a.x ?? getHighwayCenterX(a.z);
    const cYaw = a.yaw ?? 0;
    const cosY = Math.cos(cYaw);
    const sinY = Math.sin(cYaw);
    const lx1 = cx - (a.span * 0.52) * cosY;
    const lz1 = a.z + (a.span * 0.52) * sinY;
    const lx2 = cx + (a.span * 0.52) * cosY;
    const lz2 = a.z - (a.span * 0.52) * sinY;
    const archBaseY = Math.min(getJundlandHeight(cx, a.z), getJundlandHeight(lx1, lz1), getJundlandHeight(lx2, lz2));
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(cx, archBaseY - 0.35, a.z);
    if (a.yaw) arch.rotation.y = a.yaw;
    group.add(arch);
    circles.push({ x: cx - (a.span / 2) * cosY, z: a.z + (a.span / 2) * sinY, r: 2.6 });
    circles.push({ x: cx + (a.span / 2) * cosY, z: a.z - (a.span / 2) * sinY, r: 2.6 });
  });

  // Moisture Vaporators along canyon shelves, homesteads & nomad outposts
  [
    [-16.5, 22],
    [16.8, -18],
    [getHighwayCenterX(-110) - 18, -110],
    [getHighwayCenterX(-280) + 18, -280],
    [getHighwayCenterX(-420) - 16, -420],
    [MOISTURE_FARM_POS.x - 19.5, MOISTURE_FARM_POS.z - 15.5],
    [MOISTURE_FARM_POS.x + 21.5, MOISTURE_FARM_POS.z - 14.5],
    [MOISTURE_FARM_POS.x - 20.5, MOISTURE_FARM_POS.z + 15.0],
    [JUNDLAND_HOMESTEAD_POS.x + 11, JUNDLAND_HOMESTEAD_POS.z - 6],
  ].forEach(([vx, vz]) => {
    const vy = getJundlandHeight(vx, vz);
    const vap = buildVaporator(tex);
    vap.group.position.set(vx, vy, vz);
    group.add(vap.group);
    vaporatorVanes.push(vap.vane);
    circles.push({ x: vx, z: vz, r: 1.35 });
  });

  // Monumental Flanking Mesa Buttes & Canyon Spires across the 1400m desert
  [
    { x: -42, z: 24, sx: 14, sy: 22, sz: 14 },
    { x: 44, z: 18, sx: 15, sy: 24, sz: 14 },
    { x: -48, z: -85, sx: 16, sy: 26, sz: 15 },
    { x: 64, z: -98, sx: 15, sy: 25, sz: 15 },
    { x: -32, z: -205, sx: 16, sy: 28, sz: 16 },
    { x: 48, z: -220, sx: 15, sy: 26, sz: 15 },
    { x: -46, z: -340, sx: 16, sy: 27, sz: 16 },
    { x: 52, z: -360, sx: 16, sy: 28, sz: 16 },
    { x: -44, z: -470, sx: 15, sy: 24, sz: 15 },
    { x: 44, z: -480, sx: 15, sy: 25, sz: 15 },
    // Krayt Hunting Bowl perimeter spires (framing boss arena at (110, -245))
    { x: 110 + 44, z: -245 - 24, sx: 14, sy: 24, sz: 14 },
    { x: 110 + 46, z: -245 + 26, sx: 13, sy: 22, sz: 13 },
    { x: 110 - 44, z: -245 + 24, sx: 13, sy: 21, sz: 13 },
    { x: 110 - 42, z: -245 - 32, sx: 14, sy: 25, sz: 14 },
    // Regional Biome Landmarks framing mesas
    { x: -290, z: 75, sx: 22, sy: 34, sz: 20 },
    { x: -495, z: -275, sx: 24, sy: 38, sz: 24 },
    { x: 265, z: -215, sx: 22, sy: 35, sz: 22 },
    { x: 425, z: -465, sx: 24, sy: 36, sz: 22 },
    { x: 515, z: -40, sx: 24, sy: 38, sz: 24 },
    { x: 355, z: 245, sx: 22, sy: 34, sz: 22 },
    { x: -225, z: 335, sx: 24, sy: 36, sz: 24 },
  ].forEach((m, idx) => {
    const mesa = buildMesaButte(m.sx, m.sy, m.sz, tex);
    const minY = sampleMinGroundY(m.x, m.z, Math.max(m.sx, m.sz) * 1.15);
    mesa.position.set(m.x, minY - 2.0, m.z);
    mesa.rotation.y = (idx * 1.13) % (Math.PI * 2);
    group.add(mesa);
    circles.push({ x: m.x, z: m.z, r: Math.min(m.sx, m.sz) * 0.72 });
  });

  // Sculpted Stratified Boulder Clusters for Tactical Combat Cover (seated cleanly into terrain)
  const boulderMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xe0ceb8,
    vertexColors: true,
  });
  [
    [getHighwayCenterX(18) - 5.2, 18, 1.8],
    [getHighwayCenterX(-26) + 5.8, -26, 2.0],
    [DROID_SHIPMENT_POS.x - 5.0, DROID_SHIPMENT_POS.z + 3.5, 1.9],
    [getHighwayCenterX(-95) - 6.5, -95, 2.1],
    [getHighwayCenterX(-310) + 6.0, -310, 2.2],
    [getHighwayCenterX(-445) - 5.5, -445, 2.0],
    [KRAYT_BOSS_HOME.x - 18, KRAYT_BOSS_HOME.z + 14, 2.4],
    [KRAYT_BOSS_HOME.x + 19, KRAYT_BOSS_HOME.z - 12, 2.5],
    [MOISTURE_FARM_POS.x + 28, MOISTURE_FARM_POS.z + 24, 2.4],
    [KRAYT_BONES_POS.x + 18, KRAYT_BONES_POS.z - 22, 2.3],
    [CARTEL_CHECKPOST_POS.x + 14, CARTEL_CHECKPOST_POS.z - 18, 2.1],
    [REPUBLIC_RELAY_POS.x - 14, REPUBLIC_RELAY_POS.z + 12, 2.0],
  ].forEach(([bx, bz, br], idx) => {
    const by = sampleMinGroundY(bx, bz, br * 0.65);
    const cluster = new THREE.Group();
    cluster.position.set(bx, by, bz);

    // Main stratified sandstone boulder seated deeply (-0.28m) into ground
    const mainRock = new THREE.Mesh(createStratifiedRockGeo(br, 0.85, (idx % 7) + 1, 2), boulderMat);
    mainRock.position.y = br * 0.14;
    mainRock.rotation.y = idx * 0.9;
    mainRock.castShadow = true;
    mainRock.receiveShadow = true;
    cluster.add(mainRock);

    // Secondary companion talus rock seated right alongside on minimum local ground
    const subX = Math.cos(idx * 1.4) * br * 0.88;
    const subZ = Math.sin(idx * 1.4) * br * 0.88;
    const subY = sampleMinGroundY(bx + subX, bz + subZ, br * 0.55) - by;
    const subRock = new THREE.Mesh(createStratifiedRockGeo(br * 0.56, 0.68, (idx % 5) + 4, 1), boulderMat);
    subRock.position.set(subX, subY + br * 0.02, subZ);
    subRock.rotation.y = idx * 1.7;
    subRock.receiveShadow = true;
    cluster.add(subRock);

    const shadow = addGroundContactShadow(cluster, tex.blobShadow, br * 1.32, br * 1.12, 0.5, 0.03);
    orientToSlope(shadow, bx, bz, 0.9);
    group.add(cluster);
    circles.push({ x: bx, z: bz, r: br * 0.92 });
  });

  // North Mos Espa Canyon Gate Archway at (0, -540)
  const northGateY = getJundlandHeight(JUNDLAND_NORTH_GATE_POS.x, JUNDLAND_NORTH_GATE_POS.z);
  const northGate = buildMosEisleyGateArch(tex);
  northGate.position.set(JUNDLAND_NORTH_GATE_POS.x, northGateY, JUNDLAND_NORTH_GATE_POS.z);
  group.add(northGate);
  boxes.push({ minX: -46, maxX: -4.2, minZ: JUNDLAND_NORTH_GATE_POS.z - 1.5, maxZ: JUNDLAND_NORTH_GATE_POS.z + 1.5 });
  boxes.push({ minX: 4.2, maxX: 46, minZ: JUNDLAND_NORTH_GATE_POS.z - 1.5, maxZ: JUNDLAND_NORTH_GATE_POS.z + 1.5 });

  const northSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.95, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
    })
  );
  northSign.position.set(0, northGateY + 4.9, JUNDLAND_NORTH_GATE_POS.z + 1.2);
  group.add(northSign);

  // Smuggler Ambush Camp & Stolen Droid Shipment Crate (purple quest marker)
  const sx = DROID_SHIPMENT_POS.x;
  const sz = DROID_SHIPMENT_POS.z;
  const sy = getJundlandHeight(sx, sz);
  const shipmentBeacon = new THREE.Group();
  shipmentBeacon.position.set(sx, sy, sz);
  group.add(shipmentBeacon);

  const shipCrate = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.55, 1.05, 1.15), 1.55, 1.05, 1.15, TILE_METERS.CARGO),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xd8b4fe,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.42,
      shininess: 38,
    })
  );
  shipCrate.position.y = 0.54;
  shipCrate.castShadow = true;
  shipCrate.receiveShadow = true;
  shipmentBeacon.add(shipCrate);
  addGroundContactShadow(shipmentBeacon, tex.blobShadow, 1.25, 1.0, 0.58, 0.03);

  const shipTrim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.22), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
  shipTrim.position.y = 0.96;
  shipmentBeacon.add(shipTrim);

  const shipPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.42, 4.2, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shipPillar.position.y = 2.6;
  shipmentBeacon.add(shipPillar);

  const shipLight = new THREE.PointLight(0xa855f7, 7, 10, 1.7);
  shipLight.position.set(0, 1.8, 0);
  shipmentBeacon.add(shipLight);

  // ==========================================================================
  // 3. ICONIC TATOOINE LANDMARKS (REDISTRIBUTED BY BIOME REGION)
  // ==========================================================================

  // A. JABBA'S PALACE (Southwest Mesa Citadel at (-465, 335))
  const jabbaAnchorX = JABBA_ANCHOR_POS.x;
  const jabbaAnchorZ = JABBA_ANCHOR_POS.z;
  const jabbaYaw = Math.atan2(JABBA_COURTYARD_POS.x - jabbaAnchorX, JABBA_COURTYARD_POS.z - jabbaAnchorZ);
  const jabbaGroup = new THREE.Group();
  jabbaGroup.position.set(jabbaAnchorX, 9.2, jabbaAnchorZ);
  jabbaGroup.rotation.y = jabbaYaw;

  const palaceStoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xd9cab6,
  });
  const palaceLowerMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xb6a48e,
  });
  const ironGateMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x8d8278,
    specular: 0xb09886,
    shininess: 38,
  });
  const rustedDoorMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0xa87c66,
    specular: 0xc8a48e,
    shininess: 46,
  });
  const bannerCrimsonMat = new THREE.MeshLambertMaterial({
    map: tex.cargoStripe,
    color: 0x991b1b,
  });
  const darkRecessMat = new THREE.MeshBasicMaterial({ color: 0x0b0705 });

  const foundationPlinth = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(54, 11.0, 34), 54, 11.0, 34, TILE_METERS.STONE_WALL),
    palaceLowerMat
  );
  foundationPlinth.position.set(0, -4.5, -5.5);
  foundationPlinth.receiveShadow = true;
  jabbaGroup.add(foundationPlinth);

  const citadelBase = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(46, 14.0, 28), 46, 14.0, 28, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  citadelBase.position.set(0, 7.0, -5.8);
  citadelBase.castShadow = true;
  citadelBase.receiveShadow = true;
  jabbaGroup.add(citadelBase);

  const citadelUpper = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(32, 7.5, 20), 32, 7.5, 20, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  citadelUpper.position.set(-2.0, 17.5, -6.5);
  citadelUpper.castShadow = true;
  jabbaGroup.add(citadelUpper);

  [-18.5, -12.0, 12.0, 18.5].forEach((bx) => {
    const buttress = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.4, 15.2, 5.2), 3.4, 15.2, 5.2, TILE_METERS.STONE_WALL),
      palaceLowerMat
    );
    buttress.position.set(bx, 7.4, 8.6);
    buttress.rotation.x = -0.14;
    buttress.castShadow = true;
    jabbaGroup.add(buttress);
  });

  const throneDome = new THREE.Mesh(
    new THREE.SphereGeometry(14.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    palaceStoneMat
  );
  throneDome.position.set(-2.5, 20.6, -6.5);
  throneDome.castShadow = true;
  jabbaGroup.add(throneDome);

  const domeCollar = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(3.8, 4.4, 2.8, 12), 4.1, 2.8, TILE_METERS.METAL),
    ironGateMat
  );
  domeCollar.position.set(-2.5, 34.8, -6.5);
  jabbaGroup.add(domeCollar);

  const domeMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 7.2, 8), ironGateMat);
  domeMast.position.set(-2.5, 39.2, -6.5);
  jabbaGroup.add(domeMast);

  const westWing = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(15.0, 16.5, 19.0), 15.0, 16.5, 19.0, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  westWing.position.set(-22.0, 8.25, -2.5);
  westWing.castShadow = true;
  jabbaGroup.add(westWing);

  const westDome = new THREE.Mesh(
    new THREE.SphereGeometry(6.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    palaceStoneMat
  );
  westDome.position.set(-22.0, 16.5, -2.5);
  jabbaGroup.add(westDome);

  const watchtower = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(4.2, 5.8, 34.0, 14), 5.0, 34.0, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  watchtower.position.set(19.5, 17.0, -4.5);
  watchtower.castShadow = true;
  jabbaGroup.add(watchtower);

  const watchCollar = new THREE.Mesh(new THREE.CylinderGeometry(4.7, 4.4, 1.6, 14), ironGateMat);
  watchCollar.position.set(19.5, 33.4, -4.5);
  jabbaGroup.add(watchCollar);

  const watchDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    palaceStoneMat
  );
  watchDome.position.set(19.5, 34.0, -4.5);
  jabbaGroup.add(watchDome);

  const palaceSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.48, 10.5, 8), ironGateMat);
  palaceSpire.position.set(19.5, 42.2, -4.5);
  palaceSpire.rotation.z = 0.04;
  jabbaGroup.add(palaceSpire);

  [-5.2, 5.2].forEach((px) => {
    const pier = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.8, 11.4, 6.0), 3.8, 11.4, 6.0, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    pier.position.set(px, 5.7, 9.2);
    pier.castShadow = true;
    pier.receiveShadow = true;
    jabbaGroup.add(pier);

    // Sculpted sandstone corbel cap & warm amber gatehouse sconce on each pier
    const pierCap = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(4.3, 0.85, 6.5), 4.3, 0.85, 6.5, TILE_METERS.STONE_WALL),
      palaceLowerMat
    );
    pierCap.position.set(px, 11.75, 9.2);
    jabbaGroup.add(pierCap);

    const sconceCage = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.45), ironGateMat);
    sconceCage.position.set(px, 4.35, 12.28);
    jabbaGroup.add(sconceCage);
    const sconceGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.16), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    sconceGlow.position.set(px, 4.35, 12.5);
    jabbaGroup.add(sconceGlow);
  });

  const gateLintel = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(14.2, 3.6, 6.2), 14.2, 3.6, 6.2, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  gateLintel.position.set(0, 10.2, 9.2);
  gateLintel.castShadow = true;
  jabbaGroup.add(gateLintel);

  const gateCrown = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(11.6, 1.8, 4.8), 11.6, 1.8, 4.8, TILE_METERS.STONE_WALL),
    palaceLowerMat
  );
  gateCrown.position.set(0, 12.8, 9.0);
  jabbaGroup.add(gateCrown);

  const entryRecessBack = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.6), darkRecessMat);
  entryRecessBack.position.set(0, 4.3, 6.6);
  jabbaGroup.add(entryRecessBack);

  const entryFloor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(7.4, 0.3, 5.8), 7.4, 0.3, 5.8, TILE_METERS.STONE_WALL),
    palaceLowerMat
  );
  entryFloor.position.set(0, -0.09, 9.2);
  entryFloor.receiveShadow = true;
  jabbaGroup.add(entryFloor);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(0, 8.4, 11.4);
  doorPivot.rotation.x = -0.34;
  jabbaGroup.add(doorPivot);

  const blastDoorSlab = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(6.8, 8.2, 0.72), 6.8, 8.2, 0.72, TILE_METERS.METAL),
    rustedDoorMat
  );
  blastDoorSlab.position.set(0, -4.1, 0);
  blastDoorSlab.castShadow = true;
  doorPivot.add(blastDoorSlab);

  [-1.6, -3.6, -5.6, -7.4].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.42, 0.92), ironGateMat);
    rib.position.set(0, ry, 0);
    doorPivot.add(rib);
  });

  [-3.55, 3.55].forEach((sx2) => {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 7.6, 8), ironGateMat);
    piston.position.set(sx2, 4.3, 11.2);
    piston.rotation.x = -0.22;
    jabbaGroup.add(piston);
  });

  const eyeGroup = new THREE.Group();
  eyeGroup.position.set(-2.55, 3.05, 12.1);
  jabbaGroup.add(eyeGroup);
  eyeGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.48), ironGateMat));
  const gateEyeStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.65, 8), ironGateMat);
  gateEyeStalk.rotation.x = Math.PI / 2;
  gateEyeStalk.position.set(0, 0, 0.35);
  eyeGroup.add(gateEyeStalk);
  const gateEye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  gateEye.position.set(0, 0, 0.72);
  eyeGroup.add(gateEye);

  const doorLight = new THREE.PointLight(0xf97316, 11.0, 26, 1.45);
  doorLight.position.set(0, 3.2, 12.4);
  jabbaGroup.add(doorLight);

  const courtyardGroup = new THREE.Group();
  const courtY = getJundlandHeight(JABBA_COURTYARD_POS.x, JABBA_COURTYARD_POS.z);
  courtyardGroup.position.set(JABBA_COURTYARD_POS.x, courtY, JABBA_COURTYARD_POS.z);
  courtyardGroup.rotation.y = jabbaYaw;

  const courtyardPavingMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xd8cbbd,
  });
  const courtDeck = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(24, 1.6, 20), 24, 1.6, 20, TILE_METERS.PAVING),
    courtyardPavingMat
  );
  courtDeck.position.set(0, -0.77, 0);
  courtDeck.receiveShadow = true;
  courtyardGroup.add(courtDeck);

  [-11.4, 11.4].forEach((wx) => {
    const wingWall = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.0, 4.8, 17.5), 2.0, 4.8, 17.5, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    wingWall.position.set(wx, 1.4, -0.5);
    wingWall.castShadow = true;
    wingWall.receiveShadow = true;
    courtyardGroup.add(wingWall);

    // Stepped sandstone battlements along courtyard wing walls
    [-6.6, -2.2, 2.2, 6.6].forEach((mz) => {
      const merlon = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(2.15, 0.95, 2.2), 2.15, 0.95, 2.2, TILE_METERS.STONE_WALL),
        palaceLowerMat
      );
      merlon.position.set(wx, 4.2, mz - 0.5);
      courtyardGroup.add(merlon);
    });

    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 1.6), bannerCrimsonMat);
    banner.position.set(wx + (wx < 0 ? 1.1 : -1.1), 2.4, 2.8);
    courtyardGroup.add(banner);

    const brazierPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 8), palaceLowerMat);
    brazierPlinth.position.set(wx + (wx < 0 ? 1.8 : -1.8), 0.45, -5.2);
    courtyardGroup.add(brazierPlinth);

    const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.34, 0.58, 8), ironGateMat);
    brazierBowl.position.set(wx + (wx < 0 ? 1.8 : -1.8), 1.12, -5.2);
    courtyardGroup.add(brazierBowl);

    const brazierFlame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.85, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    brazierFlame.position.set(wx + (wx < 0 ? 1.8 : -1.8), 1.75, -5.2);
    courtyardGroup.add(brazierFlame);
  });

  const courtWarmLight = new THREE.PointLight(0xf59e0b, 8.8, 28, 1.45);
  courtWarmLight.position.set(0, 4.6, -1.5);
  courtyardGroup.add(courtWarmLight);

  const wardenActor = buildCitizenNPC(tex, 'merchant_sand');
  const wyLocal = getJundlandHeight(JABBA_WARDEN_POS.x, JABBA_WARDEN_POS.z);
  wardenActor.group.position.set(JABBA_WARDEN_POS.x, wyLocal, JABBA_WARDEN_POS.z);
  wardenActor.group.rotation.y = Math.PI * 0.78;
  group.add(wardenActor.group);

  [
    { x: JABBA_COURTYARD_POS.x - 8.1, z: JABBA_COURTYARD_POS.z + 3.7, yaw: jabbaYaw },
    { x: JABBA_COURTYARD_POS.x - 1.7, z: JABBA_COURTYARD_POS.z + 8.6, yaw: jabbaYaw },
  ].forEach((gd) => {
    const guardRig = buildRaiderModel(tex, true);
    guardRig.group.scale.set(1.18, 0.96, 1.2);
    guardRig.group.position.set(gd.x, getJundlandHeight(gd.x, gd.z), gd.z);
    guardRig.group.rotation.y = gd.yaw;
    group.add(guardRig.group);
    circles.push({ x: gd.x, z: gd.z, r: 0.95 });
  });

  group.add(courtyardGroup);
  group.add(jabbaGroup);
  circles.push({ x: jabbaAnchorX, z: jabbaAnchorZ, r: 7.4 });
  circles.push({ x: jabbaAnchorX - 9.5, z: jabbaAnchorZ - 7.5, r: 7.2 });
  circles.push({ x: jabbaAnchorX + 9.5, z: jabbaAnchorZ + 7.5, r: 7.2 });
  circles.push({ x: JABBA_WARDEN_POS.x, z: JABBA_WARDEN_POS.z, r: 0.85 });

  const jabbaDoorRig: JabbaBlastDoorRig = {
    doorPivot,
    eyeGroup,
    doorLight,
    portalPos: { ...JABBA_PALACE_DOOR_POS },
  };

  // B. MASSIVE PARKED JAWA SANDCRAWLER (Western Dune Sea at (-360, 40))
  const crawlerGroup = new THREE.Group();
  const crawlerY = getJundlandHeight(SANDCRAWLER_POS.x, SANDCRAWLER_POS.z);
  crawlerGroup.position.set(SANDCRAWLER_POS.x, crawlerY, SANDCRAWLER_POS.z);
  crawlerGroup.rotation.y = Math.PI * 0.05;

  const rustHullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xc87d56,
    shininess: 24,
  });
  const treadMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x747a84,
    shininess: 32,
  });

  const sandcrawlerHullGroup = new THREE.Group();
  crawlerGroup.add(sandcrawlerHullGroup);

  const hullMain = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(9.2, 8.5, 22.0), 9.2, 8.5, 22.0, TILE_METERS.METAL), rustHullMat);
  hullMain.position.y = 7.0;
  hullMain.castShadow = true;
  sandcrawlerHullGroup.add(hullMain);

  // Side armored hull ribs & roof intake deck housings for richer Sandcrawler silhouette
  [-6.5, 0, 6.5].forEach((rz) => {
    const ribBand = new THREE.Mesh(new THREE.BoxGeometry(9.65, 8.2, 1.1), treadMat);
    ribBand.position.set(0, 7.0, rz);
    sandcrawlerHullGroup.add(ribBand);
  });
  [-2.6, 4.2].forEach((rz) => {
    const roofVent = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 3.6), treadMat);
    roofVent.position.set(0, 11.65, rz);
    sandcrawlerHullGroup.add(roofVent);
  });

  const prow = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(8.8, 6.8, 7.5), 8.8, 6.8, 7.5, TILE_METERS.METAL), rustHullMat);
  prow.position.set(0, 6.2, -13.5);
  prow.rotation.x = -Math.PI * 0.08;
  prow.castShadow = true;
  sandcrawlerHullGroup.add(prow);

  const eyeSlitGeo = new THREE.BoxGeometry(2.4, 0.42, 0.25);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  [-1.8, 1.8].forEach((ex) => {
    const eye = new THREE.Mesh(eyeSlitGeo, eyeMat);
    eye.position.set(ex, 8.6, -17.2);
    sandcrawlerHullGroup.add(eye);
  });
  const eyeLight = new THREE.PointLight(0xfacc15, 6.0, 15, 1.8);
  eyeLight.position.set(0, 8.6, -18.0);
  crawlerGroup.add(eyeLight);

  const crYaw = Math.PI * 0.05;
  const crCos = Math.cos(crYaw);
  const crSin = Math.sin(crYaw);
  const crawlerLocalGroundY = (lx: number, lz: number): number =>
    getJundlandHeight(
      SANDCRAWLER_POS.x + lx * crCos + lz * crSin,
      SANDCRAWLER_POS.z - lx * crSin + lz * crCos
    ) - crawlerY;

  [-4.8, 4.8].forEach((tx) => {
    [-6.5, 6.5].forEach((tz) => {
      const podY = crawlerLocalGroundY(tx, tz);
      const treadPod = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.7, 7.2), treadMat);
      treadPod.position.set(tx, Math.min(0, podY) + 1.05, tz);
      treadPod.castShadow = true;
      sandcrawlerHullGroup.add(treadPod);
    });
  });

  const rampTipY = crawlerLocalGroundY(0, -21.2);
  const ramp = new THREE.Mesh(applyWorldBoxUVs(new THREE.BoxGeometry(4.8, 0.28, 8.8), 4.8, 0.28, 8.8, TILE_METERS.METAL), treadMat);
  ramp.position.set(0, 1.15 + rampTipY * 0.45, -17.8);
  ramp.rotation.x = Math.PI * 0.16;
  ramp.receiveShadow = true;
  sandcrawlerHullGroup.add(ramp);

  const termGroundY = crawlerLocalGroundY(2.8, -21.8);
  const jawaTerminal = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 0.7), ironGateMat);
  jawaTerminal.position.set(2.8, termGroundY + 0.42, -21.8);
  crawlerGroup.add(jawaTerminal);

  const jawaScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), new THREE.MeshBasicMaterial({ map: tex.aurebeshSignAmber }));
  jawaScreen.position.set(2.8, termGroundY + 0.9, -21.44);
  crawlerGroup.add(jawaScreen);

  const jawaGroundY = crawlerLocalGroundY(1.5, -21.8);
  const jawaNpc = buildCitizenNPC(tex, 'merchant_sand');
  jawaNpc.group.position.set(1.5, jawaGroundY, -21.8);
  jawaNpc.group.scale.setScalar(0.72);
  crawlerGroup.add(jawaNpc.group);

  const jawaEyes = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeMat);
  jawaEyes.position.set(1.44, jawaGroundY + 1.05, -21.6);
  crawlerGroup.add(jawaEyes);

  group.add(crawlerGroup);
  boxes.push({
    minX: SANDCRAWLER_POS.x - 6,
    maxX: SANDCRAWLER_POS.x + 6,
    minZ: SANDCRAWLER_POS.z - 12,
    maxZ: SANDCRAWLER_POS.z + 12,
  });
  circles.push({ x: SANDCRAWLER_POS.x, z: SANDCRAWLER_POS.z - 21.5, r: 4.0 });

  const jawaShopTrigger = {
    x: SANDCRAWLER_POS.x - 0.5,
    y: getJundlandHeight(SANDCRAWLER_POS.x - 0.5, SANDCRAWLER_POS.z - 22.0),
    z: SANDCRAWLER_POS.z - 22.0,
    radius: 5.5,
  };

  // C. LARS SUNKEN MOISTURE FARM (Movie-Accurate Sunken Courtyard + Surface Entry Igloo Dome at (-220, -130))
  const farmGroup = new THREE.Group();
  const farmCenterY = getJundlandHeight(MOISTURE_FARM_POS.x, MOISTURE_FARM_POS.z);
  farmGroup.position.set(MOISTURE_FARM_POS.x, farmCenterY, MOISTURE_FARM_POS.z);

  const adobeMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xf7efe1,
  });
  const adobeTrimMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xdecbb2,
  });
  const tatooineDoorMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x4b657e,
    specular: 0x8ea4b8,
    shininess: 38,
  });
  const rustPipeMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x8c4d32,
    shininess: 24,
  });
  const courtyardFloorMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xe3d2bc,
  });
  const shadeClothMat = new THREE.MeshLambertMaterial({
    map: tex.cargoStripe,
    color: 0xc28550,
    side: THREE.DoubleSide,
  });
  const ledCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // 1. Sunken Circular Flagstone Courtyard Floor (y = +0.06m flush above 0.0m crater floor)
  const courtFloorSlab = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(10.85, 10.85, 0.24, 32), 10.85, 0.24, TILE_METERS.PAVING),
    courtyardFloorMat
  );
  courtFloorSlab.position.y = -0.06;
  courtFloorSlab.receiveShadow = true;
  farmGroup.add(courtFloorSlab);

  // Stairwell gateway centered toward (+5.2, +9.2) facing the surface Entry Igloo Dome & approach road
  const stairTheta = 0.514;
  const stairHalfGap = 0.22;
  const wallStartTheta = stairTheta + stairHalfGap;
  const wallArcLen = Math.PI * 2 - stairHalfGap * 2;
  const rimH = 4.24;

  // 2. Watertight Cream-Ochre Retaining Pit Wall + Parapet Curb + Wide Rim Apron + Outer Skirt (leaves stairwell notch open!)
  const pitProfile = [
    new THREE.Vector2(17.65, 3.35), // outer skirt buried in +4.2m rim terrain
    new THREE.Vector2(17.15, 4.18), // outer edge of flat rim deck
    new THREE.Vector2(11.28, 4.28), // inner edge of flat rim deck
    new THREE.Vector2(11.28, rimH + 0.72), // outer top of parapet curb
    new THREE.Vector2(10.6, rimH + 0.72), // inner top of parapet curb
    new THREE.Vector2(10.6, -0.15), // bottom of courtyard retaining wall
  ];
  const pitStructureGeo = new THREE.LatheGeometry(pitProfile, 32, wallStartTheta, wallArcLen);
  const pitUv = pitStructureGeo.attributes.uv;
  if (pitUv) {
    for (let i = 0; i < pitUv.count; i++) {
      pitUv.setXY(i, pitUv.getX(i) * 18.0, pitUv.getY(i) * 3.2);
    }
    pitUv.needsUpdate = true;
  }
  pitStructureGeo.computeVertexNormals();
  const pitWall = new THREE.Mesh(pitStructureGeo, adobeMat);
  pitWall.castShadow = true;
  pitWall.receiveShadow = true;
  farmGroup.add(pitWall);

  // Subtle decorative terracotta/ochre cornice band hugging the outer parapet edge
  const outerCurbRing = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(11.34, rimH + 0.44),
        new THREE.Vector2(11.34, rimH + 0.745),
        new THREE.Vector2(10.56, rimH + 0.745),
      ],
      32,
      wallStartTheta,
      wallArcLen
    ),
    adobeTrimMat
  );
  farmGroup.add(outerCurbRing);

  // 3. Recessed Arched Courtyard Alcoves with Iconic Tatooine Slate-Blue Bulkhead Doors
  [-0.75, -2.05, -3.35, -4.65].forEach((alcTheta, aIdx) => {
    const alcoveGroup = new THREE.Group();
    const ax = Math.sin(alcTheta) * 10.35;
    const az = Math.cos(alcTheta) * 10.35;
    alcoveGroup.position.set(ax, 0.06, az);
    alcoveGroup.rotation.y = alcTheta + Math.PI; // face inward toward courtyard center

    // Arched plaster surround frame
    [-1.45, 1.45].forEach((px) => {
      const jamb = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(0.65, 2.7, 1.15), 0.65, 2.7, 1.15, TILE_METERS.STONE_WALL),
        adobeMat
      );
      jamb.position.set(px, 1.35, 0.25);
      alcoveGroup.add(jamb);
    });
    const archCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 1.15, 12, 1, false, 0, Math.PI),
      adobeMat
    );
    archCrown.rotation.z = Math.PI / 2;
    archCrown.rotation.y = Math.PI / 2;
    archCrown.position.set(0, 2.68, 0.25);
    alcoveGroup.add(archCrown);

    // Classic Episode IV slate-blue recessed bulkhead door (alcove 1 is warm glowing kitchen bay)
    const isKitchenBay = aIdx === 1;
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.65, 0.24),
      isKitchenBay ? new THREE.MeshLambertMaterial({ map: tex.stoneWallArcade, color: 0x3b3026 }) : tatooineDoorMat
    );
    doorMesh.position.set(0, 1.34, -0.05);
    alcoveGroup.add(doorMesh);

    if (isKitchenBay) {
      const warmWindow = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.9, 0.12), warmGlowMat);
      warmWindow.position.set(0, 1.25, 0.06);
      alcoveGroup.add(warmWindow);
    } else {
      const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.08), ledCyanMat);
      keypad.position.set(0.85, 1.25, 0.09);
      alcoveGroup.add(keypad);
    }

    // Overhead moisture vent pipe running along courtyard wall
    const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.4, 8), rustPipeMat);
    headerPipe.rotation.z = Math.PI / 2;
    headerPipe.position.set(0, 3.85, 0.35);
    alcoveGroup.add(headerPipe);

    farmGroup.add(alcoveGroup);
  });

  // Courtyard Dining Bench, Stone Stools & Moisture Tanks
  {
    const benchX = -6.2;
    const benchZ = -4.2;
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 0.82, 8), adobeTrimMat);
    table.position.set(benchX, 0.44, benchZ);
    farmGroup.add(table);
    [-1.45, 1.45].forEach((ox) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.52, 8), adobeMat);
      stool.position.set(benchX + ox, 0.29, benchZ + 0.4);
      farmGroup.add(stool);
    });
    // Moisture drums & crates stacked against wall
    [
      { x: 6.4, z: -5.8, h: 1.45 },
      { x: 7.4, z: -4.6, h: 1.15 },
    ].forEach((dk) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.5, dk.h, 10), rustPipeMat);
      drum.position.set(dk.x, 0.06 + dk.h * 0.5, dk.z);
      farmGroup.add(drum);
    });
  }

  // Woven Desert Shade Sail draped across southwest corner of the pit
  const shadeSail = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.4), shadeClothMat);
  shadeSail.position.set(-5.6, 3.85, -4.8);
  shadeSail.rotation.x = Math.PI * 0.5 - 0.14;
  shadeSail.rotation.z = 0.55;
  farmGroup.add(shadeSail);

  // 4. Walkable Sunken Staircase & Gateway Ramp (theta = 0.514, r = 10.2m..16.5m)
  {
    const stairGroup = new THREE.Group();
    stairGroup.rotation.y = stairTheta;
    // Left & right adobe stair retaining wing walls
    [-2.45, 2.45].forEach((sx) => {
      const wingWall = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(0.75, 4.6, 6.8), 0.75, 4.6, 6.8, TILE_METERS.STONE_WALL),
        adobeMat
      );
      wingWall.position.set(sx, 2.35, 13.4);
      wingWall.castShadow = true;
      stairGroup.add(wingWall);

      const postGlow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), warmGlowMat);
      postGlow.position.set(sx, 4.82, 16.4);
      stairGroup.add(postGlow);
    });
    // 12 stepped sandstone stair treads matching smooth crater descent
    const stepCount = 12;
    for (let s = 0; s < stepCount; s++) {
      const t = s / (stepCount - 1); // 0 bottom (r=10.3) -> 1 top (r=16.4)
      const stepR = 10.3 + t * 6.1;
      const stepY = THREE.MathUtils.smoothstep(stepR, 11.4, 16.5) * 4.2;
      const tread = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(4.3, 0.42, 0.68), 4.3, 0.42, 0.68, TILE_METERS.STONE_WALL),
        adobeTrimMat
      );
      tread.position.set(0, Math.max(0.06, stepY) - 0.14, stepR);
      tread.receiveShadow = true;
      stairGroup.add(tread);
    }
    farmGroup.add(stairGroup);
  }

  // 5. Central Courtyard Hydro-Condenser Hub (r = 1.8m)
  const hubPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.55, 8), adobeTrimMat);
  hubPlinth.position.set(0, 0.28, 0);
  hubPlinth.receiveShadow = true;
  farmGroup.add(hubPlinth);
  const hubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 1.85, 10), ironGateMat);
  hubBody.position.set(0, 1.4, 0);
  hubBody.castShadow = true;
  farmGroup.add(hubBody);
  const hubDome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), rustPipeMat);
  hubDome.position.set(0, 2.3, 0);
  farmGroup.add(hubDome);
  const hubLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), ledCyanMat);
  hubLed.position.set(0, 1.45, 1.16);
  farmGroup.add(hubLed);

  const courtLight = new THREE.PointLight(0xf59e0b, 7.5, 22, 1.5);
  courtLight.position.set(0, 3.6, 0);
  farmGroup.add(courtLight);

  // 6. Iconic Surface Entry Igloo Dome on Flat +4.2m Rim Terrace (+19.5, +4.2, +11.5)
  {
    const entryDomeGroup = new THREE.Group();
    const domeBaseY = getJundlandHeight(MOISTURE_FARM_POS.x + 19.5, MOISTURE_FARM_POS.z + 11.5) - farmCenterY;
    entryDomeGroup.position.set(19.5, domeBaseY, 11.5);
    entryDomeGroup.rotation.y = -Math.PI * 0.28;

    const domePlinth = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(4.45, 4.85, 1.7, 18), 4.65, 1.7, TILE_METERS.STONE_WALL),
      adobeMat
    );
    domePlinth.position.y = 0.25;
    domePlinth.castShadow = true;
    domePlinth.receiveShadow = true;
    entryDomeGroup.add(domePlinth);

    const iglooDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.42, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      adobeMat
    );
    iglooDome.position.y = 1.05;
    iglooDome.castShadow = true;
    iglooDome.receiveShadow = true;
    entryDomeGroup.add(iglooDome);

    const domeCornice = new THREE.Mesh(new THREE.TorusGeometry(4.48, 0.16, 6, 22), adobeTrimMat);
    domeCornice.rotation.x = Math.PI / 2;
    domeCornice.position.y = 1.08;
    entryDomeGroup.add(domeCornice);

    // Barrel-vaulted arched tunnel portico facing outward (+Z)
    const porticoBody = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.75, 2.25, 2.8), 2.75, 2.25, 2.8, TILE_METERS.STONE_WALL),
      adobeMat
    );
    porticoBody.position.set(0, 1.08, 4.4);
    porticoBody.castShadow = true;
    entryDomeGroup.add(porticoBody);

    const porticoVault = new THREE.Mesh(
      new THREE.CylinderGeometry(1.375, 1.375, 2.8, 12, 1, false, 0, Math.PI),
      adobeMat
    );
    porticoVault.rotation.z = Math.PI / 2;
    porticoVault.rotation.y = Math.PI / 2;
    porticoVault.position.set(0, 2.18, 4.4);
    porticoVault.castShadow = true;
    entryDomeGroup.add(porticoVault);

    const domeDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.2, 0.24), tatooineDoorMat);
    domeDoor.position.set(0, 1.12, 5.76);
    entryDomeGroup.add(domeDoor);
    const domeDoorKeypad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.12), ledCyanMat);
    domeDoorKeypad.position.set(1.06, 1.25, 5.82);
    entryDomeGroup.add(domeDoorKeypad);

    // Twin warm amber sconces flanking the dome portal
    [-1.55, 1.55].forEach((sx) => {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.2), warmGlowMat);
      sconce.position.set(sx, 1.95, 5.75);
      entryDomeGroup.add(sconce);
    });

    // Rooftop atmospheric condenser vent cowl & sensor antenna mast
    const roofVent = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 1.25, 10), ironGateMat);
    roofVent.position.set(-1.1, 5.25, -0.7);
    entryDomeGroup.add(roofVent);
    const roofMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 2.8, 6), ironGateMat);
    roofMast.position.set(1.1, 6.1, -0.5);
    entryDomeGroup.add(roofMast);

    // Surface moisture storage cistern & connecting pipeline toward pit rim
    const cisTank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 1.9, 10), rustPipeMat);
    cisTank.position.set(-5.2, 0.9, 1.4);
    entryDomeGroup.add(cisTank);
    const pipeRun = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 7.6, 8), rustPipeMat);
    pipeRun.rotation.z = Math.PI / 2;
    pipeRun.position.set(-5.8, 0.25, -1.6);
    entryDomeGroup.add(pipeRun);

    farmGroup.add(entryDomeGroup);
  }

  group.add(farmGroup);
  // Colliders: central condenser hub, Entry Igloo Dome, and parapet arc segments (leaving stairwell open!)
  circles.push({ x: MOISTURE_FARM_POS.x, z: MOISTURE_FARM_POS.z, r: 2.0 });
  circles.push({ x: MOISTURE_FARM_POS.x + 19.5, z: MOISTURE_FARM_POS.z + 11.5, r: 4.8 });
  for (let pIdx = 0; pIdx < 9; pIdx++) {
    const pAngle = wallStartTheta + 0.34 + (pIdx / 8) * (wallArcLen - 0.68);
    circles.push({
      x: MOISTURE_FARM_POS.x + Math.sin(pAngle) * 11.2,
      z: MOISTURE_FARM_POS.z + Math.cos(pAngle) * 11.2,
      r: 1.9,
    });
  }

  // D. GIANT KRAYT DRAGON SKELETON HIGHWAY (East Jundland Needles at (310, -90))
  const boneGroup = new THREE.Group();
  const boneYaw = Math.PI * 0.12;
  const boneCos = Math.cos(boneYaw);
  const boneSin = Math.sin(boneYaw);
  const boneY = getJundlandHeight(KRAYT_BONES_POS.x, KRAYT_BONES_POS.z);
  boneGroup.position.set(KRAYT_BONES_POS.x, boneY, KRAYT_BONES_POS.z);
  boneGroup.rotation.y = boneYaw;

  const toBoneWorld = (lx: number, lz: number): [number, number] => [
    KRAYT_BONES_POS.x + lx * boneCos + lz * boneSin,
    KRAYT_BONES_POS.z - lx * boneSin + lz * boneCos,
  ];

  const boneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xfef3c7,
  });

  for (let r = 0; r < 8; r++) {
    const ribZ = (r - 3.5) * 4.2;
    const ribWidth = 7.4 + Math.sin((r / 7) * Math.PI) * 2.4;
    const ribHeight = 6.8 + Math.sin((r / 7) * Math.PI) * 1.9;

    [-1, 1].forEach((side) => {
      const baseLx = side * (ribWidth * 0.52);
      const [wx, wz] = toBoneWorld(baseLx, ribZ);
      const rootLocalY = getJundlandHeight(wx, wz) - boneY;
      // Curved leviathan rib arch plunging -0.85m into desert soil so roots never float
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(baseLx * 1.04, rootLocalY - 0.85, ribZ),
        new THREE.Vector3(baseLx * 0.96, rootLocalY + ribHeight * 0.48, ribZ),
        new THREE.Vector3(side * (ribWidth * 0.24), rootLocalY + ribHeight * 0.92, ribZ),
      ]);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 8, 0.36, 7, false), boneMat);
      rib.castShadow = true;
      rib.receiveShadow = true;
      boneGroup.add(rib);
    });

    // Half-buried spine vertebra row connecting rib pairs along the gulch bed
    const [vxW, vzW] = toBoneWorld(0, ribZ);
    const vertLocalY = getJundlandHeight(vxW, vzW) - boneY;
    const vertebra = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 1.35, 7), boneMat);
    vertebra.position.set(0, vertLocalY + 0.15, ribZ);
    vertebra.rotation.x = Math.PI * 0.46;
    boneGroup.add(vertebra);
  }

  const [skWx, skWz] = toBoneWorld(0, 17.5);
  const skullLocalY = getJundlandHeight(skWx, skWz) - boneY;
  const skullMesh = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.5, 6), boneMat);
  skullMesh.position.set(0, skullLocalY + 1.15, 17.5);
  skullMesh.rotation.x = Math.PI * 0.56;
  skullMesh.castShadow = true;
  boneGroup.add(skullMesh);

  [-1.6, 1.6].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 4.2, 6), boneMat);
    horn.position.set(hx, skullLocalY + 2.65, 17.0);
    horn.rotation.z = (hx > 0 ? 1 : -1) * 0.65;
    horn.rotation.x = -0.35;
    boneGroup.add(horn);
  });

  group.add(boneGroup);
  circles.push({ x: skWx, z: skWz, r: 3.2 });
  const [tailWx, tailWz] = toBoneWorld(0, -17);
  circles.push({ x: tailWx, z: tailWz, r: 3.2 });

  // E. BEN KENOBI'S SECLUDED CLIFFSIDE HUT (Northeast Highland Escarpment at (360, -410))
  const kenobiGroup = new THREE.Group();
  const kenobiYaw = Math.PI * 0.85;
  const kenCos = Math.cos(kenobiYaw);
  const kenSin = Math.sin(kenobiYaw);
  const kenobiY = getJundlandHeight(KENOBI_HUT_POS.x, KENOBI_HUT_POS.z);
  kenobiGroup.position.set(KENOBI_HUT_POS.x, kenobiY, KENOBI_HUT_POS.z);
  kenobiGroup.rotation.y = kenobiYaw;

  // Sun-bleached adobe base collar & hemispherical dome
  const hutPlinth = new THREE.Mesh(
    applyWorldCylinderUVs(new THREE.CylinderGeometry(3.85, 4.2, 1.35, 16), 4.0, 1.35, TILE_METERS.STONE_WALL),
    adobeMat
  );
  hutPlinth.position.y = -0.05;
  hutPlinth.castShadow = true;
  hutPlinth.receiveShadow = true;
  kenobiGroup.add(hutPlinth);

  const kenobiHut = new THREE.Mesh(new THREE.SphereGeometry(3.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), adobeMat);
  kenobiHut.position.y = 0.6;
  kenobiHut.castShadow = true;
  kenobiHut.receiveShadow = true;
  kenobiGroup.add(kenobiHut);

  const hutCornice = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.14, 6, 20), adobeTrimMat);
  hutCornice.rotation.x = Math.PI / 2;
  hutCornice.position.y = 0.62;
  kenobiGroup.add(hutCornice);

  // Barrel-vaulted adobe entryway + woven cloth doorway curtain
  const hutDoor = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.9, 1.9, 2.0), 1.9, 1.9, 2.0, TILE_METERS.STONE_WALL),
    adobeMat
  );
  hutDoor.position.set(0, 0.9, 3.6);
  hutDoor.castShadow = true;
  kenobiGroup.add(hutDoor);

  const hutArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 2.0, 10, 1, false, 0, Math.PI),
    adobeMat
  );
  hutArch.rotation.z = Math.PI / 2;
  hutArch.rotation.y = Math.PI / 2;
  hutArch.position.set(0, 1.85, 3.6);
  kenobiGroup.add(hutArch);

  const hutDoorRecess = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.95, 0.16), darkRecessMat);
  hutDoorRecess.position.set(0, 0.95, 4.54);
  kenobiGroup.add(hutDoorRecess);

  const hutCurtain = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.75), shadeClothMat);
  hutCurtain.position.set(0, 1.0, 4.63);
  kenobiGroup.add(hutCurtain);

  // Rooftop moisture cowl, sensor rod & twin clay amphorae beside porch
  const hutRoofVent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.9, 8), ironGateMat);
  hutRoofVent.position.set(-0.95, 4.2, -0.4);
  kenobiGroup.add(hutRoofVent);
  const hutMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.1, 6), ironGateMat);
  hutMast.position.set(1.05, 4.85, -0.6);
  kenobiGroup.add(hutMast);

  [-1.35, 1.35].forEach((ax) => {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 8), adobeTrimMat);
    jar.position.set(ax, 0.36, 4.35);
    kenobiGroup.add(jar);
  });

  const vapWx = KENOBI_HUT_POS.x + (-4.9) * kenCos + 1.2 * kenSin;
  const vapWz = KENOBI_HUT_POS.z - (-4.9) * kenSin + 1.2 * kenCos;
  const hutVap = buildVaporator(tex);
  hutVap.group.position.set(-4.9, getJundlandHeight(vapWx, vapWz) - kenobiY, 1.2);
  kenobiGroup.add(hutVap.group);
  vaporatorVanes.push(hutVap.vane);

  const benchWx = KENOBI_HUT_POS.x + 4.1 * kenCos + 2.5 * kenSin;
  const benchWz = KENOBI_HUT_POS.z - 4.1 * kenSin + 2.5 * kenCos;
  const stoneBench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.68), adobeTrimMat);
  stoneBench.position.set(4.1, getJundlandHeight(benchWx, benchWz) - kenobiY + 0.12, 2.5);
  kenobiGroup.add(stoneBench);

  const hutLight = new THREE.PointLight(0xf59e0b, 5.2, 12, 1.5);
  hutLight.position.set(0, 2.0, 5.2);
  kenobiGroup.add(hutLight);

  group.add(kenobiGroup);
  circles.push({ x: KENOBI_HUT_POS.x, z: KENOBI_HUT_POS.z, r: 4.8 });

  // F. CRASHED FREIGHTER / ESCAPE POD WRECK (Northeast Wreckage Trench at (460, -280))
  const wreckGroup = new THREE.Group();
  const wreckYaw = Math.PI * 0.35;
  const wCos = Math.cos(wreckYaw);
  const wSin = Math.sin(wreckYaw);
  const wreckY = getJundlandHeight(CRASHED_POD_POS.x, CRASHED_POD_POS.z);
  wreckGroup.position.set(CRASHED_POD_POS.x, wreckY, CRASHED_POD_POS.z);
  wreckGroup.rotation.y = wreckYaw;

  const podMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xb0bac4,
    shininess: 48,
  });

  // Lower hull nose buried smoothly into the impact trench
  const podCylinder = new THREE.Mesh(applyWorldCylinderUVs(new THREE.CylinderGeometry(1.6, 1.8, 5.2, 12), 1.7, 5.2, TILE_METERS.METAL), podMat);
  podCylinder.position.set(0, 0.88, 0);
  podCylinder.rotation.x = Math.PI * 0.37;
  podCylinder.castShadow = true;
  podCylinder.receiveShadow = true;
  wreckGroup.add(podCylinder);

  // Impact trench displaced rocks seated around nose
  for (const [rx, rz, rr, rs] of [[-1.6, -1.5, 0.9, 1], [1.7, -1.2, 0.85, 3], [0.2, -2.5, 1.05, 5]] as [number, number, number, number][]) {
    const wx = CRASHED_POD_POS.x + rx * wCos + rz * wSin;
    const wz = CRASHED_POD_POS.z - rx * wSin + rz * wCos;
    const bermMinY = sampleMinGroundY(wx, wz, rr * 0.85);
    const bermRock = new THREE.Mesh(createStratifiedRockGeo(rr, 0.55, rs, 1), boulderMat);
    bermRock.position.set(rx, bermMinY - wreckY + 0.02, rz);
    wreckGroup.add(bermRock);
  }

  const hatchWx = CRASHED_POD_POS.x + 2.4 * wCos + 1.8 * wSin;
  const hatchWz = CRASHED_POD_POS.z - 2.4 * wSin + 1.8 * wCos;
  const hatch = new THREE.Mesh(new THREE.CircleGeometry(0.9, 10), ironGateMat);
  hatch.position.set(2.4, getJundlandHeight(hatchWx, hatchWz) - wreckY + 0.05, 1.8);
  hatch.rotation.x = -Math.PI / 2;
  wreckGroup.add(hatch);

  const podBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  podBeacon.position.set(0, 2.6, -1.8);
  wreckGroup.add(podBeacon);

  const podBeaconLight = new THREE.PointLight(0xef4444, 4.0, 12, 1.8);
  podBeaconLight.position.set(0, 2.7, -1.8);
  wreckGroup.add(podBeaconLight);

  group.add(wreckGroup);
  circles.push({ x: CRASHED_POD_POS.x, z: CRASHED_POD_POS.z, r: 3.5 });

  // G. GREAT PIT OF CARKOON — TERRAIN-CONFORMING LIVING SARLACC CRATER & STRONGBOX ((-460, -390))
  const pitGroup = new THREE.Group();
  const pitY = getJundlandHeight(CARKOON_PIT_POS.x, CARKOON_PIT_POS.z);
  pitGroup.position.set(CARKOON_PIT_POS.x, pitY, CARKOON_PIT_POS.z);

  const mawMat = new THREE.MeshLambertMaterial({ color: 0x451a03, side: THREE.DoubleSide });
  const fleshMat = new THREE.MeshPhongMaterial({ color: 0x6b2714, shininess: 32 });
  const beakMat = new THREE.MeshPhongMaterial({ color: 0x1c1917, shininess: 65 });

  // Conform every ring vertex of the crater funnel strictly to actual desert surface so ZERO rim floats!
  const funnelGeo = new THREE.CylinderGeometry(10.2, 2.1, 4.6, 24, 6, true);
  const fPos = funnelGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fyNorm = (fPos.getY(i) + 2.3) / 4.6; // 0 inner throat .. 1 outer rim
    const fz = fPos.getZ(i);
    const groundY = getJundlandHeight(CARKOON_PIT_POS.x + fx, CARKOON_PIT_POS.z + fz) - pitY;
    // Outer ring seats -0.18m inside crater rim soil; inner throat drops smoothly to pit maw floor
    const yConform = THREE.MathUtils.lerp(0.15, groundY - 0.14, THREE.MathUtils.smoothstep(fyNorm, 0.08, 1.0));
    fPos.setXYZ(i, fx, yConform, fz);
  }
  fPos.needsUpdate = true;
  funnelGeo.computeVertexNormals();
  const funnel = new THREE.Mesh(funnelGeo, mawMat);
  pitGroup.add(funnel);

  const throatCore = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.4, 1.8, 12), fleshMat);
  throatCore.position.y = 0.55;
  pitGroup.add(throatCore);

  const sarlaccBeaks: THREE.Mesh[] = [];
  for (let b = 0; b < 6; b++) {
    const bAngle = (b * Math.PI) / 3;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.5, 5), beakMat);
    beak.position.set(Math.cos(bAngle) * 1.75, 0.75, Math.sin(bAngle) * 1.75);
    beak.rotation.z = Math.cos(bAngle) * 0.42;
    beak.rotation.x = Math.sin(bAngle) * 0.42;
    pitGroup.add(beak);
    sarlaccBeaks.push(beak);
  }

  const sarlaccTentacles: SarlaccTentacle[] = [];
  for (let t = 0; t < 8; t++) {
    const angle = (t / 8) * Math.PI * 2;
    const base = new THREE.Group();
    base.position.set(Math.cos(angle) * 2.5, 0.65, Math.sin(angle) * 2.5);
    base.rotation.y = -angle;

    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.6, 6), fleshMat);
    seg1.position.y = 1.3;
    seg1.castShadow = true;
    base.add(seg1);

    const mid = new THREE.Group();
    mid.position.y = 2.5;
    base.add(mid);

    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6), fleshMat);
    seg2.position.y = 1.1;
    mid.add(seg2);

    const tip = new THREE.Group();
    tip.position.y = 2.15;
    mid.add(tip);

    const seg3 = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.6, 5), beakMat);
    seg3.position.y = 0.8;
    tip.add(seg3);

    pitGroup.add(base);
    sarlaccTentacles.push({ base, mid, tip, baseYaw: -angle, phase: t * 0.82 });
  }

  const mawLight = new THREE.PointLight(0xea580c, 5.5, 16, 1.6);
  mawLight.position.set(0, 2.0, 0);
  pitGroup.add(mawLight);

  // Crater-rim marker cairns anchored cleanly onto actual crater ejecta rim
  const cairnGroundY = sampleMinGroundY(CARKOON_PIT_POS.x, CARKOON_PIT_POS.z + 11.4, 0.95) - pitY;
  const cairn = new THREE.Mesh(createStratifiedRockGeo(0.95, 1.15, 2, 1), boulderMat);
  cairn.position.set(0, cairnGroundY + 0.14, 11.4);
  pitGroup.add(cairn);

  group.add(pitGroup);
  circles.push({ x: CARKOON_PIT_POS.x, z: CARKOON_PIT_POS.z, r: 3.2 });

  const sarlaccRig: SarlaccPitRig = {
    group: pitGroup,
    tentacles: sarlaccTentacles,
    beaks: sarlaccBeaks,
    mawLight,
    x: CARKOON_PIT_POS.x,
    z: CARKOON_PIT_POS.z,
  };

  // Acid-Scarred Hutt Strongbox on Carkoon Rim
  const strongboxY = getJundlandHeight(CARKOON_STRONGBOX_POS.x, CARKOON_STRONGBOX_POS.z);
  const strongboxGroup = new THREE.Group();
  strongboxGroup.position.set(CARKOON_STRONGBOX_POS.x, strongboxY, CARKOON_STRONGBOX_POS.z);

  const strongboxChest = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(1.5, 0.95, 1.05), 1.5, 0.95, 1.05, TILE_METERS.CARGO),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.4,
      shininess: 44,
    })
  );
  strongboxChest.position.y = 0.45;
  strongboxChest.castShadow = true;
  strongboxGroup.add(strongboxChest);
  addGroundContactShadow(strongboxGroup, tex.blobShadow, 1.25, 0.95, 0.56, 0.03);

  const strongboxPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.38, 3.8, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  strongboxPillar.position.y = 2.35;
  strongboxGroup.add(strongboxPillar);

  const strongboxLight = new THREE.PointLight(0xf59e0b, 6.0, 11, 1.6);
  strongboxLight.position.set(0, 1.7, 0);
  strongboxGroup.add(strongboxLight);
  strongboxGroup.visible = false;
  group.add(strongboxGroup);

  const carkoonStrongbox: CarkoonStrongboxRig = {
    group: strongboxGroup,
    beaconPillar: strongboxPillar,
    light: strongboxLight,
    x: CARKOON_STRONGBOX_POS.x,
    z: CARKOON_STRONGBOX_POS.z,
  };

  // H. RAIDABLE TUSKEN RAIDER STRONGHOLD (East Tusken Highlands at (450, 130))
  const tuskenGroup = new THREE.Group();
  const tuskenY = getJundlandHeight(TUSKEN_CAMP_POS.x, TUSKEN_CAMP_POS.z);
  tuskenGroup.position.set(TUSKEN_CAMP_POS.x, tuskenY, TUSKEN_CAMP_POS.z);

  const tentMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  [
    { x: -5.4, z: -2.6, sc: 1.1 },
    { x: 5.5, z: 2.2, sc: 1.0 },
    { x: -2.2, z: 5.8, sc: 0.95 },
    { x: 4.8, z: -4.8, sc: 1.05 },
  ].forEach((td) => {
    const tyLocal = getJundlandHeight(TUSKEN_CAMP_POS.x + td.x, TUSKEN_CAMP_POS.z + td.z) - tuskenY;
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.65 * td.sc, 4.1 * td.sc, 7), tentMat);
    tent.position.set(td.x, tyLocal + 1.55 * td.sc, td.z);
    tent.castShadow = true;
    tent.receiveShadow = true;
    tuskenGroup.add(tent);
  });

  const firePit = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.32, 0.72, 8), palaceStoneMat);
  firePit.position.set(0, 0.04, 0);
  tuskenGroup.add(firePit);

  const embers = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  embers.rotation.x = -Math.PI / 2;
  embers.position.set(0, 0.41, 0);
  tuskenGroup.add(embers);

  // Tusken Gaffi & bone war totem pole beside the camp hearth
  const totemPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.6, 7), boneMat);
  totemPole.position.set(-2.4, 2.1, -1.8);
  tuskenGroup.add(totemPole);
  const totemBanner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.08), bannerCrimsonMat);
  totemBanner.position.set(-2.4, 3.2, -1.7);
  tuskenGroup.add(totemBanner);

  const fireLight = new THREE.PointLight(0xf97316, 5.5, 12, 1.8);
  fireLight.position.set(0, 0.85, 0);
  tuskenGroup.add(fireLight);

  group.add(tuskenGroup);
  circles.push({ x: TUSKEN_CAMP_POS.x, z: TUSKEN_CAMP_POS.z, r: 7.0 });

  // I. WEATHERED DESERT RUINS (Red Needles Ridge at (225, -145) with per-pillar terrain grounding)
  const ruinsGroup = new THREE.Group();
  const ruinsY = getJundlandHeight(225, -145);
  ruinsGroup.position.set(225, ruinsY, -145);
  let col1TopY = 4.8;
  let col2TopY = 5.6;
  [
    { x: -3.4, z: -2.2, h: 4.8, rot: 0.12 },
    { x: 3.6, z: -1.8, h: 5.6, rot: -0.08 },
    { x: -2.8, z: 3.1, h: 3.4, rot: 0.25 },
  ].forEach((col, cIdx) => {
    const colBaseY = getJundlandHeight(225 + col.x, -145 + col.z) - ruinsY;
    const totalH = col.h + 1.2; // extra -1.2m buried stone footing
    const pillar = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(1.5, totalH, 1.5), 1.5, totalH, 1.5, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    pillar.position.set(col.x, colBaseY + col.h * 0.5 - 0.6, col.z);
    pillar.rotation.z = col.rot;
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    ruinsGroup.add(pillar);
    if (cIdx === 0) col1TopY = colBaseY + col.h - 0.3;
    if (cIdx === 1) col2TopY = colBaseY + col.h - 0.3;
  });
  const brokenLintel = new THREE.Mesh(
    applyWorldBoxUVs(new THREE.BoxGeometry(8.2, 0.95, 1.6), 8.2, 0.95, 1.6, TILE_METERS.STONE_WALL),
    palaceStoneMat
  );
  brokenLintel.position.set(0.1, (col1TopY + col2TopY) * 0.5, -2.0);
  brokenLintel.rotation.z = Math.atan2(col2TopY - col1TopY, 7.0);
  brokenLintel.castShadow = true;
  ruinsGroup.add(brokenLintel);
  group.add(ruinsGroup);
  circles.push({ x: 225, z: -145, r: 4.5 });

  // ==========================================================================
  // 3B. 5 NEW TATOOINE BIOME OUTPOSTS & FRONTIER REGIONS
  // ==========================================================================

  // J. BEGGAR'S CANYON WAYSTATION DEPOT (Central Highway Hub at (32, -140))
  {
    const wy = getJundlandHeight(CANYON_WAYSTATION_POS.x, CANYON_WAYSTATION_POS.z);
    const wayGroup = new THREE.Group();
    wayGroup.position.set(CANYON_WAYSTATION_POS.x, wy, CANYON_WAYSTATION_POS.z);

    const wayBuilding = buildArcadeBuilding(8.5, 4.4, 7.2, tex, { wallTint: 0xd4a373 });
    wayBuilding.position.set(3.5, getJundlandHeight(CANYON_WAYSTATION_POS.x + 3.5, CANYON_WAYSTATION_POS.z) - wy, 0);
    wayGroup.add(wayBuilding);
    boxes.push({
      minX: CANYON_WAYSTATION_POS.x - 0.8,
      maxX: CANYON_WAYSTATION_POS.x + 7.8,
      minZ: CANYON_WAYSTATION_POS.z - 3.6,
      maxZ: CANYON_WAYSTATION_POS.z + 3.6,
    });

    const canopyY = getJundlandHeight(CANYON_WAYSTATION_POS.x - 4.2, CANYON_WAYSTATION_POS.z + 0.5) - wy;
    const canopy = buildStreetCanopy(6.4, 4.6, tex, 0xe87b35);
    canopy.position.set(-4.2, canopyY + 3.6, 0.5);
    wayGroup.add(canopy);

    // Twin Fuel Silos with -0.7m buried footings
    [-2.4, 1.2].forEach((fz) => {
      const sLocalY = getJundlandHeight(CANYON_WAYSTATION_POS.x + 9.4, CANYON_WAYSTATION_POS.z + fz) - wy;
      const silo = new THREE.Mesh(
        applyWorldCylinderUVs(new THREE.CylinderGeometry(1.15, 1.22, 5.5, 12), 1.2, 5.5, TILE_METERS.METAL),
        ironGateMat
      );
      silo.position.set(9.4, sLocalY + 2.05, fz);
      silo.castShadow = true;
      wayGroup.add(silo);
      circles.push({ x: CANYON_WAYSTATION_POS.x + 9.4, z: CANYON_WAYSTATION_POS.z + fz, r: 1.3 });
    });

    const waySign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.85, 0.2),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignCyan,
        emissiveMap: tex.aurebeshSignCyan,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.95,
      })
    );
    waySign.position.set(0.2, 4.8, 3.8);
    wayGroup.add(waySign);

    const wayLight = new THREE.PointLight(0xf59e0b, 6.0, 18, 1.6);
    wayLight.position.set(-2.5, 3.4, 2.0);
    wayGroup.add(wayLight);

    group.add(wayGroup);
  }

  // K. ALKALI SALT FLATS MIRAGE BASIN & DERELICT RIG ((-260, -460))
  {
    const sySalt = getJundlandHeight(SALT_FLATS_POS.x, SALT_FLATS_POS.z);
    const saltGroup = new THREE.Group();
    saltGroup.position.set(SALT_FLATS_POS.x, sySalt, SALT_FLATS_POS.z);

    // Pale alkali salt pan decal disc flush on flat 84m salt basin
    const saltCrust = new THREE.Mesh(
      new THREE.CircleGeometry(76, 36),
      new THREE.MeshLambertMaterial({ color: 0xf4ece0, transparent: true, opacity: 0.48 })
    );
    saltCrust.rotation.x = -Math.PI / 2;
    saltCrust.position.y = 0.04;
    saltCrust.receiveShadow = true;
    saltGroup.add(saltCrust);

    // Collapsed Mining Derrick Frame anchored in stone pier footings
    const derrickMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0xadb4bd, shininess: 38 });
    [-3.2, 3.2].forEach((dx) => {
      const legGroundY = getJundlandHeight(SALT_FLATS_POS.x + dx, SALT_FLATS_POS.z) - sySalt;
      const footing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), palaceStoneMat);
      footing.position.set(dx + (dx > 0 ? 1.4 : -1.4), legGroundY - 0.15, 0);
      saltGroup.add(footing);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 13.5, 0.45), derrickMat);
      leg.position.set(dx, legGroundY + 6.2, 0);
      leg.rotation.z = dx > 0 ? 0.24 : -0.24;
      leg.castShadow = true;
      saltGroup.add(leg);
    });
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 1.4), derrickMat);
    crossBeam.position.set(0, 12.0, 0);
    saltGroup.add(crossBeam);
    circles.push({ x: SALT_FLATS_POS.x - 3.2, z: SALT_FLATS_POS.z, r: 1.4 });
    circles.push({ x: SALT_FLATS_POS.x + 3.2, z: SALT_FLATS_POS.z, r: 1.4 });

    // Half-sunk wrecked cargo skiff nearby
    const wreckedSaltSkiff = buildWreckedSkiff(tex);
    wreckedSaltSkiff.position.set(-18, getJundlandHeight(SALT_FLATS_POS.x - 18, SALT_FLATS_POS.z + 14) - sySalt, 14);
    wreckedSaltSkiff.rotation.y = Math.PI * 0.62;
    saltGroup.add(wreckedSaltSkiff);
    circles.push({ x: SALT_FLATS_POS.x - 18, z: SALT_FLATS_POS.z + 14, r: 3.6 });

    group.add(saltGroup);
  }

  // L. NOMAD VAPORATOR SETTLEMENT ((-420, -170))
  {
    const ny = getJundlandHeight(NOMAD_COLONY_POS.x, NOMAD_COLONY_POS.z);
    const nomadGroup = new THREE.Group();
    nomadGroup.position.set(NOMAD_COLONY_POS.x, ny, NOMAD_COLONY_POS.z);

    // Clustered dome tents & stone foundation collars grounded per-dome
    [
      { x: -7.5, z: -4.0, r: 3.6 },
      { x: 6.5, z: -5.5, r: 3.2 },
    ].forEach((dm) => {
      const dmLocalY = getJundlandHeight(NOMAD_COLONY_POS.x + dm.x, NOMAD_COLONY_POS.z + dm.z) - ny;
      const collar = new THREE.Mesh(
        applyWorldCylinderUVs(new THREE.CylinderGeometry(dm.r * 1.02, dm.r * 1.08, 0.9, 14), dm.r * 1.05, 0.9, TILE_METERS.STONE_WALL),
        adobeMat
      );
      collar.position.set(dm.x, dmLocalY - 0.3, dm.z);
      nomadGroup.add(collar);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(dm.r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        adobeMat
      );
      dome.position.set(dm.x, dmLocalY + 0.08, dm.z);
      dome.castShadow = true;
      nomadGroup.add(dome);
      circles.push({ x: NOMAD_COLONY_POS.x + dm.x, z: NOMAD_COLONY_POS.z + dm.z, r: dm.r + 0.5 });
    });

    const tarpY = getJundlandHeight(NOMAD_COLONY_POS.x, NOMAD_COLONY_POS.z + 5.5) - ny;
    const tarp = buildStreetCanopy(7.2, 4.4, tex, 0xd97706);
    tarp.position.set(0, tarpY + 3.2, 5.5);
    nomadGroup.add(tarp);

    const cisY = getJundlandHeight(NOMAD_COLONY_POS.x, NOMAD_COLONY_POS.z - 1.5) - ny;
    const cistern = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(2.4, 2.65, 3.6, 12), 2.5, 3.6, TILE_METERS.STONE_WALL),
      adobeMat
    );
    cistern.position.set(0, cisY + 1.0, -1.5);
    nomadGroup.add(cistern);
    circles.push({ x: NOMAD_COLONY_POS.x, z: NOMAD_COLONY_POS.z - 1.5, r: 2.8 });

    // 4 Spinning Settlement Vaporators
    [
      [-11, 4],
      [11, 3],
      [-5, -10],
      [8, -11],
    ].forEach(([vx, vz]) => {
      const vap = buildVaporator(tex);
      const wyV = getJundlandHeight(NOMAD_COLONY_POS.x + vx, NOMAD_COLONY_POS.z + vz) - ny;
      vap.group.position.set(vx, wyV, vz);
      nomadGroup.add(vap.group);
      vaporatorVanes.push(vap.vane);
      circles.push({ x: NOMAD_COLONY_POS.x + vx, z: NOMAD_COLONY_POS.z + vz, r: 1.35 });
    });

    group.add(nomadGroup);
  }

  // M. CARTEL SMUGGLER CHECKPOST ((-310, 240)) guarding Jabba's Mesa road
  {
    const cy = getJundlandHeight(CARTEL_CHECKPOST_POS.x, CARTEL_CHECKPOST_POS.z);
    const cartelYaw = Math.PI * 0.25;
    const cosC = Math.cos(cartelYaw);
    const sinC = Math.sin(cartelYaw);
    const cartelGroup = new THREE.Group();
    cartelGroup.position.set(CARTEL_CHECKPOST_POS.x, cy, CARTEL_CHECKPOST_POS.z);
    cartelGroup.rotation.y = cartelYaw;

    [-7.5, 7.5].forEach((bx) => {
      const wx = CARTEL_CHECKPOST_POS.x + bx * cosC;
      const wz = CARTEL_CHECKPOST_POS.z - bx * sinC;
      const bLocalY = getJundlandHeight(wx, wz) - cy;
      const bunker = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(5.2, 6.8, 5.2), 5.2, 6.8, 5.2, TILE_METERS.STONE_WALL),
        palaceStoneMat
      );
      bunker.position.set(bx, bLocalY + 2.4, 0);
      bunker.castShadow = true;
      cartelGroup.add(bunker);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 0.2), bannerCrimsonMat);
      banner.position.set(bx, bLocalY + 3.2, -2.7);
      cartelGroup.add(banner);
    });

    const overheadBeam = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(19.0, 1.8, 3.2), 19.0, 1.8, 3.2, TILE_METERS.STONE_WALL),
      palaceLowerMat
    );
    overheadBeam.position.set(0, 6.2, 0);
    overheadBeam.castShadow = true;
    cartelGroup.add(overheadBeam);

    const cartelSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.95, 0.2),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf97316,
        emissiveIntensity: 0.95,
      })
    );
    cartelSign.position.set(0, 6.2, 1.72);
    cartelGroup.add(cartelSign);

    const checkLight = new THREE.PointLight(0xf97316, 6.5, 18, 1.5);
    checkLight.position.set(0, 4.8, 0);
    cartelGroup.add(checkLight);

    group.add(cartelGroup);
    circles.push({ x: CARTEL_CHECKPOST_POS.x - 7.5 * cosC, z: CARTEL_CHECKPOST_POS.z + 7.5 * sinC, r: 3.6 });
    circles.push({ x: CARTEL_CHECKPOST_POS.x + 7.5 * cosC, z: CARTEL_CHECKPOST_POS.z - 7.5 * sinC, r: 3.6 });
  }

  // N. FORGOTTEN OLD REPUBLIC RELAY SPIRE ((190, -360))
  {
    const ry = sampleMinGroundY(REPUBLIC_RELAY_POS.x, REPUBLIC_RELAY_POS.z, 6.0);
    const relayGroup = new THREE.Group();
    relayGroup.position.set(REPUBLIC_RELAY_POS.x, ry, REPUBLIC_RELAY_POS.z);

    // Plinth extends -1.1m into bedrock so octagonal rim never overhangs slope
    const plinth = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(5.6, 7.1, 3.3, 8), 6.2, 3.3, TILE_METERS.STONE_WALL),
      palaceStoneMat
    );
    plinth.position.y = 0.55;
    plinth.receiveShadow = true;
    relayGroup.add(plinth);

    const mast = new THREE.Mesh(
      applyWorldCylinderUVs(new THREE.CylinderGeometry(1.1, 2.2, 18.0, 8), 1.6, 18.0, TILE_METERS.METAL),
      ironGateMat
    );
    mast.position.y = 10.0;
    mast.castShadow = true;
    relayGroup.add(mast);

    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 2.4, 12, 1, true),
      new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x94a3b8, side: THREE.DoubleSide, shininess: 48 })
    );
    dish.position.set(0, 17.5, 1.4);
    dish.rotation.x = Math.PI * 0.38;
    relayGroup.add(dish);

    const relayBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    relayBeacon.position.y = 19.6;
    relayGroup.add(relayBeacon);

    const relayLight = new THREE.PointLight(0x38bdf8, 6.0, 22, 1.6);
    relayLight.position.y = 19.6;
    relayGroup.add(relayLight);

    group.add(relayGroup);
    circles.push({ x: REPUBLIC_RELAY_POS.x, z: REPUBLIC_RELAY_POS.z, r: 6.4 });
  }

  // Helper: push prop coordinates clear of all highways, branch trails, salt lakebed & active pads
  const keepClearOfRoadsAndPads = (rx: number, rz: number): [number, number] => {
    const roadX = getHighwayCenterX(rz);
    if (rz >= -555 && rz <= 60 && Math.abs(rx - roadX) < 16) {
      rx += rx >= roadX ? 19 : -19;
    }
    if (getBranchRoadDistance(rx, rz) < 13.5) {
      rz += ((Math.floor(rx) & 1) === 0 ? 15 : -15);
    }
    if (Math.hypot((rx - SALT_FLATS_POS.x) / 1.18, rz - SALT_FLATS_POS.z) < 82) {
      rx += 96;
    }
    if (Math.hypot(rx - KRAYT_BOSS_HOME.x, rz - KRAYT_BOSS_HOME.z) < 26) {
      rx += 32;
    }
    if (Math.hypot(rx - JABBA_COURTYARD_POS.x, rz - JABBA_COURTYARD_POS.z) < 30) {
      rx += 38;
    }
    return [rx, rz];
  };

  // J. INSTANCED STRATIFIED SCREE & DESERT ROCK CLUSTERS (single draw call, slope-grounded!)
  const screeGeo = createStratifiedRockGeo(1.0, 0.72, 3, 1);
  const screeMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xdfd0bc,
    vertexColors: true,
  });
  const screeCount = 320;
  const screeInstanced = new THREE.InstancedMesh(screeGeo, screeMat, screeCount);
  screeInstanced.castShadow = false;
  screeInstanced.receiveShadow = true;
  const dummyObj = new THREE.Object3D();
  const screeColor = new THREE.Color();
  const _slopeQuat = new THREE.Quaternion();
  const _yawQuat = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < screeCount; i++) {
    const angle = i * 2.39996;
    const rad = 32 + ((i * 47) % 595);
    const [rx, rz] = keepClearOfRoadsAndPads(
      Math.cos(angle) * rad,
      Math.sin(angle) * rad + JUNDLAND_WORLD_BOUNDS.terrainCenterZ
    );
    const sc = 0.75 + ((i * 17) % 100) / 65;
    const ry = Math.min(getJundlandHeight(rx, rz), sampleMinGroundY(rx, rz, sc * 0.95));
    // Stratified rock bottom sits at -0.31 * sc; embedding center at ry + 0.02 * sc plants base firmly into min slope height!
    dummyObj.position.set(rx, ry + sc * 0.02, rz);
    const [nx, ny, nz] = getJundlandTerrainNormal(rx, rz, 1.3);
    _nVec.set(nx * 0.75, THREE.MathUtils.lerp(1, ny, 0.75), nz * 0.75).normalize();
    _slopeQuat.setFromUnitVectors(_upAxis, _nVec);
    _yawQuat.setFromAxisAngle(_yAxis, (i * 1.1) % (Math.PI * 2));
    dummyObj.quaternion.copy(_slopeQuat).multiply(_yawQuat);
    dummyObj.scale.set(sc * 1.35, sc * 0.78, sc * 1.08);
    dummyObj.updateMatrix();
    screeInstanced.setMatrixAt(i, dummyObj.matrix);
    const tint = 0.84 + ((i * 13) % 32) / 100;
    screeColor.setRGB(tint, tint * 0.93, tint * 0.86);
    screeInstanced.setColorAt(i, screeColor);
  }
  screeInstanced.instanceMatrix.needsUpdate = true;
  if (screeInstanced.instanceColor) screeInstanced.instanceColor.needsUpdate = true;
  screeInstanced.computeBoundingSphere();
  group.add(screeInstanced);

  // J2. INSTANCED CANYON WALL TALUS & OUTCROP BOULDERS framing highway shoulders & badlands (1 draw call!)
  const outcropGeo = createStratifiedRockGeo(2.4, 1.35, 6, 2);
  const outcropCount = 140;
  const outcropInstanced = new THREE.InstancedMesh(outcropGeo, boulderMat, outcropCount);
  outcropInstanced.castShadow = false;
  outcropInstanced.receiveShadow = true;
  for (let i = 0; i < outcropCount; i++) {
    let ox: number;
    let oz: number;
    if (i < 80) {
      // Frame Beggar's Canyon Highway shoulders outside roadbed & pass cuts
      const zt = -525 + (i / 80) * 555;
      const side = i % 2 === 0 ? -1 : 1;
      ox = getHighwayCenterX(zt) + side * (21 + ((i * 7) % 16));
      oz = zt + ((i % 5) - 2) * 3.5;
    } else {
      // Cluster along eastern canyon needles & southwest badland ridges
      const a = i * 2.39996;
      const r = 110 + ((i * 73) % 480);
      ox = Math.cos(a) * r;
      oz = Math.sin(a) * r + JUNDLAND_WORLD_BOUNDS.terrainCenterZ;
    }
    const [rx, rz] = keepClearOfRoadsAndPads(ox, oz);
    const sc = 0.85 + ((i * 19) % 100) / 80;
    const ry = sampleMinGroundY(rx, rz, sc * 2.4);
    // Plant base well below lowest slope edge so canyon talus looks anchored into bedrock
    dummyObj.position.set(rx, ry - sc * 0.35, rz);
    dummyObj.rotation.set(0, (i * 1.45) % (Math.PI * 2), 0);
    dummyObj.scale.set(sc * 1.25, sc * 0.95, sc * 1.1);
    dummyObj.updateMatrix();
    outcropInstanced.setMatrixAt(i, dummyObj.matrix);
    const tint = 0.8 + ((i * 11) % 28) / 100;
    screeColor.setRGB(tint, tint * 0.92, tint * 0.85);
    outcropInstanced.setColorAt(i, screeColor);
  }
  outcropInstanced.instanceMatrix.needsUpdate = true;
  if (outcropInstanced.instanceColor) outcropInstanced.instanceColor.needsUpdate = true;
  outcropInstanced.computeBoundingSphere();
  group.add(outcropInstanced);

  // J3. INSTANCED ARID TATOOINE DESERT SCRUB / DRY THORN-BRUSH TUFTS (1 draw call!)
  const makeScrubGeo = (): THREE.BufferGeometry => {
    const p1 = new THREE.PlaneGeometry(1.4, 1.05);
    p1.translate(0, 0.44, 0);
    const p2 = p1.clone();
    p2.rotateY(Math.PI / 3);
    const p3 = p1.clone();
    p3.rotateY((Math.PI * 2) / 3);
    const parts = [p1, p2, p3];
    const vertCount = parts.reduce((acc, g) => acc + g.attributes.position.count, 0);
    const pos = new Float32Array(vertCount * 3);
    const norm = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const indices: number[] = [];
    let vOff = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array as Float32Array, vOff * 3);
      norm.set(g.attributes.normal.array as Float32Array, vOff * 3);
      uv.set(g.attributes.uv.array as Float32Array, vOff * 2);
      const idx = g.index!;
      for (let k = 0; k < idx.count; k++) indices.push(idx.getX(k) + vOff);
      vOff += g.attributes.position.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indices);
    return geo;
  };
  const scrubGeo = makeScrubGeo();
  const scrubMat = new THREE.MeshLambertMaterial({
    map: tex.foliageCanopyWarm,
    color: 0xc29e63,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });
  const scrubCount = 260;
  const scrubInstanced = new THREE.InstancedMesh(scrubGeo, scrubMat, scrubCount);
  scrubInstanced.castShadow = false;
  scrubInstanced.receiveShadow = true;
  for (let i = 0; i < scrubCount; i++) {
    const a = i * 2.39996 + 0.7;
    const rad = 26 + ((i * 53) % 560);
    const [rx, rz] = keepClearOfRoadsAndPads(
      Math.cos(a) * rad,
      Math.sin(a) * rad + JUNDLAND_WORLD_BOUNDS.terrainCenterZ
    );
    const ry = getJundlandHeight(rx, rz);
    const sc = 0.65 + ((i * 23) % 100) / 110;
    dummyObj.position.set(rx, ry - 0.08, rz);
    const [nx, ny, nz] = getJundlandTerrainNormal(rx, rz, 1.3);
    _nVec.set(nx * 0.55, THREE.MathUtils.lerp(1, ny, 0.55), nz * 0.55).normalize();
    _slopeQuat.setFromUnitVectors(_upAxis, _nVec);
    _yawQuat.setFromAxisAngle(_yAxis, (i * 1.7) % (Math.PI * 2));
    dummyObj.quaternion.copy(_slopeQuat).multiply(_yawQuat);
    dummyObj.scale.set(sc, sc * 0.9, sc);
    dummyObj.updateMatrix();
    scrubInstanced.setMatrixAt(i, dummyObj.matrix);
    const tint = 0.78 + ((i * 17) % 35) / 100;
    screeColor.setRGB(tint * 1.04, tint * 0.96, tint * 0.78);
    scrubInstanced.setColorAt(i, screeColor);
  }
  scrubInstanced.instanceMatrix.needsUpdate = true;
  if (scrubInstanced.instanceColor) scrubInstanced.instanceColor.needsUpdate = true;
  scrubInstanced.computeBoundingSphere();
  group.add(scrubInstanced);

  // ==========================================================================
  // 4. LOOTABLE CRATES & ENCOUNTER REGISTRIES (14 Sculpted Crates, 20 Field Enemies + Krayt Raid Boss)
  // ==========================================================================
  const crateMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, shininess: 24 });
  const crateTrimMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0xa2aab4, shininess: 36 });
  const crateLatchMat = new THREE.MeshPhongMaterial({ color: 0xd97706, specular: 0xfef08a, shininess: 68 });

  [
    { id: 'wastes_crate_1', x: getHighwayCenterX(-20) + 4.5, z: -20.0, reward: 'credits' as const },
    { id: 'wastes_crate_2', x: getHighwayCenterX(-26) + 5.2, z: -26.0, reward: 'bacta' as const },
    { id: 'wastes_crate_3', x: getHighwayCenterX(-190) - 7.5, z: -190.0, reward: 'credits' as const },
    { id: 'wastes_crate_pod_1', x: CRASHED_POD_POS.x + 3.5, z: CRASHED_POD_POS.z + 2.5, reward: 'credits' as const },
    { id: 'wastes_crate_pod_2', x: CRASHED_POD_POS.x - 3.0, z: CRASHED_POD_POS.z - 2.5, reward: 'bacta' as const },
    { id: 'wastes_crate_tusken', x: TUSKEN_CAMP_POS.x - 1.5, z: TUSKEN_CAMP_POS.z + 4.5, reward: 'credits' as const },
    { id: 'wastes_crate_moisture', x: MOISTURE_FARM_POS.x + 4.5, z: MOISTURE_FARM_POS.z - 3.5, reward: 'bacta' as const },
    { id: 'wastes_crate_jabba', x: JABBA_COURTYARD_POS.x + 7.5, z: JABBA_COURTYARD_POS.z + 4.5, reward: 'credits' as const },
    { id: 'wastes_crate_waystation_1', x: CANYON_WAYSTATION_POS.x - 5.2, z: CANYON_WAYSTATION_POS.z + 2.4, reward: 'credits' as const },
    { id: 'wastes_crate_waystation_2', x: CANYON_WAYSTATION_POS.x - 3.8, z: CANYON_WAYSTATION_POS.z + 3.2, reward: 'bacta' as const },
    { id: 'wastes_crate_salt_1', x: SALT_FLATS_POS.x - 14.0, z: SALT_FLATS_POS.z + 11.0, reward: 'credits' as const },
    { id: 'wastes_crate_nomad_1', x: NOMAD_COLONY_POS.x + 2.2, z: NOMAD_COLONY_POS.z + 6.5, reward: 'bacta' as const },
    { id: 'wastes_crate_cartel_1', x: CARTEL_CHECKPOST_POS.x + 2.8, z: CARTEL_CHECKPOST_POS.z - 4.5, reward: 'credits' as const },
    { id: 'wastes_crate_relay_1', x: REPUBLIC_RELAY_POS.x + 4.2, z: REPUBLIC_RELAY_POS.z + 3.2, reward: 'bacta' as const },
  ].forEach((c, idx) => {
    const crateObj = buildSculptedCargoCrate(1.15, 1.15, 1.15, crateMat, crateTrimMat, crateLatchMat);
    crateObj.position.set(c.x, getJundlandHeight(c.x, c.z) - 0.03, c.z);
    crateObj.rotation.y = (idx * 0.72) % (Math.PI * 2);
    addGroundContactShadow(crateObj, tex.blobShadow, 0.92, 0.92, 0.54, 0.04);
    group.add(crateObj);
    circles.push({ x: c.x, z: c.z, r: 0.85 });
    crates.push({ ...c, mesh: crateObj, hp: 20, looted: false });
  });

  // Combat encounters distributed across Canyon Highway, Outposts, Dunes, Highlands, and Carkoon
  [
    { id: 'wastes_raider_1', name: 'Canyon Marauder', isDroid: false, x: getHighwayCenterX(-6) - 6.0, z: -6.0, hp: 65, reward: 'bacta' as const },
    { id: 'wastes_droid_1', name: 'Rogue Assassin Droid', isDroid: true, x: getHighwayCenterX(-95) + 6.2, z: -95.0, hp: 85, reward: 'credits' as const },
    { id: 'wastes_raider_2', name: 'Dune Path Ambusher', isDroid: false, x: getHighwayCenterX(-310) - 5.5, z: -310.0, hp: 65, reward: 'bacta' as const },
    { id: 'smuggler_guard_1', name: 'Spice Smuggler Enforcer', isDroid: false, x: sx - 2.3, z: sz + 2.2, hp: 60, reward: 'credits' as const },
    { id: 'smuggler_guard_2', name: 'Droid Hijacker', isDroid: false, x: sx + 2.4, z: sz - 1.8, hp: 65, reward: 'bacta' as const },
    { id: 'tusken_sniper_1', name: 'Tusken Ridge Marksman', isDroid: false, x: KRAYT_BONES_POS.x + 12.0, z: KRAYT_BONES_POS.z + 10.0, hp: 62, reward: 'bacta' as const },
    { id: 'tusken_chieftain', name: 'Tusken Clan Chieftain', isDroid: false, x: TUSKEN_CAMP_POS.x - 1.5, z: TUSKEN_CAMP_POS.z + 2.0, hp: 85, reward: 'credits' as const },
    { id: 'salvage_droid_pod', name: 'Scavenger Combat Droid', isDroid: true, x: CRASHED_POD_POS.x - 2.5, z: CRASHED_POD_POS.z + 3.0, hp: 68, reward: 'credits' as const },
    { id: 'dune_marauder_west', name: 'Dune Sea Outlaw', isDroid: false, x: SANDCRAWLER_POS.x + 28.0, z: SANDCRAWLER_POS.z - 12.0, hp: 58, reward: 'bacta' as const },
    { id: 'carkoon_skiffmaster', name: 'Vekkar the Skiffmaster', isDroid: false, x: CARKOON_PIT_POS.x + 12.0, z: CARKOON_PIT_POS.z + 3.0, hp: 115, reward: 'credits' as const },
    { id: 'carkoon_hijacker_1', name: 'Carkoon Skiff Gunner', isDroid: false, x: CARKOON_PIT_POS.x + 16.5, z: CARKOON_PIT_POS.z + 7.0, hp: 64, reward: 'bacta' as const },
    { id: 'carkoon_hijacker_2', name: 'Carkoon Deck Bruiser', isDroid: false, x: CARKOON_PIT_POS.x + 9.5, z: CARKOON_PIT_POS.z + 10.5, hp: 68, reward: 'credits' as const },
    // New Regional Encounters
    { id: 'cartel_enforcer_1', name: 'Cartel Gate Gunner', isDroid: false, x: CARTEL_CHECKPOST_POS.x + 4.5, z: CARTEL_CHECKPOST_POS.z - 6.0, hp: 72, reward: 'credits' as const },
    { id: 'cartel_enforcer_2', name: 'Hutt Heavy Bruiser', isDroid: false, x: CARTEL_CHECKPOST_POS.x - 5.0, z: CARTEL_CHECKPOST_POS.z - 5.5, hp: 82, reward: 'bacta' as const },
    { id: 'salt_scavenger_1', name: 'Alkali Wreck Looter', isDroid: false, x: SALT_FLATS_POS.x - 10.0, z: SALT_FLATS_POS.z + 8.0, hp: 66, reward: 'credits' as const },
    { id: 'salt_droid_1', name: 'Derelict Mining Droid', isDroid: true, x: SALT_FLATS_POS.x + 6.0, z: SALT_FLATS_POS.z - 5.0, hp: 86, reward: 'credits' as const },
    { id: 'relay_sentry_droid_1', name: 'Old Republic Sentry', isDroid: true, x: REPUBLIC_RELAY_POS.x - 6.0, z: REPUBLIC_RELAY_POS.z + 6.0, hp: 90, reward: 'credits' as const },
    { id: 'relay_sentry_droid_2', name: 'Corrupted Patrol Unit', isDroid: true, x: REPUBLIC_RELAY_POS.x + 7.0, z: REPUBLIC_RELAY_POS.z - 5.0, hp: 85, reward: 'bacta' as const },
    { id: 'nomad_raider_1', name: 'Frontier Oasis Raider', isDroid: false, x: NOMAD_COLONY_POS.x + 14.0, z: NOMAD_COLONY_POS.z + 10.0, hp: 70, reward: 'bacta' as const },
    { id: 'canyon_ambusher_north', name: 'North Pass Sniper', isDroid: false, x: getHighwayCenterX(-455) + 5.5, z: -455.0, hp: 74, reward: 'credits' as const },
  ].forEach((e) => {
    const rig = e.isDroid
      ? buildRogueDroidModel(tex)
      : buildRaiderModel(
          tex,
          e.id.includes('chieftain') ||
            e.id.includes('skiffmaster') ||
            e.id.startsWith('smuggler_guard_2') ||
            e.id.includes('cartel_enforcer_2')
        );
    const ey = getJundlandHeight(e.x, e.z);
    rig.group.position.set(e.x, ey, e.z);
    group.add(rig.group);
    enemies.push({
      id: e.id,
      name: e.name,
      isDroid: e.isDroid,
      rig,
      homeX: e.x,
      homeZ: e.z,
      x: e.x,
      y: ey,
      z: e.z,
      yaw: 0,
      hp: e.hp,
      maxHp: e.hp,
      alive: true,
      fireCooldown: 1.1 + Math.random() * 0.8,
      hitFlash: 0,
      stridePhase: Math.random() * Math.PI * 2,
      dropReward: e.reward,
    });
  });

  // ==========================================================================
  // 5. CANYON SPEEDER TIME TRIAL CIRCUIT & STARTING PYLON
  // ==========================================================================
  const timeTrialRig = buildTimeTrialTrackVisuals(tex, getJundlandHeight);
  group.add(timeTrialRig.group);
  circles.push({ x: TIME_TRIAL_PYLON_POS.x, z: TIME_TRIAL_PYLON_POS.z, r: 0.95 });

  return {
    group,
    circles,
    boxes,
    vaporatorVanes,
    crates,
    enemies,
    skySkiffs,
    shipmentBeacon,
    garagePads,
    jawaShopTrigger,
    sandcrawlerHullGroup,
    sarlaccRig,
    carkoonStrongbox,
    timeTrialRig,
    jabbaDoorRig,
    sandMaterial,
  };
}

// ============================================================================
// ZONE 4: MOS ESPA GRAND ARENA (Concourse, Bookie, VIP/Bleacher Stands, Bowl)
// ============================================================================

/**
 * Rounded white/sandstone domed VIP & control tower with recessed viewport slits and spire.
 */
function buildDomedArenaTower(
  scale: number,
  tex: TextureLibrary,
  bodyTint = 0xf5ede2
): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: bodyTint,
    vertexColors: true,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xa2aab6,
    shininess: 42,
  });
  const slitMat = new THREE.MeshBasicMaterial({ color: 0x1b1713 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

  // Stepped base drum
  const baseDrum = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.8, 4.3, 6.2, 14), -3.1, 3.1, 0.58, 1.02),
    plasterMat
  );
  baseDrum.position.y = 3.1;
  baseDrum.castShadow = true;
  baseDrum.receiveShadow = true;
  g.add(baseDrum);

  // Recessed dark observation window ring (sized cleanly outside tapered baseDrum to prevent Z-fighting)
  const obsRing = new THREE.Mesh(
    new THREE.CylinderGeometry(4.02, 4.02, 0.78, 14),
    slitMat
  );
  obsRing.position.y = 4.65;
  g.add(obsRing);

  for (const sy of [4.2, 5.1]) {
    const sill = new THREE.Mesh(new THREE.CylinderGeometry(4.12, 4.12, 0.16, 14), plasterMat);
    sill.position.y = sy;
    g.add(sill);
  }

  // Vertical exterior buttress ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.65, 5.4, 0.9), -2.7, 2.7, 0.65, 1.04),
      plasterMat
    );
    rib.position.set(Math.sin(a) * 3.85, 2.7, Math.cos(a) * 3.85);
    rib.rotation.y = a;
    g.add(rib);
  }

  // Cornice collar
  const collar = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(4.15, 3.95, 0.6, 14), -0.3, 0.3, 0.72, 1.05),
    plasterMat
  );
  collar.position.y = 6.35;
  g.add(collar);

  // Ribbed Dome
  const dome = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(3.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 3.75, 0.72, 1.06),
    plasterMat
  );
  dome.position.y = 6.5;
  dome.castShadow = true;
  g.add(dome);

  // Cap finial + communication mast
  const cap = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.75, 1.15, 0.8, 10), -0.4, 0.4, 0.76, 1.05),
    plasterMat
  );
  cap.position.y = 10.25;
  g.add(cap);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 3.2, 6), trimMat);
  spire.position.y = 12.1;
  g.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), glowMat);
  beacon.position.y = 13.75;
  g.add(beacon);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Craggy sandstone cliff outcrop jutting violently between seating sections.
 */
export function buildCliffSpire(width: number, height: number, depth: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const cliffMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xd8c4ad,
    vertexColors: true,
  });

  // Lower lobes extend -1.8m+ below y = 0 (-0.604 * sy + ly < 0) so spires never hover above stadium floors
  const lobes: [number, number, number, number, number, number, number, number][] = [
    [0, height * 0.31, 0, width * 0.5, height * 0.66, depth * 0.5, 0.12, 1],
    [-width * 0.24, height * 0.22, depth * 0.18, width * 0.36, height * 0.5, depth * 0.4, -0.25, 3],
    [width * 0.22, height * 0.24, -depth * 0.14, width * 0.38, height * 0.52, depth * 0.38, 0.22, 5],
    [0, height * 0.72, -depth * 0.08, width * 0.34, height * 0.33, depth * 0.34, -0.18, 7],
  ];
  lobes.forEach(([lx, ly, lz, sx, sy, sz, rot, seed]) => {
    const geo = createStratifiedRockGeo(1.0, 1.1, seed, 2);
    const mesh = new THREE.Mesh(geo, cliffMat);
    mesh.position.set(lx, ly, lz);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(rot * 0.3, rot * 1.4, rot * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });

  return g;
}

/**
 * Suspended cantilevered sail canopy hung over grandstand tiers (matches ILM miniature ref).
 */
function buildSailCanopy(spanW: number, spanD: number, tex: TextureLibrary, tint = 0xf29f54): THREE.Group {
  const g = new THREE.Group();
  const sailMat = new THREE.MeshLambertMaterial({
    map: tex.clothFabric,
    color: tint,
    side: THREE.DoubleSide,
  });
  const mastMat = new THREE.MeshPhongMaterial({ map: tex.barkWood, color: 0xded0be, shininess: 20 });

  // Double-curved draped cloth sail canopy with scalloped overhangs
  const geo = createDrapedAwningGeo(spanW, spanD, 0.72, 0.28, 14, 8);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uvs.setXY(i, (pos.getX(i) + spanW * 0.5) / TILE_METERS.CLOTH, (pos.getZ(i) + spanD * 0.5) / TILE_METERS.CLOTH);
  }
  uvs.needsUpdate = true;
  const sail = new THREE.Mesh(geo, sailMat);
  sail.castShadow = true;
  sail.receiveShadow = true;
  g.add(sail);

  // Turned mast poles with finials (long enough to seat into sloped tiers)
  const mastGeo = createTurnedPostGeo(0.18, 7.6, 10);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.set(sx * spanW * 0.48, -7.0, sz * spanD * 0.48);
      mast.castShadow = true;
      g.add(mast);
    }
  }
  return g;
}

/**
 * Builds a steeply sloped cliff-carved sandstone grandstand section with stepped aisles,
 * optional inset VIP viewing alcoves, and populates InstancedMesh crowd matrices/colors.
 */
function buildSlopedGrandstandSection(
  opts: {
    width: number;
    depth: number;
    rise: number;
    pos: THREE.Vector3;
    rotY: number;
    crowdDensity?: number;
    addLoges?: boolean;
    addCanopy?: boolean;
    omitRimWall?: boolean;
  },
  tex: TextureLibrary,
  crowdMatrices: THREE.Matrix4[],
  crowdColors: THREE.Color[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(opts.pos);
  g.rotation.y = opts.rotY;

  const { width, depth, rise } = opts;
  const frontH = 0.7;
  const riseSpan = Math.max(0.5, rise - frontH);
  const slopeLen = Math.hypot(depth, riseSpan);
  const slopeAngle = Math.atan2(riseSpan, depth);
  const midY = (frontH + rise) * 0.5;

  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xede0cf,
    vertexColors: true,
  });

  const crowdMat = new THREE.MeshLambertMaterial({
    map: tex.crowdTier,
    color: 0xf29f54,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const localCrowdTex = tex.crowdTier.clone();
  localCrowdTex.needsUpdate = true;
  localCrowdTex.repeat.set(Math.max(2, Math.round(width / 11)), Math.max(2, Math.round(slopeLen / 7)));
  crowdMat.map = localCrowdTex;

  // Solid sandstone sloped wedge backing (with proper world-space planar UVs and top sloped cap)
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const wedgeGeo = new THREE.BufferGeometry();
  const v = new Float32Array([
    // Left face (-X)
    -hw, 0, -hd, -hw, 0, hd, -hw, rise, hd,
    -hw, 0, -hd, -hw, rise, hd, -hw, frontH, -hd,
    // Right face (+X)
    hw, 0, -hd, hw, rise, hd, hw, 0, hd,
    hw, 0, -hd, hw, frontH, -hd, hw, rise, hd,
    // Back vertical wall (+Z)
    -hw, 0, hd, hw, 0, hd, hw, rise, hd,
    -hw, 0, hd, hw, rise, hd, -hw, rise, hd,
    // Front lip (-Z)
    -hw, 0, -hd, -hw, frontH, -hd, hw, frontH, -hd,
    -hw, 0, -hd, hw, frontH, -hd, hw, 0, -hd,
    // Top sloped stone base beneath crowd tier
    -hw, frontH, -hd, -hw, rise, hd, hw, rise, hd,
    -hw, frontH, -hd, hw, rise, hd, hw, frontH, -hd,
  ]);
  wedgeGeo.setAttribute('position', new THREE.BufferAttribute(v, 3));
  wedgeGeo.computeVertexNormals();
  applyTriplanarWorldUVs(wedgeGeo, TILE_METERS.STONE_WALL);
  bakeVerticalAO(wedgeGeo, 0, Math.max(1, rise), 0.52, 1.04);
  const wedgeMesh = new THREE.Mesh(wedgeGeo, sandstoneMat);
  wedgeMesh.castShadow = true;
  wedgeMesh.receiveShadow = true;
  g.add(wedgeMesh);

  // Sloped tiered crowd deck surface facing -Z & +Y (low at -Z front, high at +Z back!)
  const slopeGeo = new THREE.PlaneGeometry(width - 0.5, slopeLen);
  const sUv = slopeGeo.attributes.uv;
  for (let i = 0; i < sUv.count; i++) {
    sUv.setY(i, 1 - sUv.getY(i));
  }
  const slopeDeck = new THREE.Mesh(slopeGeo, crowdMat);
  slopeDeck.rotation.x = -Math.PI * 0.5 - slopeAngle;
  slopeDeck.position.set(0, midY + 0.06, 0);
  slopeDeck.receiveShadow = true;
  g.add(slopeDeck);

  // Stepped sandstone vertical stair aisles (every ~12m across width)
  const aisleCount = Math.max(2, Math.floor(width / 12) + 1);
  const aisleXs: number[] = [];
  for (let a = 0; a < aisleCount; a++) {
    const ax = -hw + 1.2 + (a / Math.max(1, aisleCount - 1)) * (width - 2.4);
    aisleXs.push(ax);
    const aisle = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.95, 0.28, slopeLen + 0.2), -0.14, 0.14, 0.85, 1.02),
      sandstoneMat
    );
    aisle.position.set(ax, midY + 0.14, 0);
    aisle.rotation.x = -slopeAngle;
    g.add(aisle);
  }

  // Upper rim parapet wall (omitted on Lower South slope so concourse overlook stays unobstructed)
  if (!opts.omitRimWall) {
    const rimWall = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(width + 0.4, 1.15, 0.9), -0.57, 0.57, 0.72, 1.04),
      sandstoneMat
    );
    rimWall.position.set(0, rise + 0.52, hd - 0.4);
    g.add(rimWall);
  }

  // Optional recessed VIP loge viewing boxes cut mid-stand
  if (opts.addLoges) {
    for (const lx of [-width * 0.22, width * 0.22]) {
      const loge = new THREE.Group();
      loge.position.set(lx, midY + 0.35, -0.35);
      const frame = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(6.8, 2.5, 2.6), -1.25, 1.25, 0.65, 1.04),
        sandstoneMat
      );
      loge.add(frame);
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.65, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x241910 })
      );
      recess.position.set(0, 0.1, -1.18);
      loge.add(recess);
      g.add(loge);
    }
  }

  // Optional suspended cantilevered sail canopy
  if (opts.addCanopy) {
    const canopy = buildSailCanopy(Math.min(18, width * 0.42), Math.min(12, depth * 0.48), tex);
    canopy.position.set(0, rise * 0.68 + 4.4, depth * 0.08);
    canopy.rotation.x = -slopeAngle * 0.55;
    g.add(canopy);
  }

  // Populate 3D instanced spectator coordinates flush on the bleachers (skipping aisles & VIP loges)
  g.updateMatrixWorld(true);
  const crowdPalette = [
    0xe2c799, 0x9c5530, 0x2f6a7a, 0xc97b2b, 0xded2bd,
    0x78402a, 0x3b4e6b, 0xd49a42, 0x5c6d4e, 0xa83e2f,
  ];
  const rows = Math.max(4, Math.floor(slopeLen / 1.55));
  const spacingX = opts.crowdDensity ?? 1.45;
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const euler = new THREE.Euler(0, opts.rotY, 0);
  dummyQuat.setFromEuler(euler);

  for (let r = 0; r < rows; r++) {
    const frac = (r + 0.5) / rows;
    const localZ = -hd + frac * depth;
    const localY = frontH + frac * riseSpan + 0.04;
    for (let lx = -hw + 2.0; lx <= hw - 2.0; lx += spacingX) {
      if (aisleXs.some((ax) => Math.abs(lx - ax) < 0.85)) continue;
      if (opts.addLoges && Math.abs(frac - 0.5) < 0.16 && (Math.abs(lx + width * 0.22) < 3.8 || Math.abs(lx - width * 0.22) < 3.8)) {
        continue;
      }
      if (Math.random() < 0.14) continue;
      const jitterX = lx + (Math.random() - 0.5) * 0.35;
      dummyPos.set(jitterX, localY, localZ).applyMatrix4(g.matrixWorld);
      const hScale = 0.85 + Math.random() * 0.32;
      dummyScale.set(0.95 + Math.random() * 0.18, hScale, 0.95);
      const m = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale);
      crowdMatrices.push(m);
      crowdColors.push(new THREE.Color(crowdPalette[Math.floor(Math.random() * crowdPalette.length)]));
    }
  }

  return g;
}

/**
 * Wide Overhead Start/Finish Gantry Bridge flanked by twin domed control towers across straightaway.
 */
function buildOverheadStartGantry(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xa2aab6,
    shininess: 48,
  });
  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xede0cf,
    vertexColors: true,
  });

  // North Domed Timing Tower (z = -12.4 -> cleanly clear of track curb) + Slender Open Steel Legs on South side
  const northTower = buildDomedArenaTower(0.88, tex, 0xf5ede2);
  northTower.position.set(0, 0, -12.4);
  g.add(northTower);

  for (const lx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.6, 0.55), metalMat);
    leg.position.set(lx, 4.3, 10.2);
    g.add(leg);
  }
  const footPlinth = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(2.8, 1.1, 1.6), -0.55, 0.55, 0.65, 1.0),
    sandstoneMat
  );
  footPlinth.position.set(0, 0.55, 10.2);
  g.add(footPlinth);

  // Heavy overhead lattice bridge beam spanning Z = -12.4 .. +10.2 at Y = 8.4
  const bridgeDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.35, 24.4), -0.68, 0.68, 0.62, 1.04),
    sandstoneMat
  );
  bridgeDeck.position.set(0, 8.4, -1.1);
  bridgeDeck.castShadow = true;
  g.add(bridgeDeck);

  const trussTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 23.8), metalMat);
  trussTop.position.set(0, 10.1, -1.1);
  g.add(trussTop);

  for (const sx of [-1.6, 1.6]) {
    for (let pz = -10; pz <= 8; pz += 4.5) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.7, 0.28), metalMat);
      strut.position.set(sx, 9.25, pz);
      g.add(strut);
    }
  }

  // Glowing Aurebesh Start/Finish Race Banner on West & East faces of bridge
  for (const faceX of [-2.0, 2.0]) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(14.5, 1.75),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.05,
        side: THREE.DoubleSide,
      })
    );
    banner.position.set(faceX, 8.4, -0.4);
    banner.rotation.y = Math.PI * 0.5;
    g.add(banner);
  }

  // Starting Grid Signal Pod Lamps underneath bridge
  for (const lz of [-4.2, -1.4, 1.4, 4.2]) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    lamp.position.set(-1.5, 7.5, lz);
    g.add(lamp);
  }

  // Checkered Dirt Start/Finish Strip on track surface (polygonOffset avoids track Z-fighting)
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 12.6),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xfef3c7,
      shininess: 14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, 0.11, 0);
  g.add(strip);

  return g;
}

export function getMosEspaHeight(_x: number, _z: number): number {
  // Ground-floor Mos Espa City Plaza and Arena Entrance Foyer sit cleanly at y = 0;
  // elevated spectator seats are reached via Ticket Vendor teleportation.
  return 0;
}

export function buildMosEspaArenaGroup(tex: TextureLibrary): {
  group: THREE.Group;
  lobbyInteriorGroup: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  citizens: CitizenActor[];
  sandMaterial: RustSandMaterialHandle;
} {
  const group = new THREE.Group();
  const lobbyInteriorGroup = new THREE.Group();
  group.add(lobbyInteriorGroup);
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const citizens: CitizenActor[] = [];

  const sandstoneMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xede0cf,
    vertexColors: true,
  });
  const plazaMat = new THREE.MeshLambertMaterial({
    map: tex.cobblestonePaving,
    color: 0xf5ece0,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xa4acb6,
    shininess: 44,
  });

  // Sample the Boonta Eve podrace circuit so canyon walls carve tightly around the entire track
  const trackCurve = createPodraceTrackCurve();
  const trackSamples = trackCurve.getSpacedPoints(320);

  // Expansive 1080x1080 Sculpted Canyon Valley, Stratified Mountain Massifs & Mos Espa Arena Basin
  const floorGeo = applyWorldPlaneUVs(
    new THREE.PlaneGeometry(1080, 1080, 118, 118),
    1080,
    1080,
    TILE_METERS.SAND
  );
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position;
  const fCol = new Float32Array(fPos.count * 3);
  const cSand = new THREE.Color(0xf29f54);
  const cAmber = new THREE.Color(0xe07b34);
  const cTerracotta = new THREE.Color(0xb24f20);
  const cRidge = new THREE.Color(0xcc6528);
  const cTmp = new THREE.Color();

  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vz = fPos.getZ(i) - 180; // center around z = -180 covering z = -720..+360
    fPos.setZ(i, vz);

    // Distance to closest podrace track centerline point (coarse stride-4 then refine locally)
    let minD2 = Infinity;
    let bestIdx = 0;
    for (let s = 0; s < trackSamples.length; s += 4) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestIdx = s;
      }
    }
    const refineStart = Math.max(0, bestIdx - 4);
    const refineEnd = Math.min(trackSamples.length - 1, bestIdx + 4);
    for (let s = refineStart; s <= refineEnd; s++) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    const trackDist = Math.sqrt(minD2);

    // Keep Mos Espa City Plaza, Promenade, Arena Lobby, Grandstands & South Outer Area completely flat at y = 0.
    // NOTE: THREE.MathUtils.smoothstep(x, min, max) requires min < max, so invert via (1 - smoothstep).
    const cityClearX = THREE.MathUtils.smoothstep(Math.abs(vx), 98, 138);
    const cityClearNorth = 1 - THREE.MathUtils.smoothstep(vz, -54, -18);
    const cityClearSouth = THREE.MathUtils.smoothstep(vz, 148, 204);
    const southPlazaMask = Math.max(cityClearX, cityClearNorth, cityClearSouth);
    // Track corridor clearance keeps the dirt circuit completely flat & unobstructed
    const trackClearMask = THREE.MathUtils.smoothstep(trackDist, 12.2, 26.5);
    const arenaBowlMask =
      vx > -104 && vx < 104 && vz > -38 && vz < 156
        ? Math.min(southPlazaMask, THREE.MathUtils.smoothstep(Math.hypot(vx * 0.72, vz - 12), 70, 102))
        : southPlazaMask;
    const canyonMask = trackClearMask * arenaBowlMask;

    // Multi-frequency rocky canyon ridges & stratified mesa terraces
    const ridgeA = Math.sin(vx * 0.017 + vz * 0.013) * 0.5 + 0.5;
    const ridgeB = Math.cos(vx * 0.031 - vz * 0.026) * 0.5 + 0.5;
    const ridgeC = Math.sin(vx * 0.062 + vz * 0.054) * 0.5 + 0.5;
    const rawWall = Math.pow(THREE.MathUtils.clamp((trackDist - 12.5) / 56, 0, 1.35), 0.78);
    let canyonH = rawWall * (34 + ridgeA * 26 + ridgeB * 18 + ridgeC * 8);

    // Massive terraced Ben's Mesa mountain spine filling the interior loop between track legs
    const infieldDist = Math.hypot((vx - 8) * 0.78, (vz + 185) * 0.85);
    if (infieldDist < 126) {
      const infieldFrac = (126 - infieldDist) / 126;
      canyonH = Math.max(canyonH, Math.pow(infieldFrac, 0.88) * (58 + ridgeA * 18 + ridgeB * 10));
    }

    // Towering outer Tatooine mountain amphitheater rim framing the horizon (kept strictly out of Mos Espa south promenade!)
    const radialDist = Math.hypot(vx * 0.88, (vz + 175) * 0.82);
    if (radialDist > 260 && southPlazaMask > 0.001) {
      const rimFrac = THREE.MathUtils.clamp((radialDist - 260) / 195, 0, 1.2);
      canyonH = Math.max(canyonH, Math.pow(rimFrac, 1.15) * (64 + ridgeB * 30 + ridgeA * 20));
    }

    // Apply subtle horizontal sandstone strata stepping to canyon cliffs (authentic Episode I geology)
    const rawH = canyonH * canyonMask;
    const stepSize = 7.5;
    const strataStep = Math.floor(rawH / stepSize) * stepSize;
    const strataFrac = (rawH % stepSize) / stepSize;
    const steppedH =
      rawH > 2.5
        ? strataStep + THREE.MathUtils.smoothstep(strataFrac, 0.15, 0.78) * stepSize
        : rawH;

    // Slight smooth floor undulation far off-track only, keeping track & stadium crisp at 0
    const h = Math.max(0, steppedH);
    fPos.setY(i, h);

    // Stratified desert rock vertex color palette (sand floor -> amber cliffs -> terracotta strata -> bleached ridge)
    if (h < 1.5) {
      cTmp.copy(cSand).multiplyScalar(0.92 + Math.sin(vx * 0.08 + vz * 0.06) * 0.04);
    } else {
      const hNorm = THREE.MathUtils.clamp(h / 58, 0, 1);
      const band = Math.sin(h * 0.42 + ridgeC * 1.4) * 0.5 + 0.5;
      cTmp.copy(cAmber).lerp(cTerracotta, THREE.MathUtils.clamp(band * 0.72 + hNorm * 0.25, 0, 1));
      if (h > 38) {
        cTmp.lerp(cRidge, THREE.MathUtils.smoothstep(h, 38, 68) * 0.52);
      }
      // Subtle ambient occlusion near base of cliffs
      const cliffAO = 0.74 + THREE.MathUtils.smoothstep(h, 1.5, 16) * 0.28;
      cTmp.multiplyScalar(cliffAO);
    }
    fCol[i * 3] = cTmp.r;
    fCol[i * 3 + 1] = cTmp.g;
    fCol[i * 3 + 2] = cTmp.b;
  }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  floorGeo.computeVertexNormals();
  const arenaSandMaterial = createRustCanyonSandMaterial(tex.desertSand, {
    baseColor: 0xffffff,
    vertexColorStrength: 0.88,
    rippleStrength: 0.92,
    sparkleStrength: 0.82,
  });
  const arenaFloor = new THREE.Mesh(floorGeo, arenaSandMaterial.material);
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);

  // Dynamic twin-sun day/night sky dome is managed globally by the engine

  // --------------------------------------------------------------------------
  // GROUND-FLOOR MOS ESPA FULL CITY (y = 0, z = 56..132) + ARENA FOYER (z = 40.5..57)
  // --------------------------------------------------------------------------

  // Arena Foyer Paving leading straight under the South Arena Entrance Arch
  const lobbyFloor = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(16, 0.14, 17.5), -0.07, 0.07, 0.88, 1.02),
      16,
      0.14,
      17.5,
      TILE_METERS.PAVING
    ),
    plazaMat
  );
  lobbyFloor.position.set(0, 0.03, 48.8);
  lobbyFloor.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyFloor);

  // Twin Massive South Stadium Piers flanking the 15m-wide Ground-Floor Arena Lobby
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(19.5, 7.5, 21.0), -3.75, 3.75, 0.52, 1.04),
        19.5,
        7.5,
        21.0,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    pier.position.set(sx * 17.25, 3.75, 46.5);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }
  boxes.push({ minX: -27.5, maxX: -7.2, minZ: 36.0, maxZ: 57.2 });
  boxes.push({ minX: 7.2, maxX: 27.5, minZ: 36.0, maxZ: 57.2 });

  // Vaulted Ceiling Slab bridging above the Ground-Floor Lobby (supporting the y=7.6 Overlook Terrace)
  const terraceBridgeTop = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(51.6, 0.65, 21.2), -0.32, 0.32, 0.82, 1.02),
      51.6,
      0.65,
      21.2,
      TILE_METERS.PAVING
    ),
    plazaMat
  );
  terraceBridgeTop.position.set(0, 7.3, 46.5);
  terraceBridgeTop.receiveShadow = true;
  group.add(terraceBridgeTop);

  // North Pit Wall closing the Arena Lobby back at z = 40.3 + Dark Track-Pit Grille
  const lobbyBackWall = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(16.0, 7.3, 1.0), -3.65, 3.65, 0.56, 1.03),
      16.0,
      7.3,
      1.0,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  lobbyBackWall.position.set(0, 3.65, 40.1);
  lobbyBackWall.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyBackWall);

  const pitArchFrame = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.6, 4.4, 0.6), -2.2, 2.2, 0.65, 1.0),
      5.6,
      4.4,
      0.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  pitArchFrame.position.set(0, 2.2, 40.65);
  lobbyInteriorGroup.add(pitArchFrame);

  const pitDarkGrille = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 3.6, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x18110c })
  );
  pitDarkGrille.position.set(0, 1.9, 40.88);
  lobbyInteriorGroup.add(pitDarkGrille);

  // Monumental South Arena Entrance Pylons & Glowing Aurebesh Marquee at z = 56.8
  for (const sx of [-7.8, 7.8]) {
    const pylon = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(1.1, 1.55, 8.2, 8), -4.1, 4.1, 0.56, 1.05),
      sandstoneMat
    );
    pylon.position.set(sx, 4.1, 56.9);
    pylon.castShadow = true;
    group.add(pylon);
    circles.push({ x: sx, z: 56.9, r: 1.4 });
  }
  const entryMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 1.45, 0.35),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.12,
    })
  );
  entryMarquee.position.set(0, 6.2, 57.1);
  group.add(entryMarquee);

  const lobbyLight = new THREE.PointLight(0xffb866, 18, 22, 1.5);
  lobbyLight.position.set(0, 6.1, 49.0);
  lobbyInteriorGroup.add(lobbyLight);

  // Sleek Low-Profile Safety Cable Guardrail at Front Concourse Overlook (y = 7.6, z = 36.05)
  const railCurb = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(50, 0.24, 0.42), -0.12, 0.12, 0.72, 1.0),
    sandstoneMat
  );
  railCurb.position.set(0, 7.72, 36.05);
  group.add(railCurb);
  for (let px = -24; px <= 24; px += 4) {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.62, 6), metalMat);
    stanchion.position.set(px, 8.02, 36.05);
    group.add(stanchion);
  }
  const safetyCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 48.5, 6), metalMat);
  safetyCable.rotation.z = Math.PI / 2;
  safetyCable.position.set(0, 8.26, 36.05);
  group.add(safetyCable);

  const terraceBackRail = buildBalustradeRun(50.0, tex, 0xe07b34);
  terraceBackRail.position.set(0, 7.72, 56.2);
  group.add(terraceBackRail);

  // Elevated Stepped Bleacher Viewing Risers (West, Center -> y = 9.0) + High Hutt VIP Box (y = 9.8)
  for (const bx of [-15.5, -7.2]) {
    const riserDeck = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.4, 2.4), -0.7, 0.7, 0.68, 1.04),
        5.4,
        1.4,
        2.4,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    riserDeck.position.set(bx, 8.3, 37.4);
    riserDeck.receiveShadow = true;
    group.add(riserDeck);

    const bCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.2, 6), metalMat);
    bCable.rotation.z = Math.PI / 2;
    bCable.position.set(bx, 9.52, 36.25);
    group.add(bCable);
    for (const sx of [-2.4, 0, 2.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.56, 6), metalMat);
      post.position.set(bx + sx, 9.26, 36.25);
      group.add(post);
    }
  }

  // Hutt VIP Sky-Box Raised Platform (y = 9.8) + Canopy lifted cleanly above sightline
  const vipDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.6, 2.2, 2.6), -1.1, 1.1, 0.68, 1.05),
      5.6,
      2.2,
      2.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  vipDeck.position.set(5.5, 8.7, 37.5);
  group.add(vipDeck);

  const vipCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.4, 6), metalMat);
  vipCable.rotation.z = Math.PI / 2;
  vipCable.position.set(5.5, 10.32, 36.25);
  group.add(vipCable);

  const vipCanopy = buildStreetCanopy(6.2, 3.8, tex, 0xd97706);
  vipCanopy.position.set(5.5, 13.7, 37.8);
  group.add(vipCanopy);

  // Sky-Rim Crest Observation Box (Very Top of Arena, y = 18.2, widened for dual seats & podiums)
  const rimBoxDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 3.0, 3.4), -1.5, 1.5, 0.62, 1.05),
      5.4,
      3.0,
      3.4,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  rimBoxDeck.position.set(-34.5, 16.7, 41.8);
  rimBoxDeck.rotation.y = 0.28;
  group.add(rimBoxDeck);
  const rimCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  rimCable.rotation.z = Math.PI / 2;
  rimCable.position.set(-34.92, 18.75, 40.25);
  rimCable.rotation.y = 0.28;
  group.add(rimCable);

  // East Wing Terrace Balcony Box (Upper Wing, y = 13.2, widened for dual seats & podiums)
  const eastBoxDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 2.2, 3.2), -1.1, 1.1, 0.62, 1.05),
      5.4,
      2.2,
      3.2,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  eastBoxDeck.position.set(35.0, 12.1, 40.2);
  eastBoxDeck.rotation.y = -0.26;
  group.add(eastBoxDeck);
  const eastCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  eastCable.rotation.z = Math.PI / 2;
  eastCable.position.set(34.6, 13.74, 38.7);
  eastCable.rotation.y = -0.26;
  group.add(eastCable);

  // Front Row Trackside Pit-Rail Deck (y = 1.5, widened for dual seats & podiums)
  const frontRowDeck = new THREE.Mesh(
    applyWorldBoxUVs(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.5, 2.6), -0.75, 0.75, 0.62, 1.04),
      5.4,
      1.5,
      2.6,
      TILE_METERS.STONE_WALL
    ),
    sandstoneMat
  );
  frontRowDeck.position.set(6.0, 0.75, 24.0);
  frontRowDeck.receiveShadow = true;
  group.add(frontRowDeck);
  const frontRowCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  frontRowCable.rotation.z = Math.PI / 2;
  frontRowCable.position.set(6.0, 2.02, 22.8);
  group.add(frontRowCable);

  // Dual-Seat Luxury Spectator Booths across all 6 tiers (2 side-by-side non-overlapping seats!)
  const seatCushionMat = new THREE.MeshPhongMaterial({ color: 0x7c2d12, shininess: 22 });
  const seatFrameMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x9098a2,
    shininess: 44,
  });
  const seatAccentAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const seatAccentCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const seatAccentOrange = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  MOS_ESPA_SEATS.forEach((s) => {
    const booth = new THREE.Group();
    booth.position.set(s.x, s.y, s.z);
    booth.rotation.y = s.lookYaw;
    group.add(booth);

    // Wide structural bench plinth supporting both seats + center divider
    const totalW = SEAT_SLOT_SPACING + 1.15;
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.24, 0.88), seatFrameMat);
    basePlinth.position.set(0, 0.12, 0.08);
    booth.add(basePlinth);

    // Center dividing armrest console between Seat 1 and Seat 2
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.72), seatFrameMat);
    divider.position.set(0, 0.42, 0.1);
    booth.add(divider);

    const accentMat =
      s.id === 'seat_top_rim' || s.id === 'seat_vip_box'
        ? seatAccentAmber
        : s.id === 'seat_front_row'
        ? seatAccentOrange
        : seatAccentCyan;

    // Two distinct contoured bucket seats aligned with getSeatSlotTransform(s, 0/1)
    ([0, 1] as const).forEach((slotIdx) => {
      const tf = getSeatSlotTransform(s, slotIdx);
      const localX = slotIdx === 0 ? -SEAT_SLOT_SPACING * 0.5 : SEAT_SLOT_SPACING * 0.5;
      void tf;

      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.64), seatCushionMat);
      seatPan.position.set(localX, 0.31, 0.02);
      booth.add(seatPan);

      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.14), seatCushionMat);
      seatBack.position.set(localX, 0.64, 0.32);
      seatBack.rotation.x = -0.14;
      booth.add(seatBack);

      // Subtle glowing seat-edge rim strip so both seat positions read clearly
      const slotGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.04, 0.06),
        slotIdx === 0 ? accentMat : seatAccentCyan
      );
      slotGlow.position.set(localX, 0.96, 0.36);
      booth.add(slotGlow);
    });
  });

  // Clean Procedural Signboard Helper for Arena Lobby Kiosks (right-side-up, high-contrast PS2 neon)
  const makeLobbyKioskSignTex = (
    title: string,
    subtitle: string,
    accentHex: string,
    bgHex: string
  ): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, 224, 96);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(title, 128, 52);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(subtitle, 128, 92);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  const buildArenaLobbyKiosk = (opts: {
    x: number;
    z: number;
    yaw: number;
    title: string;
    subtitle: string;
    accentCss: string;
    bgCss: string;
    accentHex: number;
    npcVariant: 'noble_teal' | 'lady_teal';
  }) => {
    const kiosk = new THREE.Group();
    kiosk.position.set(opts.x, 0, opts.z);
    kiosk.rotation.y = opts.yaw;
    lobbyInteriorGroup.add(kiosk);

    // Front Service Counter (z = +0.58, height = 1.04) leaving clear standing alcove behind it for the NPC!
    const counterBody = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(3.2, 1.0, 0.84), -0.5, 0.5, 0.58, 1.02),
        3.2,
        1.0,
        0.84,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    counterBody.position.set(0, 0.5, 0.58);
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    kiosk.add(counterBody);

    const counterTop = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.45, 0.12, 1.02), 3.45, 0.12, 1.02, TILE_METERS.METAL),
      metalMat
    );
    counterTop.position.set(0, 1.04, 0.58);
    counterTop.castShadow = true;
    kiosk.add(counterTop);

    // Glowing Recessed Counter Edge Trim & Interactive Holo-Terminal Display
    const trimMat = new THREE.MeshBasicMaterial({ color: opts.accentHex });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 0.06), trimMat);
    frontTrim.position.set(0, 0.9, 1.01);
    kiosk.add(frontTrim);

    const termBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.42), metalMat);
    termBase.position.set(0.95, 1.19, 0.62);
    kiosk.add(termBase);
    const termScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.34),
      new THREE.MeshBasicMaterial({ color: opts.accentHex, side: THREE.DoubleSide })
    );
    termScreen.position.set(0.95, 1.44, 0.68);
    termScreen.rotation.x = -0.35;
    kiosk.add(termScreen);

    // Rear Sandstone Backdrop Alcove Wall (z = -0.95) & Side Counter Returns
    const backWall = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(3.4, 3.2, 0.28), -1.6, 1.6, 0.56, 1.04),
        3.4,
        3.2,
        0.28,
        TILE_METERS.STONE_WALL
      ),
      sandstoneMat
    );
    backWall.position.set(0, 1.6, -0.96);
    backWall.receiveShadow = true;
    kiosk.add(backWall);

    for (const sx of [-1.56, 1.56]) {
      const sideLow = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(0.28, 1.04, 1.42), 0.28, 1.04, 1.42, TILE_METERS.STONE_WALL),
        sandstoneMat
      );
      sideLow.position.set(sx, 0.52, -0.22);
      kiosk.add(sideLow);

      const frontPillar = new THREE.Mesh(
        applyWorldBoxUVs(
          bakeVerticalAO(new THREE.BoxGeometry(0.28, 3.2, 0.28), -1.6, 1.6, 0.6, 1.03),
          0.28,
          3.2,
          0.28,
          TILE_METERS.STONE_WALL
        ),
        sandstoneMat
      );
      frontPillar.position.set(sx, 1.6, 0.88);
      frontPillar.castShadow = true;
      kiosk.add(frontPillar);
    }

    // Solid Overhead Kiosk Canopy Valance + Front-Facing Illuminated Signboard
    const roofSlab = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(3.68, 0.42, 2.28), 3.68, 0.42, 2.28, TILE_METERS.STONE_WALL),
      sandstoneMat
    );
    roofSlab.position.set(0, 3.32, -0.02);
    roofSlab.castShadow = true;
    kiosk.add(roofSlab);

    const signTex = makeLobbyKioskSignTex(opts.title, opts.subtitle, opts.accentCss, opts.bgCss);
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(3.18, 1.18, 0.16), metalMat);
    signFrame.position.set(0, 3.38, 1.14);
    kiosk.add(signFrame);
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(3.04, 1.04),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signFace.position.set(0, 3.38, 1.23);
    kiosk.add(signFace);

    // Vendor NPC standing cleanly behind the front counter (z = -0.32, facing +Z toward players!)
    const npc =
      opts.npcVariant === 'lady_teal'
        ? buildTwilekCitizenNPC(tex, 'rutian_blue')
        : buildCitizenNPC(tex, opts.npcVariant);
    npc.group.position.set(-0.22, 0, -0.32);
    npc.group.rotation.y = 0;
    kiosk.add(npc.group);

    addGroundContactShadow(kiosk, tex.blobShadow, 2.0, 1.45, 0.54, 0.024);
    circles.push({ x: opts.x, z: opts.z, r: 1.75 });
  };

  // Single Ground-Floor Podrace Betting Stand inside Arena Lobby Left (-4.6, 0, 49.5)
  buildArenaLobbyKiosk({
    x: -4.6,
    z: 49.5,
    yaw: 0.24,
    title: 'PODRACE BETS',
    subtitle: 'ODDS & WAGERING TERMINAL',
    accentCss: '#38bdf8',
    bgCss: '#0c1926',
    accentHex: 0x38bdf8,
    npcVariant: 'noble_teal',
  });

  // Single Ground-Floor Arena Box Office Ticket Booth inside Arena Lobby Right (+4.6, 0, 49.5)
  buildArenaLobbyKiosk({
    x: 4.6,
    z: 49.5,
    yaw: -0.24,
    title: 'ARENA TICKETS',
    subtitle: 'GRANDSTAND BOX OFFICE',
    accentCss: '#fbbf24',
    bgCss: '#231509',
    accentHex: 0xfbbf24,
    npcVariant: 'lady_teal',
  });

  // Expanded Full-City Mos Espa District (Boulevard, Cross-Streets, Fountain Plaza, Watto's, Cantina, Armory & Rowhouses)
  populateMosEspaCityDistrict({
    group,
    lobbyInteriorGroup,
    tex,
    boxes,
    circles,
    citizens,
    buildTaxiStand,
  });

  // --------------------------------------------------------------------------
  // MASSIVE REFERENCE-DRIVEN GRANDSTAND TIERS + CLIFF SPIRES + DOMED TOWERS
  // --------------------------------------------------------------------------
  const crowdMatrices: THREE.Matrix4[] = [];
  const crowdColors: THREE.Color[] = [];

  // 1. Lower South Grandstand Slope (z = 24.4..35.6, cleanly 2.5m+ behind track curb & flush below y=7.6!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 54,
        depth: 11.2,
        rise: 6.7,
        pos: new THREE.Vector3(0, 0, 30.0),
        rotY: 0,
        crowdDensity: 1.55,
        omitRimWall: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 2. Flanking South-West & South-East High Grandstand Wings (cleanly outside Lower South & track!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(-46, 0, 38),
        rotY: 0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(46, 0, 38),
        rotY: -0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 3. Towering Opposite North Cliff-Carved Grandstand Sections (facing South toward player seats!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(-35, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(23, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 24,
        depth: 18,
        rise: 17.5,
        pos: new THREE.Vector3(66, 0, -23),
        rotY: Math.PI - 0.45,
        crowdDensity: 1.75,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 4. Rocky Sandstone Cliff Spires Cleaving the Grandstands
  const centerCliff = buildCliffSpire(15, 25, 16, tex);
  centerCliff.position.set(-6.5, 0, -12.5);
  group.add(centerCliff);

  const eastCliff = buildCliffSpire(14, 24, 15, tex);
  eastCliff.position.set(49, 0, -11);
  group.add(eastCliff);

  const westCliff = buildCliffSpire(16, 26, 16, tex);
  westCliff.position.set(-68, 0, -13);
  group.add(westCliff);

  for (const sx of [-31.5, 31.5]) {
    const shoulder = buildCliffSpire(9, 9.2, 10, tex);
    shoulder.position.set(sx, 0, 34.0);
    group.add(shoulder);
  }

  // 5. Rounded White/Sandstone Domed VIP & Control Towers seated solidly atop cliff peaks & stadium rim
  [
    { x: -6.5, y: 22.0, z: -13.5, s: 1.15 },
    { x: 0.5, y: 19.0, z: -14.5, s: 0.82 },
    { x: 49.0, y: 21.0, z: -12.0, s: 1.05 },
    { x: -38.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: 24.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: -52.5, y: 15.0, z: 45.5, s: 0.85 },
    { x: 52.5, y: 15.0, z: 45.5, s: 0.85 },
  ].forEach((t) => {
    const tower = buildDomedArenaTower(t.s, tex, 0xf29f54);
    tower.position.set(t.x, t.y, t.z);
    group.add(tower);
  });

  // 6. Wide Overhead Start/Finish Gantry Bridge spanning main dirt straightaway at (-2, 0, 14.5)
  const startGantry = buildOverheadStartGantry(tex);
  startGantry.position.set(-2, 0, 14.5);
  group.add(startGantry);

  // 7. Single-Draw-Call InstancedMesh Packing ~2,000 Animated-Color Spectators Across All Tiers
  if (crowdMatrices.length > 0) {
    const specGeo = new THREE.CylinderGeometry(0.16, 0.27, 0.92, 5);
    specGeo.translate(0, 0.46, 0);
    const specMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const crowdInst = new THREE.InstancedMesh(specGeo, specMat, crowdMatrices.length);
    crowdMatrices.forEach((mat, i) => {
      crowdInst.setMatrixAt(i, mat);
      crowdInst.setColorAt(i, crowdColors[i]);
    });
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    group.add(crowdInst);
  }

  // --------------------------------------------------------------------------
  // BOONTA EVE CLASSIC CANYON LANDMARKS (Episode I: Mushroom Mesa, Arch Canyon,
  // Beggar's Canyon, Service Ramp, Ben's Mesa & Towering Stratified Mountain Walls)
  // --------------------------------------------------------------------------
  const canyonRockMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xd8c4ad,
    vertexColors: true,
  });
  const canyonCapMat = new THREE.MeshLambertMaterial({
    map: tex.stoneWallArcade,
    color: 0xeadbc8,
    vertexColors: true,
  });

  // Helper: Iconic Mushroom Mesa bulbous rock pillar (narrow eroded column + wide overhanging cap)
  const buildMushroomPillar = (height: number, capRadius: number) => {
    const m = new THREE.Group();
    const stalkH = height * 0.72 + 2.4;
    const stalk = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(capRadius * 0.36, capRadius * 0.58, stalkH, 8),
          -stalkH * 0.5,
          stalkH * 0.5,
          0.48,
          0.96
        ),
        capRadius * 0.47,
        stalkH,
        TILE_METERS.STONE_WALL
      ),
      canyonRockMat
    );
    stalk.position.y = height * 0.36 - 1.2;
    stalk.castShadow = true;
    stalk.receiveShadow = true;
    m.add(stalk);

    const cap = new THREE.Mesh(
      applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(capRadius * 0.88, capRadius * 1.12, height * 0.28, 9),
          -height * 0.14,
          height * 0.14,
          0.66,
          1.08
        ),
        capRadius,
        height * 0.28,
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    cap.position.y = height * 0.78;
    cap.scale.set(1.06, 0.85, 0.94);
    cap.castShadow = true;
    cap.receiveShadow = true;
    m.add(cap);

    const crown = new THREE.Mesh(
      applyTriplanarWorldUVs(
        bakeVerticalAO(new THREE.DodecahedronGeometry(capRadius * 0.72, 0), -capRadius * 0.72, capRadius * 0.72, 0.72, 1.06),
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    crown.scale.set(1.2, 0.42, 1.1);
    crown.position.y = height * 0.90;
    m.add(crown);
    return m;
  };

  // Helper: Multi-tiered Jagged Canyon Mountain Peak with red-ochre strata (strict radial & Y overlap)
  const buildMountainPeak = (sx: number, sy: number, sz: number) => {
    const p = new THREE.Group();
    const tiers: [number, number, number, number][] = [
      // [botScale, hFrac, yFrac, topScale] — each tier overlaps >= 0.08*sy below & stays narrower than tier below
      [1.04, 0.40, 0.14, 0.78],
      [0.70, 0.36, 0.44, 0.54],
      [0.48, 0.32, 0.70, 0.36],
      [0.30, 0.26, 0.91, 0.19],
    ];
    tiers.forEach(([botScale, hFrac, yFrac, topScale], idx) => {
      const geo = applyWorldCylinderUVs(
        bakeVerticalAO(
          new THREE.CylinderGeometry(sx * topScale, sx * botScale, sy * hFrac, 7),
          -sy * hFrac * 0.5,
          sy * hFrac * 0.5,
          0.52 + idx * 0.08,
          1.06
        ),
        sx * botScale * 0.88,
        sy * hFrac,
        TILE_METERS.STONE_WALL
      );
      const tier = new THREE.Mesh(geo, idx % 2 === 0 ? canyonRockMat : canyonCapMat);
      tier.position.set(idx % 2 === 0 ? 0 : sx * 0.035, sy * yFrac, idx % 2 === 0 ? 0 : -sz * 0.025);
      tier.scale.set(1, 1, sz / sx);
      tier.rotation.y = idx * 0.65;
      tier.castShadow = false;
      tier.receiveShadow = true;
      p.add(tier);
    });
    return p;
  };

  // 1. Arch Canyon & Natural Sandstone Bridges spanning cleanly perpendicular to the track
  [
    { t: 0.205, span: 28, h: 24 }, // Diablo Cut Arch
    { t: 0.255, span: 29, h: 26 }, // Arch Canyon North Bridge
    { t: 0.315, span: 27, h: 23 }, // Arch Canyon Twin Span
    { t: 0.37, span: 27, h: 24 },  // Beggar's Canyon Gorge Arch
    { t: 0.625, span: 29, h: 24 }, // Canyon Dune Turn Entry Arch
    { t: 0.78, span: 28, h: 22 },  // Jett's Chute Canyon Arch
  ].forEach((a) => {
    const pt = trackCurve.getPointAt(a.t);
    const tan = trackCurve.getTangentAt(a.t).normalize();
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(pt.x, 0, pt.z);
    arch.rotation.y = Math.atan2(tan.x, tan.z);
    group.add(arch);
  });

  // 2. Anakin's famous Episode I Service Ramp cliff shelf branching off Arch Canyon (t ≈ 0.275)
  {
    const pt = trackCurve.getPointAt(0.275);
    const tan = trackCurve.getTangentAt(0.275).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const ramp = new THREE.Mesh(
      applyWorldBoxUVs(
        bakeVerticalAO(new THREE.BoxGeometry(5.2, 1.4, 24.0), -0.7, 0.7, 0.6, 1.05),
        5.2,
        1.4,
        24.0,
        TILE_METERS.STONE_WALL
      ),
      canyonCapMat
    );
    ramp.position.set(pt.x + rVec.x * 11.5, 4.2, pt.z + rVec.z * 11.5);
    ramp.rotation.y = Math.atan2(tan.x, tan.z);
    ramp.rotation.x = -0.34;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    group.add(ramp);
  }

  // Helper: ensure canyon rock pillars/spires never clip into Mos Espa full city, grandstands, or south wall/gate
  const isInsidePromenadeKeepout = (px: number, pz: number, radiusPad: number) =>
    Math.abs(px) < 88 + radiusPad && pz > -24 - radiusPad && pz < 142 + radiusPad;

  // 3. Mushroom Mesa rock pillars flanking Turn 1 / Mushroom Mesa sector (t ≈ 0.08..0.16)
  [
    { t: 0.075, side: -1, dist: 19, h: 22, r: 7.2 },
    { t: 0.095, side: 1, dist: 21, h: 28, r: 8.8 },
    { t: 0.115, side: -1, dist: 20, h: 25, r: 7.6 },
    { t: 0.132, side: 1, dist: 23, h: 32, r: 9.4 },
    { t: 0.148, side: -1, dist: 24, h: 27, r: 8.1 },
    { t: 0.165, side: 1, dist: 22, h: 24, r: 7.4 },
    { t: 0.905, side: -1, dist: 22, h: 26, r: 7.8 },
  ].forEach((mp) => {
    const pt = trackCurve.getPointAt(mp.t);
    const tan = trackCurve.getTangentAt(mp.t).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const wx = pt.x + rVec.x * mp.side * mp.dist;
    const wz = pt.z + rVec.z * mp.side * mp.dist;
    if (isInsidePromenadeKeepout(wx, wz, mp.r + 4)) return;
    const pillar = buildMushroomPillar(mp.h, mp.r);
    pillar.position.set(wx, -0.5, wz);
    group.add(pillar);
  });

  // 4. Steep Canyon Cliff Spires hugging both sides of Beggar's Canyon, Jett's Chute, & Coil
  const canyonWallTs = [
    0.18, 0.22, 0.28, 0.34, 0.39, 0.43, 0.47, 0.61, 0.65, 0.70, 0.74, 0.79, 0.83, 0.92,
  ];
  canyonWallTs.forEach((ct, idx) => {
    const pt = trackCurve.getPointAt(ct);
    const tan = trackCurve.getTangentAt(ct).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    for (const side of [-1, 1] as const) {
      // Leave extra width on inner bend of Canyon Dune Turn for Tusken cliff ledges
      const extraDist = ct > 0.63 && ct < 0.72 ? 29 : 21 + ((idx + (side > 0 ? 1 : 0)) % 3) * 4.5;
      const sx = 12 + ((idx * 3) % 6);
      const sy = 28 + ((idx * 7 + (side > 0 ? 5 : 0)) % 24);
      const sz = 14 + ((idx * 5) % 8);
      const wx = pt.x + rVec.x * side * extraDist;
      const wz = pt.z + rVec.z * side * extraDist;
      if (isInsidePromenadeKeepout(wx, wz, Math.max(sx, sz) + 4)) continue;
      const peak = buildMountainPeak(sx, sy, sz);
      peak.position.set(wx, -1.0, wz);
      group.add(peak);
    }
  });

  // 5. Iconic Monumental Ben's Mesa massif & Distant Mountain Amphitheater Range
  [
    // Central Ben's Mesa towering canyon core
    { x: 18, z: -175, sx: 64, sy: 76, sz: 56 },
    { x: -38, z: -162, sx: 44, sy: 62, sz: 38 },
    { x: 74, z: -186, sx: 48, sy: 66, sz: 42 },
    { x: 14, z: -242, sx: 42, sy: 58, sz: 38 },
    // East / North / West outer towering canyon mountain backdrop
    { x: 312, z: -120, sx: 54, sy: 84, sz: 62 },
    { x: 324, z: -248, sx: 58, sy: 88, sz: 56 },
    { x: 245, z: -388, sx: 62, sy: 82, sz: 52 },
    { x: 118, z: -458, sx: 70, sy: 92, sz: 48 },
    { x: -32, z: -472, sx: 72, sy: 96, sz: 50 },
    { x: -175, z: -460, sx: 64, sy: 90, sz: 48 },
    { x: -292, z: -392, sx: 56, sy: 86, sz: 52 },
    { x: -316, z: -245, sx: 58, sy: 88, sz: 64 },
    { x: -298, z: -98, sx: 54, sy: 78, sz: 56 },
    { x: -236, z: 22, sx: 44, sy: 56, sz: 42 },
    // Frame the skyline behind the North Grandstands directly visible from every seat!
    { x: -112, z: -88, sx: 38, sy: 54, sz: 34 },
    { x: 128, z: -68, sx: 36, sy: 52, sz: 32 },
  ].forEach((m) => {
    const peak = m.sy > 60 ? buildMountainPeak(m.sx, m.sy, m.sz) : buildMesaButte(m.sx, m.sy, m.sz, tex);
    peak.position.set(m.x, -1.0, m.z);
    group.add(peak);
  });

  // Metal girder stadium floodlights flanking concourse overlook
  for (const fx of [-28.5, 28.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.5, 0.65), metalMat);
    tower.position.set(fx, 5.75, 35.2);
    group.add(tower);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
    bulb.position.set(fx, 11.4, 34.8);
    group.add(bulb);
  }

  return { group, lobbyInteriorGroup, circles, boxes, citizens, sandMaterial: arenaSandMaterial };
}
