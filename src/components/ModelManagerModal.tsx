import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  encodeExternalClipRef,
  GLB_CHARACTER_SLOT_LABELS,
  type CanonicalModelSlot,
  type GlbAssetMeta,
  type GlbCategory,
  type GlbCharacterSlot,
  type GlbClipRole,
  type GlbManifest,
  type GlbSlotAssignment,
  type GlbZonePlacement,
  type PermanentDiskStatus,
} from '../game/glbStore';
import {
  TEXTURE_SLOT_DEFS,
  resolveTextureUrl,
  type TextureAssetMeta,
  type TextureManifest,
  type TextureSlotId,
} from '../game/textureStore';

export interface ModelUploadWireTarget {
  slot: GlbCharacterSlot;
  role: GlbClipRole | 'auto';
}

export interface ModelManagerModalProps {
  open: boolean;
  onClose: () => void;
  currentZone: string;
  currentZoneLabel: string;
  assets: GlbAssetMeta[];
  manifest: GlbManifest;
  uploading: boolean;
  uploadStatus?: string | null;
  errorText: string | null;
  onUploadFile: (files: File | File[], category: GlbCategory, wireTarget?: ModelUploadWireTarget) => void;
  onChangeAssetCategory: (assetId: string, category: GlbCategory) => void;
  onDeleteAsset: (assetId: string) => void;
  onUpdateSlot: (slot: GlbCharacterSlot, assignment: GlbSlotAssignment | null) => void;
  onPlaceInCurrentZone: (assetId: string) => void;
  onUpdatePlacement: (id: string, patch: Partial<GlbZonePlacement>) => void;
  onDuplicatePlacement: (id: string) => void;
  onDeletePlacement: (id: string) => void;
  onSnapPlacementToGround: (id: string) => void;
  customCharacterName?: string | null;
  onResetCharacterToDefault?: () => void;
  diskStatus?: PermanentDiskStatus | null;
  onUploadCanonical?: (files: File | File[], slot: CanonicalModelSlot) => void;
  onSyncIdbCharacterToDisk?: () => void;
  initialTab?: 'library' | 'characters' | 'world' | 'textures';
  textureManifest: TextureManifest;
  texturesWritable: boolean;
  onUploadTexture: (files: File[], slot?: TextureSlotId) => void;
  onAssignTextureSlot: (slot: TextureSlotId, assetId: string | null) => void;
  onDeleteTexture: (assetId: string) => void;
}

const CLIP_ROLES: Array<{ key: GlbClipRole; label: string }> = [
  { key: 'idle', label: 'Idle (Rifle Idle 1)' },
  { key: 'idle_2', label: 'Idle Fidget 2 (Rifle Idle 2)' },
  { key: 'idle_3', label: 'Idle Fidget 3 (Rifle Idle 3)' },
  { key: 'aim', label: 'Aim (Idle)' },
  { key: 'walk', label: 'Walk Forward' },
  { key: 'walk_left', label: 'Walk Left' },
  { key: 'walk_right', label: 'Walk Right' },
  { key: 'walk_back', label: 'Walk / Run Back' },
  { key: 'run', label: 'Sprint Forward' },
  { key: 'run_left', label: 'Sprint Left' },
  { key: 'run_right', label: 'Sprint Right' },
  { key: 'crouch_idle', label: 'Crouch Idle' },
  { key: 'crouch_aim', label: 'Crouch Aim' },
  { key: 'crouch_walk', label: 'Crouch Walk' },
  { key: 'jump', label: 'Jump Loop' },
  { key: 'death', label: 'Death / Downed' },
  { key: 'fire', label: 'Firing Recoil' },
  { key: 'start_run', label: 'Start Run' },
  { key: 'walk_to_stop', label: 'Walk To Stop' },
  { key: 'aim_to_down', label: 'Aim To Down' },
  { key: 'talk', label: 'Talk / Wave' },
];

const ALL_SLOTS: GlbCharacterSlot[] = [
  'player',
  'r2d2',
  'at_st',
  'npc_sullustan',
  'npc_female',
  'npc_twilek',
  'npc_bounty_hunter',
  'npc_merchant',
  'npc_dockworker',
  'npc_spacer',
  'npc_guard',
  'npc_droid',
];

