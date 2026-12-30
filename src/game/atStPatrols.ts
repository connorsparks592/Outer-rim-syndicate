import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { getJundlandHeight } from './wastesAndArena';
import { createStarWarsCharacter, makeBlobShadow, type JointedActorRig } from './actors';
import {
  buildSampledCaravanLoop,
  sampleClosedCaravanLoop,
  type SampledCaravanLoop,
} from './banthaCaravans';
import type { GlbSlotAssignment } from './glbStore';
import {
  createGlbCharacterRigInstance,
  loadE11BlasterInstance,
  type GlbBlasterInstance,
  type GlbCharacterInstance,
} from './glbLoader';

/**
 * Canonical Imperial AT-ST All-Terrain Scout Transport height (feet to top of head hatch).
 */
export const AT_ST_BASE_HEIGHT_M = 8.1;
export const AT_ST_TROOPER_HEIGHT_M = 1.82;

export interface AtStTrooperOffsetDef {
  side: number;
  forward: number;
}

export interface AtStPatrolRouteDef {
  id: string;
  label: string;
  /** Ground patrol speed in meters per second. */
  speedMps: number;
  /** Starting fraction (0..1) around the closed loop. */
  initialFraction: number;
  /** Escort Stormtrooper formation offsets relative to the AT-ST (+forward, +right). */
  escortOffsets: ReadonlyArray<AtStTrooperOffsetDef>;
  /** Closed-loop XZ waypoints across the Jundland Wastes. */
  waypoints: ReadonlyArray<readonly [number, number]>;
}

/**
 * Four distinct Imperial AT-ST + Stormtrooper escort patrols spread across the
 * 1400m x 1400m Jundland Wastes (kept clear of landmarks, mesas, and walls).
 */
export const AT_ST_PATROL_ROUTES: readonly AtStPatrolRouteDef[] = [
  {
    id: 'imperial_highway_sweep',
    label: 'South Highway AT-ST Patrol',
    speedMps: 2.35,
    initialFraction: 0.05,
    escortOffsets: [
      { side: -3.9, forward: -1.6 },
      { side: 3.9, forward: -1.6 },
      { side: 0.0, forward: -5.4 },
    ],
    waypoints: [
      [74, 14],
      [136, -34],
      [152, -116],
      [94, -158],
      [68, -70],
    ],
  },
  {
    id: 'relay_ridge_garrison',
    label: 'Northeast Relay AT-ST Garrison',
    speedMps: 2.25,
    initialFraction: 0.24,
    escortOffsets: [
      { side: -4.1, forward: -1.4 },
      { side: 4.1, forward: -1.4 },
      { side: 0.0, forward: -5.5 },
      { side: 0.0, forward: 5.0 },
    ],
    waypoints: [
      [268, -225],
      [348, -248],
      [398, -328],
      [285, -388],
      [228, -295],
    ],
  },
  {
    id: 'western_dune_perimeter',
    label: 'Western Dune Sea AT-ST Patrol',
    speedMps: 2.4,
    initialFraction: 0.42,
    escortOffsets: [
      { side: -3.9, forward: -1.8 },
      { side: 3.9, forward: -1.8 },
      { side: 0.0, forward: -5.4 },
    ],
    waypoints: [
      [-215, -248],
      [-318, -268],
      [-368, -342],
      [-256, -372],
      [-185, -310],
    ],
  },
  {
    id: 'cartel_perimeter_watch',
    label: 'Southwest Canyon AT-ST Watch',
    speedMps: 2.3,
    initialFraction: 0.68,
    escortOffsets: [
      { side: -3.9, forward: -1.6 },
      { side: 3.9, forward: -1.6 },
      { side: 0.0, forward: -5.4 },
    ],
    waypoints: [
      [-168, 128],
      [-228, 186],
      [-184, 298],
      [-94, 266],
      [-108, 168],
    ],
  },
];

interface ProceduralAtStRig {
  group: THREE.Group;
  hipGroup: THREE.Group;
  headGroup: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  blobShadow: THREE.Mesh;
}

/**
 * Dreamcast/PS2-era sculpted Imperial AT-ST walker fallback with reverse-jointed
 * articulated legs, swivel command cabin, twin chin blasters, side pods, and blob shadow.
 * Faces +Z in local space.
 */
