export type OuterRimFactionId =
  | 'guild'
  | 'syndicate'
  | 'spacers'
  | 'hutt_cartel'
  | 'jawa_clans';

export type ReputationTierId =
  | 'hostile'
  | 'unfriendly'
  | 'neutral'
  | 'friendly'
  | 'honored'
  | 'revered'
  | 'exalted';

export type FactionContractKind = 'hunt' | 'smuggle' | 'escort';
export type FactionContractZoneId =
  | 'cantina'
  | 'spaceport'
  | 'jundland'
  | 'mos_espa'
  | 'casino'
  | 'jabbas_palace';

export interface FactionStandingState {
  guild: number;
  syndicate: number;
  spacers: number;
  hutt_cartel: number;
  jawa_clans: number;
  pledgedFaction: OuterRimFactionId | null;
  contractsCompleted: number;
}

export interface ReputationTierDef {
  id: ReputationTierId;
  label: string;
  rank: number; // 0 (Hostile/Unfriendly), 1 (Neutral), 2 (Friendly), 3 (Honored), 4 (Revered), 5 (Exalted)
  minRep: number;
  colorCss: string;
}

export interface FactionRankDef {
  rank: number; // 1..5
  tierId: ReputationTierId;
  title: string;
  minRep: number;
  perkSummary: string;
}

export interface OuterRimFactionDef {
  id: OuterRimFactionId;
  name: string;
  shortName: string;
  sigil: string;
  hqLabel: string;
  accentHex: string;
  accentTextCss: string;
  borderCss: string;
  description: string;
  allyId: OuterRimFactionId | null;
  rivalId: OuterRimFactionId | null;
  ranks: FactionRankDef[];
}

export interface FactionRankSnapshot {
  factionId: OuterRimFactionId;
  rep: number;
  tier: ReputationTierDef;
  rank: number; // 0..5
  title: string;
  perkSummary: string;
  nextThreshold: number | null;
  progressPct: number;
}

export interface CombinedFactionGuildPerks {
  damageMult: number;
  creditBonusMult: number;
  speedMult: number;
  bonusMaxHp: number;
  bonusMaxEnergy: number;
  bonusEnergyRegen: number;
  taxiDiscountMult: number;
  shopDiscountMult: number;
  wagerBonusMult: number;
  repGainMult: number;
  bonusSalvageScrap: number;
  primaryTitle: string;
  primaryFaction: OuterRimFactionId;
  ranks: Record<OuterRimFactionId, FactionRankSnapshot>;
}

export interface FactionWaypoint {
  zone: FactionContractZoneId;
  x: number;
  z: number;
  label: string;
}

export interface FactionContractDTO {
  id: string;
  templateId: string;
  faction: OuterRimFactionId;
  kind: FactionContractKind;
  title: string;
  briefing: string;
  targetZone: FactionContractZoneId;
  targetLabel: string;
  requiredCount: number;
  targetEnemyIds?: string[];
  waypoints?: FactionWaypoint[];
  durationSec: number;
  rewardCredits: number;
  rewardRep: number;
  rewardGuildXp: number;
  minRank: number;
}

export interface ActiveFactionContractDTO extends FactionContractDTO {
  acceptedAt: number;
  expiresAt: number;
  progress: number;
  completed: boolean;
}

export interface FactionRequisitionDef {
  id: string;
  faction: OuterRimFactionId;
  minRank: number;
  itemId: string;
  name: string;
  description: string;
  creditCost: number;
  isUniqueGear: boolean;
  qty: number;
}

export interface FactionSalvageTurnInDef {
  itemId: string;
  label: string;
  repGain: number;
  creditPayout: number;
  guildXp: number;
  preferredFactions: OuterRimFactionId[];
}

export interface RepDeltaChange {
  factionId: OuterRimFactionId;
  delta: number;
  newValue: number;
  oldRank: number;
  newRank: number;
  newTierLabel: string;
  newTitle: string;
  rankUp: boolean;
}

// ============================================================================
// GUILD TYPES & VALIDATION CONSTANTS (Synced with firebase-blueprint.json)
// ============================================================================

export type GuildRole = 'leader' | 'officer' | 'member';
export type GuildLogKind = 'announcement' | 'donation' | 'milestone' | 'join';

export const GUILD_NAME_MIN = 3;
export const GUILD_NAME_MAX = 28;
export const GUILD_TAG_MIN = 2;
export const GUILD_TAG_MAX = 4;
export const GUILD_MOTTO_MAX = 96;
export const GUILD_LOG_MSG_MAX = 160;
export const GUILD_CREATE_COST_CR = 100;
export const GUILD_MAX_MEMBERS = 50;

