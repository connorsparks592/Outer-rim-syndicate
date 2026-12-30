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

export interface PatrolBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxRadius?: number;
}

export type SteerSign = -1 | 0 | 1;

export interface WaypointActorState {
  x: number;
  z: number;
  yaw: number;
  waypoints: ReadonlyArray<readonly [number, number]>;
  wpIndex: number;
  pauseTimer: number;
  stuckTimer: number;
  speed: number;
  radius: number;
  idlePhase?: number;
  pauseMin?: number;
  pauseSpan?: number;
  steerSign?: SteerSign;
  progressAnchorX?: number;
  progressAnchorZ?: number;
  comfortRadius?: number;
}

export interface WaypointStepResult {
  x: number;
  z: number;
  yaw: number;
  wpIndex: number;
  pauseTimer: number;
  stuckTimer: number;
  movedSpeed: number;
  paused: boolean;
  steerSign: SteerSign;
  progressAnchorX: number;
  progressAnchorZ: number;
}

const DEFLECTION_MAGS_RAD = [
  0.34, // ~20 deg
  0.68, // ~39 deg
  1.05, // ~60 deg
  1.42, // ~81 deg
  1.78, // ~102 deg
  2.16, // ~124 deg
  2.54, // ~146 deg
  2.92, // ~167 deg
];

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpAngleRad(from: number, to: number, alpha: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * clampVal(alpha, 0, 1);
}

/**
 * Resolves a circular actor against circle colliders, axis-aligned box colliders,
 * and optional zone bounds (3 passes so corner overlaps never push into an adjacent wall).
 */
export function resolvePatrolColliders(
  x: number,
  z: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): [number, number] {
  let rx = x;
  let rz = z;

  for (let pass = 0; pass < 3; pass++) {
    if (bounds) {
      rx = clampVal(rx, bounds.minX + radius, bounds.maxX - radius);
      rz = clampVal(rz, bounds.minZ + radius, bounds.maxZ - radius);
      if (bounds.maxRadius && bounds.maxRadius > radius) {
        const dist = Math.hypot(rx, rz);
        const lim = bounds.maxRadius - radius;
        if (dist > lim && dist > 1e-4) {
          rx = (rx / dist) * lim;
          rz = (rz / dist) * lim;
        }
      }
    }

    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      if (c.minY !== undefined && c.minY > 1.7) continue;
      if (c.maxY !== undefined && c.maxY < 0.2) continue;
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minD = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          rx = c.x + (dx / d) * minD;
          rz = c.z + (dz / d) * minD;
        } else {
          rx = c.x + minD;
        }
      }
    }

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.minY !== undefined && b.minY > 1.7) continue;
      if (b.maxY !== undefined && b.maxY < 0.2) continue;
      if (rx >= b.minX && rx <= b.maxX && rz >= b.minZ && rz <= b.maxZ) {
        // Point is strictly inside box — push out through the nearest face
        const dLeft = Math.abs(rx - b.minX);
        const dRight = Math.abs(b.maxX - rx);
        const dTop = Math.abs(rz - b.minZ);
        const dBot = Math.abs(b.maxZ - rz);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) rx = b.minX - radius;
        else if (m === dRight) rx = b.maxX + radius;
        else if (m === dTop) rz = b.minZ - radius;
        else rz = b.maxZ + radius;
        continue;
      }
      const cx = clampVal(rx, b.minX, b.maxX);
      const cz = clampVal(rz, b.minZ, b.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          rx = cx + (dx / d) * radius;
          rz = cz + (dz / d) * radius;
        } else {
          rx = cx + radius;
        }
      }
    }
  }

  return [rx, rz];
}

/**
 * Checks whether a point with given radius overlaps any ground-level circle/box collider
 * or sits outside bounds.
 */
export function isPointBlocked(
  x: number,
  z: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): boolean {
  if (bounds) {
    if (
      x < bounds.minX + radius ||
      x > bounds.maxX - radius ||
      z < bounds.minZ + radius ||
      z > bounds.maxZ - radius
    ) {
      return true;
    }
    if (bounds.maxRadius && Math.hypot(x, z) > bounds.maxRadius - radius) {
      return true;
    }
  }
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (c.minY !== undefined && c.minY > 1.7) continue;
    if (c.maxY !== undefined && c.maxY < 0.2) continue;
    const minD = c.r + radius;
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < minD * minD) return true;
  }
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.minY !== undefined && b.minY > 1.7) continue;
    if (b.maxY !== undefined && b.maxY < 0.2) continue;
    const cx = clampVal(x, b.minX, b.maxX);
    const cz = clampVal(z, b.minZ, b.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

/**
 * Multi-sample swept segment check so narrow props (lampposts, corners, stall counters)
 * are never skipped between sparse probe points.
 */
export function isSegmentBlocked(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): boolean {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  if (dist < 1e-4) {
    return isPointBlocked(x1, z1, radius, circles, boxes, bounds);
  }
  const stepSize = Math.max(0.28, radius * 0.65);
  const steps = Math.max(2, Math.min(18, Math.ceil(dist / stepSize)));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    if (isPointBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, radius, circles, boxes, bounds)) {
      return true;
    }
  }
  return false;
}

