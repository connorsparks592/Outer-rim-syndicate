import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMesaButte } from './architecture.ts';
import { buildStratifiedMesaWall } from './mosEisleyExpansion2.ts';
import { createSculptedArchGeo, createStratifiedRockGeo } from './sculptedProps.ts';
import { buildCliffSpire, buildRockArch } from './wastesAndArena.ts';
import type { TextureLibrary } from './textures.ts';

function makeMockTextureLibrary(): TextureLibrary {
  const dummyTex = new THREE.Texture();
  return new Proxy(
    {},
    {
      get: () => dummyTex,
    }
  ) as unknown as TextureLibrary;
}

function getChildWorldBoxY(mesh: THREE.Object3D): { minY: number; maxY: number } {
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh);
  return { minY: box.min.y, maxY: box.max.y };
}

describe('Rock, Mesa, Cliff Spire, and Arch Grounding & Tier Continuity', () => {
  const tex = makeMockTextureLibrary();

  it('buildMesaButte connects talus, cliff, cap, and shoulder with zero vertical sky gaps across scales', () => {
    const cases: [number, number, number][] = [
      [11, 14, 10], // Spaceport Raider Canyon small mesa
      [16, 28, 16], // Jundland Wastes canyon mesa
      [46, 44, 44], // Jundland Wastes tall horizon mesa (matches reported screenshot scale)
      [70, 92, 50], // Massive mountain perimeter mesa
    ];

    for (const [sx, sy, sz] of cases) {
      const mesa = buildMesaButte(sx, sy, sz, tex);
      mesa.updateMatrixWorld(true);
      assert.equal(mesa.children.length, 4, `expected 4 stacked/buttress tiers for sy=${sy}`);

      const talus = getChildWorldBoxY(mesa.children[0]);
      const cliff = getChildWorldBoxY(mesa.children[1]);
      const cap = getChildWorldBoxY(mesa.children[2]);
      const shoulder = getChildWorldBoxY(mesa.children[3]);

      // Base skirt and buttress shoulder both plunge deep below y = 0
      assert.ok(talus.minY <= -6.0, `talus minY=${talus.minY} should be <= -6.0 (sy=${sy})`);
      assert.ok(shoulder.minY <= -6.0, `shoulder minY=${shoulder.minY} should be <= -6.0 (sy=${sy})`);

      // Cliff overlaps solidly inside talus top (>= 2.5m embed, zero air gap)
      const talusCliffOverlap = talus.maxY - cliff.minY;
      assert.ok(
        talusCliffOverlap >= 2.5,
        `talus->cliff overlap=${talusCliffOverlap.toFixed(2)}m must be >= 2.5m (sy=${sy})`
      );

      // Caprock crown overlaps solidly inside cliff top (>= 2.0m embed)
      const cliffCapOverlap = cliff.maxY - cap.minY;
      assert.ok(
        cliffCapOverlap >= 2.0,
        `cliff->cap overlap=${cliffCapOverlap.toFixed(2)}m must be >= 2.0m (sy=${sy})`
      );
    }
  });

  it('buildStratifiedMesaWall sinks base below y=0 and overlaps all 3 strata tiers', () => {
    for (const [w, h, d] of [
      [34, 28, 28],
      [40, 36, 34],
    ]) {
      const wall = buildStratifiedMesaWall(w, h, d, tex, 0xe0ceb8);
      wall.updateMatrixWorld(true);
      const t0 = getChildWorldBoxY(wall.children[0]);
      const t1 = getChildWorldBoxY(wall.children[1]);
      const t2 = getChildWorldBoxY(wall.children[2]);

      assert.ok(t0.minY < -1.0, `base tier minY=${t0.minY} should extend below ground`);
      assert.ok(t0.maxY - t1.minY >= h * 0.05, `tier 0->1 must overlap smoothly`);
      assert.ok(t1.maxY - t2.minY >= h * 0.05, `tier 1->2 must overlap smoothly`);
    }
  });

  it('buildCliffSpire grounds all lower lobes deeply below y=0 with no floating undersides', () => {
    for (const [w, h, d] of [
      [9, 9.2, 10],
      [15, 25, 16],
      [16, 26, 16],
    ]) {
      const spire = buildCliffSpire(w, h, d, tex);
      spire.updateMatrixWorld(true);
      assert.equal(spire.children.length, 4);

      const lobe0 = getChildWorldBoxY(spire.children[0]);
      const lobe1 = getChildWorldBoxY(spire.children[1]);
      const lobe2 = getChildWorldBoxY(spire.children[2]);
      const lobe3 = getChildWorldBoxY(spire.children[3]);

      assert.ok(lobe0.minY <= -0.4, `main lobe0 minY=${lobe0.minY} must sit below y=0`);
      assert.ok(lobe1.minY <= -0.4, `side lobe1 minY=${lobe1.minY} must sit below y=0`);
      assert.ok(lobe2.minY <= -0.4, `side lobe2 minY=${lobe2.minY} must sit below y=0`);
      assert.ok(lobe0.maxY - lobe3.minY >= h * 0.25, `upper spire lobe3 must embed deeply inside lobe0`);
    }
  });

  it('createStratifiedRockGeo flattens base below y = -0.54 * r * hs and createSculptedArchGeo sinks piers', () => {
    const rockGeo = createStratifiedRockGeo(2.0, 1.2, 3, 2);
    rockGeo.computeBoundingBox();
    assert.ok(rockGeo.boundingBox!.min.y <= -0.54 * 2.0 * 1.2);

    const archGeo = createSculptedArchGeo(18, 12, 4.4, 2.6);
    archGeo.computeBoundingBox();
    assert.ok(
      archGeo.boundingBox!.min.y <= -1.5,
      `arch piers minY=${archGeo.boundingBox!.min.y} must plunge at least -1.5m below pivot`
    );

    const arch = buildRockArch(18, 12, tex);
    arch.updateMatrixWorld(true);
    const totalBox = new THREE.Box3().setFromObject(arch);
    assert.ok(totalBox.min.y <= -3.0, `arch footings must anchor deeply (minY=${totalBox.min.y})`);
  });
});