function formatBytes(bytes: number): string {
  if (bytes <= 0) return 'Bundled';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ModelManagerModal({
  open,
  onClose,
  currentZone,
  currentZoneLabel,
  assets,
  manifest,
  uploading,
  uploadStatus,
  errorText,
  onUploadFile,
  onChangeAssetCategory,
  onDeleteAsset,
  onUpdateSlot,
  onPlaceInCurrentZone,
  onUpdatePlacement,
  onDuplicatePlacement,
  onDeletePlacement,
  onSnapPlacementToGround,
  customCharacterName,
  onResetCharacterToDefault,
  diskStatus,
  onUploadCanonical,
  onSyncIdbCharacterToDisk,
  initialTab,
  textureManifest,
  texturesWritable,
  onUploadTexture,
  onAssignTextureSlot,
  onDeleteTexture,
}: ModelManagerModalProps) {
  const [tab, setTab] = useState<'library' | 'characters' | 'world' | 'textures'>(initialTab || 'library');
  const [uploadCategory, setUploadCategory] = useState<GlbCategory>('character');
  const [dragActive, setDragActive] = useState(false);
  const [textureDragActive, setTextureDragActive] = useState(false);
  const [textureUploadSlot, setTextureUploadSlot] = useState<'auto' | 'none' | TextureSlotId>('auto');
  const [activeSlot, setActiveSlot] = useState<GlbCharacterSlot>('player');
  const [wireRole, setWireRole] = useState<GlbClipRole | 'auto'>('auto');
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const animQuickInputRef = useRef<HTMLInputElement | null>(null);
  const animWireInputRef = useRef<HTMLInputElement | null>(null);
  const textureLibraryInputRef = useRef<HTMLInputElement | null>(null);
  const playerCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const blasterCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const r2d2CanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const cantinaCanonicalInputRef = useRef<HTMLInputElement | null>(null);
  const mosEisleyPackInputRef = useRef<HTMLInputElement | null>(null);
  const mosEisleyBuildingsInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const uniqueAssets = useMemo(() => {
    const seen = new Set<string>();
    return assets.filter((a) => {
      if (!a?.id || seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  }, [assets]);

  const zonePlacements = useMemo(() => {
    const seen = new Set<string>();
    return manifest.placements.filter((p) => {
      if (!p?.id || p.zone !== currentZone || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [manifest.placements, currentZone]);

  if (!open) return null;

  const propOrBuildingAssets = uniqueAssets.filter(
    (a) => a.category === 'prop' || a.category === 'building'
  );
  const meshCharacterAssets = uniqueAssets.filter(
    (a) => a.category !== 'animation' || a.triangles > 0
  );
  const slotCfg = manifest.slots[activeSlot] ?? null;
  const slotAsset = slotCfg ? uniqueAssets.find((a) => a.id === slotCfg.assetId) ?? null : null;
  const externalAnimAssets = uniqueAssets.filter(
    (a) => a.id !== slotCfg?.assetId && a.clipNames.length > 0
  );

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(Array.from(files), uploadCategory);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleQuickAnimFile = (files: FileList | null, wire?: ModelUploadWireTarget) => {
    if (!files || files.length === 0) return;
    onUploadFile(Array.from(files), 'animation', wire);
    if (animQuickInputRef.current) animQuickInputRef.current.value = '';
    if (animWireInputRef.current) animWireInputRef.current.value = '';
  };

  const handleDownloadAsset = async (asset: GlbAssetMeta) => {
    const filename =
      asset.filename ||
      asset.url?.split('/').pop()?.split('?')[0] ||
      `${asset.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}.${asset.format || 'glb'}`;
    setDownloadError(null);
    setDownloadingAssetId(asset.id);
    try {
      const apiUrl = `./api/models/download/${encodeURIComponent(filename)}`;
      let res = await fetch(apiUrl, { cache: 'no-store' });
      const apiCt = (res.headers.get('content-type') || '').toLowerCase();
      if ((!res.ok || apiCt.includes('text/html')) && asset.url) {
        res = await fetch(asset.url, { cache: 'no-store' });
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading ${filename}`);
      }
      if (ct.includes('text/html')) {
        throw new Error('Server returned HTML instead of the model binary.');
      }
      const blob = await res.blob();
      if (blob.size < 16) {
        throw new Error('Downloaded file was empty.');
      }
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 15000);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : `Failed to download ${filename}`);
    } finally {
      setDownloadingAssetId(null);
    }
  };

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-2 sm:p-4 safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Models and Animations Manager"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[740px] max-h-[88%] flex flex-col bg-[#120b07]/97 border-2 border-amber-600/85 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-amber-800/70 bg-[#0d0805]">
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wide text-amber-300">
              Models &amp; Textures (.glb / .fbx / .usdz / .png)
            </div>
            <div className="text-[10px] font-hud-mono text-amber-400/75 truncate">
              Characters, static USDZ props, FBX animations &amp; world textures · Zone: {currentZoneLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs font-hud-mono border border-amber-600/70 bg-[#1e130c] hover:bg-amber-900/60 text-amber-200 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 flex flex-wrap sm:flex-nowrap border-b border-amber-800/60 bg-[#160e09]">
          {(
            [
              { id: 'library', label: `Models (${uniqueAssets.length})` },
              { id: 'characters', label: 'Characters & NPCs' },
              { id: 'world', label: `Props (${zonePlacements.length})` },
              { id: 'textures', label: `Textures (${textureManifest.assets.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 px-2 text-[11px] sm:text-xs font-bold tracking-wide border-r border-amber-900/50 last:border-r-0 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-amber-700/80 text-white'
                  : 'text-amber-200/80 hover:bg-amber-900/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto modal-scroll p-3 sm:p-4 space-y-3">
          {uploadStatus && (
            <div className="px-3 py-2 text-xs font-hud-mono bg-cyan-950/80 border border-cyan-500/70 text-cyan-100">
              {uploadStatus}
            </div>
          )}
          {errorText && (
            <div className="px-3 py-2 text-xs bg-red-950/80 border border-red-500/70 text-red-100">
              {errorText}
            </div>
          )}

          {/* TAB 1: LIBRARY */}
          {tab === 'library' && (
            <div className="space-y-3">
              {onUploadCanonical && (
                <div className="p-3 border border-emerald-600/70 bg-[#0d1511]/95 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-200 tracking-wide">
                      Permanent Game Files (public/models/)
                    </div>
                    <div className="text-[10px] font-hud-mono text-emerald-200/75">
                      {diskStatus
                        ? 'Upload .glb, .fbx, or .zip files here on the Dev App URL (the web code tree cannot move model binaries directly)'
                        : 'Read-only build — open the Dev App URL and upload here to save into public/models/'}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        {
                          slot: 'player' as const,
                          label: 'Stormtrooper (Player)',
                          file: 'ue4_storm_trooper_rigged__game_ready.glb',
                          saved: diskStatus?.player ?? null,
                          ref: playerCanonicalInputRef,
                        },
                        {
                          slot: 'blaster' as const,
                          label: 'E-11 Blaster',
                          file: 'star_wars_blaster_e-11_free.glb',
                          saved: diskStatus?.blaster ?? null,
                          ref: blasterCanonicalInputRef,
                        },
                        {
                          slot: 'r2d2' as const,
                          label: 'R2-D2 (Astromech Droid)',
                          file:
                            diskStatus?.r2d2Filename
                              ? diskStatus.r2d2Filename
                              : 'r2d2_astromech.fbx (or .glb / .zip with textures)',
                          saved: diskStatus ? Boolean(diskStatus.r2d2) : null,
                          ref: r2d2CanonicalInputRef,
                          multiple: true,
                          uploadLabel: 'Upload .fbx / .glb',
                          replaceLabel: 'Replace Model',
                        },
                        {
                          slot: 'cantina' as const,
                          label: 'Mos Eisley Cantina',
                          file: 'mos_eisley_cantina_star_wars.glb',
                          saved: diskStatus?.cantina ?? null,
                          ref: cantinaCanonicalInputRef,
                          multiple: false,
                          uploadLabel: 'Upload .glb',
                          replaceLabel: 'Replace .glb',
                        },
                        {
                          slot: 'mos_eisley_pack' as const,
                          label: 'Mos Eisley Market & Props',
                          file:
                            diskStatus?.mosEisleyPackFiles && diskStatus.mosEisleyPackFiles.length > 0
                              ? `${diskStatus.mosEisleyPackFiles.length} saved: ${diskStatus.mosEisleyPackFiles
                                  .slice(0, 2)
                                  .join(', ')}${diskStatus.mosEisleyPackFiles.length > 2 ? '…' : ''}`
                              : 'mos_eisley_buildings_props.glb (or .zip / multiple .glb)',
                          saved: diskStatus ? Boolean(diskStatus.mosEisleyPack) : null,
                          ref: mosEisleyPackInputRef,
                          multiple: true,
                          uploadLabel: 'Upload Pack',
                          replaceLabel: 'Replace Pack',
                        },
                        {
                          slot: 'mos_eisley_buildings' as const,
                          label: 'Mos Eisley Buildings Pack',
                          file:
                            diskStatus?.mosEisleyBuildingsFiles &&
                            diskStatus.mosEisleyBuildingsFiles.length > 0
                              ? `${diskStatus.mosEisleyBuildingsFiles.length} saved: ${diskStatus.mosEisleyBuildingsFiles
                                  .slice(0, 2)
                                  .join(', ')}${
                                  diskStatus.mosEisleyBuildingsFiles.length > 2 ? '…' : ''
                                }`
                              : 'mos_eisley_buildings.glb (or .zip / multiple .glb)',
                          saved: diskStatus ? Boolean(diskStatus.mosEisleyBuildings) : null,
                          ref: mosEisleyBuildingsInputRef,
                          multiple: true,
                          uploadLabel: 'Upload Pack',
                          replaceLabel: 'Replace Pack',
                        },
                      ] as Array<{
                        slot: CanonicalModelSlot;
                        label: string;
                        file: string;
                        saved: boolean | null;
                        ref: React.RefObject<HTMLInputElement | null>;
                        multiple?: boolean;
                        uploadLabel?: string;
                        replaceLabel?: string;
                      }>
                    ).map((row) => (
                      <div
                        key={row.slot}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 border border-emerald-800/60 bg-[#090f0c]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-amber-50 truncate">
                              {row.label}
                            </span>
                            {row.saved === true ? (
                              <span className="text-[10px] font-hud-mono font-bold uppercase px-1.5 py-0.5 bg-emerald-900/90 border border-emerald-400/80 text-emerald-200">
                                SAVED
                              </span>
                            ) : row.saved === false ? (
                              <span className="text-[10px] font-hud-mono font-bold uppercase px-1.5 py-0.5 bg-red-950/90 border border-red-400/80 text-red-200">
                                MISSING
                              </span>
                            ) : (
                              <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-zinc-800 border border-zinc-500/70 text-zinc-200">
                                READ-ONLY
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-200/55 truncate mt-0.5">
                            {row.file}
                          </div>
                        </div>
                        <label
                          className={`relative shrink-0 px-2.5 py-1.5 text-[11px] font-bold border inline-flex items-center justify-center select-none ${
                            uploading
                              ? 'opacity-50 pointer-events-none'
                              : 'cursor-pointer'
                          } ${
                            row.saved === false
                              ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white'
                              : 'bg-[#172820] hover:bg-emerald-800/80 border-emerald-500/70 text-emerald-100'
                          }`}
                        >
                          <input
                            ref={row.ref}
                            type="file"
                            multiple={Boolean(row.multiple)}
                            disabled={uploading}
                            className="sr-only"
                            onChange={(e) => {
                              const selected = e.target.files ? Array.from(e.target.files) : [];
                              e.target.value = '';
                              if (selected.length > 0) {
                                onUploadCanonical(row.multiple ? selected : selected[0], row.slot);
                              }
                            }}
                          />
                          {row.saved === true
                            ? row.replaceLabel || 'Replace .glb'
                            : row.uploadLabel || 'Upload .glb'}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
                className={`p-3 sm:p-4 border-2 border-dashed text-center transition-colors ${
                  dragActive
                    ? 'border-amber-300 bg-amber-900/35'
                    : 'border-amber-700/70 bg-[#1a110b]'
                }`}
              >
                <div className="text-xs font-bold text-amber-200 mb-2">
                  Add .glb, .fbx, .usdz, or .zip models &amp; animation packs permanently (public/models/)
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as GlbCategory)}
                    className="px-2 py-1.5 text-xs bg-[#0e0906] border border-amber-700/70 text-amber-100"
                  >
                    <option value="character">Category: Character / NPC / R2-D2</option>
                    <option value="animation">Category: Animation Clip / Pack (.fbx/.zip)</option>
                    <option value="prop">Category: Prop / Droid / Vehicle</option>
                    <option value="building">Category: Building / Architecture</option>
                  </select>
                  {/* Omit accept attribute and use native <label> + sr-only <input> so iOS/Android/iframe pickers always open reliably */}
                  <label
                    className={`relative px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-500 border border-amber-300 text-white inline-flex items-center justify-center select-none ${
                      uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      disabled={uploading}
                      onChange={(e) => handleFiles(e.target.files)}
                      className="sr-only"
                    />
                    {uploading ? 'Importing Files...' : 'Choose .glb / .fbx / .usdz / .zip'}
                  </label>
                  <label
                    className={`relative px-3 py-1.5 text-xs font-bold bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/80 text-cyan-50 inline-flex items-center justify-center select-none ${
                      uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      ref={animQuickInputRef}
                      type="file"
                      multiple
                      disabled={uploading}
                      onChange={(e) => handleQuickAnimFile(e.target.files)}
                      className="sr-only"
                    />
                    Load .fbx / .zip Pack
                  </label>
                  {onResetCharacterToDefault && (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={onResetCharacterToDefault}
                      className="px-3 py-1.5 text-xs font-bold bg-red-950/90 hover:bg-red-800 disabled:opacity-50 border border-red-400/80 text-red-100 cursor-pointer"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>
                <div className="text-[10px] text-amber-200/75 mt-2">
                  {customCharacterName ? (
                    <span className="text-emerald-300 font-hud-mono">
                      Active IndexedDB Character Override: {customCharacterName} (persists across reloads)
                    </span>
                  ) : (
                    <span>
                      No upload limit · Supports .glb &amp; .fbx models, static .usdz props, and .zip packs.
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-amber-200/60 mt-1">
                  Files with &quot;r2d2&quot; / &quot;astromech&quot; auto-wire to R2-D2 &amp; your Astromech Companion Droid. You can also select an .fbx together with its .png/.jpg textures.
                </div>
              </div>

              {downloadError && (
                <div className="px-2.5 py-1.5 text-[11px] bg-red-950/90 border border-red-500/70 text-red-100">
                  {downloadError}
                </div>
              )}

              {uniqueAssets.length === 0 ? (
                <div className="py-6 text-center text-xs text-amber-200/65 border border-amber-900/50 bg-[#140d09]">
                  No custom models or animations added yet. Tap Choose .glb / .fbx / .usdz above to get started.
                </div>
              ) : (
                <div className="space-y-2">
                  {uniqueAssets.map((asset) => {
                    const fmtLabel = (
                      asset.format ||
                      (asset.filename?.toLowerCase().endsWith('.fbx')
                        ? 'fbx'
                        : asset.filename?.toLowerCase().endsWith('.usdz')
                        ? 'usdz'
                        : 'glb')
                    ).toUpperCase();
                    return (
                      <div
                        key={asset.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-amber-800/70 bg-[#18100b]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-amber-100 truncate">
                              {asset.name}
                            </span>
                            <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-cyan-950/80 border border-cyan-600/60 text-cyan-200">
                              {fmtLabel}
                            </span>
                            <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-amber-900/60 border border-amber-700/60 text-amber-200">
                              {asset.category}
                            </span>
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-300/70 mt-0.5">
                            {formatBytes(asset.sizeBytes)} · {asset.triangles.toLocaleString()} tris ·{' '}
                            {asset.dimensions[0]}×{asset.dimensions[1]}×{asset.dimensions[2]}m ·{' '}
                            {asset.boneNames.length} bones · {asset.clipNames.length} clips
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={asset.category}
                            onChange={(e) =>
                              onChangeAssetCategory(asset.id, e.target.value as GlbCategory)
                            }
                            className="px-1.5 py-1 text-[10px] bg-[#0e0906] border border-amber-700/60 text-amber-100"
                          >
                            <option value="character">Character</option>
                            <option value="animation">Animation</option>
                            <option value="prop">Prop</option>
                            <option value="building">Building</option>
                          </select>
                          {asset.id.startsWith('idb_override::') && diskStatus && onSyncIdbCharacterToDisk && (
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={onSyncIdbCharacterToDisk}
                              className="px-2 py-1 text-[10px] font-bold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 border border-emerald-300/80 text-white cursor-pointer"
                            >
                              Save to public/models/
                            </button>
                          )}
                          {(asset.category === 'prop' || asset.category === 'building') && (
                            <button
                              type="button"
                              onClick={() => {
                                onPlaceInCurrentZone(asset.id);
                                setTab('world');
                              }}
                              className="px-2 py-1 text-[10px] font-bold bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-400/70 text-emerald-50 cursor-pointer"
                            >
                              Place Here
                            </button>
                          )}
                          {(asset.filename || asset.url) && (
                            <button
                              type="button"
                              disabled={downloadingAssetId === asset.id}
                              onClick={() => void handleDownloadAsset(asset)}
                              className="px-2 py-1 text-[10px] font-bold bg-sky-900/90 hover:bg-sky-700 disabled:opacity-50 border border-sky-400/70 text-sky-50 cursor-pointer"
                            >
                              {downloadingAssetId === asset.id ? 'Downloading...' : 'Download'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteAsset(asset.id)}
                            className="px-2 py-1 text-[10px] bg-red-950/80 hover:bg-red-800 border border-red-500/70 text-red-100 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CHARACTERS & NPCS */}
          {tab === 'characters' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {ALL_SLOTS.map((slot) => {
                  const hasCustom = Boolean(manifest.slots[slot]);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setActiveSlot(slot)}
                      className={`px-2 py-1 text-[10px] sm:text-[11px] font-hud-mono border cursor-pointer ${
                        activeSlot === slot
                          ? 'bg-amber-700 border-amber-300 text-white font-bold'
                          : hasCustom
                          ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200'
                          : 'bg-[#1a110b] border-amber-800/60 text-amber-200/85 hover:bg-amber-900/40'
                      }`}
                    >
                      {GLB_CHARACTER_SLOT_LABELS[slot]}
                      {hasCustom ? ' •' : ''}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 border border-amber-800/70 bg-[#18100b] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-200">
                    {GLB_CHARACTER_SLOT_LABELS[activeSlot]}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeSlot === 'player' && onResetCharacterToDefault && (
                      <button
                        type="button"
                        onClick={onResetCharacterToDefault}
                        className="px-2 py-1 text-[10px] bg-amber-900/80 hover:bg-amber-800 border border-amber-400/70 text-amber-100 cursor-pointer"
                      >
                        Reset to Default
                      </button>
                    )}
                    {slotCfg && (
                      <button
                        type="button"
                        onClick={() => onUpdateSlot(activeSlot, null)}
                        className="px-2 py-1 text-[10px] bg-red-950/80 hover:bg-red-800 border border-red-500/70 text-red-100 cursor-pointer"
                      >
                        Reset to Built-In Rig
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-hud-mono text-amber-300/80 mb-1">
                    Assigned Character Model (.glb / .fbx)
                  </label>
                  <select
                    value={slotCfg?.assetId ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        onUpdateSlot(activeSlot, null);
                      } else {
                        onUpdateSlot(activeSlot, {
                          assetId: val,
                          scale: slotCfg?.scale ?? 1,
                          yOffset: slotCfg?.yOffset ?? 0,
                          yawOffsetDeg: slotCfg?.yawOffsetDeg ?? 0,
                          clipMap: slotCfg?.clipMap ?? {},
                        });
                      }
                    }}
                    className="w-full px-2 py-1.5 text-xs bg-[#0e0906] border border-amber-700/70 text-amber-100"
                  >
                    <option value="">Built-In Procedural Character Rig</option>
                    {meshCharacterAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.category} · {a.clipNames.length} clips)
                      </option>
                    ))}
                  </select>
                </div>

                {slotCfg && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="block text-[10px] font-hud-mono text-amber-200/85">
                        Scale: {slotCfg.scale.toFixed(2)}×
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.05}
                          value={slotCfg.scale}
                          onChange={(e) =>
                            onUpdateSlot(activeSlot, {
                              ...slotCfg,
                              scale: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 mt-1"
                        />
                      </label>
                      <label className="block text-[10px] font-hud-mono text-amber-200/85">
                        Ground Offset: {slotCfg.yOffset.toFixed(2)}m
                        <input
                          type="range"
                          min={-0.6}
                          max={0.6}
                          step={0.02}
                          value={slotCfg.yOffset}
                          onChange={(e) =>
                            onUpdateSlot(activeSlot, {
                              ...slotCfg,
                              yOffset: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 mt-1"
                        />
                      </label>
                      <div>
                        <div className="text-[10px] font-hud-mono text-amber-200/85 mb-1">
                          Facing Yaw: {slotCfg.yawOffsetDeg}°
                        </div>
                        <div className="flex gap-1">
                          {[0, 90, 180, 270].map((deg) => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() =>
                                onUpdateSlot(activeSlot, {
                                  ...slotCfg,
                                  yawOffsetDeg: deg,
                                })
                              }
                              className={`flex-1 py-1 text-[10px] border cursor-pointer ${
                                slotCfg.yawOffsetDeg === deg
                                  ? 'bg-amber-600 border-amber-300 text-white'
                                  : 'bg-[#0e0906] border-amber-800/60 text-amber-200'
                              }`}
                            >
                              {deg}°
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-amber-900/60 pt-2.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[10px] font-hud-mono text-amber-300/85">
                          Animation Clip Mapping (embedded or retargeted .fbx)
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={wireRole}
                            onChange={(e) => setWireRole(e.target.value as GlbClipRole | 'auto')}
                            className="px-1.5 py-1 text-[10px] bg-[#0e0906] border border-cyan-700/70 text-cyan-100"
                          >
                            <option value="auto">Target: Auto-Detect</option>
                            {CLIP_ROLES.map((r) => (
                              <option key={r.key} value={r.key}>
                                Target: {r.label}
                              </option>
                            ))}
                          </select>
                          <label
                            className={`relative px-2.5 py-1 text-[10px] font-bold bg-cyan-800 hover:bg-cyan-700 border border-cyan-400/80 text-white inline-flex items-center justify-center select-none ${
                              uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                            }`}
                          >
                            <input
                              ref={animWireInputRef}
                              type="file"
                              multiple
                              disabled={uploading}
                              onChange={(e) =>
                                handleQuickAnimFile(e.target.files, {
                                  slot: activeSlot,
                                  role: wireRole,
                                })
                              }
                              className="sr-only"
                            />
                            {uploading ? 'Loading Pack...' : '+ Upload & Wire .fbx / .zip'}
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {CLIP_ROLES.map((r) => (
                          <label
                            key={r.key}
                            className="block text-[10px] font-hud-mono text-amber-200/80"
                          >
                            {r.label}
                            <select
                              value={slotCfg.clipMap[r.key] ?? ''}
                              onChange={(e) =>
                                onUpdateSlot(activeSlot, {
                                  ...slotCfg,
                                  clipMap: {
                                    ...slotCfg.clipMap,
                                    [r.key]: e.target.value || undefined,
                                  },
                                })
                              }
                              className="w-full mt-0.5 px-1.5 py-1 text-[10px] bg-[#0e0906] border border-amber-800/70 text-amber-100"
                            >
                              <option value="">Auto / Procedural</option>
                              {slotAsset && slotAsset.clipNames.length > 0 && (
                                <optgroup label="Embedded Clips">
                                  {slotAsset.clipNames.map((cn) => (
                                    <option key={cn} value={cn}>
                                      {cn}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {externalAnimAssets.length > 0 && (
                                <optgroup label="Uploaded .fbx / External Animations">
                                  {externalAnimAssets.flatMap((ext) =>
                                    ext.clipNames.map((cn, idx) => (
                                      <option
                                        key={`${ext.id}::${cn}::${idx}`}
                                        value={encodeExternalClipRef(ext.id, cn)}
                                      >
                                        {ext.name} ({cn})
                                      </option>
                                    ))
                                  )}
                                </optgroup>
                              )}
                            </select>
                          </label>
                        ))}
                      </div>
                      {(!slotAsset || slotAsset.clipNames.length === 0) &&
                        externalAnimAssets.length === 0 && (
                          <div className="text-[10px] text-amber-200/65">
                            No embedded or .fbx clips assigned yet — procedural humanoid animation runs automatically until you load an .fbx file.
                          </div>
                        )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROPS & BUILDINGS */}
          {tab === 'world' && (
            <div className="space-y-3">
              <div className="p-2.5 border border-amber-800/70 bg-[#18100b] space-y-2">
                <div className="text-xs font-bold text-amber-200">
                  Spawn Prop / Building in {currentZoneLabel}
                </div>
                {propOrBuildingAssets.length === 0 ? (
                  <div className="text-[11px] text-amber-200/65">
                    Upload a model tagged as <strong>Prop</strong> or <strong>Building</strong> in the Library tab to place it here.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {propOrBuildingAssets.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onPlaceInCurrentZone(a.id)}
                        className="px-2.5 py-1.5 text-[11px] font-bold bg-emerald-800/80 hover:bg-emerald-700 border border-emerald-400/70 text-emerald-50 cursor-pointer"
                      >
                        + {a.name} ({a.category})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {zonePlacements.length === 0 ? (
                <div className="py-6 text-center text-xs text-amber-200/65 border border-amber-900/50 bg-[#140d09]">
                  No custom GLB props or buildings placed in {currentZoneLabel} yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {zonePlacements.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 border border-amber-800/70 bg-[#18100b] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-amber-100">{p.label}</span>
                          <span className="ml-2 text-[10px] font-hud-mono text-amber-300/70">
                            ({p.x.toFixed(1)}, {p.y.toFixed(1)}, {p.z.toFixed(1)}) · {p.yawDeg}° ·{' '}
                            {p.scale.toFixed(2)}×
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, { collidable: !p.collidable })}
                            className={`px-1.5 py-0.5 text-[10px] font-hud-mono border cursor-pointer ${
                              p.collidable
                                ? 'bg-amber-700/80 border-amber-400 text-white'
                                : 'bg-[#0e0906] border-amber-800/70 text-amber-200/75'
                            }`}
                          >
                            Collide: {p.collidable ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, { hidden: !p.hidden })}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-amber-700/60 bg-[#0e0906] text-amber-200 cursor-pointer"
                          >
                            {p.hidden ? 'Show' : 'Hide'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSnapPlacementToGround(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-sky-600/70 bg-sky-950/70 text-sky-200 cursor-pointer"
                          >
                            Ground
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicatePlacement(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-amber-700/60 bg-[#0e0906] text-amber-200 cursor-pointer"
                          >
                            Dup
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePlacement(p.id)}
                            className="px-1.5 py-0.5 text-[10px] font-hud-mono border border-red-500/70 bg-red-950/80 text-red-100 cursor-pointer"
                          >
                            Del
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-hud-mono">
                        <span className="text-amber-300/70">Move:</span>
                        {(
                          [
                            ['X-', { x: p.x - 1 }],
                            ['X+', { x: p.x + 1 }],
                            ['Z-', { z: p.z - 1 }],
                            ['Z+', { z: p.z + 1 }],
                            ['Y-', { y: p.y - 0.25, groundSnapped: false }],
                            ['Y+', { y: p.y + 0.25, groundSnapped: false }],
                          ] as Array<[string, Partial<GlbZonePlacement>]>
                        ).map(([lbl, patch]) => (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => onUpdatePlacement(p.id, patch)}
                            className="px-1.5 py-0.5 bg-[#0e0906] hover:bg-amber-900/50 border border-amber-800/70 text-amber-100 cursor-pointer"
                          >
                            {lbl}
                          </button>
                        ))}
                        <span className="text-amber-300/70 ml-1">Rot:</span>
                        {[-90, -15, 15, 90].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              onUpdatePlacement(p.id, {
                                yawDeg: ((p.yawDeg + d) % 360 + 360) % 360,
                              })
                            }
                            className="px-1.5 py-0.5 bg-[#0e0906] hover:bg-amber-900/50 border border-amber-800/70 text-amber-100 cursor-pointer"
                          >
                            {d > 0 ? `+${d}°` : `${d}°`}
                          </button>
                        ))}
                        <label className="flex items-center gap-1 ml-1 text-amber-200/80">
                          Scale
                          <input
                            type="range"
                            min={0.2}
                            max={6}
                            step={0.1}
                            value={p.scale}
                            onChange={(e) =>
                              onUpdatePlacement(p.id, { scale: Number(e.target.value) })
                            }
                            className="w-20 accent-amber-500"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TEXTURES */}
          {tab === 'textures' && (() => {
            const assetById = new Map<string, TextureAssetMeta>(
              textureManifest.assets.map((a) => [a.id, a])
            );
            const handleTexFiles = (files: FileList | null, forcedSlot?: TextureSlotId) => {
              if (!files || files.length === 0) return;
              const targetSlot =
                forcedSlot ??
                (textureUploadSlot !== 'auto' && textureUploadSlot !== 'none'
                  ? textureUploadSlot
                  : undefined);
              onUploadTexture(Array.from(files), targetSlot);
              if (textureLibraryInputRef.current) textureLibraryInputRef.current.value = '';
            };
            return (
              <div className="space-y-3">
                <div className="p-3 border border-emerald-600/70 bg-[#0d1511]/95 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-emerald-200 tracking-wide">
                      World Surface Textures (public/textures/)
                    </div>
                    <div className="text-[10px] font-hud-mono text-emerald-200/75">
                      {texturesWritable
                        ? 'Uploads save to public/textures/ and replace terrain & building textures live'
                        : 'Read-only build — open the Dev App URL to upload into public/textures/'}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {TEXTURE_SLOT_DEFS.map((def) => {
                      const assignedId = textureManifest.slots[def.id];
                      const assigned = assignedId ? assetById.get(assignedId) ?? null : null;
                      return (
                        <div
                          key={def.id}
                          className="flex items-center justify-between gap-2.5 px-2.5 py-2 border border-emerald-800/60 bg-[#090f0c]"
                        >
                          {assigned ? (
                            <img
                              src={`${resolveTextureUrl(assigned.url)}?v=${assigned.addedAt || 1}`}
                              alt={assigned.name}
                              className="w-10 h-10 shrink-0 object-cover border border-amber-500/70 bg-black"
                            />
                          ) : (
                            <div className="w-10 h-10 shrink-0 flex items-center justify-center border border-emerald-900/70 bg-[#121a16] text-[9px] font-hud-mono text-emerald-300/60">
                              PROC
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-amber-50 truncate">
                                {def.label}
                              </span>
                              {assigned ? (
                                <span className="text-[10px] font-hud-mono font-bold uppercase px-1.5 py-0.5 bg-emerald-900/90 border border-emerald-400/80 text-emerald-200">
                                  ACTIVE
                                </span>
                              ) : (
                                <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-zinc-800 border border-zinc-500/70 text-zinc-200">
                                  DEFAULT
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-amber-200/70 truncate mt-0.5">
                              {def.subtitle}
                            </div>
                            <div className="text-[10px] font-hud-mono text-amber-200/50 truncate">
                              {assigned ? `public/textures/${assigned.filename}` : def.suggestedFile}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <label
                              className={`relative px-2.5 py-1.5 text-[11px] font-bold border inline-flex items-center justify-center select-none ${
                                uploading
                                  ? 'opacity-50 pointer-events-none'
                                  : 'cursor-pointer'
                              } ${
                                !assigned
                                  ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white'
                                  : 'bg-[#172820] hover:bg-emerald-800/80 border-emerald-500/70 text-emerald-100'
                              }`}
                            >
                              {/* Omit accept attribute so iOS/Android/iframe pickers always open reliably */}
                              <input
                                type="file"
                                multiple
                                disabled={uploading}
                                className="sr-only"
                                onChange={(e) => {
                                  const selected = e.target.files ? Array.from(e.target.files) : [];
                                  e.target.value = '';
                                  if (selected.length > 0) {
                                    onUploadTexture(selected, def.id);
                                  }
                                }}
                              />
                              {assigned ? 'Replace' : 'Upload'}
                            </label>
                            {assigned && (
                              <button
                                type="button"
                                disabled={uploading}
                                onClick={() => onAssignTextureSlot(def.id, null)}
                                className="px-2 py-1.5 text-[10px] font-bold bg-red-950/85 hover:bg-red-800 disabled:opacity-50 border border-red-500/70 text-red-100 cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setTextureDragActive(true);
                  }}
                  onDragLeave={() => setTextureDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setTextureDragActive(false);
                    handleTexFiles(e.dataTransfer.files);
                  }}
                  className={`p-3 sm:p-4 border-2 border-dashed text-center transition-colors ${
                    textureDragActive
                      ? 'border-amber-300 bg-amber-900/35'
                      : 'border-amber-700/70 bg-[#1a110b]'
                  }`}
                >
                  <div className="text-xs font-bold text-amber-200 mb-2">
                    Upload .zip Packs or .png / .jpg / .webp Textures Permanently (public/textures/)
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <select
                      value={textureUploadSlot}
                      onChange={(e) =>
                        setTextureUploadSlot(e.target.value as 'auto' | 'none' | TextureSlotId)
                      }
                      className="px-2 py-1.5 text-xs bg-[#0e0906] border border-amber-700/70 text-amber-100"
                    >
                      <option value="auto">Slot: Auto-Detect (e.g. gravely sand -&gt; Desert Sand)</option>
                      {TEXTURE_SLOT_DEFS.map((d) => (
                        <option key={d.id} value={d.id}>
                          Slot: {d.label}
                        </option>
                      ))}
                      <option value="none">Save to Folder Only (Don&apos;t Auto-Apply)</option>
                    </select>
                    <label
                      className={`relative px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-500 border border-amber-300 text-white inline-flex items-center justify-center select-none ${
                        uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        ref={textureLibraryInputRef}
                        type="file"
                        multiple
                        disabled={uploading}
                        onChange={(e) => handleTexFiles(e.target.files)}
                        className="sr-only"
                      />
                      {uploading ? 'Importing Textures...' : 'Choose .zip / Image(s)'}
                    </label>
                  </div>
                  <div className="text-[10px] text-amber-200/65 mt-2">
                    Supports <span className="font-hud-mono">.zip</span> texture packs (auto-unzips albedo &amp; normal maps), <span className="font-hud-mono">.png</span>, <span className="font-hud-mono">.jpg</span>, <span className="font-hud-mono">.webp</span>, and <span className="font-hud-mono">.bmp</span>. Saved in <span className="font-hud-mono">public/textures/</span>.
                  </div>
                </div>

                {textureManifest.assets.length === 0 ? (
                  <div className="py-5 text-center text-xs text-amber-200/65 border border-amber-900/50 bg-[#140d09]">
                    No custom textures uploaded yet. Upload your orange &quot;gravely sand&quot; file above to store it in public/textures/.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {textureManifest.assets.map((asset) => {
                      const activeSlotIds = TEXTURE_SLOT_DEFS.filter(
                        (d) => textureManifest.slots[d.id] === asset.id
                      ).map((d) => d.id);
                      return (
                        <div
                          key={asset.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-amber-800/70 bg-[#18100b]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <img
                              src={`${resolveTextureUrl(asset.url)}?v=${asset.addedAt || 1}`}
                              alt={asset.name}
                              className="w-11 h-11 shrink-0 object-cover border border-amber-600/70 bg-black"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-amber-100 truncate">
                                  {asset.name}
                                </span>
                                <span className="text-[10px] font-hud-mono uppercase px-1.5 py-0.5 bg-cyan-950/80 border border-cyan-600/60 text-cyan-200">
                                  {asset.ext.toUpperCase()}
                                </span>
                              </div>
                              <div className="text-[10px] font-hud-mono text-amber-300/70 truncate mt-0.5">
                                public/textures/{asset.filename} · {formatBytes(asset.sizeBytes)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={activeSlotIds[0] ?? ''}
                              disabled={uploading}
                              onChange={(e) => {
                                const targetSlot = e.target.value as TextureSlotId | '';
                                if (targetSlot) {
                                  onAssignTextureSlot(targetSlot, asset.id);
                                } else if (activeSlotIds[0]) {
                                  onAssignTextureSlot(activeSlotIds[0], null);
                                }
                              }}
                              className="px-1.5 py-1 text-[10px] bg-[#0e0906] border border-amber-700/60 text-amber-100"
                            >
                              <option value="">Unassigned (Saved Only)</option>
                              {TEXTURE_SLOT_DEFS.map((d) => (
                                <option key={d.id} value={d.id}>
                                  Use for: {d.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => onDeleteTexture(asset.id)}
                              className="px-2 py-1 text-[10px] bg-red-950/80 hover:bg-red-800 disabled:opacity-50 border border-red-500/70 text-red-100 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