export const GUILD_NAME_REGEX = /^[a-zA-Z0-9 _'-]+$/;
export const GUILD_TAG_REGEX = /^[A-Z0-9]+$/;

export interface GuildRecord {
  guildId: string;
  name: string;
  tag: string;
  motto: string;
  factionId: OuterRimFactionId;
  leaderId: string;
  leaderName: string;
  isPublic: boolean;
  level: number;
  xp: number;
  treasuryCredits: number;
  memberCount: number;
  isPreset?: boolean;
  updatedAtMs?: number;
}

export interface GuildMemberRecord {
  memberId: string;
  guildId: string;
  callsign: string;
  classId: string;
  role: GuildRole;
  contributionXp: number;
  donatedCredits: number;
  joinedAtMs?: number;
}

export interface GuildLogEntry {
  id: string;
  guildId: string;
  authorId: string;
  authorName: string;
  kind: GuildLogKind;
  message: string;
  createdAtMs: number;
}

export interface GuildLevelInfo {
  level: number;
  xp: number;
  nextLevelXp: number | null;
  progressPct: number;
  unlockedPerks: string[];
  nextPerkPreview: string | null;
}

export interface LocalGuildState {
  guild: GuildRecord | null;
  members: GuildMemberRecord[];
  logs: GuildLogEntry[];
}

// ============================================================================
// CONSTANTS & REGISTRIES
// ============================================================================

export const MIN_REPUTATION = -1000;
export const MAX_REPUTATION = 2500;
export const FACTION_CONTRACT_ROTATION_MS = 10 * 60 * 1000;

export const OUTER_RIM_FACTION_ORDER: OuterRimFactionId[] = [
  'guild',
  'syndicate',
  'spacers',
  'hutt_cartel',
  'jawa_clans',
];

export const REPUTATION_TIERS: ReputationTierDef[] = [
  { id: 'hostile', label: 'Hostile', rank: 0, minRep: -1000, colorCss: 'text-red-400' },
  { id: 'unfriendly', label: 'Unfriendly', rank: 0, minRep: -350, colorCss: 'text-orange-400' },
  { id: 'neutral', label: 'Neutral', rank: 1, minRep: -99, colorCss: 'text-amber-200' },
  { id: 'friendly', label: 'Friendly', rank: 2, minRep: 150, colorCss: 'text-emerald-300' },
  { id: 'honored', label: 'Honored', rank: 3, minRep: 400, colorCss: 'text-sky-300' },
  { id: 'revered', label: 'Revered', rank: 4, minRep: 800, colorCss: 'text-violet-300' },
  { id: 'exalted', label: 'Exalted', rank: 5, minRep: 1400, colorCss: 'text-amber-300' },
];

export const OUTER_RIM_FACTIONS: Record<OuterRimFactionId, OuterRimFactionDef> = {
  guild: {
    id: 'guild',
    name: "Bounty Hunters' Guild",
    shortName: 'Bounty Guild',
    sigil: 'BHG',
    hqLabel: "Chalmun's Cantina & Mos Eisley",
    accentHex: '#ef4444',
    accentTextCss: 'text-red-300',
    borderCss: 'border-red-500/70',
    description:
      'Licensed Outer Rim trackers specializing in high-value Raider, Skiffmaster, and Apex Krayt warrants.',
    allyId: 'spacers',
    rivalId: 'syndicate',
    ranks: [
      { rank: 1, tierId: 'neutral', title: 'Freelance Tracker', minRep: 0, perkSummary: 'Standard Guild Warrants' },
      { rank: 2, tierId: 'friendly', title: 'Licensed Hunter', minRep: 150, perkSummary: '+5% Blaster Damage' },
      { rank: 3, tierId: 'honored', title: 'Guild Enforcer', minRep: 400, perkSummary: '+10% Blaster Damage' },
      { rank: 4, tierId: 'revered', title: 'Master Marksman', minRep: 800, perkSummary: '+15% Damage · +10 Energy' },
      { rank: 5, tierId: 'exalted', title: 'Apex Bounty Legend', minRep: 1400, perkSummary: '+20% Damage · +20 Energy' },
    ],
  },
  syndicate: {
    id: 'syndicate',
    name: 'Crimson Syndicate',
    shortName: 'Syndicate',
    sigil: 'CSY',
    hqLabel: "Krayt's Luck Casino & West Bazaar",
    accentHex: '#a855f7',
    accentTextCss: 'text-purple-300',
    borderCss: 'border-purple-500/70',
    description:
      'Underworld brokers paying steep margins for covert smuggling, Sabacc tables, and spice dead-drops.',
    allyId: 'hutt_cartel',
    rivalId: 'guild',
    ranks: [
      { rank: 1, tierId: 'neutral', title: 'Back-Alley Runner', minRep: 0, perkSummary: 'Syndicate Contraband Access' },
      { rank: 2, tierId: 'friendly', title: 'Smuggler Courier', minRep: 150, perkSummary: '+8% Credit Payouts' },
      { rank: 3, tierId: 'honored', title: 'Syndicate Broker', minRep: 400, perkSummary: '+15% Credits · 15% Taxi Off' },
      { rank: 4, tierId: 'revered', title: 'Black-Sun Operative', minRep: 800, perkSummary: '+22% Credits · 30% Taxi Off' },
      { rank: 5, tierId: 'exalted', title: 'Underworld Capo', minRep: 1400, perkSummary: '+30% Credits · 50% Taxi Off' },
    ],
  },
  spacers: {
    id: 'spacers',
    name: 'Free Spacers Coalition',
    shortName: 'Free Spacers',
    sigil: 'FSC',
    hqLabel: 'Mos Eisley Spaceport & Mos Espa Plaza',
    accentHex: '#38bdf8',
    accentTextCss: 'text-sky-300',
    borderCss: 'border-sky-500/70',
    description:
      'Frontier pilots, moisture farmers, and caravan scouts keeping Tatooine trade routes open.',
    allyId: 'guild',
    rivalId: 'hutt_cartel',
    ranks: [
      { rank: 1, tierId: 'neutral', title: 'Drift Pilot', minRep: 0, perkSummary: 'Convoy Escort Contracts' },
      { rank: 2, tierId: 'friendly', title: 'Convoy Scout', minRep: 150, perkSummary: '+4% Speed · +10 Max HP' },
      { rank: 3, tierId: 'honored', title: 'Outpost Ranger', minRep: 400, perkSummary: '+7% Speed · +20 Max HP' },
      { rank: 4, tierId: 'revered', title: 'Dune Pathfinder', minRep: 800, perkSummary: '+10% Speed · +30 HP · +2 Regen' },
      { rank: 5, tierId: 'exalted', title: 'Outer Rim Marshal', minRep: 1400, perkSummary: '+12% Speed · +45 HP · +4 Regen' },
    ],
  },
  hutt_cartel: {
    id: 'hutt_cartel',
    name: 'Hutt Cartel',
    shortName: 'Hutt Cartel',
    sigil: 'HUT',
    hqLabel: "Jabba's Palace & Mos Espa Arena",
    accentHex: '#f59e0b',
    accentTextCss: 'text-amber-300',
    borderCss: 'border-amber-500/70',
    description:
      "Jabba Desilijic Tiure's ruling crime empire controlling Boonta Eve Podracing, Carkoon justice, and palace tribute.",
    allyId: 'syndicate',
    rivalId: 'spacers',
    ranks: [
      { rank: 1, tierId: 'neutral', title: 'Palace Supplicant', minRep: 0, perkSummary: 'Cartel Arena & Palace Contracts' },
      { rank: 2, tierId: 'friendly', title: 'Cartel Collector', minRep: 150, perkSummary: '+8% Podrace & Sabacc Wins' },
      { rank: 3, tierId: 'honored', title: 'Palace Enforcer', minRep: 400, perkSummary: '+14% Wins · +10 Max HP' },
      { rank: 4, tierId: 'revered', title: 'Desilijic Majordomo', minRep: 800, perkSummary: '+20% Wins · +15 Max HP' },
      { rank: 5, tierId: 'exalted', title: 'Grand Kajidic Champion', minRep: 1400, perkSummary: '+25% Wins · +25 Max HP' },
    ],
  },
  jawa_clans: {
    id: 'jawa_clans',
    name: 'Jawa Trade Clans',
    shortName: 'Jawa Clans',
    sigil: 'JTC',
    hqLabel: "Jundland Sandcrawler & Watto's Yard",
    accentHex: '#ea580c',
    accentTextCss: 'text-orange-300',
    borderCss: 'border-orange-500/70',
    description:
      'Nomadic sandcrawler scavengers trading salvaged droid cores, beskar scrap, and speeder tuning across the Wastes.',
    allyId: null,
    rivalId: null,
    ranks: [
      { rank: 1, tierId: 'neutral', title: 'Scrap Barterer', minRep: 0, perkSummary: 'Standard Clan Trade' },
      { rank: 2, tierId: 'friendly', title: 'Utinni Friend', minRep: 150, perkSummary: '8% Off Shops' },
      { rank: 3, tierId: 'honored', title: 'Sandcrawler Broker', minRep: 400, perkSummary: '14% Off Shops · +1 Bonus Scrap' },
      { rank: 4, tierId: 'revered', title: 'Master Scavenger', minRep: 800, perkSummary: '20% Off Shops · +1 Bonus Scrap' },
      { rank: 5, tierId: 'exalted', title: 'Clan Chief Ally', minRep: 1400, perkSummary: '25% Off Shops · +2 Bonus Scrap' },
    ],
  },
};

export const FACTION_REQUISITIONS: FactionRequisitionDef[] = [
  {
    id: 'req_guild_visor',
    faction: 'guild',
    minRank: 2,
    itemId: 'guild_rangefinder',
    name: 'Guild Targeting Rangefinder',
    description: 'Mandalorian-calibrated optics issued to Licensed Hunters. Permanently increases Blaster Damage by +5.',
    creditCost: 240,
    isUniqueGear: true,
    qty: 1,
  },
  {
    id: 'req_guild_bacta',
    faction: 'guild',
    minRank: 1,
    itemId: 'bacta_vial',
    name: 'Guild Field Med-Pack (x3 Bacta)',
    description: 'Three emergency bacta stim vials subsidized for active bounty trackers.',
    creditCost: 75,
    isUniqueGear: false,
    qty: 3,
  },
  {
    id: 'req_syndicate_band',
    faction: 'syndicate',
    minRank: 2,
    itemId: 'syndicate_holocloak',
    name: 'Crimson Cipher Wristband',
    description: 'Black-market capacitor weave worn by Syndicate Couriers. Permanently adds +15 Max Energy and +3 Regen.',
    creditCost: 260,
    isUniqueGear: true,
    qty: 1,
  },
  {
    id: 'req_syndicate_scrap',
    faction: 'syndicate',
    minRank: 3,
    itemId: 'raider_scrap',
    name: 'Contraband Beskar Parcel (x2)',
    description: 'Two unmarked salvaged beskar alloy plates ready for resale or armory trade.',
    creditCost: 130,
    isUniqueGear: false,
    qty: 2,
  },
  {
    id: 'req_spacers_harness',
    faction: 'spacers',
    minRank: 2,
    itemId: 'spacer_flight_harness',
    name: 'Free Spacer Flight Harness',
    description: 'Reinforced frontier pilot rig. Permanently grants +20 Max HP and +5% Move Speed.',
    creditCost: 230,
    isUniqueGear: true,
    qty: 1,
  },
  {
    id: 'req_spacers_bacta',
    faction: 'spacers',
    minRank: 1,
    itemId: 'bacta_vial',
    name: 'Caravan First-Aid Kit (x2 Bacta)',
    description: 'Two desert-sealed bacta stim vials stocked for convoy scouts.',
    creditCost: 52,
    isUniqueGear: false,
    qty: 2,
  },
  {
    id: 'req_hutt_medallion',
    faction: 'hutt_cartel',
    minRank: 3,
    itemId: 'hutt_beskar_medallion',
    name: 'Kajidic Enforcer Medallion',
    description: 'Heavy gilded Cartel crest forged in Mos Espa. Permanently grants +30 Max HP.',
    creditCost: 340,
    isUniqueGear: true,
    qty: 1,
  },
  {
    id: 'req_hutt_bacta',
    faction: 'hutt_cartel',
    minRank: 2,
    itemId: 'bacta_vial',
    name: 'Palace Guard Stim Crate (x4 Bacta)',
    description: 'Four high-grade bacta vials from the Jabba Palace vault.',
    creditCost: 95,
    isUniqueGear: false,
    qty: 4,
  },
  {
    id: 'req_jawa_coil',
    faction: 'jawa_clans',
    minRank: 3,
    itemId: 'jawa_ion_coil',
    name: 'Jawa Overclocked Ion Coil',
    description: 'Sandcrawler-tuned plasma accelerator. Permanently grants +8 Blaster Damage and +15 Max Energy.',
    creditCost: 360,
    isUniqueGear: true,
    qty: 1,
  },
  {
    id: 'req_jawa_plate',
    faction: 'jawa_clans',
    minRank: 2,
    itemId: 'watto_durasteel_plate',
    name: 'Sandcrawler Hull Plate',
    description: 'Reinforced durasteel plating salvaged from the Jundland Wastes (+15 Max HP).',
    creditCost: 115,
    isUniqueGear: true,
    qty: 1,
  },
];

export const FACTION_SALVAGE_TURNINS: FactionSalvageTurnInDef[] = [
  {
    itemId: 'raider_scrap',
    label: 'Salvaged Beskar Alloy',
    repGain: 65,
    creditPayout: 80,
    guildXp: 45,
    preferredFactions: ['jawa_clans', 'guild', 'spacers'],
  },
  {
    itemId: 'krayt_pearl',
    label: 'Krayt Dragon Pearl',
    repGain: 185,
    creditPayout: 320,
    guildXp: 140,
    preferredFactions: ['hutt_cartel', 'syndicate', 'guild'],
  },
  {
    itemId: 'rancor_tooth',
    label: 'Bull Rancor Fang Trophy',
    repGain: 240,
    creditPayout: 460,
    guildXp: 180,
    preferredFactions: ['hutt_cartel', 'guild', 'syndicate'],
  },
];

// ============================================================================
// GUILD LEVELS, PERKS & OUTER RIM STARTER GUILDS
// ============================================================================

export const GUILD_LEVEL_TABLE: Array<{ level: number; minXp: number; perkLabel: string }> = [
  { level: 1, minXp: 0, perkLabel: 'Guild Tag [TAG] & Bulletin Board' },
  { level: 2, minXp: 250, perkLabel: '+5% Credit Payouts' },
  { level: 3, minXp: 650, perkLabel: '+10 Max HP for All Members' },
  { level: 4, minXp: 1200, perkLabel: '+10% Faction Reputation Gain' },
  { level: 5, minXp: 2000, perkLabel: '+5% Blaster Damage & +10 Max Energy' },
  { level: 6, minXp: 3000, perkLabel: '10% Shop & Taxi Discount' },
  { level: 7, minXp: 4200, perkLabel: '+10% Credit Payouts & +15 Max HP' },
  { level: 8, minXp: 5700, perkLabel: '+15% Faction Reputation Gain' },
  { level: 9, minXp: 7500, perkLabel: '+8% Blaster Damage & 15% Shop Discount' },
  { level: 10, minXp: 10000, perkLabel: 'Apex Charter: +15% Credits, +20 HP, +10% Damage' },
];

export const PRESET_OUTER_RIM_GUILDS: GuildRecord[] = [
  {
    guildId: 'charter_dune_mandos',
    name: 'Dune Mandalorians',
    tag: 'MND',
    motto: 'Track every warrant across the twin suns. This is the Way.',
    factionId: 'guild',
    leaderId: 'npc_din_kestrel',
    leaderName: 'Din Kestrel',
    isPublic: true,
    level: 3,
    xp: 740,
    treasuryCredits: 1450,
    memberCount: 6,
    isPreset: true,
  },
  {
    guildId: 'charter_black_sun',
    name: 'Crimson Spice Runners',
    tag: 'CSR',
    motto: 'Fast ships, clean ledgers, high stakes at Krayt’s Luck.',
    factionId: 'syndicate',
    leaderId: 'npc_sable_vos',
    leaderName: 'Sable Vos',
    isPublic: true,
    level: 2,
    xp: 380,
    treasuryCredits: 2100,
    memberCount: 5,
    isPreset: true,
  },
  {
    guildId: 'charter_twin_sun',
    name: 'Twin-Sun Navigators',
    tag: 'TWS',
    motto: 'Keeping the Mos Eisley to Mos Espa highway clear of raiders.',
    factionId: 'spacers',
    leaderId: 'npc_jek_daro',
    leaderName: 'Jek Daro',
    isPublic: true,
    level: 2,
    xp: 310,
    treasuryCredits: 980,
    memberCount: 4,
    isPreset: true,
  },
  {
    guildId: 'charter_desilijic',
    name: 'Desilijic Enforcers',
    tag: 'HUT',
    motto: 'Tribute flows to the Palace. Boonta Eve champions ride with us.',
    factionId: 'hutt_cartel',
    leaderId: 'npc_gorgath',
    leaderName: 'Gorgath',
    isPublic: true,
    level: 3,
    xp: 890,
    treasuryCredits: 3200,
    memberCount: 7,
    isPreset: true,
  },
];

// ============================================================================
// CONTRACT TEMPLATES ACROSS ALL 5 FACTIONS
// ============================================================================

interface FactionContractTemplate {
  templateId: string;
  faction: OuterRimFactionId;
  kind: FactionContractKind;
  title: string;
  briefing: string;
  targetZone: FactionContractZoneId;
  targetLabel: string;
  requiredCount: number;
  targetEnemyIds?: string[];
  waypoints?: FactionWaypoint[];
  durationSec: number;
  rewardCredits: number;
  rewardRep: number;
  rewardGuildXp: number;
  minRank: number;
}

export const FACTION_CONTRACT_TEMPLATES: FactionContractTemplate[] = [
  // BOUNTY GUILD
  {
    templateId: 'guild_dune_sweep',
    faction: 'guild',
    kind: 'hunt',
    title: 'Northern Dune Raider Sweep',
    briefing: 'Clear 2 Sand Raiders probing the moisture vaporators north of Mos Eisley.',
    targetZone: 'spaceport',
    targetLabel: 'Northern Dune Raiders',
    requiredCount: 2,
    targetEnemyIds: ['raider_west', 'raider_east', 'captain_skar'],
    durationSec: 420,
    rewardCredits: 140,
    rewardRep: 90,
    rewardGuildXp: 65,
    minRank: 1,
  },
  {
    templateId: 'guild_skar_headhunt',
    faction: 'guild',
    kind: 'hunt',
    title: 'Red Warrant: Captain Skar',
    briefing: 'Eliminate Raider Captain Skar in the Northern Dunes and log the guild warrant.',
    targetZone: 'spaceport',
    targetLabel: 'Captain Skar',
    requiredCount: 1,
    targetEnemyIds: ['captain_skar'],
    durationSec: 480,
    rewardCredits: 225,
    rewardRep: 145,
    rewardGuildXp: 110,
    minRank: 1,
  },
  {
    templateId: 'guild_krayt_cull',
    faction: 'guild',
    kind: 'hunt',
    title: 'Apex Krayt Extermination',
    briefing: 'Bring down the Apex Dune Krayt inside Jundland Canyon for a top Guild payout.',
    targetZone: 'jundland',
    targetLabel: 'Apex Dune Krayt',
    requiredCount: 1,
    targetEnemyIds: ['krayt_apex_boss'],
    durationSec: 600,
    rewardCredits: 440,
    rewardRep: 240,
    rewardGuildXp: 190,
    minRank: 1,
  },
  // CRIMSON SYNDICATE
  {
    templateId: 'syndicate_coaxium_run',
    faction: 'syndicate',
    kind: 'smuggle',
    title: 'Coaxium Vial Dead-Drop',
    briefing: 'Recover the concealed canister in West Bazaar and smuggle it to Chalmun’s back booth.',
    targetZone: 'spaceport',
    targetLabel: 'Coaxium Dead-Drop',
    requiredCount: 2,
    waypoints: [
      { zone: 'spaceport', x: -24.5, z: 9.5, label: 'West Bazaar Drop Cache' },
      { zone: 'cantina', x: 10.6, z: -9.8, label: 'Cantina Syndicate Lockbox' },
    ],
    durationSec: 420,
    rewardCredits: 175,
    rewardRep: 110,
    rewardGuildXp: 80,
    minRank: 1,
  },
  {
    templateId: 'syndicate_casino_ledger',
    faction: 'syndicate',
    kind: 'smuggle',
    title: 'Canto Vault Cipher Delivery',
    briefing: 'Collect encrypted credit chips at Docking Bay 7 and deliver them inside Krayt’s Luck.',
    targetZone: 'spaceport',
    targetLabel: 'Vault Cipher Run',
    requiredCount: 2,
    waypoints: [
      { zone: 'spaceport', x: 20.5, z: -12.5, label: 'Docking Bay 7 Crate' },
      { zone: 'casino', x: 8.5, z: -12.0, label: 'Casino Broker Alcove' },
    ],
    durationSec: 480,
    rewardCredits: 220,
    rewardRep: 135,
    rewardGuildXp: 95,
    minRank: 1,
  },
  {
    templateId: 'syndicate_canyon_enforcers',
    faction: 'syndicate',
    kind: 'hunt',
    title: 'Silence Rival Hijackers',
    briefing: 'Neutralize 2 rival ambushers along the Jundland Canyon pass.',
    targetZone: 'jundland',
    targetLabel: 'Canyon Ambushers',
    requiredCount: 2,
    targetEnemyIds: ['wastes_raider_1', 'wastes_raider_2', 'smuggler_guard_1', 'smuggler_guard_2'],
    durationSec: 480,
    rewardCredits: 195,
    rewardRep: 120,
    rewardGuildXp: 85,
    minRank: 1,
  },
  // FREE SPACERS
  {
    templateId: 'spacers_vaporator_patrol',
    faction: 'spacers',
    kind: 'escort',
    title: 'Mos Eisley Perimeter Beacon Patrol',
    briefing: 'Calibrate 3 frontier defense beacons circling Mos Eisley and the Northern Rim.',
    targetZone: 'spaceport',
    targetLabel: 'Perimeter Nav-Beacons',
    requiredCount: 3,
    waypoints: [
      { zone: 'spaceport', x: -13.5, z: -22.0, label: 'West Rim Beacon' },
      { zone: 'spaceport', x: 11.5, z: -24.0, label: 'North Vaporator Relay' },
      { zone: 'spaceport', x: 22.5, z: 4.0, label: 'East Gate Relay' },
    ],
    durationSec: 420,
    rewardCredits: 155,
    rewardRep: 100,
    rewardGuildXp: 75,
    minRank: 1,
  },
  {
    templateId: 'spacers_track_relay',
    faction: 'spacers',
    kind: 'escort',
    title: 'Mos Espa Circuit Telemetry Run',
    briefing: 'Inspect 3 raceway transponder beacons from the Grand Boulevard to the Arena Lobby.',
    targetZone: 'mos_espa',
    targetLabel: 'Circuit Transponders',
    requiredCount: 3,
    waypoints: [
      { zone: 'mos_espa', x: -8.5, z: 68.0, label: 'West Plaza Pylon' },
      { zone: 'mos_espa', x: 9.0, z: 60.0, label: 'East Approach Pylon' },
      { zone: 'mos_espa', x: 0.0, z: 54.0, label: 'Arena Lobby Relay' },
    ],
    durationSec: 420,
    rewardCredits: 165,
    rewardRep: 110,
    rewardGuildXp: 80,
    minRank: 1,
  },
  {
    templateId: 'spacers_raider_clear',
    faction: 'spacers',
    kind: 'hunt',
    title: 'Clear the Trade Caravan Lane',
    briefing: 'Defeat 3 hostiles threatening Mos Eisley or Jundland supply lanes.',
    targetZone: 'spaceport',
    targetLabel: 'Trade Lane Hostiles',
    requiredCount: 3,
    targetEnemyIds: [
      'raider_west',
      'raider_east',
      'space_droid_1',
      'captain_skar',
      'wastes_raider_1',
      'wastes_raider_2',
      'wastes_droid_1',
      'smuggler_guard_1',
      'smuggler_guard_2',
    ],
    durationSec: 540,
    rewardCredits: 205,
    rewardRep: 130,
    rewardGuildXp: 95,
    minRank: 1,
  },
  // HUTT CARTEL
  {
    templateId: 'hutt_arena_tribute',
    faction: 'hutt_cartel',
    kind: 'smuggle',
    title: 'Boonta Eve Tribute Collection',
    briefing: 'Collect the Arena Box Office ledger in Mos Espa and deliver it to the Plaza Fountain drop.',
    targetZone: 'mos_espa',
    targetLabel: 'Arena Tribute Ledger',
    requiredCount: 2,
    waypoints: [
      { zone: 'mos_espa', x: 4.5, z: 53.0, label: 'Arena Box Office Drop' },
      { zone: 'mos_espa', x: 0.0, z: 83.0, label: 'Plaza Cartel Courier' },
    ],
    durationSec: 420,
    rewardCredits: 190,
    rewardRep: 120,
    rewardGuildXp: 90,
    minRank: 1,
  },
  {
    templateId: 'hutt_carkoon_purge',
    faction: 'hutt_cartel',
    kind: 'hunt',
    title: 'Carkoon Rim Reckoning',
    briefing: 'Eliminate Vekkar the Skiffmaster or 2 canyon raiders encroaching on Jabba’s desert territory.',
    targetZone: 'jundland',
    targetLabel: 'Carkoon & Canyon Raiders',
    requiredCount: 2,
    targetEnemyIds: ['carkoon_skiffmaster', 'wastes_raider_1', 'wastes_raider_2', 'smuggler_guard_1'],
    durationSec: 540,
    rewardCredits: 255,
    rewardRep: 155,
    rewardGuildXp: 115,
    minRank: 1,
  },
  // JAWA TRADE CLANS
  {
    templateId: 'jawa_droid_salvage',
    faction: 'jawa_clans',
    kind: 'hunt',
    title: 'Rogue Droid Core Harvest',
    briefing: 'Scrap 2 rogue combat droids in Mos Eisley or the Jundland Wastes for Jawa salvage clans.',
    targetZone: 'spaceport',
    targetLabel: 'Rogue Patrol Droids',
    requiredCount: 2,
    targetEnemyIds: ['space_droid_1', 'wastes_droid_1'],
    durationSec: 480,
    rewardCredits: 175,
    rewardRep: 125,
    rewardGuildXp: 90,
    minRank: 1,
  },
  {
    templateId: 'jawa_jundland_beacons',
    faction: 'jawa_clans',
    kind: 'escort',
    title: 'Sandcrawler Salvage Transponders',
    briefing: 'Ping 2 salvage transponders along the Jundland highway for the traveling Jawa clan.',
    targetZone: 'jundland',
    targetLabel: 'Jawa Salvage Beacons',
    requiredCount: 2,
    waypoints: [
      { zone: 'jundland', x: 8.0, z: 10.0, label: 'South Trailhead Transponder' },
      { zone: 'jundland', x: -12.0, z: 14.0, label: 'Dune Salvage Marker' },
    ],
    durationSec: 480,
    rewardCredits: 160,
    rewardRep: 115,
    rewardGuildXp: 85,
    minRank: 1,
  },
];

// ============================================================================
// CORE REPUTATION & PERK COMPUTATION FUNCTIONS
// ============================================================================

export function isValidOuterRimFactionId(val: unknown): val is OuterRimFactionId {
  return typeof val === 'string' && val in OUTER_RIM_FACTIONS;
}

export function createEmptyFactionStanding(): FactionStandingState {
  return {
    guild: 0,
    syndicate: 0,
    spacers: 0,
    hutt_cartel: 0,
    jawa_clans: 0,
    pledgedFaction: null,
    contractsCompleted: 0,
  };
}

export function sanitizeFactionStanding(raw: unknown): FactionStandingState {
  if (!raw || typeof raw !== 'object') return createEmptyFactionStanding();
  const r = raw as Record<string, unknown>;
  const clampRep = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(MIN_REPUTATION, Math.min(MAX_REPUTATION, Math.round(v)))
      : 0;
  const clampCount = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100000, Math.round(v))) : 0;
  return {
    guild: clampRep(r.guild),
    syndicate: clampRep(r.syndicate),
    spacers: clampRep(r.spacers),
    hutt_cartel: clampRep(r.hutt_cartel),
    jawa_clans: clampRep(r.jawa_clans),
    pledgedFaction: isValidOuterRimFactionId(r.pledgedFaction) ? r.pledgedFaction : null,
    contractsCompleted: clampCount(r.contractsCompleted),
  };
}

