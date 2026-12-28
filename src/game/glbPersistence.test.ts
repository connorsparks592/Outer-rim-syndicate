import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
} from './glbIndexedDb';
import { zipSync } from 'fflate';
import {
  DEFAULT_BUNDLED_MANIFEST,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_CANTINA_PLACEMENT_ID,
  DEFAULT_JYN_ERSO_GLB_ASSET_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  DEFAULT_STORMTROOPER_GLB_ASSET_ID,
  GLB_CHARACTER_SLOT_LABELS,
  isCantinaShellReplacementPlacement,
  loadGlbManifest,
  PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS,
  PERMANENT_DEFAULT_BLASTER_URL,
  PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS,
  PERMANENT_DEFAULT_CANTINA_URL,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
  PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS,
  PERMANENT_DEFAULT_STORMTROOPER_URL,
  resolveModelUrl,
} from './glbStore';
import { extractModelFilesFromZip, isModelCompanionImageFile } from './modelPackUnzip';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { inspectModelFile, normalizeGlbMaterials } from './glbLoader';
import { DEFAULT_BUNDLED_TEXTURE_MANIFEST, prepareCanvasTextureForSize } from './textureStore';

function installMockIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();

  const makeReq = <T>(exec: () => T) => {
    const req: {
      result?: T;
      error?: Error;
      onsuccess?: () => void;
      onerror?: () => void;
      onupgradeneeded?: () => void;
      onblocked?: () => void;
    } = {};
    queueMicrotask(() => {
      try {
        req.result = exec();
        req.onsuccess?.();
      } catch (err) {
        req.error = err instanceof Error ? err : new Error(String(err));
        req.onerror?.();
      }
    });
    return req;
  };

  const makeDb = (storeMap: Map<string, unknown>) => ({
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
    },
    createObjectStore: (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
    },
    transaction: (storeName: string) => {
      const tx: {
        oncomplete?: () => void;
        onerror?: () => void;
        onabort?: () => void;
        objectStore: (name: string) => {
          put: (value: { slot: string }) => unknown;
          get: (key: string) => unknown;
          delete: (key: string) => unknown;
        };
      } = {
        objectStore: () => {
          const target = stores.get(storeName) ?? storeMap;
          return {
            put: (value: { slot: string }) => {
              target.set(value.slot, value);
              queueMicrotask(() => tx.oncomplete?.());
              return {};
            },
            get: (key: string) => makeReq(() => target.get(key)),
            delete: (key: string) => {
              target.delete(key);
              queueMicrotask(() => tx.oncomplete?.());
              return {};
            },
          };
        },
      };
      return tx;
    },
    close: () => {},
  });

  (globalThis as Record<string, unknown>).indexedDB = {
    open: () => {
      const req: {
        result?: ReturnType<typeof makeDb>;
        onsuccess?: () => void;
        onerror?: () => void;
        onupgradeneeded?: () => void;
        onblocked?: () => void;
      } = {};
      queueMicrotask(() => {
        if (!stores.has('glb_models')) {
          stores.set('glb_models', new Map());
        }
        const db = makeDb(stores.get('glb_models')!);
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

test('IndexedDB binary GLB persistence stores, loads, and clears ArrayBuffers cleanly', async () => {
  installMockIndexedDb();

  // Confirm empty on fresh launch / APK install
  assert.equal(await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT), null);
  assert.equal(await loadSavedCharacterGlbRecord(), null);

  // Store minimal valid GLB header (magic 'glTF', version 2, length 16)
  const sample = new Uint8Array(24);
  new DataView(sample.buffer).setUint32(0, 0x46546c67, true);
  new DataView(sample.buffer).setUint32(4, 2, true);
  new DataView(sample.buffer).setUint32(8, 24, true);
  sample[12] = 42;

  await storeGlbModel(ACTIVE_CHARACTER_IDB_SLOT, sample.buffer, {
    filename: 'custom_mandalorian.glb',
    name: 'Custom Mandalorian',
  });

  const loaded = await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT);
  assert.ok(loaded instanceof ArrayBuffer);
  assert.equal(loaded.byteLength, 24);
  assert.equal(new Uint8Array(loaded)[12], 42);

  const rec = await loadSavedCharacterGlbRecord();
  assert.ok(rec);
  assert.equal(rec.meta.filename, 'custom_mandalorian.glb');

  await clearGlbModel(ACTIVE_CHARACTER_IDB_SLOT);
  assert.equal(await loadGlbModel(ACTIVE_CHARACTER_IDB_SLOT), null);

  await storeGlbModel('player', sample.buffer);
  await clearSavedCharacterGlb();
  assert.equal(await loadSavedCharacterGlbRecord(), null);
});

test('Permanent Stormtrooper & Cantina defaults are present in bundled manifest', () => {
  assert.equal(
    DEFAULT_BUNDLED_MANIFEST.slots.player?.assetId,
    DEFAULT_PLAYER_GLB_ASSET_ID
  );
  assert.ok(PERMANENT_DEFAULT_STORMTROOPER_URL.endsWith('.glb'));
  assert.ok(PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS.includes('./models/stormtrooper.glb'));

  const cantinaAsset = DEFAULT_BUNDLED_MANIFEST.assets.find(
    (a) => a.id === DEFAULT_CANTINA_GLB_ASSET_ID
  );
  assert.ok(cantinaAsset);
  assert.equal(cantinaAsset.category, 'building');
  assert.equal(cantinaAsset.url, './models/mos_eisley_cantina_star_wars.glb');

  const manifest = loadGlbManifest();
  const cantinaPlacement = manifest.placements.find(
    (p) => p.id === DEFAULT_CANTINA_PLACEMENT_ID
  );
  assert.ok(cantinaPlacement);
  assert.equal(cantinaPlacement.zone, 'cantina');
  assert.equal(cantinaPlacement.hidden, false);
  assert.equal(PERMANENT_DEFAULT_CANTINA_URL, './models/mos_eisley_cantina_star_wars.glb');
  assert.ok(PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS.includes(PERMANENT_DEFAULT_CANTINA_URL));
  assert.equal(isCantinaShellReplacementPlacement(cantinaPlacement), true);
  assert.equal(isCantinaShellReplacementPlacement({ ...cantinaPlacement, hidden: true }), false);
  assert.equal(isCantinaShellReplacementPlacement({ ...cantinaPlacement, zone: 'spaceport' }), false);

  assert.equal(PERMANENT_DEFAULT_BLASTER_URL, './models/star_wars_blaster_e-11_free.glb');
  assert.ok(PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS.includes(PERMANENT_DEFAULT_BLASTER_URL));
  assert.equal(
    PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
    './models/mos_eisley_buildings_props.glb'
  );
  assert.ok(
    PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS.includes(
      PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL
    )
  );
  assert.equal(
    resolveModelUrl('./models/ue4_storm_trooper_rigged__game_ready.glb'),
    './models/ue4_storm_trooper_rigged__game_ready.glb'
  );
  assert.equal(
    resolveModelUrl('https://example.com/model.glb'),
    'https://example.com/model.glb'
  );
  assert.equal(GLB_CHARACTER_SLOT_LABELS.r2d2, 'R2-D2 / Astromech');
  assert.equal(GLB_CHARACTER_SLOT_LABELS.npc_female, 'Female NPCs (Jyn Erso)');
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.player?.assetId, DEFAULT_STORMTROOPER_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_guard?.assetId, DEFAULT_STORMTROOPER_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_female?.assetId, DEFAULT_JYN_ERSO_GLB_ASSET_ID);
});

test('extractModelFilesFromZip extracts .fbx models alongside companion texture images', async () => {
  assert.equal(isModelCompanionImageFile('r2d2_diffuse.png'), true);
  assert.equal(isModelCompanionImageFile('R2_Normal.JPEG'), true);
  assert.equal(isModelCompanionImageFile('panel.webp'), true);
  assert.equal(isModelCompanionImageFile('r2d2.fbx'), false);

  const fakeFbx = new Uint8Array(32).fill(7);
  const fakePng = new Uint8Array(32).fill(1);
  fakePng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const zipped = zipSync({
    'r2-d2/source/r2d2_astromech.fbx': fakeFbx,
    'r2-d2/textures/R2D2_Albedo.png': fakePng,
    'r2-d2/readme.txt': new Uint8Array([65, 66, 67]),
  });

  const extracted = await extractModelFilesFromZip(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength));
  assert.equal(extracted.entries.length, 1);
  assert.equal(extracted.entries[0].name, 'r2d2_astromech.fbx');
  assert.equal(extracted.entries[0].buffer.byteLength, 32);

  assert.equal(extracted.textures.length, 1);
  assert.equal(extracted.textures[0].name, 'R2D2_Albedo.png');
  assert.equal(extracted.textures[0].buffer.byteLength, 32);
});