/**
 * Measures how far along heading (dirX, dirZ) an actor can travel before hitting an obstacle
 * up to maxDist. Used to choose the widest open side when steering around wide stalls/buildings.
 */
function measureRayClearance(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  maxDist: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): number {
  const stepSize = Math.max(0.32, radius * 0.72);
  const steps = Math.max(2, Math.min(12, Math.ceil(maxDist / stepSize)));
  let clear = 0;
  for (let s = 1; s <= steps; s++) {
    const d = (s / steps) * maxDist;
    if (isPointBlocked(x + dirX * d, z + dirZ * d, radius, circles, boxes, bounds)) {
      return clear;
    }
    clear = d;
  }
  return maxDist;
}

/**
 * If a target waypoint sits inside or clipped by a prop/stall collider, snaps to the
 * closest clear point around it so actors never get trapped trying to reach an unwalkable spot.
 */
export function findClearTargetNear(
  tx: number,
  tz: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): [number, number] {
  if (!isPointBlocked(tx, tz, radius, circles, boxes, bounds)) {
    return [tx, tz];
  }
  const [px, pz] = resolvePatrolColliders(tx, tz, radius + 0.14, circles, boxes, bounds);
  if (!isPointBlocked(px, pz, radius, circles, boxes, bounds)) {
    return [px, pz];
  }
  const rings = [0.75, 1.4, 2.1, 2.9];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const rr = rings[rIdx];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const cx = tx + Math.cos(a) * rr;
      const cz = tz + Math.sin(a) * rr;
      if (!isPointBlocked(cx, cz, radius, circles, boxes, bounds)) {
        return [cx, cz];
      }
    }
  }
  return [px, pz];
}

/**
 * Computes a gentle soft-repulsion offset away from nearby obstacles within `radius + margin`
 * so NPCs & droids glide smoothly around lampposts, stalls, and corners instead of rubbing them.
 */
function computeObstacleRepulsion(
  x: number,
  z: number,
  radius: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>
): [number, number] {
  const margin = 0.34;
  let repX = 0;
  let repZ = 0;

  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (c.minY !== undefined && c.minY > 1.7) continue;
    if (c.maxY !== undefined && c.maxY < 0.2) continue;
    const dx = x - c.x;
    const dz = z - c.z;
    const limit = c.r + radius + margin;
    const d2 = dx * dx + dz * dz;
    if (d2 < limit * limit && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const strength = clampVal((limit - d) / margin, 0, 1);
      repX += (dx / d) * strength;
      repZ += (dz / d) * strength;
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.minY !== undefined && b.minY > 1.7) continue;
    if (b.maxY !== undefined && b.maxY < 0.2) continue;
    const cx = clampVal(x, b.minX, b.maxX);
    const cz = clampVal(z, b.minZ, b.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    const limit = radius + margin;
    const d2 = dx * dx + dz * dz;
    if (d2 < limit * limit && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const strength = clampVal((limit - d) / margin, 0, 1);
      repX += (dx / d) * strength;
      repZ += (dz / d) * strength;
    }
  }

  const mag = Math.hypot(repX, repZ);
  if (mag > 1) {
    repX /= mag;
    repZ /= mag;
  }
  return [repX, repZ];
}

/**
 * Picks a smooth, non-oscillating obstacle-avoiding travel direction toward (tx, tz),
 * using multi-sample swept probes + persistent wall-follow sign (steerSign) so NPCs
 * commit cleanly to going around a stall, lamppost, or building corner instead of ping-ponging.
 */