function buildProceduralAtSt(tex: TextureLibrary): ProceduralAtStRig {
  const group = new THREE.Group();
  group.name = 'procedural_at_st';

  const armorMat = new THREE.MeshPhongMaterial({
    color: 0x8f98a2,
    map: tex.metalPlating,
    specular: 0x3b424c,
    shininess: 28,
  });
  const trimMat = new THREE.MeshLambertMaterial({
    color: 0x525b66,
    map: tex.metalPlating,
  });
  const jointMat = new THREE.MeshPhongMaterial({
    color: 0x2c3239,
    specular: 0x4b5563,
    shininess: 32,
  });
  const viewportGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
  });
  const viewportSlitMat = new THREE.MeshLambertMaterial({
    color: 0x11151b,
  });

  // Soft grounded blob shadow under the walker footprint
  const blobShadow = makeBlobShadow(tex.blobShadow, 3.6);
  blobShadow.position.y = 0.06;
  group.add(blobShadow);

  // Pelvis / hip assembly at y = 4.45m
  const hipGroup = new THREE.Group();
  hipGroup.position.set(0, 4.45, 0);
  group.add(hipGroup);

  const pelvisCore = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 1.45), trimMat);
  hipGroup.add(pelvisCore);

  const hipAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.55, 10), jointMat);
  hipAxle.rotation.z = Math.PI / 2;
  hipGroup.add(hipAxle);

  // Swivel command head cabin
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.48, 0.05);
  hipGroup.add(headGroup);

  const neckRing = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.34, 10), jointMat);
  neckRing.position.y = 0.17;
  headGroup.add(neckRing);

  // Lower cabin chassis
  const lowerCabin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 2.55), armorMat);
  lowerCabin.position.set(0, 0.92, 0.05);
  headGroup.add(lowerCabin);

  // Sloped upper armored hood
  const upperCabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.15, 2.15), armorMat);
  upperCabin.position.set(0, 1.98, -0.08);
  headGroup.add(upperCabin);

  // Forward sloped armored face plate
  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.55, 0.38), armorMat);
  facePlate.position.set(0, 1.66, 1.12);
  facePlate.rotation.x = -0.18;
  headGroup.add(facePlate);

  // Viewport brow armor & recessed glowing command slits
  for (const sx of [-0.52, 0.52]) {
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.24), trimMat);
    shutter.position.set(sx, 2.02, 1.24);
    shutter.rotation.x = -0.35;
    headGroup.add(shutter);

    const slitBg = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.08), viewportSlitMat);
    slitBg.position.set(sx, 1.82, 1.24);
    slitBg.rotation.x = -0.18;
    headGroup.add(slitBg);

    const slitGlow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.04), viewportGlowMat);
    slitGlow.position.set(sx, 1.81, 1.28);
    slitGlow.rotation.x = -0.18;
    headGroup.add(slitGlow);
  }

  // Forward forehead sensor bar
  const noseVent = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.18), trimMat);
  noseVent.position.set(0, 1.25, 1.32);
  headGroup.add(noseVent);

  // Top commander hatch + comms antenna
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.18, 8), trimMat);
  hatch.position.set(0, 2.64, -0.15);
  headGroup.add(hatch);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.05, 6), jointMat);
  antenna.position.set(-0.78, 3.0, -0.75);
  headGroup.add(antenna);

  // Rear cooling vent pack
  const rearPack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.32, 0.58), trimMat);
  rearPack.position.set(0, 1.48, -1.32);
  headGroup.add(rearPack);

  const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.06), viewportGlowMat);
  ventGlow.position.set(0, 1.18, -1.62);
  headGroup.add(ventGlow);

  // Twin chin-mounted medium blaster cannons
  const chinMount = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.55), jointMat);
  chinMount.position.set(0, 0.46, 1.36);
  headGroup.add(chinMount);

  for (const sx of [-0.24, 0.24]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.35, 7), jointMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(sx, 0.44, 2.02);
    headGroup.add(barrel);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 7), trimMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(sx, 0.44, 2.65);
    headGroup.add(tip);
  }

  // Side weapon pods: left twin light blaster, right concussion grenade launcher
  const leftPod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.85), trimMat);
  leftPod.position.set(-1.38, 1.38, 0.22);
  headGroup.add(leftPod);
  for (const sy of [-0.11, 0.11]) {
    const sideGun = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.92, 6), jointMat);
    sideGun.rotation.x = Math.PI / 2;
    sideGun.position.set(-1.42, 1.38 + sy, 0.95);
    headGroup.add(sideGun);
  }

  const rightPod = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.88), trimMat);
  rightPod.position.set(1.4, 1.38, 0.2);
  headGroup.add(rightPod);
  const launcherTube = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.35), jointMat);
  launcherTube.position.set(1.4, 1.38, 0.78);
  headGroup.add(launcherTube);

  // Reverse-jointed bipedal chicken-walker leg builder
  const buildLeg = (sideSign: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(sideSign * 1.15, 0, 0);
    hipGroup.add(hip);

    const hipDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.42, 8), armorMat);
    hipDrum.rotation.z = Math.PI / 2;
    hip.add(hipDrum);

    // Upper femur angled rearward to iconic AT-ST reverse knee
    const upperLen = 2.45;
    const upperStrut = new THREE.Mesh(new THREE.BoxGeometry(0.38, upperLen, 0.44), armorMat);
    upperStrut.position.set(sideSign * 0.08, -upperLen * 0.42, -0.58);
    upperStrut.rotation.x = 0.46;
    hip.add(upperStrut);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 6), jointMat);
    piston.position.set(sideSign * 0.22, -1.02, -0.32);
    piston.rotation.x = 0.42;
    hip.add(piston);

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(sideSign * 0.08, -2.06, -1.08);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 8), jointMat);
    kneeCap.rotation.z = Math.PI / 2;
    knee.add(kneeCap);

    // Lower shin angled forward to ankle
    const lowerLen = 2.55;
    const lowerStrut = new THREE.Mesh(new THREE.BoxGeometry(0.3, lowerLen, 0.34), armorMat);
    lowerStrut.position.set(0, -lowerLen * 0.43, 0.54);
    lowerStrut.rotation.x = -0.44;
    knee.add(lowerStrut);

    const ankleGuard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), trimMat);
    ankleGuard.position.set(0, -1.96, 1.0);
    knee.add(ankleGuard);

    // Ankle & wide 3-toed armored walker foot (rests at y = 0 in neutral pose)
    const ankle = new THREE.Group();
    ankle.position.set(0, -2.24, 1.08);
    knee.add(ankle);

    const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.88), armorMat);
    footPad.position.set(0, -0.02, 0.14);
    ankle.add(footPad);

    for (const toeX of [-0.28, 0, 0.28]) {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.46), trimMat);
      toe.position.set(toeX, -0.06, 0.62);
      ankle.add(toe);
    }
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.42), trimMat);
    heel.position.set(0, -0.06, -0.34);
    ankle.add(heel);

    return { hip, knee, ankle };
  };

  const left = buildLeg(-1);
  const right = buildLeg(1);

  return {
    group,
    hipGroup,
    headGroup,
    leftHip: left.hip,
    leftKnee: left.knee,
    leftAnkle: left.ankle,
    rightHip: right.hip,
    rightKnee: right.knee,
    rightAnkle: right.ankle,
    blobShadow,
  };
}

