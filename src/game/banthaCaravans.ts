import * as THREE from 'three';
import { getJundlandHeight } from './wastesAndArena';
import type { GlbSlotAssignment } from './glbStore';
import { createGlbCharacterRigInstance, type GlbCharacterInstance } from './glbLoader';

/**
 * Canonical adult Tatooine Bantha height (hooves to crest of horns/saddle) in meters.
 * Given star_wars_bantha_walk.glb proportions (W:H:L = 0.64:1.00:2.04), 3.15m height produces
 * a ~2.0m wide, ~6.4m long beast that towers naturally above a 1.82m Stormtrooper/Tusken.
 */
export const BANTHA_BASE_HEIGHT_M = 3.15;

export interface BanthaCaravanRouteDef {
  id: string;
  label: string;
  /** Number of Banthas marching single-file along this loop. */
  count: number;
  /** Ground walk speed in meters per second. */
  speedMps: number;
  /** Single-file spacing along arc length in meters. */
  spacingM: number;
  /** Initial progress offset (0..1) along the loop so caravans start in scenic spots. */
  initialFraction: number;
  /** Closed-loop XZ waypoints across the Jundland Wastes. */
  waypoints: ReadonlyArray<readonly [number, number]>;
}

/**
 * Four distinct single-file Bantha caravans roaming the 1400m x 1400m Jundland Wastes:
 * 1. Trailhead Dunes (visible right outside Mos Eisley South Gate)
 * 2. Western Dune Sea (sweeping between Jawa Sandcrawler, Moisture Farm, and Nomad Colony)
 * 3. Tusken Highlands (iconic Tusken Raider ridge patrol between Stronghold & Krayt Graveyard)
 * 4. Northern Frontier (trekking between Beggar's Canyon Waystation & Alkali Salt Flats)
 */
export const BANTHA_CARAVAN_ROUTES: readonly BanthaCaravanRouteDef[] = [
  {
    id: 'trailhead_dunes',
    label: 'South Trailhead Dune Caravan',
    count: 4,
    speedMps: 1.75,
    spacingM: 8.6,
    initialFraction: 0.04,
    waypoints: [
      [-42, 22],
      [-92, -14],
      [-112, -72],
      [-62, -108],
      [-26, -54],
      [-28, 4],
    ],
  },
  {
    id: 'dune_sea_traders',
    label: 'Western Dune Sea Caravan',
    count: 4,
    speedMps: 1.65,
    spacingM: 8.8,
    initialFraction: 0.18,
    waypoints: [
      [-310, 16],
      [-258, -50],
      [-268, -134],
      [-358, -158],
      [-398, -74],
      [-364, 6],
    ],
  },
  {
    id: 'tusken_highlands',
    label: 'Tusken Highland Caravan',
    count: 3,
    speedMps: 1.85,
    spacingM: 8.4,
    initialFraction: 0.35,
    waypoints: [
      [382, 82],
      [336, 12],
      [352, -62],
      [418, -28],
      [436, 48],
    ],
  },
  {
    id: 'northern_salt_trek',
    label: 'Alkali Frontier Caravan',
    count: 3,
    speedMps: 1.7,
    spacingM: 8.6,
    initialFraction: 0.52,
    waypoints: [
      [-68, -245],
      [-152, -352],
      [-128, -448],
      [-42, -396],
      [-32, -295],
    ],
  },
];

const HERD_SCALE_PATTERN = [1.06, 0.99, 0.94, 0.87] as const;

export interface SampledCaravanLoop {
  points: Array<{ x: number; z: number }>;
  cumLengths: number[];
  totalLength: number;
}

/**
 * Builds a smooth closed Catmull-Rom loop in the XZ plane with an exact cumulative arc-length table
 * so every Bantha in a caravan marches in true single file at uniform physical spacing.
 */
export function buildSampledCaravanLoop(
  waypoints: ReadonlyArray<readonly [number, number]>,
  samples = 180
): SampledCaravanLoop {
  const controlPts = waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'centripetal', 0.5);
  const raw = curve.getPoints(samples);
  const points: Array<{ x: number; z: number }> = [];
  const cumLengths: number[] = [0];
  let total = 0;

  for (let i = 0; i < samples; i++) {
    const p = raw[i];
    points.push({ x: p.x, z: p.z });
    if (i > 0) {
      total += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      cumLengths.push(total);
    }
  }
  // Close final segment back to point 0
  if (points.length > 1) {
    const last = points[points.length - 1];
    total += Math.hypot(points[0].x - last.x, points[0].z - last.z);
    cumLengths.push(total);
  }

  return { points, cumLengths, totalLength: Math.max(1, total) };
}

/**
 * Samples world position (x, z) and unit forward tangent (tx, tz) at arc-length distance `dist`
 * along a closed caravan loop.
 */
