import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CANTINA_GLB_ENTRY_SPAWN,
  applyStepUpGate,
  clipCameraSegmentAgainstBoxes,
  computeFallDamage,
  isVerticallyColliding,
  mergeOccupancyGridToBoxes,
  resolveHeightAwareColliders,
  stepVerticalFall,
  type HeightBoxCollider,
  type HeightCircleCollider,
} from './collisionPhysics';
import { extractInteriorWallBoxesFromObject3D } from './glbLoader';

test('isVerticallyColliding respects minY/maxY spans and step clearance', () => {
  // Ground-level solid wall (y=0..4) collides at floor level and below roof
  assert.equal(isVerticallyColliding(0, 1.75, 0.52, 0, 4), true);
  assert.equal(isVerticallyColliding(2.5, 1.75, 0.52, 0, 4), true);
  // Standing on roof (y=4.0 >= maxY - stepClearance) does NOT collide horizontally with lower wall
  assert.equal(isVerticallyColliding(4.0, 1.75, 0.52, 0, 4), false);
  // Overhead parapet starting at minY=4.2 does NOT block walking underneath at y=0
  assert.equal(isVerticallyColliding(0, 1.75, 0.52, 4.2, 5.4), false);
  // Overhead parapet DOES block when standing on the upper deck at y=3.6
  assert.equal(isVerticallyColliding(3.6, 1.75, 0.52, 4.2, 5.4), true);
});

test('resolveHeightAwareColliders ejects players trapped inside AABB or coincident with center', () => {
  const boxes: HeightBoxCollider[] = [
    { minX: 10, maxX: 14, minZ: -2, maxZ: 2, minY: 0, maxY: 4 },
  ];
  const circles: HeightCircleCollider[] = [
    { x: -5, z: 3, r: 1.5, minY: 0, maxY: 3 },
  ];

  // Deep inside AABB -> pushed out past nearest face + playerRadius
  const [exX, exZ] = resolveHeightAwareColliders(10.6, 0.2, 0, 0.5, [], boxes);
  assert.ok(exX <= 10 - 0.5 + 1e-6, `Expected exX <= 9.5, got ${exX}`);
  assert.equal(exZ, 0.2);

  // Coincident with circle center -> pushed outward by c.r + playerRadius
  const [cx, cz] = resolveHeightAwareColliders(-5, 3, 0, 0.5, circles, []);
  assert.ok(Math.hypot(cx - -5, cz - 3) >= 2.0 - 1e-6);

  // Walking across roof at y=4.0 clears the 0..4 box completely
  const [topX, topZ] = resolveHeightAwareColliders(12, 0, 4.0, 0.5, [], boxes);
  assert.equal(topX, 12);
  assert.equal(topZ, 0);
});

test('resolveHeightAwareColliders handles multi-pass corner intersections cleanly', () => {
  const cornerBoxes: HeightBoxCollider[] = [
    { minX: 0, maxX: 4, minZ: 0, maxZ: 1, minY: 0, maxY: 3 },
    { minX: 0, maxX: 1, minZ: 0, maxZ: 4, minY: 0, maxY: 3 },
  ];
  const [rx, rz] = resolveHeightAwareColliders(0.2, 0.2, 0, 0.5, [], cornerBoxes, { iterations: 3 });
  assert.ok(rx <= 0 || rz <= 0, `Expected outside L-corner, got (${rx}, ${rz})`);
});

test('applyStepUpGate blocks steep 3.8m vertical cliffs while permitting lateral slide', () => {
  const groundAt = (x: number, z: number) => (x > 5 ? 3.8 : 0);
  const identity = (x: number, z: number): [number, number] => [x, z];

  // Moving diagonally (+x across cliff edge, +z along cliff edge) from x=4.9, z=2.0
  const [rx, rz] = applyStepUpGate({
    prevX: 4.9,
    prevZ: 2.0,
    candX: 5.2,
    candZ: 2.4,
    currentY: 0,
    grounded: true,
    sampleGroundY: groundAt,
    resolveHoriz: identity,
  });
  assert.equal(rx, 4.9, 'Should block stepping up 3.8m vertical wall');
  assert.equal(rz, 2.4, 'Should slide smoothly along open Z axis');

  // Gradual ramp (+0.4m step) is allowed
  const [rampX, rampZ] = applyStepUpGate({
    prevX: 4.9,
    prevZ: 2.0,
    candX: 5.2,
    candZ: 2.4,
    currentY: 0,
    grounded: true,
    sampleGroundY: (x) => (x > 5 ? 0.4 : 0),
    resolveHoriz: identity,
  });
  assert.equal(rampX, 5.2);
  assert.equal(rampZ, 2.4);
});

