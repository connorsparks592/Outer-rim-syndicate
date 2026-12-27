import type {
  CombatAoeBurstEvent,
  CombatCrateBrokenEvent,
  CombatDamageEvent,
  CombatEnemyDefeatedEvent,
  CombatLootClaimedEvent,
  CombatSnapshotDTO,
  CombatZoneId,
  EnemyKind,
  EnemyShotEvent,
  LootRarity,
  SyncCrateDTO,
  SyncEnemyDTO,
  SyncLootDropDTO,
} from './combatTypes.ts';
import {
  CANYON_WAYSTATION_POS,
  CARKOON_PIT_POS,
  CARTEL_CHECKPOST_POS,
  CRASHED_POD_POS,
  DROID_SHIPMENT_POS,
  JABBA_COURTYARD_POS,
  KRAYT_BONES_POS,
  KRAYT_BOSS_HOME,
  MOISTURE_FARM_POS,
  NOMAD_COLONY_POS,
  REPUBLIC_RELAY_POS,
  SALT_FLATS_POS,
  SANDCRAWLER_POS,
  TUSKEN_CAMP_POS,
  getHighwayCenterX,
  getJundlandTerrainHeight,
} from './jundlandLayout.ts';

export interface CombatPlayerProxy {
  id: string;
  name: string;
  zone: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  downed?: boolean;
  partyId?: string | null;
}

interface EnemyDef {
  id: string;
  name: string;
  zone: CombatZoneId;
  kind: EnemyKind;
  homeX: number;
  homeZ: number;
  maxHp: number;
  respawnSec: number;
  patrolRadius: number;
  aggroRange: number;
  preferredRange: number;
  moveSpeed: number;
  fireCooldownSec: number;
  damage: number;
  directCredits: number;
  dropRarity: LootRarity;
  dropCredits: number;
  dropItemId: string | null;
  dropItemQty: number;
}

interface CrateDef {
  id: string;
  zone: CombatZoneId;
  x: number;
  z: number;
  reward: 'credits' | 'bacta';
}

interface InternalEnemy {
  def: EnemyDef;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  moving: boolean;
  phase: 1 | 2;
  respawnTimer: number;
  fireCooldown: number;
  patrolPhase: number;
  threat: Map<string, number>;
  aggroTargetId: string | null;
  aggroTargetName: string | null;
  telegraphActive: boolean;
  telegraphElapsed: number;
  telegraphCooldown: number;
  telegraphX: number;
  telegraphZ: number;
}

interface InternalCrate {
  def: CrateDef;
  y: number;
  hp: number;
  maxHp: number;
  looted: boolean;
  respawnTimer: number;
}

interface InternalLootDrop {
  dto: SyncLootDropDTO;
}

function threeSmoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

export function getCombatDesertHeight(x: number, z: number): number {
  const plazaDistX = Math.max(0, Math.abs(x - 2) - 94);
  const plazaDistZ = Math.max(0, Math.abs(z - 41) - 67);
  const plazaDist = Math.hypot(plazaDistX, plazaDistZ);
  const blend = threeSmoothstep(plazaDist, 0, 22);
  const dune1 = Math.sin(x * 0.075 + 0.6) * Math.cos(z * 0.068) * 2.4;
  const dune2 = Math.sin(x * 0.14 - z * 0.11) * 0.85;
  const ridge = Math.max(0, (Math.hypot(x - 2, z - 36) - 118) * 0.28);
  return Math.max(0, (dune1 + dune2 + 1.35) * blend + ridge);
}

export function getCombatJundlandHeight(x: number, z: number): number {
  return getJundlandTerrainHeight(x, z);
}

export function getCombatGroundHeight(zone: CombatZoneId, x: number, z: number): number {
  return zone === 'jundland' ? getCombatJundlandHeight(x, z) : getCombatDesertHeight(x, z);
}

