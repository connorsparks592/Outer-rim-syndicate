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
  DEFAULT_AT_ST_GLB_ASSET_ID,
  DEFAULT_BUNDLED_MANIFEST,
  DEFAULT_C3PO_GLB_ASSET_ID,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_CANTINA_PLACEMENT_ID,
  DEFAULT_JYN_ERSO_GLB_ASSET_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  DEFAULT_STORMTROOPER_GLB_ASSET_ID,
  DEFAULT_TWILEK_GLB_ASSET_ID,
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
import { inspectModelFile, normalizeGlbMaterials, synthesizeHumanoidLocomotionClip } from './glbLoader';
import { createAllBakedStormtrooperClips } from './bakedStormtrooperAnims';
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
  assert.equal(GLB_CHARACTER_SLOT_LABELS.npc_twilek, "Twi'lek NPCs");
  assert.equal(GLB_CHARACTER_SLOT_LABELS.at_st, 'Imperial AT-ST Walkers');
  assert.equal(GLB_CHARACTER_SLOT_LABELS.npc_droid, 'Protocol / C-3PO Droids');
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.player?.assetId, DEFAULT_STORMTROOPER_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_guard?.assetId, DEFAULT_STORMTROOPER_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_female?.assetId, DEFAULT_JYN_ERSO_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_droid?.assetId, DEFAULT_C3PO_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_twilek?.assetId, DEFAULT_TWILEK_GLB_ASSET_ID);
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.at_st?.assetId, DEFAULT_AT_ST_GLB_ASSET_ID);
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/models/star_wars_-_c3po.glb')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/models/twilek_standard_walk.glb')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/models/star_wars_at-st_rigged.glb')));

  // Verify Twi'lek transparent cornea material stays transparent instead of turning solid black
  const twilekEyeGroup = new THREE.Group();
  const corneaMat = new THREE.MeshStandardMaterial({
    name: 'M_Cornee_Twilek',
    color: new THREE.Color(0.012, 0.011, 0.011),
    transparent: true,
    opacity: 0,
  });
  const corneaMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), corneaMat);
  twilekEyeGroup.add(corneaMesh);
  normalizeGlbMaterials(twilekEyeGroup, { convertStandardToPhong: true });
  const outMat = corneaMesh.material as unknown as THREE.MeshPhongMaterial;
  assert.equal(outMat.transparent, true);
  assert.ok(outMat.opacity < 0.2, `Expected transparent cornea opacity, got ${outMat.opacity}`);
  assert.equal(outMat.depthWrite, false);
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

test('Baked Patrol Rifle Idle and Walk clips are valid and permanently wired to patrols and player', () => {
  const clips = createAllBakedStormtrooperClips();
  const idleClip = clips.find((c) => c.name === 'Patrol Rifle Idle');
  const walkClip = clips.find((c) => c.name === 'Patrol Rifle Walk');

  assert.ok(idleClip, 'Expected baked Patrol Rifle Idle clip');
  assert.ok(walkClip, 'Expected baked Patrol Rifle Walk clip');
  assert.ok(idleClip.duration > 5.5 && idleClip.duration < 6.2, `Unexpected idle duration: ${idleClip.duration}`);
  assert.ok(walkClip.duration > 1.1 && walkClip.duration < 1.5, `Unexpected walk duration: ${walkClip.duration}`);
  assert.equal(idleClip.tracks.length, 23);
  assert.equal(walkClip.tracks.length, 23);

  for (const clip of [idleClip, walkClip]) {
    for (const track of clip.tracks) {
      assert.ok(track.times.length >= 2, `${clip.name}:${track.name} should have keyframes`);
      for (let i = 0; i < track.values.length; i++) {
        assert.ok(Number.isFinite(track.values[i]), `${clip.name}:${track.name} has non-finite value`);
      }
    }
  }

  const trooperAsset = DEFAULT_BUNDLED_MANIFEST.assets.find(
    (a) => a.id === DEFAULT_STORMTROOPER_GLB_ASSET_ID
  );
  assert.ok(trooperAsset?.clipNames?.includes('Patrol Rifle Idle'));
  assert.ok(trooperAsset?.clipNames?.includes('Patrol Rifle Walk'));

  for (const slotKey of ['player', 'npc_guard'] as const) {
    const slot = DEFAULT_BUNDLED_MANIFEST.slots[slotKey];
    assert.equal(slot?.clipMap?.idle, 'Patrol Rifle Idle');
    assert.equal(slot?.clipMap?.idle_3, 'Patrol Rifle Idle');
    assert.equal(slot?.clipMap?.walk, 'Patrol Rifle Walk');
  }

  const diskManifestPath = path.resolve(process.cwd(), 'public/models/manifest.json');
  const diskManifest = JSON.parse(fs.readFileSync(diskManifestPath, 'utf8'));
  for (const slotKey of ['player', 'npc_guard'] as const) {
    assert.equal(diskManifest.slots?.[slotKey]?.clipMap?.idle, 'Patrol Rifle Idle');
    assert.equal(diskManifest.slots?.[slotKey]?.clipMap?.idle_3, 'Patrol Rifle Idle');
    assert.equal(diskManifest.slots?.[slotKey]?.clipMap?.walk, 'Patrol Rifle Walk');
  }
  assert.equal(diskManifest.slots?.npc_female?.clipMap?.idle, 'Take 001');
  assert.equal(DEFAULT_BUNDLED_MANIFEST.slots.npc_female?.clipMap?.walk, undefined);
});

