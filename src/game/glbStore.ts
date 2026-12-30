import {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadGlbModelRecord,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
  type StoredGlbModelMeta,
  type StoredGlbModelRecord,
} from './glbIndexedDb';

export {
  ACTIVE_CHARACTER_IDB_SLOT,
  clearGlbModel,
  clearSavedCharacterGlb,
  loadGlbModel,
  loadGlbModelRecord,
  loadSavedCharacterGlbRecord,
  storeGlbModel,
  type StoredGlbModelMeta,
  type StoredGlbModelRecord,
};

export const DEFAULT_STORMTROOPER_GLB_ASSET_ID = 'model_ue4_storm_trooper_rigged__game_ready';
export const DEFAULT_PLAYER_GLB_ASSET_ID = DEFAULT_STORMTROOPER_GLB_ASSET_ID;
export const INDEXEDDB_PLAYER_ASSET_ID = 'idb_override::stormtrooper';
export const DEFAULT_CANTINA_GLB_ASSET_ID = 'model_mos_eisley_cantina_star_wars';
export const DEFAULT_CANTINA_PLACEMENT_ID = 'place_default_mos_eisley_cantina';
export const DEFAULT_MOUSE_DROID_GLB_ASSET_ID = 'model_imperial_msemouse_droid';
export const DEFAULT_GONK_DROID_GLB_ASSET_ID = 'model_rustbucket_desert_gonk_droid';
export const DEFAULT_BANTHA_GLB_ASSET_ID = 'model_star_wars_bantha_walk';
export const DEFAULT_R2D2_GLB_ASSET_ID = 'model_r2d2_astromech';
export const DEFAULT_SULLUSTAN_GLB_ASSET_ID = 'model_sullustan_star_wars_pnj';
export const DEFAULT_JYN_ERSO_GLB_ASSET_ID = 'model_jyn_erso';
export const DEFAULT_C3PO_GLB_ASSET_ID = 'model_star_wars_-_c3po';
export const DEFAULT_TWILEK_GLB_ASSET_ID = 'model_twilek_standard_walk';
export const DEFAULT_AT_ST_GLB_ASSET_ID = 'model_star_wars_at-st_rigged';
export const DEFAULT_SANDCRAWLER_ASSET_ID = 'model_star_wars_sandcrawler_opt';
export const DEFAULT_SANDCRAWLER_PLACEMENT_ID = 'place_default_jundland_sandcrawler';

export const PERMANENT_DEFAULT_PLAYER_URL = './models/ue4_storm_trooper_rigged__game_ready.glb';

export const PERMANENT_DEFAULT_PLAYER_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_PLAYER_URL,
  './models/stormtrooper.glb',
];

/**
 * Permanent default Stormtrooper .glb URL used for Imperial patrol NPCs,
 * animation retargeting source clips, and fallback character loading.
 */
export const PERMANENT_DEFAULT_STORMTROOPER_URL =
  './models/ue4_storm_trooper_rigged__game_ready.glb';

export const PERMANENT_DEFAULT_STORMTROOPER_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_STORMTROOPER_URL,
  './models/stormtrooper.glb',
];

export const PERMANENT_DEFAULT_CANTINA_URL = './models/mos_eisley_cantina_star_wars.glb';

export const PERMANENT_DEFAULT_CANTINA_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_CANTINA_URL,
];

export const PERMANENT_DEFAULT_BLASTER_URL = './models/star_wars_blaster_e-11_free.glb';

export const PERMANENT_DEFAULT_BLASTER_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_BLASTER_URL,
];

export const PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL = './models/mos_eisley_buildings_props.glb';

export const PERMANENT_DEFAULT_MOS_EISLEY_PACK_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_MOS_EISLEY_PACK_URL,
];

export const PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_URL = './models/mos_eisley_buildings.glb';

export const PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_FALLBACK_URLS: readonly string[] = [
  PERMANENT_DEFAULT_MOS_EISLEY_BUILDINGS_URL,
];

/**
 * Resolves a relative ./models/... URL safely against document.baseURI so GitHub Pages
 * subpaths and Capacitor Android WebViews always fetch the bundled asset reliably.
 */
