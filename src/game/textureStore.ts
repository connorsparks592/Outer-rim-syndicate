import * as THREE from 'three';
import type { TextureLibrary } from './textures';

export type TextureSlotId =
  | 'desert_sand'
  | 'cobblestone_paving'
  | 'stone_wall_arcade'
  | 'metal_floor'
  | 'metal_plating'
  | 'cargo_stripe'
  | 'cloth_fabric'
  | 'bark_wood';

export interface TextureSlotDef {
  id: TextureSlotId;
  label: string;
  subtitle: string;
  suggestedFile: string;
  texKey: keyof TextureLibrary;
  normalKey?: keyof TextureLibrary;
}

export const TEXTURE_SLOT_DEFS: readonly TextureSlotDef[] = [
  {
    id: 'desert_sand',
    label: 'Gravely Sand (Orange Desert Sand)',
    subtitle: 'Mos Eisley perimeter, Jundland Wastes & Mos Espa dunes',
    suggestedFile: 'gravely_sand.png / .jpg / .webp',
    texKey: 'desertSand',
    normalKey: 'desertSandNormal',
  },
  {
    id: 'cobblestone_paving',
    label: 'City Road & Plaza Paving',
    subtitle: 'Mos Eisley cobblestone streets, courtyards & terraces',
    suggestedFile: 'cobblestone_paving.png / .jpg / .webp',
    texKey: 'cobblestonePaving',
    normalKey: 'cobblestoneNormal',
  },
  {
    id: 'stone_wall_arcade',
    label: 'Sandstone & Adobe Walls',
    subtitle: 'Cantina exterior, arches, city blocks & sandstone formations',
    suggestedFile: 'stone_wall.png / .jpg / .webp',
    texKey: 'stoneWallArcade',
    normalKey: 'stoneWallNormal',
  },
  {
    id: 'metal_floor',
    label: 'Metal Ground, Pads & Decks',
    subtitle: 'Docking bay decks, landing pads, ramps, garage & dungeon metal floors',
    suggestedFile: 'metal_plate.png / .jpg / .webp',
    texKey: 'metalFloor',
    normalKey: 'metalFloorNormal',
  },
  {
    id: 'metal_plating',
    label: 'Durasteel Ships, Doors & Props',
    subtitle: 'Starships, blast doors, droids, vaporators & industrial frames',
    suggestedFile: 'metal_plating.png / .jpg / .webp',
    texKey: 'metalPlating',
    normalKey: 'metalPlatingNormal',
  },
  {
    id: 'cargo_stripe',
    label: 'Cargo Crates & Painted Trim',
    subtitle: 'Shipping containers, fuel drums & industrial panels',
    suggestedFile: 'cargo_stripe.png / .jpg / .webp',
    texKey: 'cargoStripe',
    normalKey: 'cargoNormal',
  },
  {
    id: 'cloth_fabric',
    label: 'Bazaar Awnings & Cloth',
    subtitle: 'Market canopies, cushions & drapery',
    suggestedFile: 'cloth_fabric.png / .jpg / .webp',
    texKey: 'clothFabric',
    normalKey: 'clothNormal',
  },
  {
    id: 'bark_wood',
    label: 'Wood, Timber & Palm Bark',
    subtitle: 'Cantina bar & tables, market posts, pallets, furniture & palm trunks',
    suggestedFile: 'wood_floor.png / .jpg / .webp',
    texKey: 'barkWood',
    normalKey: 'barkNormal',
  },
];

export interface TextureAssetMeta {
  id: string;
  name: string;
  filename: string;
  url: string;
  ext: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  addedAt: number;
}

export interface TextureManifest {
  assets: TextureAssetMeta[];
  slots: Partial<Record<TextureSlotId, string>>;
  normalSlots?: Partial<Record<TextureSlotId, string>>;
}

export interface TextureDefaultSnapshotEntry {
  colorCanvas: HTMLCanvasElement;
  normalCanvas?: HTMLCanvasElement;
}

export type TextureDefaultsSnapshot = Partial<Record<TextureSlotId, TextureDefaultSnapshotEntry>>;