export function getReputationTier(repRaw: number): ReputationTierDef {
  const rep = Math.max(MIN_REPUTATION, Math.min(MAX_REPUTATION, Math.round(Number.isFinite(repRaw) ? repRaw : 0)));
  let current = REPUTATION_TIERS[0];
  for (let i = 0; i < REPUTATION_TIERS.length; i++) {
    if (rep >= REPUTATION_TIERS[i].minRep) {
      current = REPUTATION_TIERS[i];
    }
  }
  return current;
}

export function getFactionRankSnapshot(
  factionId: OuterRimFactionId,
  repRaw: number
): FactionRankSnapshot {
  const def = OUTER_RIM_FACTIONS[factionId];
  const rep = Math.max(MIN_REPUTATION, Math.min(MAX_REPUTATION, Math.round(Number.isFinite(repRaw) ? repRaw : 0)));
  const tier = getReputationTier(rep);

  if (tier.rank === 0) {
    const nextMin = tier.id === 'hostile' ? -350 : -99;
    const prevMin = tier.id === 'hostile' ? MIN_REPUTATION : -350;
    const progressPct = Math.max(
      0,
      Math.min(100, Math.round(((rep - prevMin) / Math.max(1, nextMin - prevMin)) * 100))
    );
    return {
      factionId,
      rep,
      tier,
      rank: 0,
      title: tier.id === 'hostile' ? 'Marked Hostile' : 'Distrusted Outsider',
      perkSummary: tier.id === 'hostile' ? '+15% Vendor Surcharge' : 'No Faction Perks',
      nextThreshold: nextMin,
      progressPct,
    };
  }

  let currentRank = def.ranks[0];
  let nextRank: FactionRankDef | null = null;
  for (let i = 0; i < def.ranks.length; i++) {
    if (rep >= def.ranks[i].minRep) {
      currentRank = def.ranks[i];
      nextRank = def.ranks[i + 1] ?? null;
    }
  }

  const baseMin = currentRank.rank === 1 ? -99 : currentRank.minRep;
  const progressPct = nextRank
    ? Math.max(
        0,
        Math.min(100, Math.round(((rep - baseMin) / Math.max(1, nextRank.minRep - baseMin)) * 100))
      )
    : 100;

  return {
    factionId,
    rep,
    tier,
    rank: currentRank.rank,
    title: currentRank.title,
    perkSummary: currentRank.perkSummary,
    nextThreshold: nextRank ? nextRank.minRep : null,
    progressPct,
  };
}