export const ENEMY_DEFS: EnemyDef[] = [
  // Mos Eisley Northern Dunes (zone: 'spaceport')
  {
    id: 'raider_west',
    name: 'Sand Raider Scout',
    zone: 'spaceport',
    kind: 'raider',
    homeX: -9.5,
    homeZ: -44,
    maxHp: 60,
    respawnSec: 42,
    patrolRadius: 3.5,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.1,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 20,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'raider_east',
    name: 'Sand Raider Gunner',
    zone: 'spaceport',
    kind: 'raider',
    homeX: 9.5,
    homeZ: -46,
    maxHp: 60,
    respawnSec: 42,
    patrolRadius: 3.5,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.1,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 18,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'space_droid_1',
    name: 'Rogue Patrol Droid',
    zone: 'spaceport',
    kind: 'droid',
    homeX: -17.5,
    homeZ: -36,
    maxHp: 85,
    respawnSec: 45,
    patrolRadius: 4.5,
    aggroRange: 26,
    preferredRange: 11.5,
    moveSpeed: 3.25,
    fireCooldownSec: 1.55,
    damage: 12,
    directCredits: 35,
    dropRarity: 'rare',
    dropCredits: 35,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'captain_skar',
    name: 'Raider Captain Skar',
    zone: 'spaceport',
    kind: 'captain',
    homeX: 0,
    homeZ: -54,
    maxHp: 145,
    respawnSec: 60,
    patrolRadius: 2.5,
    aggroRange: 28,
    preferredRange: 11.0,
    moveSpeed: 3.55,
    fireCooldownSec: 1.15,
    damage: 16,
    directCredits: 70,
    dropRarity: 'rare',
    dropCredits: 60,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },

  // Jundland Wastes (zone: 'jundland')
  {
    id: 'wastes_raider_1',
    name: 'Canyon Marauder',
    zone: 'jundland',
    kind: 'raider',
    homeX: getHighwayCenterX(-6) - 6.0,
    homeZ: -6.0,
    maxHp: 65,
    respawnSec: 42,
    patrolRadius: 2.8,
    aggroRange: 25,
    preferredRange: 10.0,
    moveSpeed: 3.0,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 15,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'wastes_droid_1',
    name: 'Rogue Assassin Droid',
    zone: 'jundland',
    kind: 'droid',
    homeX: getHighwayCenterX(-95) + 6.2,
    homeZ: -95.0,
    maxHp: 85,
    respawnSec: 45,
    patrolRadius: 3.2,
    aggroRange: 26,
    preferredRange: 11.0,
    moveSpeed: 3.2,
    fireCooldownSec: 1.55,
    damage: 12,
    directCredits: 35,
    dropRarity: 'rare',
    dropCredits: 32,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'krayt_apex_boss',
    name: 'Apex Dune Krayt',
    zone: 'jundland',
    kind: 'raid_boss',
    homeX: KRAYT_BOSS_HOME.x,
    homeZ: KRAYT_BOSS_HOME.z,
    maxHp: 720,
    respawnSec: 90,
    patrolRadius: 3.0,
    aggroRange: 30,
    preferredRange: 8.5,
    moveSpeed: 3.65,
    fireCooldownSec: 1.45,
    damage: 18,
    directCredits: 160,
    dropRarity: 'raid',
    dropCredits: 220,
    dropItemId: 'krayt_pearl',
    dropItemQty: 1,
  },
  {
    id: 'wastes_raider_2',
    name: 'Dune Path Ambusher',
    zone: 'jundland',
    kind: 'raider',
    homeX: getHighwayCenterX(-310) - 5.5,
    homeZ: -310.0,
    maxHp: 65,
    respawnSec: 42,
    patrolRadius: 2.5,
    aggroRange: 25,
    preferredRange: 10.0,
    moveSpeed: 3.0,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 16,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'smuggler_guard_1',
    name: 'Spice Smuggler Enforcer',
    zone: 'jundland',
    kind: 'raider',
    homeX: DROID_SHIPMENT_POS.x - 2.3,
    homeZ: DROID_SHIPMENT_POS.z + 2.2,
    maxHp: 60,
    respawnSec: 42,
    patrolRadius: 2.0,
    aggroRange: 24,
    preferredRange: 10.0,
    moveSpeed: 3.0,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 22,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'smuggler_guard_2',
    name: 'Droid Hijacker',
    zone: 'jundland',
    kind: 'raider',
    homeX: DROID_SHIPMENT_POS.x + 2.4,
    homeZ: DROID_SHIPMENT_POS.z - 1.8,
    maxHp: 65,
    respawnSec: 42,
    patrolRadius: 2.0,
    aggroRange: 24,
    preferredRange: 10.0,
    moveSpeed: 3.0,
    fireCooldownSec: 1.75,
    damage: 10,
    directCredits: 25,
    dropRarity: 'standard',
    dropCredits: 16,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'tusken_sniper_1',
    name: 'Tusken Ridge Marksman',
    zone: 'jundland',
    kind: 'raider',
    homeX: KRAYT_BONES_POS.x + 12.0,
    homeZ: KRAYT_BONES_POS.z + 10.0,
    maxHp: 62,
    respawnSec: 45,
    patrolRadius: 2.5,
    aggroRange: 30,
    preferredRange: 14.0,
    moveSpeed: 2.9,
    fireCooldownSec: 1.65,
    damage: 12,
    directCredits: 28,
    dropRarity: 'standard',
    dropCredits: 20,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'tusken_chieftain',
    name: 'Tusken Clan Chieftain',
    zone: 'jundland',
    kind: 'raider',
    homeX: TUSKEN_CAMP_POS.x - 1.5,
    homeZ: TUSKEN_CAMP_POS.z + 2.0,
    maxHp: 85,
    respawnSec: 50,
    patrolRadius: 3.0,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.3,
    fireCooldownSec: 1.45,
    damage: 14,
    directCredits: 45,
    dropRarity: 'rare',
    dropCredits: 40,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },
  {
    id: 'salvage_droid_pod',
    name: 'Scavenger Combat Droid',
    zone: 'jundland',
    kind: 'droid',
    homeX: CRASHED_POD_POS.x - 2.5,
    homeZ: CRASHED_POD_POS.z + 3.0,
    maxHp: 68,
    respawnSec: 45,
    patrolRadius: 3.0,
    aggroRange: 26,
    preferredRange: 11.0,
    moveSpeed: 3.15,
    fireCooldownSec: 1.55,
    damage: 12,
    directCredits: 36,
    dropRarity: 'rare',
    dropCredits: 30,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },
  {
    id: 'dune_marauder_west',
    name: 'Dune Sea Outlaw',
    zone: 'jundland',
    kind: 'raider',
    homeX: SANDCRAWLER_POS.x + 28.0,
    homeZ: SANDCRAWLER_POS.z - 12.0,
    maxHp: 58,
    respawnSec: 42,
    patrolRadius: 3.2,
    aggroRange: 26,
    preferredRange: 10.0,
    moveSpeed: 3.1,
    fireCooldownSec: 1.7,
    damage: 11,
    directCredits: 26,
    dropRarity: 'standard',
    dropCredits: 18,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'carkoon_skiffmaster',
    name: 'Vekkar the Skiffmaster',
    zone: 'jundland',
    kind: 'captain',
    homeX: CARKOON_PIT_POS.x + 12.0,
    homeZ: CARKOON_PIT_POS.z + 3.0,
    maxHp: 115,
    respawnSec: 55,
    patrolRadius: 2.8,
    aggroRange: 28,
    preferredRange: 10.5,
    moveSpeed: 3.45,
    fireCooldownSec: 1.25,
    damage: 15,
    directCredits: 85,
    dropRarity: 'rare',
    dropCredits: 75,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },
  {
    id: 'carkoon_hijacker_1',
    name: 'Carkoon Skiff Gunner',
    zone: 'jundland',
    kind: 'raider',
    homeX: CARKOON_PIT_POS.x + 16.5,
    homeZ: CARKOON_PIT_POS.z + 7.0,
    maxHp: 64,
    respawnSec: 45,
    patrolRadius: 2.6,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.1,
    fireCooldownSec: 1.65,
    damage: 12,
    directCredits: 28,
    dropRarity: 'standard',
    dropCredits: 20,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'carkoon_hijacker_2',
    name: 'Carkoon Deck Bruiser',
    zone: 'jundland',
    kind: 'raider',
    homeX: CARKOON_PIT_POS.x + 9.5,
    homeZ: CARKOON_PIT_POS.z + 10.5,
    maxHp: 68,
    respawnSec: 45,
    patrolRadius: 2.6,
    aggroRange: 26,
    preferredRange: 10.0,
    moveSpeed: 3.15,
    fireCooldownSec: 1.6,
    damage: 12,
    directCredits: 30,
    dropRarity: 'standard',
    dropCredits: 24,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  // New Biome Region Defenders
  {
    id: 'cartel_enforcer_1',
    name: 'Cartel Gate Gunner',
    zone: 'jundland',
    kind: 'raider',
    homeX: CARTEL_CHECKPOST_POS.x + 4.5,
    homeZ: CARTEL_CHECKPOST_POS.z - 6.0,
    maxHp: 72,
    respawnSec: 45,
    patrolRadius: 2.8,
    aggroRange: 26,
    preferredRange: 11.0,
    moveSpeed: 3.1,
    fireCooldownSec: 1.6,
    damage: 12,
    directCredits: 32,
    dropRarity: 'standard',
    dropCredits: 24,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'cartel_enforcer_2',
    name: 'Hutt Heavy Bruiser',
    zone: 'jundland',
    kind: 'raider',
    homeX: CARTEL_CHECKPOST_POS.x - 5.0,
    homeZ: CARTEL_CHECKPOST_POS.z - 5.5,
    maxHp: 82,
    respawnSec: 48,
    patrolRadius: 2.6,
    aggroRange: 26,
    preferredRange: 10.0,
    moveSpeed: 3.15,
    fireCooldownSec: 1.5,
    damage: 13,
    directCredits: 38,
    dropRarity: 'rare',
    dropCredits: 32,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'salt_scavenger_1',
    name: 'Alkali Wreck Looter',
    zone: 'jundland',
    kind: 'raider',
    homeX: SALT_FLATS_POS.x - 10.0,
    homeZ: SALT_FLATS_POS.z + 8.0,
    maxHp: 66,
    respawnSec: 44,
    patrolRadius: 3.2,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.1,
    fireCooldownSec: 1.65,
    damage: 11,
    directCredits: 30,
    dropRarity: 'standard',
    dropCredits: 22,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
  {
    id: 'salt_droid_1',
    name: 'Derelict Mining Droid',
    zone: 'jundland',
    kind: 'droid',
    homeX: SALT_FLATS_POS.x + 6.0,
    homeZ: SALT_FLATS_POS.z - 5.0,
    maxHp: 86,
    respawnSec: 46,
    patrolRadius: 3.0,
    aggroRange: 26,
    preferredRange: 11.5,
    moveSpeed: 3.2,
    fireCooldownSec: 1.55,
    damage: 13,
    directCredits: 40,
    dropRarity: 'rare',
    dropCredits: 35,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },
  {
    id: 'relay_sentry_droid_1',
    name: 'Old Republic Sentry',
    zone: 'jundland',
    kind: 'droid',
    homeX: REPUBLIC_RELAY_POS.x - 6.0,
    homeZ: REPUBLIC_RELAY_POS.z + 6.0,
    maxHp: 90,
    respawnSec: 48,
    patrolRadius: 2.8,
    aggroRange: 28,
    preferredRange: 12.0,
    moveSpeed: 3.25,
    fireCooldownSec: 1.5,
    damage: 13,
    directCredits: 42,
    dropRarity: 'rare',
    dropCredits: 36,
    dropItemId: 'raider_scrap',
    dropItemQty: 2,
  },
  {
    id: 'relay_sentry_droid_2',
    name: 'Corrupted Patrol Unit',
    zone: 'jundland',
    kind: 'droid',
    homeX: REPUBLIC_RELAY_POS.x + 7.0,
    homeZ: REPUBLIC_RELAY_POS.z - 5.0,
    maxHp: 85,
    respawnSec: 46,
    patrolRadius: 2.8,
    aggroRange: 28,
    preferredRange: 11.5,
    moveSpeed: 3.2,
    fireCooldownSec: 1.55,
    damage: 12,
    directCredits: 38,
    dropRarity: 'standard',
    dropCredits: 26,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'nomad_raider_1',
    name: 'Frontier Oasis Raider',
    zone: 'jundland',
    kind: 'raider',
    homeX: NOMAD_COLONY_POS.x + 14.0,
    homeZ: NOMAD_COLONY_POS.z + 10.0,
    maxHp: 70,
    respawnSec: 44,
    patrolRadius: 3.2,
    aggroRange: 26,
    preferredRange: 10.5,
    moveSpeed: 3.1,
    fireCooldownSec: 1.6,
    damage: 12,
    directCredits: 30,
    dropRarity: 'standard',
    dropCredits: 22,
    dropItemId: 'bacta_vial',
    dropItemQty: 1,
  },
  {
    id: 'canyon_ambusher_north',
    name: 'North Pass Sniper',
    zone: 'jundland',
    kind: 'raider',
    homeX: getHighwayCenterX(-455) + 5.5,
    homeZ: -455.0,
    maxHp: 74,
    respawnSec: 44,
    patrolRadius: 2.6,
    aggroRange: 28,
    preferredRange: 13.5,
    moveSpeed: 3.05,
    fireCooldownSec: 1.55,
    damage: 13,
    directCredits: 34,
    dropRarity: 'rare',
    dropCredits: 28,
    dropItemId: 'raider_scrap',
    dropItemQty: 1,
  },
];

export const CRATE_DEFS: CrateDef[] = [
  { id: 'crate_1', zone: 'spaceport', x: 18.2, z: -15.5, reward: 'credits' },
  { id: 'crate_2', zone: 'spaceport', x: 19.6, z: -15.1, reward: 'bacta' },
  { id: 'crate_3', zone: 'spaceport', x: -10.5, z: -13.5, reward: 'credits' },
  { id: 'crate_4', zone: 'spaceport', x: -4.2, z: -32.0, reward: 'bacta' },
  { id: 'wastes_crate_1', zone: 'jundland', x: getHighwayCenterX(-20) + 4.5, z: -20.0, reward: 'credits' },
  { id: 'wastes_crate_2', zone: 'jundland', x: getHighwayCenterX(-26) + 5.2, z: -26.0, reward: 'bacta' },
  { id: 'wastes_crate_3', zone: 'jundland', x: getHighwayCenterX(-190) - 7.5, z: -190.0, reward: 'credits' },
  { id: 'wastes_crate_pod_1', zone: 'jundland', x: CRASHED_POD_POS.x + 3.5, z: CRASHED_POD_POS.z + 2.5, reward: 'credits' },
  { id: 'wastes_crate_pod_2', zone: 'jundland', x: CRASHED_POD_POS.x - 3.0, z: CRASHED_POD_POS.z - 2.5, reward: 'bacta' },
  { id: 'wastes_crate_tusken', zone: 'jundland', x: TUSKEN_CAMP_POS.x - 1.5, z: TUSKEN_CAMP_POS.z + 4.5, reward: 'credits' },
  { id: 'wastes_crate_moisture', zone: 'jundland', x: MOISTURE_FARM_POS.x + 4.5, z: MOISTURE_FARM_POS.z - 3.5, reward: 'bacta' },
  { id: 'wastes_crate_jabba', zone: 'jundland', x: JABBA_COURTYARD_POS.x + 7.5, z: JABBA_COURTYARD_POS.z + 4.5, reward: 'credits' },
  { id: 'wastes_crate_waystation_1', zone: 'jundland', x: CANYON_WAYSTATION_POS.x - 5.2, z: CANYON_WAYSTATION_POS.z + 2.4, reward: 'credits' },
  { id: 'wastes_crate_waystation_2', zone: 'jundland', x: CANYON_WAYSTATION_POS.x - 3.8, z: CANYON_WAYSTATION_POS.z + 3.2, reward: 'bacta' },
  { id: 'wastes_crate_salt_1', zone: 'jundland', x: SALT_FLATS_POS.x - 14.0, z: SALT_FLATS_POS.z + 11.0, reward: 'credits' },
  { id: 'wastes_crate_nomad_1', zone: 'jundland', x: NOMAD_COLONY_POS.x + 2.2, z: NOMAD_COLONY_POS.z + 6.5, reward: 'bacta' },
  { id: 'wastes_crate_cartel_1', zone: 'jundland', x: CARTEL_CHECKPOST_POS.x + 2.8, z: CARTEL_CHECKPOST_POS.z - 4.5, reward: 'credits' },
  { id: 'wastes_crate_relay_1', zone: 'jundland', x: REPUBLIC_RELAY_POS.x + 4.2, z: REPUBLIC_RELAY_POS.z + 3.2, reward: 'bacta' },
];

export const KRAYT_TELEGRAPH_DURATION_SEC = 1.8;
export const KRAYT_TELEGRAPH_RADIUS = 7.6;
export const KRAYT_TELEGRAPH_DAMAGE = 26;
export const KRAYT_TELEGRAPH_COOLDOWN_SEC = 8.5;

export class CombatSimulation {
  private enemies = new Map<string, InternalEnemy>();
  private crates = new Map<string, InternalCrate>();
  private lootDrops = new Map<string, InternalLootDrop>();
  private lastHitByPlayer = new Map<string, number>();

  constructor() {
    for (const def of ENEMY_DEFS) {
      this.enemies.set(def.id, {
        def,
        x: def.homeX,
        y: getCombatGroundHeight(def.zone, def.homeX, def.homeZ),
        z: def.homeZ,
        yaw: 0,
        hp: def.maxHp,
        alive: true,
        moving: false,
        phase: 1,
        respawnTimer: 0,
        fireCooldown: 0.9 + Math.random() * 0.6,
        patrolPhase: Math.random() * Math.PI * 2,
        threat: new Map(),
        aggroTargetId: null,
        aggroTargetName: null,
        telegraphActive: false,
        telegraphElapsed: 0,
        telegraphCooldown: 4.5,
        telegraphX: def.homeX,
        telegraphZ: def.homeZ,
      });
    }
    for (const def of CRATE_DEFS) {
      this.crates.set(def.id, {
        def,
        y: getCombatGroundHeight(def.zone, def.x, def.z),
        hp: 20,
        maxHp: 20,
        looted: false,
        respawnTimer: 0,
      });
    }
  }

  public getSnapshot(now = Date.now()): CombatSnapshotDTO {
    const enemies: SyncEnemyDTO[] = [];
    this.enemies.forEach((e) => {
      enemies.push(this.toEnemyDTO(e));
    });

    const crates: SyncCrateDTO[] = [];
    this.crates.forEach((c) => {
      crates.push({
        id: c.def.id,
        zone: c.def.zone,
        x: c.def.x,
        y: c.y,
        z: c.def.z,
        hp: c.hp,
        maxHp: c.maxHp,
        looted: c.looted,
        respawnRemainingSec: Math.ceil(c.respawnTimer),
        reward: c.def.reward,
      });
    });

    const lootDrops: SyncLootDropDTO[] = [];
    this.lootDrops.forEach((ld) => {
      if (ld.dto.expiresAt > now) {
        lootDrops.push({
          ...ld.dto,
          eligibleIds: [...ld.dto.eligibleIds],
          claimedBy: [...ld.dto.claimedBy],
        });
      }
    });

    const boss = this.enemies.get('krayt_apex_boss');
    return {
      enemies,
      crates,
      lootDrops,
      raidBossStatus: boss
        ? {
            alive: boss.alive,
            hp: boss.hp,
            maxHp: boss.def.maxHp,
            phase: boss.phase,
            respawnRemainingSec: Math.ceil(boss.respawnTimer),
            aggroTargetId: boss.aggroTargetId,
            aggroTargetName: boss.aggroTargetName,
            telegraphActive: boss.telegraphActive,
          }
        : {
            alive: false,
            hp: 0,
            maxHp: 720,
            phase: 1,
            respawnRemainingSec: 0,
            aggroTargetId: null,
            aggroTargetName: null,
            telegraphActive: false,
          },
    };
  }

  private toEnemyDTO(e: InternalEnemy): SyncEnemyDTO {
    return {
      id: e.def.id,
      name: e.def.name,
      zone: e.def.zone,
      kind: e.def.kind,
      x: Number(e.x.toFixed(3)),
      y: Number(e.y.toFixed(3)),
      z: Number(e.z.toFixed(3)),
      yaw: Number(e.yaw.toFixed(3)),
      hp: Math.max(0, Math.round(e.hp)),
      maxHp: e.def.maxHp,
      alive: e.alive,
      moving: e.moving,
      phase: e.phase,
      respawnRemainingSec: Math.ceil(e.respawnTimer),
      aggroTargetId: e.aggroTargetId,
      aggroTargetName: e.aggroTargetName,
      telegraph: e.telegraphActive
        ? {
            x: Number(e.telegraphX.toFixed(2)),
            z: Number(e.telegraphZ.toFixed(2)),
            radius: KRAYT_TELEGRAPH_RADIUS,
            progress: Math.min(1, Number((e.telegraphElapsed / KRAYT_TELEGRAPH_DURATION_SEC).toFixed(3))),
          }
        : null,
    };
  }

  public hitEnemy(
    player: CombatPlayerProxy,
    enemyId: string,
    rawDamage: number,
    hitPos?: [number, number, number],
    allPlayers: CombatPlayerProxy[] = [],
    now = Date.now()
  ):
    | {
        ok: true;
        damageEvent: CombatDamageEvent;
        defeatedEvent: CombatEnemyDefeatedEvent | null;
      }
    | { ok: false; reason: string } {
    if (player.downed || player.hp <= 0) {
      return { ok: false, reason: 'Downed players cannot fire.' };
    }
    const e = this.enemies.get(enemyId);
    if (!e || !e.alive) {
      return { ok: false, reason: 'Target unavailable.' };
    }
    if (player.zone !== e.def.zone) {
      return { ok: false, reason: 'Target is in another zone.' };
    }
    const dist = Math.hypot(player.x - e.x, player.z - e.z);
    if (dist > 60) {
      return { ok: false, reason: 'Target out of range.' };
    }
    const prevHitAt = this.lastHitByPlayer.get(player.id) ?? 0;
    if (now - prevHitAt < 90) {
      return { ok: false, reason: 'Fire cadence clamped.' };
    }
    this.lastHitByPlayer.set(player.id, now);

    const safeDamage = Math.max(1, Math.min(68, Math.round(Number.isFinite(rawDamage) ? rawDamage : 24)));
    const isCrit = safeDamage >= 34;
    e.hp = Math.max(0, e.hp - safeDamage);
    e.threat.set(player.id, (e.threat.get(player.id) ?? 0) + safeDamage);

    if (e.def.kind === 'raid_boss' && e.hp > 0 && e.hp <= e.def.maxHp * 0.5) {
      e.phase = 2;
    }

    // Recompute aggro leader immediately
    const aggro = this.pickTargetForEnemy(e, allPlayers);
    e.aggroTargetId = aggro?.id ?? player.id;
    e.aggroTargetName = aggro?.name ?? player.name;

    const hx = hitPos && Number.isFinite(hitPos[0]) ? hitPos[0] : e.x;
    const hy = hitPos && Number.isFinite(hitPos[1]) ? hitPos[1] : e.y + (e.def.kind === 'raid_boss' ? 2.1 : 1.4);
    const hz = hitPos && Number.isFinite(hitPos[2]) ? hitPos[2] : e.z;

    const killed = e.hp <= 0;
    let defeatedEvent: CombatEnemyDefeatedEvent | null = null;

    if (killed) {
      e.alive = false;
      e.moving = false;
      e.telegraphActive = false;
      e.telegraphElapsed = 0;
      e.respawnTimer = e.def.respawnSec;

      // Eligible participants: everyone who dealt damage + party mates in the same zone
      const participantSet = new Set<string>([player.id]);
      e.threat.forEach((dmg, pid) => {
        if (dmg > 0) participantSet.add(pid);
      });
      if (player.partyId) {
        for (const p of allPlayers) {
          if (p.zone === e.def.zone && p.partyId === player.partyId) {
            participantSet.add(p.id);
          }
        }
      }
      const participantIds = Array.from(participantSet);

      let lootDrop: SyncLootDropDTO | null = null;
      if (e.def.dropRarity !== 'standard' || e.def.dropItemId) {
        const dropId = `loot_${e.def.id}_${now}_${Math.random().toString(36).slice(2, 6)}`;
        lootDrop = {
          id: dropId,
          zone: e.def.zone,
          label:
            e.def.kind === 'raid_boss'
              ? 'Krayt Apex Trophy Cache'
              : e.def.kind === 'captain'
              ? "Skar's Lockbox"
              : `${e.def.name} Salvage`,
          rarity: e.def.dropRarity,
          x: Number(e.x.toFixed(2)),
          y: Number(getCombatGroundHeight(e.def.zone, e.x, e.z).toFixed(2)),
          z: Number(e.z.toFixed(2)),
          credits: e.def.dropCredits,
          itemId: e.def.dropItemId,
          itemQty: e.def.dropItemQty,
          eligibleIds: participantIds,
          claimedBy: [],
          expiresAt: now + 75_000,
        };
        this.lootDrops.set(dropId, { dto: lootDrop });
      }

      defeatedEvent = {
        enemyId: e.def.id,
        enemyName: e.def.name,
        kind: e.def.kind,
        zone: e.def.zone,
        killerId: player.id,
        killerName: player.name,
        participantIds,
        directCredits: e.def.directCredits,
        bountyStageCredited: e.def.id === 'captain_skar',
        lootDrop,
      };
      e.threat.clear();
      e.aggroTargetId = null;
      e.aggroTargetName = null;
    }

    return {
      ok: true,
      damageEvent: {
        enemyId: e.def.id,
        zone: e.def.zone,
        amount: safeDamage,
        isCrit,
        byId: player.id,
        byName: player.name,
        x: hx,
        y: hy,
        z: hz,
        hp: Math.round(e.hp),
        maxHp: e.def.maxHp,
        killed,
        aggroTargetId: e.aggroTargetId,
        aggroTargetName: e.aggroTargetName,
      },
      defeatedEvent,
    };
  }

  public hitCrate(
    player: CombatPlayerProxy,
    crateId: string,
    rawDamage: number,
    _now = Date.now()
  ): { ok: true; broken: CombatCrateBrokenEvent | null } | { ok: false; reason: string } {
    const c = this.crates.get(crateId);
    if (!c || c.looted) {
      return { ok: false, reason: 'Crate already looted.' };
    }
    if (player.zone !== c.def.zone) {
      return { ok: false, reason: 'Crate is in another zone.' };
    }
    const dist = Math.hypot(player.x - c.def.x, player.z - c.def.z);
    if (dist > 60) {
      return { ok: false, reason: 'Out of range.' };
    }
    const dmg = Math.max(1, Math.min(68, Math.round(Number.isFinite(rawDamage) ? rawDamage : 24)));
    c.hp = Math.max(0, c.hp - dmg);
    if (c.hp > 0) {
      return { ok: true, broken: null };
    }
    c.looted = true;
    c.respawnTimer = 60;
    return {
      ok: true,
      broken: {
        crateId: c.def.id,
        zone: c.def.zone,
        byId: player.id,
        byName: player.name,
        reward: c.def.reward,
        credits: c.def.reward === 'credits' ? 30 : 0,
        x: c.def.x,
        y: c.y,
        z: c.def.z,
      },
    };
  }

  public claimLootDrop(
    player: CombatPlayerProxy,
    dropId: string,
    now = Date.now()
  ): { ok: true; event: CombatLootClaimedEvent; fullyClaimed: boolean } | { ok: false; message: string } {
    const entry = this.lootDrops.get(dropId);
    if (!entry || entry.dto.expiresAt <= now) {
      return { ok: false, message: 'Loot cache has expired.' };
    }
    const d = entry.dto;
    if (player.zone !== d.zone) {
      return { ok: false, message: 'Loot cache is in another zone.' };
    }
    if (Math.hypot(player.x - d.x, player.z - d.z) > 6.5) {
      return { ok: false, message: 'Move closer to loot the cache.' };
    }
    if (d.eligibleIds.length > 0 && !d.eligibleIds.includes(player.id)) {
      return { ok: false, message: 'This loot cache is reserved for combat participants.' };
    }
    if (d.claimedBy.includes(player.id)) {
      return { ok: false, message: 'You already claimed this cache.' };
    }
    d.claimedBy.push(player.id);
    const fullyClaimed = d.eligibleIds.length > 0 && d.eligibleIds.every((id) => d.claimedBy.includes(id));
    if (fullyClaimed) {
      this.lootDrops.delete(dropId);
    }
    return {
      ok: true,
      fullyClaimed,
      event: {
        dropId: d.id,
        playerId: player.id,
        playerName: player.name,
        label: d.label,
        rarity: d.rarity,
        credits: d.credits,
        itemId: d.itemId,
        itemQty: d.itemQty,
      },
    };
  }

  private pickTargetForEnemy(e: InternalEnemy, players: CombatPlayerProxy[]): CombatPlayerProxy | null {
    let best: CombatPlayerProxy | null = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.zone !== e.def.zone || p.downed || p.hp <= 0) continue;
      const dist = Math.hypot(p.x - e.x, p.z - e.z);
      if (dist > e.def.aggroRange) continue;
      const threatVal = e.threat.get(p.id) ?? 0;
      const score = threatVal * 2.5 + Math.max(0, e.def.aggroRange - dist);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  public step(
    dtSec: number,
    players: CombatPlayerProxy[],
    now = Date.now()
  ): {
    changed: boolean;
    shots: EnemyShotEvent[];
    aoeBursts: CombatAoeBurstEvent[];
    respawnedBoss: boolean;
    snapshot: CombatSnapshotDTO;
  } {
    const dt = Math.max(0.01, Math.min(0.25, dtSec));
    const shots: EnemyShotEvent[] = [];
    const aoeBursts: CombatAoeBurstEvent[] = [];
    let changed = false;
    let respawnedBoss = false;

    // Expire old loot drops
    this.lootDrops.forEach((ld, id) => {
      if (ld.dto.expiresAt <= now) {
        this.lootDrops.delete(id);
        changed = true;
      }
    });

    // Respawn looted crates
    this.crates.forEach((c) => {
      if (c.looted) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.looted = false;
          c.hp = c.maxHp;
          c.respawnTimer = 0;
          changed = true;
        }
      }
    });

    const activeZones = new Set<string>();
    for (const p of players) {
      if (p.zone === 'spaceport' || p.zone === 'jundland') {
        activeZones.add(p.zone);
      }
    }

    this.enemies.forEach((e) => {
      if (!e.alive) {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.alive = true;
          e.hp = e.def.maxHp;
          e.phase = 1;
          e.x = e.def.homeX;
          e.z = e.def.homeZ;
          e.y = getCombatGroundHeight(e.def.zone, e.x, e.z);
          e.respawnTimer = 0;
          e.telegraphActive = false;
          e.telegraphElapsed = 0;
          e.telegraphCooldown = 4.5;
          e.threat.clear();
          e.aggroTargetId = null;
          e.aggroTargetName = null;
          if (e.def.kind === 'raid_boss') respawnedBoss = true;
          changed = true;
        }
        return;
      }

      if (!activeZones.has(e.def.zone)) {
        if (e.telegraphActive) {
          e.telegraphActive = false;
          e.telegraphElapsed = 0;
          changed = true;
        }
        return;
      }

      // Distance throttle for massive Jundland Wastes: skip distant idle enemies (>95m from all zone players)
      if (e.def.zone === 'jundland') {
        let nearAnyPlayer = false;
        for (const p of players) {
          if (p.zone === 'jundland' && Math.hypot(p.x - e.x, p.z - e.z) <= 95) {
            nearAnyPlayer = true;
            break;
          }
        }
        if (!nearAnyPlayer && Math.hypot(e.def.homeX - e.x, e.def.homeZ - e.z) <= 1.5 && !e.aggroTargetId) {
          return;
        }
      }

      const target = this.pickTargetForEnemy(e, players);
      if (target) {
        e.aggroTargetId = target.id;
        e.aggroTargetName = target.name;
        const dx = target.x - e.x;
        const dz = target.z - e.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        e.yaw = Math.atan2(dx, dz);

        // Boss AoE Slam Telegraph & Burst
        if (e.def.kind === 'raid_boss') {
          if (e.telegraphActive) {
            e.telegraphElapsed += dt;
            e.moving = false;
            changed = true;
            if (e.telegraphElapsed >= KRAYT_TELEGRAPH_DURATION_SEC) {
              e.telegraphActive = false;
              e.telegraphElapsed = 0;
              e.telegraphCooldown = e.phase === 2 ? 6.5 : KRAYT_TELEGRAPH_COOLDOWN_SEC;
              aoeBursts.push({
                enemyId: e.def.id,
                zone: e.def.zone,
                x: e.telegraphX,
                y: getCombatGroundHeight(e.def.zone, e.telegraphX, e.telegraphZ),
                z: e.telegraphZ,
                radius: KRAYT_TELEGRAPH_RADIUS,
                damage: e.phase === 2 ? KRAYT_TELEGRAPH_DAMAGE + 6 : KRAYT_TELEGRAPH_DAMAGE,
              });
            }
            return;
          }
          e.telegraphCooldown -= dt;
          if (e.telegraphCooldown <= 0 && dist <= 13.5) {
            e.telegraphActive = true;
            e.telegraphElapsed = 0;
            e.telegraphX = Number(target.x.toFixed(2));
            e.telegraphZ = Number(target.z.toFixed(2));
            e.moving = false;
            changed = true;
            return;
          }
        }

        const speedMult = e.phase === 2 ? 1.25 : 1.0;
        if (dist > e.def.preferredRange) {
          e.x += (dx / dist) * e.def.moveSpeed * speedMult * dt;
          e.z += (dz / dist) * e.def.moveSpeed * speedMult * dt;
          e.moving = true;
        } else {
          // Strafe gently around preferred range
          e.patrolPhase += dt * 1.4;
          const strafe = Math.sin(e.patrolPhase) * 1.9 * dt;
          e.x += (-dz / dist) * strafe;
          e.z += (dx / dist) * strafe;
          e.moving = true;
        }

        // Keep enemies near their tether arena so they don't wander into Mos Eisley Plaza
        const homeDist = Math.hypot(e.x - e.def.homeX, e.z - e.def.homeZ);
        if (homeDist > 22) {
          e.x = e.def.homeX + ((e.x - e.def.homeX) / homeDist) * 22;
          e.z = e.def.homeZ + ((e.z - e.def.homeZ) / homeDist) * 22;
        }
        e.y = getCombatGroundHeight(e.def.zone, e.x, e.z);
        changed = true;

        e.fireCooldown -= dt * (e.phase === 2 ? 1.3 : 1.0);
        if (e.fireCooldown <= 0 && dist <= e.def.aggroRange - 1.5) {
          e.fireCooldown = e.def.fireCooldownSec;
          const muzzleY = e.y + (e.def.kind === 'raid_boss' ? 2.2 : 1.32);
          const aimY = target.y + 1.1;
          const vx = target.x - e.x;
          const vy = aimY - muzzleY;
          const vz = target.z - e.z;
          const mag = Math.hypot(vx, vy, vz) || 1;
          const boltColor =
            e.def.kind === 'raid_boss' ? 0xf97316 : e.def.kind === 'droid' ? 0xef4444 : 0xff453a;
          shots.push({
            enemyId: e.def.id,
            zone: e.def.zone,
            origin: [e.x, muzzleY, e.z],
            dir: [vx / mag, vy / mag, vz / mag],
            speed: e.def.kind === 'raid_boss' ? 28 : 25,
            damage: e.def.damage,
            colorHex: boltColor,
            targetId: target.id,
          });
        }
      } else {
        // Gentle patrol / return home
        const dHome = Math.hypot(e.def.homeX - e.x, e.def.homeZ - e.z);
        if (dHome > 1.2) {
          e.x += ((e.def.homeX - e.x) / dHome) * 2.2 * dt;
          e.z += ((e.def.homeZ - e.z) / dHome) * 2.2 * dt;
          e.yaw = Math.atan2(e.def.homeX - e.x, e.def.homeZ - e.z);
          e.y = getCombatGroundHeight(e.def.zone, e.x, e.z);
          e.moving = true;
          changed = true;
        } else if (e.moving || e.aggroTargetId) {
          e.moving = false;
          e.aggroTargetId = null;
          e.aggroTargetName = null;
          changed = true;
        }
      }
    });

    return {
      changed,
      shots,
      aoeBursts,
      respawnedBoss,
      snapshot: this.getSnapshot(now),
    };
  }
}