export function resolveTextureUrl(url: string): string {
  if (!url) return url;
  if (/^(https?:|blob:|data:|file:)/i.test(url)) return url;
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(url, document.baseURI).href;
    } catch {
      return url;
    }
  }
  return url;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width || 512;
  c.height = src.height || 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(src, 0, 0);
  }
  return c;
}

export function snapshotTextureDefaults(tex: TextureLibrary): TextureDefaultsSnapshot {
  const snap: TextureDefaultsSnapshot = {};
  for (const def of TEXTURE_SLOT_DEFS) {
    const colorTex = tex[def.texKey] as THREE.CanvasTexture | undefined;
    const normalTex = def.normalKey ? (tex[def.normalKey] as THREE.CanvasTexture | undefined) : undefined;
    if (colorTex?.image instanceof HTMLCanvasElement) {
      snap[def.id] = {
        colorCanvas: cloneCanvas(colorTex.image),
        normalCanvas:
          normalTex?.image instanceof HTMLCanvasElement ? cloneCanvas(normalTex.image) : undefined,
      };
    }
  }
  return snap;
}

export function prepareCanvasTextureForSize(
  tex: THREE.CanvasTexture,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  let canvas = tex.image as HTMLCanvasElement | undefined;
  const hasDimensions =
    Boolean(canvas) &&
    typeof canvas!.width === 'number' &&
    typeof canvas!.height === 'number';
  const sizeChanged = !hasDimensions || canvas!.width !== targetW || canvas!.height !== targetH;
  if (sizeChanged) {
    // WebGL2 allocates immutable texStorage2D on the first rendered frame (e.g. 512x512).
    // Disposing before resizing forces Three.js to allocate fresh GPU storage at targetW x targetH
    // instead of failing gl.texSubImage2D with GL_INVALID_VALUE when async CDN images finish loading.
    tex.dispose();
  }
  if (!hasDimensions) {
    canvas = document.createElement('canvas');
    tex.image = canvas;
  }
  canvas!.width = targetW;
  canvas!.height = targetH;
  return canvas!;
}

function paintNormalImageToCanvasTexture(
  normalTex: THREE.CanvasTexture,
  img: HTMLImageElement
) {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  const targetSize = Math.min(1024, Math.max(512, Math.pow(2, Math.round(Math.log2(Math.max(srcW, srcH))))));

  const nCanvas = prepareCanvasTextureForSize(normalTex, targetSize, targetSize);
  const nCtx = nCanvas.getContext('2d');
  if (nCtx) {
    nCtx.clearRect(0, 0, targetSize, targetSize);
    nCtx.drawImage(img, 0, 0, targetSize, targetSize);
  }
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.needsUpdate = true;
}

function paintImageToCanvasTexture(
  targetTex: THREE.CanvasTexture,
  img: HTMLImageElement,
  normalTex?: THREE.CanvasTexture
) {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  const targetSize = Math.min(1024, Math.max(512, Math.pow(2, Math.round(Math.log2(Math.max(srcW, srcH))))));

  const canvas = prepareCanvasTextureForSize(targetTex, targetSize, targetSize);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, 0, 0, targetSize, targetSize);
  }
  targetTex.colorSpace = THREE.SRGBColorSpace;
  targetTex.wrapS = THREE.RepeatWrapping;
  targetTex.wrapT = THREE.RepeatWrapping;
  targetTex.needsUpdate = true;

  // Derive subtle tangent-space normal relief from luminance when no dedicated normal map is supplied
  if (normalTex && ctx) {
    const nSize = Math.min(512, targetSize);
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = nSize;
    sampleCanvas.height = nSize;
    const sCtx = sampleCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(img, 0, 0, nSize, nSize);
      const src = sCtx.getImageData(0, 0, nSize, nSize).data;
      const nCanvas = prepareCanvasTextureForSize(normalTex, nSize, nSize);
      const nCtx = nCanvas.getContext('2d');
      if (nCtx) {
        const dst = nCtx.createImageData(nSize, nSize);
        const out = dst.data;
        const lumAt = (x: number, y: number) => {
          const wx = ((x % nSize) + nSize) % nSize;
          const wy = ((y % nSize) + nSize) % nSize;
          const i = (wy * nSize + wx) * 4;
          return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
        };
        const strength = 1.65;
        for (let y = 0; y < nSize; y++) {
          for (let x = 0; x < nSize; x++) {
            const tl = lumAt(x - 1, y - 1);
            const t = lumAt(x, y - 1);
            const tr = lumAt(x + 1, y - 1);
            const l = lumAt(x - 1, y);
            const r = lumAt(x + 1, y);
            const bl = lumAt(x - 1, y + 1);
            const b = lumAt(x, y + 1);
            const br = lumAt(x + 1, y + 1);
            const dX = tr + 2 * r + br - (tl + 2 * l + bl);
            const dY = bl + 2 * b + br - (tl + 2 * t + tr);
            let nx = -dX * strength;
            let ny = -dY * strength;
            let nz = 1.0;
            const inv = 1 / Math.hypot(nx, ny, nz);
            nx *= inv;
            ny *= inv;
            nz *= inv;
            const o = (y * nSize + x) * 4;
            out[o] = Math.round((nx * 0.5 + 0.5) * 255);
            out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            out[o + 3] = 255;
          }
        }
        nCtx.putImageData(dst, 0, 0);
        normalTex.needsUpdate = true;
      }
    }
  }
}