export function getGuildLevelInfo(xpRaw: number): GuildLevelInfo {
  const xp = Math.max(0, Math.round(Number.isFinite(xpRaw) ? xpRaw : 0));
  let curIdx = 0;
  for (let i = 0; i < GUILD_LEVEL_TABLE.length; i++) {
    if (xp >= GUILD_LEVEL_TABLE[i].minXp) curIdx = i;
  }
  const cur = GUILD_LEVEL_TABLE[curIdx];
  const next = GUILD_LEVEL_TABLE[curIdx + 1] ?? null;
  const progressPct = next
    ? Math.max(
        0,
        Math.min(100, Math.round(((xp - cur.minXp) / Math.max(1, next.minXp - cur.minXp)) * 100))
      )
    : 100;
  return {
    level: cur.level,
    xp,
    nextLevelXp: next ? next.minXp : null,
    progressPct,
    unlockedPerks: GUILD_LEVEL_TABLE.slice(0, curIdx + 1).map((r) => `Lv ${r.level}: ${r.perkLabel}`),
    nextPerkPreview: next ? `Lv ${next.level}: ${next.perkLabel}` : null,
  };
}

export function computeCombinedFactionGuildPerks(
  standingRaw?: Partial<FactionStandingState> | null,
  guildLevelRaw = 0
): CombinedFactionGuildPerks {
  const s = sanitizeFactionStanding(standingRaw);
  const gLv = Math.max(0, Math.min(10, Math.floor(Number.isFinite(guildLevelRaw) ? guildLevelRaw : 0)));

  const ranks: Record<OuterRimFactionId, FactionRankSnapshot> = {
    guild: getFactionRankSnapshot('guild', s.guild),
    syndicate: getFactionRankSnapshot('syndicate', s.syndicate),
    spacers: getFactionRankSnapshot('spacers', s.spacers),
    hutt_cartel: getFactionRankSnapshot('hutt_cartel', s.hutt_cartel),
    jawa_clans: getFactionRankSnapshot('jawa_clans', s.jawa_clans),
  };

  // Faction passive bonuses
  const guildDmg = [1, 1, 1.05, 1.1, 1.15, 1.2][ranks.guild.rank] ?? 1;
  const guildEnergy = [0, 0, 0, 0, 10, 20][ranks.guild.rank] ?? 0;

  const syndCredits = [1, 1, 1.08, 1.15, 1.22, 1.3][ranks.syndicate.rank] ?? 1;
  const syndTaxi = [1, 1, 1, 0.85, 0.7, 0.5][ranks.syndicate.rank] ?? 1;

  const spacerSpeed = [1, 1, 1.04, 1.07, 1.1, 1.12][ranks.spacers.rank] ?? 1;
  const spacerHp = [0, 0, 10, 20, 30, 45][ranks.spacers.rank] ?? 0;
  const spacerRegen = [0, 0, 0, 0, 2, 4][ranks.spacers.rank] ?? 0;

  const huttWager = [1, 1, 1.08, 1.14, 1.2, 1.25][ranks.hutt_cartel.rank] ?? 1;
  const huttHp = [0, 0, 0, 10, 15, 25][ranks.hutt_cartel.rank] ?? 0;

  const jawaShopDisc =
    ranks.jawa_clans.tier.id === 'hostile'
      ? 1.15
      : ([1, 1, 0.92, 0.86, 0.8, 0.75][ranks.jawa_clans.rank] ?? 1);
  const jawaScrap = [0, 0, 0, 1, 1, 2][ranks.jawa_clans.rank] ?? 0;

  // Player Guild Level passive bonuses
  const guildBonusCredits = gLv >= 10 ? 0.15 : gLv >= 7 ? 0.1 : gLv >= 2 ? 0.05 : 0;
  const guildBonusHp = gLv >= 10 ? 20 : gLv >= 7 ? 15 : gLv >= 3 ? 10 : 0;
  const guildRepBonus = gLv >= 8 ? 0.15 : gLv >= 4 ? 0.1 : 0;
  const guildBonusDmg = gLv >= 10 ? 0.1 : gLv >= 9 ? 0.08 : gLv >= 5 ? 0.05 : 0;
  const guildBonusEnergy = gLv >= 5 ? 10 : 0;
  const guildShopMult = gLv >= 9 ? 0.85 : gLv >= 6 ? 0.9 : 1;

  // Primary display title: pledged faction if set, otherwise highest-standing faction
  const allSnapshots = OUTER_RIM_FACTION_ORDER.map((id) => ranks[id]);
  const sorted = [...allSnapshots].sort((a, b) =>
    b.rank !== a.rank ? b.rank - a.rank : b.rep - a.rep
  );
  const primary = s.pledgedFaction ? ranks[s.pledgedFaction] : sorted[0];

  return {
    damageMult: Number((guildDmg + guildBonusDmg).toFixed(3)),
    creditBonusMult: Number((syndCredits + guildBonusCredits).toFixed(3)),
    speedMult: spacerSpeed,
    bonusMaxHp: spacerHp + huttHp + guildBonusHp,
    bonusMaxEnergy: guildEnergy + guildBonusEnergy,
    bonusEnergyRegen: spacerRegen,
    taxiDiscountMult: Number((syndTaxi * guildShopMult).toFixed(3)),
    shopDiscountMult: Number((jawaShopDisc * guildShopMult).toFixed(3)),
    wagerBonusMult: huttWager,
    repGainMult: Number((1 + guildRepBonus).toFixed(3)),
    bonusSalvageScrap: jawaScrap,
    primaryTitle:
      primary.rep > 0 || s.pledgedFaction ? primary.title : 'Outer Rim Spacer',
    primaryFaction: primary.factionId,
    ranks,
  };
}