function buildEscortStormtrooperProcedural(tex: TextureLibrary): JointedActorRig {
  return createStarWarsCharacter(
    {
      archetype: 'stormtrooper',
      primaryColor: 0xe5e7eb,
      secondaryColor: 0x1e242b,
      accentColor: 0x374151,
      clothColor: 0x181c22,
      visorColor: 0x0b0f14,
      visorStyle: 'goggles',
      hasHolsters: true,
      weapon: 'e11_blaster',
    },
    tex
  );
}

interface AtStEscortMember {
  group: THREE.Group;
  offset: AtStTrooperOffsetDef;
  procedural: JointedActorRig;
  glbInst: GlbCharacterInstance | null;
  glbBlaster: GlbBlasterInstance | null;
  glbAssetId: string | null;
  phaseOffset: number;
}

interface AtStSquadState {
  def: AtStPatrolRouteDef;
  loop: SampledCaravanLoop;
  leadDist: number;
  walkerGroup: THREE.Group;
  proceduralAtSt: ProceduralAtStRig;
  glbAtSt: GlbCharacterInstance | null;
  glbAtStAssetId: string | null;
  shadowEnabled: boolean;
  initializedPose: boolean;
  escorts: AtStEscortMember[];
  phaseOffset: number;
}

function setCastShadowRecursive(obj: THREE.Object3D, cast: boolean): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
    }
  });
}