export function resolveModelUrl(url: string): string {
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

export function isCantinaShellReplacementPlacement(p: GlbZonePlacement): boolean {
  if (p.zone !== 'cantina' || p.hidden) return false;
  return (
    p.assetId === DEFAULT_CANTINA_GLB_ASSET_ID ||
    p.id === DEFAULT_CANTINA_PLACEMENT_ID ||
    /cantina|interior|building/i.test(`${p.label} ${p.assetId}`)
  );
}

export type GlbCategory = 'character' | 'prop' | 'building' | 'animation';

export type GlbClipRole =
  | 'idle'
  | 'idle_2'
  | 'idle_3'
  | 'walk'
  | 'walk_left'
  | 'walk_right'
  | 'walk_back'
  | 'run'
  | 'run_left'
  | 'run_right'
  | 'crouch_idle'
  | 'crouch_aim'
  | 'crouch_walk'
  | 'jump'
  | 'death'
  | 'aim'
  | 'fire'
  | 'start_run'
  | 'walk_to_stop'
  | 'aim_to_down'
  | 'talk';

export type GlbCharacterSlot =
  | 'player'
  | 'r2d2'
  | 'mouse_droid'
  | 'gonk_droid'
  | 'bantha'
  | 'at_st'
  | 'npc_sullustan'
  | 'npc_female'
  | 'npc_twilek'
  | 'npc_bounty_hunter'
  | 'npc_merchant'
  | 'npc_dockworker'
  | 'npc_spacer'
  | 'npc_guard'
  | 'npc_droid';

export const GLB_CHARACTER_SLOT_LABELS: Record<GlbCharacterSlot, string> = {
  player: 'Player Character',
  r2d2: 'R2-D2 / Astromech',
  mouse_droid: 'MSE-6 Mouse Droids',
  gonk_droid: 'GNK Power (Gonk) Droids',
  bantha: 'Bantha (Jundland Caravans)',
  at_st: 'Imperial AT-ST Walkers',
  npc_sullustan: 'Sullustan NPCs',
  npc_female: 'Female NPCs (Jyn Erso)',
  npc_twilek: "Twi'lek NPCs",
  npc_bounty_hunter: 'Bounty Hunter NPCs',
  npc_merchant: 'Merchant NPCs',
  npc_dockworker: 'Dockworker NPCs',
  npc_spacer: 'Spacer / Crowd NPCs',
  npc_guard: 'Guard / Trooper NPCs',
  npc_droid: 'Protocol / C-3PO Droids',
};

export interface GlbAssetMeta {
  id: string;
  name: string;
  category: GlbCategory;
  format?: 'glb' | 'fbx' | 'usdz';
  source: 'upload' | 'bundled';
  url?: string;
  filename?: string;
  companionTextures?: string[];
  sizeBytes: number;
  addedAt: number;
  triangles: number;
  dimensions: [number, number, number];
  boneNames: string[];
  clipNames: string[];
}

export interface GlbSlotAssignment {
  assetId: string;
  scale: number;
  yOffset: number;
  yawOffsetDeg: number;
  clipMap: Partial<Record<GlbClipRole, string>>;
}

export interface GlbZonePlacement {
  id: string;
  assetId: string;
  zone: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  scale: number;
  collidable: boolean;
  groundSnapped: boolean;
  hidden?: boolean;
}

export interface GlbManifest {
  slots: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>;
  placements: GlbZonePlacement[];
}

export type CanonicalModelSlot =
  | 'player'
  | 'blaster'
  | 'r2d2'
  | 'cantina'
  | 'mos_eisley_pack'
  | 'mos_eisley_buildings';

export interface PermanentDiskStatus {
  player: boolean;
  blaster: boolean;
  r2d2?: boolean;
  r2d2Filename?: string;
  cantina: boolean;
  mosEisleyPack?: boolean;
  mosEisleyPackFiles?: string[];
  mosEisleyBuildings?: boolean;
  mosEisleyBuildingsFiles?: string[];
}

export interface PermanentModelsPayload {
  assets: GlbAssetMeta[];
  slots: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>;
  placements: GlbZonePlacement[];
  diskStatus?: PermanentDiskStatus;
}

export const DEFAULT_BUNDLED_MANIFEST: PermanentModelsPayload = {
  assets: [
    {
      id: 'model_ue4_storm_trooper_rigged__game_ready',
      name: 'Stormtrooper (UE4 Rigged)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/ue4_storm_trooper_rigged__game_ready.glb',
      filename: 'ue4_storm_trooper_rigged__game_ready.glb',
      sizeBytes: 7217060,
      addedAt: 1798351152575,
      triangles: 34702,
      dimensions: [1.25, 1.82, 0.41],
      boneNames: [],
      clipNames: [
        'Pack Idle',
        'Pack Idle Aiming',
        'Pack Walk Forward',
        'Pack Walk Left',
        'Pack Walk Right',
        'Pack Run Backward',
        'Pack Sprint Forward',
        'Pack Sprint Left',
        'Pack Sprint Right',
        'Pack Crouch Idle',
        'Pack Crouch Aim',
        'Pack Crouch Walk',
        'Pack Jump Loop',
        'Pack Death',
        'Firing Rifle',
        'Rifle Start Run',
        'Rifle Walk To Stop',
        'Rifle Aim To Down',
        'Patrol Rifle Idle',
        'Patrol Rifle Walk',
      ],
    },
    {
      id: 'model_rifle_idle_8jyu',
      name: 'Rifle Idle',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_idle_8jyu.fbx',
      filename: 'rifle_idle_8jyu.fbx',
      sizeBytes: 2192768,
      addedAt: 1798188890648,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_walk',
      name: 'Rifle Walk',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_walk.fbx',
      filename: 'rifle_walk.fbx',
      sizeBytes: 1839680,
      addedAt: 1798189783537,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_run',
      name: 'Rifle Run',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_run.fbx',
      filename: 'rifle_run.fbx',
      sizeBytes: 1815776,
      addedAt: 1798189796715,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_firing_rifle',
      name: 'Firing Rifle',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/firing_rifle.fbx',
      filename: 'firing_rifle.fbx',
      sizeBytes: 1813536,
      addedAt: 1798189812206,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_firing_rifle_not_moving',
      name: 'Firing Rifle (Stationary)',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/firing_rifle_not_moving.fbx',
      filename: 'firing_rifle_not_moving.fbx',
      sizeBytes: 1861776,
      addedAt: 1798189777777,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_aim_to_down',
      name: 'Rifle Aim To Down',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_aim_to_down.fbx',
      filename: 'rifle_aim_to_down.fbx',
      sizeBytes: 1905888,
      addedAt: 1798189789204,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_start_run',
      name: 'Rifle Start Run',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_start_run.fbx',
      filename: 'rifle_start_run.fbx',
      sizeBytes: 1913616,
      addedAt: 1798189805725,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_rifle_walk_to_stop',
      name: 'Rifle Walk To Stop',
      category: 'animation',
      format: 'fbx',
      source: 'bundled',
      url: './models/rifle_walk_to_stop.fbx',
      filename: 'rifle_walk_to_stop.fbx',
      sizeBytes: 2140240,
      addedAt: 1798189821411,
      triangles: 49112,
      dimensions: [180.51, 180.92, 32.07],
      boneNames: [],
      clipNames: ['mixamo.com'],
    },
    {
      id: 'model_star_wars_blaster_e-11_free',
      name: 'Imperial E-11 Blaster',
      category: 'prop',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_blaster_e-11_free.glb',
      filename: 'star_wars_blaster_e-11_free.glb',
      sizeBytes: 9504316,
      addedAt: 1798187590599,
      triangles: 7910,
      dimensions: [4.65, 1.59, 0.81],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_CANTINA_GLB_ASSET_ID,
      name: 'Mos Eisley Cantina',
      category: 'building',
      format: 'glb',
      source: 'bundled',
      url: './models/mos_eisley_cantina_star_wars.glb',
      filename: 'mos_eisley_cantina_star_wars.glb',
      sizeBytes: 23097156,
      addedAt: 1798306449285,
      triangles: 0,
      dimensions: [37.59, 4.96, 20.77],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_MOUSE_DROID_GLB_ASSET_ID,
      name: 'Imperial MSE-6 Mouse Droid',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/imperial_msemouse_droid.glb',
      filename: 'imperial_msemouse_droid.glb',
      sizeBytes: 1695204,
      addedAt: 1798420380000,
      triangles: 3102,
      dimensions: [0.16, 0.32, 0.32],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_GONK_DROID_GLB_ASSET_ID,
      name: 'Rustbucket Desert Gonk Droid',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/rustbucket_desert_gonk_droid.glb',
      filename: 'rustbucket_desert_gonk_droid.glb',
      sizeBytes: 4644584,
      addedAt: 1798420380000,
      triangles: 11348,
      dimensions: [0.7, 2.0, 0.93],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_BANTHA_GLB_ASSET_ID,
      name: 'Tatooine Bantha',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_bantha_walk.glb',
      filename: 'star_wars_bantha_walk.glb',
      sizeBytes: 14708732,
      addedAt: 1798421167989,
      triangles: 71776,
      dimensions: [0.85, 1.32, 2.7],
      boneNames: [],
      clipNames: ['Bantha_Walk'],
    },
    {
      id: DEFAULT_R2D2_GLB_ASSET_ID,
      name: 'R2-D2 (Astromech)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/r2-d2_-_star_wars.glb',
      filename: 'r2-d2_-_star_wars.glb',
      sizeBytes: 5141520,
      addedAt: 1798421870021,
      triangles: 20737,
      dimensions: [0.7, 1.08, 0.7],
      boneNames: [],
      clipNames: ['Rove around'],
    },
    {
      id: DEFAULT_SULLUSTAN_GLB_ASSET_ID,
      name: 'Sullustan Spacer NPC',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/sullustan_star_wars_pnj.glb',
      filename: 'sullustan_star_wars_pnj.glb',
      sizeBytes: 19973736,
      addedAt: 1798421963379,
      triangles: 44922,
      dimensions: [1.01, 1.64, 0.53],
      boneNames: [],
      clipNames: ['Sullustran_Walk'],
    },
    {
      id: DEFAULT_PLAYER_GLB_ASSET_ID,
      name: 'Battlefront 3 X2 (Player)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_battlefront_3_x2.glb',
      filename: 'star_wars_battlefront_3_x2.glb',
      sizeBytes: 6270424,
      addedAt: 1798425827200,
      triangles: 5148,
      dimensions: [4.48, 7.36, 2.11],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_JYN_ERSO_GLB_ASSET_ID,
      name: 'Jyn Erso (Female NPC)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/jyn_erso.glb',
      filename: 'jyn_erso.glb',
      sizeBytes: 909356,
      addedAt: 1798425827187,
      triangles: 6860,
      dimensions: [0.8, 2.11, 0.53],
      boneNames: [],
      clipNames: ['Take 001'],
    },
    {
      id: DEFAULT_C3PO_GLB_ASSET_ID,
      name: 'C-3PO (Protocol Droid)',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_-_c3po.glb',
      filename: 'star_wars_-_c3po.glb',
      sizeBytes: 1468284,
      addedAt: 1798599354769,
      triangles: 8920,
      dimensions: [1.25, 1.84, 0.37],
      boneNames: [],
      clipNames: [],
    },
    {
      id: DEFAULT_TWILEK_GLB_ASSET_ID,
      name: "Twi'lek NPC",
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/twilek_standard_walk.glb',
      filename: 'twilek_standard_walk.glb',
      sizeBytes: 18630876,
      addedAt: 1798600400001,
      triangles: 52563,
      dimensions: [2.02, 3.24, 0.94],
      boneNames: [],
      clipNames: ['Unreal Take'],
    },
    {
      id: DEFAULT_AT_ST_GLB_ASSET_ID,
      name: 'Imperial AT-ST Walker',
      category: 'character',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_at-st_rigged.glb',
      filename: 'star_wars_at-st_rigged.glb',
      sizeBytes: 16892668,
      addedAt: 1798600400000,
      triangles: 77589,
      dimensions: [2.34, 5.1, 3.66],
      boneNames: [],
      clipNames: ['ATST Armature|Stationary pose', 'ATST Armature|Walking action'],
    },
    {
      id: DEFAULT_SANDCRAWLER_ASSET_ID,
      name: 'Jawa Sandcrawler (Optimized)',
      category: 'prop',
      format: 'glb',
      source: 'bundled',
      url: './models/star_wars_sandcrawler_opt.glb',
      filename: 'star_wars_sandcrawler_opt.glb',
      sizeBytes: 24036576,
      addedAt: 1798602999000,
      triangles: 1091401,
      dimensions: [1.11, 1.59, 3.39],
      boneNames: [],
      clipNames: [],
    },
  ],
  slots: {
    player: {
      assetId: DEFAULT_PLAYER_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Patrol Rifle Idle',
        idle_3: 'Patrol Rifle Idle',
        aim: 'Pack Idle Aiming',
        walk: 'Patrol Rifle Walk',
        walk_left: 'Pack Walk Left',
        walk_right: 'Pack Walk Right',
        walk_back: 'Pack Run Backward',
        run: 'Pack Sprint Forward',
        run_left: 'Pack Sprint Left',
        run_right: 'Pack Sprint Right',
        crouch_idle: 'Pack Crouch Idle',
        crouch_aim: 'Pack Crouch Aim',
        crouch_walk: 'Pack Crouch Walk',
        jump: 'Pack Jump Loop',
        death: 'Pack Death',
        fire: 'Firing Rifle',
        start_run: 'Rifle Start Run',
        walk_to_stop: 'Rifle Walk To Stop',
        aim_to_down: 'Rifle Aim To Down',
      },
    },
    r2d2: {
      assetId: DEFAULT_R2D2_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Rove around',
        walk: 'Rove around',
        run: 'Rove around',
      },
    },
    mouse_droid: {
      assetId: DEFAULT_MOUSE_DROID_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: -31,
      clipMap: {},
    },
    gonk_droid: {
      assetId: DEFAULT_GONK_DROID_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {},
    },
    bantha: {
      assetId: DEFAULT_BANTHA_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: -35,
      clipMap: {
        idle: 'Bantha_Walk',
        walk: 'Bantha_Walk',
        run: 'Bantha_Walk',
      },
    },
    npc_sullustan: {
      assetId: DEFAULT_SULLUSTAN_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Sullustran_Walk',
        walk: 'Sullustran_Walk',
        run: 'Sullustran_Walk',
      },
    },
    npc_female: {
      assetId: DEFAULT_JYN_ERSO_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Take 001',
      },
    },
    npc_guard: {
      assetId: DEFAULT_STORMTROOPER_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Patrol Rifle Idle',
        idle_3: 'Patrol Rifle Idle',
        aim: 'Pack Idle Aiming',
        walk: 'Patrol Rifle Walk',
        walk_left: 'Pack Walk Left',
        walk_right: 'Pack Walk Right',
        walk_back: 'Pack Run Backward',
        run: 'Pack Sprint Forward',
        run_left: 'Pack Sprint Left',
        run_right: 'Pack Sprint Right',
        crouch_idle: 'Pack Crouch Idle',
        crouch_aim: 'Pack Crouch Aim',
        crouch_walk: 'Pack Crouch Walk',
        jump: 'Pack Jump Loop',
        death: 'Pack Death',
        fire: 'Firing Rifle',
        start_run: 'Rifle Start Run',
        walk_to_stop: 'Rifle Walk To Stop',
        aim_to_down: 'Rifle Aim To Down',
      },
    },
    npc_droid: {
      assetId: DEFAULT_C3PO_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {},
    },
    npc_twilek: {
      assetId: DEFAULT_TWILEK_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'Unreal Take',
        walk: 'Unreal Take',
        run: 'Unreal Take',
      },
    },
    at_st: {
      assetId: DEFAULT_AT_ST_GLB_ASSET_ID,
      scale: 1,
      yOffset: 0,
      yawOffsetDeg: 0,
      clipMap: {
        idle: 'ATST Armature|Stationary pose',
        walk: 'ATST Armature|Walking action',
        run: 'ATST Armature|Walking action',
      },
    },
  },
  placements: [
    {
      id: DEFAULT_CANTINA_PLACEMENT_ID,
      assetId: DEFAULT_CANTINA_GLB_ASSET_ID,
      zone: 'cantina',
      label: 'Mos Eisley Cantina',
      x: -1.0,
      y: -0.99,
      z: 0,
      yawDeg: 90,
      scale: 1,
      collidable: false,
      groundSnapped: false,
      hidden: false,
    },
    {
      id: DEFAULT_SANDCRAWLER_PLACEMENT_ID,
      assetId: DEFAULT_SANDCRAWLER_ASSET_ID,
      zone: 'jundland',
      label: 'Jawa Sandcrawler',
      x: -360.0,
      y: 0,
      z: 40.0,
      yawDeg: 9,
      scale: 9.0,
      collidable: true,
      groundSnapped: true,
      hidden: false,
    },
  ],
};