export function restoreTextureSlotDefault(
  tex: TextureLibrary,
  slot: TextureSlotId,
  defaults: TextureDefaultsSnapshot
) {
  const def = TEXTURE_SLOT_DEFS.find((d) => d.id === slot);
  const snap = defaults[slot];
  if (!def || !snap) return;
  const targetTex = tex[def.texKey] as THREE.CanvasTexture | undefined;
  if (targetTex) {
    const canvas = prepareCanvasTextureForSize(
      targetTex,
      snap.colorCanvas.width,
      snap.colorCanvas.height
    );
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(snap.colorCanvas, 0, 0);
    }
    if (slot === 'desert_sand') {
      targetTex.userData.useCustomAlbedo = false;
    }
    delete targetTex.userData.__appliedTextureUrl;
    delete targetTex.userData.__pendingTextureUrl;
    targetTex.needsUpdate = true;
  }
  if (def.normalKey && snap.normalCanvas) {
    const nTex = tex[def.normalKey] as THREE.CanvasTexture | undefined;
    if (nTex) {
      const nCanvas = prepareCanvasTextureForSize(
        nTex,
        snap.normalCanvas.width,
        snap.normalCanvas.height
      );
      const nCtx = nCanvas.getContext('2d');
      if (nCtx) {
        nCtx.clearRect(0, 0, nCanvas.width, nCanvas.height);
        nCtx.drawImage(snap.normalCanvas, 0, 0);
      }
      delete nTex.userData.__appliedTextureUrl;
      delete nTex.userData.__pendingTextureUrl;
      nTex.needsUpdate = true;
    }
  }
}

function withCacheVersion(url: string, version?: number): string {
  const resolved = resolveTextureUrl(url);
  if (/^(data:|blob:)/i.test(resolved)) return resolved;
  const sep = resolved.includes('?') ? '&' : '?';
  return `${resolved}${sep}v=${version || Date.now()}`;
}