function pickObstacleAvoidanceDir(
  x: number,
  z: number,
  tx: number,
  tz: number,
  radius: number,
  comfortRadius: number,
  prevSteerSign: SteerSign,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): { dirX: number; dirZ: number; steerSign: SteerSign; foundClear: boolean } {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4) {
    return { dirX: 0, dirZ: 1, steerSign: 0, foundClear: true };
  }
  const baseDirX = dx / dist;
  const baseDirZ = dz / dist;
  const baseAngle = Math.atan2(dx, dz);

  const probeRadius = Math.max(radius, comfortRadius);
  const longProbe = Math.min(dist, Math.max(2.25, probeRadius * 4.5));
  const shortProbe = Math.min(dist, Math.max(1.0, radius * 2.15));

  // 1. Check direct line to waypoint first
  if (
    !isSegmentBlocked(
      x,
      z,
      x + baseDirX * longProbe,
      z + baseDirZ * longProbe,
      probeRadius,
      circles,
      boxes,
      bounds
    )
  ) {
    return { dirX: baseDirX, dirZ: baseDirZ, steerSign: 0, foundClear: true };
  }

  // Determine preferred wall-follow side: keep existing steerSign, or pick side with greater open clearance
  let preferredSign: 1 | -1 = prevSteerSign === -1 ? -1 : 1;
  if (prevSteerSign === 0) {
    const leftAng = baseAngle + 0.92;
    const rightAng = baseAngle - 0.92;
    const leftClear = measureRayClearance(
      x,
      z,
      Math.sin(leftAng),
      Math.cos(leftAng),
      longProbe + 1.2,
      radius,
      circles,
      boxes,
      bounds
    );
    const rightClear = measureRayClearance(
      x,
      z,
      Math.sin(rightAng),
      Math.cos(rightAng),
      longProbe + 1.2,
      radius,
      circles,
      boxes,
      bounds
    );
    preferredSign = rightClear > leftClear + 0.15 ? -1 : 1;
  }

  // 2. Test deflections at full longProbe, prioritizing preferredSign side to prevent left/right oscillation
  for (let pass = 0; pass < 2; pass++) {
    const probeLen = pass === 0 ? longProbe : shortProbe;
    const testRad = pass === 0 ? probeRadius : radius;

    // Try preferred side first up to ~125 deg before trying the opposite side
    for (let i = 0; i < DEFLECTION_MAGS_RAD.length; i++) {
      const mag = DEFLECTION_MAGS_RAD[i];
      const angPref = baseAngle + preferredSign * mag;
      const px = Math.sin(angPref);
      const pz = Math.cos(angPref);
      if (!isSegmentBlocked(x, z, x + px * probeLen, z + pz * probeLen, testRad, circles, boxes, bounds)) {
        return { dirX: px, dirZ: pz, steerSign: preferredSign, foundClear: true };
      }

      // Also check opposite side if we have no locked steerSign or if preferred side is heavily deflected
      if (prevSteerSign === 0 || mag >= 1.4) {
        const oppSign: 1 | -1 = preferredSign === 1 ? -1 : 1;
        const angOpp = baseAngle + oppSign * mag;
        const ox = Math.sin(angOpp);
        const oz = Math.cos(angOpp);
        if (!isSegmentBlocked(x, z, x + ox * probeLen, z + oz * probeLen, testRad, circles, boxes, bounds)) {
          return { dirX: ox, dirZ: oz, steerSign: oppSign, foundClear: true };
        }
      }
    }
  }

  // 3. Fallback: pick whichever radial direction has the maximum open clearance
  let bestDirX = baseDirX;
  let bestDirZ = baseDirZ;
  let bestClear = -1;
  let bestSign: SteerSign = preferredSign;
  for (let k = 0; k < 12; k++) {
    const offset = (k / 12) * Math.PI * 2;
    const ang = baseAngle + offset;
    const sx = Math.sin(ang);
    const sz = Math.cos(ang);
    const clear = measureRayClearance(x, z, sx, sz, shortProbe + 0.8, radius, circles, boxes, bounds);
    if (clear > bestClear) {
      bestClear = clear;
      bestDirX = sx;
      bestDirZ = sz;
      bestSign = Math.sin(offset) >= 0 ? 1 : -1;
    }
  }

  return {
    dirX: bestDirX,
    dirZ: bestDirZ,
    steerSign: bestSign,
    foundClear: bestClear >= radius * 0.85,
  };
}

/**
 * Advances a waypoint-patrolling NPC or droid with swept multi-angle obstacle avoidance,
 * persistent wall-follow hysteresis, soft clearance repulsion, solid circle+box push-out,
 * true net-progress stuck detection, and automatic waypoint sanitization.
 */
