import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MOS_ESPA_ARMORY_BOUNDS,
  MOS_ESPA_ARMORY_DOOR_POS,
  MOS_ESPA_ARMORY_RETURN_POS,
  MOS_ESPA_CANTINA_BOUNDS,
  MOS_ESPA_CANTINA_DOOR_POS,
  MOS_ESPA_CANTINA_RETURN_POS,
  MOS_ESPA_CITY_CLAMP,
  MOS_ESPA_FOUNTAIN_POS,
  MOS_ESPA_MARKET_VENDOR_POS,
  MOS_ESPA_SPAWN_POS,
  MOS_ESPA_SPEEDER_STALL_POS,
  MOS_ESPA_WASTES_GATE_POS,
  MOS_ESPA_WATTOS_DOOR_POS,
  MOS_ESPA_WATTOS_RETURN_POS,
  WATTOS_INTERIOR_BOUNDS,
  buildMosEspaArmoryInterior,
  buildMosEspaCantinaInterior,
  buildWattosShopInterior,
  populateMosEspaCityDistrict,
  type MosEspaCityCitizenEntry,
} from './mosEspaCity.ts';
import { FURNITURE_STORES, HOUSING_PLOTS } from './playerHousing.ts';
import { ITEMS } from './items.ts';
import { computeClassStats, PLAYER_CLASSES } from './classes.ts';
import { isValidSaveShape } from './localSave.ts';
import { SAT_MAP_ZONE_ORDER, ZONE_MAP_BOUNDS } from './satMap.ts';
import { isValidZoneId } from './multiplayerProtocol.ts';
import { MOS_ESPA_SHOPS, type MosEspaShopId } from '../components/MosEspaShopModal.tsx';
import type { TextureLibrary } from './textures.ts';
import type { BoxCollider, CircleCollider } from './wastesAndArena.ts';

function installMockDomCanvas() {
  if (typeof (globalThis as Record<string, unknown>).document !== 'undefined') return;
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    roundRect: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    measureText: () => ({ width: 24 }),
    createLinearGradient: grad,
    createRadialGradient: grad,
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: noop,
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ctx,
    }),
  };
}

function makeMockTextureLibrary(): TextureLibrary {
  const dummyTex = new THREE.Texture();
  return new Proxy(
    {},
    {
      get: () => dummyTex,
    }
  ) as unknown as TextureLibrary;
}