export function applyReputationDelta(
  standingRaw: FactionStandingState,
  factionId: OuterRimFactionId,
  rawDelta: number,
  opts?: { guildLevel?: number; skipSpillover?: boolean }
): { next: FactionStandingState; changes: RepDeltaChange[] } {
  const next = sanitizeFactionStanding(standingRaw);
  const changes: RepDeltaChange[] = [];
  if (!Number.isFinite(rawDelta) || rawDelta === 0) {
    return { next, changes };
  }

  const gLv = Math.max(0, Math.min(10, Math.floor(opts?.guildLevel ?? 0)));
  const guildMult = gLv >= 8 ? 1.15 : gLv >= 4 ? 1.1 : 1;
  const pledgeMult = rawDelta > 0 && next.pledgedFaction === factionId ? 1.25 : 1;
  const primaryDelta = Math.round(rawDelta * (rawDelta > 0 ? guildMult * pledgeMult : 1));

  const applyOne = (fid: OuterRimFactionId, d: number) => {
    if (d === 0) return;
    const oldVal = next[fid];
    const oldSnap = getFactionRankSnapshot(fid, oldVal);
    const newVal = Math.max(MIN_REPUTATION, Math.min(MAX_REPUTATION, oldVal + d));
    const applied = newVal - oldVal;
    if (applied === 0) return;
    next[fid] = newVal;
    const newSnap = getFactionRankSnapshot(fid, newVal);
    changes.push({
      factionId: fid,
      delta: applied,
      newValue: newVal,
      oldRank: oldSnap.rank,
      newRank: newSnap.rank,
      newTierLabel: newSnap.tier.label,
      newTitle: newSnap.title,
      rankUp: newSnap.rank > oldSnap.rank,
    });
  };

  applyOne(factionId, primaryDelta);

  if (!opts?.skipSpillover && rawDelta > 0) {
    const def = OUTER_RIM_FACTIONS[factionId];
    if (def.allyId) {
      const allyGain = Math.max(1, Math.round(rawDelta * 0.15));
      applyOne(def.allyId, allyGain);
    }
    if (def.rivalId) {
      const rivalLoss = -Math.max(1, Math.round(rawDelta * 0.12));
      applyOne(def.rivalId, rivalLoss);
    }
  }

  return { next, changes };
}

