import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { USDLoader } from 'three/addons/loaders/USDLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinnedObject } from 'three/addons/utils/SkeletonUtils.js';
import {
  ACTIVE_CHARACTER_IDB_SLOT,
  DEFAULT_CANTINA_GLB_ASSET_ID,
  DEFAULT_PLAYER_GLB_ASSET_ID,
  DEFAULT_SANDCRAWLER_ASSET_ID,
  DEFAULT_STORMTROOPER_GLB_ASSET_ID,
  getGlbAssetCompanionTextures,
  getGlbAssetUrl,
  INDEXEDDB_PLAYER_ASSET_ID,
  loadGlbArrayBuffer,
  loadSavedCharacterGlbRecord,
  parseExternalClipRef,
  PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS,
  PERMANENT_DEFAULT_BLASTER_URL,
  PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS,
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
  PERMANENT_DEFAULT_PLAYER_FALLBACK_URLS,
  PERMANENT_DEFAULT_PLAYER_URL,
  PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS,
  resolveModelUrl,
  type GlbCharacterSlot,
  type GlbClipRole,
  type GlbSlotAssignment,
  type GlbZonePlacement,
} from './glbStore';
import { createAllBakedStormtrooperClips } from './bakedStormtrooperAnims';
import { mergeOccupancyGridToBoxes } from './collisionPhysics';
import { buildProceduralC3poRig, type C3poRigHandle } from './c3poRig';

export interface ParsedModelBundle {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  format: 'glb' | 'fbx' | 'usdz';
  loadedFromIndexedDb?: boolean;
}

let glbTextureAnisotropy = 8;
export function setGlbTextureAnisotropy(maxAniso: number): void {
  glbTextureAnisotropy = Math.max(1, Math.min(16, Math.round(maxAniso || 1)));
}

let glbMaxTextureDim = 1024;
export function setGlbMaxTextureDim(maxDim: number): void {
  glbMaxTextureDim = Math.max(256, Math.min(2048, Math.round(maxDim || 1024)));
}

let glbIosMode = false;
let glbTexDecodeChain: Promise<unknown> = Promise.resolve();
export function setGlbIosMode(enabled: boolean): void {
  glbIosMode = Boolean(enabled);
}

function releaseDecodedImage(source: ImageBitmap | HTMLImageElement, isImageBitmap: boolean): void {
  if (isImageBitmap && typeof (source as ImageBitmap).close === 'function') {
    (source as ImageBitmap).close();
  } else if (!isImageBitmap && typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    try {
      source.src = '';
    } catch {
      // ignore
    }
  }
}

function createTextureWithMaxDim(
  source: ImageBitmap | HTMLImageElement,
  isImageBitmap: boolean
): THREE.Texture {
  const srcW = isImageBitmap
    ? (source as ImageBitmap).width
    : (source as HTMLImageElement).naturalWidth || (source as HTMLImageElement).width;
  const srcH = isImageBitmap
    ? (source as ImageBitmap).height
    : (source as HTMLImageElement).naturalHeight || (source as HTMLImageElement).height;
  const maxSide = Math.max(srcW || 0, srcH || 0);
  if (maxSide > glbMaxTextureDim && typeof document !== 'undefined') {
    const scale = glbMaxTextureDim / maxSide;
    const tw = Math.max(1, Math.round(srcW * scale));
    const th = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = glbIosMode ? 'medium' : 'high';
      ctx.drawImage(source, 0, 0, tw, th);
      releaseDecodedImage(source, isImageBitmap);
      const tex = new THREE.Texture(canvas);
      tex.needsUpdate = true;
      return tex;
    }
  }
  const tex = new THREE.Texture(source);
  tex.needsUpdate = true;
  return tex;
}

const GLTF_WEBGL_FILTERS: Record<number, THREE.MagnificationTextureFilter | THREE.MinificationTextureFilter> = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter,
};

const GLTF_WEBGL_WRAPPINGS: Record<number, THREE.Wrapping> = {
  33071: THREE.ClampToEdgeWrapping,
  33648: THREE.MirroredRepeatWrapping,
  10497: THREE.RepeatWrapping,
};

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('FileReader produced non-string result'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (ev) => reject(ev);
    img.src = src;
  });
}

async function decodeImageBlobToTexture(blob: Blob): Promise<THREE.Texture> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      });
      return createTextureWithMaxDim(bitmap, true);
    } catch {
      try {
        const bitmap = await createImageBitmap(blob);
        return createTextureWithMaxDim(bitmap, true);
      } catch {
        // Fall through to HTMLImageElement decoding
      }
    }
  }
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objUrl);
    return createTextureWithMaxDim(img, false);
  } catch {
    const dataUrl = await blobToDataUrl(blob);
    const img = await loadImageElement(dataUrl);
    return createTextureWithMaxDim(img, false);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./draco/');

const loader = new GLTFLoader();
loader.setCrossOrigin('anonymous');
loader.setDRACOLoader(dracoLoader);
loader.setMeshoptDecoder(MeshoptDecoder);
loader.register((parser) => {
  const localSourceCache = new Map<number, Promise<THREE.Texture>>();
  const localTextureCache = new Map<string, Promise<THREE.Texture>>();

  return {
    name: 'DIRECT_GLB_TEXTURE_LOADER',
    loadTexture(textureIndex: number) {
      const json = parser.json as {
        textures?: Array<{
          name?: string;
          source?: number;
          sampler?: number;
          extras?: Record<string, unknown>;
          extensions?: {
            KHR_texture_basisu?: { source?: number };
            EXT_texture_webp?: { source?: number };
            EXT_texture_avif?: { source?: number };
          };
        }>;
        images?: Array<{
          name?: string;
          bufferView?: number;
          mimeType?: string;
          extras?: Record<string, unknown>;
        }>;
        samplers?: Array<{
          magFilter?: number;
          minFilter?: number;
          wrapS?: number;
          wrapT?: number;
        }>;
      };
      const textureDef = json.textures?.[textureIndex];
      if (!textureDef) return null;
      if (textureDef.extensions?.KHR_texture_basisu) return null;

      const sourceIndex =
        textureDef.extensions?.EXT_texture_webp?.source ??
        textureDef.extensions?.EXT_texture_avif?.source ??
        textureDef.source;
      if (sourceIndex === undefined) return null;

      const sourceDef = json.images?.[sourceIndex];
      if (!sourceDef || sourceDef.bufferView === undefined) return null;

      const cacheKey = `${sourceDef.bufferView}:${textureDef.sampler ?? 'default'}`;
      const cachedTex = localTextureCache.get(cacheKey);
      if (cachedTex) return cachedTex;

      let sourcePromise = localSourceCache.get(sourceIndex);
      if (!sourcePromise) {
        const bufferViewIndex = sourceDef.bufferView;
        sourcePromise = parser.getDependency('bufferView', bufferViewIndex).then(async (bufferView) => {
          const blob = new Blob([bufferView], { type: sourceDef.mimeType || 'image/png' });
          let tex: THREE.Texture;
          if (glbIosMode) {
            const job = glbTexDecodeChain.then(() => decodeImageBlobToTexture(blob));
            glbTexDecodeChain = job.catch(() => {});
            tex = await job;
          } else {
            tex = await decodeImageBlobToTexture(blob);
          }
          if (sourceDef.extras && typeof sourceDef.extras === 'object') {
            Object.assign(tex.userData, sourceDef.extras);
          }
          tex.userData.mimeType = sourceDef.mimeType;
          return tex;
        });
        localSourceCache.set(sourceIndex, sourcePromise);
      }

      const promise = sourcePromise.then((baseTex) => {
        const texture = baseTex.clone();
        texture.flipY = false;
        texture.name = textureDef.name || sourceDef.name || '';
        const samplers = json.samplers ?? [];
        const sampler = textureDef.sampler !== undefined ? samplers[textureDef.sampler] ?? {} : {};
        texture.magFilter = (sampler.magFilter && GLTF_WEBGL_FILTERS[sampler.magFilter]
          ? GLTF_WEBGL_FILTERS[sampler.magFilter]
          : THREE.LinearFilter) as THREE.MagnificationTextureFilter;
        texture.minFilter = (sampler.minFilter && GLTF_WEBGL_FILTERS[sampler.minFilter]
          ? GLTF_WEBGL_FILTERS[sampler.minFilter]
          : THREE.LinearMipmapLinearFilter) as THREE.MinificationTextureFilter;
        texture.wrapS = sampler.wrapS ? GLTF_WEBGL_WRAPPINGS[sampler.wrapS] ?? THREE.RepeatWrapping : THREE.RepeatWrapping;
        texture.wrapT = sampler.wrapT ? GLTF_WEBGL_WRAPPINGS[sampler.wrapT] ?? THREE.RepeatWrapping : THREE.RepeatWrapping;
        texture.generateMipmaps =
          texture.minFilter !== THREE.NearestFilter && texture.minFilter !== THREE.LinearFilter;
        texture.anisotropy = glbTextureAnisotropy;
        if (textureDef.extras && typeof textureDef.extras === 'object') {
          Object.assign(texture.userData, textureDef.extras);
        }
        texture.needsUpdate = true;
        parser.associations.set(texture, { textures: textureIndex });
        return texture;
      });

      localTextureCache.set(cacheKey, promise);
      return promise;
    },
  };
});
// Restore legacy KHR_materials_pbrSpecularGlossiness diffuse maps & glossiness (used by Sketchfab Battlefront exports)
loader.register((parser) => ({
  name: 'KHR_materials_pbrSpecularGlossiness',
  extendMaterialParams(materialIndex: number, materialParams: Record<string, unknown>) {
    const json = parser.json as {
      materials?: Array<{
        extensions?: {
          KHR_materials_pbrSpecularGlossiness?: {
            diffuseFactor?: number[];
            diffuseTexture?: { index: number; texCoord?: number };
            specularFactor?: number[];
            glossinessFactor?: number;
          };
        };
      }>;
    };
    const matDef = json.materials?.[materialIndex];
    const ext = matDef?.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!ext) return Promise.resolve();

    const pending: Array<Promise<unknown>> = [];
    if (Array.isArray(ext.diffuseFactor)) {
      materialParams.color = new THREE.Color().fromArray(ext.diffuseFactor);
      if (ext.diffuseFactor.length >= 4 && ext.diffuseFactor[3] < 1) {
        materialParams.opacity = ext.diffuseFactor[3];
      }
    }
    const gloss = typeof ext.glossinessFactor === 'number' ? ext.glossinessFactor : 0.45;
    materialParams.metalness = 0.14;
    materialParams.roughness = THREE.MathUtils.clamp(1 - gloss * 0.42, 0.52, 0.92);

    if (ext.diffuseTexture && typeof ext.diffuseTexture.index === 'number') {
      pending.push(
        parser.assignTexture(materialParams, 'map', ext.diffuseTexture, THREE.SRGBColorSpace)
      );
    }
    return Promise.all(pending).then(() => undefined);
  },
}));

const TINY_WHITE_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function resolveFbxTextureTarget(
  rawUrl: string,
  companionByBase: Map<string, string>,
  suppressExternalTextures?: boolean
): { resolved: string; isMissing: boolean } {
  if (!rawUrl || /^(data:|blob:)/i.test(rawUrl)) {
    return { resolved: rawUrl, isMissing: false };
  }
  if (/\.fbx(?:$|\?)/i.test(rawUrl)) {
    return { resolved: rawUrl, isMissing: false };
  }
  if (suppressExternalTextures) {
    return { resolved: TINY_WHITE_PNG_DATA_URI, isMissing: true };
  }
  const norm = rawUrl.replace(/\\/g, '/').split('?')[0];
  const base = norm.split('/').pop() || '';
  const lowerBase = base.toLowerCase();
  if (companionByBase.has(lowerBase)) {
    return { resolved: companionByBase.get(lowerBase)!, isMissing: false };
  }
  // Unbundled external FBX textures (e.g. C:\..., .tga, or bare R2D2_color.png not uploaded yet)
  // must never fire 404 requests that leave Three.js textures black (vec4(0,0,0,1)).
  return { resolved: TINY_WHITE_PNG_DATA_URI, isMissing: true };
}

class SafeFbxTextureLoader extends THREE.TextureLoader {
  private readonly companionByBase: Map<string, string>;
  private readonly suppressExternalTextures: boolean;

  constructor(
    manager: THREE.LoadingManager,
    companionByBase: Map<string, string>,
    suppressExternalTextures: boolean
  ) {
    super(manager);
    this.companionByBase = companionByBase;
    this.suppressExternalTextures = suppressExternalTextures;
  }

  override load(
    url: string,
    onLoad?: (data: THREE.Texture<HTMLImageElement>) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (err: unknown) => void
  ): THREE.Texture<HTMLImageElement> {
    const { resolved, isMissing } = resolveFbxTextureTarget(
      url,
      this.companionByBase,
      this.suppressExternalTextures
    );
    if (isMissing) {
      const placeholder = new THREE.Texture() as THREE.Texture<HTMLImageElement>;
      placeholder.userData.__isMissingExternalTex = true;
      return placeholder;
    }
    const tex = super.load(
      resolved,
      onLoad,
      onProgress,
      (err) => {
        tex.userData.__isMissingExternalTex = true;
        tex.userData.__brokenLoadError = true;
        const listeners = tex.userData.__onMissingListeners as Array<() => void> | undefined;
        if (listeners) {
          for (const fn of listeners) fn();
        }
        onError?.(err);
      }
    );
    tex.userData.__isMissingExternalTex = false;
    return tex;
  }
}

function buildFbxLoader(opts?: {
  suppressExternalTextures?: boolean;
  companionTextures?: string[];
  modelUrl?: string;
}): FBXLoader {
  const manager = new THREE.LoadingManager();
  const companionByBase = new Map<string, string>();
  if (opts?.companionTextures && opts.companionTextures.length > 0) {
    for (const texUrl of opts.companionTextures) {
      const base = texUrl.replace(/\\/g, '/').split('/').pop()?.toLowerCase();
      if (base) {
        companionByBase.set(base, resolveModelUrl(texUrl));
      }
    }
  }
  const safeTexLoader = new SafeFbxTextureLoader(
    manager,
    companionByBase,
    Boolean(opts?.suppressExternalTextures)
  );
  manager.addHandler(/\.(png|jpe?g|webp|tga|bmp|psd|tif|tiff)$/i, safeTexLoader);
  manager.setURLModifier((url) => {
    return resolveFbxTextureTarget(url, companionByBase, opts?.suppressExternalTextures).resolved;
  });
  const inst = new FBXLoader(manager);
  inst.setCrossOrigin('anonymous');
  return inst;
}

const fbxLoader = buildFbxLoader();
const fbxInspectLoader = buildFbxLoader({ suppressExternalTextures: true });
const usdLoader = new USDLoader();
usdLoader.setCrossOrigin('anonymous');
const gltfCache = new Map<string, Promise<ParsedModelBundle | null>>();
const retargetedClipCache = new Map<string, THREE.AnimationClip>();
const activeSlotObjectUrls = new Map<string, string>();

export function revokeSlotObjectUrl(slot: string): void {
  const prev = activeSlotObjectUrls.get(slot);
  if (prev) {
    URL.revokeObjectURL(prev);
    activeSlotObjectUrls.delete(slot);
  }
}

export function revokeAllGlbObjectUrls(): void {
  for (const url of activeSlotObjectUrls.values()) {
    URL.revokeObjectURL(url);
  }
  activeSlotObjectUrls.clear();
}

export interface GlbInspectResult {
  format: 'glb' | 'fbx' | 'usdz';
  triangles: number;
  dimensions: [number, number, number];
  boneNames: string[];
  clipNames: string[];
}

export interface DetectedHumanoidBones {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftShin?: THREE.Object3D;
  rightShin?: THREE.Object3D;
}

export interface GlbBlasterInstance {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight | null;
  dispose: () => void;
}

export interface GlbCharacterInstance {
  group: THREE.Group;
  innerRoot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  blobShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<GlbClipRole, THREE.AnimationAction>>;
  activeRole: GlbClipRole | null;
  bones: DetectedHumanoidBones;
  restRotations: Map<THREE.Object3D, THREE.Euler>;
  hasEmbeddedAnimations: boolean;
  loadedFromIndexedDb: boolean;
  attachWeaponToHand: (weapon: GlbBlasterInstance | null) => boolean;
  updateAnimation: (
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    aiming: boolean,
    talking: boolean,
    firing?: boolean,
    opts?: {
      crouching?: boolean;
      downed?: boolean;
      airborne?: boolean;
      ads?: boolean;
      moveLocalX?: number;
      moveLocalZ?: number;
    }
  ) => void;
  applySlotTransform: (cfg: GlbSlotAssignment) => void;
  applyClipMap: (clipMap: Partial<Record<GlbClipRole, string>>) => void;
  dispose: () => void;
}

export interface GlbWorldBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GlbStaticInstance {
  placementId: string;
  assetId: string;
  zone: string;
  totalTris: number;
  group: THREE.Group;
  innerRoot: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  collider: GlbWorldBoxCollider | null;
  interiorWallBoxes: GlbWorldBoxCollider[];
  applyPlacement: (p: GlbZonePlacement, groundHeight: number) => void;
  update: (dt: number) => void;
  dispose: (opts?: { releaseGpu?: boolean }) => void;
}

function detectModelFormat(buffer: ArrayBuffer, filenameHint?: string): 'glb' | 'fbx' | 'usdz' {
  if (buffer.byteLength >= 4) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) === 0x46546c67) {
      return 'glb';
    }
    // USDZ archive (ZIP PK\x03\x04)
    const b0 = view.getUint8(0);
    const b1 = view.getUint8(1);
    const b2 = view.getUint8(2);
    const b3 = view.getUint8(3);
    if (b0 === 0x50 && b1 === 0x4b && b2 === 0x03 && b3 === 0x04) {
      return 'usdz';
    }
  }
  if (buffer.byteLength >= 8) {
    const crateBytes = new Uint8Array(buffer, 0, 8);
    let crateAscii = '';
    for (let i = 0; i < 8; i++) crateAscii += String.fromCharCode(crateBytes[i]);
    if (crateAscii === 'PXR-USDC') {
      return 'usdz';
    }
  }
  if (buffer.byteLength >= 18) {
    const headBytes = new Uint8Array(buffer, 0, Math.min(2048, buffer.byteLength));
    let headAscii = '';
    for (let i = 0; i < Math.min(32, headBytes.length); i++) {
      headAscii += String.fromCharCode(headBytes[i]);
    }
    if (headAscii.startsWith('Kaydara FBX Binary')) {
      return 'fbx';
    }
    const textDec = new TextDecoder('utf-8', { fatal: false }).decode(headBytes);
    if (/^;\s*FBX\s+/m.test(textDec) || textDec.includes('FBXHeaderExtension')) {
      return 'fbx';
    }
    if (/^#usda\s+\d/m.test(textDec)) {
      return 'usdz';
    }
  }
  if (filenameHint && /\.fbx(?:$|\?)/i.test(filenameHint)) {
    return 'fbx';
  }
  if (filenameHint && /\.(usdz|usd[ac]?)(?:$|\?)/i.test(filenameHint)) {
    return 'usdz';
  }
  return 'glb';
}

function parseArrayBuffer(
  buffer: ArrayBuffer,
  filenameHint?: string,
  opts?: { suppressExternalTextures?: boolean; companionTextures?: string[] }
): Promise<ParsedModelBundle> {
  const safeCopy = buffer.slice(0);
  const fmt = detectModelFormat(safeCopy, filenameHint);
  if (fmt === 'usdz') {
    return new Promise((resolve, reject) => {
      try {
        if (opts?.suppressExternalTextures || typeof document === 'undefined') {
          const group = usdLoader.parse(safeCopy, '');
          resolve({
            scene: group,
            animations: [],
            format: 'usdz',
          });
          return;
        }
        usdLoader.parse(
          safeCopy,
          '',
          (group) =>
            resolve({
              scene: group,
              animations: [],
              format: 'usdz',
            }),
          (err) => reject(err)
        );
      } catch (err) {
        reject(err);
      }
    });
  }
  if (fmt === 'fbx') {
    return new Promise((resolve, reject) => {
      try {
        const loaderToUse = opts?.suppressExternalTextures
          ? fbxInspectLoader
          : opts?.companionTextures && opts.companionTextures.length > 0
          ? buildFbxLoader({ companionTextures: opts.companionTextures, modelUrl: filenameHint })
          : fbxLoader;
        const group = loaderToUse.parse(safeCopy, '');
        resolve({
          scene: group,
          animations: Array.isArray(group.animations) ? group.animations : [],
          format: 'fbx',
        });
      } catch (err) {
        reject(err);
      }
    });
  }
  return new Promise((resolve, reject) => {
    loader.parse(
      safeCopy,
      '',
      (gltf) =>
        resolve({
          scene: gltf.scene,
          animations: gltf.animations ?? [],
          format: 'glb',
        }),
      (err) => reject(err)
    );
  });
}

export function clearGlbCache(assetId?: string): void {
  if (assetId) {
    gltfCache.delete(assetId);
    gltfCache.delete(`player::${assetId}`);
    if (assetId === INDEXEDDB_PLAYER_ASSET_ID || assetId === DEFAULT_PLAYER_GLB_ASSET_ID) {
      gltfCache.delete(INDEXEDDB_PLAYER_ASSET_ID);
      gltfCache.delete(`player::${INDEXEDDB_PLAYER_ASSET_ID}`);
      gltfCache.delete(`player::${DEFAULT_PLAYER_GLB_ASSET_ID}`);
    }
    for (const key of Array.from(retargetedClipCache.keys())) {
      if (key.includes(`::${assetId}::`) || key.startsWith(`${assetId}::`)) {
        retargetedClipCache.delete(key);
      }
    }
  } else {
    gltfCache.clear();
    retargetedClipCache.clear();
  }
}

async function loadBundleFromIndexedDbBuffer(
  slotKey: string,
  buffer: ArrayBuffer,
  filenameHint?: string
): Promise<ParsedModelBundle> {
  revokeSlotObjectUrl(slotKey);
  return parseArrayBuffer(buffer, filenameHint);
}

async function tryFetchAndParseModel(
  url: string,
  companionTextures?: string[]
): Promise<ParsedModelBundle> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error(`Received HTML instead of binary model at ${url}`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 12) {
    throw new Error(`Empty/truncated model response (${buf.byteLength} bytes) at ${url}`);
  }
  return parseArrayBuffer(buf, url, { companionTextures });
}

async function tryLoadModelUrl(
  url: string,
  companionTextures?: string[]
): Promise<ParsedModelBundle> {
  const resolved = resolveModelUrl(url);
  if (/\.(usdz|usd[ac]?)(?:$|\?)/i.test(resolved)) {
    try {
      const group = await usdLoader.loadAsync(resolved);
      return {
        scene: group,
        animations: [],
        format: 'usdz',
      };
    } catch (usdErr) {
      try {
        return await tryFetchAndParseModel(resolved);
      } catch (fetchErr) {
        throw fetchErr ?? usdErr;
      }
    }
  }
  if (/\.fbx(?:$|\?)/i.test(resolved)) {
    const loaderToUse = buildFbxLoader({ companionTextures, modelUrl: resolved });
    try {
      const group = await loaderToUse.loadAsync(resolved);
      return {
        scene: group,
        animations: Array.isArray(group.animations) ? group.animations : [],
        format: 'fbx',
      };
    } catch (fbxErr) {
      try {
        return await tryFetchAndParseModel(resolved, companionTextures);
      } catch (fetchErr) {
        throw fetchErr ?? fbxErr;
      }
    }
  }
  try {
    const gltf = await loader.loadAsync(resolved);
    return {
      scene: gltf.scene,
      animations: gltf.animations ?? [],
      format: 'glb',
    };
  } catch (xhrErr) {
    // Fallback to fetch() + GLTFLoader.parse() in case XHR/blob handling glitches on static hosts or WebViews
    try {
      return await tryFetchAndParseModel(resolved);
    } catch (fetchErr) {
      throw fetchErr ?? xhrErr;
    }
  }
}

export async function loadCachedGltf(
  assetId: string,
  opts?: { slot?: GlbCharacterSlot; forceReload?: boolean }
): Promise<ParsedModelBundle | null> {
  const isPlayerSlot = opts?.slot === 'player' || assetId === INDEXEDDB_PLAYER_ASSET_ID;
  const cacheKey = isPlayerSlot ? `player::${assetId}` : assetId;

  if (opts?.forceReload) {
    gltfCache.delete(cacheKey);
  } else {
    const existing = gltfCache.get(cacheKey);
    if (existing) return existing;
  }

  const p = (async () => {
    try {
      await MeshoptDecoder.ready;
      let bundle: ParsedModelBundle | null = null;
      let loadedFromIndexedDb = false;

      if (isPlayerSlot && assetId === INDEXEDDB_PLAYER_ASSET_ID) {
        try {
          const savedRecord = await loadSavedCharacterGlbRecord();
          const idbLabel = `${savedRecord?.meta.filename || ''} ${savedRecord?.meta.name || ''}`;
          const isNonPlayerFile =
            /twi'?lek|at[\s_-]*st|c[\s_-]*3po|c3po|sandcrawler|r2[\s_-]*d2|gonk|mouse|bantha|sullustan|jyn/i.test(
              idbLabel
            );
          if (savedRecord && savedRecord.arrayBuffer.byteLength >= 12 && !isNonPlayerFile) {
            bundle = await loadBundleFromIndexedDbBuffer(
              ACTIVE_CHARACTER_IDB_SLOT,
              savedRecord.arrayBuffer,
              savedRecord.meta.filename
            );
            loadedFromIndexedDb = true;
          } else {
            revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
          }
        } catch (idbErr) {
          // Never let a stale/corrupt IndexedDB override block fallback to the permanent Stormtrooper
          console.warn('[ModelLoader] IndexedDB override failed; falling back to default Stormtrooper:', idbErr);
          revokeSlotObjectUrl(ACTIVE_CHARACTER_IDB_SLOT);
          bundle = null;
          loadedFromIndexedDb = false;
        }
      }

      if (!bundle) {
        const primaryUrl =
          assetId === INDEXEDDB_PLAYER_ASSET_ID
            ? PERMANENT_DEFAULT_PLAYER_URL
            : await getGlbAssetUrl(assetId);
        const isDefaultPlayerAsset =
          assetId === DEFAULT_PLAYER_GLB_ASSET_ID ||
          assetId === INDEXEDDB_PLAYER_ASSET_ID;
        const isDefaultStormtrooperAsset = assetId === DEFAULT_STORMTROOPER_GLB_ASSET_ID;
        const isDefaultCantina = assetId === DEFAULT_CANTINA_GLB_ASSET_ID;
        const candidateUrls = Array.from(
          new Set(
            [
              primaryUrl,
              ...(isDefaultPlayerAsset ? PERMANENT_DEFAULT_PLAYER_FALLBACK_URLS : []),
              ...(isDefaultStormtrooperAsset ? PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS : []),
              ...(isDefaultCantina ? PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS : []),
            ].filter((u): u is string => Boolean(u && typeof u === 'string'))
          )
        );

        const companionTextures = getGlbAssetCompanionTextures(assetId);
        let lastErr: unknown = null;
        for (const url of candidateUrls) {
          try {
            bundle = await tryLoadModelUrl(url, companionTextures);
            break;
          } catch (err) {
            lastErr = err;
            console.warn(`[ModelLoader] Candidate failed for ${assetId}: ${url}`, err);
          }
        }

        if (!bundle) {
          const buf = await loadGlbArrayBuffer(assetId).catch(() => null);
          if (buf && buf.byteLength >= 12) {
            bundle = await parseArrayBuffer(buf, primaryUrl ?? undefined, { companionTextures });
          } else {
            if (lastErr) throw lastErr;
            return null;
          }
        }
      }

      bundle.animations = (bundle.animations ?? []).filter(
        (c) => c.duration > 0.01 && c.tracks.length > 0
      );

      const hasUe4PelvisBone = Boolean(bundle.scene.getObjectByName('pelvis_01'));
      const attachBakedTrooperClips =
        hasUe4PelvisBone ||
        (!loadedFromIndexedDb && assetId === DEFAULT_STORMTROOPER_GLB_ASSET_ID);
      if (attachBakedTrooperClips) {
        const existingNames = new Set(bundle.animations.map((c) => c.name));
        for (const bakedClip of createAllBakedStormtrooperClips()) {
          if (!existingNames.has(bakedClip.name)) {
            bundle.animations.push(bakedClip);
          }
        }
      }
      repairOutlierSkinnedSubmeshes(bundle.scene);
      autoSkinSegmentedHumanoidRig(bundle.scene);
      bundle.loadedFromIndexedDb = loadedFromIndexedDb;
      return bundle;
    } catch (err) {
      console.warn('[ModelLoader] Failed to load asset:', assetId, err);
      gltfCache.delete(cacheKey);
      return null;
    }
  })();
  gltfCache.set(cacheKey, p);
  return p;
}

interface RawGltfJson {
  scenes?: Array<{ nodes?: number[] }>;
  scene?: number;
  nodes?: Array<{
    name?: string;
    mesh?: number;
    children?: number[];
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }>;
  meshes?: Array<{
    primitives?: Array<{
      mode?: number;
      indices?: number;
      attributes?: Record<string, number>;
    }>;
  }>;
  accessors?: Array<{
    count?: number;
    min?: number[];
    max?: number[];
  }>;
  skins?: Array<{ joints?: number[] }>;
  animations?: Array<{ name?: string; channels?: unknown[] }>;
}

