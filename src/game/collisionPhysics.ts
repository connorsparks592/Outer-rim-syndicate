// Pure deterministic collision resolution, step-up gating, and vertical gravity/fall physics.
// Zero DOM or Three.js dependencies so both browser simulation and unit tests share exact math.

export interface HeightCircleCollider {
  x: number;
  z: number;
  r: number;
  minY?: number;
  maxY?: number;
}

export interface HeightBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export interface HeightColliderOptions {
  playerHeight?: number;
  stepClearance?: number;
  iterations?: number;
}

export interface StepUpGateParams {
  prevX: number;
  prevZ: number;
  candX: number;
  candZ: number;
  currentY: number;
  grounded: boolean;
  maxStepUp?: number;
  sampleGroundY: (x: number, z: number, currentY: number) => number;
  resolveHoriz: (x: number, z: number) => [number, number];
}

export interface VerticalFallParams {
  currentY: number;
  vy: number;
  grounded: boolean;
  fallStartY: number;
  airTime: number;
  groundY: number;
  dt: number;
  gravity?: number;
  maxFallSpeed?: number;
  snapDownThreshold?: number;
}

export interface VerticalFallResult {
  y: number;
  vy: number;
  grounded: boolean;
  fallStartY: number;
  airTime: number;
  landed: boolean;
  dropHeight: number;
}

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function isVerticallyColliding(
  playerY: number,
  playerHeight: number,
  stepClearance: number,
  minY?: number,
  maxY?: number
): boolean {
  if (maxY !== undefined && playerY >= maxY - stepClearance) {
    return false;
  }
  if (minY !== undefined && playerY + playerHeight <= minY + 0.05) {
    return false;
  }
  return true;
}

/**
 * Multi-pass horizontal collision solver with vertical height-span filtering and
 * exact inside-AABB / coincident-center ejection so players never clip or stick inside solids.
 */
export function resolveHeightAwareColliders(
  x: number,
  z: number,
  playerY: number,
  playerRadius: number,
  circles: ReadonlyArray<HeightCircleCollider>,
  boxes: ReadonlyArray<HeightBoxCollider>,
  options?: HeightColliderOptions
): [number, number] {
  let rx = x;
  let rz = z;
  const playerHeight = options?.playerHeight ?? 1.75;
  const stepClearance = options?.stepClearance ?? 0.52;
  const iterations = Math.max(1, options?.iterations ?? 3);

  for (let pass = 0; pass < iterations; pass++) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      if (!isVerticallyColliding(playerY, playerHeight, stepClearance, c.minY, c.maxY)) {
        continue;
      }
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minD = c.r + playerRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          rx = c.x + (dx / d) * minD;
          rz = c.z + (dz / d) * minD;
        } else {
          rz = c.z + minD;
        }
      }
    }

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!isVerticallyColliding(playerY, playerHeight, stepClearance, b.minY, b.maxY)) {
        continue;
      }
      if (rx >= b.minX && rx <= b.maxX && rz >= b.minZ && rz <= b.maxZ) {
        const dLeft = Math.abs(rx - b.minX);
        const dRight = Math.abs(b.maxX - rx);
        const dBack = Math.abs(rz - b.minZ);
        const dFront = Math.abs(b.maxZ - rz);
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) rx = b.minX - playerRadius;
        else if (m === dRight) rx = b.maxX + playerRadius;
        else if (m === dBack) rz = b.minZ - playerRadius;
        else rz = b.maxZ + playerRadius;
        continue;
      }
      const cx = clampVal(rx, b.minX, b.maxX);
      const cz = clampVal(rz, b.minZ, b.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < playerRadius * playerRadius) {
        const d = Math.sqrt(d2);
        if (d > 1e-4) {
          rx = cx + (dx / d) * playerRadius;
          rz = cz + (dz / d) * playerRadius;
        } else {
          const dLeft = Math.abs(rx - b.minX);
          const dRight = Math.abs(b.maxX - rx);
          const dBack = Math.abs(rz - b.minZ);
          const dFront = Math.abs(b.maxZ - rz);
          const m = Math.min(dLeft, dRight, dBack, dFront);
          if (m === dLeft) rx = b.minX - playerRadius;
          else if (m === dRight) rx = b.maxX + playerRadius;
          else if (m === dBack) rz = b.minZ - playerRadius;
          else rz = b.maxZ + playerRadius;
        }
      }
    }
  }

  return [rx, rz];
}