export function sampleClosedCaravanLoop(
  loop: SampledCaravanLoop,
  dist: number
): { x: number; z: number; tx: number; tz: number } {
  const { points, cumLengths, totalLength } = loop;
  const n = points.length;
  if (n === 0) return { x: 0, z: 0, tx: 0, tz: 1 };
  let d = dist % totalLength;
  if (d < 0) d += totalLength;

  // Binary search segment containing d
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumLengths[mid] <= d) lo = mid;
    else hi = mid - 1;
  }

  const i0 = lo;
  const i1 = (lo + 1) % n;
  const segStart = cumLengths[i0];
  const segEnd = cumLengths[i0 + 1] ?? totalLength;
  const segLen = Math.max(1e-5, segEnd - segStart);
  const frac = THREE.MathUtils.clamp((d - segStart) / segLen, 0, 1);

  const p0 = points[i0];
  const p1 = points[i1];
  const x = p0.x + (p1.x - p0.x) * frac;
  const z = p0.z + (p1.z - p0.z) * frac;
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x, z, tx: dx / len, tz: dz / len };
}

interface BanthaCaravanMember {
  routeIdx: number;
  slotInCaravan: number;
  group: THREE.Group;
  herdScale: number;
  phaseOffset: number;
  lateralSeed: number;
  inst: GlbCharacterInstance | null;
  assetId: string | null;
  shadowEnabled: boolean;
  initializedPose: boolean;
}

interface BanthaCaravanState {
  def: BanthaCaravanRouteDef;
  loop: SampledCaravanLoop;
  leadDist: number;
}

export interface BanthaCaravanController {
  rootGroup: THREE.Group;
  syncModel: (cfg: GlbSlotAssignment | null, blobShadowTex: THREE.CanvasTexture) => Promise<void>;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  resolvePlayerCollision: (pos: { x: number; z: number }, playerRadius: number) => boolean;
  getCaravanCenters: () => Array<{ id: string; label: string; x: number; z: number }>;
  dispose: () => void;
}

function setCastShadowRecursive(root: THREE.Object3D, cast: boolean): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = cast;
    }
  });
}

/**
 * Creates the Jundland Wastes single-file Bantha caravan system.
 * Must be excluded from static batching and added to `jundlandGroup`.
 */