// ============================================================================
// ROTATING CONTRACTS ENGINE
// ============================================================================

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateRotatingFactionContracts(
  roomSeed = 'LOCAL',
  now = Date.now()
): { epoch: number; rotationEndsAt: number; contracts: FactionContractDTO[] } {
  const epoch = Math.floor(now / FACTION_CONTRACT_ROTATION_MS);
  const rotationEndsAt = (epoch + 1) * FACTION_CONTRACT_ROTATION_MS;
  const rng = seededRand(hashSeed(`${roomSeed}:fac:${epoch}`));

  const contracts: FactionContractDTO[] = [];
  for (const faction of OUTER_RIM_FACTION_ORDER) {
    const pool = FACTION_CONTRACT_TEMPLATES.filter((t) => t.faction === faction).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const picked = pool.slice(0, 2);
    picked.forEach((tpl, idx) => {
      const roll = 0.94 + rng() * 0.16;
      contracts.push({
        id: `fctr_${epoch}_${tpl.templateId}_${idx}`,
        templateId: tpl.templateId,
        faction: tpl.faction,
        kind: tpl.kind,
        title: tpl.title,
        briefing: tpl.briefing,
        targetZone: tpl.targetZone,
        targetLabel: tpl.targetLabel,
        requiredCount: tpl.requiredCount,
        targetEnemyIds: tpl.targetEnemyIds ? [...tpl.targetEnemyIds] : undefined,
        waypoints: tpl.waypoints ? tpl.waypoints.map((w) => ({ ...w })) : undefined,
        durationSec: tpl.durationSec,
        rewardCredits: Math.round((tpl.rewardCredits * roll) / 5) * 5,
        rewardRep: Math.round((tpl.rewardRep * roll) / 5) * 5,
        rewardGuildXp: Math.round((tpl.rewardGuildXp * roll) / 5) * 5,
        minRank: tpl.minRank,
      });
    });
  }
  return { epoch, rotationEndsAt, contracts };
}

