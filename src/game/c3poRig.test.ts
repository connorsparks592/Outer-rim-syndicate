import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildProceduralC3poRig, C3PO_BONE_NAMES } from './c3poRig';

test('buildProceduralC3poRig skins static 3-mesh C-3PO into 13 articulated movie-accurate bones', () => {
  const root = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(124, 158, 36, 6, 12, 2);
  bodyGeo.translate(0, 79, 0);
  const bodyMesh = new THREE.Mesh(
    bodyGeo,
    new THREE.MeshPhongMaterial({ name: 'Body', color: 0xd4af37 })
  );
  bodyMesh.name = 'Object_3';
  root.add(bodyMesh);

  const blackGeo = new THREE.BoxGeometry(100, 96, 22, 4, 6, 2);
  blackGeo.translate(0, 84, 0);
  const blackMesh = new THREE.Mesh(
    blackGeo,
    new THREE.MeshPhongMaterial({ name: 'BodyBlack', color: 0x111111 })
  );
  blackMesh.name = 'Object_2';
  root.add(blackMesh);

  const headGeo = new THREE.BoxGeometry(21, 30, 24, 2, 2, 2);
  headGeo.translate(0, 168.5, 0);
  const headMesh = new THREE.Mesh(
    headGeo,
    new THREE.MeshPhongMaterial({ name: 'Head', color: 0xd4af37 })
  );
  headMesh.name = 'Object_4';
  root.add(headMesh);

  const rig = buildProceduralC3poRig(root);
  assert.ok(rig, 'Expected procedural C-3PO rig handle');
  assert.equal(rig.skeleton.bones.length, C3PO_BONE_NAMES.length);
  assert.equal(rig.skinnedMeshes.length, 3);
  assert.equal(bodyMesh.visible, false);
  assert.equal(blackMesh.visible, false);
  assert.equal(headMesh.visible, false);

  // Every vertex skinWeight sum must equal 1.0
  for (const sk of rig.skinnedMeshes) {
    const sw = sk.geometry.getAttribute('skinWeight');
    for (let i = 0; i < sw.count; i++) {
      const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      assert.ok(Math.abs(sum - 1) < 1e-4, `Vertex ${i} weights summed to ${sum}`);
    }
  }

  // Iconic movie posture: arms drawn in, elbows bent forward (+Z)
  assert.ok(rig.bones.leftShoulder.rotation.z < -0.2);
  assert.ok(rig.bones.rightShoulder.rotation.z > 0.2);
  assert.ok(rig.bones.leftForearm.rotation.x < -0.9);
  assert.ok(rig.bones.rightForearm.rotation.x < -0.9);

  // Motion sanity: head tilts/turns over time and legs shuffle while walking
  const headYaw0 = rig.bones.head.rotation.y;
  rig.update(2.4, 0);
  assert.notEqual(rig.bones.head.rotation.y, headYaw0);
  rig.update(0.32, 1.0);
  assert.ok(Math.abs(rig.bones.leftThigh.rotation.x) > 0.05);

  rig.dispose();
});