export function stepWaypointPatrol(
  state: WaypointActorState,
  dt: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): WaypointStepResult {
  const wps = state.waypoints;
  const initAnchorX = state.progressAnchorX ?? state.x;
  const initAnchorZ = state.progressAnchorZ ?? state.z;
  let steerSign: SteerSign = state.steerSign ?? 0;

  if (wps.length < 2 || state.speed <= 0 || dt <= 0) {
    const [sx, sz] = resolvePatrolColliders(state.x, state.z, state.radius, circles, boxes, bounds);
    return {
      x: sx,
      z: sz,
      yaw: state.yaw,
      wpIndex: state.wpIndex,
      pauseTimer: state.pauseTimer,
      stuckTimer: 0,
      movedSpeed: 0,
      paused: true,
      steerSign: 0,
      progressAnchorX: sx,
      progressAnchorZ: sz,
    };
  }

  let wpIndex = ((state.wpIndex % wps.length) + wps.length) % wps.length;
  let pauseTimer = state.pauseTimer;
  let stuckTimer = state.stuckTimer;
  let yaw = state.yaw;
  let anchorX = initAnchorX;
  let anchorZ = initAnchorZ;

  if (pauseTimer > 0) {
    const [sx, sz] = resolvePatrolColliders(state.x, state.z, state.radius, circles, boxes, bounds);
    return {
      x: sx,
      z: sz,
      yaw,
      wpIndex,
      pauseTimer: Math.max(0, pauseTimer - dt),
      stuckTimer: 0,
      movedSpeed: 0,
      paused: true,
      steerSign: 0,
      progressAnchorX: sx,
      progressAnchorZ: sz,
    };
  }

  // Ensure current actor position isn't embedded in a collider before probing
  const [startX, startZ] = resolvePatrolColliders(state.x, state.z, state.radius, circles, boxes, bounds);

  const rawTarget = wps[wpIndex];
  const [tx, tz] = findClearTargetNear(rawTarget[0], rawTarget[1], state.radius, circles, boxes, bounds);
  const dx = tx - startX;
  const dz = tz - startZ;
  const distToWp = Math.hypot(dx, dz);

  // Slightly generous arrival tolerance when a waypoint had to be shifted off an obstacle
  const wpShift = Math.hypot(tx - rawTarget[0], tz - rawTarget[1]);
  const arrivalDist = wpShift > 0.15 ? Math.max(0.68, Math.min(1.15, wpShift * 0.65)) : 0.52;

  if (distToWp < arrivalDist) {
    const pauseMin = state.pauseMin ?? 1.0;
    const pauseSpan = state.pauseSpan ?? 2.0;
    const phase = state.idlePhase ?? 0;
    wpIndex = (wpIndex + 1) % wps.length;
    pauseTimer = pauseMin + ((wpIndex * 0.73 + phase) % Math.max(0.1, pauseSpan));
    return {
      x: startX,
      z: startZ,
      yaw,
      wpIndex,
      pauseTimer,
      stuckTimer: 0,
      movedSpeed: 0,
      paused: true,
      steerSign: 0,
      progressAnchorX: startX,
      progressAnchorZ: startZ,
    };
  }

  const stepDist = Math.min(distToWp, state.speed * dt);
  const comfortRad = state.comfortRadius ?? state.radius + 0.08;

  const picked = pickObstacleAvoidanceDir(
    startX,
    startZ,
    tx,
    tz,
    state.radius,
    comfortRad,
    steerSign,
    circles,
    boxes,
    bounds
  );
  steerSign = picked.steerSign;

  // Blend gentle obstacle repulsion so actors curve gracefully past lampposts/stalls
  const [repX, repZ] = computeObstacleRepulsion(startX, startZ, state.radius, circles, boxes);
  let moveDirX = picked.dirX + repX * 0.34;
  let moveDirZ = picked.dirZ + repZ * 0.34;
  const moveDirMag = Math.hypot(moveDirX, moveDirZ);
  if (moveDirMag > 1e-4) {
    moveDirX /= moveDirMag;
    moveDirZ /= moveDirMag;
  } else {
    moveDirX = picked.dirX;
    moveDirZ = picked.dirZ;
  }

  const candX = startX + moveDirX * stepDist;
  const candZ = startZ + moveDirZ * stepDist;
  const [nx, nz] = resolvePatrolColliders(candX, candZ, state.radius, circles, boxes, bounds);

  const actualDx = nx - startX;
  const actualDz = nz - startZ;
  const movedDist = Math.hypot(actualDx, actualDz);
  const movedSpeed = dt > 1e-4 ? movedDist / dt : 0;

  if (movedDist > 0.002) {
    const moveYaw = Math.atan2(actualDx, actualDz);
    yaw = lerpAngleRad(yaw, moveYaw, Math.min(1, dt * 8.0));
  }

  // True net-progress check: catches oscillation / marching in place against a stall or corner
  const nextDistToWp = Math.hypot(tx - nx, tz - nz);
  const closedDist = distToWp - nextDistToWp;
  const anchorDisp = Math.hypot(nx - anchorX, nz - anchorZ);

  if (anchorDisp >= 0.72) {
    anchorX = nx;
    anchorZ = nz;
    stuckTimer = Math.max(0, stuckTimer - dt * 2.2);
  } else if (picked.foundClear && closedDist >= stepDist * 0.42) {
    stuckTimer = Math.max(0, stuckTimer - dt * 1.4);
  } else {
    stuckTimer += dt;
    if (stuckTimer >= 0.85 && stuckTimer - dt < 0.85) {
      // Try flipping detour side to escape concave pockets
      steerSign = steerSign === 1 ? -1 : 1;
    } else if (stuckTimer >= 1.75) {
      // Waypoint corridor is blocked — cleanly advance to next waypoint
      wpIndex = (wpIndex + 1) % wps.length;
      stuckTimer = 0;
      steerSign = 0;
      anchorX = nx;
      anchorZ = nz;
    }
  }

  return {
    x: nx,
    z: nz,
    yaw,
    wpIndex,
    pauseTimer: 0,
    stuckTimer,
    movedSpeed,
    paused: false,
    steerSign,
    progressAnchorX: anchorX,
    progressAnchorZ: anchorZ,
  };
}