/**
 * In-memory URL index populated from /api/models or ./models/manifest.json
 * so every `.glb` / `.fbx` loads cleanly from `/models/`.
 */
const assetUrlMap = new Map<string, string>(
  DEFAULT_BUNDLED_MANIFEST.assets.map((a) => [a.id, a.url || `./models/${a.filename}`])
);
const assetCompanionTextureMap = new Map<string, string[]>();

function dedupeAssetsById(assets: GlbAssetMeta[]): GlbAssetMeta[] {
  const seen = new Set<string>();
  const out: GlbAssetMeta[] = [];
  for (const a of assets) {
    if (!a || !a.id || seen.has(a.id)) continue;
    seen.add(a.id);
    out.push(a);
  }
  return out;
}

function registerAssetUrls(assets: GlbAssetMeta[]) {
  assetUrlMap.clear();
  assetCompanionTextureMap.clear();
  for (const b of DEFAULT_BUNDLED_MANIFEST.assets) {
    if (b.url) assetUrlMap.set(b.id, b.url);
  }
  for (const a of assets) {
    if (a.url) assetUrlMap.set(a.id, a.url);
    else if (a.filename) assetUrlMap.set(a.id, `./models/${a.filename}`);
    if (Array.isArray(a.companionTextures) && a.companionTextures.length > 0) {
      assetCompanionTextureMap.set(a.id, a.companionTextures);
    }
  }
}