export function activateFactionContract(
  contract: FactionContractDTO,
  now = Date.now()
): ActiveFactionContractDTO {
  return {
    ...contract,
    targetEnemyIds: contract.targetEnemyIds ? [...contract.targetEnemyIds] : undefined,
    waypoints: contract.waypoints ? contract.waypoints.map((w) => ({ ...w })) : undefined,
    acceptedAt: now,
    expiresAt: now + contract.durationSec * 1000,
    progress: 0,
    completed: false,
  };
}

export function getActiveFactionWaypoint(
  contract: ActiveFactionContractDTO | null
): FactionWaypoint | null {
  if (!contract || contract.completed || !contract.waypoints || contract.waypoints.length === 0) {
    return null;
  }
  const idx = Math.max(0, Math.min(contract.waypoints.length - 1, contract.progress));
  return contract.waypoints[idx] ?? null;
}

export function advanceFactionHuntContract(
  contract: ActiveFactionContractDTO | null,
  defeatedEnemyId: string,
  now = Date.now()
): { updated: ActiveFactionContractDTO; justCompleted: boolean } | null {
  if (!contract || contract.completed || contract.kind !== 'hunt') return null;
  if (contract.expiresAt <= now) return null;
  if (contract.targetEnemyIds && !contract.targetEnemyIds.includes(defeatedEnemyId)) {
    return null;
  }
  const nextProgress = Math.min(contract.requiredCount, contract.progress + 1);
  const completed = nextProgress >= contract.requiredCount;
  return {
    updated: { ...contract, progress: nextProgress, completed },
    justCompleted: completed,
  };
}