export interface OrbitPatrolState {
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  angle: number;
  angularSpeed: number;
  radius: number;
  steerSign?: SteerSign;
}

export interface OrbitPatrolResult {
  x: number;
  z: number;
  yaw: number;
  angle: number;
  movedSpeed: number;
  steerSign: SteerSign;
}

/**
 * Advances a circular-strolling NPC smoothly along its orbit around (homeX, homeZ)
 * while actively steering around stalls, benches, walls, and other props so no citizen
 * ever clips through obstacles.
 */
export function stepOrbitPatrol(
  state: OrbitPatrolState,
  dt: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): OrbitPatrolResult {
  if (state.patrolRadius <= 0 || state.angularSpeed <= 0 || dt <= 0) {
    const [sx, sz] = resolvePatrolColliders(state.x, state.z, state.radius, circles, boxes, bounds);
    return {
      x: sx,
      z: sz,
      yaw: state.yaw,
      angle: state.angle,
      movedSpeed: 0,
      steerSign: 0,
    };
  }

  const nextAngle = state.angle + dt * state.angularSpeed;
  const rawTx = state.homeX + Math.cos(nextAngle) * state.patrolRadius;
  const rawTz = state.homeZ + Math.sin(nextAngle) * state.patrolRadius;
  const [tx, tz] = findClearTargetNear(rawTx, rawTz, state.radius, circles, boxes, bounds);

  const [startX, startZ] = resolvePatrolColliders(state.x, state.z, state.radius, circles, boxes, bounds);
  const toTargetDist = Math.hypot(tx - startX, tz - startZ);
  const linearSpeed = Math.max(0.55, state.angularSpeed * state.patrolRadius * 1.35);
  const maxStep = Math.min(toTargetDist, linearSpeed * dt);

  let nx = startX;
  let nz = startZ;
  let steerSign: SteerSign = state.steerSign ?? 0;

  if (maxStep > 1e-4 && toTargetDist > 1e-4) {
    const picked = pickObstacleAvoidanceDir(
      startX,
      startZ,
      tx,
      tz,
      state.radius,
      state.radius + 0.05,
      steerSign,
      circles,
      boxes,
      bounds
    );
    steerSign = picked.steerSign;
    const candX = startX + picked.dirX * maxStep;
    const candZ = startZ + picked.dirZ * maxStep;
    [nx, nz] = resolvePatrolColliders(candX, candZ, state.radius, circles, boxes, bounds);
  }

  const actualDx = nx - startX;
  const actualDz = nz - startZ;
  const movedDist = Math.hypot(actualDx, actualDz);
  const movedSpeed = dt > 1e-4 ? movedDist / dt : 0;
  const yaw =
    movedDist > 0.002
      ? lerpAngleRad(state.yaw, Math.atan2(actualDx, actualDz), Math.min(1, dt * 8.0))
      : state.yaw;

  return {
    x: nx,
    z: nz,
    yaw,
    angle: nextAngle,
    movedSpeed,
    steerSign,
  };
}

/**
 * Standard 3-trooper Imperial wedge / triangle formation offsets in leader-local space:
 *  - Index 0: Point / Squad Leader at the front apex (0, 0)
 *  - Index 1: Rear-Left Wingman (-1.15m right, -1.35m forward)
 *  - Index 2: Rear-Right Wingman (+1.15m right, -1.35m forward)
 */
export const TRIANGLE_FORMATION_OFFSETS: ReadonlyArray<{ right: number; forward: number }> = [
  { right: 0, forward: 0 },
  { right: -1.15, forward: -1.35 },
  { right: 1.15, forward: -1.35 },
];

export interface SquadMemberPositionState {
  x: number;
  z: number;
  yaw: number;
  steerSign?: SteerSign;
  stuckTimer?: number;
  progressAnchorX?: number;
  progressAnchorZ?: number;
}

export interface SquadFormationState {
  waypoints: ReadonlyArray<readonly [number, number]>;
  wpIndex: number;
  pauseTimer: number;
  stuckTimer: number;
  speed: number;
  radius: number;
  formationYaw: number;
  idlePhase?: number;
  pauseMin?: number;
  pauseSpan?: number;
  leaderSteerSign?: SteerSign;
  leaderAnchorX?: number;
  leaderAnchorZ?: number;
  members: SquadMemberPositionState[];
  offsets?: ReadonlyArray<{ right: number; forward: number }>;
}

export interface SquadMemberStepResult {
  x: number;
  z: number;
  yaw: number;
  movedSpeed: number;
  paused: boolean;
  steerSign: SteerSign;
  stuckTimer: number;
  progressAnchorX: number;
  progressAnchorZ: number;
}