export function getGlbAssetCompanionTextures(assetId: string): string[] {
  return assetCompanionTextureMap.get(assetId) ?? [];
}

function normalizeLoadedSlots(
  rawSlots?: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>>
): Partial<Record<GlbCharacterSlot, GlbSlotAssignment>> {
  const slots =
    rawSlots && typeof rawSlots === 'object'
      ? { ...rawSlots }
      : { ...DEFAULT_BUNDLED_MANIFEST.slots };
  const upgradeBakedPatrolRefs = (cm: Partial<Record<GlbClipRole, string>>) => {
    const out = { ...cm };
    if (!out.idle || out.idle.startsWith('ext:model_rifle_idle_3')) {
      out.idle = 'Patrol Rifle Idle';
    }
    if (out.idle_3 && out.idle_3.startsWith('ext:model_rifle_idle_3')) {
      out.idle_3 = 'Patrol Rifle Idle';
    }
    if (!out.walk || out.walk.startsWith('ext:model_rifle_walk_1')) {
      out.walk = 'Patrol Rifle Walk';
    }
    return out;
  };
  const defaultPlayer = DEFAULT_BUNDLED_MANIFEST.slots.player;
  if (defaultPlayer) {
    if (!slots.player) {
      slots.player = { ...defaultPlayer, clipMap: { ...defaultPlayer.clipMap } };
    } else if (slots.player.assetId === defaultPlayer.assetId) {
      slots.player = {
        ...slots.player,
        clipMap: upgradeBakedPatrolRefs({
          ...defaultPlayer.clipMap,
          ...(slots.player.clipMap || {}),
        }),
      };
    }
  }
  const defaultGuard = DEFAULT_BUNDLED_MANIFEST.slots.npc_guard;
  if (defaultGuard) {
    if (!slots.npc_guard) {
      slots.npc_guard = { ...defaultGuard, clipMap: { ...defaultGuard.clipMap } };
    } else if (slots.npc_guard.assetId === defaultGuard.assetId) {
      slots.npc_guard = {
        ...slots.npc_guard,
        clipMap: upgradeBakedPatrolRefs({
          ...defaultGuard.clipMap,
          ...(slots.npc_guard.clipMap || {}),
        }),
      };
    }
  }
  return slots;
}

