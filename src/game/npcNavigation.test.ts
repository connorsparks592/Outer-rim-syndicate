import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPointBlocked,
  resolvePatrolColliders,
  stepWaypointPatrol,
  type WaypointActorState,
} from './npcNavigation';

test('stepWaypointPatrol steers NPCs cleanly around circle and box obstacles without clipping', () => {
  const circles = [{ x: 0, z: 0, r: 3.45 }];
  const boxes = [{ minX: -2.0, maxX: 2.0, minZ: 7.0, maxZ: 9.0 }];
  const state: WaypointActorState = {
    x: 0,
    z: -6.0,
    yaw: 0,
    waypoints: [
      [0, -6.0],
      [0, 12.0],
    ],
    wpIndex: 1,
    pauseTimer: 0,
    stuckTimer: 0,
    speed: 1.5,
    radius: 0.48,
  };

  for (let i = 0; i < 420; i++) {
    const next = stepWaypointPatrol(state, 1 / 30, circles, boxes);
    state.x = next.x;
    state.z = next.z;
    state.yaw = next.yaw;
    state.wpIndex = next.wpIndex;
    state.pauseTimer = next.pauseTimer;
    state.stuckTimer = next.stuckTimer;

    // Must never penetrate the central fountain or the box obstacle
    const distToCircle = Math.hypot(state.x, state.z);
    assert.ok(
      distToCircle >= 3.45 + 0.48 - 0.02,
      `NPC penetrated circle collider at (${state.x.toFixed(2)}, ${state.z.toFixed(2)}), dist=${distToCircle.toFixed(3)}`
    );
    assert.equal(
      isPointBlocked(state.x, state.z, 0.45, circles, boxes),
      false,
      `NPC penetrated collider at (${state.x.toFixed(2)}, ${state.z.toFixed(2)})`
    );
  }

  // Should have navigated all the way past the circle obstacle (z > 4)
  assert.ok(state.z > 4.0, `Expected NPC to steer around obstacle, ended at z=${state.z.toFixed(2)}`);
});

test('resolvePatrolColliders ejects actors spawned inside box colliders and respects bounds', () => {
  const boxes = [{ minX: -4.4, maxX: 0.4, minZ: -2.6, maxZ: 9.1 }];
  const [nx, nz] = resolvePatrolColliders(-1.0, 2.0, 0.48, [], boxes, {
    minX: -9.5,
    maxX: 8.3,
    minZ: -16.4,
    maxZ: 17.0,
  });
  assert.equal(isPointBlocked(nx, nz, 0.45, [], boxes), false);
  assert.ok(nx >= 0.4 + 0.48 - 0.01, `Expected ejection to nearest east edge (+X), got x=${nx.toFixed(2)}`);
});