function inspectGlbJsonBytes(jsonBytes: Uint8Array): GlbInspectResult {
  const jsonText = new TextDecoder('utf-8', { fatal: false })
    .decode(jsonBytes)
    .replace(/\0+$/g, '')
    .trim();
  const gltf = JSON.parse(jsonText) as RawGltfJson;
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];

  const getPrimitiveTriCount = (prim: { mode?: number; indices?: number; attributes?: Record<string, number> }): number => {
    const mode = prim.mode ?? 4; // TRIANGLES
    let vertCount = 0;
    if (typeof prim.indices === 'number' && accessors[prim.indices]?.count) {
      vertCount = accessors[prim.indices].count ?? 0;
    } else if (typeof prim.attributes?.POSITION === 'number' && accessors[prim.attributes.POSITION]?.count) {
      vertCount = accessors[prim.attributes.POSITION].count ?? 0;
    }
    if (mode === 4) return vertCount / 3;
    if (mode === 5 || mode === 6) return Math.max(0, vertCount - 2);
    return 0;
  };

  let triangles = 0;
  const worldBox = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const localMat = new THREE.Matrix4();

  const walkNode = (nodeIdx: number, parentMat: THREE.Matrix4, depth = 0) => {
    if (depth > 64) return;
    const node = nodes[nodeIdx];
    if (!node) return;
    const worldMat = parentMat.clone();
    if (Array.isArray(node.matrix) && node.matrix.length === 16) {
      localMat.fromArray(node.matrix);
      worldMat.multiply(localMat);
    } else if (node.translation || node.rotation || node.scale) {
      tmpPos.set(node.translation?.[0] ?? 0, node.translation?.[1] ?? 0, node.translation?.[2] ?? 0);
      tmpQuat.set(
        node.rotation?.[0] ?? 0,
        node.rotation?.[1] ?? 0,
        node.rotation?.[2] ?? 0,
        node.rotation?.[3] ?? 1
      );
      tmpScale.set(node.scale?.[0] ?? 1, node.scale?.[1] ?? 1, node.scale?.[2] ?? 1);
      localMat.compose(tmpPos, tmpQuat, tmpScale);
      worldMat.multiply(localMat);
    }

    if (typeof node.mesh === 'number' && meshes[node.mesh]) {
      for (const prim of meshes[node.mesh].primitives ?? []) {
        triangles += getPrimitiveTriCount(prim);
        const posAccIdx = prim.attributes?.POSITION;
        if (typeof posAccIdx === 'number' && accessors[posAccIdx]) {
          const acc = accessors[posAccIdx];
          if (Array.isArray(acc.min) && acc.min.length >= 3 && Array.isArray(acc.max) && acc.max.length >= 3) {
            tmpBox.min.set(acc.min[0], acc.min[1], acc.min[2]);
            tmpBox.max.set(acc.max[0], acc.max[1], acc.max[2]);
            tmpBox.applyMatrix4(worldMat);
            worldBox.union(tmpBox);
          }
        }
      }
    }

    if (Array.isArray(node.children)) {
      for (const childIdx of node.children) {
        walkNode(childIdx, worldMat, depth + 1);
      }
    }
  };

  const sceneList = Array.isArray(gltf.scenes) ? gltf.scenes : [];
  const rootScene = sceneList[typeof gltf.scene === 'number' ? gltf.scene : 0];
  const rootNodes = Array.isArray(rootScene?.nodes) ? rootScene.nodes : [];
  if (rootNodes.length > 0) {
    const idMat = new THREE.Matrix4();
    for (const rn of rootNodes) {
      walkNode(rn, idMat);
    }
  } else {
    for (const mesh of meshes) {
      for (const prim of mesh.primitives ?? []) {
        triangles += getPrimitiveTriCount(prim);
        const posAccIdx = prim.attributes?.POSITION;
        if (typeof posAccIdx === 'number' && accessors[posAccIdx]) {
          const acc = accessors[posAccIdx];
          if (Array.isArray(acc.min) && acc.min.length >= 3 && Array.isArray(acc.max) && acc.max.length >= 3) {
            tmpBox.min.set(acc.min[0], acc.min[1], acc.min[2]);
            tmpBox.max.set(acc.max[0], acc.max[1], acc.max[2]);
            worldBox.union(tmpBox);
          }
        }
      }
    }
  }

  const size = new THREE.Vector3(1, 1, 1);
  if (!worldBox.isEmpty()) {
    worldBox.getSize(size);
  }

  const boneSet = new Set<string>();
  for (const skin of gltf.skins ?? []) {
    for (const jointIdx of skin.joints ?? []) {
      const jointName = nodes[jointIdx]?.name;
      if (jointName) boneSet.add(jointName);
    }
  }

  const clipNames = (gltf.animations ?? [])
    .filter((a) => !a.channels || a.channels.length > 0)
    .map((a, idx) => a.name || `Clip ${idx + 1}`);

  return {
    format: 'glb',
    triangles: Math.max(0, Math.round(triangles)),
    dimensions: [
      Math.max(0.01, Math.round(size.x * 100) / 100),
      Math.max(0.01, Math.round(size.y * 100) / 100),
      Math.max(0.01, Math.round(size.z * 100) / 100),
    ],
    boneNames: Array.from(boneSet),
    clipNames,
  };
}

/**
 * Inspects a .glb or .fbx Blob/File or ArrayBuffer without decoding 100+ MB of textures into RAM.
 * For .glb files, reads only the 20-byte header + Chunk 0 JSON (< 2 MB even on a 130 MB Cantina GLB).
 */
export async function inspectModelFile(
  input: Blob | ArrayBuffer,
  filenameHint?: string
): Promise<GlbInspectResult> {
  if (input instanceof Blob) {
    let hasGlbMagic = false;
    if (input.size >= 20) {
      const headBuf = await input.slice(0, 20).arrayBuffer();
      const headView = new DataView(headBuf);
      const magic = headView.getUint32(0, true);
      if (magic === 0x46546c67) {
        hasGlbMagic = true;
        const chunk0Len = headView.getUint32(12, true);
        const chunk0Type = headView.getUint32(16, true);
        if (chunk0Type === 0x4e4f534a && chunk0Len > 0 && 20 + chunk0Len <= input.size) {
          try {
            const jsonBuf = await input.slice(20, 20 + chunk0Len).arrayBuffer();
            return inspectGlbJsonBytes(new Uint8Array(jsonBuf));
          } catch {
            // Fall through to full inspection or safe GLB fallback
          }
        }
      }
    }
    try {
      const fullBuf = await input.arrayBuffer();
      return await inspectGlbArrayBuffer(fullBuf, filenameHint);
    } catch (err) {
      if (hasGlbMagic) {
        return {
          format: 'glb',
          triangles: 0,
          dimensions: [1, 1, 1],
          boneNames: [],
          clipNames: [],
        };
      }
      throw err;
    }
  }
  return inspectGlbArrayBuffer(input, filenameHint);
}

export async function inspectGlbArrayBuffer(
  buffer: ArrayBuffer,
  filenameHint?: string
): Promise<GlbInspectResult> {
  let hasGlbMagic = false;
  if (buffer.byteLength >= 20) {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) === 0x46546c67) {
      hasGlbMagic = true;
      const chunk0Len = view.getUint32(12, true);
      const chunk0Type = view.getUint32(16, true);
      if (chunk0Type === 0x4e4f534a && chunk0Len > 0 && 20 + chunk0Len <= buffer.byteLength) {
        try {
          return inspectGlbJsonBytes(new Uint8Array(buffer, 20, chunk0Len));
        } catch {
          // Fall through to full GLTFLoader parse if custom non-standard chunk
        }
      }
    }
  }

  let bundle: ParsedModelBundle;
  try {
    bundle = await parseArrayBuffer(buffer, filenameHint, { suppressExternalTextures: true });
  } catch (err) {
    if (hasGlbMagic) {
      return {
        format: 'glb',
        triangles: 0,
        dimensions: [1, 1, 1],
        boneNames: [],
        clipNames: [],
      };
    }
    throw err;
  }
  let triangles = 0;
  const boneSet = new Set<string>();
  const boneBox = new THREE.Box3();
  const tmpPos = new THREE.Vector3();

  repairOutlierSkinnedSubmeshes(bundle.scene);
  bundle.scene.updateMatrixWorld(true);
  bundle.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const geo = mesh.geometry;
      if (geo.index) {
        triangles += geo.index.count / 3;
      } else if (geo.attributes.position) {
        triangles += geo.attributes.position.count / 3;
      }
    }
    if ((obj as THREE.Bone).isBone) {
      if (obj.name) boneSet.add(obj.name);
      obj.getWorldPosition(tmpPos);
      boneBox.expandByPoint(tmpPos);
    }
  });

  const meshBox =
    bundle.format === 'usdz' || usesNormalizedPositions(bundle.scene)
      ? computeExactVertexBox(bundle.scene)
      : new THREE.Box3().setFromObject(bundle.scene);
  const box = !meshBox.isEmpty() ? meshBox : boneBox;
  const size = new THREE.Vector3(1, 1, 1);
  if (!box.isEmpty()) {
    box.getSize(size);
  }

  return {
    format: bundle.format,
    triangles: Math.round(triangles),
    dimensions: [
      Math.max(0.01, Math.round(size.x * 100) / 100),
      Math.max(0.01, Math.round(size.y * 100) / 100),
      Math.max(0.01, Math.round(size.z * 100) / 100),
    ],
    boneNames: Array.from(boneSet),
    clipNames: bundle.animations
      .filter((c) => c.duration > 0.01 && c.tracks.length > 0)
      .map((c, idx) => c.name || `Clip ${idx + 1}`),
  };
}

function usesNormalizedPositions(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if (found) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.attributes.position as
      | (THREE.BufferAttribute & { isInterleavedBufferAttribute?: boolean })
      | undefined;
    if (pos && (pos.normalized || pos.isInterleavedBufferAttribute)) {
      found = true;
    }
  });
  return found;
}

function computeExactVertexBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.attributes.position;
    if (!pos || pos.count === 0) return;
    const step = pos.count > 2000 ? Math.floor(pos.count / 2000) : 1;
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(v);
    }
    if (step > 1) {
      v.fromBufferAttribute(pos, pos.count - 1).applyMatrix4(mesh.matrixWorld);
      box.expandByPoint(v);
    }
  });
  return box;
}

function stripEmbeddedCamerasAndLights(root: THREE.Object3D): void {
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Light).isLight || (obj as THREE.Camera).isCamera) {
      toRemove.push(obj);
    }
  });
  for (const node of toRemove) {
    node.parent?.remove(node);
  }
}

/**
 * Fixes Sketchfab/Blender FBX-to-glTF rigs where a single skinned sub-mesh
 * (such as R2-D2's middle_foot_Astromech_0) was exported with un-applied local
 * scale/flip (~1000x larger than sibling skinned parts), which otherwise causes
 * bounding-box normalization to shrink the rest of the character to millimeters.
 */
function repairOutlierSkinnedSubmeshes(root: THREE.Object3D): void {
  const skinnedMeshes: Array<{ mesh: THREE.SkinnedMesh; box: THREE.Box3; maxDim: number }> = [];
  const allNamedNodes: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.name) allNamedNodes.push(obj);
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      const geo = sm.geometry;
      if (!geo || !geo.attributes?.position) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox || geo.boundingBox.isEmpty()) return;
      const sz = new THREE.Vector3();
      geo.boundingBox.getSize(sz);
      const maxDim = Math.max(sz.x, sz.y, sz.z);
      if (maxDim > 0) {
        skinnedMeshes.push({ mesh: sm, box: geo.boundingBox.clone(), maxDim });
      }
    }
  });

  if (skinnedMeshes.length < 3) return;
  const sortedDims = skinnedMeshes.map((s) => s.maxDim).sort((a, b) => a - b);
  const medianDim = sortedDims[Math.floor(sortedDims.length / 2)];
  if (!(medianDim > 0)) return;

  for (const entry of skinnedMeshes) {
    if (entry.maxDim <= medianDim * 20) continue;
    const origGeo = entry.mesh.geometry;
    if (origGeo.userData?.__repairedOutlierScale) continue;

    // Look for an un-applied sibling node matching the geometry/mesh or bone prefix (e.g., "middle_foot")
    const boneTokens: string[] = [];
    const skinIdxAttr = origGeo.attributes?.skinIndex;
    const skinWtAttr = origGeo.attributes?.skinWeight;
    if (entry.mesh.skeleton && skinIdxAttr && skinWtAttr) {
      const usedBones = new Set<number>();
      const step = Math.max(1, Math.floor(skinIdxAttr.count / 32));
      for (let i = 0; i < skinIdxAttr.count; i += step) {
        if (skinWtAttr.getX(i) > 0.1) usedBones.add(skinIdxAttr.getX(i));
      }
      usedBones.forEach((bi) => {
        const bn = entry.mesh.skeleton.bones[bi]?.name;
        if (bn) boneTokens.push(bn.toLowerCase());
      });
    }
    const label = `${origGeo.name || ''} ${entry.mesh.name || ''} ${boneTokens.join(' ')}`.toLowerCase();
    let scaleFactor = 0;
    for (const node of allNamedNodes) {
      const nLow = node.name.toLowerCase();
      if (nLow.length < 4 || node === entry.mesh) continue;
      const tokens = nLow.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
      const matches = label.includes(nLow) || (tokens.length >= 2 && tokens.every((t) => label.includes(t)));
      if (!matches) continue;
      const ns = Math.max(Math.abs(node.scale.x), Math.abs(node.scale.y), Math.abs(node.scale.z));
      if (ns > 0.01 && ns < 50) {
        const cand = ns / 10000;
        const scaledDim = entry.maxDim * cand;
        if (scaledDim >= medianDim * 0.2 && scaledDim <= medianDim * 1.8) {
          scaleFactor = cand;
          break;
        }
      }
    }
    if (!(scaleFactor > 0)) {
      const milliDim = entry.maxDim * 0.001;
      scaleFactor =
        milliDim >= medianDim * 0.2 && milliDim <= medianDim * 1.8
          ? 0.001
          : (medianDim * 0.6) / entry.maxDim;
    }

    const invertedY =
      entry.box.min.y < -10 &&
      Math.abs(entry.box.min.y) > Math.abs(entry.box.max.y) * 5 &&
      entry.box.max.y >= 0;

    const fixMat = new THREE.Matrix4().makeScale(scaleFactor, scaleFactor, scaleFactor);
    if (invertedY) {
      fixMat.premultiply(new THREE.Matrix4().makeRotationX(Math.PI));
    }

    const fixedGeo = origGeo.clone();
    fixedGeo.applyMatrix4(fixMat);
    fixedGeo.computeBoundingBox();
    fixedGeo.computeBoundingSphere();
    fixedGeo.userData = { ...fixedGeo.userData, __repairedOutlierScale: true };
    entry.mesh.geometry = fixedGeo;
    entry.mesh.computeBoundingBox();
    entry.mesh.computeBoundingSphere();
  }
}

/**
 * Converts unskinned segmented humanoid exports (such as Battlefront 3 X2, where
 * Sketchfab exported the full bone node hierarchy alongside separate head/torso/pelvis/arm/leg
 * meshes without a glTF skin block) into real THREE.Bone + THREE.SkinnedMesh rigs so
 * retargeted animations and SkeletonUtils.clone work seamlessly.
 */
export function autoSkinSegmentedHumanoidRig(root: THREE.Object3D): boolean {
  let skinnedCount = 0;
  const regularMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      skinnedCount += 1;
    } else if ((obj as THREE.Mesh).isMesh) {
      regularMeshes.push(obj as THREE.Mesh);
    }
  });
  if (skinnedCount > 0 || regularMeshes.length < 3) return false;

  const detected = detectRetargetBones(root);
  if (
    !detected.hips ||
    !detected.head ||
    !detected.leftLeg ||
    !detected.rightLeg ||
    !detected.leftArm ||
    !detected.rightArm
  ) {
    return false;
  }

  // Locate lowest common ancestor of hips, leftLeg, and rightLeg (e.g. `base`)
  const ancestorChain = (node: THREE.Object3D): THREE.Object3D[] => {
    const out: THREE.Object3D[] = [];
    let cur: THREE.Object3D | null = node;
    while (cur) {
      out.unshift(cur);
      cur = cur.parent;
    }
    return out;
  };
  const cHips = ancestorChain(detected.hips);
  const cLLeg = ancestorChain(detected.leftLeg);
  const cRLeg = ancestorChain(detected.rightLeg);
  let skelRoot: THREE.Object3D = detected.hips;
  const minLen = Math.min(cHips.length, cLLeg.length, cRLeg.length);
  for (let i = 0; i < minLen; i++) {
    if (cHips[i] === cLLeg[i] && cHips[i] === cRLeg[i]) {
      skelRoot = cHips[i];
    } else {
      break;
    }
  }
  if (skelRoot === root) skelRoot = detected.hips;

  // Convert skeleton subtree Object3D nodes into real THREE.Bone instances so SkeletonUtils.clone rebinds them
  const boneMap = new Map<THREE.Object3D, THREE.Bone>();
  const allBones: THREE.Bone[] = [];
  const convertToBone = (src: THREE.Object3D): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = src.name;
    bone.position.copy(src.position);
    bone.quaternion.copy(src.quaternion);
    bone.scale.copy(src.scale);
    bone.userData = { ...src.userData };
    boneMap.set(src, bone);
    allBones.push(bone);
    for (const child of [...src.children]) {
      if ((child as THREE.Mesh).isMesh) {
        bone.add(child);
      } else {
        bone.add(convertToBone(child));
      }
    }
    return bone;
  };

  const skelParent = skelRoot.parent;
  if (!skelParent) return false;
  const boneRoot = convertToBone(skelRoot);
  skelParent.remove(skelRoot);
  skelParent.add(boneRoot);
  root.updateMatrixWorld(true);

  const bRole = detectRetargetBones(root);
  const isAncestor = (anc: THREE.Object3D, node: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = node.parent;
    while (cur) {
      if (cur === anc) return true;
      cur = cur.parent;
    }
    return false;
  };

  // Ensure hips drives both legs (e.g. X2 exports lupperleg/rupperleg as siblings of hips under base)
  if (bRole.hips) {
    if (bRole.leftLeg && !isAncestor(bRole.hips, bRole.leftLeg)) {
      bRole.hips.attach(bRole.leftLeg);
    }
    if (bRole.rightLeg && !isAncestor(bRole.hips, bRole.rightLeg)) {
      bRole.hips.attach(bRole.rightLeg);
    }
  }
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(allBones);
  skeleton.calculateInverses();

  const boneIdxByObj = new Map<THREE.Object3D, number>();
  const boneWorldPos = new Map<THREE.Object3D, THREE.Vector3>();
  allBones.forEach((b, idx) => {
    boneIdxByObj.set(b, idx);
    const wp = new THREE.Vector3();
    b.getWorldPosition(wp);
    boneWorldPos.set(b, wp);
  });

  type BoneSeg = { boneA: number; boneB: number; pA: THREE.Vector3; pB: THREE.Vector3 };
  const makeSegs = (chain: Array<THREE.Object3D | undefined>, extendEnd = true): BoneSeg[] => {
    const valid = chain.filter((b): b is THREE.Object3D => Boolean(b && boneIdxByObj.has(b)));
    const segs: BoneSeg[] = [];
    for (let i = 0; i < valid.length - 1; i++) {
      const a = valid[i];
      const b = valid[i + 1];
      segs.push({
        boneA: boneIdxByObj.get(a)!,
        boneB: boneIdxByObj.get(b)!,
        pA: boneWorldPos.get(a)!.clone(),
        pB: boneWorldPos.get(b)!.clone(),
      });
    }
    if (extendEnd && valid.length >= 2) {
      const prev = valid[valid.length - 2];
      const last = valid[valid.length - 1];
      const pPrev = boneWorldPos.get(prev)!;
      const pLast = boneWorldPos.get(last)!;
      const dir = pLast.clone().sub(pPrev);
      if (dir.lengthSq() > 1e-6) {
        segs.push({
          boneA: boneIdxByObj.get(last)!,
          boneB: boneIdxByObj.get(last)!,
          pA: pLast.clone(),
          pB: pLast.clone().addScaledVector(dir, 0.75),
        });
      }
    } else if (valid.length === 1) {
      const only = valid[0];
      const p = boneWorldPos.get(only)!;
      segs.push({
        boneA: boneIdxByObj.get(only)!,
        boneB: boneIdxByObj.get(only)!,
        pA: p.clone(),
        pB: p.clone().add(new THREE.Vector3(0, 0.2, 0)),
      });
    }
    return segs;
  };

  const spineBone = bRole.spine ?? bRole.spine1 ?? bRole.spine2 ?? bRole.hips;
  const segGroups = {
    head: makeSegs([bRole.neck, bRole.head], true),
    torso: makeSegs([bRole.hips, spineBone, bRole.neck], false),
    pelvis: makeSegs([bRole.hips, spineBone], false),
    leftArm: makeSegs([bRole.leftClavicle, bRole.leftArm, bRole.leftForearm, bRole.leftHand, bRole.leftMiddle], true),
    rightArm: makeSegs([bRole.rightClavicle, bRole.rightArm, bRole.rightForearm, bRole.rightHand, bRole.rightMiddle], true),
    leftLeg: makeSegs([bRole.leftLeg, bRole.leftShin, bRole.leftFoot, bRole.leftToe], true),
    rightLeg: makeSegs([bRole.rightLeg, bRole.rightShin, bRole.rightFoot, bRole.rightToe], true),
  };

  const hipsPos = boneWorldPos.get(bRole.hips!)!;
  const neckPos = boneWorldPos.get(bRole.neck ?? bRole.head!)!;
  const lLegPos = boneWorldPos.get(bRole.leftLeg!)!;
  const rLegPos = boneWorldPos.get(bRole.rightLeg!)!;
  const sideSign = lLegPos.x >= rLegPos.x ? 1 : -1;
  const bodySpanY = Math.max(0.1, neckPos.y - hipsPos.y);

  const classifyMeshSegs = (mesh: THREE.Mesh): { segs: BoneSeg[]; rigidBone?: number } => {
    const box = new THREE.Box3().setFromObject(mesh);
    const ctr = new THREE.Vector3();
    box.getCenter(ctr);
    const leftSideOffset = (ctr.x - hipsPos.x) * sideSign;
    const shoulderSpread = Math.abs(boneWorldPos.get(bRole.leftArm!)!.x - hipsPos.x);
    const hipSpread = Math.abs(lLegPos.x - hipsPos.x);

    if (box.min.y >= neckPos.y - bodySpanY * 0.12) {
      return { segs: segGroups.head, rigidBone: boneIdxByObj.get(bRole.head!) };
    }
    if (ctr.y < hipsPos.y - bodySpanY * 0.25) {
      return leftSideOffset >= 0 ? { segs: segGroups.leftLeg } : { segs: segGroups.rightLeg };
    }
    if (Math.abs(leftSideOffset) > Math.max(shoulderSpread * 0.55, hipSpread * 1.15)) {
      return leftSideOffset > 0 ? { segs: segGroups.leftArm } : { segs: segGroups.rightArm };
    }
    if (ctr.y <= hipsPos.y + bodySpanY * 0.18) {
      return { segs: segGroups.pelvis };
    }
    return { segs: segGroups.torso };
  };

  const geometriesToMerge: THREE.BufferGeometry[] = [];
  const primaryMaterial = regularMeshes[0]?.material || new THREE.MeshStandardMaterial();
  const parentNode = regularMeshes[0]?.parent || root;
  const rootInv = root.matrixWorld.clone().invert();

  for (const mesh of regularMeshes) {
    if (!mesh.geometry?.attributes?.position) continue;
    const geo = mesh.geometry.clone();
    const localMat = rootInv.clone().multiply(mesh.matrixWorld);
    geo.applyMatrix4(localMat);
    geo.deleteAttribute('tangent');
    geo.deleteAttribute('color');
    if (!geo.attributes.uv && geo.attributes.position) {
      const uvs = new Float32Array((geo.attributes.position.count) * 2);
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    geometriesToMerge.push(geo);
    mesh.parent?.remove(mesh);
  }

  if (geometriesToMerge.length === 0) return false;
  const mergedGeo = mergeGeometries(geometriesToMerge, false);
  if (!mergedGeo) return false;

  const posAttr = mergedGeo.attributes.position;
  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const vWorld = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const closest = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    vWorld.fromBufferAttribute(posAttr, i).applyMatrix4(root.matrixWorld);
    let segs = segGroups.torso;
    let rigidBone: number | undefined = undefined;

    if (vWorld.y >= neckPos.y - bodySpanY * 0.12) {
      segs = segGroups.head;
      rigidBone = boneIdxByObj.get(bRole.head!);
    } else if (vWorld.y < hipsPos.y - bodySpanY * 0.25) {
      const sideOffset = (vWorld.x - hipsPos.x) * sideSign;
      segs = sideOffset >= 0 ? segGroups.leftLeg : segGroups.rightLeg;
    } else {
      const shoulderSpread = Math.abs(boneWorldPos.get(bRole.leftArm!)!.x - hipsPos.x);
      const leftSideOffset = (vWorld.x - hipsPos.x) * sideSign;
      if (Math.abs(leftSideOffset) > shoulderSpread * 0.55) {
        segs = leftSideOffset > 0 ? segGroups.leftArm : segGroups.rightArm;
      } else if (vWorld.y <= hipsPos.y + bodySpanY * 0.18) {
        segs = segGroups.pelvis;
      } else {
        segs = segGroups.torso;
      }
    }

    if (rigidBone !== undefined && segs.length === 0) {
      skinIndices[i * 4] = rigidBone;
      skinWeights[i * 4] = 1;
      continue;
    }

    let bestDistSq = Infinity;
    let bestSeg = segs[0] || segGroups.torso[0];
    let bestT = 0;

    for (const seg of segs) {
      ab.subVectors(seg.pB, seg.pA);
      const lenSq = ab.lengthSq();
      ap.subVectors(vWorld, seg.pA);
      const t = lenSq > 1e-8 ? THREE.MathUtils.clamp(ap.dot(ab) / lenSq, 0, 1) : 0;
      closest.copy(seg.pA).addScaledVector(ab, t);
      const dSq = closest.distanceToSquared(vWorld);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = seg;
        bestT = t;
      }
    }

    if (bestSeg && bestSeg.boneA === bestSeg.boneB) {
      skinIndices[i * 4] = bestSeg.boneA;
      skinWeights[i * 4] = 1;
    } else if (bestSeg) {
      const wB = THREE.MathUtils.smoothstep(bestT, 0.68, 1.0) * 0.5;
      const wA = 1 - wB;
      skinIndices[i * 4] = bestSeg.boneA;
      skinWeights[i * 4] = wA;
      if (wB > 0.001) {
        skinIndices[i * 4 + 1] = bestSeg.boneB;
        skinWeights[i * 4 + 1] = wB;
      }
    } else {
      skinIndices[i * 4] = boneIdxByObj.get(bRole.hips!) || 0;
      skinWeights[i * 4] = 1;
    }
  }

  mergedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  mergedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinned = new THREE.SkinnedMesh(mergedGeo, primaryMaterial);
  skinned.name = 'Battlefront3_X2_Unified';
  skinned.castShadow = true;
  skinned.receiveShadow = true;
  skinned.frustumCulled = false;
  skinned.userData = { __autoSkinnedHumanoid: true };

  parentNode.add(skinned);
  skinned.updateMatrixWorld(true);
  skinned.bind(skeleton, skinned.matrixWorld);

  root.updateMatrixWorld(true);
  return true;
}

/**
 * Harmonizes imported GLB/FBX materials with our Natural Golden Hour lighting:
 * - Enables crisp cast/receive shadows on meshes.
 * - Prevents plastic mirror glare on clothes/stone downloaded from mixed exporters.
 * - Fixes FBX exporter opacity=0 / single-sided negative-scale quirks.
 * - Preserves skinning, textures, alpha cutouts, and double-sided cloaks safely.
 */
type AstromechFallbackRole = 'head' | 'accent' | 'eye' | 'chassis';

function isBrokenOrPlaceholderTexture(tex: THREE.Texture | null | undefined): boolean {
  if (!tex) return false;
  if (tex.userData?.__isMissingExternalTex === true || tex.userData?.__brokenLoadError === true) {
    return true;
  }
  const img = tex.image as
    | (Partial<HTMLImageElement> & { currentSrc?: string; width?: number })
    | undefined;
  if (img) {
    const src = img.currentSrc || img.src || '';
    if (src === TINY_WHITE_PNG_DATA_URI) return true;
    if (img.complete === true && (img.naturalWidth ?? img.width ?? 0) === 0) return true;
  }
  return false;
}

function getAstromechFallbackRole(
  meshLowerName: string,
  matLowerName: string
): AstromechFallbackRole | null {
  const isAstromechMesh =
    matLowerName.includes('astromech') ||
    matLowerName.includes('r2d2') ||
    matLowerName.includes('r2-d2') ||
    meshLowerName === 'body' ||
    meshLowerName === 'head' ||
    meshLowerName === 'main_legs' ||
    meshLowerName === 'middle_foot' ||
    meshLowerName === 'front_arms' ||
    meshLowerName === 'front_side_panels' ||
    meshLowerName.includes('r2d2') ||
    meshLowerName.includes('astromech');
  if (!isAstromechMesh) return null;
  if (
    meshLowerName.includes('eye') ||
    meshLowerName.includes('lens') ||
    meshLowerName.includes('sensor') ||
    meshLowerName.includes('projector')
  ) {
    return 'eye';
  }
  if (meshLowerName.includes('head') || meshLowerName.includes('dome')) {
    return 'head';
  }
  if (
    meshLowerName.includes('arm') ||
    meshLowerName.includes('panel') ||
    meshLowerName.includes('door') ||
    meshLowerName.includes('flap') ||
    meshLowerName.includes('light') ||
    meshLowerName.includes('trim') ||
    meshLowerName.includes('stripe') ||
    meshLowerName.includes('vent')
  ) {
    return 'accent';
  }
  return 'chassis';
}