function normalizeLoadedPlacements(rawPlacements?: unknown): GlbZonePlacement[] {
  if (Array.isArray(rawPlacements)) {
    return rawPlacements.map((p) => ({ ...(p as GlbZonePlacement) }));
  }
  return DEFAULT_BUNDLED_MANIFEST.placements.map((p) => ({ ...p }));
}

export async function fetchPermanentModels(): Promise<PermanentModelsPayload> {
  // Primary: live Express endpoint reading public/models/ + auto-discovering dropped .glb/.fbx files
  try {
    const res = await fetch('./api/models', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && !ct.includes('text/html')) {
      const data = (await res.json()) as Partial<PermanentModelsPayload>;
      const assets = dedupeAssetsById(Array.isArray(data.assets) ? data.assets : []);
      registerAssetUrls(assets);
      return {
        assets: assets.length > 0 ? assets : DEFAULT_BUNDLED_MANIFEST.assets,
        slots: normalizeLoadedSlots(data.slots),
        placements: normalizeLoadedPlacements(data.placements),
        diskStatus: data.diskStatus,
      };
    }
  } catch {
    // Fallback to static manifest when hosted purely statically or in APK
  }

  try {
    const res = await fetch('./models/manifest.json', { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && !ct.includes('text/html')) {
      const data = (await res.json()) as Partial<PermanentModelsPayload>;
      const assets = dedupeAssetsById(Array.isArray(data.assets) ? data.assets : []);
      registerAssetUrls(assets);
      return {
        assets: assets.length > 0 ? assets : DEFAULT_BUNDLED_MANIFEST.assets,
        slots: normalizeLoadedSlots(data.slots),
        placements: normalizeLoadedPlacements(data.placements),
      };
    }
  } catch {
    // Baked manifest fallback below
  }

  registerAssetUrls(DEFAULT_BUNDLED_MANIFEST.assets);
  return {
    assets: [...DEFAULT_BUNDLED_MANIFEST.assets],
    slots: normalizeLoadedSlots(DEFAULT_BUNDLED_MANIFEST.slots),
    placements: normalizeLoadedPlacements(DEFAULT_BUNDLED_MANIFEST.placements),
  };
}

export async function listGlbAssets(): Promise<GlbAssetMeta[]> {
  const payload = await fetchPermanentModels();
  return payload.assets;
}

async function readUploadErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // non-JSON response (e.g., proxy HTML)
    }
    const clean = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return clean ? `${fallback}: ${clean.slice(0, 140)}` : fallback;
  } catch {
    return fallback;
  }
}