export async function applyTextureManifestToLibrary(
  tex: TextureLibrary,
  manifest: TextureManifest,
  defaults: TextureDefaultsSnapshot
): Promise<void> {
  const assetById = new Map(manifest.assets.map((a) => [a.id, a]));
  const tasks: Promise<void>[] = [];

  for (const def of TEXTURE_SLOT_DEFS) {
    const assetId = manifest.slots[def.id];
    const asset = assetId ? assetById.get(assetId) : undefined;
    const normalAssetId = manifest.normalSlots?.[def.id];
    const normalAsset = normalAssetId ? assetById.get(normalAssetId) : undefined;

    if (!asset?.url) {
      restoreTextureSlotDefault(tex, def.id, defaults);
      continue;
    }
    const targetTex = tex[def.texKey] as THREE.CanvasTexture | undefined;
    if (!targetTex) continue;
    const normalTex = def.normalKey ? (tex[def.normalKey] as THREE.CanvasTexture | undefined) : undefined;
    const fullUrl = withCacheVersion(asset.url, asset.addedAt);
    const applyKey = `${fullUrl}|${normalAsset?.url || ''}`;
    if (
      targetTex.userData.__appliedTextureUrl !== applyKey &&
      targetTex.userData.__pendingTextureUrl !== applyKey
    ) {
      targetTex.userData.__pendingTextureUrl = applyKey;
      tasks.push(
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (targetTex.userData.__pendingTextureUrl !== applyKey) {
              resolve();
              return;
            }
            paintImageToCanvasTexture(targetTex, img, normalAsset ? undefined : normalTex);
            if (def.id === 'desert_sand') {
              targetTex.userData.useCustomAlbedo = true;
            }
            targetTex.userData.__appliedTextureUrl = applyKey;
            delete targetTex.userData.__pendingTextureUrl;
            resolve();
          };
          img.onerror = () => {
            if (targetTex.userData.__pendingTextureUrl === applyKey) {
              delete targetTex.userData.__pendingTextureUrl;
            }
            console.warn('[Textures] Failed to load custom texture:', fullUrl);
            resolve();
          };
          img.src = fullUrl;
        })
      );
    }

    if (normalAsset?.url && normalTex) {
      const fullNormalUrl = withCacheVersion(normalAsset.url, normalAsset.addedAt);
      if (
        normalTex.userData.__appliedTextureUrl !== fullNormalUrl &&
        normalTex.userData.__pendingTextureUrl !== fullNormalUrl
      ) {
        normalTex.userData.__pendingTextureUrl = fullNormalUrl;
        tasks.push(
          new Promise<void>((resolve) => {
            const nImg = new Image();
            nImg.crossOrigin = 'anonymous';
            nImg.onload = () => {
              if (normalTex.userData.__pendingTextureUrl !== fullNormalUrl) {
                resolve();
                return;
              }
              paintNormalImageToCanvasTexture(normalTex, nImg);
              normalTex.userData.__appliedTextureUrl = fullNormalUrl;
              delete normalTex.userData.__pendingTextureUrl;
              resolve();
            };
            nImg.onerror = () => {
              if (normalTex.userData.__pendingTextureUrl === fullNormalUrl) {
                delete normalTex.userData.__pendingTextureUrl;
              }
              console.warn('[Textures] Failed to load custom normal map:', fullNormalUrl);
              resolve();
            };
            nImg.src = fullNormalUrl;
          })
        );
      }
    }
  }

  await Promise.all(tasks);
}

export interface DiskTextureResponse extends TextureManifest {
  writable?: boolean;
}

export const DEFAULT_BUNDLED_TEXTURE_MANIFEST: TextureManifest = {
  assets: [
    {
      id: 'tex_gravelly_sand_diff_2k',
      name: 'gravelly sand diff 2k',
      filename: 'gravelly_sand_diff_2k.jpg',
      url: './textures/gravelly_sand_diff_2k.jpg',
      ext: 'jpg',
      sizeBytes: 4402825,
      addedAt: 1798391649910,
    },
    {
      id: 'tex_worn_brick_floor_diff_2k',
      name: 'worn brick floor diff 2k',
      filename: 'worn_brick_floor_diff_2k.jpg',
      url: './textures/worn_brick_floor_diff_2k.jpg',
      ext: 'jpg',
      sizeBytes: 3211102,
      addedAt: 1798392065252,
    },
    {
      id: 'tex_metal_plate_diff_2k',
      name: 'metal plate diff 2k',
      filename: 'metal_plate_diff_2k.jpg',
      url: './textures/metal_plate_diff_2k.jpg',
      ext: 'jpg',
      sizeBytes: 2670774,
      addedAt: 1798393040872,
    },
    {
      id: 'tex_old_sandstone_02_diff_2k',
      name: 'old sandstone 02 diff 2k',
      filename: 'old_sandstone_02_diff_2k.jpg',
      url: './textures/old_sandstone_02_diff_2k.jpg',
      ext: 'jpg',
      sizeBytes: 3149934,
      addedAt: 1798392578189,
    },
    {
      id: 'tex_wood_floor_worn_diff_2k',
      name: 'wood floor worn diff 2k',
      filename: 'wood_floor_worn_diff_2k.jpg',
      url: './textures/wood_floor_worn_diff_2k.jpg',
      ext: 'jpg',
      sizeBytes: 2531019,
      addedAt: 1798393035734,
    },
  ],
  slots: {
    desert_sand: 'tex_gravelly_sand_diff_2k',
    cobblestone_paving: 'tex_worn_brick_floor_diff_2k',
    metal_floor: 'tex_metal_plate_diff_2k',
    stone_wall_arcade: 'tex_old_sandstone_02_diff_2k',
    bark_wood: 'tex_wood_floor_worn_diff_2k',
  },
  normalSlots: {},
};