describe('Mos Espa City Expansion, Watto Shop, Interiors & Stats', () => {
  installMockDomCanvas();
  const tex = makeMockTextureLibrary();

  it('places all city portals, vendors, villa & gates within city bounds with safe separation', () => {
    const anchors: Array<{ label: string; x: number; z: number }> = [
      { label: 'South Wastes Gate', x: MOS_ESPA_WASTES_GATE_POS.x, z: MOS_ESPA_WASTES_GATE_POS.z },
      { label: 'City Spawn', x: MOS_ESPA_SPAWN_POS[0], z: MOS_ESPA_SPAWN_POS[2] },
      { label: 'Memorial Fountain', x: MOS_ESPA_FOUNTAIN_POS.x, z: MOS_ESPA_FOUNTAIN_POS.z },
      { label: 'Wattos Door', x: MOS_ESPA_WATTOS_DOOR_POS.x, z: MOS_ESPA_WATTOS_DOOR_POS.z },
      { label: 'Cantina Door', x: MOS_ESPA_CANTINA_DOOR_POS.x, z: MOS_ESPA_CANTINA_DOOR_POS.z },
      { label: 'Armory Door', x: MOS_ESPA_ARMORY_DOOR_POS.x, z: MOS_ESPA_ARMORY_DOOR_POS.z },
      { label: 'Market Vendor', x: MOS_ESPA_MARKET_VENDOR_POS.x, z: MOS_ESPA_MARKET_VENDOR_POS.z },
      { label: 'Speeder Stall', x: MOS_ESPA_SPEEDER_STALL_POS.x, z: MOS_ESPA_SPEEDER_STALL_POS.z },
      { label: 'Espa Bazaar', x: FURNITURE_STORES.mos_espa.x, z: FURNITURE_STORES.mos_espa.z },
      { label: 'Mos Espa Villa Door', x: HOUSING_PLOTS.mos_espa.doorX, z: HOUSING_PLOTS.mos_espa.doorZ },
      { label: 'Arena Taxi', x: 10.5, z: 75.5 },
    ];

    for (const a of anchors) {
      assert.ok(
        a.x >= MOS_ESPA_CITY_CLAMP.minX && a.x <= MOS_ESPA_CITY_CLAMP.maxX,
        `${a.label} x=${a.x} out of MOS_ESPA_CITY_CLAMP X`
      );
      assert.ok(
        a.z >= MOS_ESPA_CITY_CLAMP.minZ && a.z <= MOS_ESPA_CITY_CLAMP.gateMaxZ,
        `${a.label} z=${a.z} out of MOS_ESPA_CITY_CLAMP Z`
      );
    }

    // Ensure no two interactive stalls/doors sit on top of each other
    for (let i = 0; i < anchors.length; i += 1) {
      for (let j = i + 1; j < anchors.length; j += 1) {
        const dx = anchors[i].x - anchors[j].x;
        const dz = anchors[i].z - anchors[j].z;
        const dist = Math.hypot(dx, dz);
        assert.ok(
          dist >= 7.5,
          `${anchors[i].label} & ${anchors[j].label} too close (${dist.toFixed(2)}m < 7.5m)`
        );
      }
    }

    // Exterior return spawns stay outside doorway collision footprints cleanly inside the city
    for (const ret of [MOS_ESPA_WATTOS_RETURN_POS, MOS_ESPA_CANTINA_RETURN_POS, MOS_ESPA_ARMORY_RETURN_POS]) {
      assert.ok(ret[0] >= MOS_ESPA_CITY_CLAMP.minX && ret[0] <= MOS_ESPA_CITY_CLAMP.maxX);
      assert.ok(ret[2] >= MOS_ESPA_CITY_CLAMP.minZ && ret[2] <= MOS_ESPA_CITY_CLAMP.maxZ);
    }
  });

  it('populateMosEspaCityDistrict constructs city architecture, colliders & patrolling citizens', () => {
    const group = new THREE.Group();
    const lobbyInteriorGroup = new THREE.Group();
    const boxes: BoxCollider[] = [];
    const circles: CircleCollider[] = [];
    const citizens: MosEspaCityCitizenEntry[] = [];

    populateMosEspaCityDistrict({
      group,
      lobbyInteriorGroup,
      tex,
      boxes,
      circles,
      citizens,
    });

    assert.ok(group.children.length >= 20, `expected rich city meshes, got ${group.children.length}`);
    assert.ok(boxes.length >= 10, `expected building box colliders, got ${boxes.length}`);
    assert.ok(circles.length >= 10, `expected prop circle colliders, got ${circles.length}`);
    assert.ok(citizens.length >= 5, `expected wandering city citizens, got ${citizens.length}`);

    // Verify central Mos Espa memorial fountain features the full sculpted bronze podracer monument
    const fountainObj = group.children.find(
      (c) =>
        Math.hypot(c.position.x - MOS_ESPA_FOUNTAIN_POS.x, c.position.z - MOS_ESPA_FOUNTAIN_POS.z) < 0.1
    );
    assert.ok(fountainObj, 'expected central fountain group at MOS_ESPA_FOUNTAIN_POS');
    let fountainMeshCount = 0;
    fountainObj.traverse((o) => {
      if (o instanceof THREE.Mesh) fountainMeshCount += 1;
    });
    assert.ok(
      fountainMeshCount >= 20,
      `expected sculpted podracer monument on fountain (>= 20 meshes), got ${fountainMeshCount}`
    );

    for (const c of citizens) {
      assert.ok(c.homeX >= MOS_ESPA_CITY_CLAMP.minX && c.homeX <= MOS_ESPA_CITY_CLAMP.maxX);
      assert.ok(c.homeZ >= MOS_ESPA_CITY_CLAMP.minZ && c.homeZ <= MOS_ESPA_CITY_CLAMP.maxZ);
    }
  });

  it('builds all 3 interior zones within <=3 point light budget and valid spawn/collider clearances', () => {
    const watto = buildWattosShopInterior(tex);
    assert.ok(watto.pointLights.length >= 1 && watto.pointLights.length <= 3);
    assert.ok(watto.boxes.length >= 4 && watto.circles.length >= 3);
    assert.ok(watto.wattoRig.wingL && watto.wattoRig.wingR && watto.wattoRig.bodyGroup);
    assert.ok(watto.excludeFromBatch.includes(watto.wattoRig.group));
    assert.ok(watto.excludeFromBatch.includes(watto.holoEngineSpin));
    assert.ok(watto.excludeFromBatch.includes(watto.pitDroidArm));
    let holoMeshCount = 0;
    watto.holoEngineSpin.traverse((o) => {
      if (o instanceof THREE.Mesh) holoMeshCount += 1;
    });
    assert.ok(
      holoMeshCount >= 20,
      `expected full 3D podracer hologram in Watto's shop (>= 20 meshes), got ${holoMeshCount}`
    );
    assert.ok(
      WATTOS_INTERIOR_BOUNDS.spawnPos[2] > WATTOS_INTERIOR_BOUNDS.minZ &&
        WATTOS_INTERIOR_BOUNDS.spawnPos[2] < WATTOS_INTERIOR_BOUNDS.maxZ
    );

    const cantina = buildMosEspaCantinaInterior(tex);
    assert.ok(cantina.pointLights.length >= 1 && cantina.pointLights.length <= 3);
    assert.ok(cantina.boxes.length >= 4);
    assert.ok(cantina.excludeFromBatch.includes(cantina.holoStageSpin));
    assert.ok(
      MOS_ESPA_CANTINA_BOUNDS.spawnPos[2] > MOS_ESPA_CANTINA_BOUNDS.minZ &&
        MOS_ESPA_CANTINA_BOUNDS.spawnPos[2] < MOS_ESPA_CANTINA_BOUNDS.maxZ
    );

    const armory = buildMosEspaArmoryInterior(tex);
    assert.ok(armory.pointLights.length >= 1 && armory.pointLights.length <= 3);
    assert.ok(armory.boxes.length >= 4 && armory.circles.length >= 2);
    assert.ok(armory.excludeFromBatch.includes(armory.holoRangeTarget));
    assert.ok(
      MOS_ESPA_ARMORY_BOUNDS.spawnPos[2] > MOS_ESPA_ARMORY_BOUNDS.minZ &&
        MOS_ESPA_ARMORY_BOUNDS.spawnPos[2] < MOS_ESPA_ARMORY_BOUNDS.maxZ
    );
  });

  it('removes the duplicate center betting stand and preserves single left bookie + right ticket booth in Arena Lobby', async () => {
    const { buildMosEspaArenaGroup } = await import('./wastesAndArena.ts');
    const arena = buildMosEspaArenaGroup(tex);
    const hasCenterDuplicate = arena.circles.some(
      (c) => Math.hypot(c.x - 0, c.z - 52.5) < 1.2
    );
    assert.equal(hasCenterDuplicate, false, 'duplicate center betting stand at (0, 52.5) must be removed');
    const hasBookie = arena.circles.some((c) => Math.hypot(c.x - -4.6, c.z - 49.5) < 0.2);
    const hasTicket = arena.circles.some((c) => Math.hypot(c.x - 4.6, c.z - 49.5) < 0.2);
    assert.equal(hasBookie, true, 'expected left podrace betting stand collider at (-4.6, 49.5)');
    assert.equal(hasTicket, true, 'expected right arena ticket booth collider at (4.6, 49.5)');
  });

  it('validates MOS_ESPA_SHOPS catalog items, costs & computeClassStats permanent bonuses', () => {
    const shopIds: MosEspaShopId[] = [
      'wattos_shop',
      'mos_espa_armory',
      'mos_espa_cantina',
      'mos_espa_market',
      'mos_espa_speeder',
    ];
    for (const id of shopIds) {
      const shop = MOS_ESPA_SHOPS[id];
      assert.ok(shop, `missing shop ${id}`);
      assert.ok(shop.items.length >= 2, `shop ${id} should have multiple items`);
      for (const item of shop.items) {
        assert.ok(item.creditCost > 0, `item ${item.id} must have positive creditCost`);
        if (item.kind === 'gear_item') {
          assert.ok(item.itemId && ITEMS[item.itemId], `missing ITEMS def for ${item.itemId}`);
          assert.equal(ITEMS[item.itemId].tradeable, true);
        }
      }
    }

    const base = computeClassStats('bounty_hunter');
    const boosted = computeClassStats('bounty_hunter', {
      hasWattoPlate: true,
      hasBeskarPauldrons: true,
      hasTactCapacitor: true,
      hasHeavyBlasterKit: true,
      hasHuttSignet: true,
      hasPalaceKey: true,
    });
    assert.equal(boosted.maxHp, PLAYER_CLASSES.bounty_hunter.baseMaxHp + 15 + 25 + 15);
    assert.equal(boosted.maxEnergy, base.maxEnergy + 20 + 20);
    assert.equal(boosted.blasterDamage, base.blasterDamage + 6);
  });

  it('registers all Mos Espa interior zones across save validation, satMap & multiplayer', () => {
    const interiorZones = ['wattos_shop', 'mos_espa_cantina', 'mos_espa_armory'] as const;
    for (const z of interiorZones) {
      assert.ok(
        isValidSaveShape({ zone: z, playerPos: [0, 0, 8], credits: 100, inventory: [] }),
        `localSave should accept zone=${z}`
      );
      assert.ok(SAT_MAP_ZONE_ORDER.includes(z), `SAT_MAP_ZONE_ORDER missing ${z}`);
      assert.equal(ZONE_MAP_BOUNDS[z].isInterior, true, `ZONE_MAP_BOUNDS[${z}] should be interior`);
      assert.ok(isValidZoneId(z), `multiplayerProtocol isValidZoneId should accept ${z}`);
    }
    assert.ok(
      ZONE_MAP_BOUNDS.mos_espa.maxZ >= 150,
      `ZONE_MAP_BOUNDS.mos_espa.maxZ (${ZONE_MAP_BOUNDS.mos_espa.maxZ}) must cover expanded city`
    );
  });
});