export async function uploadPermanentGlbAsset(
  meta: Omit<GlbAssetMeta, 'id' | 'source' | 'url' | 'addedAt'>,
  filename: string,
  data: Blob | ArrayBuffer,
  onProgress?: (pct: number, loadedBytes: number, totalBytes: number) => void,
  canonicalSlot?: CanonicalModelSlot,
  packGroup?: 'mos_eisley_pack' | 'mos_eisley_buildings'
): Promise<{ asset: GlbAssetMeta; payload: PermanentModelsPayload; diskStatus?: PermanentDiskStatus }> {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const metaPayload: Record<string, unknown> = {
    name: meta.name,
    filename,
    category: meta.category,
    format: meta.format,
    triangles: meta.triangles,
    dimensions: meta.dimensions,
    boneNames: meta.boneNames,
    clipNames: meta.clipNames,
  };
  if (canonicalSlot) {
    metaPayload.canonicalSlot = canonicalSlot;
  }
  if (packGroup) {
    metaPayload.packGroup = packGroup;
  }

  // Always use JSON init + 2 MB chunked binary uploads so metadata never overflows
  // nginx/proxy 8 KB HTTP header limits (e.g. rigged GLBs with 100+ bones) and large
  // models never hit Cloud Run's 32 MB single-request body cap.
  const CHUNK_SIZE_BYTES = 2 * 1024 * 1024;

  let body: { asset: GlbAssetMeta; manifest: PermanentModelsPayload; diskStatus?: PermanentDiskStatus };

  onProgress?.(0, 0, blob.size);
  const initRes = await fetch('./api/models/upload/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      totalSize: blob.size,
      meta: metaPayload,
    }),
  });
  if (!initRes.ok) {
    throw new Error(await readUploadErrorMessage(initRes, `Upload init failed (${initRes.status})`));
  }
  const initJson = (await initRes.json()) as { uploadId?: string };
  const uploadId = initJson.uploadId;
  if (!uploadId) {
    throw new Error('Server did not return an upload session ID.');
  }

  try {
    let offset = 0;
    while (offset < blob.size) {
      const end = Math.min(blob.size, offset + CHUNK_SIZE_BYTES);
      const chunk = blob.slice(offset, end);
      let chunkOk = false;
      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 3 && !chunkOk; attempt++) {
        try {
          const chunkRes = await fetch(
            `./api/models/upload/chunk/${encodeURIComponent(uploadId)}?offset=${offset}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: chunk,
            }
          );
          if (!chunkRes.ok) {
            const errMsg = await readUploadErrorMessage(
              chunkRes,
              `Chunk upload failed (${chunkRes.status})`
            );
            // Don't retry permanent client rejections (400/404/413)
            if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429) {
              throw new Error(errMsg);
            }
            lastErr = new Error(errMsg);
          } else {
            chunkOk = true;
          }
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error('Chunk network error');
          if (lastErr.message.includes('Unsupported 3D file') || lastErr.message.includes('Upload session')) {
            throw lastErr;
          }
        }
      }
      if (!chunkOk) {
        throw lastErr || new Error('Chunk upload failed.');
      }
      offset = end;
      onProgress?.(Math.min(99, Math.round((offset / blob.size) * 100)), offset, blob.size);
    }

    const completeRes = await fetch(`./api/models/upload/complete/${encodeURIComponent(uploadId)}`, {
      method: 'POST',
    });
    if (!completeRes.ok) {
      throw new Error(await readUploadErrorMessage(completeRes, `Upload finalize failed (${completeRes.status})`));
    }
    onProgress?.(100, blob.size, blob.size);
    body = (await completeRes.json()) as {
      asset: GlbAssetMeta;
      manifest: PermanentModelsPayload;
      diskStatus?: PermanentDiskStatus;
    };
  } catch (err) {
    void fetch(`./api/models/upload/chunk/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }).catch(() => {});
    throw err;
  }

  const dedupedAssets = dedupeAssetsById(body.manifest.assets);
  registerAssetUrls(dedupedAssets);
  return {
    asset: body.asset,
    payload: { ...body.manifest, assets: dedupedAssets, diskStatus: body.diskStatus },
    diskStatus: body.diskStatus,
  };
}