test('R2-D2 FBX normalizes missing external textures cleanly instead of rendering black, and strips #0025cc tint when textured', async () => {
  const fbxPath = path.resolve(process.cwd(), 'public/models/r2d2_astromech.fbx');
  if (fs.existsSync(fbxPath)) {
    const raw = fs.readFileSync(fbxPath);
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    const inspected = await inspectModelFile(ab, 'r2d2_astromech.fbx');
    assert.equal(inspected.format, 'fbx');
    assert.ok(inspected.triangles > 1000);
  }

  // Case 1: Missing external texture (placeholder tagged by SafeFbxTextureLoader)
  const untexturedRoot = new THREE.Group();
  const nurbs = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhongMaterial());
  nurbs.name = 'NurbsPath';
  untexturedRoot.add(nurbs);

  const missingTex = new THREE.Texture();
  missingTex.userData.__isMissingExternalTex = true;
  const sharedAstromechMat = new THREE.MeshPhongMaterial({
    name: 'Astromech',
    color: 0x0025cc,
    emissive: 0x0025cc,
    specular: 0x0025cc,
    map: missingTex,
  });

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const partColors: Record<string, number> = {};
  for (const name of ['body', 'head', 'main_legs', 'middle_foot', 'front_arms', 'front_side_panels']) {
    const mesh = new THREE.Mesh(geo, sharedAstromechMat);
    mesh.name = name;
    untexturedRoot.add(mesh);
  }

  normalizeGlbMaterials(untexturedRoot);

  assert.equal(nurbs.visible, false);
  untexturedRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const mat = mesh.material as THREE.MeshPhongMaterial;
    assert.equal(mat.map, null, `${mesh.name} should clear missing external map so WebGL never samples black`);
    assert.equal(mat.emissive.getHex(), 0x000000);
    partColors[mesh.name] = mat.color.getHex();
  });

  assert.equal(partColors.head, 0xd4dce6);
  assert.equal(partColors.front_arms, 0x1d4ed8);
  assert.equal(partColors.front_side_panels, 0x1d4ed8);
  assert.equal(partColors.body, 0xeef3f8);
  assert.equal(partColors.main_legs, 0xeef3f8);
  assert.equal(partColors.middle_foot, 0xeef3f8);

  // Case 2: Real diffuse texture supplied alongside Blender's #0025cc placeholder tint
  const realTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  realTex.userData.__isMissingExternalTex = false;
  const texturedMat = new THREE.MeshPhongMaterial({
    name: 'Astromech',
    color: 0x0025cc,
    emissive: 0x0025cc,
    specular: 0x0025cc,
    map: realTex,
  });
  const texturedMesh = new THREE.Mesh(geo, texturedMat);
  texturedMesh.name = 'body';
  const texturedRoot = new THREE.Group();
  texturedRoot.add(texturedMesh);

  normalizeGlbMaterials(texturedRoot);
  const outMat = texturedMesh.material as THREE.MeshPhongMaterial;
  assert.equal(outMat.map, realTex);
  assert.equal(outMat.color.getHex(), 0xffffff);
  assert.equal(outMat.emissive.getHex(), 0x000000);
});