test('Jyn Erso material normalization fixes omitted-PBR metallic face and enables double-sided hair/cloth', () => {
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const faceTex = new THREE.DataTexture(new Uint8Array([220, 180, 160, 255]), 1, 1);
  const bodyTex = new THREE.DataTexture(new Uint8Array([40, 38, 36, 255]), 1, 1);

  // Matches glTF 2.0 default when LA_hero_face omits metallicFactor/roughnessFactor (both 1.0)
  const faceMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      name: 'LA_hero_face',
      map: faceTex,
      metalness: 1.0,
      roughness: 1.0,
    })
  );
  faceMesh.name = 'Object_10';

  const bodyMesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      name: 'LA_HERO_BODY',
      map: bodyTex,
      metalness: 0.0,
      roughness: 0.5,
      specularIntensity: 0.0,
    })
  );
  bodyMesh.name = 'Object_8';

  root.add(faceMesh, bodyMesh);
  normalizeGlbMaterials(root);

  const outFace = faceMesh.material as unknown as THREE.MeshPhongMaterial;
  const outBody = bodyMesh.material as unknown as THREE.MeshPhongMaterial;

  assert.equal(outFace.isMeshPhongMaterial, true);
  assert.equal(outBody.isMeshPhongMaterial, true);
  assert.equal(outFace.side, THREE.DoubleSide);
  assert.equal(outBody.side, THREE.DoubleSide);
  assert.ok(outFace.specular.r < 0.15, `Expected matte skin specular on LA_hero_face, got ${outFace.specular.r}`);
  assert.ok(outBody.specular.r < 0.15, `Expected matte cloth specular on LA_HERO_BODY, got ${outBody.specular.r}`);
  assert.ok(outFace.emissive.r > 0, 'Expected subtle warm ambient bounce on LA_hero_face');
  assert.ok(outBody.emissive.r > 0, 'Expected subtle dark-shadow lift on LA_HERO_BODY');
  assert.ok((outFace.map?.anisotropy ?? 1) >= 4, 'Expected anisotropic filtering on face texture');
});

test('synthesizeHumanoidLocomotionClip builds full-body 23-track seamless walk and run clips for jyn_erso.glb', () => {
  const glbPath = path.resolve(process.cwd(), 'public/models/jyn_erso.glb');
  assert.ok(fs.existsSync(glbPath), 'Expected public/models/jyn_erso.glb on disk');

  const buf = fs.readFileSync(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const skinJointSet = new Set<number>(gltf.skins[0].joints);

  const nodes: THREE.Object3D[] = gltf.nodes.map((n: any, i: number) => {
    const obj = skinJointSet.has(i) ? new THREE.Bone() : new THREE.Object3D();
    obj.name = THREE.PropertyBinding.sanitizeNodeName(n.name || `node_${i}`);
    if (n.matrix) {
      obj.matrix.fromArray(n.matrix);
      obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    return obj;
  });
  gltf.nodes.forEach((n: any, i: number) => {
    if (n.children) n.children.forEach((c: number) => nodes[i].add(nodes[c]));
  });
  const root = new THREE.Group();
  gltf.scenes[0].nodes.forEach((ni: number) => root.add(nodes[ni]));
  root.updateMatrixWorld(true);

  const walkClip = synthesizeHumanoidLocomotionClip(root, 'walk');
  const runClip = synthesizeHumanoidLocomotionClip(root, 'run');
  assert.ok(walkClip, 'Expected synthesized walk clip for Jyn Erso');
  assert.ok(runClip, 'Expected synthesized run clip for Jyn Erso');
  assert.equal(walkClip.tracks.length, 23, `Expected 23 full-body tracks, got ${walkClip.tracks.length}`);
  assert.equal(runClip.tracks.length, 23);

  const trackNames = new Set(walkClip.tracks.map((t) => t.name));
  assert.ok(trackNames.has('mixamorigSpine_15.quaternion'), 'Spine_15 should be cleanly matched without suffix collision');
  assert.ok(trackNames.has('mixamorigSpine1_16.quaternion'));
  assert.ok(trackNames.has('mixamorigSpine2_17.quaternion'));
  assert.ok(trackNames.has('mixamorigLeftArm_19.quaternion'));
  assert.ok(trackNames.has('mixamorigRightArm_42.quaternion'));
  assert.ok(trackNames.has('mixamorigLeftFoot_7.quaternion'));
  assert.ok(trackNames.has('mixamorigRightFoot_12.quaternion'));

  // Verify seamless loop & finite keyframes
  for (const track of walkClip.tracks) {
    const stride = track.getValueSize();
    for (let i = 0; i < track.values.length; i++) {
      assert.ok(Number.isFinite(track.values[i]), `${track.name} has non-finite value`);
    }
    const lastStart = track.values.length - stride;
    for (let k = 0; k < stride; k++) {
      assert.ok(
        Math.abs(track.values[k] - track.values[lastStart + k]) < 1e-4,
        `${track.name} loop seam mismatch at component ${k}`
      );
    }
  }
});