export async function uploadModelCompanionTexture(
  assetId: string,
  filename: string,
  data: Blob | ArrayBuffer
): Promise<string | null> {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const res = await fetch(
    `./api/models/${encodeURIComponent(assetId)}/textures?filename=${encodeURIComponent(filename)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    }
  );
  if (!res.ok) {
    throw new Error(await readUploadErrorMessage(res, `Companion texture upload failed (${res.status})`));
  }
  const body = (await res.json()) as { url?: string; manifest?: PermanentModelsPayload };
  if (body.manifest?.assets) {
    const deduped = dedupeAssetsById(body.manifest.assets);
    registerAssetUrls(deduped);
  }
  return body.url ?? null;
}

export async function getGlbAssetUrl(assetId: string): Promise<string | null> {
  let url = assetUrlMap.get(assetId);
  if (!url) {
    const payload = await fetchPermanentModels();
    url = assetUrlMap.get(assetId);
    if (!url) {
      const found = payload.assets.find((a) => a.id === assetId);
      url = found?.url || (found?.filename ? `./models/${found.filename}` : undefined);
    }
  }
  return url ?? null;
}

export async function loadGlbArrayBuffer(assetId: string): Promise<ArrayBuffer | null> {
  const url = await getGlbAssetUrl(assetId);
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.arrayBuffer();
}

export async function updateGlbAssetCategory(
  assetId: string,
  category: GlbCategory
): Promise<void> {
  const res = await fetch(`./api/models/${encodeURIComponent(assetId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category }),
  });
  if (!res.ok) {
    throw new Error(`Failed to update category (${res.status})`);
  }
}

