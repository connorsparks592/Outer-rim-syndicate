import test from 'node:test';
import assert from 'node:assert/strict';
import { AT_ST_PATROL_ROUTES } from './atStPatrols';
import { JUNDLAND_LANDMARKS, JUNDLAND_WORLD_BOUNDS } from './jundlandLayout';
import { buildSampledCaravanLoop } from './banthaCaravans';

test('AT-ST patrol routes are spread across Jundland Wastes within playable bounds', () => {
  assert.ok(AT_ST_PATROL_ROUTES.length >= 3, 'Expected multiple AT-ST patrol squads');
  const seenIds = new Set<string>();

  for (const route of AT_ST_PATROL_ROUTES) {
    assert.ok(!seenIds.has(route.id), `Duplicate AT-ST route id: ${route.id}`);
    seenIds.add(route.id);
    assert.ok(route.escortOffsets.length >= 3, `${route.id} should have at least 3 escort troopers`);
    assert.ok(route.waypoints.length >= 4, `${route.id} should form a proper loop`);

    const loop = buildSampledCaravanLoop(route.waypoints, 120);
    assert.ok(loop.totalLength > 120, `${route.id} loop should be spacious`);

    for (const [wx, wz] of route.waypoints) {
      assert.ok(
        wx >= JUNDLAND_WORLD_BOUNDS.playableMinX + 20 &&
          wx <= JUNDLAND_WORLD_BOUNDS.playableMaxX - 20,
        `${route.id} waypoint x=${wx} out of bounds`
      );
      assert.ok(
        wz >= JUNDLAND_WORLD_BOUNDS.playableMinZ + 20 &&
          wz <= JUNDLAND_WORLD_BOUNDS.playableMaxZ - 20,
        `${route.id} waypoint z=${wz} out of bounds`
      );

      for (const lm of JUNDLAND_LANDMARKS) {
        const dist = Math.hypot(wx - lm.x, wz - lm.z);
        assert.ok(
          dist >= lm.radius + 14,
          `${route.id} waypoint (${wx},${wz}) too close to ${lm.id} (dist=${dist.toFixed(1)})`
        );
      }
    }
  }
});
