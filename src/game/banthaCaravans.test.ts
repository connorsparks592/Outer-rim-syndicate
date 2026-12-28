import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANTHA_BASE_HEIGHT_M,
  BANTHA_CARAVAN_ROUTES,
  buildSampledCaravanLoop,
  sampleClosedCaravanLoop,
} from './banthaCaravans';
import { JUNDLAND_WORLD_BOUNDS } from './jundlandLayout';

test('Bantha caravans use canonical scale and stay inside Jundland Wastes bounds with single-file spacing', () => {
  assert.ok(BANTHA_BASE_HEIGHT_M >= 2.8 && BANTHA_BASE_HEIGHT_M <= 3.5);
  assert.ok(BANTHA_CARAVAN_ROUTES.length >= 4);

  for (const route of BANTHA_CARAVAN_ROUTES) {
    assert.ok(route.count >= 3, `${route.id} should have at least 3 Banthas in caravan`);
    const loop = buildSampledCaravanLoop(route.waypoints, 180);
    assert.ok(loop.totalLength > route.count * route.spacingM * 3, `${route.id} loop should be spacious`);

    for (const pt of loop.points) {
      assert.ok(
        pt.x >= JUNDLAND_WORLD_BOUNDS.playableMinX + 20 &&
          pt.x <= JUNDLAND_WORLD_BOUNDS.playableMaxX - 20 &&
          pt.z >= JUNDLAND_WORLD_BOUNDS.playableMinZ + 20 &&
          pt.z <= JUNDLAND_WORLD_BOUNDS.playableMaxZ - 20,
        `${route.id} point (${pt.x}, ${pt.z}) out of playable Jundland Wastes bounds`
      );
    }

    // Verify uniform single-file spacing and unit forward tangents
    const lead = sampleClosedCaravanLoop(loop, loop.totalLength * 0.25);
    const second = sampleClosedCaravanLoop(loop, loop.totalLength * 0.25 - route.spacingM);
    assert.ok(Math.abs(Math.hypot(lead.tx, lead.tz) - 1) < 1e-4);
    const chord = Math.hypot(lead.x - second.x, lead.z - second.z);
    assert.ok(
      chord >= route.spacingM * 0.9 && chord <= route.spacingM * 1.02,
      `${route.id} single-file chord ${chord} drifted from spacing ${route.spacingM}`
    );
  }
});