export async function deleteGlbAsset(assetId: string): Promise<PermanentModelsPayload | null> {
  const res = await fetch(`./api/models/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`Failed to delete model (${res.status})`);
  }
  const body = (await res.json()) as { manifest?: PermanentModelsPayload; diskStatus?: PermanentDiskStatus };
  if (body.manifest) {
    registerAssetUrls(body.manifest.assets);
    return { ...body.manifest, diskStatus: body.diskStatus };
  }
  return null;
}

export function loadGlbManifest(): GlbManifest {
  const playerSlot = DEFAULT_BUNDLED_MANIFEST.slots.player;
  const r2d2Slot = DEFAULT_BUNDLED_MANIFEST.slots.r2d2;
  const mouseSlot = DEFAULT_BUNDLED_MANIFEST.slots.mouse_droid;
  const gonkSlot = DEFAULT_BUNDLED_MANIFEST.slots.gonk_droid;
  const banthaSlot = DEFAULT_BUNDLED_MANIFEST.slots.bantha;
  const sullustanSlot = DEFAULT_BUNDLED_MANIFEST.slots.npc_sullustan;
  const femaleSlot = DEFAULT_BUNDLED_MANIFEST.slots.npc_female;
  const guardSlot = DEFAULT_BUNDLED_MANIFEST.slots.npc_guard;
  const droidSlot = DEFAULT_BUNDLED_MANIFEST.slots.npc_droid;
  const twilekSlot = DEFAULT_BUNDLED_MANIFEST.slots.npc_twilek;
  const atStSlot = DEFAULT_BUNDLED_MANIFEST.slots.at_st;
  const slots: Partial<Record<GlbCharacterSlot, GlbSlotAssignment>> = {};
  if (playerSlot) slots.player = { ...playerSlot, clipMap: { ...playerSlot.clipMap } };
  if (r2d2Slot) slots.r2d2 = { ...r2d2Slot, clipMap: { ...r2d2Slot.clipMap } };
  if (mouseSlot) slots.mouse_droid = { ...mouseSlot, clipMap: { ...mouseSlot.clipMap } };
  if (gonkSlot) slots.gonk_droid = { ...gonkSlot, clipMap: { ...gonkSlot.clipMap } };
  if (banthaSlot) slots.bantha = { ...banthaSlot, clipMap: { ...banthaSlot.clipMap } };
  if (sullustanSlot) slots.npc_sullustan = { ...sullustanSlot, clipMap: { ...sullustanSlot.clipMap } };
  if (femaleSlot) slots.npc_female = { ...femaleSlot, clipMap: { ...femaleSlot.clipMap } };
  if (guardSlot) slots.npc_guard = { ...guardSlot, clipMap: { ...guardSlot.clipMap } };
  if (droidSlot) slots.npc_droid = { ...droidSlot, clipMap: { ...droidSlot.clipMap } };
  if (twilekSlot) slots.npc_twilek = { ...twilekSlot, clipMap: { ...twilekSlot.clipMap } };
  if (atStSlot) slots.at_st = { ...atStSlot, clipMap: { ...atStSlot.clipMap } };
  return {
    slots,
    placements: DEFAULT_BUNDLED_MANIFEST.placements.map((p) => ({ ...p })),
  };
}

export function saveGlbManifest(manifest: GlbManifest): void {
  void fetch('./api/models/manifest', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      slots: manifest.slots,
      placements: manifest.placements,
    }),
  }).catch((err) => {
    console.warn('[GLBStore] Failed to persist manifest to project disk:', err);
  });
}

export function makeGlbId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function encodeExternalClipRef(assetId: string, clipName?: string): string {
  return clipName ? `ext:${assetId}::${clipName}` : `ext:${assetId}`;
}

export function parseExternalClipRef(
  value?: string
): { assetId: string; clipName?: string } | null {
  if (!value || !value.startsWith('ext:')) return null;
  const rest = value.slice(4);
  const sep = rest.indexOf('::');
  if (sep === -1) {
    return rest ? { assetId: rest } : null;
  }
  const assetId = rest.slice(0, sep);
  const clipName = rest.slice(sep + 2);
  if (!assetId) return null;
  return { assetId, clipName: clipName || undefined };
}