export async function fetchDiskTextureManifest(): Promise<DiskTextureResponse> {
  try {
    const res = await fetch('./api/textures', { cache: 'no-store' });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        const data = (await res.json()) as TextureManifest;
        return {
          assets: Array.isArray(data.assets) ? data.assets : [],
          slots: data.slots && typeof data.slots === 'object' ? data.slots : {},
          normalSlots: data.normalSlots && typeof data.normalSlots === 'object' ? data.normalSlots : {},
          writable: true,
        };
      }
    }
  } catch {
    // static / APK fallback below
  }

  try {
    const staticRes = await fetch(resolveTextureUrl('./textures/manifest.json'), { cache: 'no-store' });
    if (staticRes.ok) {
      const ct = (staticRes.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html')) {
        const data = (await staticRes.json()) as TextureManifest;
        const rawAssets = Array.isArray(data.assets) ? data.assets : [];
        const rawSlots = data.slots && typeof data.slots === 'object' ? data.slots : {};
        const mergedAssetsById = new Map<string, TextureAssetMeta>();
        for (const a of DEFAULT_BUNDLED_TEXTURE_MANIFEST.assets) {
          mergedAssetsById.set(a.id, { ...a });
        }
        for (const a of rawAssets) {
          if (a?.id) mergedAssetsById.set(a.id, a);
        }
        return {
          assets: Array.from(mergedAssetsById.values()),
          slots: { ...DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots, ...rawSlots },
          normalSlots: {
            ...(DEFAULT_BUNDLED_TEXTURE_MANIFEST.normalSlots ?? {}),
            ...(data.normalSlots && typeof data.normalSlots === 'object' ? data.normalSlots : {}),
          },
          writable: false,
        };
      }
    }
  } catch {
    // ignore and use bundled fallback below
  }

  return {
    assets: DEFAULT_BUNDLED_TEXTURE_MANIFEST.assets.map((a) => ({ ...a })),
    slots: { ...DEFAULT_BUNDLED_TEXTURE_MANIFEST.slots },
    normalSlots: { ...(DEFAULT_BUNDLED_TEXTURE_MANIFEST.normalSlots ?? {}) },
    writable: false,
  };
}

const TEXTURE_CHUNK_THRESHOLD_BYTES = 6 * 1024 * 1024;
const TEXTURE_CHUNK_SIZE_BYTES = 6 * 1024 * 1024;

async function readTextureUploadErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      // plain text / HTML proxy error
    }
    return text.slice(0, 180).trim() || fallback;
  } catch {
    return fallback;
  }
}