/**
 * Prevents walking or airborne-drifting horizontally up steep cliff walls, deck sides,
 * or pit walls taller than maxStepUp, sliding cleanly along open axes instead.
 */
export function applyStepUpGate({
  prevX,
  prevZ,
  candX,
  candZ,
  currentY,
  grounded,
  maxStepUp,
  sampleGroundY,
  resolveHoriz,
}: StepUpGateParams): [number, number] {
  const stepLimit = maxStepUp ?? (grounded ? 0.85 : 0.42);
  const fullY = sampleGroundY(candX, candZ, currentY);
  if (fullY <= currentY + stepLimit) {
    return [candX, candZ];
  }

  // Try sliding along X alone
  const [sx, szFromX] = resolveHoriz(candX, prevZ);
  if (sampleGroundY(sx, szFromX, currentY) <= currentY + stepLimit) {
    return [sx, szFromX];
  }

  // Try sliding along Z alone
  const [sxFromZ, sz] = resolveHoriz(prevX, candZ);
  if (sampleGroundY(sxFromZ, sz, currentY) <= currentY + stepLimit) {
    return [sxFromZ, sz];
  }

  return [prevX, prevZ];
}

/**
 * Integrates smooth gravity falling when stepping off elevated floors, bridges, mesas,
 * or pit rims instead of instantaneously teleporting to the lower floor.
 */
export function stepVerticalFall({
  currentY,
  vy,
  grounded,
  fallStartY,
  airTime,
  groundY,
  dt,
  gravity = 24.0,
  maxFallSpeed = 28.0,
  snapDownThreshold = 0.38,
}: VerticalFallParams): VerticalFallResult {
  const safeDt = Math.max(0, Math.min(0.1, dt));

  if (grounded) {
    if (groundY < currentY - snapDownThreshold) {
      const nextVy = Math.max(-maxFallSpeed, Math.min(vy, -0.6) - gravity * safeDt);
      const nextY = currentY + nextVy * safeDt;
      if (nextY <= groundY) {
        const dropHeight = Math.max(0, currentY - groundY);
        return {
          y: groundY,
          vy: 0,
          grounded: true,
          fallStartY: groundY,
          airTime: 0,
          landed: dropHeight > 0.45,
          dropHeight,
        };
      }
      return {
        y: nextY,
        vy: nextVy,
        grounded: false,
        fallStartY: currentY,
        airTime: safeDt,
        landed: false,
        dropHeight: 0,
      };
    }

    return {
      y: groundY,
      vy: 0,
      grounded: true,
      fallStartY: groundY,
      airTime: 0,
      landed: false,
      dropHeight: 0,
    };
  }

  const nextVy = Math.max(-maxFallSpeed, vy - gravity * safeDt);
  const nextY = currentY + nextVy * safeDt;
  const nextAir = airTime + safeDt;

  if (nextY <= groundY) {
    const dropHeight = Math.max(0, fallStartY - groundY);
    return {
      y: groundY,
      vy: 0,
      grounded: true,
      fallStartY: groundY,
      airTime: 0,
      landed: true,
      dropHeight,
    };
  }

  return {
    y: nextY,
    vy: nextVy,
    grounded: false,
    fallStartY: Math.max(fallStartY, nextY),
    airTime: nextAir,
    landed: false,
    dropHeight: 0,
  };
}

export function computeFallDamage(
  dropHeight: number,
  currentHp: number,
  options?: { safeDrop?: number; isScriptedPitDrop?: boolean }
): number {
  const safeDrop = options?.safeDrop ?? 7.5;
  if (dropHeight <= safeDrop) return 0;
  const raw = Math.round((dropHeight - safeDrop) * 4.2);
  if (options?.isScriptedPitDrop) {
    return Math.min(Math.max(0, Math.floor(currentHp) - 8), Math.min(18, raw));
  }
  return Math.min(60, raw);
}

/**
 * Greedily merges a 2D occupancy grid (row-major: row * cols + col) into minimal
 * axis-aligned HeightBoxCollider rectangles so complex GLB interior walls & booths
 * resolve cleanly with O(N_boxes) collision cost and zero thin-seam clipping.
 */