test('stepVerticalFall accelerates downward with gravity instead of clipping to lower floor', () => {
  // Stepping off a 4m ledge at y=4.0 above groundY=0
  const f1 = stepVerticalFall({
    currentY: 4.0,
    vy: 0,
    grounded: true,
    fallStartY: 4.0,
    airTime: 0,
    groundY: 0,
    dt: 0.05,
  });
  assert.equal(f1.grounded, false);
  assert.equal(f1.landed, false);
  assert.ok(f1.y > 3.5 && f1.y < 4.0, `Expected smooth mid-air drop, got y=${f1.y}`);
  assert.ok(f1.vy < 0);

  // Simulate falling until landing on groundY=0
  let state = f1;
  let steps = 0;
  while (!state.landed && steps < 100) {
    state = stepVerticalFall({
      currentY: state.y,
      vy: state.vy,
      grounded: state.grounded,
      fallStartY: state.fallStartY,
      airTime: state.airTime,
      groundY: 0,
      dt: 0.03,
    });
    steps += 1;
  }
  assert.equal(state.grounded, true);
  assert.equal(state.landed, true);
  assert.equal(state.y, 0);
  assert.equal(state.vy, 0);
  assert.ok(Math.abs(state.dropHeight - 4.0) < 1e-6);
  assert.ok(steps > 10, `Expected multi-frame fall from 4m ledge, took ${steps} frames`);
});

test('computeFallDamage scales with drop height and caps scripted pit drops', () => {
  assert.equal(computeFallDamage(4.0, 100), 0);
  assert.equal(computeFallDamage(7.5, 100), 0);
  assert.ok(computeFallDamage(12.0, 100) > 0);
  assert.equal(computeFallDamage(40.0, 100), 60);
  // Scripted Jabba Pit drop never one-shots player even when low HP
  assert.ok(computeFallDamage(11.0, 15, { isScriptedPitDrop: true }) <= 7);
});

test('mergeOccupancyGridToBoxes merges contiguous occupied cells into compact rectangles', () => {
  // 4x4 grid with a 2x3 solid block + 1 isolated cell
  const occupied = new Uint8Array([
    1, 1, 0, 0,
    1, 1, 0, 0,
    1, 1, 0, 0,
    0, 0, 0, 1,
  ]);
  const boxes = mergeOccupancyGridToBoxes(occupied, 4, 4, -2, -2, 1.0, { minY: 0, maxY: 3.5 });
  assert.equal(boxes.length, 2);
  assert.deepEqual(boxes[0], { minX: -2, maxX: 0, minZ: -2, maxZ: 1, minY: 0, maxY: 3.5 });
  assert.deepEqual(boxes[1], { minX: 1, maxX: 2, minZ: 1, maxZ: 2, minY: 0, maxY: 3.5 });
});

test('extractInteriorWallBoxesFromObject3D blocks interior walls while keeping floor and doorway clear', () => {
  const room = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial();

  // Floor & ceiling (should be ignored)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), mat);
  floor.name = 'Chao_Floor';
  floor.position.set(0, -0.1, 0);
  room.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10), mat);
  ceiling.name = 'Teto_Ceiling';
  ceiling.position.set(0, 3.6, 0);
  room.add(ceiling);

  // Solid west wall at x=-4.8
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.4, 10), mat);
  westWall.name = 'Parede_West';
  westWall.position.set(-4.8, 1.7, 0);
  room.add(westWall);

  // Solid east wall at x=+4.8
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.4, 10), mat);
  eastWall.name = 'Parede_East';
  eastWall.position.set(4.8, 1.7, 0);
  room.add(eastWall);

  // Interior bar counter at center-right
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 3.0), mat);
  bar.name = 'Bancada_Bar';
  bar.position.set(1.5, 0.6, 0);
  room.add(bar);

  // Door mesh at north exit (should be skipped because of "Porta" name)
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 0.2), mat);
  door.name = 'Porta_North';
  door.position.set(0, 1.2, -4.8);
  room.add(door);

  const boxes = extractInteriorWallBoxesFromObject3D(room, {
    cellSize: 0.35,
    clearZones: [{ minX: -1.1, maxX: 1.1, minZ: -5.2, maxZ: -3.6 }],
  });

  assert.ok(boxes.length >= 3, `Expected wall & bar boxes, got ${boxes.length}`);

  // Walking into west wall at (-4.8, 0) must push player back inside (> -4.4)
  const [wx] = resolveHeightAwareColliders(-4.6, 0, 0, 0.45, [], boxes);
  assert.ok(wx > -4.4, `Expected west wall to block player, got x=${wx.toFixed(2)}`);

  // Walking into bar at (1.5, 0) must eject player outside the bar
  const [bx, bz] = resolveHeightAwareColliders(1.5, 0, 0, 0.45, [], boxes);
  assert.ok(
    bx < 0.3 || bx > 2.7 || bz < -1.7 || bz > 1.7,
    `Expected bar to eject player, got (${bx.toFixed(2)}, ${bz.toFixed(2)})`
  );

  // Open interior aisle at (-1.8, 0) and north doorway at (0, -4.5) stay completely clear
  const [ax, az] = resolveHeightAwareColliders(-1.8, 0, 0, 0.45, [], boxes);
  assert.equal(ax, -1.8);
  assert.equal(az, 0);

  const [dx, dz] = resolveHeightAwareColliders(0, -4.5, 0, 0.45, [], boxes);
  assert.equal(dx, 0);
  assert.equal(dz, -4.5);
});