export function advanceFactionWaypointContract(
  contract: ActiveFactionContractDTO | null,
  playerZone: string,
  px: number,
  pz: number,
  maxDist = 5.5,
  now = Date.now()
): { ok: true; updated: ActiveFactionContractDTO; justCompleted: boolean } | { ok: false; message: string } {
  if (!contract || contract.completed) {
    return { ok: false, message: 'No active contract checkpoint.' };
  }
  if (contract.expiresAt <= now) {
    return { ok: false, message: 'Contract timer expired.' };
  }
  if (contract.kind !== 'smuggle' && contract.kind !== 'escort') {
    return { ok: false, message: 'Eliminate bounty targets to advance this contract.' };
  }
  const wp = getActiveFactionWaypoint(contract);
  if (!wp) return { ok: false, message: 'Checkpoint unavailable.' };
  if (playerZone !== wp.zone) {
    return { ok: false, message: `Travel to ${wp.zone} for ${wp.label}.` };
  }
  if (Math.hypot(px - wp.x, pz - wp.z) > maxDist) {
    return { ok: false, message: `Move closer to ${wp.label}.` };
  }
  const nextProgress = Math.min(contract.requiredCount, contract.progress + 1);
  const completed = nextProgress >= contract.requiredCount;
  return {
    ok: true,
    updated: { ...contract, progress: nextProgress, completed },
    justCompleted: completed,
  };
}

// ============================================================================
// GUILD INPUT SANITIZATION & LOCAL PERSISTENCE HELPERS
// ============================================================================

export function sanitizeGuildName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[^a-zA-Z0-9 _'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GUILD_NAME_MAX);
}

export function sanitizeGuildTag(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, GUILD_TAG_MAX);
}

export function sanitizeGuildMotto(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GUILD_MOTTO_MAX);
}

export function sanitizeGuildLogMessage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GUILD_LOG_MSG_MAX);
}

export function makeGuildSlugId(tag: string): string {
  const cleanTag = sanitizeGuildTag(tag).toLowerCase() || 'gld';
  const rand = Math.random().toString(36).slice(2, 8);
  return `gld_${cleanTag}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
}

export function sanitizeLocalGuildState(raw: unknown): LocalGuildState {
  if (!raw || typeof raw !== 'object') {
    return { guild: null, members: [], logs: [] };
  }
  const obj = raw as Record<string, unknown>;
  const gRaw = obj.guild as Record<string, unknown> | null | undefined;
  if (!gRaw || typeof gRaw !== 'object' || typeof gRaw.guildId !== 'string' || !gRaw.guildId) {
    return { guild: null, members: [], logs: [] };
  }
  const xp = Math.max(0, Math.min(1000000, Math.round(Number(gRaw.xp) || 0)));
  const guild: GuildRecord = {
    guildId: String(gRaw.guildId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    name: sanitizeGuildName(gRaw.name) || 'Outer Rim Guild',
    tag: sanitizeGuildTag(gRaw.tag) || 'RIM',
    motto: sanitizeGuildMotto(gRaw.motto),
    factionId: isValidOuterRimFactionId(gRaw.factionId) ? gRaw.factionId : 'guild',
    leaderId: String(gRaw.leaderId || 'local_player').slice(0, 128),
    leaderName: String(gRaw.leaderName || 'Spacer').slice(0, 16),
    isPublic: Boolean(gRaw.isPublic ?? true),
    level: getGuildLevelInfo(xp).level,
    xp,
    treasuryCredits: Math.max(0, Math.min(100000000, Math.round(Number(gRaw.treasuryCredits) || 0))),
    memberCount: Math.max(1, Math.min(GUILD_MAX_MEMBERS, Math.round(Number(gRaw.memberCount) || 1))),
    isPreset: Boolean(gRaw.isPreset),
    updatedAtMs: typeof gRaw.updatedAtMs === 'number' ? gRaw.updatedAtMs : Date.now(),
  };
  const members: GuildMemberRecord[] = Array.isArray(obj.members)
    ? obj.members
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .slice(0, GUILD_MAX_MEMBERS)
        .map((m) => ({
          memberId: String(m.memberId || 'local_player').slice(0, 128),
          guildId: guild.guildId,
          callsign: String(m.callsign || 'Spacer').slice(0, 16),
          classId: String(m.classId || 'bounty_hunter'),
          role: m.role === 'leader' || m.role === 'officer' ? m.role : 'member',
          contributionXp: Math.max(0, Math.round(Number(m.contributionXp) || 0)),
          donatedCredits: Math.max(0, Math.round(Number(m.donatedCredits) || 0)),
          joinedAtMs: typeof m.joinedAtMs === 'number' ? m.joinedAtMs : Date.now(),
        }))
    : [];
  const logs: GuildLogEntry[] = Array.isArray(obj.logs)
    ? obj.logs
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
        .slice(0, 20)
        .map((l, idx) => ({
          id: String(l.id || `log_${idx}`).slice(0, 64),
          guildId: guild.guildId,
          authorId: String(l.authorId || 'system').slice(0, 128),
          authorName: String(l.authorName || 'Guild').slice(0, 16),
          kind: (
            l.kind === 'announcement' || l.kind === 'donation' || l.kind === 'milestone'
              ? l.kind
              : 'join'
          ) as GuildLogKind,
          message: sanitizeGuildLogMessage(l.message),
          createdAtMs: typeof l.createdAtMs === 'number' ? l.createdAtMs : Date.now(),
        }))
        .filter((l) => l.message.length > 0)
    : [];
  return { guild, members, logs };
}