export function mergeOccupancyGridToBoxes(
  occupied: Uint8Array,
  cols: number,
  rows: number,
  minX: number,
  minZ: number,
  cellSize: number,
  ySpan?: { minY?: number; maxY?: number }
): HeightBoxCollider[] {
  const visited = new Uint8Array(cols * rows);
  const boxes: HeightBoxCollider[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const startIdx = r * cols + c;
      if (!occupied[startIdx] || visited[startIdx]) continue;

      // Expand width along +X
      let width = 1;
      while (c + width < cols) {
        const idx = r * cols + (c + width);
        if (!occupied[idx] || visited[idx]) break;
        width++;
      }

      // Expand height along +Z while full row span is occupied & unvisited
      let height = 1;
      outer: while (r + height < rows) {
        for (let dx = 0; dx < width; dx++) {
          const idx = (r + height) * cols + (c + dx);
          if (!occupied[idx] || visited[idx]) break outer;
        }
        height++;
      }

      // Mark rectangle visited
      for (let dz = 0; dz < height; dz++) {
        for (let dx = 0; dx < width; dx++) {
          visited[(r + dz) * cols + (c + dx)] = 1;
        }
      }

      const box: HeightBoxCollider = {
        minX: minX + c * cellSize,
        maxX: minX + (c + width) * cellSize,
        minZ: minZ + r * cellSize,
        maxZ: minZ + (r + height) * cellSize,
      };
      if (ySpan?.minY !== undefined) box.minY = ySpan.minY;
      if (ySpan?.maxY !== undefined) box.maxY = ySpan.maxY;
      boxes.push(box);
    }
  }

  return boxes;
}

/**
 * Verified wall-free entry spawn points for Chalmun's Cantina (Mos Eisley).
 * In `mos_eisley_cantina_star_wars.glb`, the east corridor partition sits at x ∈ [-0.34, +0.34],
 * z ∈ [-13.6, -9.5], while the open entry hallway spans x ∈ [-4.05, -0.34] (center x ≈ -2.0).
 */
export const CANTINA_GLB_ENTRY_SPAWN: readonly [number, number, number] = [-2.0, 0, -12.5];
export const CANTINA_FALLBACK_ENTRY_SPAWN: readonly [number, number, number] = [0, 0, -10.8];

/**
 * Clips a horizontal camera segment (start -> end) against axis-aligned solid wall boxes
 * inflated by `margin` so 3rd-person shoulder pivots and camera booms never clip inside walls.
 */
export function clipCameraSegmentAgainstBoxes(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  boxes: ReadonlyArray<HeightBoxCollider>,
  margin = 0.24,
  minT = 0.08
): [number, number] {
  const dx = endX - startX;
  const dz = endZ - startZ;
  if (dx * dx + dz * dz < 1e-8 || boxes.length === 0) {
    return [endX, endZ];
  }

  let bestT = 1.0;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const minX = b.minX - margin;
    const maxX = b.maxX + margin;
    const minZ = b.minZ - margin;
    const maxZ = b.maxZ + margin;

    // Skip if the segment origin is already inside the inflated margin of this box
    // (avoid trapping the camera at t=0 when the player grazes a wall).
    if (startX >= minX && startX <= maxX && startZ >= minZ && startZ <= maxZ) {
      continue;
    }

    let tMin = 0.0;
    let tMax = bestT;

    if (Math.abs(dx) < 1e-8) {
      if (startX < minX || startX > maxX) continue;
    } else {
      const invDx = 1 / dx;
      let tx1 = (minX - startX) * invDx;
      let tx2 = (maxX - startX) * invDx;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
      }
      tMin = Math.max(tMin, tx1);
      tMax = Math.min(tMax, tx2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-8) {
      if (startZ < minZ || startZ > maxZ) continue;
    } else {
      const invDz = 1 / dz;
      let tz1 = (minZ - startZ) * invDz;
      let tz2 = (maxZ - startZ) * invDz;
      if (tz1 > tz2) {
        const tmp = tz1;
        tz1 = tz2;
        tz2 = tmp;
      }
      tMin = Math.max(tMin, tz1);
      tMax = Math.min(tMax, tz2);
      if (tMin > tMax) continue;
    }

    if (tMin >= 0 && tMin < bestT) {
      bestT = tMin;
    }
  }

  const clampedT = bestT < 1.0 ? Math.max(minT, bestT) : 1.0;
  return [startX + dx * clampedT, startZ + dz * clampedT];
}