export function createBanthaCaravanController(
  parentGroup: THREE.Group
): BanthaCaravanController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'jundland_bantha_caravans';
  parentGroup.add(rootGroup);

  const caravans: BanthaCaravanState[] = BANTHA_CARAVAN_ROUTES.map((def) => {
    const loop = buildSampledCaravanLoop(def.waypoints, 180);
    return {
      def,
      loop,
      leadDist: def.initialFraction * loop.totalLength,
    };
  });

  const members: BanthaCaravanMember[] = [];
  caravans.forEach((caravan, routeIdx) => {
    for (let i = 0; i < caravan.def.count; i++) {
      const group = new THREE.Group();
      group.name = `bantha_${caravan.def.id}_${i}`;
      group.rotation.order = 'YXZ';
      group.visible = false;
      rootGroup.add(group);

      const herdScale = HERD_SCALE_PATTERN[i % HERD_SCALE_PATTERN.length];
      members.push({
        routeIdx,
        slotInCaravan: i,
        group,
        herdScale,
        phaseOffset: routeIdx * 1.9 + i * 0.67,
        lateralSeed: routeIdx * 5.3 + i * 2.17,
        inst: null,
        assetId: null,
        shadowEnabled: false,
        initializedPose: false,
      });
    }
  });

  let syncReqSeq = 0;
  let disposed = false;

  const disposeMemberInst = (m: BanthaCaravanMember) => {
    if (m.inst) {
      m.group.remove(m.inst.group);
      m.inst.dispose();
      m.inst = null;
      m.assetId = null;
    }
  };

  const syncModel = async (
    cfg: GlbSlotAssignment | null,
    blobShadowTex: THREE.CanvasTexture
  ): Promise<void> => {
    const reqId = ++syncReqSeq;
    if (!cfg) {
      for (const m of members) {
        disposeMemberInst(m);
        m.group.visible = false;
      }
      return;
    }

    for (const m of members) {
      if (disposed || syncReqSeq !== reqId) return;
      if (m.inst && m.assetId === cfg.assetId) {
        m.inst.applySlotTransform(cfg);
        m.inst.applyClipMap(cfg.clipMap || {});
        continue;
      }

      const inst = await createGlbCharacterRigInstance(
        cfg.assetId,
        cfg,
        blobShadowTex,
        BANTHA_BASE_HEIGHT_M * m.herdScale,
        { slot: 'bantha' }
      );
      if (disposed || syncReqSeq !== reqId) {
        inst?.dispose();
        return;
      }
      if (!inst) continue;

      disposeMemberInst(m);
      setCastShadowRecursive(inst.group, false);
      m.shadowEnabled = false;
      m.group.add(inst.group);
      m.inst = inst;
      m.assetId = cfg.assetId;
      // Advance each Bantha's mixer by a unique offset so single-file herd members never walk in lockstep
      inst.updateAnimation(m.phaseOffset * 0.37, m.phaseOffset, 1.75, false, false, false);
    }
  };

  const VISIBLE_RADIUS_SQ = 285 * 285;
  const ANIMATE_RADIUS_SQ = 205 * 205;
  const SHADOW_RADIUS_SQ = 82 * 82;

  const update = (dt: number, elapsed: number, playerX: number, playerZ: number): void => {
    const stepDt = Math.min(dt, 0.1);
    for (const c of caravans) {
      c.leadDist = (c.leadDist + c.def.speedMps * stepDt) % c.loop.totalLength;
    }

    for (const m of members) {
      if (!m.inst) {
        m.group.visible = false;
        continue;
      }

      const caravan = caravans[m.routeIdx];
      const memberDist = caravan.leadDist - m.slotInCaravan * caravan.def.spacingM;
      const sample = sampleClosedCaravanLoop(caravan.loop, memberDist);

      // Subtle organic side-to-side weave while preserving iconic single-file formation
      const rightX = -sample.tz;
      const rightZ = sample.tx;
      const lateralWobble = Math.sin(elapsed * 0.34 + m.lateralSeed) * 0.24;
      const wx = sample.x + rightX * lateralWobble;
      const wz = sample.z + rightZ * lateralWobble;

      const dxP = wx - playerX;
      const dzP = wz - playerZ;
      const distSq = dxP * dxP + dzP * dzP;

      const isVisible = distSq <= VISIBLE_RADIUS_SQ;
      if (m.group.visible !== isVisible) {
        m.group.visible = isVisible;
      }
      if (!isVisible) continue;

      // Sample 4 points around the Bantha's hooves so its 6.4m body climbs and tilts across dunes cleanly
      const halfSpan = 2.0 * m.herdScale;
      const halfWidth = 1.0 * m.herdScale;
      const yFront = getJundlandHeight(wx + sample.tx * halfSpan, wz + sample.tz * halfSpan);
      const yBack = getJundlandHeight(wx - sample.tx * halfSpan, wz - sample.tz * halfSpan);
      const yRight = getJundlandHeight(wx + rightX * halfWidth, wz + rightZ * halfWidth);
      const yLeft = getJundlandHeight(wx - rightX * halfWidth, wz - rightZ * halfWidth);

      const groundY = (yFront + yBack) * 0.5 - 0.08 * m.herdScale;
      const targetYaw = Math.atan2(sample.tx, sample.tz);
      const targetPitch = THREE.MathUtils.clamp(
        Math.atan2(yBack - yFront, halfSpan * 2),
        -0.32,
        0.32
      );
      const targetRoll = THREE.MathUtils.clamp(
        Math.atan2(yLeft - yRight, halfWidth * 2),
        -0.18,
        0.18
      );

      m.group.position.set(wx, groundY, wz);
      if (!m.initializedPose) {
        m.group.rotation.set(targetPitch, targetYaw, targetRoll);
        m.initializedPose = true;
      } else {
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - m.group.rotation.y),
          Math.cos(targetYaw - m.group.rotation.y)
        );
        m.group.rotation.y += yawDiff * Math.min(1, stepDt * 4.2);
        m.group.rotation.x = THREE.MathUtils.damp(m.group.rotation.x, targetPitch, 5.0, stepDt);
        m.group.rotation.z = THREE.MathUtils.damp(m.group.rotation.z, targetRoll, 5.0, stepDt);
      }

      const wantShadow = distSq <= SHADOW_RADIUS_SQ;
      if (m.shadowEnabled !== wantShadow) {
        setCastShadowRecursive(m.inst.group, wantShadow);
        m.shadowEnabled = wantShadow;
      }

      if (distSq <= ANIMATE_RADIUS_SQ) {
        m.inst.updateAnimation(
          stepDt,
          elapsed + m.phaseOffset,
          caravan.def.speedMps,
          false,
          false,
          false
        );
      }
    }
  };

  const resolvePlayerCollision = (
    pos: { x: number; z: number },
    playerRadius: number
  ): boolean => {
    let pushed = false;
    for (const m of members) {
      if (!m.inst || !m.group.visible) continue;
      const bx = m.group.position.x;
      const bz = m.group.position.z;
      const dx = pos.x - bx;
      const dz = pos.z - bz;
      const minDist = 2.15 * m.herdScale + playerRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq > 1e-6 && dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
        pushed = true;
      }
    }
    return pushed;
  };

  const getCaravanCenters = (): Array<{ id: string; label: string; x: number; z: number }> =>
    caravans.map((c) => {
      const sample = sampleClosedCaravanLoop(c.loop, c.leadDist);
      return { id: c.def.id, label: c.def.label, x: sample.x, z: sample.z };
    });

  const dispose = (): void => {
    disposed = true;
    for (const m of members) {
      disposeMemberInst(m);
    }
    parentGroup.remove(rootGroup);
  };

  return {
    rootGroup,
    syncModel,
    update,
    resolvePlayerCollision,
    getCaravanCenters,
    dispose,
  };
}
