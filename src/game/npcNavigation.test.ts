import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInitialTriangleFormation,
  isPointBlocked,
  resolvePatrolColliders,
  stepOrbitPatrol,
  stepSquadFormationPatrol,
  stepWaypointPatrol,
  TRIANGLE_FORMATION_OFFSETS,
  type SquadFormationState,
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
    steerSign: 0,
  };

  for (let i = 0; i < 480; i++) {
    const next = stepWaypointPatrol(state, 1 / 30, circles, boxes);
    state.x = next.x;
    state.z = next.z;
    state.yaw = next.yaw;
    state.wpIndex = next.wpIndex;
    state.pauseTimer = next.pauseTimer;
    state.stuckTimer = next.stuckTimer;
    state.steerSign = next.steerSign;
    state.progressAnchorX = next.progressAnchorX;
    state.progressAnchorZ = next.progressAnchorZ;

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

test('stepWaypointPatrol sanitizes waypoints placed inside a stall and never stalls against wide walls', () => {
  const circles = [{ x: 8.0, z: 8.6, r: 1.5 }];
  const boxes = [{ minX: -5.0, maxX: 5.0, minZ: 1.5, maxZ: 3.0 }];
  const state: WaypointActorState = {
    x: 0,
    z: -4.0,
    yaw: 0,
    waypoints: [
      [0, -4.0],
      [8.2, 7.6], // Intentionally inside stall (8.0, 8.6, r=1.5)
      [-6.0, 8.0],
    ],
    wpIndex: 1,
    pauseTimer: 0,
    stuckTimer: 0,
    speed: 1.8,
    radius: 0.46,
    steerSign: 0,
  };

  const visited = new Set<number>();
  for (let i = 0; i < 1200; i++) {
    const next = stepWaypointPatrol(state, 1 / 30, circles, boxes);
    state.x = next.x;
    state.z = next.z;
    state.yaw = next.yaw;
    state.wpIndex = next.wpIndex;
    state.pauseTimer = next.pauseTimer;
    state.stuckTimer = next.stuckTimer;
    state.steerSign = next.steerSign;
    state.progressAnchorX = next.progressAnchorX;
    state.progressAnchorZ = next.progressAnchorZ;
    visited.add(state.wpIndex);

    assert.equal(
      isPointBlocked(state.x, state.z, 0.42, circles, boxes),
      false,
      `Actor clipped stall or wall at (${state.x.toFixed(2)}, ${state.z.toFixed(2)})`
    );
  }

  assert.ok(visited.has(2) && visited.has(0), `Expected actor to cycle past blocked waypoint, visited=${[...visited]}`);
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

test('computeInitialTriangleFormation places leader at waypoint and symmetric wingmen behind facing leg', () => {
  const waypoints: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [0, 20],
    [20, 20],
  ];
  const init = computeInitialTriangleFormation(waypoints, 0);
  assert.equal(init.members.length, 3);
  assert.ok(Math.abs(init.formationYaw - 0) < 1e-6);

  const [leader, left, right] = init.members;
  assert.deepEqual([leader.x, leader.z], [0, 0]);
  assert.ok(Math.abs(left.x - TRIANGLE_FORMATION_OFFSETS[1].right) < 1e-6);
  assert.ok(Math.abs(left.z - TRIANGLE_FORMATION_OFFSETS[1].forward) < 1e-6);
  assert.ok(Math.abs(right.x - TRIANGLE_FORMATION_OFFSETS[2].right) < 1e-6);
  assert.ok(Math.abs(right.z - TRIANGLE_FORMATION_OFFSETS[2].forward) < 1e-6);

  // Wingmen are equidistant from the point leader (isosceles triangle)
  const dLeft = Math.hypot(left.x - leader.x, left.z - leader.z);
  const dRight = Math.hypot(right.x - leader.x, right.z - leader.z);
  assert.ok(Math.abs(dLeft - dRight) < 1e-6);
});

test('stepSquadFormationPatrol keeps 3 troopers in tight triangle formation around corners and obstacles', () => {
  const waypoints: ReadonlyArray<readonly [number, number]> = [
    [-10, 0],
    [10, 0],
    [10, 18],
    [-10, 18],
  ];
  // Market stall + adjacent lamppost cluster directly along the squad path
  const circles = [
    { x: 2.0, z: 1.1, r: 1.5 },
    { x: 0.1, z: -0.6, r: 0.55 },
  ];
  const boxes = [{ minX: 12.2, maxX: 15.0, minZ: 6.0, maxZ: 12.0 }];
  const init = computeInitialTriangleFormation(waypoints, 0);
  const squad: SquadFormationState = {
    waypoints,
    wpIndex: 1,
    pauseTimer: 0,
    stuckTimer: 0,
    speed: 1.6,
    radius: 0.45,
    formationYaw: init.formationYaw,
    pauseMin: 0.8,
    pauseSpan: 0.4,
    leaderSteerSign: 0,
    members: init.members,
  };

  let sawPause = false;
  let marchingFrames = 0;
  let wingmanMoveSum = 0;
  let maxSpreadFromLeader = 0;
  const visitedWp = new Set<number>();

  for (let i = 0; i < 1200; i++) {
    const res = stepSquadFormationPatrol(squad, 1 / 30, circles, boxes);
    squad.wpIndex = res.wpIndex;
    squad.pauseTimer = res.pauseTimer;
    squad.stuckTimer = res.stuckTimer;
    squad.formationYaw = res.formationYaw;
    squad.leaderSteerSign = res.leaderSteerSign;
    squad.leaderAnchorX = res.leaderAnchorX;
    squad.leaderAnchorZ = res.leaderAnchorZ;
    squad.members = res.members.map((m) => ({
      x: m.x,
      z: m.z,
      yaw: m.yaw,
      steerSign: m.steerSign,
      stuckTimer: m.stuckTimer,
      progressAnchorX: m.progressAnchorX,
      progressAnchorZ: m.progressAnchorZ,
    }));
    visitedWp.add(squad.wpIndex);

    if (res.leaderPaused) {
      sawPause = true;
    } else {
      marchingFrames++;
      wingmanMoveSum += res.members[1].movedSpeed + res.members[2].movedSpeed;
    }

    const leader = res.members[0];
    for (let m = 0; m < res.members.length; m++) {
      const mem = res.members[m];
      assert.equal(
        isPointBlocked(mem.x, mem.z, 0.42, circles, boxes),
        false,
        `Squad member ${m} clipped collider at (${mem.x.toFixed(2)}, ${mem.z.toFixed(2)})`
      );
      if (m > 0) {
        const distFromLeader = Math.hypot(mem.x - leader.x, mem.z - leader.z);
        if (distFromLeader > maxSpreadFromLeader) maxSpreadFromLeader = distFromLeader;
        assert.ok(
          distFromLeader <= 4.6,
          `Wingman ${m} drifted too far from leader (${distFromLeader.toFixed(2)}m) at step ${i}`
        );
      }
    }

    // Troopers should never stack on top of one another
    for (let a = 0; a < res.members.length; a++) {
      for (let b = a + 1; b < res.members.length; b++) {
        const sep = Math.hypot(res.members[a].x - res.members[b].x, res.members[a].z - res.members[b].z);
        assert.ok(
          sep >= squad.radius * 1.8,
          `Squad members ${a} and ${b} overlapped (sep=${sep.toFixed(2)}m) at step ${i}`
        );
      }
    }
  }

  assert.ok(sawPause, 'Expected squad to reach at least one waypoint checkpoint pause');
  assert.ok(visitedWp.size >= 3, `Expected squad to complete route past stall+lamppost, visited=${[...visitedWp]}`);
  assert.ok(marchingFrames > 200, 'Expected squad to march cleanly across route');
  const avgWingmanSpeed = wingmanMoveSum / (marchingFrames * 2);
  assert.ok(
    avgWingmanSpeed > 1.0 && avgWingmanSpeed < 2.4,
    `Expected realistic wingman marching speed (~1.6 m/s), got ${avgWingmanSpeed.toFixed(2)}`
  );
  assert.ok(
    maxSpreadFromLeader < 4.5,
    `Expected tight wedge cohesion, max leader-to-wingman distance was ${maxSpreadFromLeader.toFixed(2)}m`
  );
});

test('stepOrbitPatrol steers citizens around obstacles intersecting their orbit path without clipping', () => {
  const circles = [{ x: 3.0, z: 0.0, r: 1.1 }];
  const boxes = [{ minX: -4.2, maxX: -2.0, minZ: -1.0, maxZ: 1.0 }];
  let x = 0;
  let z = 3.0;
  let yaw = 0;
  let angle = Math.PI / 2;
  let steerSign: -1 | 0 | 1 = 0;
  let totalTravel = 0;

  for (let i = 0; i < 420; i++) {
    const res = stepOrbitPatrol(
      {
        x,
        z,
        yaw,
        homeX: 0,
        homeZ: 0,
        patrolRadius: 3.0,
        angle,
        angularSpeed: 0.55,
        radius: 0.45,
        steerSign,
      },
      1 / 30,
      circles,
      boxes
    );
    totalTravel += Math.hypot(res.x - x, res.z - z);
    x = res.x;
    z = res.z;
    yaw = res.yaw;
    angle = res.angle;
    steerSign = res.steerSign;

    assert.equal(
      isPointBlocked(x, z, 0.42, circles, boxes),
      false,
      `Orbiting citizen clipped obstacle at (${x.toFixed(2)}, ${z.toFixed(2)})`
    );
  }

  assert.ok(totalTravel > 12.0, `Expected orbiting citizen to continue walking smoothly, traveled=${totalTravel.toFixed(2)}m`);
});