function applyMissingMapMaterialFallback(
  mat: THREE.Material,
  astromechRole: AstromechFallbackRole | null
): void {
  const mAny = mat as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial & THREE.MeshLambertMaterial;
  const texSlots = [
    'map',
    'normalMap',
    'bumpMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'specularMap',
    'alphaMap',
  ] as const;
  for (const slot of texSlots) {
    const tex = (mAny as unknown as Record<string, THREE.Texture | null | undefined>)[slot];
    if (isBrokenOrPlaceholderTexture(tex)) {
      (mAny as unknown as Record<string, THREE.Texture | null>)[slot] = null;
    }
  }

  if (mAny.map) return;

  if (mAny.emissive && !mAny.emissiveMap) {
    mAny.emissive.setHex(0x000000);
  }

  if (astromechRole) {
    const palette: Record<
      AstromechFallbackRole,
      { color: number; specular: number; shininess: number; roughness: number; metalness: number }
    > = {
      head: {
        color: 0xd4dce6,
        specular: 0x64748b,
        shininess: 46,
        roughness: 0.34,
        metalness: 0.52,
      },
      accent: {
        color: 0x1d4ed8,
        specular: 0x3b82f6,
        shininess: 38,
        roughness: 0.42,
        metalness: 0.18,
      },
      eye: {
        color: 0x0f172a,
        specular: 0x60a5fa,
        shininess: 64,
        roughness: 0.2,
        metalness: 0.45,
      },
      chassis: {
        color: 0xeef3f8,
        specular: 0x475569,
        shininess: 28,
        roughness: 0.48,
        metalness: 0.1,
      },
    };
    const spec = palette[astromechRole];
    if (mAny.color) mAny.color.setHex(spec.color);
    if (mAny.isMeshPhongMaterial) {
      mAny.specular?.setHex(spec.specular);
      mAny.shininess = spec.shininess;
    } else if (mAny.isMeshStandardMaterial) {
      mAny.roughness = spec.roughness;
      mAny.metalness = spec.metalness;
    }
  } else if (mAny.color) {
    const lum = mAny.color.r * 0.299 + mAny.color.g * 0.587 + mAny.color.b * 0.114;
    if (lum < 0.08) {
      mAny.color.setHex(0x7c8796);
    }
  }
  mat.needsUpdate = true;
}

/**
 * Harmonizes imported GLB/FBX materials with our Natural Golden Hour lighting:
 * - Enables crisp cast/receive shadows on meshes & hides 0-triangle curve helpers.
 * - Prevents plastic mirror glare on clothes/stone downloaded from mixed exporters.
 * - Fixes FBX exporter opacity=0, #0025cc Blender tints, and missing external textures.
 * - Preserves skinning, textures, alpha cutouts, and double-sided cloaks safely.
 */
export function normalizeGlbMaterials(
  root: THREE.Object3D,
  opts?: { isInteriorShell?: boolean; convertStandardToPhong?: boolean }
): void {
  stripEmbeddedCamerasAndLights(root);
  root.updateMatrixWorld(true);
  const clonedByUuid = new Map<string, THREE.Material>();
  const isInteriorShell = Boolean(opts?.isInteriorShell);
  const convertStandardToPhong = opts?.convertStandardToPhong !== false;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const lowerName = (mesh.name || '').toLowerCase();
    const geo = mesh.geometry;
    const vertCount = geo?.index ? geo.index.count : geo?.attributes?.position?.count ?? 0;
    if (vertCount < 3 || lowerName === 'nurbspath' || lowerName.startsWith('nurbspath.')) {
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      return;
    }

    // Interior shell buildings (e.g. custom Cantina GLB) don't need exterior directional shadow casting
    mesh.castShadow = !isInteriorShell;
    mesh.receiveShadow = true;
    const isSkinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh;
    if (isSkinned && geo && !geo.userData.__paddedSkinnedSphere) {
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      if (geo.boundingSphere) {
        geo.boundingSphere.radius = Math.max(geo.boundingSphere.radius * 1.45, 2.0);
        geo.userData.__paddedSkinnedSphere = true;
      }
    }
    mesh.frustumCulled = true;
    const hasNegativeDeterminant = mesh.matrixWorld.determinant() < 0;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      if (!m) return m;
      const matLowerName = (m.name || '').toLowerCase();
      const srcMap = (m as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial).map;
      const mapIsMissing = !srcMap || isBrokenOrPlaceholderTexture(srcMap);
      const astromechRole = getAstromechFallbackRole(lowerName, matLowerName);
      const cacheKey =
        mapIsMissing && astromechRole ? `${m.uuid}::astro::${astromechRole}` : m.uuid;

      let clone = clonedByUuid.get(cacheKey);
      if (!clone) {
        const srcStd = m as THREE.MeshStandardMaterial;
        const srcPhys = m as THREE.MeshPhysicalMaterial;
        const isTransmissiveGlass = Boolean(srcPhys.isMeshPhysicalMaterial && srcPhys.transmission > 0);
        const isCorneaMat = /corne[ea]?/i.test(matLowerName);
        let safeOpacity = typeof m.opacity === 'number' ? m.opacity : 1;
        let safeTransparent = Boolean(m.transparent);
        if (isCorneaMat) {
          // Keep outer eye cornea layer transparent (e.g. Twi'lek M_Cornee_Twilek alpha=0)
          // so the textured iris/sclera underneath never gets covered by a solid black sphere.
          safeTransparent = true;
          safeOpacity = Math.min(safeOpacity > 0.02 ? safeOpacity : 0.06, 0.14);
        } else if (isTransmissiveGlass) {
          safeTransparent = true;
          safeOpacity = Math.min(safeOpacity > 0 ? safeOpacity : 0.55, 0.55);
        } else if (safeOpacity <= 0.02) {
          safeOpacity = 1;
          safeTransparent = false;
        } else if (safeTransparent && safeOpacity >= 0.99 && !('alphaMap' in m && (m as THREE.MeshPhongMaterial).alphaMap)) {
          safeTransparent = false;
        }

        if (srcStd.isMeshStandardMaterial && convertStandardToPhong) {
          // glTF 2.0 defaults omitted metallicFactor & roughnessFactor to 1.0/1.0, which makes untagged
          // human face/cloth materials (like Jyn Erso's LA_hero_face) look greasy/metallic unless corrected.
          const isOmittedPbrDefault =
            !srcStd.metalnessMap &&
            !srcStd.roughnessMap &&
            srcStd.metalness >= 0.9 &&
            srcStd.roughness >= 0.9;
          const isHeroFaceMat =
            matLowerName.includes('hero_face') ||
            matLowerName.includes('face') ||
            matLowerName.includes('skin');
          const isHeroBodyMat = matLowerName.includes('hero_body');
          const metal =
            isOmittedPbrDefault || isHeroFaceMat
              ? 0.0
              : typeof srcStd.metalness === 'number'
              ? srcStd.metalness
              : 0.12;
          const rough = isOmittedPbrDefault
            ? 0.8
            : typeof srcStd.roughness === 'number'
            ? srcStd.roughness
            : 0.72;
          let specShade = THREE.MathUtils.clamp(0.14 + metal * 0.28 + (1 - rough) * 0.18, 0.08, 0.48);
          if (srcPhys.isMeshPhysicalMaterial && typeof srcPhys.specularIntensity === 'number' && srcPhys.specularIntensity < 0.99) {
            specShade = THREE.MathUtils.clamp(specShade * Math.max(0.28, srcPhys.specularIntensity), 0.06, 0.36);
          }
          let shininess = THREE.MathUtils.clamp(Math.round((1 - rough) * 52 + 10), 10, 56);
          const emissiveOut = srcStd.emissive ? srcStd.emissive.clone() : new THREE.Color(0x000000);
          let specularColor = new THREE.Color(specShade, specShade, specShade);

          if (isHeroFaceMat) {
            // Soft matte skin & quilted fabric specular + gentle warm bounce so faces stay crisp in dim interiors
            specularColor = new THREE.Color(0x161210);
            shininess = 14;
            if (!srcStd.emissiveMap && emissiveOut.getHex() === 0x000000) {
              emissiveOut.setHex(0x120d0a);
            }
          } else if (isHeroBodyMat) {
            // Dark hair/tactical jacket/trousers: matte cloth specular + gentle shadow lift so details don't crush to black
            specularColor = new THREE.Color(0x1b1815);
            shininess = 15;
            if (!srcStd.emissiveMap && emissiveOut.getHex() === 0x000000) {
              emissiveOut.setHex(0x1a1714);
            }
          }

          const phong = new THREE.MeshPhongMaterial({
            name: srcStd.name,
            color: srcStd.color ? srcStd.color.clone() : new THREE.Color(0xffffff),
            map: srcStd.map ?? null,
            normalMap: srcStd.normalMap ?? null,
            normalScale: srcStd.normalScale ? srcStd.normalScale.clone() : undefined,
            emissive: emissiveOut,
            emissiveMap: srcStd.emissiveMap ?? null,
            emissiveIntensity: srcStd.emissiveIntensity ?? 1,
            alphaMap: srcStd.alphaMap ?? null,
            alphaTest: srcStd.alphaTest ?? 0,
            transparent: safeTransparent,
            opacity: safeOpacity,
            depthWrite: isTransmissiveGlass ? false : srcStd.depthWrite,
            side: isHeroBodyMat || isHeroFaceMat ? THREE.DoubleSide : srcStd.side,
            vertexColors: srcStd.vertexColors,
            specular: specularColor,
            shininess,
          });
          if (phong.map) {
            if (isBrokenOrPlaceholderTexture(phong.map)) {
              applyMissingMapMaterialFallback(phong, astromechRole);
            } else {
              phong.map.colorSpace = THREE.SRGBColorSpace;
              phong.map.anisotropy = Math.max(phong.map.anisotropy || 1, glbTextureAnisotropy);
              phong.map.needsUpdate = true;
            }
          } else if (astromechRole) {
            applyMissingMapMaterialFallback(phong, astromechRole);
          }
          clone = phong;
        } else {
          clone = m.clone();
          const std = clone as THREE.MeshStandardMaterial;
          const phys = clone as THREE.MeshPhysicalMaterial;

          if (isTransmissiveGlass) {
            phys.transmission = 0;
            phys.thickness = 0;
            phys.transparent = true;
            phys.opacity = safeOpacity;
            phys.depthWrite = false;
          } else if ('opacity' in clone && typeof clone.opacity === 'number') {
            clone.opacity = safeOpacity;
            clone.transparent = safeTransparent;
          }

          if (std.isMeshStandardMaterial) {
            if (!std.metalnessMap && !std.roughnessMap && std.metalness >= 0.9 && std.roughness >= 0.9) {
              std.metalness = 0.0;
              std.roughness = 0.8;
            }
            if (!std.metalnessMap && std.metalness < 0.35) {
              std.roughness = Math.max(std.roughness, 0.58);
            }
            // Subtle safety so dark hair/robes don't clip to flat black
            std.envMapIntensity = Math.min(std.envMapIntensity ?? 1, 0.85);
            if (std.map) {
              if (isBrokenOrPlaceholderTexture(std.map)) {
                applyMissingMapMaterialFallback(clone, astromechRole);
              } else {
                std.map.colorSpace = THREE.SRGBColorSpace;
                std.map.anisotropy = Math.max(std.map.anisotropy || 1, glbTextureAnisotropy);
                std.map.needsUpdate = true;
              }
            }
          } else if ((clone as THREE.MeshPhongMaterial).isMeshPhongMaterial) {
          const phong = clone as THREE.MeshPhongMaterial;
          if (phong.map && !isBrokenOrPlaceholderTexture(phong.map)) {
            phong.map.colorSpace = THREE.SRGBColorSpace;
            phong.map.anisotropy = Math.max(phong.map.anisotropy || 1, glbTextureAnisotropy);
            phong.map.needsUpdate = true;
            const colorHex = phong.color ? phong.color.getHex() : 0xffffff;
            const emissiveHex = phong.emissive ? phong.emissive.getHex() : 0x000000;
            const isBlenderPlaceholderTint =
              colorHex === 0x0025cc ||
              (emissiveHex === colorHex && colorHex !== 0x000000 && colorHex !== 0xffffff) ||
              (Boolean(astromechRole) && colorHex !== 0xffffff);
            if (isBlenderPlaceholderTint) {
              phong.color?.setHex(0xffffff);
              phong.emissive?.setHex(0x000000);
              phong.specular?.setHex(0x334155);
            } else {
              if (phong.specular) {
                phong.specular.multiplyScalar(0.42);
              }
              if (
                phong.emissive &&
                !phong.emissiveMap &&
                emissiveHex === colorHex &&
                emissiveHex !== 0x000000
              ) {
                phong.emissive.setHex(0x000000);
              }
            }
            phong.shininess = Math.min(phong.shininess ?? 30, 32);
            const listeners =
              (phong.map.userData.__onMissingListeners as Array<() => void> | undefined) ?? [];
            listeners.push(() => applyMissingMapMaterialFallback(clone!, astromechRole));
            phong.map.userData.__onMissingListeners = listeners;
          } else {
            if (phong.map || astromechRole) {
              applyMissingMapMaterialFallback(clone, astromechRole);
            } else {
              phong.shininess = Math.min(phong.shininess ?? 30, 32);
              if (phong.specular) {
                phong.specular.multiplyScalar(0.42);
              }
              if (phong.emissive && !phong.emissiveMap && phong.emissive.getHex() === phong.color?.getHex()) {
                phong.emissive.setHex(0x000000);
              }
            }
          }
        } else if ((clone as THREE.MeshLambertMaterial).isMeshLambertMaterial) {
          const lamb = clone as THREE.MeshLambertMaterial;
            if (lamb.map) {
              if (isBrokenOrPlaceholderTexture(lamb.map)) {
                applyMissingMapMaterialFallback(clone, astromechRole);
              } else {
                lamb.map.colorSpace = THREE.SRGBColorSpace;
                lamb.map.anisotropy = Math.max(lamb.map.anisotropy || 1, glbTextureAnisotropy);
                lamb.map.needsUpdate = true;
              }
            }
          }

          if (isCorneaMat) {
            std.depthWrite = false;
            std.alphaTest = 0;
          } else if (!isTransmissiveGlass && std.transparent && std.opacity < 0.98) {
            std.alphaTest = Math.max(std.alphaTest || 0, 0.05);
          }
        }
        const cloneStd = clone as THREE.MeshStandardMaterial;
        if (isCorneaMat) {
          cloneStd.depthWrite = false;
          cloneStd.alphaTest = 0;
        } else if (cloneStd.transparent && cloneStd.opacity < 0.98 && cloneStd.depthWrite !== false) {
          cloneStd.alphaTest = Math.max(cloneStd.alphaTest || 0, 0.05);
        }
        if (
          hasNegativeDeterminant ||
          lowerName.includes('cape') ||
          lowerName.includes('cloak') ||
          lowerName.includes('robe') ||
          lowerName.includes('cloth') ||
          lowerName.includes('fabric') ||
          lowerName.includes('leaf') ||
          lowerName.includes('tarp') ||
          lowerName.includes('fourrure') ||
          lowerName.includes('fur') ||
          lowerName.includes('hair') ||
          lowerName.includes('sheet') ||
          matLowerName.includes('hero_body') ||
          matLowerName.includes('hero_face') ||
          matLowerName.includes('hair')
        ) {
          clone.side = THREE.DoubleSide;
        }
        clonedByUuid.set(cacheKey, clone);
      }
      return clone;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });
}

function cleanBoneName(name: string): string {
  let cleaned = name
    .toLowerCase()
    .replace(/^(mixamorig|bip01|armature|skeleton|rig)[:_\s.-]*/g, '');
  // Strip Sketchfab export numeric node-index suffixes (e.g. Spine_15 -> Spine, Spine1_16 -> Spine1,
  // spine_01_02 -> spine_01, Hips_4 -> Hips) while keeping canonical numbered joints like spine_01/neck_01.
  const keepCanonicalNumbered = /^(spine|neck|index|middle|ring|pinky|thumb)_0?[1-4]$/.test(cleaned);
  if (!keepCanonicalNumbered) {
    cleaned = cleaned.replace(/_0*\d+$/, '');
  }
  return cleaned.replace(/[^a-z0-9]/g, '');
}

/**
 * Auto-detects humanoid bones across Mixamo, Unity, Blender, ReadyPlayerMe, and generic rigs.
 */