test('DEFAULT_BUNDLED_TEXTURE_MANIFEST references all 5 uploaded textures in public/textures', () => {
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.assets.length, 5);
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots.desert_sand, 'tex_gravelly_sand_diff_2k');
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots.cobblestone_paving, 'tex_worn_brick_floor_diff_2k');
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots.stone_wall_arcade, 'tex_old_sandstone_02_diff_2k');
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots.metal_floor, 'tex_metal_plate_diff_2k');
  assert.equal(DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots.bark_wood, 'tex_wood_floor_worn_diff_2k');
  for (const a of DEFAULT_BUNDLED_TEXTURE_MANIFEST.assets) {
    const diskPath = path.resolve(process.cwd(), 'public/textures', a.filename);
    assert.ok(fs.existsSync(diskPath), `Expected bundled texture file on disk: ${a.filename}`);
  }
});

test('prepareCanvasTextureForSize disposes CanvasTexture when resizing so WebGL2 reallocates immutable storage', () => {
  const fakeCanvas = { width: 512, height: 512 } as unknown as HTMLCanvasElement;
  const tex = new THREE.CanvasTexture(fakeCanvas);
  let disposeCount = 0;
  tex.addEventListener('dispose', () => {
    disposeCount += 1;
  });

  // Same dimensions: should NOT dispose GPU texture
  prepareCanvasTextureForSize(tex, 512, 512);
  assert.equal(disposeCount, 0);
  assert.equal(fakeCanvas.width, 512);
  assert.equal(fakeCanvas.height, 512);

  // Resizing 512 -> 1024 (async 2K texture loaded after Frame 1): MUST dispose first
  prepareCanvasTextureForSize(tex, 1024, 1024);
  assert.equal(disposeCount, 1);
  assert.equal(fakeCanvas.width, 1024);
  assert.equal(fakeCanvas.height, 1024);

  // Restoring 1024 -> 512: MUST dispose again
  prepareCanvasTextureForSize(tex, 512, 512);
  assert.equal(disposeCount, 2);
  assert.equal(fakeCanvas.width, 512);
  assert.equal(fakeCanvas.height, 512);
});