test('clipCameraSegmentAgainstBoxes pulls camera in front of interior walls without clipping', () => {
  const walls: HeightBoxCollider[] = [
    { minX: -0.34, maxX: 0.34, minZ: -13.6, maxZ: -9.52 },
  ];

  // Camera boom extending through east partition wall from (-1.2, -12.0) to (+1.4, -12.0)
  const [cx, cz] = clipCameraSegmentAgainstBoxes(-1.2, -12.0, 1.4, -12.0, walls, 0.24, 0.1);
  assert.ok(cx <= -0.34 - 0.24 + 1e-6, `Expected camera pulled before wall (x <= -0.58), got ${cx}`);
  assert.equal(cz, -12.0);

  // Unobstructed segment along the open hallway stays untouched
  const [ox, oz] = clipCameraSegmentAgainstBoxes(-2.0, -12.5, -2.6, -15.0, walls, 0.24, 0.1);
  assert.equal(ox, -2.6);
  assert.equal(oz, -15.0);
});

test('CANTINA_GLB_ENTRY_SPAWN sits cleanly inside open entry hallway with full body and camera clearance', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevSelf = g.self;
  const prevWindow = g.window;
  const prevDocument = g.document;
  const prevBitmap = g.createImageBitmap;
  g.self = globalThis;
  g.window = globalThis;
  g.document = { createElementNS: () => ({ style: {} }) };
  g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

  try {
    const buf = fs.readFileSync('public/models/mos_eisley_cantina_star_wars.glb');
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(ab, '', (parsed) => resolve(parsed as unknown as { scene: THREE.Group }), reject);
    });

    const cloned = gltf.scene;
    cloned.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(cloned);
    const center = rawBox.getCenter(new THREE.Vector3());
    const minY = rawBox.min.y;

    const group = new THREE.Group();
    cloned.position.set(-center.x, -minY, -center.z);
    group.add(cloned);
    group.position.set(-1, -0.99, 0);
    group.rotation.set(0, THREE.MathUtils.degToRad(90), 0);
    group.updateMatrixWorld(true);

    const wallBoxes = extractInteriorWallBoxesFromObject3D(cloned, {
      cellSize: 0.34,
      minY: 0.15,
      maxY: 2.1,
    });

    const [sx, , sz] = CANTINA_GLB_ENTRY_SPAWN;
    const [rx, rz] = resolveHeightAwareColliders(sx, sz, 0, 0.52, [], wallBoxes, { iterations: 4 });
    assert.equal(rx, sx, `Cantina entry spawn x=${sx} collided with a wall (pushed to ${rx})`);
    assert.equal(rz, sz, `Cantina entry spawn z=${sz} collided with a wall (pushed to ${rz})`);

    // 3rd-person camera directly behind entry spawn (facing +z) must not clip a wall either
    const [camX, camZ] = clipCameraSegmentAgainstBoxes(sx - 0.62, sz, sx - 0.62, sz - 2.55, wallBoxes, 0.24, 0.12);
    assert.equal(camX, sx - 0.62);
    assert.equal(camZ, sz - 2.55);
  } finally {
    g.self = prevSelf;
    g.window = prevWindow;
    g.document = prevDocument;
    g.createImageBitmap = prevBitmap;
  }
});