export interface SquadFormationStepResult {
  wpIndex: number;
  pauseTimer: number;
  stuckTimer: number;
  formationYaw: number;
  leaderPaused: boolean;
  leaderSteerSign: SteerSign;
  leaderAnchorX: number;
  leaderAnchorZ: number;
  members: SquadMemberStepResult[];
}

/**
 * Computes initial world positions and heading for a 3-trooper triangle squad
 * starting at waypoints[startWpIndex].
 */
export function computeInitialTriangleFormation(
  waypoints: ReadonlyArray<readonly [number, number]>,
  startWpIndex: number,
  offsets: ReadonlyArray<{ right: number; forward: number }> = TRIANGLE_FORMATION_OFFSETS
): { formationYaw: number; members: SquadMemberPositionState[] } {
  const len = Math.max(1, waypoints.length);
  const idx0 = ((startWpIndex % len) + len) % len;
  const idx1 = (idx0 + 1) % len;
  const wp0 = waypoints[idx0] ?? [0, 0];
  const wp1 = waypoints[idx1] ?? [wp0[0], wp0[1] + 1];
  const yaw = Math.atan2(wp1[0] - wp0[0], wp1[1] - wp0[1]);
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  return {
    formationYaw: yaw,
    members: offsets.map((off) => ({
      x: wp0[0] + rightX * off.right + fwdX * off.forward,
      z: wp0[1] + rightZ * off.right + fwdZ * off.forward,
      yaw,
    })),
  };
}

/**
 * Advances a multi-trooper patrol squad in locked triangle (wedge) formation.
 * - Member 0 (Point Leader) navigates via swept obstacle avoidance with wide-corridor preference.
 * - Wingmen (1..N-1) hold their relative wedge vertices behind the leader, dynamically
 *   compressing into narrow wedge / single-file trail around market stalls & lampposts,
 *   using persistent wall-follow steering and tail-rally recovery so no trooper ever gets stuck.
 */