export interface AtStPatrolController {
  rootGroup: THREE.Group;
  syncAtStModel: (cfg: GlbSlotAssignment | null, blobShadowTex: THREE.CanvasTexture) => Promise<void>;
  syncTrooperModel: (cfg: GlbSlotAssignment | null, blobShadowTex: THREE.CanvasTexture) => Promise<void>;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  resolvePlayerCollision: (pos: { x: number; z: number }, playerRadius: number) => boolean;
  getSquadCenters: () => Array<{ id: string; label: string; x: number; z: number }>;
  dispose: () => void;
}

/**
 * Creates the Jundland Wastes Imperial AT-ST + Stormtrooper escort patrol controller.
 * Ships sculpted articulated AT-ST walkers & Stormtroopers out of the box, and
 * hot-swaps seamlessly to the `at_st` and `npc_guard` GLB slots when assigned.
 */
export function createAtStPatrolController(
  parentGroup: THREE.Group,
  tex: TextureLibrary
): AtStPatrolController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'at_st_patrols_root';
  rootGroup.userData.dynamic = true;
  parentGroup.add(rootGroup);

  const squads: AtStSquadState[] = AT_ST_PATROL_ROUTES.map((def, routeIdx) => {
    const loop = buildSampledCaravanLoop(def.waypoints, 180);
    const walkerGroup = new THREE.Group();
    walkerGroup.name = `at_st_${def.id}`;
    walkerGroup.userData.dynamic = true;
    rootGroup.add(walkerGroup);

    const proceduralAtSt = buildProceduralAtSt(tex);
    walkerGroup.add(proceduralAtSt.group);

    const escorts: AtStEscortMember[] = def.escortOffsets.map((offset, idx) => {
      const eg = new THREE.Group();
      eg.name = `at_st_escort_${def.id}_${idx}`;
      eg.userData.dynamic = true;
      rootGroup.add(eg);

      const procedural = buildEscortStormtrooperProcedural(tex);
      eg.add(procedural.group);

      return {
        group: eg,
        offset,
        procedural,
        glbInst: null,
        glbBlaster: null,
        glbAssetId: null,
        phaseOffset: routeIdx * 1.7 + idx * 1.35,
      };
    });

    return {
      def,
      loop,
      leadDist: def.initialFraction * loop.totalLength,
      walkerGroup,
      proceduralAtSt,
      glbAtSt: null,
      glbAtStAssetId: null,
      shadowEnabled: false,
      initializedPose: false,
      escorts,
      phaseOffset: routeIdx * 2.13,
    };
  });

  let atStSyncSeq = 0;
  let trooperSyncSeq = 0;
  let disposed = false;

  const disposeAtStGlb = (sq: AtStSquadState) => {
    if (sq.glbAtSt) {
      sq.walkerGroup.remove(sq.glbAtSt.group);
      sq.glbAtSt.dispose();
      sq.glbAtSt = null;
      sq.glbAtStAssetId = null;
    }
    sq.proceduralAtSt.group.visible = true;
  };

  const disposeEscortGlb = (em: AtStEscortMember) => {
    if (em.glbInst) {
      em.glbInst.attachWeaponToHand(null);
      em.group.remove(em.glbInst.group);
      em.glbInst.dispose();
      em.glbInst = null;
      em.glbAssetId = null;
    }
    if (em.glbBlaster) {
      em.glbBlaster.dispose();
      em.glbBlaster = null;
    }
    em.procedural.group.visible = true;
  };

  const syncAtStModel = async (
    cfg: GlbSlotAssignment | null,
    blobShadowTex: THREE.CanvasTexture
  ): Promise<void> => {
    const reqId = ++atStSyncSeq;
    if (!cfg) {
      for (const sq of squads) disposeAtStGlb(sq);
      return;
    }
    for (const sq of squads) {
      if (disposed || atStSyncSeq !== reqId) return;
      if (sq.glbAtSt && sq.glbAtStAssetId === cfg.assetId) {
        sq.glbAtSt.applySlotTransform(cfg);
        sq.glbAtSt.applyClipMap(cfg.clipMap || {});
        continue;
      }
      const inst = await createGlbCharacterRigInstance(
        cfg.assetId,
        cfg,
        blobShadowTex,
        AT_ST_BASE_HEIGHT_M,
        { slot: 'at_st' }
      );
      if (disposed || atStSyncSeq !== reqId) {
        inst?.dispose();
        return;
      }
      if (!inst) continue;

      disposeAtStGlb(sq);
      setCastShadowRecursive(inst.group, false);
      sq.shadowEnabled = false;
      sq.walkerGroup.add(inst.group);
      sq.proceduralAtSt.group.visible = false;
      sq.glbAtSt = inst;
      sq.glbAtStAssetId = cfg.assetId;
      inst.updateAnimation(sq.phaseOffset * 0.25, sq.phaseOffset, sq.def.speedMps, false, false, false);
    }
  };

  const syncTrooperModel = async (
    cfg: GlbSlotAssignment | null,
    blobShadowTex: THREE.CanvasTexture
  ): Promise<void> => {
    const reqId = ++trooperSyncSeq;
    if (!cfg) {
      for (const sq of squads) {
        for (const em of sq.escorts) disposeEscortGlb(em);
      }
      return;
    }
    for (const sq of squads) {
      for (const em of sq.escorts) {
        if (disposed || trooperSyncSeq !== reqId) return;
        if (em.glbInst && em.glbAssetId === cfg.assetId) {
          em.glbInst.applySlotTransform(cfg);
          em.glbInst.applyClipMap(cfg.clipMap || {});
          continue;
        }
        const [inst, blaster] = await Promise.all([
          createGlbCharacterRigInstance(
            cfg.assetId,
            cfg,
            blobShadowTex,
            AT_ST_TROOPER_HEIGHT_M,
            { slot: 'npc_guard' }
          ),
          loadE11BlasterInstance(undefined, 0.62),
        ]);
        if (disposed || trooperSyncSeq !== reqId) {
          inst?.dispose();
          blaster?.dispose();
          return;
        }
        if (!inst) {
          blaster?.dispose();
          continue;
        }
        disposeEscortGlb(em);
        if (blaster) {
          inst.attachWeaponToHand(blaster);
          em.glbBlaster = blaster;
        }
        setCastShadowRecursive(inst.group, false);
        em.group.add(inst.group);
        em.procedural.group.visible = false;
        em.glbInst = inst;
        em.glbAssetId = cfg.assetId;
        inst.updateAnimation(em.phaseOffset * 0.3, em.phaseOffset, sq.def.speedMps, false, false, false);
      }
    }
  };

  const VISIBLE_RADIUS_SQ = 340 * 340;
  const ANIMATE_RADIUS_SQ = 230 * 230;
  const SHADOW_RADIUS_SQ = 90 * 90;

  const update = (dt: number, elapsed: number, playerX: number, playerZ: number): void => {
    const stepDt = Math.min(dt, 0.1);

    for (const sq of squads) {
      sq.leadDist = (sq.leadDist + sq.def.speedMps * stepDt) % sq.loop.totalLength;
      const sample = sampleClosedCaravanLoop(sq.loop, sq.leadDist);
      const rightX = -sample.tz;
      const rightZ = sample.tx;

      const dxP = sample.x - playerX;
      const dzP = sample.z - playerZ;
      const distSq = dxP * dxP + dzP * dzP;
      const isVisible = distSq <= VISIBLE_RADIUS_SQ;

      if (sq.walkerGroup.visible !== isVisible) {
        sq.walkerGroup.visible = isVisible;
      }
      for (const em of sq.escorts) {
        if (em.group.visible !== isVisible) em.group.visible = isVisible;
      }
      if (!isVisible) continue;

      const groundY = getJundlandHeight(sample.x, sample.z);
      const targetYaw = Math.atan2(sample.tx, sample.tz);

      sq.walkerGroup.position.set(sample.x, groundY, sample.z);
      if (!sq.initializedPose) {
        sq.walkerGroup.rotation.set(0, targetYaw, 0);
        sq.initializedPose = true;
      } else {
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - sq.walkerGroup.rotation.y),
          Math.cos(targetYaw - sq.walkerGroup.rotation.y)
        );
        sq.walkerGroup.rotation.y += yawDiff * Math.min(1, stepDt * 3.8);
      }

      const wantShadow = distSq <= SHADOW_RADIUS_SQ;
      if (sq.shadowEnabled !== wantShadow) {
        setCastShadowRecursive(sq.glbAtSt ? sq.glbAtSt.group : sq.proceduralAtSt.group, wantShadow);
        sq.shadowEnabled = wantShadow;
      }

      const shouldAnimate = distSq <= ANIMATE_RADIUS_SQ;
      if (shouldAnimate) {
        if (sq.glbAtSt) {
          sq.glbAtSt.updateAnimation(
            stepDt,
            elapsed + sq.phaseOffset,
            sq.def.speedMps,
            false,
            false,
            false
          );
        } else {
          // Heavy mechanical reverse-jointed AT-ST gait + slow cabin scan
          const gait = elapsed * 2.15 + sq.phaseOffset;
          const sinG = Math.sin(gait);
          const cosG = Math.cos(gait);
          const rig = sq.proceduralAtSt;
          rig.hipGroup.position.y = 4.45 + Math.abs(sinG) * 0.22;
          rig.hipGroup.rotation.z = sinG * 0.045;
          rig.headGroup.rotation.y = Math.sin(elapsed * 0.42 + sq.phaseOffset) * 0.34;
          rig.headGroup.rotation.z = -sinG * 0.04;

          const lSwing = sinG * 0.34;
          const rSwing = -sinG * 0.34;
          rig.leftHip.rotation.x = lSwing;
          rig.leftKnee.rotation.x = -lSwing * 0.55 + Math.max(0, cosG) * 0.16;
          rig.leftAnkle.rotation.x = -(rig.leftHip.rotation.x + rig.leftKnee.rotation.x) * 0.85;

          rig.rightHip.rotation.x = rSwing;
          rig.rightKnee.rotation.x = -rSwing * 0.55 + Math.max(0, -cosG) * 0.16;
          rig.rightAnkle.rotation.x = -(rig.rightHip.rotation.x + rig.rightKnee.rotation.x) * 0.85;
        }
      }

      // Position & animate escort Stormtroopers around the AT-ST
      for (const em of sq.escorts) {
        const tx = sample.x + sample.tx * em.offset.forward + rightX * em.offset.side;
        const tz = sample.z + sample.tz * em.offset.forward + rightZ * em.offset.side;
        const ty = getJundlandHeight(tx, tz);
        em.group.position.set(tx, ty, tz);
        em.group.rotation.y = sq.walkerGroup.rotation.y;

        if (!shouldAnimate) continue;
        if (em.glbInst) {
          em.glbInst.updateAnimation(
            stepDt,
            elapsed + em.phaseOffset,
            sq.def.speedMps,
            false,
            false,
            false
          );
        } else {
          const stride = Math.sin(elapsed * 5.2 + em.phaseOffset);
          em.procedural.leftLeg.rotation.x = stride * 0.48;
          em.procedural.rightLeg.rotation.x = -stride * 0.48;
          em.procedural.leftArm.rotation.x = -stride * 0.28;
          em.procedural.rightArm.rotation.x = -0.35 + stride * 0.14;
          em.procedural.torso.position.y = Math.abs(stride) * 0.04;
        }
      }
    }
  };

  const resolvePlayerCollision = (
    pos: { x: number; z: number },
    playerRadius: number
  ): boolean => {
    let pushed = false;
    for (const sq of squads) {
      if (!sq.walkerGroup.visible) continue;
      // AT-ST walker footprint
      const wx = sq.walkerGroup.position.x;
      const wz = sq.walkerGroup.position.z;
      const dx = pos.x - wx;
      const dz = pos.z - wz;
      const minW = 2.0 + playerRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq > 1e-6 && dSq < minW * minW) {
        const d = Math.sqrt(dSq);
        const push = minW - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
        pushed = true;
      }

      // Escort Stormtroopers
      for (const em of sq.escorts) {
        const ex = em.group.position.x;
        const ez = em.group.position.z;
        const edx = pos.x - ex;
        const edz = pos.z - ez;
        const minE = 0.62 + playerRadius;
        const edSq = edx * edx + edz * edz;
        if (edSq > 1e-6 && edSq < minE * minE) {
          const d = Math.sqrt(edSq);
          const push = minE - d;
          pos.x += (edx / d) * push;
          pos.z += (edz / d) * push;
          pushed = true;
        }
      }
    }
    return pushed;
  };

  const getSquadCenters = (): Array<{ id: string; label: string; x: number; z: number }> =>
    squads.map((sq) => ({
      id: sq.def.id,
      label: sq.def.label,
      x: sq.walkerGroup.position.x,
      z: sq.walkerGroup.position.z,
    }));

  const dispose = (): void => {
    disposed = true;
    for (const sq of squads) {
      disposeAtStGlb(sq);
      for (const em of sq.escorts) {
        disposeEscortGlb(em);
      }
    }
    parentGroup.remove(rootGroup);
  };

  return {
    rootGroup,
    syncAtStModel,
    syncTrooperModel,
    update,
    resolvePlayerCollision,
    getSquadCenters,
    dispose,
  };
}
