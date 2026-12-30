import * as THREE from 'three';

/**
 * Bone indices for the procedural 13-bone C-3PO protocol droid skeleton.
 * Derived directly from star_wars_-_c3po.glb world-space A-pose geometry (y: 0..183.6, +Z forward).
 */
export const C3PO_BONE_NAMES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftShoulder',
  'leftForearm',
  'rightShoulder',
  'rightForearm',
  'leftThigh',
  'leftShin',
  'rightThigh',
  'rightShin',
] as const;

export type C3poBoneName = (typeof C3PO_BONE_NAMES)[number];

export interface C3poRigHandle {
  bones: Record<C3poBoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  skinnedMeshes: THREE.SkinnedMesh[];
  restRotations: Record<C3poBoneName, THREE.Euler>;
  update: (elapsed: number, speed: number, phaseOffset?: number) => void;
  dispose: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Converts the static 3-mesh star_wars_-_c3po.glb group (BodyBlack, Body, Head)
 * into a fully articulated 13-bone SkinnedMesh hierarchy matching movie C-3PO posture.
 */
export function buildProceduralC3poRig(root: THREE.Object3D): C3poRigHandle | null {
  root.updateMatrixWorld(true);

  const sourceMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && m.geometry?.attributes?.position) {
      sourceMeshes.push(m);
    }
  });
  if (sourceMeshes.length === 0) return null;

  // Measure actual world bounds so bone pivots adapt cleanly whether in cm or normalized units
  const rootBox = new THREE.Box3().setFromObject(root);
  if (rootBox.isEmpty()) return null;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rootBox.getSize(size);
  rootBox.getCenter(center);
  const scaleRef = size.y / 183.7;
  if (scaleRef <= 1e-4) return null;

  // Convert canonical cm landmark (x, y, z) into root-local space
  const toLocal = (cx: number, cy: number, cz: number): THREE.Vector3 => {
    const worldPos = new THREE.Vector3(
      center.x + cx * scaleRef,
      rootBox.min.y + cy * scaleRef,
      center.z + cz * scaleRef
    );
    return root.worldToLocal(worldPos);
  };

  // Create bone hierarchy
  const makeBone = (name: C3poBoneName, worldCm: [number, number, number], parent?: THREE.Bone, parentCm?: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = `c3po_${name}`;
    const p = parentCm
      ? toLocal(worldCm[0], worldCm[1], worldCm[2]).sub(toLocal(parentCm[0], parentCm[1], parentCm[2]))
      : toLocal(worldCm[0], worldCm[1], worldCm[2]);
    b.position.copy(p);
    if (parent) parent.add(b);
    return b;
  };

  const cmPos: Record<C3poBoneName, [number, number, number]> = {
    hips: [0, 92, 0],
    spine: [0, 108, 0],
    chest: [0, 128, 0],
    neck: [0, 150, 0],
    head: [0, 157, 0],
    leftShoulder: [23, 141, -1],
    leftForearm: [39, 118, 0],
    rightShoulder: [-23, 141, -1],
    rightForearm: [-39, 118, 0],
    leftThigh: [11, 86, 0],
    leftShin: [12, 46, 0],
    rightThigh: [-11, 86, 0],
    rightShin: [-12, 46, 0],
  };

  const hips = makeBone('hips', cmPos.hips);
  const spine = makeBone('spine', cmPos.spine, hips, cmPos.hips);
  const chest = makeBone('chest', cmPos.chest, spine, cmPos.spine);
  const neck = makeBone('neck', cmPos.neck, chest, cmPos.chest);
  const head = makeBone('head', cmPos.head, neck, cmPos.neck);
  const leftShoulder = makeBone('leftShoulder', cmPos.leftShoulder, chest, cmPos.chest);
  const leftForearm = makeBone('leftForearm', cmPos.leftForearm, leftShoulder, cmPos.leftShoulder);
  const rightShoulder = makeBone('rightShoulder', cmPos.rightShoulder, chest, cmPos.chest);
  const rightForearm = makeBone('rightForearm', cmPos.rightForearm, rightShoulder, cmPos.rightShoulder);
  const leftThigh = makeBone('leftThigh', cmPos.leftThigh, hips, cmPos.hips);
  const leftShin = makeBone('leftShin', cmPos.leftShin, leftThigh, cmPos.leftThigh);
  const rightThigh = makeBone('rightThigh', cmPos.rightThigh, hips, cmPos.hips);
  const rightShin = makeBone('rightShin', cmPos.rightShin, rightThigh, cmPos.rightThigh);

  const bones: Record<C3poBoneName, THREE.Bone> = {
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftForearm,
    rightShoulder,
    rightForearm,
    leftThigh,
    leftShin,
    rightThigh,
    rightShin,
  };
  const boneArray = C3PO_BONE_NAMES.map((n) => bones[n]);
  const boneIdx = Object.fromEntries(C3PO_BONE_NAMES.map((n, i) => [n, i])) as Record<C3poBoneName, number>;

  const rigContainer = new THREE.Group();
  rigContainer.name = 'c3po_procedural_rig_container';
  rigContainer.add(hips);
  root.add(rigContainer);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneArray);
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshToRoot = new THREE.Matrix4();
  const v = new THREE.Vector3();

  // Compute clean vertex weights in canonical cm coordinates for each vertex
  const computeWeights = (
    cx: number,
    cy: number,
    isHeadMesh: boolean
  ): [number, number, number, number, number, number, number, number] => {
    if (isHeadMesh || cy >= 156) {
      return [boneIdx.head, 0, 0, 0, 1, 0, 0, 0];
    }

    const absX = Math.abs(cx);
    // Exact arm-torso separation gap measured from star_wars_-_c3po.glb:
    // y<120 gap is 17..42, y 120..136 gap is 22.6..27, shoulder socket begins around |x|=21..23
    const armSplit = cy < 120 ? 22.5 : cy < 136 ? 24.5 : cy < 149 ? 21.5 : 999;

    if (absX > armSplit && cy >= 82 && cy < 150) {
      const isLeft = cx >= 0;
      const bUpper = isLeft ? boneIdx.leftShoulder : boneIdx.rightShoulder;
      const bFore = isLeft ? boneIdx.leftForearm : boneIdx.rightForearm;
      // Blend smoothly around elbow (cm y ~ 118, |x| ~ 39)
      const elbowMetric = (120 - cy) * 0.72 + (absX - 38) * 0.52;
      const foreW = smoothstep(-2.5, 2.5, elbowMetric);
      if (foreW >= 0.999) return [bFore, 0, 0, 0, 1, 0, 0, 0];
      if (foreW <= 0.001) return [bUpper, 0, 0, 0, 1, 0, 0, 0];
      return [bUpper, bFore, 0, 0, 1 - foreW, foreW, 0, 0];
    }

    // Legs (below pelvis y = 89)
    if (cy < 89) {
      const isLeft = cx >= 0;
      const bThigh = isLeft ? boneIdx.leftThigh : boneIdx.rightThigh;
      const bShin = isLeft ? boneIdx.leftShin : boneIdx.rightShin;
      const hipBlend = smoothstep(82, 89, cy);
      const shinW = 1 - smoothstep(42, 50, cy);
      if (hipBlend > 0.01) {
        return [boneIdx.hips, bThigh, 0, 0, hipBlend, 1 - hipBlend, 0, 0];
      }
      if (shinW >= 0.999) return [bShin, 0, 0, 0, 1, 0, 0, 0];
      if (shinW <= 0.001) return [bThigh, 0, 0, 0, 1, 0, 0, 0];
      return [bThigh, bShin, 0, 0, 1 - shinW, shinW, 0, 0];
    }

    // Torso stack: hips -> spine -> chest -> neck
    if (cy < 103) {
      const wSpine = smoothstep(97, 103, cy);
      return [boneIdx.hips, boneIdx.spine, 0, 0, 1 - wSpine, wSpine, 0, 0];
    }
    if (cy < 121) {
      const wChest = smoothstep(114, 121, cy);
      return [boneIdx.spine, boneIdx.chest, 0, 0, 1 - wChest, wChest, 0, 0];
    }
    if (cy < 147) {
      return [boneIdx.chest, 0, 0, 0, 1, 0, 0, 0];
    }
    const wNeck = smoothstep(147, 154, cy);
    return [boneIdx.chest, boneIdx.neck, 0, 0, 1 - wNeck, wNeck, 0, 0];
  };

  for (const src of sourceMeshes) {
    const matName = Array.isArray(src.material)
      ? src.material.map((mm) => mm?.name || '').join(' ')
      : src.material?.name || '';
    const isHeadMesh = /head/i.test(`${src.name} ${matName}`);

    // Bake geometry vertices into root local space so the SkinnedMesh shares the bone root frame cleanly
    const geo = src.geometry.clone();
    meshToRoot.multiplyMatrices(rootInv, src.matrixWorld);
    geo.applyMatrix4(meshToRoot);

    const posAttr = geo.attributes.position;
    const vertCount = posAttr.count;
    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);

    for (let i = 0; i < vertCount; i++) {
      v.fromBufferAttribute(posAttr, i);
      const worldV = v.clone().applyMatrix4(root.matrixWorld);
      const cx = (worldV.x - center.x) / scaleRef;
      const cy = (worldV.y - rootBox.min.y) / scaleRef;
      const [i0, i1, i2, i3, w0, w1, w2, w3] = computeWeights(cx, cy, isHeadMesh);
      const base = i * 4;
      skinIndices[base] = i0;
      skinIndices[base + 1] = i1;
      skinIndices[base + 2] = i2;
      skinIndices[base + 3] = i3;
      skinWeights[base] = w0;
      skinWeights[base + 1] = w1;
      skinWeights[base + 2] = w2;
      skinWeights[base + 3] = w3;
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const skMesh = new THREE.SkinnedMesh(geo, src.material);
    skMesh.name = `skinned_${src.name || 'c3po_part'}`;
    skMesh.castShadow = src.castShadow;
    skMesh.receiveShadow = src.receiveShadow;
    skMesh.frustumCulled = false;
    skMesh.bind(skeleton);
    rigContainer.add(skMesh);
    skinnedMeshes.push(skMesh);

    // Hide the original static mesh so only the skinned version renders
    src.visible = false;
  }

  // Record rest rotations
  const restRotations = Object.fromEntries(
    C3PO_BONE_NAMES.map((n) => [n, bones[n].rotation.clone()])
  ) as Record<C3poBoneName, THREE.Euler>;

  /**
   * Iconic Anthony Daniels / movie C-3PO motion:
   * - Arms drawn in slightly from A-pose, elbows permanently bent forward (~72 deg)
   * - Fussy, anxious side-to-side head tilts & polite scanning glances
   * - Subtle stiff upper-body protocol sway & talking forearm gesture pulses
   * - Short stiff knees-barely-bent shuffle when walking
   */
  const update = (elapsed: number, speed: number, phaseOffset = 0): void => {
    const t = elapsed + phaseOffset;
    const isWalking = speed > 0.08;
    const walkAmt = isWalking ? clamp01(speed / 1.2) : 0;

    // Subtle anxious protocol-droid double-take cadence
    const fussPulse = Math.max(0, Math.sin(t * 0.42)) ** 4;
    const headYaw =
      Math.sin(t * 0.62) * 0.24 +
      Math.sin(t * 1.38) * 0.065 +
      fussPulse * Math.sin(t * 4.4) * 0.14;
    const headTilt = Math.sin(t * 0.85 + 0.65) * 0.095 + fussPulse * 0.05;
    const headPitch = -0.04 + Math.sin(t * 0.51) * 0.055;

    const hipSway = Math.sin(t * (isWalking ? 4.8 : 0.72));
    const walkStride = isWalking ? Math.sin(t * 4.8) : 0;

    // Pelvis & torso stay upright and stiff like a brass suit
    hips.rotation.set(
      0.02 * walkAmt,
      Math.sin(t * 0.46) * 0.05 + walkStride * 0.045 * walkAmt,
      hipSway * (0.016 + 0.036 * walkAmt)
    );
    spine.rotation.set(
      0.015 + Math.sin(t * 1.05) * 0.015,
      Math.sin(t * 0.44 + 0.5) * 0.045,
      -hipSway * 0.012
    );
    chest.rotation.set(
      0.02 + Math.sin(t * 1.05 + 0.4) * 0.02,
      Math.sin(t * 0.54) * 0.075 + fussPulse * Math.sin(t * 2.2) * 0.06,
      Math.sin(t * 0.78 + 1.2) * 0.025
    );
    neck.rotation.set(headPitch * 0.35, headYaw * 0.32, headTilt * 0.35);
    head.rotation.set(headPitch * 0.65, headYaw * 0.68, headTilt * 0.65);

    // Classic stiff bent-elbow protocol droid arms held forward across the waist
    const talkPulseL = Math.sin(t * 1.45) * 0.12 + fussPulse * Math.sin(t * 3.1) * 0.12;
    const talkPulseR = Math.sin(t * 1.45 + 1.2) * 0.13 + fussPulse * Math.sin(t * 2.7 + 0.8) * 0.12;

    // Left arm (+X side): negative Z draws down to side, negative X bends forward (+Z)
    leftShoulder.rotation.set(
      -0.2 + walkStride * 0.06 * walkAmt + Math.sin(t * 0.9) * 0.035,
      -0.08 + fussPulse * 0.05,
      -0.38 - Math.abs(talkPulseL) * 0.14
    );
    leftForearm.rotation.set(
      -1.18 + talkPulseL,
      -0.22 - Math.sin(t * 0.8) * 0.06,
      -0.12
    );

    // Right arm (-X side): positive Z draws down to side, negative X bends forward (+Z)
    rightShoulder.rotation.set(
      -0.22 - walkStride * 0.06 * walkAmt + Math.sin(t * 0.9 + 0.7) * 0.035,
      0.08 - fussPulse * 0.05,
      0.38 + Math.abs(talkPulseR) * 0.14
    );
    rightForearm.rotation.set(
      -1.12 + talkPulseR,
      0.22 + Math.sin(t * 0.8 + 0.5) * 0.06,
      0.12
    );

    // Legs: counter-tilt hips gently when standing so feet stay flat; short stiff shuffle when walking
    leftThigh.rotation.set(
      walkStride * 0.23 * walkAmt,
      0,
      -hipSway * 0.015 * (1 - walkAmt * 0.5)
    );
    leftShin.rotation.set(Math.max(0, -walkStride) * 0.16 * walkAmt + 0.02, 0, 0);

    rightThigh.rotation.set(
      -walkStride * 0.23 * walkAmt,
      0,
      -hipSway * 0.015 * (1 - walkAmt * 0.5)
    );
    rightShin.rotation.set(Math.max(0, walkStride) * 0.16 * walkAmt + 0.02, 0, 0);
  };

  // Apply iconic bent-arm movie pose immediately so he never flashes in A-pose on frame 1
  update(0, 0, 0);

  const dispose = (): void => {
    for (const sk of skinnedMeshes) {
      sk.geometry.dispose();
    }
    skeleton.dispose();
    rigContainer.removeFromParent();
  };

  return {
    bones,
    skeleton,
    skinnedMeshes,
    restRotations,
    update,
    dispose,
  };
}