export async function uploadPermanentTexture(
  fileOrBlob: File | Blob,
  slotOrOpts?: TextureSlotId | { filename?: string; slot?: TextureSlotId; role?: 'albedo' | 'normal' | 'utility' },
  onProgress?: (pct: number) => void
): Promise<{ asset: TextureAssetMeta; manifest: TextureManifest }> {
  const opts = typeof slotOrOpts === 'string' ? { slot: slotOrOpts } : slotOrOpts ?? {};
  const filename =
    opts.filename ||
    (typeof File !== 'undefined' && fileOrBlob instanceof File ? fileOrBlob.name : 'texture.png');
  const displayName = filename.replace(/\.(png|jpe?g|webp|bmp|zip)$/i, '');
  const metaPayload = {
    filename,
    name: displayName,
    slot: opts.slot || undefined,
    role: opts.role || undefined,
  };

  if (fileOrBlob.size <= TEXTURE_CHUNK_THRESHOLD_BYTES) {
    const buf = await fileOrBlob.arrayBuffer();
    const metaHeader = encodeURIComponent(JSON.stringify(metaPayload));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', './api/textures/upload');
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('X-Texture-Meta', metaHeader);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0 && onProgress) {
          onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            ok?: boolean;
            error?: string;
            asset?: TextureAssetMeta;
            manifest?: TextureManifest;
          };
          if (xhr.status >= 200 && xhr.status < 300 && parsed.ok && parsed.asset && parsed.manifest) {
            onProgress?.(100);
            resolve({ asset: parsed.asset, manifest: parsed.manifest });
          } else {
            reject(new Error(parsed.error || `Upload failed (HTTP ${xhr.status}).`));
          }
        } catch {
          reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error while uploading texture.'));
      xhr.send(buf);
    });
  }

  // Chunked upload for large 4K/8K textures (>6 MB) so Cloud Run reverse-proxy caps never reject it
  const initRes = await fetch('./api/textures/upload/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      totalSize: fileOrBlob.size,
      meta: metaPayload,
    }),
  });
  if (!initRes.ok) {
    throw new Error(await readTextureUploadErrorMessage(initRes, `Texture upload init failed (${initRes.status})`));
  }
  const initJson = (await initRes.json()) as { uploadId?: string };
  const uploadId = initJson.uploadId;
  if (!uploadId) {
    throw new Error('Server did not return a texture upload session ID.');
  }

  try {
    let offset = 0;
    while (offset < fileOrBlob.size) {
      const end = Math.min(fileOrBlob.size, offset + TEXTURE_CHUNK_SIZE_BYTES);
      const chunk = fileOrBlob.slice(offset, end);
      let chunkOk = false;
      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 3 && !chunkOk; attempt++) {
        try {
          const chunkRes = await fetch(
            `./api/textures/upload/chunk/${encodeURIComponent(uploadId)}?offset=${offset}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: chunk,
            }
          );
          if (!chunkRes.ok) {
            const errMsg = await readTextureUploadErrorMessage(
              chunkRes,
              `Texture chunk upload failed (${chunkRes.status})`
            );
            if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429) {
              throw new Error(errMsg);
            }
            lastErr = new Error(errMsg);
          } else {
            chunkOk = true;
          }
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error('Texture chunk network error');
          if (lastErr.message.includes('Unsupported image format') || lastErr.message.includes('Upload session')) {
            throw lastErr;
          }
        }
      }
      if (!chunkOk) {
        throw lastErr || new Error('Texture chunk upload failed.');
      }
      offset = end;
      onProgress?.(Math.min(99, Math.round((offset / fileOrBlob.size) * 100)));
    }

    const completeRes = await fetch(`./api/textures/upload/complete/${encodeURIComponent(uploadId)}`, {
      method: 'POST',
    });
    if (!completeRes.ok) {
      throw new Error(await readTextureUploadErrorMessage(completeRes, `Texture finalize failed (${completeRes.status})`));
    }
    const body = (await completeRes.json()) as {
      ok?: boolean;
      error?: string;
      asset?: TextureAssetMeta;
      manifest?: TextureManifest;
    };
    if (!body.ok || !body.asset || !body.manifest) {
      throw new Error(body.error || 'Failed to finalize texture upload.');
    }
    onProgress?.(100);
    return { asset: body.asset, manifest: body.manifest };
  } catch (err) {
    void fetch(`./api/textures/upload/chunk/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }
}

export async function updateDiskTextureSlot(
  slot: TextureSlotId,
  assetId: string | null
): Promise<TextureManifest> {
  const res = await fetch('./api/textures/slot', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot, assetId }),
  });
  const parsed = (await res.json()) as { ok?: boolean; error?: string; manifest?: TextureManifest };
  if (!res.ok || !parsed.ok || !parsed.manifest) {
    throw new Error(parsed.error || 'Failed to update texture slot.');
  }
  return parsed.manifest;
}

export async function deleteDiskTexture(id: string): Promise<TextureManifest> {
  const res = await fetch(`./api/textures/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const parsed = (await res.json()) as { ok?: boolean; error?: string; manifest?: TextureManifest };
  if (!res.ok || !parsed.ok || !parsed.manifest) {
    throw new Error(parsed.error || 'Failed to delete texture.');
  }
  return parsed.manifest;
}