export function stepSquadFormationPatrol(
  state: SquadFormationState,
  dt: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): SquadFormationStepResult {
  const offsets = state.offsets ?? TRIANGLE_FORMATION_OFFSETS;
  if (state.members.length === 0 || dt <= 0) {
    return {
      wpIndex: state.wpIndex,
      pauseTimer: state.pauseTimer,
      stuckTimer: state.stuckTimer,
      formationYaw: state.formationYaw,
      leaderPaused: true,
      leaderSteerSign: state.leaderSteerSign ?? 0,
      leaderAnchorX: state.leaderAnchorX ?? 0,
      leaderAnchorZ: state.leaderAnchorZ ?? 0,
      members: state.members.map((m) => ({
        x: m.x,
        z: m.z,
        yaw: m.yaw,
        movedSpeed: 0,
        paused: true,
        steerSign: m.steerSign ?? 0,
        stuckTimer: 0,
        progressAnchorX: m.x,
        progressAnchorZ: m.z,
      })),
    };
  }

  const leader = state.members[0];

  // Cohesion check: if any wingman fell behind around a stall/corner, leader briefly eases pace
  let maxWingmanLag = 0;
  {
    const fX = Math.sin(state.formationYaw);
    const fZ = Math.cos(state.formationYaw);
    const rX = Math.cos(state.formationYaw);
    const rZ = -Math.sin(state.formationYaw);
    for (let i = 1; i < state.members.length; i++) {
      const off = offsets[i] ?? { right: 0, forward: -1.4 * i };
      const tx = leader.x + rX * off.right + fX * off.forward;
      const tz = leader.z + rZ * off.right + fZ * off.forward;
      const lag = Math.hypot(state.members[i].x - tx, state.members[i].z - tz);
      if (lag > maxWingmanLag) maxWingmanLag = lag;
    }
  }
  const leaderPaceMult = maxWingmanLag > 3.2 ? 0.62 : maxWingmanLag > 2.0 ? 0.84 : 1.0;

  const leaderStep = stepWaypointPatrol(
    {
      x: leader.x,
      z: leader.z,
      yaw: leader.yaw,
      waypoints: state.waypoints,
      wpIndex: state.wpIndex,
      pauseTimer: state.pauseTimer,
      stuckTimer: state.stuckTimer,
      speed: state.speed * leaderPaceMult,
      radius: state.radius,
      comfortRadius: state.radius + 0.14,
      idlePhase: state.idlePhase,
      pauseMin: state.pauseMin ?? 1.4,
      pauseSpan: state.pauseSpan ?? 2.2,
      steerSign: state.leaderSteerSign ?? leader.steerSign ?? 0,
      progressAnchorX: state.leaderAnchorX ?? leader.progressAnchorX ?? leader.x,
      progressAnchorZ: state.leaderAnchorZ ?? leader.progressAnchorZ ?? leader.z,
    },
    dt,
    circles,
    boxes,
    bounds
  );

  // Smoothly wheel the formation heading so corners look disciplined
  const formationYaw = leaderStep.paused
    ? state.formationYaw
    : lerpAngleRad(state.formationYaw, leaderStep.yaw, Math.min(1, dt * 4.8));

  const fwdX = Math.sin(formationYaw);
  const fwdZ = Math.cos(formationYaw);
  const rightX = Math.cos(formationYaw);
  const rightZ = -Math.sin(formationYaw);

  const memberResults: SquadMemberStepResult[] = [
    {
      x: leaderStep.x,
      z: leaderStep.z,
      yaw: leaderStep.yaw,
      movedSpeed: leaderStep.movedSpeed,
      paused: leaderStep.paused,
      steerSign: leaderStep.steerSign,
      stuckTimer: leaderStep.stuckTimer,
      progressAnchorX: leaderStep.progressAnchorX,
      progressAnchorZ: leaderStep.progressAnchorZ,
    },
  ];

  // Candidate slot scales: full triangle -> tight triangle -> narrow column behind leader
  const slotFallbacks: ReadonlyArray<[number, number]> = [
    [1.0, 1.0],
    [0.65, 1.0],
    [0.32, 1.12],
    [0.0, 1.25],
    [0.0, 1.85],
  ];

  for (let i = 1; i < state.members.length; i++) {
    const m = state.members[i];
    const [curX, curZ] = resolvePatrolColliders(m.x, m.z, state.radius, circles, boxes, bounds);
    const off = offsets[i] ?? { right: (i % 2 === 1 ? -1 : 1) * 1.15, forward: -1.35 };
    let wSteerSign: SteerSign = m.steerSign ?? 0;
    let wStuckTimer = m.stuckTimer ?? 0;
    let wAnchorX = m.progressAnchorX ?? curX;
    let wAnchorZ = m.progressAnchorZ ?? curZ;

    // Pick the widest clear formation slot near the ideal triangle vertex that also has clear LOS to leader
    let slotX = leaderStep.x + rightX * off.right + fwdX * off.forward;
    let slotZ = leaderStep.z + rightZ * off.right + fwdZ * off.forward;
    let foundSlot = false;
    for (let s = 0; s < slotFallbacks.length; s++) {
      const [rScale, fScale] = slotFallbacks[s];
      const extraTrail = rScale === 0 ? (i - 1) * 0.95 : 0;
      const cx = leaderStep.x + rightX * (off.right * rScale) + fwdX * (off.forward * fScale - extraTrail);
      const cz = leaderStep.z + rightZ * (off.right * rScale) + fwdZ * (off.forward * fScale - extraTrail);
      if (
        !isPointBlocked(cx, cz, state.radius, circles, boxes, bounds) &&
        !isSegmentBlocked(leaderStep.x, leaderStep.z, cx, cz, state.radius * 0.85, circles, boxes, bounds)
      ) {
        slotX = cx;
        slotZ = cz;
        foundSlot = true;
        break;
      }
    }
    if (!foundSlot) {
      [slotX, slotZ] = findClearTargetNear(slotX, slotZ, state.radius, circles, boxes, bounds);
    }

    // Keep slight mutual separation from previous squad members so troopers never overlap
    for (let prev = 0; prev < memberResults.length; prev++) {
      const pm = memberResults[prev];
      const sdx = slotX - pm.x;
      const sdz = slotZ - pm.z;
      const sDist = Math.hypot(sdx, sdz);
      const minSep = state.radius * 2.05;
      if (sDist < minSep && sDist > 1e-4) {
        slotX = pm.x + (sdx / sDist) * minSep;
        slotZ = pm.z + (sdz / sDist) * minSep;
      }
    }
    [slotX, slotZ] = resolvePatrolColliders(slotX, slotZ, state.radius, circles, boxes, bounds);

    // If a wingman has been snagged behind a stall/lamppost, rally toward leader's clear tail first
    const navTargetX = wStuckTimer >= 0.9 ? leaderStep.x - fwdX * 1.05 : slotX;
    const navTargetZ = wStuckTimer >= 0.9 ? leaderStep.z - fwdZ * 1.05 : slotZ;

    const toSlotX = slotX - curX;
    const toSlotZ = slotZ - curZ;
    const distToSlot = Math.hypot(toSlotX, toSlotZ);

    // Emergency re-seat only if drastically separated (e.g. spawn glitch or unnavigable pocket)
    if (distToSlot > 8.5 || (wStuckTimer >= 2.6 && distToSlot > 2.2)) {
      memberResults.push({
        x: slotX,
        z: slotZ,
        yaw: formationYaw,
        movedSpeed: 0,
        paused: leaderStep.paused,
        steerSign: 0,
        stuckTimer: 0,
        progressAnchorX: slotX,
        progressAnchorZ: slotZ,
      });
      continue;
    }

    // If the squad is paused and wingman is cleanly seated in its triangle spot, halt in unison
    if (leaderStep.paused && distToSlot < 0.22) {
      const alignedYaw = lerpAngleRad(m.yaw, formationYaw, Math.min(1, dt * 6.0));
      memberResults.push({
        x: curX,
        z: curZ,
        yaw: alignedYaw,
        movedSpeed: 0,
        paused: true,
        steerSign: 0,
        stuckTimer: 0,
        progressAnchorX: curX,
        progressAnchorZ: curZ,
      });
      continue;
    }

    const toNavX = navTargetX - curX;
    const toNavZ = navTargetZ - curZ;
    const distToNav = Math.hypot(toNavX, toNavZ);

    // Smoothly match leader speed when near slot, or briskly catch up on outer corners
    const desiredSpeed = leaderStep.paused
      ? Math.min(state.speed * 1.18, distToSlot * 3.8)
      : clampVal(state.speed + (distToSlot - 0.15) * 1.7, state.speed * 0.6, state.speed * 1.55);
    const maxStep = Math.min(Math.max(distToSlot, distToNav), desiredSpeed * dt);

    let nx = curX;
    let nz = curZ;
    if (maxStep > 1e-4 && distToNav > 1e-4) {
      const picked = pickObstacleAvoidanceDir(
        curX,
        curZ,
        navTargetX,
        navTargetZ,
        state.radius,
        state.radius + 0.05,
        wSteerSign,
        circles,
        boxes,
        bounds
      );
      wSteerSign = picked.steerSign;

      const [repX, repZ] = computeObstacleRepulsion(curX, curZ, state.radius, circles, boxes);
      let dirX = picked.dirX + repX * 0.3;
      let dirZ = picked.dirZ + repZ * 0.3;
      const dMag = Math.hypot(dirX, dirZ);
      if (dMag > 1e-4) {
        dirX /= dMag;
        dirZ /= dMag;
      } else {
        dirX = picked.dirX;
        dirZ = picked.dirZ;
      }

      const candX = curX + dirX * maxStep;
      const candZ = curZ + dirZ * maxStep;
      [nx, nz] = resolvePatrolColliders(candX, candZ, state.radius, circles, boxes, bounds);
    }

    // Soft inter-squad separation post-resolution
    for (let prev = 0; prev < memberResults.length; prev++) {
      const pm = memberResults[prev];
      const sdx = nx - pm.x;
      const sdz = nz - pm.z;
      const sDist = Math.hypot(sdx, sdz);
      const minSep = state.radius * 1.95;
      if (sDist < minSep && sDist > 1e-4) {
        nx = pm.x + (sdx / sDist) * minSep;
        nz = pm.z + (sdz / sDist) * minSep;
        [nx, nz] = resolvePatrolColliders(nx, nz, state.radius, circles, boxes, bounds);
      }
    }

    const actualDx = nx - curX;
    const actualDz = nz - curZ;
    const movedDist = Math.hypot(actualDx, actualDz);
    const movedSpeed = dt > 1e-4 ? movedDist / dt : 0;

    // Wingman stuck tracker (only active while trying to catch up to slot)
    if (distToSlot > 0.65) {
      if (Math.hypot(nx - wAnchorX, nz - wAnchorZ) >= 0.6) {
        wAnchorX = nx;
        wAnchorZ = nz;
        wStuckTimer = Math.max(0, wStuckTimer - dt * 2.0);
      } else {
        wStuckTimer += dt;
        if (wStuckTimer >= 0.75 && wStuckTimer - dt < 0.75) {
          wSteerSign = wSteerSign === 1 ? -1 : 1;
        }
      }
    } else {
      wStuckTimer = 0;
      wAnchorX = nx;
      wAnchorZ = nz;
    }

    // Face movement direction while closing large gap, or lock smoothly onto squad formationYaw
    const targetYaw =
      distToSlot > 0.75 && movedDist > 0.004 ? Math.atan2(actualDx, actualDz) : formationYaw;
    const nextYaw = lerpAngleRad(m.yaw, targetYaw, Math.min(1, dt * 8.0));

    memberResults.push({
      x: nx,
      z: nz,
      yaw: nextYaw,
      movedSpeed,
      paused: movedSpeed < 0.08 && leaderStep.paused,
      steerSign: wSteerSign,
      stuckTimer: wStuckTimer,
      progressAnchorX: wAnchorX,
      progressAnchorZ: wAnchorZ,
    });
  }

  return {
    wpIndex: leaderStep.wpIndex,
    pauseTimer: leaderStep.pauseTimer,
    stuckTimer: leaderStep.stuckTimer,
    formationYaw,
    leaderPaused: leaderStep.paused,
    leaderSteerSign: leaderStep.steerSign,
    leaderAnchorX: leaderStep.progressAnchorX,
    leaderAnchorZ: leaderStep.progressAnchorZ,
    members: memberResults,
  };
}