export function autoDetectHumanoidBones(root: THREE.Object3D): DetectedHumanoidBones {
  const found: DetectedHumanoidBones = {};
  const candidates: Array<{ obj: THREE.Object3D; key: string; isBone: boolean }> = [];

  root.traverse((obj) => {
    if (!obj.name) return;
    candidates.push({
      obj,
      key: cleanBoneName(obj.name),
      isBone: Boolean((obj as THREE.Bone).isBone),
    });
  });

  // Prefer actual THREE.Bone objects first
  candidates.sort((a, b) => Number(b.isBone) - Number(a.isBone));

  const globalExclude = ['twist', 'ik', 'end', 'dummy', 'socket', 'prop', 'weapon', 'gun', 'corrective', 'roll'];
  const exactExclude = new Set(['lupperarm2', 'rupperarm2', 'lforearm2', 'rforearm2']);

  const pick = (patterns: string[], exclude: string[] = []): THREE.Object3D | undefined => {
    const blocked = [...globalExclude, ...exclude];
    for (const p of patterns) {
      const exactHit = candidates.find(
        (c) =>
          c.key === p &&
          !exactExclude.has(c.key) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (exactHit) return exactHit.obj;
      const hit = candidates.find(
        (c) =>
          c.key.includes(p) &&
          !exactExclude.has(c.key) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (hit) return hit.obj;
    }
    return undefined;
  };

  found.hips = pick(['hips', 'pelvis', 'rootbone']);
  found.spine = pick(['spine2', 'spine02', 'upperchest', 'chest', 'spine1', 'spine01', 'spine', 'waist']);
  found.head = pick(['head'], ['headtop', 'headend']);

  found.leftArm = pick(['leftupperarm', 'leftarm', 'lupperarm', 'upperarml', 'arml', 'shoulderl'], ['fore', 'lower', 'hand', 'finger', 'clavicle']);
  found.rightArm = pick(['rightupperarm', 'rightarm', 'rupperarm', 'upperarmr', 'armr', 'shoulderr'], ['fore', 'lower', 'hand', 'finger', 'clavicle']);
  found.leftForearm = pick(['leftforearm', 'leftlowerarm', 'lforearm', 'forearml', 'lowerarml'], ['hand', 'finger']);
  found.rightForearm = pick(['rightforearm', 'rightlowerarm', 'rforearm', 'forearmr', 'lowerarmr'], ['hand', 'finger']);
  found.rightHand = pick(['righthand', 'handr', 'rwrist', 'wristr', 'rightwrist', 'rhand'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger', 'hold']);

  found.leftLeg = pick(['leftupleg', 'leftthigh', 'leftupperleg', 'lupperleg', 'lthigh', 'thighl', 'upperlegl'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  found.rightLeg = pick(['rightupleg', 'rightthigh', 'rightupperleg', 'rupperleg', 'rthigh', 'thighr', 'upperlegr'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  found.leftShin = pick(['leftleg', 'leftshin', 'leftlowerleg', 'llowerleg', 'lshin', 'shinl', 'calfl', 'lowerlegl'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  found.rightShin = pick(['rightleg', 'rightshin', 'rightlowerleg', 'rlowerleg', 'rshin', 'shinr', 'calfr', 'lowerlegr'], ['up', 'thigh', 'foot', 'toe', 'ball']);

  return found;
}

type RetargetBoneRole =
  | 'hips'
  | 'spine'
  | 'spine1'
  | 'spine2'
  | 'neck'
  | 'head'
  | 'leftClavicle'
  | 'leftArm'
  | 'leftForearm'
  | 'leftHand'
  | 'leftMiddle'
  | 'rightClavicle'
  | 'rightArm'
  | 'rightForearm'
  | 'rightHand'
  | 'rightMiddle'
  | 'leftLeg'
  | 'leftShin'
  | 'leftFoot'
  | 'leftToe'
  | 'rightLeg'
  | 'rightShin'
  | 'rightFoot'
  | 'rightToe';

type RetargetBoneMap = Partial<Record<RetargetBoneRole, THREE.Object3D>>;

function detectRetargetBones(root: THREE.Object3D): RetargetBoneMap {
  const candidates: Array<{ obj: THREE.Object3D; key: string; isBone: boolean }> = [];
  root.traverse((obj) => {
    if (!obj.name) return;
    candidates.push({
      obj,
      key: cleanBoneName(obj.name),
      isBone: Boolean((obj as THREE.Bone).isBone),
    });
  });
  candidates.sort((a, b) => Number(b.isBone) - Number(a.isBone));

  const globalExclude = ['twist', 'ik', 'end', 'dummy', 'socket', 'prop', 'weapon', 'gun', 'corrective', 'roll'];
  const exactExclude = new Set(['lupperarm2', 'rupperarm2', 'lforearm2', 'rforearm2']);
  const used = new Set<THREE.Object3D>();

  const pick = (patterns: string[], exclude: string[] = []): THREE.Object3D | undefined => {
    const blocked = [...globalExclude, ...exclude];
    for (const p of patterns) {
      const exactHit = candidates.find(
        (c) =>
          !used.has(c.obj) &&
          c.key === p &&
          !exactExclude.has(c.key) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (exactHit) {
        used.add(exactHit.obj);
        return exactHit.obj;
      }
      const hit = candidates.find(
        (c) =>
          !used.has(c.obj) &&
          c.key.includes(p) &&
          !exactExclude.has(c.key) &&
          !blocked.some((ex) => c.key.includes(ex))
      );
      if (hit) {
        used.add(hit.obj);
        return hit.obj;
      }
    }
    return undefined;
  };

  const map: RetargetBoneMap = {};
  map.hips = pick(['hips', 'pelvis', 'rootbone']);
  map.spine2 = pick(['spine2', 'spine02', 'upperchest', 'chest']);
  map.spine1 = pick(['spine1', 'spine01']);
  map.spine = pick(['spine', 'waist', 'abdomen', 'torso'], ['spine1', 'spine2', 'spine01', 'spine02']);
  map.neck = pick(['neck', 'neck01']);
  map.head = pick(['head'], ['headtop', 'headend']);

  map.leftClavicle = pick(['leftshoulder', 'leftclavicle', 'lclavicle', 'claviclel', 'lshoulder']);
  map.leftArm = pick(['leftupperarm', 'leftarm', 'lupperarm', 'upperarml', 'arml'], ['fore', 'lower', 'hand', 'finger', 'clavicle', 'shoulder']);
  map.leftForearm = pick(['leftforearm', 'leftlowerarm', 'lforearm', 'forearml', 'lowerarml'], ['hand', 'finger']);
  map.leftHand = pick(['lefthand', 'handl', 'lwrist', 'wristl', 'leftwrist', 'lhand'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger', 'hold']);
  map.leftMiddle = pick(['lefthandmiddle1', 'middle01l', 'middle1l', 'lmiddle1', 'lefthandmiddle', 'lmid']);

  map.rightClavicle = pick(['rightshoulder', 'rightclavicle', 'rclavicle', 'clavicler', 'rshoulder']);
  map.rightArm = pick(['rightupperarm', 'rightarm', 'rupperarm', 'upperarmr', 'armr'], ['fore', 'lower', 'hand', 'finger', 'clavicle', 'shoulder']);
  map.rightForearm = pick(['rightforearm', 'rightlowerarm', 'rforearm', 'forearmr', 'lowerarmr'], ['hand', 'finger']);
  map.rightHand = pick(['righthand', 'handr', 'rwrist', 'wristr', 'rightwrist', 'rhand'], ['thumb', 'index', 'middle', 'ring', 'pinky', 'finger', 'hold']);
  map.rightMiddle = pick(['righthandmiddle1', 'middle01r', 'middle1r', 'rmiddle1', 'righthandmiddle', 'rmid']);

  map.leftLeg = pick(['leftupleg', 'leftthigh', 'leftupperleg', 'lupperleg', 'lthigh', 'thighl', 'upperlegl'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  map.leftShin = pick(['leftleg', 'leftshin', 'leftlowerleg', 'llowerleg', 'lshin', 'shinl', 'calfl', 'lowerlegl'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  map.leftFoot = pick(['leftfoot', 'footl', 'lfoot', 'lankle', 'anklel'], ['toe', 'ball']);
  map.leftToe = pick(['lefttoebase', 'lefttoe', 'toel', 'ltoe', 'leftball']);

  map.rightLeg = pick(['rightupleg', 'rightthigh', 'rightupperleg', 'rupperleg', 'rthigh', 'thighr', 'upperlegr'], ['foot', 'toe', 'shin', 'calf', 'ball']);
  map.rightShin = pick(['rightleg', 'rightshin', 'rightlowerleg', 'rlowerleg', 'rshin', 'shinr', 'calfr', 'lowerlegr'], ['up', 'thigh', 'foot', 'toe', 'ball']);
  map.rightFoot = pick(['rightfoot', 'footr', 'rfoot', 'rankle', 'ankler'], ['toe', 'ball']);
  map.rightToe = pick(['righttoebase', 'righttoe', 'toer', 'rtoe', 'rightball']);

  return map;
}

function measureCharacterBasis(
  root: THREE.Object3D,
  bones: RetargetBoneMap
): { left: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3; height: number } {
  root.updateMatrixWorld(true);
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const left = new THREE.Vector3(1, 0, 0);

  if (bones.leftLeg && bones.rightLeg) {
    bones.leftLeg.getWorldPosition(p1);
    bones.rightLeg.getWorldPosition(p2);
    p1.sub(p2);
    p1.y = 0;
    if (p1.lengthSq() > 1e-4) left.copy(p1).normalize();
  } else if (bones.leftArm && bones.rightArm) {
    bones.leftArm.getWorldPosition(p1);
    bones.rightArm.getWorldPosition(p2);
    p1.sub(p2);
    p1.y = 0;
    if (p1.lengthSq() > 1e-4) left.copy(p1).normalize();
  }
  const forward = new THREE.Vector3().crossVectors(left, up).normalize();
  left.crossVectors(up, forward).normalize();

  const meshBox = new THREE.Box3().setFromObject(root);
  let height = !meshBox.isEmpty() ? meshBox.max.y - meshBox.min.y : 0;
  if (height < 0.05) {
    const boneBox = new THREE.Box3();
    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        obj.getWorldPosition(p1);
        boneBox.expandByPoint(p1);
      }
    });
    height = !boneBox.isEmpty() ? (boneBox.max.y - boneBox.min.y) * 1.08 : 1.78;
  }
  return { left, up, forward, height: Math.max(0.05, height) };
}

interface TargetRetargetSnapshot {
  bones: RetargetBoneMap;
  basis: { left: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3; height: number };
  restLocalQuat: Map<THREE.Object3D, THREE.Quaternion>;
  restLocalPos: Map<THREE.Object3D, THREE.Vector3>;
  restWorldQuat: Map<THREE.Object3D, THREE.Quaternion>;
  rootRestWorldQuat: THREE.Quaternion;
  hipsParentWorldScaleY: number;
  hipsParentUpLocal: THREE.Vector3;
}

/**
 * Retargets any external FBX/GLB AnimationClip (Mixamo, UE4, Unity, Blender)
 * onto a target humanoid character hierarchy with automatic rest-pose T/A-pose
 * arm compensation and in-place root-motion stabilization.
 */
function retargetClipToCharacterHierarchy(
  targetRoot: THREE.Object3D,
  tgtSnap: TargetRetargetSnapshot,
  sourceScene: THREE.Group,
  sourceClip: THREE.AnimationClip
): THREE.AnimationClip {
  const srcRoot = cloneSkinnedObject(sourceScene);
  const srcBones = detectRetargetBones(srcRoot);
  const srcBasis = measureCharacterBasis(srcRoot, srcBones);

  const srcRestWorldQuat = new Map<RetargetBoneRole, THREE.Quaternion>();
  const srcHipsRestWorldPos = new THREE.Vector3();
  const qTmp = new THREE.Quaternion();
  (Object.keys(srcBones) as RetargetBoneRole[]).forEach((role) => {
    const sb = srcBones[role];
    if (!sb) return;
    sb.getWorldQuaternion(qTmp);
    srcRestWorldQuat.set(role, qTmp.clone());
  });
  if (srcBones.hips) {
    srcBones.hips.getWorldPosition(srcHipsRestWorldPos);
  }

  // Canonical character-space alignment: rotates source vectors/rotations into target character space
  const mSrc = new THREE.Matrix4().makeBasis(srcBasis.left, srcBasis.up, srcBasis.forward);
  const mTgt = new THREE.Matrix4().makeBasis(tgtSnap.basis.left, tgtSnap.basis.up, tgtSnap.basis.forward);
  const qSrcBasis = new THREE.Quaternion().setFromRotationMatrix(mSrc);
  const qTgtBasis = new THREE.Quaternion().setFromRotationMatrix(mTgt);
  const qAlign = qTgtBasis.clone().multiply(qSrcBasis.clone().invert());
  const qAlignInv = qAlign.clone().invert();

  // Compute rest-pose limb orientation offset (handles Mixamo T-pose <-> UE4 A-pose cleanly)
  const limbChildPairs: Array<[RetargetBoneRole, RetargetBoneRole]> = [
    ['leftArm', 'leftForearm'],
    ['leftForearm', 'leftHand'],
    ['leftHand', 'leftMiddle'],
    ['rightArm', 'rightForearm'],
    ['rightForearm', 'rightHand'],
    ['rightHand', 'rightMiddle'],
    ['leftLeg', 'leftShin'],
    ['leftShin', 'leftFoot'],
    ['rightLeg', 'rightShin'],
    ['rightShin', 'rightFoot'],
  ];
  const restOffsets = new Map<RetargetBoneRole, THREE.Quaternion>();
  const vSrcA = new THREE.Vector3();
  const vSrcB = new THREE.Vector3();
  const vTgtA = new THREE.Vector3();
  const vTgtB = new THREE.Vector3();

  // Temporarily derive target bone rest world positions via snapshot local transforms? No—compute from limb vectors at rig creation or directly from tgtSnap?
  // Note: Target bone world positions only depend on rest pose if we walk rest hierarchy, or measure unit directions from targetRoot's rest pose!
  // Let's reconstruct exact target bone rest world positions once cleanly from tgtSnap.restLocalPos & restWorldQuat!
  const tgtRestWorldPos = new Map<THREE.Object3D, THREE.Vector3>();
  const calcRestWorldPositions = (node: THREE.Object3D, parentPos: THREE.Vector3, parentWorldQuat: THREE.Quaternion) => {
    const lPos = tgtSnap.restLocalPos.get(node) ?? node.position;
    const wPos = lPos.clone().applyQuaternion(parentWorldQuat).add(parentPos);
    tgtRestWorldPos.set(node, wPos);
    const wQuat = tgtSnap.restWorldQuat.get(node) ?? parentWorldQuat;
    for (const ch of node.children) {
      calcRestWorldPositions(ch, wPos, wQuat);
    }
  };
  calcRestWorldPositions(targetRoot, new THREE.Vector3(), tgtSnap.rootRestWorldQuat);

  for (const [parentRole, childRole] of limbChildPairs) {
    const sP = srcBones[parentRole];
    const sC = srcBones[childRole];
    const tP = tgtSnap.bones[parentRole];
    const tC = tgtSnap.bones[childRole];
    if (!sP || !sC || !tP || !tC) continue;
    sP.getWorldPosition(vSrcA);
    sC.getWorldPosition(vSrcB);
    const srcDir = vSrcB.sub(vSrcA);
    const tPosA = tgtRestWorldPos.get(tP);
    const tPosB = tgtRestWorldPos.get(tC);
    if (!tPosA || !tPosB) continue;
    const tgtDir = vTgtB.copy(tPosB).sub(tPosA);
    if (srcDir.lengthSq() < 1e-6 || tgtDir.lengthSq() < 1e-6) continue;
    srcDir.normalize().applyQuaternion(qAlign);
    tgtDir.normalize();
    const qOff = new THREE.Quaternion().setFromUnitVectors(tgtDir, srcDir);
    const angle = 2 * Math.acos(THREE.MathUtils.clamp(qOff.w, -1, 1));
    if (angle <= 1.25) {
      restOffsets.set(parentRole, qOff);
    }
  }

  // Build lookup from target Object3D -> RetargetBoneRole for top-down traversal
  const tgtObjToRole = new Map<THREE.Object3D, RetargetBoneRole>();
  const matchedRoles: RetargetBoneRole[] = [];
  (Object.keys(tgtSnap.bones) as RetargetBoneRole[]).forEach((role) => {
    const tb = tgtSnap.bones[role];
    const sb = srcBones[role];
    if (tb && sb) {
      tgtObjToRole.set(tb, role);
      matchedRoles.push(role);
    }
  });

  // Topological order of targetRoot nodes for single-pass parent->child world quaternion propagation
  const topoNodes: THREE.Object3D[] = [];
  targetRoot.traverse((obj) => topoNodes.push(obj));

  const srcMixer = new THREE.AnimationMixer(srcRoot);
  const srcAction = srcMixer.clipAction(sourceClip);
  srcAction.loop = THREE.LoopOnce;
  srcAction.clampWhenFinished = true;
  srcAction.play();

  const duration = Math.max(0.05, sourceClip.duration || 1);
  const fps = 24;
  const sampleCount = Math.max(2, Math.min(120, Math.ceil(duration * fps) + 1));
  const times = new Float32Array(sampleCount);

  const quatBuffers = new Map<RetargetBoneRole, Float32Array>();
  for (const role of matchedRoles) {
    quatBuffers.set(role, new Float32Array(sampleCount * 4));
  }
  const hasHips = Boolean(tgtSnap.bones.hips && srcBones.hips);
  const hipsPosBuffer = hasHips ? new Float32Array(sampleCount * 3) : null;
  const hipsRestLocalPos = tgtSnap.bones.hips
    ? (tgtSnap.restLocalPos.get(tgtSnap.bones.hips) ?? tgtSnap.bones.hips.position).clone()
    : new THREE.Vector3();

  const nodeCount = topoNodes.length;
  const nodeIdxMap = new Map<THREE.Object3D, number>();
  for (let nIdx = 0; nIdx < nodeCount; nIdx++) {
    nodeIdxMap.set(topoNodes[nIdx], nIdx);
  }
  const parentIdxArr = new Int32Array(nodeCount);
  const nodeSb: Array<THREE.Object3D | null> = new Array(nodeCount).fill(null);
  const nodeSbRest: Array<THREE.Quaternion | null> = new Array(nodeCount).fill(null);
  const nodeTbRest: Array<THREE.Quaternion | null> = new Array(nodeCount).fill(null);
  const nodeRestOff: Array<THREE.Quaternion | null> = new Array(nodeCount).fill(null);
  const nodeRestLocal: Array<THREE.Quaternion | null> = new Array(nodeCount).fill(null);
  const nodeBuf: Array<Float32Array | null> = new Array(nodeCount).fill(null);
  for (let nIdx = 1; nIdx < nodeCount; nIdx++) {
    const node = topoNodes[nIdx];
    parentIdxArr[nIdx] = node.parent ? (nodeIdxMap.get(node.parent) ?? 0) : 0;
    const role = tgtObjToRole.get(node);
    if (role) {
      nodeSb[nIdx] = srcBones[role]!;
      nodeSbRest[nIdx] = srcRestWorldQuat.get(role)!;
      nodeTbRest[nIdx] = tgtSnap.restWorldQuat.get(node)!;
      nodeRestOff[nIdx] = restOffsets.get(role) ?? null;
      nodeBuf[nIdx] = quatBuffers.get(role) ?? null;
    } else {
      nodeRestLocal[nIdx] = tgtSnap.restLocalQuat.get(node) ?? null;
    }
  }
  const animatedWorldQuats = Array.from({ length: nodeCount }, () => new THREE.Quaternion());
  const qSrcCurr = new THREE.Quaternion();
  const qDeltaSrc = new THREE.Quaternion();
  const qDeltaTgt = new THREE.Quaternion();
  const qDesiredWorld = new THREE.Quaternion();
  const qLocalOut = new THREE.Quaternion();
  const pSrcCurr = new THREE.Vector3();
  const pDelta = new THREE.Vector3();

  for (let i = 0; i < sampleCount; i++) {
    const t = i === sampleCount - 1 ? duration : (i / (sampleCount - 1)) * duration;
    const sampleTime = i === sampleCount - 1 ? Math.max(0, duration - 1e-4) : t;
    times[i] = t;
    srcMixer.setTime(sampleTime);
    srcRoot.updateMatrixWorld(true);

    animatedWorldQuats[0].copy(tgtSnap.rootRestWorldQuat);

    for (let nIdx = 1; nIdx < nodeCount; nIdx++) {
      const parentWorld = animatedWorldQuats[parentIdxArr[nIdx]];
      const sb = nodeSb[nIdx];
      if (sb) {
        const sbRest = nodeSbRest[nIdx]!;
        const tbRest = nodeTbRest[nIdx]!;
        sb.getWorldQuaternion(qSrcCurr);
        // Delta world rotation in source space
        qDeltaSrc.copy(qSrcCurr).multiply(qTmp.copy(sbRest).invert());
        // Change of basis into target character space
        qDeltaTgt.copy(qAlign).multiply(qDeltaSrc).multiply(qAlignInv);
        // Apply rest-pose arm/leg flare compensation if applicable
        const rOff = nodeRestOff[nIdx];
        if (rOff) {
          qDesiredWorld.copy(qDeltaTgt).multiply(rOff).multiply(tbRest);
        } else {
          qDesiredWorld.copy(qDeltaTgt).multiply(tbRest);
        }
        qDesiredWorld.normalize();
        animatedWorldQuats[nIdx].copy(qDesiredWorld);

        qLocalOut.copy(parentWorld).invert().multiply(qDesiredWorld).normalize();
        const buf = nodeBuf[nIdx]!;
        buf[i * 4 + 0] = qLocalOut.x;
        buf[i * 4 + 1] = qLocalOut.y;
        buf[i * 4 + 2] = qLocalOut.z;
        buf[i * 4 + 3] = qLocalOut.w;
      } else {
        const restLocal = nodeRestLocal[nIdx];
        if (restLocal) {
          animatedWorldQuats[nIdx].copy(parentWorld).multiply(restLocal);
        } else {
          animatedWorldQuats[nIdx].copy(parentWorld);
        }
      }
    }

    if (hasHips && hipsPosBuffer && srcBones.hips) {
      srcBones.hips.getWorldPosition(pSrcCurr);
      const bobMeters =
        ((pSrcCurr.y - srcHipsRestWorldPos.y) / srcBasis.height) *
        (tgtSnap.basis.height / Math.max(0.0001, tgtSnap.hipsParentWorldScaleY));
      pDelta
        .copy(hipsRestLocalPos)
        .addScaledVector(tgtSnap.hipsParentUpLocal, bobMeters);
      hipsPosBuffer[i * 3 + 0] = pDelta.x;
      hipsPosBuffer[i * 3 + 1] = pDelta.y;
      hipsPosBuffer[i * 3 + 2] = pDelta.z;
    }
  }

  srcMixer.stopAllAction();

  const tracks: THREE.KeyframeTrack[] = [];
  for (const role of matchedRoles) {
    const tb = tgtSnap.bones[role];
    const buf = quatBuffers.get(role);
    if (!tb?.name || !buf) continue;
    tracks.push(new THREE.QuaternionKeyframeTrack(`${tb.name}.quaternion`, times, buf));
  }
  if (hasHips && hipsPosBuffer && tgtSnap.bones.hips?.name) {
    tracks.push(
      new THREE.VectorKeyframeTrack(`${tgtSnap.bones.hips.name}.position`, times, hipsPosBuffer)
    );
  }

  return new THREE.AnimationClip(`retarget_${sourceClip.name || 'clip'}`, duration, tracks);
}

/**
 * Synthesizes a smooth, anatomically grounded full-body humanoid walk or run AnimationClip
 * directly in the target skeleton's measured bone frames (works across Mixamo, UE4, Sketchfab,
 * Unity & Blender rigs). Provides double-knee-action gait, ankle/toe roll-through, pelvic sway,
 * spine counter-rotation, relaxed pendulum arm swing, and head stabilization.
 */
export function synthesizeHumanoidLocomotionClip(
  root: THREE.Object3D,
  mode: 'walk' | 'run' = 'walk',
  opts?: { armTuckRad?: number }
): THREE.AnimationClip | null {
  root.updateMatrixWorld(true);
  const bones = detectRetargetBones(root);
  if (!bones.hips || !bones.leftLeg || !bones.rightLeg || !bones.leftShin || !bones.rightShin) {
    return null;
  }
  const basis = measureCharacterBasis(root, bones);

  const isRun = mode === 'run';
  const duration = isRun ? 0.68 : 1.0;
  const steps = 32;
  const times = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    times[i] = (i / steps) * duration;
  }

  // Measure rest-pose arm outward flare so wide A/T-pose rigs tuck naturally beside the torso
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const measureFlare = (upper?: THREE.Object3D, lower?: THREE.Object3D): number => {
    if (!upper || !lower) return 0;
    upper.getWorldPosition(pA);
    lower.getWorldPosition(pB);
    pB.sub(pA);
    if (pB.lengthSq() < 1e-4) return 0;
    const out = Math.abs(pB.dot(basis.left));
    const down = Math.max(0.01, -pB.dot(basis.up));
    const flare = Math.atan2(out, down);
    return Math.max(0, flare - 0.14);
  };
  const baseTuck = opts?.armTuckRad ?? 0.08;
  const leftArmTuck = Math.min(0.65, Math.max(baseTuck, measureFlare(bones.leftArm, bones.leftForearm) * 0.85));
  const rightArmTuck = Math.min(0.65, Math.max(baseTuck, measureFlare(bones.rightArm, bones.rightForearm) * 0.85));

  interface LocalAxisFrame {
    bone: THREE.Object3D;
    restQuat: THREE.Quaternion;
    localLeft: THREE.Vector3;
    localUp: THREE.Vector3;
    localForward: THREE.Vector3;
  }

  const frames = new Map<RetargetBoneRole, LocalAxisFrame>();
  const qW = new THREE.Quaternion();
  const qWInv = new THREE.Quaternion();
  (Object.keys(bones) as RetargetBoneRole[]).forEach((role) => {
    const b = bones[role];
    if (!b || !b.name) return;
    b.getWorldQuaternion(qW);
    qWInv.copy(qW).invert();
    frames.set(role, {
      bone: b,
      restQuat: b.quaternion.clone(),
      localLeft: basis.left.clone().applyQuaternion(qWInv).normalize(),
      localUp: basis.up.clone().applyQuaternion(qWInv).normalize(),
      localForward: basis.forward.clone().applyQuaternion(qWInv).normalize(),
    });
  });

  const tracks: THREE.KeyframeTrack[] = [];
  const qPitch = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const qRoll = new THREE.Quaternion();
  const qOut = new THREE.Quaternion();
  const qPrev = new THREE.Quaternion();

  const buildQuatTrack = (
    role: RetargetBoneRole,
    sampler: (phi: number) => [number, number, number]
  ) => {
    const f = frames.get(role);
    if (!f) return;
    const values = new Float32Array((steps + 1) * 4);
    for (let i = 0; i <= steps; i++) {
      const phi = (i === steps ? 0 : i / steps) * Math.PI * 2;
      const [pitch, yaw, roll] = sampler(phi);
      qOut.copy(f.restQuat);
      if (pitch !== 0) {
        qPitch.setFromAxisAngle(f.localLeft, pitch);
        qOut.multiply(qPitch);
      }
      if (yaw !== 0) {
        qYaw.setFromAxisAngle(f.localUp, yaw);
        qOut.multiply(qYaw);
      }
      if (roll !== 0) {
        qRoll.setFromAxisAngle(f.localForward, roll);
        qOut.multiply(qRoll);
      }
      qOut.normalize();
      if (i > 0 && qOut.dot(qPrev) < 0) {
        qOut.set(-qOut.x, -qOut.y, -qOut.z, -qOut.w);
      }
      qPrev.copy(qOut);
      values[i * 4 + 0] = qOut.x;
      values[i * 4 + 1] = qOut.y;
      values[i * 4 + 2] = qOut.z;
      values[i * 4 + 3] = qOut.w;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${f.bone.name}.quaternion`, times, values));
  };

  // Biomechanical gait helpers:
  // phi = 0: left foot heel-strike forward, right foot toe-off behind
  // phi = pi/2: left mid-stance, right passing swing
  // phi = pi: right heel-strike forward, left toe-off behind
  // phi = 3*pi/2: right mid-stance, left passing swing
  const bump = (angle: number, center: number, width: number): number => {
    let d = angle - center;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const t = d / width;
    return Math.exp(-t * t);
  };

  // Hips translation (vertical double-frequency gait bob + subtle lateral weight transfer)
  if (bones.hips.name) {
    const hipsRestPos = bones.hips.position.clone();
    const hipsParentUp = new THREE.Vector3(0, 1, 0);
    const hipsParentLeft = new THREE.Vector3(1, 0, 0);
    const hipsParentScale = new THREE.Vector3(1, 1, 1);
    if (bones.hips.parent) {
      bones.hips.parent.getWorldQuaternion(qW);
      qWInv.copy(qW).invert();
      hipsParentUp.copy(basis.up).applyQuaternion(qWInv).normalize();
      hipsParentLeft.copy(basis.left).applyQuaternion(qWInv).normalize();
      bones.hips.parent.getWorldScale(hipsParentScale);
    }
    const worldToHipsLocal = basis.height / Math.max(0.0001, hipsParentScale.y);
    const bobAmp = (isRun ? 0.036 : 0.017) * worldToHipsLocal;
    const swayAmp = (isRun ? 0.01 : 0.012) * worldToHipsLocal;
    const posValues = new Float32Array((steps + 1) * 3);
    const pTmp = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const phi = (i === steps ? 0 : i / steps) * Math.PI * 2;
      // Peaks at mid-stance (phi = pi/2, 3*pi/2), dips gently at heel-strike (phi = 0, pi)
      const verticalOffset = (-Math.cos(2 * phi) * 0.5 + 0.15) * bobAmp;
      // Shifts smoothly over the stance foot (+left during left mid-stance at phi=pi/2)
      const lateralOffset = Math.sin(phi) * swayAmp;
      pTmp
        .copy(hipsRestPos)
        .addScaledVector(hipsParentUp, verticalOffset)
        .addScaledVector(hipsParentLeft, lateralOffset);
      posValues[i * 3 + 0] = pTmp.x;
      posValues[i * 3 + 1] = pTmp.y;
      posValues[i * 3 + 2] = pTmp.z;
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${bones.hips.name}.position`, times, posValues));
  }

  // Pelvis rotation: subtle forward tilt, yaw into advancing leg, and natural hip drop over stance leg
  const hipYawAmp = isRun ? 0.13 : 0.085;
  const hipRollAmp = isRun ? 0.04 : 0.048;
  buildQuatTrack('hips', (phi) => [
    isRun ? 0.05 : 0.02,
    -Math.cos(phi) * hipYawAmp,
    Math.sin(phi) * hipRollAmp,
  ]);

  // Legs: asymmetric thigh swing + double-knee-action + ankle & toe roll-through
  const thighFwdAmp = isRun ? 0.56 : 0.34;
  const thighHarmonic = isRun ? 0.09 : 0.045;
  const kneeSwingAmp = isRun ? 1.18 : 0.74;
  const kneeStanceAmp = isRun ? 0.24 : 0.14;
  const hipAdduct = isRun ? 0.03 : 0.042;

  const sampleLeg = (p: number, sideSign: 1 | -1) => {
    // At p=0 (heel strike): thigh is forward (-pitch); at p=pi (toe-off): thigh is extended back (+pitch)
    const thighPitch = -(Math.cos(p) * thighFwdAmp + Math.sin(2 * p) * thighHarmonic + (isRun ? 0.06 : 0.02));
    // Double-knee-action: mild loading flex after heel-strike (p ~ 0.55) + deep swing clearance (p ~ 4.35)
    const kneePitch =
      0.03 +
      bump(p, 0.55, 0.58) * kneeStanceAmp +
      bump(p, 4.35, 0.92) * kneeSwingAmp;
    // Ankle: dorsiflex at heel strike (p ~ 0 -> -0.14), plantarflex at toe-off (p ~ 3.05 -> +0.28), clear toes in swing
    const anklePitch =
      -bump(p, 0.05, 0.65) * (isRun ? 0.18 : 0.14) +
      bump(p, 3.05, 0.68) * (isRun ? 0.36 : 0.25) -
      bump(p, 4.55, 0.78) * 0.1;
    // Toe push-off bend during terminal stance / toe-off
    const toePitch = -bump(p, 2.85, 0.62) * (isRun ? 0.34 : 0.22);
    return {
      thigh: [thighPitch, 0, -sideSign * hipAdduct] as [number, number, number],
      knee: [kneePitch, 0, 0] as [number, number, number],
      ankle: [anklePitch, 0, 0] as [number, number, number],
      toe: [toePitch, 0, 0] as [number, number, number],
    };
  };

  buildQuatTrack('leftLeg', (phi) => sampleLeg(phi, 1).thigh);
  buildQuatTrack('leftShin', (phi) => sampleLeg(phi, 1).knee);
  buildQuatTrack('leftFoot', (phi) => sampleLeg(phi, 1).ankle);
  buildQuatTrack('leftToe', (phi) => sampleLeg(phi, 1).toe);

  buildQuatTrack('rightLeg', (phi) => sampleLeg(phi + Math.PI, -1).thigh);
  buildQuatTrack('rightShin', (phi) => sampleLeg(phi + Math.PI, -1).knee);
  buildQuatTrack('rightFoot', (phi) => sampleLeg(phi + Math.PI, -1).ankle);
  buildQuatTrack('rightToe', (phi) => sampleLeg(phi + Math.PI, -1).toe);

  // Multi-segment spine counter-rotation & subtle forward momentum lean
  const spineRoles = (['spine', 'spine1', 'spine2'] as const).filter((r) => frames.has(r));
  const spineCount = Math.max(1, spineRoles.length);
  const totalSpineLean = isRun ? 0.14 : 0.048;
  const totalSpineYaw = isRun ? 0.18 : 0.115;
  const totalSpineRoll = isRun ? 0.045 : 0.042;
  spineRoles.forEach((role) => {
    const share = 1 / spineCount;
    buildQuatTrack(role, (phi) => [
      totalSpineLean * share + Math.cos(2 * phi) * (isRun ? 0.018 : 0.008) * share,
      Math.cos(phi) * totalSpineYaw * share,
      -Math.sin(phi) * totalSpineRoll * share,
    ]);
  });

  // Neck & head counter-stabilization so gaze glides smoothly forward
  buildQuatTrack('neck', (phi) => [
    -(isRun ? 0.04 : 0.018),
    -Math.cos(phi) * (isRun ? 0.045 : 0.03),
    0,
  ]);
  buildQuatTrack('head', (phi) => [
    -(isRun ? 0.05 : 0.02) - Math.cos(2 * phi) * 0.008,
    -Math.cos(phi) * (isRun ? 0.05 : 0.035),
    Math.sin(phi) * 0.012,
  ]);

  // Arms: counter-swing opposite the legs (left arm swings back at phi=0 when left leg strikes forward!)
  const armSwingAmp = isRun ? 0.56 : 0.27;
  const elbowBase = isRun ? -0.92 : -0.18;
  const elbowSwingAmp = isRun ? 0.34 : 0.16;

  buildQuatTrack('leftClavicle', (phi) => [0, Math.cos(phi) * (isRun ? 0.04 : 0.022), 0]);
  buildQuatTrack('rightClavicle', (phi) => [0, Math.cos(phi) * (isRun ? 0.04 : 0.022), 0]);

  buildQuatTrack('leftArm', (phi) => [
    Math.cos(phi) * armSwingAmp + (isRun ? -0.04 : 0.02),
    0,
    -leftArmTuck,
  ]);
  buildQuatTrack('rightArm', (phi) => [
    -Math.cos(phi) * armSwingAmp + (isRun ? -0.04 : 0.02),
    0,
    rightArmTuck,
  ]);

  // Forearms lag arm swing slightly so elbows bend gracefully on forward swing and straighten on backswing
  buildQuatTrack('leftForearm', (phi) => [
    elbowBase + Math.cos(phi - 0.38) * elbowSwingAmp,
    0,
    0,
  ]);
  buildQuatTrack('rightForearm', (phi) => [
    elbowBase - Math.cos(phi - 0.38) * elbowSwingAmp,
    0,
    0,
  ]);

  buildQuatTrack('leftHand', (phi) => [Math.cos(phi - 0.7) * 0.05, 0, -0.04]);
  buildQuatTrack('rightHand', (phi) => [-Math.cos(phi - 0.7) * 0.05, 0, 0.04]);

  return new THREE.AnimationClip(
    isRun ? 'Synthetic Humanoid Run' : 'Synthetic Humanoid Walk',
    duration,
    tracks
  );
}

function findAutoClip(
  clips: THREE.AnimationClip[],
  role: GlbClipRole
): THREE.AnimationClip | undefined {
  const specs: Record<GlbClipRole, { include: string[]; exclude?: string[] }> = {
    idle: {
      include: ['pack idle', 'rifle idle', 'idle', 'stand', 'breathe', 'rest'],
      exclude: ['aiming', 'crouch'],
    },
    aim: {
      include: ['pack idle aiming', 'idle_aiming', 'idle aiming', 'stationary', 'not moving', 'aim'],
      exclude: ['to down', 'aim_to_down', 'aimtodown', 'crouch'],
    },
    walk: {
      include: ['pack walk forward', 'walk_forward', 'rifle walk', 'walk'],
      exclude: ['to stop', 'walk_to_stop', 'crouch', 'left', 'right', 'back'],
    },
    walk_left: {
      include: ['pack walk left', 'walk_left', 'strafe left'],
      exclude: ['crouch'],
    },
    walk_right: {
      include: ['pack walk right', 'walk_right', 'strafe right'],
      exclude: ['crouch'],
    },
    walk_back: {
      include: ['pack run backward', 'run_backward', 'walk_backward', 'backward'],
      exclude: ['crouch', 'left', 'right'],
    },
    run: {
      include: ['pack sprint forward', 'sprint_forward', 'rifle run', 'run', 'sprint', 'jog'],
      exclude: ['start run', 'start_run', 'left', 'right', 'back'],
    },
    run_left: {
      include: ['pack sprint left', 'sprint_left', 'run_left'],
    },
    run_right: {
      include: ['pack sprint right', 'sprint_right', 'run_right'],
    },
    crouch_idle: {
      include: ['pack crouch idle', 'idle_crouching', 'crouch idle'],
      exclude: ['aim'],
    },
    crouch_aim: {
      include: ['pack crouch aim', 'idle_crouching_aiming', 'crouch aim'],
    },
    crouch_walk: {
      include: ['pack crouch walk', 'walk_crouching_forward', 'crouch walk'],
      exclude: ['left', 'right', 'back'],
    },
    jump: {
      include: ['pack jump loop', 'jump_loop', 'jump'],
    },
    death: {
      include: ['pack death', 'death_from_the_front', 'death'],
      exclude: ['crouching'],
    },
    fire: {
      include: ['firing rifle', 'fire', 'shoot', 'attack'],
      exclude: ['stationary', 'not moving', 'not_moving'],
    },
    start_run: { include: ['start run', 'start_run', 'startrun'] },
    walk_to_stop: { include: ['walk to stop', 'walk_to_stop', 'walktostop'] },
    aim_to_down: { include: ['aim to down', 'aim_to_down', 'aimtodown', 'holster'] },
    talk: { include: ['talk', 'speak', 'wave', 'greet', 'gesture'] },
    idle_2: { include: ['rifle idle 2', 'rifle idle (2)', 'idle_2', 'idle2', 'fidget 1', 'fidget_1'] },
    idle_3: { include: ['rifle idle 3', 'rifle idle (3)', 'idle_3', 'idle3', 'fidget 2', 'fidget_2'] },
  };
  const spec = specs[role];
  for (const kw of spec.include) {
    const match = clips.find((c) => {
      const lower = c.name.toLowerCase();
      if (!lower.includes(kw)) return false;
      if (spec.exclude && spec.exclude.some((ex) => lower.includes(ex))) return false;
      return true;
    });
    if (match) return match;
  }
  return undefined;
}

function createBlobShadow(tex: THREE.CanvasTexture, radius = 0.52): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

function applyPlayerBicepArmorBand(
  cloned: THREE.Object3D,
  bones: DetectedHumanoidBones,
  retargetBones: RetargetBoneMap,
  bandColorHex: number,
  extraDisposables: THREE.BufferGeometry[]
): void {
  const collectArmChain = (upper?: THREE.Object3D, lower?: THREE.Object3D): Set<THREE.Object3D> => {
    const set = new Set<THREE.Object3D>();
    if (!upper) return set;
    set.add(upper);
    upper.traverse((child) => {
      if (child === upper || child === lower) return;
      if (lower && (lower === child || lower.getObjectById(child.id))) return;
      const key = cleanBoneName(child.name);
      if (key.includes('upperarm') || key.includes('twist')) {
        // Only keep twist/upperarm helpers above the elbow
        let cur: THREE.Object3D | null = child;
        let underLower = false;
        while (cur && cur !== upper) {
          if (cur === lower) {
            underLower = true;
            break;
          }
          cur = cur.parent;
        }
        if (!underLower) set.add(child);
      }
    });
    return set;
  };

  const leftArmBone = retargetBones.leftArm ?? bones.leftArm;
  const leftElbowBone = retargetBones.leftForearm ?? bones.leftForearm;
  const rightArmBone = retargetBones.rightArm ?? bones.rightArm;
  const rightElbowBone = retargetBones.rightForearm ?? bones.rightForearm;
  const leftArmSet = collectArmChain(leftArmBone, leftElbowBone);
  const rightArmSet = collectArmChain(rightArmBone, rightElbowBone);
  if (
    (!leftArmBone || !leftElbowBone || leftArmSet.size === 0) &&
    (!rightArmBone || !rightElbowBone || rightArmSet.size === 0)
  ) {
    return;
  }

  const mInvTmp = new THREE.Matrix4();
  const bindPosOf = (
    skel: THREE.Skeleton,
    boneIdx: number,
    bindMatrixInv: THREE.Matrix4
  ): THREE.Vector3 | null => {
    if (boneIdx < 0 || boneIdx >= skel.boneInverses.length) return null;
    mInvTmp.copy(skel.boneInverses[boneIdx]).invert();
    const p = new THREE.Vector3().setFromMatrixPosition(mInvTmp);
    return p.applyMatrix4(bindMatrixInv);
  };

  const bandColor = new THREE.Color(bandColorHex);

  cloned.traverse((obj) => {
    const sk = obj as THREE.SkinnedMesh;
    if (!sk.isSkinnedMesh || !sk.geometry || !sk.skeleton) return;
    const posAttr = sk.geometry.getAttribute('position');
    const skinIdxAttr = sk.geometry.getAttribute('skinIndex');
    const skinWtAttr = sk.geometry.getAttribute('skinWeight');
    if (!posAttr || !skinIdxAttr || !skinWtAttr) return;

    const skBones = sk.skeleton.bones;
    const leftJointIndices = new Set<number>();
    const rightJointIndices = new Set<number>();
    let leftUpperIdx = -1;
    let leftElbowIdx = -1;
    let rightUpperIdx = -1;
    let rightElbowIdx = -1;

    for (let i = 0; i < skBones.length; i++) {
      const b = skBones[i];
      if (leftArmSet.has(b)) leftJointIndices.add(i);
      if (rightArmSet.has(b)) rightJointIndices.add(i);
      if (b === leftArmBone) leftUpperIdx = i;
      if (b === leftElbowBone) leftElbowIdx = i;
      if (b === rightArmBone) rightUpperIdx = i;
      if (b === rightElbowBone) rightElbowIdx = i;
    }

    const pShL = bindPosOf(sk.skeleton, leftUpperIdx, sk.bindMatrixInverse);
    const pElL = bindPosOf(sk.skeleton, leftElbowIdx, sk.bindMatrixInverse);
    const pShR = bindPosOf(sk.skeleton, rightUpperIdx, sk.bindMatrixInverse);
    const pElR = bindPosOf(sk.skeleton, rightElbowIdx, sk.bindMatrixInverse);

    const hasLeft = Boolean(pShL && pElL && leftJointIndices.size > 0);
    const hasRight = Boolean(pShR && pElR && rightJointIndices.size > 0);
    if (!hasLeft && !hasRight) return;

    const axisL = hasLeft ? pElL!.clone().sub(pShL!) : new THREE.Vector3();
    const lenSqL = hasLeft ? axisL.lengthSq() : 0;
    const axisR = hasRight ? pElR!.clone().sub(pShR!) : new THREE.Vector3();
    const lenSqR = hasRight ? axisR.lengthSq() : 0;
    if (lenSqL <= 1e-6 && lenSqR <= 1e-6) return;

    const count = posAttr.count;
    const bicepData = new Float32Array(count * 2);
    const vPos = new THREE.Vector3();
    let hasBicepVerts = false;

    for (let i = 0; i < count; i++) {
      const i0 = skinIdxAttr.getX(i);
      const i1 = skinIdxAttr.getY(i);
      const i2 = skinIdxAttr.getZ(i);
      const i3 = skinIdxAttr.getW(i);
      const w0 = skinWtAttr.getX(i);
      const w1 = skinWtAttr.getY(i);
      const w2 = skinWtAttr.getZ(i);
      const w3 = skinWtAttr.getW(i);

      let wL = 0;
      let wR = 0;
      if (leftJointIndices.has(i0)) wL += w0;
      if (leftJointIndices.has(i1)) wL += w1;
      if (leftJointIndices.has(i2)) wL += w2;
      if (leftJointIndices.has(i3)) wL += w3;

      if (rightJointIndices.has(i0)) wR += w0;
      if (rightJointIndices.has(i1)) wR += w1;
      if (rightJointIndices.has(i2)) wR += w2;
      if (rightJointIndices.has(i3)) wR += w3;

      if (hasLeft && lenSqL > 1e-6 && wL >= 0.35 && wL >= wR) {
        vPos.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        const t = vPos.sub(pShL!).dot(axisL) / lenSqL;
        bicepData[i * 2] = wL;
        bicepData[i * 2 + 1] = t;
        if (wL > 0.5 && t > 0.25 && t < 0.75) hasBicepVerts = true;
      } else if (hasRight && lenSqR > 1e-6 && wR >= 0.35) {
        vPos.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        const t = vPos.sub(pShR!).dot(axisR) / lenSqR;
        bicepData[i * 2] = wR;
        bicepData[i * 2 + 1] = t;
        if (wR > 0.5 && t > 0.25 && t < 0.75) hasBicepVerts = true;
      }
    }

    if (!hasBicepVerts) return;

    const clonedGeo = sk.geometry.clone();
    clonedGeo.setAttribute('aBicepData', new THREE.BufferAttribute(bicepData, 2));
    sk.geometry = clonedGeo;
    extraDisposables.push(clonedGeo);

    const mats = Array.isArray(sk.material) ? sk.material : [sk.material];
    mats.forEach((mat) => {
      if (!mat) return;
      mat.customProgramCacheKey = () => 'glb_player_bicep_band_v1';
      mat.onBeforeCompile = (shader) => {
        if (
          !shader.vertexShader.includes('#include <begin_vertex>') ||
          !shader.fragmentShader.includes('#include <map_fragment>')
        ) {
          return;
        }
        shader.uniforms.uBicepBandColor = { value: bandColor };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 aBicepData;\nvarying vec2 vBicepData;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBicepData = aBicepData;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vBicepData;\nuniform vec3 uBicepBandColor;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
{
  float _bW = smoothstep(0.50, 0.75, vBicepData.x);
  float _bT = smoothstep(0.41, 0.435, vBicepData.y) * (1.0 - smoothstep(0.585, 0.61, vBicepData.y));
  float _bLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float _bPlate = smoothstep(0.14, 0.28, _bLum);
  float _bMask = clamp(_bW * _bT * _bPlate, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uBicepBandColor * clamp(diffuseColor.rgb * 1.18, vec3(0.52), vec3(1.18)), _bMask * 0.94);
}`
          );
      };
      mat.needsUpdate = true;
    });
  });
}

/**
 * Instantiates a cloned, height-normalized, grounded rigged GLB character
 * with both embedded AnimationMixer crossfading AND procedural bone fallback.
 */
export async function createGlbCharacterRigInstance(
  assetId: string,
  slotCfg: GlbSlotAssignment,
  blobShadowTex: THREE.CanvasTexture,
  targetBaseHeight = 1.78,
  opts?: { slot?: GlbCharacterSlot; forceReload?: boolean; bicepBandColor?: number }
): Promise<GlbCharacterInstance | null> {
  const gltf = await loadCachedGltf(assetId, opts);
  if (!gltf) {
    if (opts?.slot === 'gonk_droid' || opts?.slot === 'mouse_droid') {
      const group = new THREE.Group();
      const innerRoot = new THREE.Group();
      const droidMeshGroup = new THREE.Group();
      const shellMat = new THREE.MeshPhongMaterial({ color: 0xc2cad2, specular: 0x8d96a2, shininess: 50 });
      const trimMat = new THREE.MeshPhongMaterial({ color: 0x475569, specular: 0x94a3b8, shininess: 40 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

      if (opts.slot === 'gonk_droid') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.52, 0.54), shellMat);
        body.position.y = 0.68;
        body.castShadow = true;
        droidMeshGroup.add(body);
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.09, 0.59), trimMat);
        collar.position.y = 0.96;
        droidMeshGroup.add(collar);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.48), shellMat);
        top.position.y = 1.16;
        top.castShadow = true;
        droidMeshGroup.add(top);
        for (const sx of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.14), trimMat);
          leg.position.set(sx * 0.22, 0.3, 0);
          leg.castShadow = true;
          droidMeshGroup.add(leg);
        }
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.44), trimMat);
        body.position.y = 0.11;
        body.castShadow = true;
        droidMeshGroup.add(body);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.022, 0.4), stripeMat);
        stripe.position.y = 0.13;
        droidMeshGroup.add(stripe);
      }

      innerRoot.add(droidMeshGroup);
      group.add(innerRoot);
      const blobShadowRadius = THREE.MathUtils.clamp(targetBaseHeight * 0.3, 0.24, 0.56);
      const blobShadow = createBlobShadow(blobShadowTex, blobShadowRadius);
      group.add(blobShadow);

      const muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, targetBaseHeight * 0.5, 0.4);
      group.add(muzzlePoint);

      const dummyBone = new THREE.Object3D();
      const bones = { hips: dummyBone, spine: dummyBone, head: dummyBone, leftLeg: dummyBone, rightLeg: dummyBone, leftArm: dummyBone, rightArm: dummyBone };

      return {
        group,
        innerRoot,
        muzzlePoint,
        blobShadow,
        mixer: null,
        actions: {},
        activeRole: null,
        bones,
        restRotations: new Map(),
        hasEmbeddedAnimations: false,
        loadedFromIndexedDb: false,
        attachWeaponToHand: () => false,
        updateAnimation: () => {},
        applySlotTransform: () => {},
        applyClipMap: () => {},
        dispose: () => { group.clear(); }
      };
    }
    return null;
  }

  const group = new THREE.Group();
  const innerRoot = new THREE.Group();
  const cloned = cloneSkinnedObject(gltf.scene);
  normalizeGlbMaterials(cloned);
  // Disable SkinnedMesh frustum culling on rigged characters so models with high inverseBindMatrix
  // scale factors (e.g. Sketchfab 40x IBM exports like Jyn Erso) never pop out up close.
  cloned.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      obj.frustumCulled = false;
    }
  });
  innerRoot.add(cloned);
  group.add(innerRoot);

  // If a protocol droid GLB (such as star_wars_-_c3po.glb) arrives unrigged with no bones/clips,
  // build an articulated 13-bone SkinnedMesh hierarchy directly over its meshes for movie-accurate motion.
  let hasEmbeddedBones = false;
  cloned.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh || (obj as THREE.Bone).isBone) {
      hasEmbeddedBones = true;
    }
  });
  const proceduralC3po: C3poRigHandle | null =
    opts?.slot === 'npc_droid' && !hasEmbeddedBones && gltf.animations.length === 0
      ? buildProceduralC3poRig(cloned)
      : null;

  // Measure unscaled bounds to normalize feet to y = 0 and scale to targetBaseHeight
  const rigSlot = opts?.slot;
  const isBanthaSlot = rigSlot === 'bantha';
  const isAtStSlot = rigSlot === 'at_st';
  const isNonHumanoidRig = isBanthaSlot || isAtStSlot;

  cloned.updateMatrixWorld(true);
  const rawBox = new THREE.Box3();
  if (isAtStSlot) {
    // Sketchfab AT-ST armature uses a -90 deg X root rotation & 100x scale so raw unskinned
    // buffer bounds swap Y/Z; sample actual skinned vertex positions in world space instead.
    const vTmp = new THREE.Vector3();
    cloned.traverse((obj) => {
      const sk = obj as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && sk.geometry?.attributes?.position) {
        sk.skeleton?.update();
        const pos = sk.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 1800));
        for (let i = 0; i < pos.count; i += step) {
          vTmp.fromBufferAttribute(pos, i);
          if (typeof sk.applyBoneTransform === 'function') {
            sk.applyBoneTransform(i, vTmp);
          }
          vTmp.applyMatrix4(sk.matrixWorld);
          rawBox.expandByPoint(vTmp);
        }
      }
    });
  }
  if (rawBox.isEmpty()) {
    rawBox.setFromObject(cloned);
  }
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  let normScale = 1;
  let footShiftY = 0;
  let centerShiftX = 0;
  let centerShiftZ = 0;

  if (!rawBox.isEmpty()) {
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);
    if (rawSize.y > 0.05) {
      normScale = targetBaseHeight / rawSize.y;
    }
    footShiftY = -rawBox.min.y * normScale;
    centerShiftX = -rawCenter.x * normScale;
    centerShiftZ = -rawCenter.z * normScale;
  }

  const blobShadowRadius = isBanthaSlot
    ? 1.0
    : isAtStSlot
    ? 3.2
    : THREE.MathUtils.clamp(targetBaseHeight * 0.3, 0.24, 0.56);
  const blobShadow = createBlobShadow(blobShadowTex, blobShadowRadius);
  group.add(blobShadow);

  const defaultMuzzlePoint = new THREE.Object3D();
  defaultMuzzlePoint.position.set(0.28, targetBaseHeight * 0.72, 0.55);
  group.add(defaultMuzzlePoint);
  let activeMuzzlePoint: THREE.Object3D = defaultMuzzlePoint;

  // Hand socket container attached to rightHand bone when present
  let handSocket: THREE.Group | null = null;
  let attachedWeapon: GlbBlasterInstance | null = null;

  const bones = autoDetectHumanoidBones(cloned);
  const restRotations = new Map<THREE.Object3D, THREE.Euler>();

  // Build exporter-agnostic anatomical bone frames (supports UE4, Mixamo, Unity, Blender & Sketchfab rigs)
  interface BoneFrame {
    bone: THREE.Object3D;
    restQuat: THREE.Quaternion;
    restPos: THREE.Vector3;
    localLeft: THREE.Vector3;
    localUp: THREE.Vector3;
    localForward: THREE.Vector3;
  }

  cloned.updateMatrixWorld(true);
  const tmpP1 = new THREE.Vector3();
  const tmpP2 = new THREE.Vector3();
  const charUp = new THREE.Vector3(0, 1, 0);
  const charLeft = new THREE.Vector3(1, 0, 0);

  if (bones.leftLeg && bones.rightLeg) {
    bones.leftLeg.getWorldPosition(tmpP1);
    bones.rightLeg.getWorldPosition(tmpP2);
    tmpP1.sub(tmpP2);
    tmpP1.y = 0;
    if (tmpP1.lengthSq() > 1e-4) charLeft.copy(tmpP1).normalize();
  } else if (bones.leftArm && bones.rightArm) {
    bones.leftArm.getWorldPosition(tmpP1);
    bones.rightArm.getWorldPosition(tmpP2);
    tmpP1.sub(tmpP2);
    tmpP1.y = 0;
    if (tmpP1.lengthSq() > 1e-4) charLeft.copy(tmpP1).normalize();
  }
  const charForward = new THREE.Vector3().crossVectors(charLeft, charUp).normalize();
  charLeft.crossVectors(charUp, charForward).normalize();

  const boneFrames = new Map<THREE.Object3D, BoneFrame>();
  const qWorldRest = new THREE.Quaternion();
  const qWorldInv = new THREE.Quaternion();
  (Object.values(bones) as Array<THREE.Object3D | undefined>).forEach((b) => {
    if (!b || boneFrames.has(b)) return;
    restRotations.set(b, b.rotation.clone());
    b.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    boneFrames.set(b, {
      bone: b,
      restQuat: b.quaternion.clone(),
      restPos: b.position.clone(),
      localLeft: charLeft.clone().applyQuaternion(qWorldInv).normalize(),
      localUp: charUp.clone().applyQuaternion(qWorldInv).normalize(),
      localForward: charForward.clone().applyQuaternion(qWorldInv).normalize(),
    });
  });

  // Compute hips vertical-bob vector in hips' parent local space (scaled by unscaled height)
  const hipsParentUpLocal = new THREE.Vector3(0, 1, 0);
  let rawModelHeight = rawBox.isEmpty() ? 1.78 : Math.max(0.1, rawSize.y);
  if (bones.hips && bones.hips.parent) {
    bones.hips.parent.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    hipsParentUpLocal.copy(charUp).applyQuaternion(qWorldInv).normalize();
  }
  const hipsBobScale = rawModelHeight * 0.024;

  // Measure arm outward flare from vertical so T-pose/A-pose rigs relax cleanly without thigh clipping
  const measureArmRelax = (upper?: THREE.Object3D, lower?: THREE.Object3D): number => {
    if (!upper || !lower) return 0;
    upper.getWorldPosition(tmpP1);
    lower.getWorldPosition(tmpP2);
    tmpP2.sub(tmpP1);
    if (tmpP2.lengthSq() < 1e-4) return 0;
    const out = Math.abs(tmpP2.dot(charLeft));
    const down = Math.max(0.01, -tmpP2.dot(charUp));
    const flare = Math.atan2(out, down);
    return flare > 0.28 ? Math.min(flare - 0.26, 0.85) : 0;
  };
  const leftArmRelax = measureArmRelax(bones.leftArm, bones.leftForearm);
  const rightArmRelax = measureArmRelax(bones.rightArm, bones.rightForearm);

  // Measure any rest-pose elbow forward pre-bend (common on UE4 Mannequin rigs) so we don't over-bend
  const detectElbowPreBend = (forearm?: THREE.Object3D): boolean => {
    if (!forearm || forearm.children.length === 0) return false;
    const hand = forearm.children.find((c) => /hand|wrist/i.test(c.name)) || forearm.children[0];
    forearm.getWorldPosition(tmpP1);
    hand.getWorldPosition(tmpP2);
    tmpP2.sub(tmpP1);
    if (tmpP2.lengthSq() < 1e-4) return false;
    tmpP2.normalize();
    return tmpP2.dot(charForward) > 0.25;
  };
  const leftHasPreBend = detectElbowPreBend(bones.leftForearm);
  const rightHasPreBend = detectElbowPreBend(bones.rightForearm);

  // Capture immutable rest-pose skeleton snapshot (at scale=1, pos=0) for cross-rig FBX retargeting
  const retargetBones = detectRetargetBones(cloned);
  const retargetBasis = measureCharacterBasis(cloned, retargetBones);
  const extraDisposables: THREE.BufferGeometry[] = [];
  if (
    opts?.bicepBandColor !== undefined &&
    (assetId === DEFAULT_STORMTROOPER_GLB_ASSET_ID || retargetBones.hips?.name === 'pelvis_01')
  ) {
    applyPlayerBicepArmorBand(cloned, bones, retargetBones, opts.bicepBandColor, extraDisposables);
  }
  // Ensure spine1 / spine2 also have boneFrames for smooth aim twist blending on Rifle Idle
  ([retargetBones.spine, retargetBones.spine1, retargetBones.spine2] as Array<THREE.Object3D | undefined>).forEach((b) => {
    if (!b || boneFrames.has(b)) return;
    b.getWorldQuaternion(qWorldRest);
    qWorldInv.copy(qWorldRest).invert();
    boneFrames.set(b, {
      bone: b,
      restQuat: b.quaternion.clone(),
      restPos: b.position.clone(),
      localLeft: charLeft.clone().applyQuaternion(qWorldInv).normalize(),
      localUp: charUp.clone().applyQuaternion(qWorldInv).normalize(),
      localForward: charForward.clone().applyQuaternion(qWorldInv).normalize(),
    });
  });

  const restLocalQuat = new Map<THREE.Object3D, THREE.Quaternion>();
  const restLocalPos = new Map<THREE.Object3D, THREE.Vector3>();
  const restWorldQuat = new Map<THREE.Object3D, THREE.Quaternion>();
  const rootRestWorldQuat = new THREE.Quaternion();
  cloned.getWorldQuaternion(rootRestWorldQuat);
  cloned.traverse((obj) => {
    restLocalQuat.set(obj, obj.quaternion.clone());
    restLocalPos.set(obj, obj.position.clone());
    const wq = new THREE.Quaternion();
    obj.getWorldQuaternion(wq);
    restWorldQuat.set(obj, wq);
  });
  const hipsParentWorldScaleVec = new THREE.Vector3(1, 1, 1);
  if (retargetBones.hips?.parent) {
    retargetBones.hips.parent.getWorldScale(hipsParentWorldScaleVec);
  }
  const retargetSnapshot: TargetRetargetSnapshot = {
    bones: retargetBones,
    basis: retargetBasis,
    restLocalQuat,
    restLocalPos,
    restWorldQuat,
    rootRestWorldQuat,
    hipsParentWorldScaleY: Math.max(0.0001, hipsParentWorldScaleVec.y),
    hipsParentUpLocal: hipsParentUpLocal.clone(),
  };

  // Scratch objects reused every frame to avoid GC allocations
  const _qPitch = new THREE.Quaternion();
  const _qYaw = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();
  const _qTargetPose = new THREE.Quaternion();
  const _qUpperMix = new THREE.Quaternion();

  // Collect upper-body bones (spine upward: spine, neck, head, clavicles, arms, hands, fingers)
  // so aiming/firing clips layer cleanly over walk/run/strafe legs without overriding pelvis/hips stride.
  const upperBoneSet = new Set<THREE.Object3D>();
  const upperSpineRoot =
    retargetBones.spine ?? retargetBones.spine1 ?? retargetBones.spine2 ?? bones.spine;
  if (upperSpineRoot) {
    upperSpineRoot.traverse((obj) => {
      if (!/ik/i.test(cleanBoneName(obj.name))) {
        upperBoneSet.add(obj);
      }
    });
  }
  cloned.traverse((obj) => {
    if (!obj.name) return;
    const key = cleanBoneName(obj.name);
    if (
      /spine|waist|chest|neck|head|clavicle|shoulder|upperarm|lowerarm|forearm|hand|wrist|thumb|index|middle|mid|ring|pinky|little|finger/.test(
        key
      ) &&
      !/pelvis|hips|root|thigh|calf|shin|leg|foot|toe|ball|ik/.test(key)
    ) {
      upperBoneSet.add(obj);
    }
  });
  const upperBones = Array.from(upperBoneSet);
  const upperBoneNames = new Set(upperBones.map((b) => b.name).filter(Boolean));
  const upperBoneQuatSnapshots = upperBones.map(() => new THREE.Quaternion());

  const clips = (gltf.animations ?? []).filter((c) => c.duration > 0.01 && c.tracks.length > 0);
  let mixer: THREE.AnimationMixer | null = clips.length > 0 ? new THREE.AnimationMixer(cloned) : null;
  let upperMixer: THREE.AnimationMixer | null = null;
  let actions: Partial<Record<GlbClipRole, THREE.AnimationAction>> = {};
  let idleClipBoneNames = new Set<string>();
  let upperAimAct: THREE.AnimationAction | null = null;
  let upperFireAct: THREE.AnimationAction | null = null;
  let upperCrouchAimAct: THREE.AnimationAction | null = null;
  let activeUpperAct: THREE.AnimationAction | null = null;
  let activeRole: GlbClipRole | null = null;
  let oneShotRole: GlbClipRole | null = null;
  let clipMapReqSeq = 0;
  let stridePhase = 0;
  let moveBlend = 0;
  let sprintBlend = 0;
  let aimBlend = 0;
  let combatUpperBlend = 0;
  let talkBlend = 0;

  // Auto-correct subtle rest-pose heading skew (e.g. Jyn Erso's -7.5 deg Sketchfab root rotation)
  // when the slot doesn't specify a custom yawOffsetDeg, so NPCs always face straight down their path.
  const measuredHeadingSkewRad = Math.atan2(charForward.x, charForward.z);
  const autoHeadingCorrectionRad =
    !isNonHumanoidRig &&
    Math.abs(measuredHeadingSkewRad) > THREE.MathUtils.degToRad(2.0) &&
    Math.abs(measuredHeadingSkewRad) < THREE.MathUtils.degToRad(25.0)
      ? -measuredHeadingSkewRad
      : 0;

  function applySlotTransform(cfg: GlbSlotAssignment) {
    const s = normScale * Math.max(0.1, cfg.scale || 1);
    cloned.scale.setScalar(s);
    cloned.position.set(
      centerShiftX * (cfg.scale || 1),
      footShiftY * (cfg.scale || 1) + (cfg.yOffset || 0),
      centerShiftZ * (cfg.scale || 1)
    );
    const customYawRad = THREE.MathUtils.degToRad(cfg.yawOffsetDeg || 0);
    innerRoot.rotation.y =
      Math.abs(cfg.yawOffsetDeg || 0) > 0.01 ? customYawRad : autoHeadingCorrectionRad;
    const shadowScale = Math.max(0.5, cfg.scale || 1);
    if (isBanthaSlot) {
      blobShadow.scale.set(1.55 * shadowScale, 1, 2.75 * shadowScale);
    } else {
      blobShadow.scale.setScalar(shadowScale);
    }
    defaultMuzzlePoint.position.set(
      0.26 * (cfg.scale || 1),
      targetBaseHeight * 0.72 * (cfg.scale || 1) + (cfg.yOffset || 0),
      0.56 * (cfg.scale || 1)
    );
  }

  function attachWeaponToHand(weapon: GlbBlasterInstance | null): boolean {
    if (handSocket && attachedWeapon) {
      handSocket.remove(attachedWeapon.group);
    }
    attachedWeapon = weapon;
    if (!weapon) {
      activeMuzzlePoint = defaultMuzzlePoint;
      return false;
    }
    if (bones.rightHand) {
      if (!handSocket) {
        handSocket = new THREE.Group();
        handSocket.name = 'glb_right_hand_weapon_socket';

        const rHand = bones.rightHand;
        const findChildBone = (rx: RegExp): THREE.Object3D | undefined => {
          let hit: THREE.Object3D | undefined;
          rHand.traverse((c) => {
            if (!hit && c !== rHand && rx.test(cleanBoneName(c.name))) hit = c;
          });
          return hit;
        };
        const idxBone = findChildBone(/index0?1|index1|index|rfore|lfore/);
        const midBone = retargetBones.rightMiddle ?? findChildBone(/middle0?1|middle1|middle|rmid|lmid/);
        const pnkBone = findChildBone(/pinky0?1|pinky1|pinky|little/);

        // Reconstruct rest-pose world positions cleanly (independent of live animation state)
        const getRestWorldPos = (obj: THREE.Object3D): THREE.Vector3 => {
          const chain: THREE.Object3D[] = [];
          let cur: THREE.Object3D | null = obj;
          while (cur && cur !== cloned) {
            chain.unshift(cur);
            cur = cur.parent;
          }
          const pos = new THREE.Vector3();
          let wQuat = rootRestWorldQuat.clone();
          for (const node of chain) {
            const lp = restLocalPos.get(node) ?? node.position;
            pos.add(lp.clone().applyQuaternion(wQuat));
            wQuat = restWorldQuat.get(node) ?? wQuat;
          }
          return pos;
        };

        const qHandRestWorld = restWorldQuat.get(rHand) ?? new THREE.Quaternion();
        if (idxBone && midBone && pnkBone) {
          // Anatomical palm-grip basis: scope +Y points pinky->index, barrel +Z aims across palm toward supporting left hand
          const pH = getRestWorldPos(rHand);
          const pMid = getRestWorldPos(midBone);
          const pIdx = getRestWorldPos(idxBone);
          const pPnk = getRestWorldPos(pnkBone);
          const reach = pMid.clone().sub(pH).normalize();
          const upGrip = pIdx.clone().sub(pPnk).normalize();
          const side = new THREE.Vector3().crossVectors(upGrip, reach).normalize();
          const fwd = reach.clone().addScaledVector(upGrip, -0.26).addScaledVector(side, -0.04).normalize();
          const right = new THREE.Vector3().crossVectors(upGrip, fwd).normalize();
          const upOrtho = new THREE.Vector3().crossVectors(fwd, right).normalize();
          const mSock = new THREE.Matrix4().makeBasis(right, upOrtho, fwd);
          const qSockWorld = new THREE.Quaternion().setFromRotationMatrix(mSock);
          handSocket.quaternion.copy(qHandRestWorld).invert().multiply(qSockWorld);
          const midLocal = restLocalPos.get(midBone) ?? midBone.position;
          handSocket.position.copy(midLocal).multiplyScalar(0.48).add(new THREE.Vector3(0.004, -0.015, 0.005));
        } else {
          // Fallback orientation for hand rigs without finger knuckles
          const mChar = new THREE.Matrix4().makeBasis(charLeft, charUp, charForward);
          const qChar = new THREE.Quaternion().setFromRotationMatrix(mChar);
          const qAimPreTilt = new THREE.Quaternion().setFromAxisAngle(charLeft, 1.36);
          const qTargetWorld = qAimPreTilt.multiply(qChar);
          handSocket.quaternion.copy(qHandRestWorld).invert().multiply(qTargetWorld);
        }

        // Compensate for character normalization scale so the blaster keeps real-world ~0.48m carbine scale
        const invScale = 1 / Math.max(0.001, normScale);
        handSocket.scale.setScalar(invScale);
        rHand.add(handSocket);
      }
      handSocket.add(weapon.group);
      weapon.group.position.set(0, 0, 0);
      weapon.group.rotation.set(0, 0, 0);
      activeMuzzlePoint = weapon.muzzlePoint;
      return true;
    }
    // Fallback if rig has no rightHand bone: mount near right hip/chest height
    innerRoot.add(weapon.group);
    weapon.group.position.set(-0.28, targetBaseHeight * 0.72, 0.36);
    weapon.group.rotation.set(0, 0, 0);
    activeMuzzlePoint = weapon.muzzlePoint;
    return false;
  }

  const ONE_SHOT_ROLES = new Set<GlbClipRole>(['start_run', 'walk_to_stop', 'aim_to_down', 'death']);
  let idleStillTime = 0;
  let idleClipPlayingOnce = false;
  let idleWaitStartElapsed = -1;

  function applyClipMap(clipMap: Partial<Record<GlbClipRole, string>>) {
    const seq = ++clipMapReqSeq;
    const roles: GlbClipRole[] = [
      'idle',
      'aim',
      'walk',
      'walk_left',
      'walk_right',
      'walk_back',
      'run',
      'run_left',
      'run_right',
      'crouch_idle',
      'crouch_aim',
      'crouch_walk',
      'jump',
      'death',
      'fire',
      'start_run',
      'walk_to_stop',
      'aim_to_down',
      'talk',
    ];

    const buildUpperBodyClip = (clip: THREE.AnimationClip | undefined, tag: string): THREE.AnimationClip | null => {
      if (!clip || upperBoneNames.size === 0) return null;
      const upperTracks: THREE.KeyframeTrack[] = [];
      for (const track of clip.tracks) {
        if (!track.name.endsWith('.quaternion')) continue;
        const parsedNode = THREE.PropertyBinding.parseTrackName(track.name).nodeName;
        const rawNode = track.name.slice(0, track.name.lastIndexOf('.'));
        if (upperBoneNames.has(parsedNode) || upperBoneNames.has(rawNode)) {
          upperTracks.push(track.clone());
        }
      }
      if (upperTracks.length === 0) return null;
      return new THREE.AnimationClip(`${clip.name || 'clip'}__upper_${tag}`, clip.duration, upperTracks);
    };

    const commitResolvedClips = (resolvedMap: Partial<Record<GlbClipRole, THREE.AnimationClip>>) => {
      if (seq !== clipMapReqSeq) return;
      upperMixer?.stopAllAction();
      upperAimAct = null;
      upperFireAct = null;
      upperCrouchAimAct = null;
      activeUpperAct = null;
      combatUpperBlend = 0;

      const roleEntries = Object.entries(resolvedMap) as Array<[GlbClipRole, THREE.AnimationClip]>;
      if (roleEntries.length === 0) {
        if (activeRole && actions[activeRole]) {
          actions[activeRole]?.stop();
        }
        actions = {};
        activeRole = null;
        oneShotRole = null;
        idleStillTime = 0;
        idleClipPlayingOnce = false;
        idleWaitStartElapsed = -1;
        return;
      }
      if (!mixer) {
        mixer = new THREE.AnimationMixer(cloned);
      }
      const nextActions: Partial<Record<GlbClipRole, THREE.AnimationAction>> = {};
      for (const [role, clip] of roleEntries) {
        const act = mixer.clipAction(clip);
        act.enabled = true;
        const isCooldownIdleClip =
          role === 'idle' &&
          (rigSlot === 'player' || rigSlot === 'npc_guard') &&
          resolvedMap.idle !== resolvedMap.walk;
        if (ONE_SHOT_ROLES.has(role) || isCooldownIdleClip) {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        } else {
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
        }
        nextActions[role] = act;
      }
      if (activeRole && actions[activeRole] && actions[activeRole] !== nextActions[activeRole]) {
        actions[activeRole]?.stop();
      }
      actions = nextActions;
      idleClipBoneNames = new Set<string>();
      const idleClip = resolvedMap.idle;
      if (idleClip) {
        for (const t of idleClip.tracks) {
          if (!t.name.endsWith('.quaternion')) continue;
          const parsedNode = THREE.PropertyBinding.parseTrackName(t.name).nodeName;
          const rawNode = t.name.slice(0, t.name.lastIndexOf('.'));
          if (parsedNode) idleClipBoneNames.add(parsedNode);
          if (rawNode) idleClipBoneNames.add(rawNode);
        }
      }
      activeRole = null;
      oneShotRole = null;
      idleStillTime = 0;
      idleClipPlayingOnce = false;
      idleWaitStartElapsed = -1;

      const upperAimClip = buildUpperBodyClip(resolvedMap.aim, 'aim');
      const upperFireClip = buildUpperBodyClip(resolvedMap.fire, 'fire');
      const upperCrouchAimClip = buildUpperBodyClip(resolvedMap.crouch_aim, 'crouch_aim');
      if (upperAimClip || upperFireClip || upperCrouchAimClip) {
        if (!upperMixer) {
          upperMixer = new THREE.AnimationMixer(cloned);
        }
        const bindUpper = (uClip: THREE.AnimationClip | null): THREE.AnimationAction | null => {
          if (!uClip || !upperMixer) return null;
          const act = upperMixer.clipAction(uClip);
          act.enabled = true;
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
          return act;
        };
        upperAimAct = bindUpper(upperAimClip);
        upperFireAct = bindUpper(upperFireClip);
        upperCrouchAimAct = bindUpper(upperCrouchAimClip);
      }
    };

    const clipHasRealMotion = (c: THREE.AnimationClip): boolean => {
      for (const t of c.tracks) {
        const s = t.getValueSize();
        if (s <= 0 || t.values.length < s * 2) continue;
        for (let k = 0; k < s; k++) {
          let lo = Infinity;
          let hi = -Infinity;
          for (let i = k; i < t.values.length; i += s) {
            const v = t.values[i];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          if (hi - lo > 0.002) return true;
        }
      }
      return false;
    };

    const pickBestPrimaryClip = (list: THREE.AnimationClip[]): THREE.AnimationClip | undefined => {
      if (list.length === 0) return undefined;
      const scored = list.map((c) => {
        const lower = (c.name || '').toLowerCase();
        const isJunkHelper =
          lower.includes('nurbspath') ||
          lower.includes('poselib') ||
          lower.includes('pose_lib') ||
          lower.includes('camera') ||
          lower.includes('light');
        const hasMotion = clipHasRealMotion(c);
        const longEnough = c.duration >= 0.2;
        const score =
          (hasMotion ? 1000 : 0) +
          (longEnough ? 200 : 0) +
          (isJunkHelper ? -800 : 0) +
          Math.min(c.tracks.length, 200);
        return { clip: c, score };
      });
      scored.sort((a, b) => b.score - a.score);
      return scored[0]?.clip;
    };

    const sanitizeDroidInPlaceClip = (clip: THREE.AnimationClip): THREE.AnimationClip => {
      // Detect large Root / Root_00 orbit travel (e.g. Blender "Rove around" spline walk)
      // and pin Root position/heading in place so the droid animates right over its game position.
      let hasRootTravel = false;
      for (const t of clip.tracks) {
        if (!/^root(_\d+)?\.position$/i.test(t.name)) continue;
        const s = t.getValueSize();
        if (s < 3 || t.values.length < 6) continue;
        for (let k = 0; k < 3; k++) {
          let lo = Infinity;
          let hi = -Infinity;
          for (let i = k; i < t.values.length; i += s) {
            const v = t.values[i];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          if (hi - lo > 0.45) {
            hasRootTravel = true;
            break;
          }
        }
      }
      if (!hasRootTravel) return clip;
      const pinnedTracks = clip.tracks.map((t) => {
        if (/^root(_\d+)?\.position$/i.test(t.name)) {
          const clone = t.clone();
          const s = clone.getValueSize();
          const x0 = clone.values[0] ?? 0;
          const y0 = clone.values[1] ?? 0;
          const z0 = clone.values[2] ?? 0;
          for (let i = 0; i < clone.values.length; i += s) {
            clone.values[i] = x0;
            clone.values[i + 1] = y0;
            clone.values[i + 2] = z0;
          }
          return clone;
        }
        if (/^root(_\d+)?\.quaternion$/i.test(t.name)) {
          const clone = t.clone();
          const s = clone.getValueSize();
          const qx = clone.values[0] ?? 0;
          const qy = clone.values[1] ?? 0;
          const qz = clone.values[2] ?? 0;
          const qw = clone.values[3] ?? 1;
          for (let i = 0; i < clone.values.length; i += s) {
            clone.values[i] = qx;
            clone.values[i + 1] = qy;
            clone.values[i + 2] = qz;
            clone.values[i + 3] = qw;
          }
          return clone;
        }
        return t;
      });
      return new THREE.AnimationClip(`${clip.name}__inplace`, clip.duration, pinnedTracks);
    };

    const syncResolved: Partial<Record<GlbClipRole, THREE.AnimationClip>> = {};
    const pendingExt: Array<{ role: GlbClipRole; extAssetId: string; extClipName?: string }> = [];
    const primaryFallbackClip = pickBestPrimaryClip(clips);
    const isDroidSlot =
      opts?.slot === 'r2d2' ||
      opts?.slot === 'mouse_droid' ||
      opts?.slot === 'gonk_droid' ||
      opts?.slot === 'npc_droid';

    for (const role of roles) {
      const explicitName = clipMap?.[role];
      const extRef = parseExternalClipRef(explicitName);
      if (extRef) {
        pendingExt.push({ role, extAssetId: extRef.assetId, extClipName: extRef.clipName });
        continue;
      }
      let clip = explicitName ? clips.find((c) => c.name === explicitName) : undefined;
      if (clip && (clip.duration <= 0.01 || clip.tracks.length === 0)) clip = undefined;
      if (!clip) {
        clip = findAutoClip(clips, role);
      }
      if (!clip && role === 'idle' && primaryFallbackClip) {
        clip = primaryFallbackClip;
      }
      if (!clip && (isDroidSlot || isNonHumanoidRig) && (role === 'walk' || role === 'run') && primaryFallbackClip) {
        clip = primaryFallbackClip;
      }
      if (clip) {
        syncResolved[role] =
          isNonHumanoidRig
            ? clip
            : isDroidSlot || !bones.hips
            ? sanitizeDroidInPlaceClip(clip)
            : clip;
      }
    }

    // For rigged humanoids that only bundle an idle clip (such as Jyn Erso's "Take 001"),
    // synthesize smooth, full-body biomechanical Walk and Run clips so AnimationMixer crossfades
    // cleanly between idle and locomotion with natural arm swing, knee action, and zero foot-sliding.
    const canSynthesizeLocomotion =
      !isDroidSlot &&
      !isNonHumanoidRig &&
      Boolean(
        retargetBones.hips &&
          retargetBones.leftLeg &&
          retargetBones.rightLeg &&
          retargetBones.leftShin &&
          retargetBones.rightShin
      );
    if (canSynthesizeLocomotion) {
      const hasPendingWalk = pendingExt.some((p) => p.role === 'walk');
      const hasPendingRun = pendingExt.some((p) => p.role === 'run');
      if (!syncResolved.walk && !hasPendingWalk) {
        const synthWalk = synthesizeHumanoidLocomotionClip(cloned, 'walk');
        if (synthWalk) syncResolved.walk = synthWalk;
      }
      if (!syncResolved.run && !hasPendingRun) {
        const synthRun = synthesizeHumanoidLocomotionClip(cloned, 'run');
        if (synthRun) syncResolved.run = synthRun;
      }
    }

    commitResolvedClips(syncResolved);

    if (pendingExt.length > 0) {
      void (async () => {
        const combined: Partial<Record<GlbClipRole, THREE.AnimationClip>> = { ...syncResolved };
        await Promise.all(
          pendingExt.map(async ({ role, extAssetId, extClipName }) => {
            const extBundle = await loadCachedGltf(extAssetId);
            if (!extBundle || extBundle.animations.length === 0) return;
            const validClips = extBundle.animations.filter(
              (c) => c.duration > 0.01 && c.tracks.length > 0
            );
            if (validClips.length === 0) return;
            const srcClip =
              (extClipName
                ? validClips.find((c) => c.name === extClipName)
                : undefined) ?? validClips[0];
            if (!srcClip) return;
            const cacheKey = `${assetId}::${extAssetId}::${srcClip.name || 'clip0'}`;
            let retargeted = retargetedClipCache.get(cacheKey);
            if (!retargeted) {
              retargeted = retargetClipToCharacterHierarchy(
                cloned,
                retargetSnapshot,
                extBundle.scene,
                srcClip
              );
              retargetedClipCache.set(cacheKey, retargeted);
            }
            combined[role] = retargeted;
          })
        );
        commitResolvedClips(combined);
      })();
    }
  }

  applySlotTransform(slotCfg);
  applyClipMap(slotCfg.clipMap || {});

  function updateAnimation(
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    aiming: boolean,
    talking: boolean,
    firing = false,
    opts?: {
      crouching?: boolean;
      downed?: boolean;
      airborne?: boolean;
      ads?: boolean;
      moveLocalX?: number;
      moveLocalZ?: number;
    }
  ) {
    if (proceduralC3po) {
      proceduralC3po.update(elapsed, speed);
      return;
    }
    const crouching = Boolean(opts?.crouching);
    const downed = Boolean(opts?.downed);
    const airborne = Boolean(opts?.airborne);
    const ads = Boolean(opts?.ads);
    const combatActive = !downed && (firing || ads);
    const localX = opts?.moveLocalX ?? 0;
    const localZ = opts?.moveLocalZ ?? 0;

    const isMoving = !downed && speed > 0.12;
    moveBlend = THREE.MathUtils.damp(moveBlend, isMoving ? 1 : 0, 9.5, dt);
    sprintBlend = THREE.MathUtils.damp(sprintBlend, isMoving && sprinting && !crouching ? 1 : 0, 8.5, dt);
    aimBlend = THREE.MathUtils.damp(aimBlend, !downed && (aiming || firing || ads) ? 1 : 0, 14, dt);
    talkBlend = THREE.MathUtils.damp(talkBlend, !downed && talking ? 1 : 0, 7, dt);

    if (moveBlend > 0.01) {
      const baseRate = THREE.MathUtils.lerp(6.8, 10.2, sprintBlend);
      const rate = rigSlot === 'npc_guard' ? THREE.MathUtils.clamp(speed * 5.0, 5.2, 11.5) : baseRate;
      stridePhase += dt * rate;
    }

    const legAmp = THREE.MathUtils.lerp(0.42, 0.66, sprintBlend) * moveBlend;
    const kneeAmp = THREE.MathUtils.lerp(0.62, 0.98, sprintBlend) * moveBlend;
    const armAmp = THREE.MathUtils.lerp(0.32, 0.56, sprintBlend) * moveBlend;
    const sw = Math.sin(stridePhase);
    const cPh = Math.cos(stridePhase);
    const legL = sw * legAmp;
    const legR = -sw * legAmp;
    const kneeL = 0.04 + Math.max(0, -cPh + 0.12) * kneeAmp;
    const kneeR = 0.04 + Math.max(0, cPh + 0.12) * kneeAmp;
    const bob = Math.abs(sw) * THREE.MathUtils.lerp(0.5, 0.95, sprintBlend) * moveBlend;

    if (mixer && Object.keys(actions).length > 0) {
      const wantsMove = !downed && speed > 0.15;
      const wantsSprint = !downed && !crouching && sprinting && speed > 0.25;

      // Clear active one-shot transition when interrupted by player input or when clip finishes
      if (oneShotRole) {
        const osAct = actions[oneShotRole];
        const osDur = osAct ? osAct.getClip().duration : 0;
        const finished = !osAct || !osAct.isRunning() || osAct.time >= Math.max(0.05, osDur - 0.05);
        if (oneShotRole === 'death') {
          if (!downed) oneShotRole = null;
        } else if (oneShotRole === 'start_run') {
          if (downed || crouching || airborne || !wantsSprint || !wantsMove || combatActive || finished) {
            oneShotRole = null;
          }
        } else if (oneShotRole === 'walk_to_stop' || oneShotRole === 'aim_to_down') {
          if (downed || crouching || airborne || wantsMove || aiming || combatActive || talking || finished) {
            oneShotRole = null;
          }
        } else {
          oneShotRole = null;
        }
      }

      const pickMoveRole = (sprint: boolean): GlbClipRole => {
        const absX = Math.abs(localX);
        const absZ = Math.abs(localZ);
        if (absX > absZ * 1.15 && absX > 0.2) {
          if (sprint) {
            if (localX < 0 && actions.run_left) return 'run_left';
            if (localX > 0 && actions.run_right) return 'run_right';
          } else {
            if (localX < 0 && actions.walk_left) return 'walk_left';
            if (localX > 0 && actions.walk_right) return 'walk_right';
          }
        } else if (localZ < -0.25 && absZ >= absX * 0.75 && actions.walk_back) {
          return 'walk_back';
        }
        return sprint && actions.run ? 'run' : actions.walk ? 'walk' : actions.run ? 'run' : 'idle';
      };

      let desired: GlbClipRole = 'idle';
      if (downed && actions.death) {
        oneShotRole = 'death';
        desired = 'death';
      } else if (airborne && actions.jump) {
        desired = 'jump';
      } else if (crouching) {
        if (wantsMove && actions.crouch_walk) desired = 'crouch_walk';
        else if (firing && actions.fire) desired = 'fire';
        else if ((aiming || combatActive) && actions.crouch_aim) desired = 'crouch_aim';
        else if (actions.crouch_idle) desired = 'crouch_idle';
        else desired = wantsMove ? pickMoveRole(false) : 'idle';
      } else if (oneShotRole && actions[oneShotRole]) {
        desired = oneShotRole;
      } else if (wantsSprint && !combatActive && actions.run) {
        desired = pickMoveRole(true);
      } else if (wantsMove) {
        desired = pickMoveRole(false);
      } else if (firing && (actions.fire || actions.aim)) {
        desired = actions.fire ? 'fire' : 'aim';
      } else if ((aiming || ads) && (actions.aim || actions.fire)) {
        desired = actions.aim ? 'aim' : 'fire';
      } else if (talking && actions.talk) {
        desired = 'talk';
      } else {
        if ((activeRole === 'aim' || activeRole === 'fire') && actions.aim_to_down) {
          oneShotRole = 'aim_to_down';
          desired = 'aim_to_down';
        } else {
          desired = 'idle';
        }
      }

      const usesCooldownIdle =
        (rigSlot === 'player' || rigSlot === 'npc_guard') &&
        Boolean(actions.idle) &&
        actions.idle!.getClip() !== actions.walk?.getClip();

      if (wantsMove || combatActive || aiming || crouching || talking || speed > 0.12 || (desired !== 'idle' && desired !== 'idle_2' && desired !== 'idle_3')) {
        idleStillTime = 0;
        idleClipPlayingOnce = false;
        idleWaitStartElapsed = -1;
      } else if (!usesCooldownIdle) {
        idleStillTime += dt;
        const hasDistinctIdle2 = Boolean(actions.idle_2 && actions.idle_2.getClip() !== actions.idle?.getClip());
        const hasDistinctIdle3 = Boolean(actions.idle_3 && actions.idle_3.getClip() !== actions.idle?.getClip());
        if (activeRole === 'idle_2') {
          const act = actions.idle_2;
          if (act && (!act.isRunning() || act.time >= act.getClip().duration - 0.05)) {
            desired = 'idle';
            idleStillTime = 0;
          } else {
            desired = 'idle_2';
          }
        } else if (activeRole === 'idle_3') {
          const act = actions.idle_3;
          if (act && (!act.isRunning() || act.time >= act.getClip().duration - 0.05)) {
            desired = 'idle';
            idleStillTime = 0;
          } else {
            desired = 'idle_3';
          }
        } else {
          if (idleStillTime >= 5.0 && (hasDistinctIdle2 || hasDistinctIdle3)) {
            desired = hasDistinctIdle2 ? 'idle_2' : 'idle_3';
            idleStillTime = 0;
          } else {
            desired = 'idle';
          }
        }
      } else {
        // Cooldown idle (Stormtrooper player & guard): hold calm resting stance for 5.0 real seconds,
        // play the idle animation once, then pause and wait another full 5.0 seconds before replaying.
        if (activeRole === 'idle') {
          const act = actions.idle;
          if (idleClipPlayingOnce && act) {
            const dur = act.getClip().duration;
            if (!act.isRunning() || act.time >= Math.max(0.05, dur - 0.05)) {
              idleClipPlayingOnce = false;
              idleStillTime = 0;
              idleWaitStartElapsed = elapsed;
              act.time = dur;
              act.paused = true;
            }
          } else {
            if (idleWaitStartElapsed < 0 || elapsed < idleWaitStartElapsed) {
              idleWaitStartElapsed = elapsed;
              idleStillTime = 0;
            }
            idleStillTime += Math.min(Math.max(0, dt), 0.05);
            const wallWaited = elapsed - idleWaitStartElapsed;
            if (idleStillTime >= 5.0 && wallWaited >= 5.0 && act) {
              idleClipPlayingOnce = true;
              idleStillTime = 0;
              idleWaitStartElapsed = -1;
              act.reset().setEffectiveWeight(1).play();
              act.paused = false;
            } else if (act) {
              act.paused = true;
            }
          }
        }
        desired = 'idle';
      }

      if (!actions[desired] && desired !== 'idle' && actions.idle) {
        desired = 'idle';
      }

      const targetAct = actions[desired];
      if (targetAct) {
        if (desired !== activeRole) {
          const prevAct = activeRole ? actions[activeRole] : undefined;
          const fadeDur =
            combatActive || desired === 'fire' || desired === 'death' || desired === 'aim' || desired === 'jump'
              ? 0.09
              : rigSlot === 'npc_female'
              ? 0.24
              : 0.15;
          targetAct.reset().setEffectiveWeight(1).fadeIn(fadeDur).play();
          if (desired === 'idle' && usesCooldownIdle) {
            idleClipPlayingOnce = false;
            idleStillTime = 0;
            idleWaitStartElapsed = elapsed;
            targetAct.paused = true;
          } else {
            targetAct.paused = false;
          }
          if (prevAct && prevAct !== targetAct) {
            prevAct.fadeOut(fadeDur);
          }
          activeRole = desired;
        }
        const isWalkOnlySharedIdle =
          Boolean(actions.idle && actions.walk && actions.idle.getClip() === actions.walk.getClip());
        const isSyntheticWalk = targetAct.getClip().name === 'Synthetic Humanoid Walk';
        const isSyntheticRun = targetAct.getClip().name === 'Synthetic Humanoid Run';
        const speedScale = isBanthaSlot
          ? speed > 0.12
            ? THREE.MathUtils.clamp(speed / 1.9, 0.55, 1.3)
            : 0.08
          : isAtStSlot
          ? speed > 0.12
            ? THREE.MathUtils.clamp(speed / 2.2, 0.7, 1.45)
            : 0.08
          : rigSlot === 'r2d2'
          ? speed > 0.12
            ? 1.25
            : 0.72
          : desired === 'idle' && isWalkOnlySharedIdle && rigSlot !== 'npc_droid'
          ? rigSlot === 'npc_twilek'
            ? 0.12
            : 0.04
          : isSyntheticWalk
          ? THREE.MathUtils.clamp(speed / 1.12, 0.58, 1.85)
          : isSyntheticRun
          ? THREE.MathUtils.clamp(speed / 3.2, 0.7, 1.65)
          : desired === 'walk' || desired === 'walk_left' || desired === 'walk_right'
            ? rigSlot === 'npc_guard'
              ? THREE.MathUtils.clamp(speed / 1.23, 0.85, 1.95)
              : rigSlot === 'npc_twilek'
              ? THREE.MathUtils.clamp(speed / 0.95, 1.05, 2.05)
              : THREE.MathUtils.clamp(
                  speed / (isWalkOnlySharedIdle ? 1.55 : rigSlot?.startsWith('npc_') ? 1.5 : 2.2),
                  0.65,
                  combatActive && sprinting ? 1.85 : 1.65
                )
            : desired === 'walk_back'
            ? THREE.MathUtils.clamp(speed / 2.8, 0.75, combatActive && sprinting ? 1.75 : 1.45)
            : desired === 'run' || desired === 'run_left' || desired === 'run_right'
            ? THREE.MathUtils.clamp(speed / 4.2, 0.8, 1.5)
            : desired === 'crouch_walk'
            ? THREE.MathUtils.clamp(speed / 1.8, 0.7, 1.4)
            : desired === 'start_run'
            ? 1.28
            : desired === 'walk_to_stop'
            ? 1.25
            : desired === 'aim_to_down'
            ? 1.2
            : desired === 'fire'
            ? 1.35
            : desired === 'idle' && usesCooldownIdle && !idleClipPlayingOnce
            ? 0
            : 1.0;
        targetAct.setEffectiveTimeScale(speedScale);
        mixer.update(dt);

        // Polish Jyn Erso's static standing idle ("Take 001") with a relaxed natural arm hang,
        // subtle breathing chest motion, and calm curious head glances so she looks alive at rest.
        // CRITICAL: Bones NOT animated by "Take 001" (such as forearms, clavicles, and toes) are NOT
        // reset by mixer.update(dt), so they MUST be computed from restQuat instead of multiplied
        // incrementally onto bone.quaternion (which would otherwise accumulate and spin!).
        if (rigSlot === 'npc_female' && desired === 'idle' && moveBlend < 0.85) {
          const idleWeight = 1 - moveBlend;
          const settleAlpha = Math.min(1, dt * 10);
          const applyIdleBone = (bone: THREE.Object3D | undefined, pitch: number, yaw: number, roll: number) => {
            if (!bone) return;
            const f = boneFrames.get(bone);
            if (!f) return;
            const drivenByClip = Boolean(bone.name && idleClipBoneNames.has(bone.name));
            if (drivenByClip) {
              if (pitch !== 0) {
                _qPitch.setFromAxisAngle(f.localLeft, pitch * idleWeight);
                bone.quaternion.multiply(_qPitch);
              }
              if (yaw !== 0) {
                _qYaw.setFromAxisAngle(f.localUp, yaw * idleWeight);
                bone.quaternion.multiply(_qYaw);
              }
              if (roll !== 0) {
                _qRoll.setFromAxisAngle(f.localForward, roll * idleWeight);
                bone.quaternion.multiply(_qRoll);
              }
            } else {
              _qTargetPose.copy(f.restQuat);
              if (pitch !== 0) {
                _qPitch.setFromAxisAngle(f.localLeft, pitch * idleWeight);
                _qTargetPose.multiply(_qPitch);
              }
              if (yaw !== 0) {
                _qYaw.setFromAxisAngle(f.localUp, yaw * idleWeight);
                _qTargetPose.multiply(_qYaw);
              }
              if (roll !== 0) {
                _qRoll.setFromAxisAngle(f.localForward, roll * idleWeight);
                _qTargetPose.multiply(_qRoll);
              }
              bone.quaternion.slerp(_qTargetPose, settleAlpha);
            }
          };
          const breath = Math.sin(elapsed * 1.85);
          const glance = Math.sin(elapsed * 0.52) * 0.16 + Math.sin(elapsed * 1.13) * 0.05;
          const headTilt = Math.sin(elapsed * 0.37) * 0.035;
          applyIdleBone(bones.leftArm, 0.03, 0, -0.09);
          applyIdleBone(bones.rightArm, 0.03, 0, 0.09);
          applyIdleBone(bones.leftForearm, -0.08, 0, 0);
          applyIdleBone(bones.rightForearm, -0.08, 0, 0);
          applyIdleBone(retargetBones.spine2 ?? bones.spine, breath * 0.018, glance * 0.18, 0);
          applyIdleBone(bones.head, breath * 0.012, glance, headTilt);
          // Smoothly return any walk-only bones not keyed by Take 001 back to rest pose
          for (const extraBone of [
            retargetBones.leftClavicle,
            retargetBones.rightClavicle,
            retargetBones.leftToe,
            retargetBones.rightToe,
          ]) {
            if (!extraBone || (extraBone.name && idleClipBoneNames.has(extraBone.name))) continue;
            const rq = restLocalQuat.get(extraBone);
            if (rq) extraBone.quaternion.slerp(rq, settleAlpha);
          }
        }

        // When holding Idle without a dedicated Walk/Run clip, blend procedural leg stride underneath
        if (!isNonHumanoidRig && !isWalkOnlySharedIdle && desired === 'idle' && moveBlend > 0.01) {
          const blendLeg = (bone: THREE.Object3D | undefined, pitch: number) => {
            if (!bone) return;
            const frame = boneFrames.get(bone);
            if (!frame) return;
            _qPitch.setFromAxisAngle(frame.localLeft, pitch);
            _qTargetPose.copy(frame.restQuat).multiply(_qPitch);
            bone.quaternion.slerp(_qTargetPose, moveBlend);
          };
          blendLeg(bones.leftLeg, -legL);
          blendLeg(bones.rightLeg, -legR);
          blendLeg(bones.leftShin, kneeL);
          blendLeg(bones.rightShin, kneeR);
          if (bones.hips) {
            const hipFrame = boneFrames.get(bones.hips);
            if (hipFrame) {
              bones.hips.position.addScaledVector(hipsParentUpLocal, (bob - 0.35 * moveBlend) * hipsBobScale);
            }
          }
        }

        // Layer upper-body aim/fire rifle pose cleanly over moving/jumping locomotion legs
        // so firing while sprinting or strafing always keeps the blaster aimed straight forward.
        const isLocomotionPose =
          desired === 'walk' ||
          desired === 'walk_left' ||
          desired === 'walk_right' ||
          desired === 'walk_back' ||
          desired === 'run' ||
          desired === 'run_left' ||
          desired === 'run_right' ||
          desired === 'crouch_walk' ||
          desired === 'jump';
        const chosenUpperAct = firing
          ? upperFireAct ?? upperAimAct
          : crouching
          ? upperCrouchAimAct ?? upperAimAct ?? upperFireAct
          : upperAimAct ?? upperFireAct;
        const wantUpperLayer = combatActive && isLocomotionPose && Boolean(chosenUpperAct);
        combatUpperBlend = THREE.MathUtils.damp(
          combatUpperBlend,
          wantUpperLayer ? 1 : 0,
          wantUpperLayer ? 28 : 12,
          dt
        );
        if (wantUpperLayer && firing && combatUpperBlend < 0.78) {
          combatUpperBlend = 0.78;
        }
        if (combatUpperBlend > 0.005 && upperMixer && chosenUpperAct && upperBones.length > 0) {
          for (let i = 0; i < upperBones.length; i++) {
            upperBoneQuatSnapshots[i].copy(upperBones[i].quaternion);
          }
          if (chosenUpperAct !== activeUpperAct) {
            chosenUpperAct.reset().setEffectiveWeight(1).fadeIn(0.08).play();
            if (activeUpperAct && activeUpperAct !== chosenUpperAct) {
              activeUpperAct.fadeOut(0.08);
            }
            activeUpperAct = chosenUpperAct;
          }
          chosenUpperAct.setEffectiveTimeScale(firing ? 1.35 : 1.0);
          upperMixer.update(dt);
          if (combatUpperBlend < 0.999) {
            for (let i = 0; i < upperBones.length; i++) {
              _qUpperMix.copy(upperBoneQuatSnapshots[i]).slerp(upperBones[i].quaternion, combatUpperBlend);
              upperBones[i].quaternion.copy(_qUpperMix);
            }
          }
        } else if (activeUpperAct) {
          activeUpperAct.stop();
          activeUpperAct = null;
        }

        // Subtle torso recoil when firing while walking, sprinting, or crouching
        if (
          firing &&
          (desired === 'walk' ||
            desired === 'walk_left' ||
            desired === 'walk_right' ||
            desired === 'walk_back' ||
            desired === 'run' ||
            desired === 'run_left' ||
            desired === 'run_right' ||
            desired === 'crouch_walk' ||
            desired === 'crouch_aim')
        ) {
          const s2 = retargetBones.spine2 ?? bones.spine;
          if (s2) {
            const frame = boneFrames.get(s2);
            if (frame) {
              const kickAmp = combatUpperBlend > 0.5 && upperFireAct ? 0.035 : 0.07;
              _qPitch.setFromAxisAngle(frame.localLeft, -kickAmp * Math.abs(Math.sin(elapsed * 26)));
              s2.quaternion.multiply(_qPitch);
            }
          }
        }

        return;
      }
      if (activeRole && actions[activeRole]) {
        actions[activeRole]?.stop();
        activeRole = null;
        oneShotRole = null;
      }
      if (activeUpperAct) {
        activeUpperAct.stop();
        activeUpperAct = null;
      }
    }

    // Smoothly damped procedural anatomical animation fallback for rigged characters without embedded clips

    // Anatomical convention (right-hand rule around charLeft / charUp / charForward):
    //   pitch (- swings limb forward toward chest, + bends knee backward / leans torso forward)
    //   yaw   (+ turns left around charUp)
    //   roll  (- lowers left arm toward side, + lowers right arm toward side)
    const setAnatomical = (
      bone: THREE.Object3D | undefined,
      pitch: number,
      yaw = 0,
      roll = 0
    ) => {
      if (!bone) return;
      const frame = boneFrames.get(bone);
      if (!frame) return;
      bone.quaternion.copy(frame.restQuat);
      if (pitch !== 0) {
        _qPitch.setFromAxisAngle(frame.localLeft, pitch);
        bone.quaternion.multiply(_qPitch);
      }
      if (yaw !== 0) {
        _qYaw.setFromAxisAngle(frame.localUp, yaw);
        bone.quaternion.multiply(_qYaw);
      }
      if (roll !== 0) {
        _qRoll.setFromAxisAngle(frame.localForward, roll);
        bone.quaternion.multiply(_qRoll);
      }
    };

    const breathe = Math.sin(elapsed * 2.1);
    const breathPitch = breathe * 0.018;
    const breathSway = breathe * 0.012;

    if (bones.hips) {
      const hipFrame = boneFrames.get(bones.hips);
      if (hipFrame) {
        const drop = -0.65 * moveBlend;
        bones.hips.position
          .copy(hipFrame.restPos)
          .addScaledVector(hipsParentUpLocal, (bob + drop) * hipsBobScale);
      }
      setAnatomical(bones.hips, 0, -sw * THREE.MathUtils.lerp(0.05, 0.09, sprintBlend) * moveBlend, 0);
    }

    setAnatomical(
      bones.spine,
      THREE.MathUtils.lerp(0.06, 0.16, sprintBlend) * moveBlend + breathPitch,
      sw * THREE.MathUtils.lerp(0.07, 0.13, sprintBlend) * moveBlend +
        Math.sin(elapsed * 3.1) * 0.06 * talkBlend * (1 - moveBlend),
      0
    );
    setAnatomical(
      bones.head,
      Math.sin(elapsed * 4.2) * 0.05 * talkBlend -
        THREE.MathUtils.lerp(0.03, 0.09, sprintBlend) * moveBlend +
        breathPitch * 0.4 * (1 - moveBlend),
      Math.sin(elapsed * 2.3) * 0.12 * talkBlend +
        -sw * 0.05 * moveBlend +
        Math.sin(elapsed * 0.7) * 0.06 * (1 - moveBlend),
      0
    );

    // Legs & knees
    setAnatomical(bones.leftLeg, -legL, 0, 0);
    setAnatomical(bones.rightLeg, -legR, 0, 0);
    setAnatomical(bones.leftShin, kneeL, 0, 0);
    setAnatomical(bones.rightShin, kneeR, 0, 0);

    // Arms & elbows (with pre-bend compensation so UE4 forearms don't over-bend)
    const armSwingL = sw * armAmp;
    const armSwingR = -sw * armAmp;
    const lElbowBase = leftHasPreBend ? -0.02 : -0.14;
    const rElbowBase = rightHasPreBend ? -0.02 : -0.14;
    const lElbowMove = leftHasPreBend
      ? -THREE.MathUtils.lerp(0.08, 0.34, sprintBlend) * moveBlend
      : -THREE.MathUtils.lerp(0.28, 0.68, sprintBlend) * moveBlend;
    const rElbowMove = rightHasPreBend
      ? -THREE.MathUtils.lerp(0.08, 0.34, sprintBlend) * moveBlend
      : -THREE.MathUtils.lerp(0.28, 0.68, sprintBlend) * moveBlend;

    setAnatomical(
      bones.leftArm,
      THREE.MathUtils.lerp(armSwingL, -0.52, aimBlend),
      0,
      -leftArmRelax - THREE.MathUtils.lerp(breathSway, 0.02, moveBlend)
    );
    setAnatomical(
      bones.leftForearm,
      THREE.MathUtils.lerp(lElbowBase + lElbowMove, leftHasPreBend ? -0.36 : -0.72, aimBlend),
      0,
      0
    );

    setAnatomical(
      bones.rightArm,
      THREE.MathUtils.lerp(armSwingR, -1.36, aimBlend),
      0.05 * aimBlend,
      rightArmRelax * THREE.MathUtils.lerp(1, 0.35, aimBlend) + THREE.MathUtils.lerp(breathSway, 0.02, moveBlend)
    );
    setAnatomical(
      bones.rightForearm,
      THREE.MathUtils.lerp(rElbowBase + rElbowMove, -0.12, aimBlend),
      0,
      0
    );
  }

  function dispose() {
    proceduralC3po?.dispose();
    mixer?.stopAllAction();
    upperMixer?.stopAllAction();
    blobShadow.geometry.dispose();
    (blobShadow.material as THREE.Material).dispose();
    extraDisposables.forEach((g) => g.dispose());
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose?.());
      }
    });
  }

  return {
    group,
    innerRoot,
    get muzzlePoint() {
      return activeMuzzlePoint;
    },
    blobShadow,
    get mixer() {
      return mixer;
    },
    get actions() {
      return actions;
    },
    get activeRole() {
      return activeRole;
    },
    bones,
    restRotations,
    hasEmbeddedAnimations: clips.length > 0,
    loadedFromIndexedDb: Boolean(gltf.loadedFromIndexedDb),
    attachWeaponToHand,
    updateAnimation,
    applySlotTransform,
    applyClipMap,
    dispose,
  };
}

let blasterGltfPromise: Promise<ParsedModelBundle | null> | null = null;

export function clearE11BlasterCache(): void {
  blasterGltfPromise = null;
}

function createE11MuzzleFlashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,140,120,0.92)');
  grad.addColorStop(0.65, 'rgba(239,68,68,0.45)');
  grad.addColorStop(1, 'rgba(239,68,68,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads the permanent Imperial E-11 Blaster GLB once and returns a clone oriented
 * with the pistol grip at (0,0,0), barrel pointing straight along +Z, and scope up (+Y).
 */
export async function loadE11BlasterInstance(
  url = PERMANENT_DEFAULT_BLASTER_URL,
  targetLength = 0.48,
  opts?: { includeMuzzleLight?: boolean }
): Promise<GlbBlasterInstance | null> {
  if (!blasterGltfPromise) {
    blasterGltfPromise = (async (): Promise<ParsedModelBundle | null> => {
      await MeshoptDecoder.ready;
      const candidates = Array.from(
        new Set([url, ...PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS].filter(Boolean))
      );
      let lastErr: unknown = null;
      for (const candidate of candidates) {
        try {
          const bundle = await tryLoadModelUrl(candidate);
          console.info('[E11BlasterGLB] Loaded from', resolveModelUrl(candidate));
          return bundle;
        } catch (err) {
          lastErr = err;
          console.warn('[E11BlasterGLB] Candidate failed:', candidate, err);
        }
      }
      console.warn('[E11BlasterGLB] E-11 Blaster GLB not available:', lastErr);
      blasterGltfPromise = null;
      return null;
    })();
  }
  const gltf = await blasterGltfPromise;
  if (!gltf) return null;

  const group = new THREE.Group();
  group.name = 'glb_e11_blaster';

  const model = gltf.scene.clone(true);
  normalizeGlbMaterials(model);
  // Subtle dark gunmetal polish & skip expensive shadow casting on tiny handheld 7.9k-tri blasters
  model.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = false;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      const phong = mat as THREE.MeshPhongMaterial;
      if (std && std.isMeshStandardMaterial) {
        std.metalness = Math.max(std.metalness ?? 0.5, 0.55);
        std.roughness = Math.min(std.roughness ?? 0.5, 0.48);
      } else if (phong && phong.isMeshPhongMaterial) {
        phong.specular?.setHex(0x525d6b);
        phong.shininess = Math.max(phong.shininess ?? 32, 42);
      }
    });
  });

  // In raw GLB space: barrel length runs along X (-2.332 muzzle -> +2.320 rear), pistol grip centered at (+0.94, -0.56, 0), scope +Y, magazine +Z.
  // Shift pistol grip to local origin and rotate +90° around Y so muzzle points straight along +Z and scope faces +Y.
  const pivot = new THREE.Group();
  const s = targetLength / 4.652;
  model.position.set(-0.94, 0.56, 0);
  pivot.add(model);
  pivot.rotation.y = Math.PI / 2;
  pivot.scale.setScalar(s);
  group.add(pivot);

  // Muzzle tip at front of barrel shroud along +Z
  const muzzleZ = (2.332 + 0.94) * s + 0.02;
  const muzzleY = (0.273 + 0.56) * s;
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'e11_muzzle_point';
  muzzlePoint.position.set(0, muzzleY, muzzleZ);
  group.add(muzzlePoint);

  const flashTex = createE11MuzzleFlashTexture();
  const flashMat = new THREE.MeshBasicMaterial({
    map: flashTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), flashMat);
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);

  let muzzleLight: THREE.PointLight | null = null;
  if (opts?.includeMuzzleLight) {
    muzzleLight = new THREE.PointLight(0xff3b30, 0, 7.5, 1.8);
    muzzlePoint.add(muzzleLight);
  }

  const dispose = () => {
    muzzleFlash.geometry.dispose();
    flashMat.dispose();
    flashTex.dispose();
    const disposedMats = new Set<THREE.Material>();
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose?.();
          }
        });
      }
    });
  };

  return { group, muzzlePoint, muzzleFlash, muzzleLight, dispose };
}

export interface InteriorWallExtractOptions {
  cellSize?: number;
  minY?: number;
  maxY?: number;
  clearZones?: ReadonlyArray<GlbWorldBoxCollider>;
}

/**
 * Extracts merged 2D world-space BoxColliders directly from an interior shell GLB's
 * vertical wall and solid booth/counter triangles at player torso height so the player,
 * NPCs, and droids can never walk through interior Cantina walls or booth dividers.
 */
export function extractInteriorWallBoxesFromObject3D(
  root: THREE.Object3D,
  options?: InteriorWallExtractOptions
): GlbWorldBoxCollider[] {
  root.updateMatrixWorld(true);
  const worldBounds = new THREE.Box3().setFromObject(root);
  if (worldBounds.isEmpty()) return [];

  const cellSize = Math.max(0.22, Math.min(0.6, options?.cellSize ?? 0.34));
  const sliceMinY = options?.minY ?? 0.30;
  const sliceMaxY = options?.maxY ?? 1.72;
  const clearZones = options?.clearZones ?? [];

  const minX = Math.floor(worldBounds.min.x / cellSize) * cellSize - cellSize;
  const maxX = Math.ceil(worldBounds.max.x / cellSize) * cellSize + cellSize;
  const minZ = Math.floor(worldBounds.min.z / cellSize) * cellSize - cellSize;
  const maxZ = Math.ceil(worldBounds.max.z / cellSize) * cellSize + cellSize;

  const cols = Math.min(240, Math.max(1, Math.ceil((maxX - minX) / cellSize)));
  const rows = Math.min(240, Math.max(1, Math.ceil((maxZ - minZ) / cellSize)));
  const occupied = new Uint8Array(cols * rows);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const meshBox = new THREE.Box3();

  const skipPattern = /porta|door|chao|solo|teto|floor|ceiling|copo|adorno|lamp|light|bulb|glass|neon|sign|banner|curtain/i;
  const solidFixturePattern = /bancada|maquina|mesa|cadeira|sofa|barril|caixote|booth|counter|pillar|column|crate|barrel|table|bar|desk/i;
  const wallPattern = /parede|wall|arch|alcove|room|shell|structure|building/i;

  const markCell = (wx: number, wz: number) => {
    const gx = Math.floor((wx - minX) / cellSize);
    const gz = Math.floor((wz - minZ) / cellSize);
    if (gx >= 0 && gx < cols && gz >= 0 && gz < rows) {
      occupied[gz * cols + gx] = 1;
    }
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr || posAttr.count < 3) return;

    const matName = Array.isArray(mesh.material)
      ? mesh.material.map((m) => m?.name || '').join(' ')
      : mesh.material?.name || '';
    const fullName = `${mesh.name || ''} ${matName}`;
    if (skipPattern.test(fullName)) return;

    // Quick mesh AABB reject in world space
    meshBox.setFromObject(mesh);
    if (meshBox.isEmpty() || meshBox.max.y < sliceMinY || meshBox.min.y > sliceMaxY + 0.5) return;

    const isFixture = solidFixturePattern.test(fullName);
    const isWall = wallPattern.test(fullName) || !isFixture;

    const idxAttr = mesh.geometry.getIndex();
    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
    const matWorld = mesh.matrixWorld;

    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(posAttr, i0).applyMatrix4(matWorld);
      b.fromBufferAttribute(posAttr, i1).applyMatrix4(matWorld);
      c.fromBufferAttribute(posAttr, i2).applyMatrix4(matWorld);

      const yMin = Math.min(a.y, b.y, c.y);
      const yMax = Math.max(a.y, b.y, c.y);
      if (yMax < sliceMinY || yMin > sliceMaxY) continue;

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      norm.crossVectors(ab, ac);
      const area2 = norm.length();
      if (area2 < 1e-6) continue;
      norm.multiplyScalar(1 / area2);

      // For walls & generic meshes, only rasterize vertical wall faces (skip floors/ceilings/ledges).
      // For solid interior fixtures (bar counters, tables, booths, crates, barrels), include torso-height tops too.
      if (isWall && Math.abs(norm.y) > 0.62) continue;

      const maxEdge = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const steps = Math.max(1, Math.min(20, Math.ceil(maxEdge / (cellSize * 0.52))));

      for (let u = 0; u <= steps; u++) {
        const fu = u / steps;
        for (let w = 0; w <= steps - u; w++) {
          const fw = w / steps;
          const fv = 1 - fu - fw;
          const py = a.y * fv + b.y * fu + c.y * fw;
          if (py >= sliceMinY && py <= sliceMaxY) {
            markCell(a.x * fv + b.x * fu + c.x * fw, a.z * fv + b.z * fu + c.z * fw);
          }
        }
      }
    }
  });

  // Carve out designated entry/exit portals and spawn safety zones
  if (clearZones.length > 0) {
    for (let r = 0; r < rows; r++) {
      const cz = minZ + (r + 0.5) * cellSize;
      for (let cCol = 0; cCol < cols; cCol++) {
        if (!occupied[r * cols + cCol]) continue;
        const cx = minX + (cCol + 0.5) * cellSize;
        for (let k = 0; k < clearZones.length; k++) {
          const zBox = clearZones[k];
          if (cx >= zBox.minX && cx <= zBox.maxX && cz >= zBox.minZ && cz <= zBox.maxZ) {
            occupied[r * cols + cCol] = 0;
            break;
          }
        }
      }
    }
  }

  return mergeOccupancyGridToBoxes(occupied, cols, rows, minX, minZ, cellSize);
}

/**
 * Instantiates a placed GLB Prop, Droid, Vehicle, or Building into a zone
 * with exact ground snapping, optional looping animation, and auto-derived BoxCollider.
 */
export async function createGlbStaticInstance(
  placement: GlbZonePlacement,
  groundHeight: number
): Promise<GlbStaticInstance | null> {
  const gltf = await loadCachedGltf(placement.assetId);
  if (!gltf) return null;

  const group = new THREE.Group();
  const innerRoot = new THREE.Group();
  let hasSkinned = false;
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
  });
  const cloned = hasSkinned ? cloneSkinnedObject(gltf.scene) : gltf.scene.clone(true);
  const isInteriorShell =
    placement.assetId === DEFAULT_CANTINA_GLB_ASSET_ID ||
    (placement.zone === 'cantina' && !placement.collidable);
  normalizeGlbMaterials(cloned, { isInteriorShell });
  innerRoot.add(cloned);
  group.add(innerRoot);

  // Disable shadow-map casting on ultra-high-poly static props (e.g. 1.25M-tri Sandcrawler USDZ)
  // so they aren't re-rasterized into the shadow map every frame.
  let totalTris = 0;
  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    totalTris += m.geometry.index
      ? m.geometry.index.count / 3
      : (m.geometry.attributes.position?.count ?? 0) / 3;
  });
  const needsExactVertexBox = gltf.format === 'usdz' || usesNormalizedPositions(cloned);
  if (placement.assetId === DEFAULT_SANDCRAWLER_ASSET_ID || totalTris > 250000) {
    const tmpLocalPt = new THREE.Vector3();
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = true;
      if (needsExactVertexBox && m.geometry) {
        const pos = m.geometry.attributes.position;
        if (pos && pos.count > 0) {
          const localBox = new THREE.Box3();
          const step = pos.count > 1000 ? Math.floor(pos.count / 1000) : 1;
          for (let i = 0; i < pos.count; i += step) {
            tmpLocalPt.fromBufferAttribute(pos, i);
            localBox.expandByPoint(tmpLocalPt);
          }
          if (step > 1) {
            tmpLocalPt.fromBufferAttribute(pos, pos.count - 1);
            localBox.expandByPoint(tmpLocalPt);
          }
          if (!localBox.isEmpty()) {
            const pad = Math.max(0.01, localBox.getSize(tmpLocalPt).length() * 0.04);
            localBox.expandByScalar(pad);
            m.geometry.boundingBox = localBox;
            m.geometry.boundingSphere = localBox.getBoundingSphere(new THREE.Sphere());
            m.frustumCulled = true;
          } else {
            m.frustumCulled = false;
          }
        } else {
          m.frustumCulled = false;
        }
      }
    });
  }

  // Compute unscaled ground offset so lowest vertex sits cleanly at y = 0.
  // USDZ rotated sub-meshes and KHR_mesh_quantization interleaved attributes break Box3.setFromObject.
  cloned.updateMatrixWorld(true);
  const rawBox = needsExactVertexBox
    ? computeExactVertexBox(cloned)
    : new THREE.Box3().setFromObject(cloned);
  const minY = rawBox.isEmpty() ? 0 : rawBox.min.y;
  const center = new THREE.Vector3();
  if (!rawBox.isEmpty()) rawBox.getCenter(center);

  const mixer = gltf.animations && gltf.animations.length > 0 ? new THREE.AnimationMixer(cloned) : null;
  if (mixer && gltf.animations[0]) {
    const act = mixer.clipAction(gltf.animations[0]);
    act.setLoop(THREE.LoopRepeat, Infinity).play();
  }

  const inst: GlbStaticInstance = {
    placementId: placement.id,
    assetId: placement.assetId,
    zone: placement.zone,
    totalTris: Math.round(totalTris),
    group,
    innerRoot,
    mixer,
    collider: null,
    interiorWallBoxes: [],
    applyPlacement(p: GlbZonePlacement, gh: number) {
      const sc = Math.max(0.05, p.scale || 1);
      cloned.scale.setScalar(sc);
      cloned.position.set(-center.x * sc, -minY * sc, -center.z * sc);
      group.position.set(p.x, p.groundSnapped ? gh : p.y, p.z);
      group.rotation.set(0, THREE.MathUtils.degToRad(p.yawDeg || 0), 0);
      group.visible = !p.hidden;

      if (isInteriorShell && !p.hidden) {
        group.updateMatrixWorld(true);
        const clearZones: GlbWorldBoxCollider[] =
          p.zone === 'cantina'
            ? [
                // Keep only the narrow north entry/exit door threshold clear (preserving corridor side walls!)
                { minX: -1.5, maxX: 0.6, minZ: -17.8, maxZ: -15.4 },
                // Keep Cantina entry hallway spawn (-2.0, -12.5) clear
                { minX: -2.6, maxX: -1.4, minZ: -13.1, maxZ: -11.9 },
                // Keep default Cantina spawn clear
                { minX: -2.6, maxX: -1.4, minZ: -7.1, maxZ: -5.9 },
              ]
            : [];
        inst.interiorWallBoxes = extractInteriorWallBoxesFromObject3D(cloned, {
          cellSize: 0.34,
          minY: 0.15,
          maxY: 2.1,
          clearZones,
        });
      } else {
        inst.interiorWallBoxes = [];
      }

      if (p.collidable && !p.hidden) {
        group.updateMatrixWorld(true);
        const worldBox = needsExactVertexBox
          ? computeExactVertexBox(cloned)
          : new THREE.Box3().setFromObject(cloned);
        if (!worldBox.isEmpty()) {
          // Slight inset so collision hugs solid walls cleanly without snagging thin roof eaves
          const padX = Math.min(0.35, (worldBox.max.x - worldBox.min.x) * 0.06);
          const padZ = Math.min(0.35, (worldBox.max.z - worldBox.min.z) * 0.06);
          inst.collider = {
            minX: worldBox.min.x + padX,
            maxX: worldBox.max.x - padX,
            minZ: worldBox.min.z + padZ,
            maxZ: worldBox.max.z - padZ,
          };
        } else {
          inst.collider = null;
        }
      } else {
        inst.collider = null;
      }
    },
    update(dt: number) {
      if (mixer && group.visible) mixer.update(dt);
    },
    dispose(opts?: { releaseGpu?: boolean }) {
      mixer?.stopAllAction();
      const releaseGpu = Boolean(opts?.releaseGpu);
      const disposedMats = new Set<THREE.Material>();
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedTexs = new Set<THREE.Texture>();
      const texKeys = [
        'map',
        'normalMap',
        'emissiveMap',
        'roughnessMap',
        'metalnessMap',
        'alphaMap',
        'aoMap',
        'bumpMap',
      ] as const;
      cloned.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        if (releaseGpu && m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
        if (m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => {
            if (mat && !disposedMats.has(mat)) {
              disposedMats.add(mat);
              if (releaseGpu) {
                const matRec = mat as unknown as Record<string, unknown>;
                for (const tk of texKeys) {
                  const t = matRec[tk];
                  if (t && t instanceof THREE.Texture && !disposedTexs.has(t)) {
                    disposedTexs.add(t);
                    const img = t.image as HTMLCanvasElement | HTMLImageElement | ImageBitmap | undefined;
                    t.dispose();
                    if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
                      img.width = 0;
                      img.height = 0;
                    } else if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
                      try {
                        img.close();
                      } catch {
                        // ignore
                      }
                    } else if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
                      try {
                        img.src = '';
                      } catch {
                        // ignore
                      }
                    }
                  }
                }
              }
              mat.dispose?.();
            }
          });
        }
      });
    },
  };

  inst.applyPlacement(placement, groundHeight);
  return inst;
}

export interface MosEisleyPackStallSpec {
  x: number;
  z: number;
  yaw: number;
}

export interface MosEisleyPackDecor {
  group: THREE.Group;
  pillarColliders: Array<{ x: number; z: number; r: number }>;
  propColliders: Array<{ x: number; z: number; r: number }>;
  stallCount: number;
  pillarCount: number;
  propCount: number;
  dispose: () => void;
}

let mosEisleyPackPromise: Promise<ParsedModelBundle | null> | null = null;

/**
 * Loads the uploaded Mos Eisley Buildings & Props GLB pack once, extracts its clean
 * low/mid-poly market canopy stalls, sandstone tower pillars, barrels, crates, tables,
 * and chairs (skipping heavy chains/food/sand backdrop planes), and places them cleanly
 * across Mos Eisley Spaceport with exact ground seating.
 */
export async function loadMosEisleyPackDecor(
  stallSpecs: readonly MosEisleyPackStallSpec[],
  url = PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL
): Promise<MosEisleyPackDecor | null> {
  if (!mosEisleyPackPromise) {
    mosEisleyPackPromise = (async (): Promise<ParsedModelBundle | null> => {
      await MeshoptDecoder.ready;
      const candidates = Array.from(
        new Set([url, ...PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS].filter(Boolean))
      );
      let lastErr: unknown = null;
      for (const candidate of candidates) {
        try {
          const bundle = await tryLoadModelUrl(candidate);
          console.info('[MosEisleyPackGLB] Loaded from', resolveModelUrl(candidate));
          return bundle;
        } catch (err) {
          lastErr = err;
          console.warn('[MosEisleyPackGLB] Candidate failed:', candidate, err);
        }
      }
      console.warn('[MosEisleyPackGLB] Mos Eisley Buildings & Props pack not available:', lastErr);
      mosEisleyPackPromise = null;
      return null;
    })();
  }
  const gltf = await mosEisleyPackPromise;
  if (!gltf) return null;

  gltf.scene.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name && !byName.has(obj.name)) {
      byName.set(obj.name, obj);
    }
  });

  // Normalize shared materials once so all instanced stalls, pillars & props use fast crisp Phong lighting
  const normalizeStaticPropMaterial = (
    raw: THREE.Material,
    isTwoSided: boolean,
    minRoughness: number
  ): THREE.Material => {
    const std = raw as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) {
      const mat = raw.clone();
      mat.side = isTwoSided ? THREE.DoubleSide : THREE.FrontSide;
      mat.needsUpdate = true;
      return mat;
    }
    const rough = Math.max(std.roughness ?? 0.85, minRoughness);
    const metal = Math.min(std.metalness ?? 0.05, 0.35);
    if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
    const specShade = THREE.MathUtils.clamp((1 - rough) * 0.42 + metal * 0.32, 0.04, 0.38);
    const specColor = new THREE.Color(specShade, specShade, specShade);
    if (std.color && metal > 0.15) {
      specColor.lerp(std.color, metal * 0.5);
    }
    return new THREE.MeshPhongMaterial({
      name: std.name,
      color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
      map: std.map ?? null,
      normalMap: std.normalMap ?? null,
      normalScale: std.normalScale ? std.normalScale.clone() : new THREE.Vector2(1, 1),
      bumpMap: std.bumpMap ?? null,
      bumpScale: std.bumpScale ?? 1,
      aoMap: std.aoMap ?? null,
      aoMapIntensity: std.aoMapIntensity ?? 1,
      emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: std.emissiveMap ?? null,
      emissiveIntensity: std.emissiveIntensity ?? 1,
      alphaMap: std.alphaMap ?? null,
      alphaTest: std.alphaTest ?? 0,
      transparent: std.transparent,
      opacity: std.opacity,
      vertexColors: std.vertexColors,
      specular: specColor,
      shininess: Math.round(THREE.MathUtils.lerp(6, 44, 1 - rough)),
      side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  };
  const ownedMaterials = new Set<THREE.Material>();
  const matCloneMap = new Map<string, THREE.Material>();
  const makePreparedClone = (src: THREE.Object3D, castShadow: boolean): THREE.Object3D => {
    const clone = src.clone(true);
    clone.matrixAutoUpdate = true;
    clone.updateMatrixWorld(true);
    // Preserve full world transform relative to gltf.scene (handles Sketchfab cm/Z-up wrappers)
    src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      const negDet = m.matrixWorld.determinant() < 0;
      const meshLabel = `${m.name || ''} ${m.parent?.name || ''}`;
      const rawMats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = rawMats.map((raw) => {
        if (!raw) return raw;
        const isTwoSided =
          negDet ||
          /cloth|tarp|tent|canopy|curtain|fabric|banner|flag|leaf|leaves|foliage|sail|awni/i.test(
            `${meshLabel} ${raw.name || ''}`
          );
        const cacheKey = `${raw.uuid}::${isTwoSided ? 2 : 0}`;
        const cached = matCloneMap.get(cacheKey);
        if (cached) return cached;
        const mat = normalizeStaticPropMaterial(raw, isTwoSided, 0.78);
        matCloneMap.set(cacheKey, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    return clone;
  };

  // Assemble a grounded sub-group from one or more RootNode sibling names (preserving relative alignment)
  const buildGroundedAssembly = (
    partNames: readonly string[],
    targetScale: number,
    castShadow: boolean
  ): THREE.Group | null => {
    const wrapper = new THREE.Group();
    const inner = new THREE.Group();
    let added = 0;
    for (const partName of partNames) {
      const src = byName.get(partName);
      if (!src) continue;
      inner.add(makePreparedClone(src, castShadow));
      added += 1;
    }
    if (added === 0) return null;
    wrapper.add(inner);
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    if (box.isEmpty()) return null;
    const ctr = new THREE.Vector3();
    box.getCenter(ctr);
    // Keep XZ centered and ground minY exactly to 0, then convert cm -> m * hero scale
    inner.position.set(-ctr.x, -box.min.y, -ctr.z);
    wrapper.scale.setScalar(targetScale);
    return wrapper;
  };

  // Check if pack uses centimeter scale (e.g. Sketchfab FBX export) so hero sizes match meters cleanly
  const samplePales = byName.get('pales') ?? byName.get('base.003') ?? byName.get('barrel1');
  let cmToMeters = 0.01;
  if (samplePales) {
    const sb = new THREE.Box3().setFromObject(samplePales);
    const ssz = new THREE.Vector3();
    sb.getSize(ssz);
    if (ssz.y < 15) cmToMeters = 1.0;
  }

  const root = new THREE.Group();
  root.name = 'mos_eisley_pack_decor';
  const pillarColliders: Array<{ x: number; z: number; r: number }> = [];
  const propColliders: Array<{ x: number; z: number; r: number }> = [];
  let stallCount = 0;
  let pillarCount = 0;
  let propCount = 0;

  // 1) Replace all 5 Mos Eisley Bazaar Market Stalls with the GLB canopy stalls + dressed props
  const stallDefs = [
    ['pales', 'cloth'],
    ['pales.001', 'cloth.001'],
  ] as const;
  stallSpecs.forEach((spec, idx) => {
    const parts = stallDefs[idx % stallDefs.length];
    const stallGroup = new THREE.Group();
    const canopy = buildGroundedAssembly(parts, cmToMeters * 1.35, true);
    if (!canopy) return;
    stallGroup.add(canopy);

    // Add lightweight authentic market counter/crate/barrel props inside the canopy footprint
    const counter = buildGroundedAssembly(
      idx % 2 === 0 ? ['small table'] : ['table.001'],
      cmToMeters * 1.15,
      false
    );
    if (counter) {
      counter.position.set(0, 0, 0.25);
      stallGroup.add(counter);
    }
    const barrel = buildGroundedAssembly(
      idx % 2 === 0 ? ['barrel1'] : ['barrel3'],
      cmToMeters * 1.35,
      false
    );
    if (barrel) {
      barrel.position.set(1.35, 0, 0.55);
      stallGroup.add(barrel);
    }
    const crate = buildGroundedAssembly(['box'], cmToMeters * 1.25, false);
    if (crate) {
      crate.position.set(-1.35, 0, 0.52);
      crate.rotation.y = 0.28;
      stallGroup.add(crate);
    }
    const bowl = buildGroundedAssembly(['big bowl'], cmToMeters * 1.1, false);
    if (bowl) {
      bowl.position.set(-0.65, 0, 1.05);
      stallGroup.add(bowl);
    }

    stallGroup.position.set(spec.x, 0, spec.z);
    stallGroup.rotation.y = spec.yaw;
    root.add(stallGroup);
    stallCount += 1;
  });

  // 2) Weathered Sandstone Tower Pillars flanking Central Plaza & Bazaar approaches
  const pillarPlacements: Array<{
    part: 'base.001' | 'base.003';
    x: number;
    z: number;
    yaw: number;
    scale: number;
  }> = [
    { part: 'base.003', x: -6.8, z: -19.2, yaw: 0.0, scale: 1.55 },
    { part: 'base.001', x: 6.8, z: -19.2, yaw: Math.PI, scale: 1.55 },
    { part: 'base.001', x: -7.4, z: 8.8, yaw: 0.4, scale: 1.4 },
    { part: 'base.003', x: 12.2, z: -3.5, yaw: -0.5, scale: 1.48 },
    { part: 'base.003', x: -13.2, z: -8.0, yaw: Math.PI / 2, scale: 1.42 },
    { part: 'base.001', x: -13.2, z: 3.8, yaw: Math.PI / 2, scale: 1.42 },
  ];
  for (const pp of pillarPlacements) {
    const pillar = buildGroundedAssembly([pp.part], cmToMeters * pp.scale, true);
    if (!pillar) continue;
    pillar.position.set(pp.x, 0, pp.z);
    pillar.rotation.y = pp.yaw;
    root.add(pillar);
    pillarColliders.push({ x: pp.x, z: pp.z, r: 0.78 });
    pillarCount += 1;
  }

  // 3) Grounded Street Prop Clusters (barrels, crates, spacer tables & chairs) tucked along plaza walls
  const propPlacements: Array<{
    part: string;
    x: number;
    z: number;
    yaw: number;
    scale: number;
    r?: number;
  }> = [
    // Near Cantina front plaza left & right aprons (keeps spawn & doorway clear!)
    { part: 'barrel1', x: -6.4, z: 4.8, yaw: 0.4, scale: 1.42, r: 0.38 },
    { part: 'barrel2', x: -7.1, z: 4.3, yaw: 1.1, scale: 1.38 },
    { part: 'box', x: 6.6, z: 4.6, yaw: -0.35, scale: 1.35, r: 0.62 },
    { part: 'barrel4', x: 7.4, z: 5.1, yaw: 0.9, scale: 1.4 },
    // West Bazaar outer corridor clusters
    { part: 'barrel3', x: -9.8, z: -8.4, yaw: 0.2, scale: 1.4 },
    { part: 'barrel4.001', x: -10.5, z: -7.7, yaw: 0.85, scale: 1.35 },
    { part: 'box', x: -9.9, z: -17.2, yaw: 0.18, scale: 1.38, r: 0.62 },
    { part: 'tub', x: -10.6, z: -16.4, yaw: 0.5, scale: 1.28 },
    // Spacer outdoor seating nook (East Plaza shade)
    { part: 'table.001', x: 7.8, z: -1.8, yaw: 0.15, scale: 1.35, r: 0.5 },
    { part: 'right chair', x: 8.6, z: -2.0, yaw: -Math.PI * 0.52, scale: 1.05 },
    { part: 'right chair.001', x: 7.0, z: -1.7, yaw: Math.PI * 0.48, scale: 1.05 },
    // North boulevard flanking props toward Dune Gate (recessed safely outside North Gate Road |x| > 5.5)
    { part: 'box', x: -6.8, z: -17.5, yaw: 0.5, scale: 1.35, r: 0.6 },
    { part: 'barrel1', x: -6.2, z: -17.9, yaw: 0.2, scale: 1.38 },
    { part: 'barrel3', x: 6.2, z: -17.4, yaw: 1.2, scale: 1.42 },
    { part: 'barrel2', x: 6.8, z: -17.0, yaw: -0.4, scale: 1.38 },
    // Southwest Gate Market cluster (tucked against West walls, strictly clear of West Cantina Lane |x - (-12.6)| > 3.2)
    { part: 'box', x: -17.2, z: 24.4, yaw: 0.35, scale: 1.4, r: 0.62 },
    { part: 'barrel4', x: -16.6, z: 25.1, yaw: 0.9, scale: 1.4 },
    { part: 'small table', x: -19.2, z: 24.0, yaw: Math.PI * 0.5, scale: 1.18 },
  ];
  for (const pr of propPlacements) {
    const obj = buildGroundedAssembly([pr.part], cmToMeters * pr.scale, false);
    if (!obj) continue;
    obj.position.set(pr.x, 0, pr.z);
    obj.rotation.y = pr.yaw;
    root.add(obj);
    if (pr.r) propColliders.push({ x: pr.x, z: pr.z, r: pr.r });
    propCount += 1;
  }

  console.info(
    `[MosEisleyPackGLB] Placed ${stallCount} market stalls, ${pillarCount} sandstone pillars, ${propCount} street props`
  );

  const dispose = () => {
    ownedMaterials.forEach((mat) => mat.dispose?.());
    ownedMaterials.clear();
  };

  return {
    group: root,
    pillarColliders,
    propColliders,
    stallCount,
    pillarCount,
    propCount,
    dispose,
  };
}

export interface MosEisleyBuildingSlotSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw?: number;
  preferCompound?: boolean;
}

export interface MosEisleyBuildingsDecor {
  group: THREE.Group;
  replacedIndices: number[];
  houseCount: number;
  compoundCount: number;
  dispose: () => void;
}

const TATOOINE_HOUSE_V2_URL = './models/mos_eisley_bldg_tatooine_styled_house_v2.glb';
const TATOOINE_COMPOUND_2_URL = './models/mos_eisley_bldg_tatooine_2.glb';
const TATOOINE_KITBASH_URL = './models/mos_eisley_bldg_tattoine_buildings_kitbash.glb';

let tatooineHousePromise: Promise<ParsedModelBundle | null> | null = null;
let tatooineCompoundPromise: Promise<ParsedModelBundle | null> | null = null;
let tatooineKitbashPromise: Promise<ParsedModelBundle | null> | null = null;

function loadKitbashBundle(): Promise<ParsedModelBundle | null> {
  if (!tatooineKitbashPromise) {
    tatooineKitbashPromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_KITBASH_URL);
        console.info('[MosEisleyKitbashGLB] Loaded kitbash:', resolveModelUrl(TATOOINE_KITBASH_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyKitbashGLB] Kitbash GLB unavailable:', err);
        tatooineKitbashPromise = null;
        return null;
      }
    })();
  }
  return tatooineKitbashPromise;
}

interface PreparedTpl {
  root: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

function buildKitbashTemplate(
  gltf: ParsedModelBundle,
  partNames: readonly string[],
  castShadow: boolean,
  matCache: Map<string, THREE.Material>,
  ownedMaterials: Set<THREE.Material>
): PreparedTpl | null {
  gltf.scene.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name && !byName.has(obj.name)) byName.set(obj.name, obj);
  });
  const inner = new THREE.Group();
  let added = 0;
  for (const name of partNames) {
    const src = byName.get(name);
    if (!src) continue;
    const clone = src.clone(true);
    clone.matrixAutoUpdate = true;
    src.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      const negDet = m.matrixWorld.determinant() < 0;
      const meshLabel = `${m.name || ''} ${m.parent?.name || ''}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        if (!raw) return raw;
        const isTwoSided =
          negDet ||
          /cloth|tarp|tent|canopy|curtain|fabric|banner|flag|leaf|leaves|foliage|sail|awni/i.test(
            `${meshLabel} ${raw.name || ''}`
          );
        const cacheKey = `${raw.uuid}::${isTwoSided ? 2 : 0}`;
        const cached = matCache.get(cacheKey);
        if (cached) return cached;
        const std = raw as THREE.MeshStandardMaterial;
        const mat = std.isMeshStandardMaterial
          ? (() => {
              const rough = Math.max(std.roughness ?? 0.85, 0.82);
              const metal = Math.min(std.metalness ?? 0.05, 0.3);
              if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
              const sp = THREE.MathUtils.clamp((1 - rough) * 0.38 + metal * 0.28, 0.04, 0.32);
              return new THREE.MeshPhongMaterial({
                name: std.name,
                color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
                map: std.map ?? null,
                normalMap: std.normalMap ?? null,
                normalScale: std.normalScale ? std.normalScale.clone() : new THREE.Vector2(1, 1),
                bumpMap: std.bumpMap ?? null,
                bumpScale: std.bumpScale ?? 1,
                aoMap: std.aoMap ?? null,
                aoMapIntensity: std.aoMapIntensity ?? 1,
                emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
                emissiveMap: std.emissiveMap ?? null,
                emissiveIntensity: std.emissiveIntensity ?? 1,
                alphaMap: std.alphaMap ?? null,
                alphaTest: std.alphaTest ?? 0,
                transparent: std.transparent,
                opacity: std.opacity,
                vertexColors: std.vertexColors,
                specular: new THREE.Color(sp, sp, sp),
                shininess: Math.round(THREE.MathUtils.lerp(6, 38, 1 - rough)),
                side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
              });
            })()
          : (() => {
              const m = raw.clone();
              m.side = isTwoSided ? THREE.DoubleSide : THREE.FrontSide;
              m.needsUpdate = true;
              return m;
            })();
        matCache.set(cacheKey, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    inner.add(clone);
    added += 1;
  }
  if (added === 0) return null;
  const pivot = new THREE.Group();
  pivot.add(inner);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  if (box.isEmpty()) return null;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  inner.position.set(-center.x, -box.min.y, -center.z);
  return { root: pivot, size, center, minY: box.min.y };
}

/**
 * Loads the uploaded Mos Eisley Buildings Pack GLBs (plus the Tatooine kitbash pack when present)
 * and populates every specified city building footprint with a varied mix of grounded,
 * proportioned Tatooine houses and compounds.
 */
export async function loadMosEisleyBuildingsDecor(
  specs: readonly MosEisleyBuildingSlotSpec[]
): Promise<MosEisleyBuildingsDecor | null> {
  if (!tatooineHousePromise) {
    tatooineHousePromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_HOUSE_V2_URL);
        console.info('[MosEisleyBuildingsGLB] Loaded house:', resolveModelUrl(TATOOINE_HOUSE_V2_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyBuildingsGLB] House GLB unavailable:', err);
        tatooineHousePromise = null;
        return null;
      }
    })();
  }
  if (!tatooineCompoundPromise) {
    tatooineCompoundPromise = (async () => {
      await MeshoptDecoder.ready;
      try {
        const bundle = await tryLoadModelUrl(TATOOINE_COMPOUND_2_URL);
        console.info('[MosEisleyBuildingsGLB] Loaded compound:', resolveModelUrl(TATOOINE_COMPOUND_2_URL));
        return bundle;
      } catch (err) {
        console.warn('[MosEisleyBuildingsGLB] Compound GLB unavailable:', err);
        tatooineCompoundPromise = null;
        return null;
      }
    })();
  }

  const [houseGltf, compoundGltf, kitbashGltf] = await Promise.all([
    tatooineHousePromise,
    tatooineCompoundPromise,
    loadKitbashBundle(),
  ]);
  if (!houseGltf && !compoundGltf && !kitbashGltf) return null;

  const ownedMaterials = new Set<THREE.Material>();
  const matCache = new Map<string, THREE.Material>();
  const prepareTemplate = (
    gltf: ParsedModelBundle,
    opts: { castShadow: boolean; skipMeshNames?: ReadonlySet<string> }
  ): PreparedTpl | null => {
    const clone = gltf.scene.clone(true);
    const matMap = new Map<string, THREE.Material>();
    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      if (opts.skipMeshNames && (opts.skipMeshNames.has(m.name) || opts.skipMeshNames.has(m.parent?.name || ''))) {
        m.visible = false;
        return;
      }
      m.castShadow = opts.castShadow;
      m.receiveShadow = true;
      const negDet = m.matrixWorld.determinant() < 0;
      const meshLabel = `${m.name || ''} ${m.parent?.name || ''}`;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        if (!raw) return raw;
        const isTwoSided =
          negDet ||
          /cloth|tarp|tent|canopy|curtain|fabric|banner|flag|leaf|leaves|foliage|sail|awni/i.test(
            `${meshLabel} ${raw.name || ''}`
          );
        const cacheKey = `${raw.uuid}::${isTwoSided ? 2 : 0}`;
        const hit = matMap.get(cacheKey);
        if (hit) return hit;
        const std = raw as THREE.MeshStandardMaterial;
        const mat = std.isMeshStandardMaterial
          ? (() => {
              const rough = Math.max(std.roughness ?? 0.85, 0.82);
              const metal = Math.min(std.metalness ?? 0.05, 0.25);
              if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
              const sp = THREE.MathUtils.clamp((1 - rough) * 0.34 + metal * 0.24, 0.04, 0.28);
              return new THREE.MeshPhongMaterial({
                name: std.name,
                color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
                map: std.map ?? null,
                normalMap: std.normalMap ?? null,
                normalScale: std.normalScale ? std.normalScale.clone() : new THREE.Vector2(1, 1),
                bumpMap: std.bumpMap ?? null,
                bumpScale: std.bumpScale ?? 1,
                aoMap: std.aoMap ?? null,
                aoMapIntensity: std.aoMapIntensity ?? 1,
                emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
                emissiveMap: std.emissiveMap ?? null,
                emissiveIntensity: std.emissiveIntensity ?? 1,
                alphaMap: std.alphaMap ?? null,
                alphaTest: std.alphaTest ?? 0,
                transparent: std.transparent,
                opacity: std.opacity,
                vertexColors: std.vertexColors,
                specular: new THREE.Color(sp, sp, sp),
                shininess: Math.round(THREE.MathUtils.lerp(6, 34, 1 - rough)),
                side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
              });
            })()
          : (() => {
              const m = raw.clone();
              m.side = isTwoSided ? THREE.DoubleSide : THREE.FrontSide;
              m.needsUpdate = true;
              return m;
            })();
        matMap.set(cacheKey, mat);
        ownedMaterials.add(mat);
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3();
    clone.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.visible) {
        box.expandByObject(m);
      }
    });
    if (box.isEmpty()) return null;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const pivot = new THREE.Group();
    clone.position.set(-center.x, -box.min.y, -center.z);
    pivot.add(clone);
    return { root: pivot, size, center, minY: box.min.y };
  };

  // Styled house v2 is ultra-light (3,812 tris); compound skips 87k-tri Object_8/Object_9 micro-towers for mobile smoothness
  const houseTpl = houseGltf ? prepareTemplate(houseGltf, { castShadow: true }) : null;
  const compoundTpl = compoundGltf
    ? prepareTemplate(compoundGltf, {
        castShadow: false,
        skipMeshNames: new Set(['Object_8', 'Object_9']),
      })
    : null;
  const kbHouse1Tpl = kitbashGltf
    ? buildKitbashTemplate(kitbashGltf, ['SW house 1a', 'SW house 1b'], true, matCache, ownedMaterials)
    : null;
  const kbHouse2Tpl = kitbashGltf
    ? buildKitbashTemplate(kitbashGltf, ['SW house 2'], true, matCache, ownedMaterials)
    : null;

  const nonCompoundPool = [houseTpl, kbHouse1Tpl, kbHouse2Tpl].filter(
    (t): t is PreparedTpl => Boolean(t)
  );

  const group = new THREE.Group();
  group.name = 'mos_eisley_buildings_pack';
  const replacedIndices: number[] = [];
  let houseCount = 0;
  let compoundCount = 0;

  specs.forEach((spec, idx) => {
    const useCompound = Boolean(spec.preferCompound && compoundTpl);
    const tpl = useCompound
      ? compoundTpl!
      : nonCompoundPool.length > 0
      ? nonCompoundPool[idx % nonCompoundPool.length]
      : compoundTpl;
    if (!tpl) return;

    const inst = tpl.root.clone(true);
    let yaw = spec.yaw ?? ((idx % 4) * Math.PI) / 2;
    const slotIsWide = spec.w >= spec.d;
    const tplIsWide = tpl.size.x >= tpl.size.z;
    if ((useCompound || tpl === kbHouse1Tpl) && slotIsWide !== tplIsWide) {
      yaw = Math.PI / 2;
    }

    // Calibrate scale directly to human door heights (target door clearance: 2.28m - 2.38m for 1.78m-1.85m player):
    // - mos_eisley_bldg_tatooine_2.glb: 2-building compound with front props has raw door lintel at y = 2.16m.
    //   Scale 1.08 sets door height to 2.33m with full-sized human crates, moisture units, and domes!
    // - mos_eisley_bldg_tatooine_styled_house_v2.glb: raw door at y = 2.26m -> scale 1.04 gives 2.35m door.
    // - Kitbash SW house 1a + 1b: raw door at y = 1.98m -> scale 1.16 gives 2.30m door.
    // - Kitbash SW house 2: raw height 1.80m -> scale 1.25 gives 2.28m door.
    let uniformScale = 1.05;
    if (tpl === compoundTpl) {
      uniformScale = 1.08;
    } else if (tpl === houseTpl) {
      uniformScale = 1.04;
    } else if (tpl === kbHouse1Tpl) {
      uniformScale = 1.16;
    } else if (tpl === kbHouse2Tpl) {
      uniformScale = 1.25;
    }

    const wrapper = new THREE.Group();
    inst.scale.setScalar(uniformScale);
    wrapper.add(inst);
    wrapper.position.set(spec.x, spec.y, spec.z);
    wrapper.rotation.y = yaw;
    group.add(wrapper);

    replacedIndices.push(idx);
    if (useCompound) compoundCount += 1;
    else houseCount += 1;
  });

  console.info(
    `[MosEisleyBuildingsGLB] Replaced ${replacedIndices.length} city buildings (${houseCount} houses across ${nonCompoundPool.length} variants, ${compoundCount} compounds)`
  );

  return {
    group,
    replacedIndices,
    houseCount,
    compoundCount,
    dispose: () => {
      ownedMaterials.forEach((mat) => mat.dispose?.());
      ownedMaterials.clear();
    },
  };
}

export interface MosEisleyKitbashDecor {
  group: THREE.Group;
  replacedAlleyIndices: number[];
  colliders: Array<{ x: number; z: number; r: number }>;
  towerCount: number;
  spireCount: number;
  archCount: number;
  tentCount: number;
  vaporatorCount: number;
  dispose: () => void;
}

/**
 * Populates Mos Eisley with the Tatooine Buildings Kitbash GLB:
 * - Replaces all 17 procedural alley houses with SW house 1a+1b / SW house 2
 * - Adds outer skyline towers (SW tower ) and vertical spires (SW structure)
 * - Adds 3 walkable street archways (swarch_low, 7.75m open span)
 * - Adds moisture vaporators (vap1_low), market tents (tent2_low + frame), and cargo crates
 */
export async function loadMosEisleyKitbashDecor(
  alleySpecs: ReadonlyArray<{ x: number; z: number; w: number; h: number; d: number; v: number }>
): Promise<MosEisleyKitbashDecor | null> {
  const gltf = await loadKitbashBundle();
  if (!gltf) return null;

  const ownedMaterials = new Set<THREE.Material>();
  const matCache = new Map<string, THREE.Material>();

  const house1Tpl = buildKitbashTemplate(gltf, ['SW house 1a', 'SW house 1b'], true, matCache, ownedMaterials);
  const house2Tpl = buildKitbashTemplate(gltf, ['SW house 2'], true, matCache, ownedMaterials);
  const towerTpl = buildKitbashTemplate(gltf, ['SW tower '], false, matCache, ownedMaterials);
  const spireTpl = buildKitbashTemplate(gltf, ['SW structure'], false, matCache, ownedMaterials);
  const archTpl = buildKitbashTemplate(gltf, ['swarch_low'], true, matCache, ownedMaterials);
  const vapTpl = buildKitbashTemplate(gltf, ['vap1_low'], true, matCache, ownedMaterials);
  const tentTpl = buildKitbashTemplate(
    gltf,
    ['tent2_low', 'props 2_e.001', 'props 2_e.002', 'props 2_e.003', 'props 2_e.004', 'props 2_e.005', 'props 2_e.006'],
    true,
    matCache,
    ownedMaterials
  );
  const crate1Tpl = buildKitbashTemplate(gltf, ['Crate1_low'], false, matCache, ownedMaterials);
  const crate2Tpl = buildKitbashTemplate(gltf, ['crate2_low'], false, matCache, ownedMaterials);

  const root = new THREE.Group();
  root.name = 'mos_eisley_kitbash_decor';
  const replacedAlleyIndices: number[] = [];
  const colliders: Array<{ x: number; z: number; r: number }> = [];
  let towerCount = 0;
  let spireCount = 0;
  let archCount = 0;
  let tentCount = 0;
  let vaporatorCount = 0;

  // 1) Replace all 17 procedural Smuggler's Alley houses with fitted kitbash dwellings
  const alleyPool = [house1Tpl, house2Tpl].filter((t): t is PreparedTpl => Boolean(t));
  if (alleyPool.length > 0) {
    alleySpecs.forEach((b, idx) => {
      const tpl = alleyPool[(b.v + idx) % alleyPool.length];
      const inst = tpl.root.clone(true);
      let yaw = ((idx % 4) * Math.PI) / 2;
      const slotIsWide = b.w >= b.d;
      const tplIsWide = tpl.size.x >= tpl.size.z;
      if (slotIsWide !== tplIsWide) yaw = Math.PI / 2;
      const rotated90 = Math.abs(Math.sin(yaw)) > 0.7;
      const targetW = rotated90 ? b.d : b.w;
      const targetD = rotated90 ? b.w : b.d;
      const sx = Math.max(0.55, Math.min(2.2, targetW / Math.max(0.1, tpl.size.x)));
      const sz = Math.max(0.55, Math.min(2.2, targetD / Math.max(0.1, tpl.size.z)));
      const baseXZ = (sx + sz) * 0.5;
      const desiredSy = b.h / Math.max(0.1, tpl.size.y);
      const sy = Math.max(baseXZ * 0.78, Math.min(baseXZ * 1.38, desiredSy));
      const wrap = new THREE.Group();
      inst.scale.set(sx, sy, sz);
      wrap.add(inst);
      wrap.position.set(b.x, 0, b.z);
      wrap.rotation.y = yaw;
      root.add(wrap);
      replacedAlleyIndices.push(idx);
    });
  }

  // 2) Outer perimeter skyline towers framing Mos Eisley from every angle (outside walls, no collision needed)
  if (towerTpl) {
    [
      { x: -99, z: -32, yaw: 0.4, scale: 0.78 },
      { x: 101, z: -32, yaw: -1.1, scale: 0.78 },
      { x: -99, z: 112, yaw: 1.9, scale: 0.78 },
      { x: 101, z: 112, yaw: -2.4, scale: 0.78 },
    ].forEach((tw) => {
      const inst = towerTpl.root.clone(true);
      inst.scale.setScalar(tw.scale);
      inst.position.set(tw.x, 0, tw.z);
      inst.rotation.y = tw.yaw;
      root.add(inst);
      towerCount += 1;
    });
  }

  // 3) Tall Tatooine spires punctuating the skyline just beyond outer walls
  if (spireTpl) {
    [
      { x: -94, z: 16, yaw: 0.2, scale: 0.68 },
      { x: 96, z: 18, yaw: -0.6, scale: 0.68 },
      { x: -50, z: 110, yaw: 1.2, scale: 0.68 },
      { x: 50, z: 110, yaw: -0.9, scale: 0.68 },
    ].forEach((sp) => {
      const inst = spireTpl.root.clone(true);
      inst.scale.setScalar(sp.scale);
      inst.position.set(sp.x, 0, sp.z);
      inst.rotation.y = sp.yaw;
      root.add(inst);
      spireCount += 1;
    });
  }

  // 4) Walkable Tatooine street archways removed as requested

  // 5) Authentic moisture vaporators flanking plaza aprons (safely clear of streets & spokes)
  if (vapTpl) {
    [
      { x: -9.2, z: -18.5, yaw: 0.3 },
      { x: 9.2, z: -18.5, yaw: -0.5 },
      { x: 17.5, z: 24.5, yaw: 0.8 },
      { x: -18.5, z: 27.5, yaw: 1.4 },
      { x: 18.5, z: 27.5, yaw: -1.1 },
      { x: -9.2, z: 48.0, yaw: 0.2 },
    ].forEach((vp) => {
      const inst = vapTpl.root.clone(true);
      inst.scale.setScalar(1.12);
      inst.position.set(vp.x, 0, vp.z);
      inst.rotation.y = vp.yaw;
      root.add(inst);
      colliders.push({ x: vp.x, z: vp.z, r: 0.65 });
      vaporatorCount += 1;
    });
  }

  // 6) Shaded Tatooine market tents on open boulevard aprons (clears Grand Bazaar Ave & radial spokes)
  if (tentTpl) {
    [
      { x: -18.5, z: 43.5, yaw: Math.PI * 0.5 },
      { x: 18.5, z: 43.5, yaw: -Math.PI * 0.5 },
      { x: -32.0, z: 74.0, yaw: 0.4 },
      { x: 32.0, z: 74.0, yaw: -0.4 },
    ].forEach((tn) => {
      const inst = tentTpl.root.clone(true);
      inst.scale.setScalar(0.95);
      inst.position.set(tn.x, 0, tn.z);
      inst.rotation.y = tn.yaw;
      root.add(inst);
      tentCount += 1;
    });
  }

  // 7) Star Wars cargo crates tucked alongside vaporators & tents (strictly outside roads)
  const cratePool = [crate1Tpl, crate2Tpl].filter((t): t is PreparedTpl => Boolean(t));
  if (cratePool.length > 0) {
    [
      { x: -10.3, z: -18.0, yaw: 0.4 },
      { x: 10.2, z: -18.1, yaw: -0.6 },
      { x: 18.2, z: 24.1, yaw: 0.9 },
      { x: -19.2, z: 27.2, yaw: 0.2 },
      { x: 19.2, z: 27.2, yaw: -0.3 },
      { x: -10.2, z: 48.5, yaw: 0.7 },
      { x: -32.8, z: 75.2, yaw: 1.1 },
      { x: 32.8, z: 75.1, yaw: -0.8 },
    ].forEach((cr, idx) => {
      const inst = cratePool[idx % cratePool.length].root.clone(true);
      inst.scale.setScalar(1.18);
      inst.position.set(cr.x, 0, cr.z);
      inst.rotation.y = cr.yaw;
      root.add(inst);
    });
  }

  console.info(
    `[MosEisleyKitbashGLB] Replaced ${replacedAlleyIndices.length} alley houses; added ${towerCount} towers, ${spireCount} spires, ${archCount} arches, ${vaporatorCount} vaporators, ${tentCount} tents`
  );

  return {
    group: root,
    replacedAlleyIndices,
    colliders,
    towerCount,
    spireCount,
    archCount,
    tentCount,
    vaporatorCount,
    dispose: () => {
      ownedMaterials.forEach((mat) => mat.dispose?.());
      ownedMaterials.clear();
    },
  };
}
