export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface PatrolBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxRadius?: number;
}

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
}

const STEER_ANGLES_RAD = [
  0,
  0.52,
  -0.52,
  1.05,
  -1.05,
  1.57,
  -1.57,
  2.1,
  -2.1,
];

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Resolves a circular actor against circle colliders, axis-aligned box colliders,
 * and optional zone bounds (2 passes so corner overlaps never push into an adjacent wall).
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

  for (let pass = 0; pass < 2; pass++) {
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
 * Checks whether a point with given radius overlaps any circle/box collider or sits outside bounds.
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
    if (x < bounds.minX + radius || x > bounds.maxX - radius || z < bounds.minZ + radius || z > bounds.maxZ - radius) {
      return true;
    }
    if (bounds.maxRadius && Math.hypot(x, z) > bounds.maxRadius - radius) {
      return true;
    }
  }
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const minD = c.r + radius;
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < minD * minD) return true;
  }
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cx = clampVal(x, b.minX, b.maxX);
    const cz = clampVal(z, b.minZ, b.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

/**
 * Advances a waypoint-patrolling NPC or droid with multi-angle obstacle avoidance,
 * solid circle+box collision push-out, smooth heading interpolation, and automatic
 * recovery if a waypoint is ever blocked by a prop or wall.
 */
export function stepWaypointPatrol(
  state: WaypointActorState,
  dt: number,
  circles: ReadonlyArray<CircleCollider>,
  boxes: ReadonlyArray<BoxCollider>,
  bounds?: PatrolBounds
): WaypointStepResult {
  const wps = state.waypoints;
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
    };
  }

  let wpIndex = ((state.wpIndex % wps.length) + wps.length) % wps.length;
  let pauseTimer = state.pauseTimer;
  let stuckTimer = state.stuckTimer;
  let yaw = state.yaw;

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
    };
  }

  const target = wps[wpIndex];
  const dx = target[0] - state.x;
  const dz = target[1] - state.z;
  const distToWp = Math.hypot(dx, dz);

  if (distToWp < 0.48) {
    const pauseMin = state.pauseMin ?? 1.0;
    const pauseSpan = state.pauseSpan ?? 2.0;
    const phase = state.idlePhase ?? 0;
    wpIndex = (wpIndex + 1) % wps.length;
    pauseTimer = pauseMin + ((wpIndex * 0.73 + phase) % Math.max(0.1, pauseSpan));
    return {
      x: state.x,
      z: state.z,
      yaw,
      wpIndex,
      pauseTimer,
      stuckTimer: 0,
      movedSpeed: 0,
      paused: true,
    };
  }

  const baseAngle = Math.atan2(dx, dz);
  const stepDist = Math.min(distToWp, state.speed * dt);
  const probeDist = Math.min(distToWp, Math.max(stepDist * 2.2, state.radius * 1.45));

  // Pick the steering heading closest to the waypoint whose forward probe is clear of obstacles
  let chosenDirX = dx / distToWp;
  let chosenDirZ = dz / distToWp;
  let foundClear = false;

  for (let i = 0; i < STEER_ANGLES_RAD.length; i++) {
    const ang = baseAngle + STEER_ANGLES_RAD[i];
    const dirX = Math.sin(ang);
    const dirZ = Math.cos(ang);
    const midX = state.x + dirX * (probeDist * 0.55);
    const midZ = state.z + dirZ * (probeDist * 0.55);
    const tipX = state.x + dirX * probeDist;
    const tipZ = state.z + dirZ * probeDist;
    if (
      !isPointBlocked(midX, midZ, state.radius, circles, boxes, bounds) &&
      !isPointBlocked(tipX, tipZ, state.radius, circles, boxes, bounds)
    ) {
      chosenDirX = dirX;
      chosenDirZ = dirZ;
      foundClear = true;
      break;
    }
  }

  const candX = state.x + chosenDirX * stepDist;
  const candZ = state.z + chosenDirZ * stepDist;
  const [nx, nz] = resolvePatrolColliders(candX, candZ, state.radius, circles, boxes, bounds);

  const actualDx = nx - state.x;
  const actualDz = nz - state.z;
  const movedDist = Math.hypot(actualDx, actualDz);
  const movedSpeed = dt > 1e-4 ? movedDist / dt : 0;

  if (movedDist > 0.002) {
    const moveYaw = Math.atan2(actualDx, actualDz);
    let dyaw = moveYaw - yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    yaw += dyaw * Math.min(1, dt * 7.5);
  }

  const madeProgress = foundClear && movedDist >= stepDist * 0.3;
  if (madeProgress) {
    stuckTimer = Math.max(0, stuckTimer - dt * 1.5);
  } else {
    stuckTimer += dt;
    if (stuckTimer > 1.25) {
      wpIndex = (wpIndex + 1) % wps.length;
      stuckTimer = 0;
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
  };
}
