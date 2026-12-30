// Pure deterministic layout, biome masks, and heightfield math for the expanded
// 1400m x 1400m Jundland Wastes open world. Zero DOM / Three.js dependencies so
// both the browser client and authoritative Node combat server share exact terrain math.

export interface JundlandLandmarkDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
}

export interface JundlandTaxiStopDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  spawnPos: [number, number, number];
  spawnYaw: number;
  unlockLandmarkId: string | null;
  beaconHex: number;
}

export interface JundlandGarageSpotDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  beaconHex: number;
}

export const JUNDLAND_WORLD_BOUNDS = {
  terrainWidth: 1520,
  terrainDepth: 1520,
  terrainCenterZ: -120,
  playableMinX: -665,
  playableMaxX: 665,
  playableMinZ: -695,
  playableMaxZ: 475,
  wallThresholdX: 672,
  wallThresholdNorthZ: -702,
  wallThresholdSouthZ: 482,
} as const;

export const JUNDLAND_SOUTH_GATE_POS = { x: 0, z: 48.0 } as const;
export const JUNDLAND_NORTH_GATE_POS = { x: 0, z: -540.0 } as const;

export const JABBA_COURTYARD_POS = { x: -465.0, z: 335.0 } as const;
export const JABBA_WARDEN_POS = { x: -464.3, z: 337.7 } as const;
export const JABBA_PALACE_DOOR_POS = { x: -469.9, y: 9.2, z: 341.2 } as const;
export const JABBA_ANCHOR_POS = { x: -476.5, z: 349.5 } as const;
export const JABBA_CITADEL_MESA_POS = { x: -479.5, z: 359.5 } as const;

export const SANDCRAWLER_POS = { x: -360.0, z: 40.0 } as const;
export const MOISTURE_FARM_POS = { x: -220.0, z: -130.0 } as const;
export const CARKOON_PIT_POS = { x: -460.0, z: -390.0 } as const;
export const CARKOON_STRONGBOX_POS = { x: -446.5, z: -385.5 } as const;
export const KRAYT_BONES_POS = { x: 310.0, z: -90.0 } as const;
export const KENOBI_HUT_POS = { x: 360.0, z: -410.0 } as const;
export const CRASHED_POD_POS = { x: 460.0, z: -280.0 } as const;
export const TUSKEN_CAMP_POS = { x: 450.0, z: 130.0 } as const;

// New Open-World Biome Regions & Outposts
export const CANYON_WAYSTATION_POS = { x: 32.0, z: -140.0 } as const;
export const SALT_FLATS_POS = { x: -260.0, z: -460.0 } as const;
export const NOMAD_COLONY_POS = { x: -420.0, z: -170.0 } as const;
export const CARTEL_CHECKPOST_POS = { x: -310.0, z: 240.0 } as const;
export const REPUBLIC_RELAY_POS = { x: 190.0, z: -360.0 } as const;

export const KRAYT_BOSS_HOME = { x: 110.0, z: -245.0 } as const;
export const DROID_SHIPMENT_POS = { x: 20.0, z: -62.0 } as const;
export const JUNDLAND_HOMESTEAD_POS = { x: 115.0, z: 78.0, doorX: 115.0, doorZ: 83.7 } as const;
export const JUNDLAND_FURNITURE_STORE_POS = { x: 106.0, z: 72.0 } as const;

export const JUNDLAND_LANDMARKS: JundlandLandmarkDef[] = [
  { id: 'jabba_palace', name: "Jabba's Palace Courtyard", subtitle: 'Southwest Mesa · Hutt Cartel Citadel', x: JABBA_COURTYARD_POS.x, z: JABBA_COURTYARD_POS.z, radius: 28 },
  { id: 'sandcrawler', name: 'Jawa Sandcrawler Depot', subtitle: 'Western Dune Sea · Clan Hetnik Salvage', x: SANDCRAWLER_POS.x, z: SANDCRAWLER_POS.z, radius: 26 },
  { id: 'moisture_farm', name: 'Sunken Moisture Farm', subtitle: 'West Moisture Basin · Dune Homestead', x: MOISTURE_FARM_POS.x, z: MOISTURE_FARM_POS.z, radius: 22 },
  { id: 'carkoon', name: 'Great Pit of Carkoon', subtitle: 'Northwest Dune Sea · Living Sarlacc Crater', x: CARKOON_PIT_POS.x, z: CARKOON_PIT_POS.z, radius: 24 },
  { id: 'krayt_bones', name: 'Krayt Dragon Graveyard', subtitle: 'East Jundland Needles · Leviathan Ribcage', x: KRAYT_BONES_POS.x, z: KRAYT_BONES_POS.z, radius: 24 },
  { id: 'kenobi_hut', name: "Ben Kenobi's Hermitage", subtitle: 'Northeast Highland Escarpment', x: KENOBI_HUT_POS.x, z: KENOBI_HUT_POS.z, radius: 18 },
  { id: 'crashed_pod', name: 'Crashed Escape Pod', subtitle: 'Northeast Wreckage Trench', x: CRASHED_POD_POS.x, z: CRASHED_POD_POS.z, radius: 18 },
  { id: 'tusken_camp', name: 'Tusken Raider Stronghold', subtitle: 'East Tusken Highlands · Hostile Camp', x: TUSKEN_CAMP_POS.x, z: TUSKEN_CAMP_POS.z, radius: 24 },
  { id: 'canyon_waystation', name: "Beggar's Canyon Waystation", subtitle: 'Central Highway · Spacer Depot & Fuel', x: CANYON_WAYSTATION_POS.x, z: CANYON_WAYSTATION_POS.z, radius: 24 },
  { id: 'salt_flats', name: 'Alkali Salt Flats', subtitle: 'Northwest Mirage Basin · Derelict Rig', x: SALT_FLATS_POS.x, z: SALT_FLATS_POS.z, radius: 34 },
  { id: 'nomad_colony', name: 'Nomad Vaporator Colony', subtitle: 'West Frontier · Moisture Settlement', x: NOMAD_COLONY_POS.x, z: NOMAD_COLONY_POS.z, radius: 26 },
  { id: 'cartel_checkpost', name: 'Cartel Smuggler Checkpost', subtitle: 'Southwest Canyon Gatehouse', x: CARTEL_CHECKPOST_POS.x, z: CARTEL_CHECKPOST_POS.z, radius: 22 },
  { id: 'republic_relay', name: 'Old Republic Relay Spire', subtitle: 'Northeast Ridge · Ruined Comms Tower', x: REPUBLIC_RELAY_POS.x, z: REPUBLIC_RELAY_POS.z, radius: 22 },
];

export const JUNDLAND_TAXI_STOPS: JundlandTaxiStopDef[] = [
  {
    id: 'trailhead',
    name: 'South Trailhead Outpost',
    subtitle: 'Mos Eisley Gate Crossing · Always Open',
    x: -7.5,
    z: 39.5,
    spawnPos: [-4.0, 0, 35.5],
    spawnYaw: Math.PI,
    unlockLandmarkId: null,
    beaconHex: 0x38bdf8,
  },
  {
    id: 'waystation',
    name: 'Canyon Waystation Depot',
    subtitle: "Beggar's Canyon Highway Milepost",
    x: 44.0,
    z: -136.0,
    spawnPos: [38.0, 0, -133.0],
    spawnYaw: Math.PI,
    unlockLandmarkId: 'canyon_waystation',
    beaconHex: 0x38bdf8,
  },
  {
    id: 'sandcrawler',
    name: 'Sandcrawler Trade Outpost',
    subtitle: 'Western Dune Sea · Jawa Salvage',
    x: -344.0,
    z: 16.0,
    spawnPos: [-339.0, 0, 14.0],
    spawnYaw: -Math.PI * 0.4,
    unlockLandmarkId: 'sandcrawler',
    beaconHex: 0xeab308,
  },
  {
    id: 'cartel_gate',
    name: 'Cartel Approach Checkpost',
    subtitle: "Southwest Mesa · Jabba's Citadel Road",
    x: -300.0,
    z: 232.0,
    spawnPos: [-295.0, 0, 228.0],
    spawnYaw: Math.PI * 0.78,
    unlockLandmarkId: 'cartel_checkpost',
    beaconHex: 0xf97316,
  },
  {
    id: 'highland_overlook',
    name: 'Highland Escarpment Pad',
    subtitle: "Northeast Ridges · Kenobi's Hermitage",
    x: 348.0,
    z: -398.0,
    spawnPos: [344.0, 0, -394.0],
    spawnYaw: Math.PI * 0.85,
    unlockLandmarkId: 'kenobi_hut',
    beaconHex: 0x10b981,
  },
  {
    id: 'north_gate',
    name: 'Mos Espa Canyon Gate',
    subtitle: 'Northern Border · Boonta Eve Approach',
    x: 10.5,
    z: -530.0,
    spawnPos: [5.5, 0, -525.0],
    spawnYaw: 0,
    unlockLandmarkId: '__mos_espa__',
    beaconHex: 0xf59e0b,
  },
];

export const JUNDLAND_GARAGE_SPOTS: JundlandGarageSpotDef[] = [
  { id: 'garage_south', name: 'South Trailhead Garage', x: -14.0, z: 36.0, yaw: Math.PI * 0.15, beaconHex: 0x38bdf8 },
  { id: 'garage_waystation', name: 'Canyon Waystation Garage', x: 20.0, z: -146.0, yaw: -Math.PI * 0.2, beaconHex: 0x22d3ee },
  { id: 'garage_jawa', name: 'Sandcrawler Trade Garage', x: -342.0, z: 28.0, yaw: Math.PI * 0.45, beaconHex: 0xeab308 },
  { id: 'garage_nomad', name: 'Nomad Colony Speeder Bay', x: -404.0, z: -172.0, yaw: Math.PI * 0.72, beaconHex: 0x10b981 },
  { id: 'garage_highlands', name: 'Eastern Highland Garage', x: 338.0, z: -392.0, yaw: -Math.PI * 0.42, beaconHex: 0xf97316 },
  { id: 'garage_north', name: 'Mos Espa Gate Garage', x: 14.5, z: -528.0, yaw: -Math.PI * 0.65, beaconHex: 0xf59e0b },
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(x: number, min: number, max: number): number {
  if (min < max) {
    if (x <= min) return 0;
    if (x >= max) return 1;
    const t = (x - min) / (max - min);
    return t * t * (3 - 2 * t);
  }
  if (x >= min) return 0;
  if (x <= max) return 1;
  const t = (min - x) / (min - max);
  return t * t * (3 - 2 * t);
}

// Fast deterministic integer hash & 2D value noise for organic desert geology
function hash2i(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2i(ix, iz);
  const b = hash2i(ix + 1, iz);
  const c = hash2i(ix, iz + 1);
  const d = hash2i(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

function fbm3(x: number, z: number): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1.0;
  for (let i = 0; i < 3; i++) {
    sum += amp * noise2D(x * freq, z * freq);
    const nx = x * 0.86 - z * 0.51;
    const nz = x * 0.51 + z * 0.86;
    x = nx + 13.7;
    z = nz + 7.3;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum;
}

// Smoothly terraced geological elevation profile for realistic sandstone mesas & canyon shelves
function smoothTerrace(h: number, stepHeight: number, sharpness = 0.65): number {
  const scaled = h / stepHeight;
  const base = Math.floor(scaled);
  const f = scaled - base;
  const s = clamp((f - (0.5 - sharpness * 0.5)) / Math.max(0.08, sharpness), 0, 1);
  const smooth = s * s * (3 - 2 * s);
  return (base + lerp(f, smooth, 0.72)) * stepHeight;
}

/**
 * Center X coordinate of the main Beggar's Canyon Highway from Mos Eisley Gate (0, 48)
 * to Mos Espa Gate (0, -540). Both endpoints meet x = 0 cleanly.
 */
export function getHighwayCenterX(z: number): number {
  const t = clamp((48 - z) / 588, 0, 1);
  return Math.sin(t * Math.PI * 2) * 28.0 + Math.sin(t * Math.PI * 5) * 7.5;
}

/**
 * Helper: distance from point (x, z) to line segment (ax, az) -> (bx, bz)
 */
function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0, 1);
  const nx = ax + dx * t;
  const nz = az + dz * t;
  return { dist: Math.hypot(x - nx, z - nz), t };
}

// Shared branch-road distances connecting all 13 landmarks across the Jundland Wastes
const RAMP_START_X = JABBA_COURTYARD_POS.x + 19.5;
const RAMP_START_Z = JABBA_COURTYARD_POS.z - 25.5;

export function getBranchRoadDistance(x: number, z: number): number {
  // Subtle meandering wobble so desert washes read organically instead of laser-straight cuts
  const meander = (noise2D(x * 0.018 + 3.1, z * 0.018 - 1.7) - 0.5) * 5.2;
  const mx = x + meander * 0.65;
  const mz = z - meander * 0.45;

  const dWest = distToSegment(mx, mz, -8, 18, SANDCRAWLER_POS.x + 22, SANDCRAWLER_POS.z).dist;
  const dCartel = distToSegment(mx, mz, -12, 32, CARTEL_CHECKPOST_POS.x, CARTEL_CHECKPOST_POS.z).dist;
  const dPalace = distToSegment(mx, mz, CARTEL_CHECKPOST_POS.x, CARTEL_CHECKPOST_POS.z, RAMP_START_X, RAMP_START_Z).dist;
  const dFarm = distToSegment(mx, mz, 18, -135, MOISTURE_FARM_POS.x + 20, MOISTURE_FARM_POS.z).dist;
  const dNomad = distToSegment(mx, mz, MOISTURE_FARM_POS.x - 16, MOISTURE_FARM_POS.z, NOMAD_COLONY_POS.x + 18, NOMAD_COLONY_POS.z).dist;
  const dSalt = distToSegment(mx, mz, MOISTURE_FARM_POS.x - 8, MOISTURE_FARM_POS.z - 18, SALT_FLATS_POS.x + 35, SALT_FLATS_POS.z + 62).dist;
  const dCarkoon = distToSegment(mx, mz, SALT_FLATS_POS.x - 52, SALT_FLATS_POS.z + 25, CARKOON_PIT_POS.x + 22, CARKOON_PIT_POS.z - 4).dist;
  const dKrayt = distToSegment(mx, mz, 28, -140, KRAYT_BONES_POS.x - 16, KRAYT_BONES_POS.z).dist;
  const dTusken = distToSegment(mx, mz, KRAYT_BONES_POS.x + 18, KRAYT_BONES_POS.z + 12, TUSKEN_CAMP_POS.x - 16, TUSKEN_CAMP_POS.z - 10).dist;
  const dBoss = distToSegment(mx, mz, 28, -140, KRAYT_BOSS_HOME.x - 24, KRAYT_BOSS_HOME.z + 22).dist;
  const dRelay = distToSegment(mx, mz, getHighwayCenterX(-350) + 12, -350, REPUBLIC_RELAY_POS.x - 12, REPUBLIC_RELAY_POS.z).dist;
  const dKenobi = distToSegment(mx, mz, REPUBLIC_RELAY_POS.x + 14, REPUBLIC_RELAY_POS.z - 8, KENOBI_HUT_POS.x - 18, KENOBI_HUT_POS.z + 8).dist;
  const dPod = distToSegment(mx, mz, KENOBI_HUT_POS.x + 12, KENOBI_HUT_POS.z + 18, CRASHED_POD_POS.x - 16, CRASHED_POD_POS.z - 12).dist;

  return Math.min(
    dWest,
    dCartel,
    dPalace,
    dFarm,
    dNomad,
    dSalt,
    dCarkoon,
    dKrayt,
    dTusken,
    dBoss,
    dRelay,
    dKenobi,
    dPod
  );
}

/**
 * Biome influence weights used for both vertex coloration, prop scattering, and satMap shading.
 */
export function getJundlandBiomeWeights(x: number, z: number): {
  highway: number;
  branchTrail: number;
  saltFlats: number;
  duneSea: number;
  eastNeedles: number;
  mesaSouth: number;
} {
  const roadDist = z >= -546 && z <= 54 ? Math.abs(x - getHighwayCenterX(z)) : 999;
  const highway = 1.0 - smoothstep(roadDist, 6.2, 14.5);

  const branchDist = getBranchRoadDistance(x, z);
  const branchTrail = 1.0 - smoothstep(branchDist, 4.5, 11.5);

  const dSalt = Math.hypot((x - SALT_FLATS_POS.x) / 1.18, (z - SALT_FLATS_POS.z) / 1.0);
  const saltFlats = 1.0 - smoothstep(dSalt, 72.0, 122.0);

  const duneSea = smoothstep(-x, 35.0, 130.0) * (1.0 - saltFlats * 0.85);
  const eastNeedles = smoothstep(x, 40.0, 140.0);
  const mesaSouth = smoothstep(z, 120.0, 260.0) * smoothstep(-x, 80.0, 240.0);

  return { highway, branchTrail, saltFlats, duneSea, eastNeedles, mesaSouth };
}

/**
 * Canonical deterministic terrain elevation for the 1400m x 1400m Jundland Wastes.
 * Identical on client Three.js mesh, client physics, satMap renderer, and server CombatSimulation.
 */
export function getJundlandTerrainHeight(x: number, z: number): number {
  // 1. Natural terraced outer containment mesa cliffs beyond the 1340m x 1180m playable basin
  const distX = Math.max(0, Math.abs(x) - JUNDLAND_WORLD_BOUNDS.wallThresholdX);
  const distN = Math.max(0, -z + JUNDLAND_WORLD_BOUNDS.wallThresholdNorthZ);
  const distS = Math.max(0, z - JUNDLAND_WORLD_BOUNDS.wallThresholdSouthZ);
  const rawWall =
    Math.pow(distX * 0.36, 1.52) +
    Math.pow(distN * 0.36, 1.52) +
    Math.pow(distS * 0.36, 1.52);
  const outerWall = rawWall > 0.1
    ? smoothTerrace(rawWall + fbm3(x * 0.012, z * 0.012) * Math.min(8, rawWall * 0.35), 4.5, 0.52)
    : 0;

  // 2. Jabba's Palace Courtyard Terrace & Switchback Approach Causeway (Southwest Mesa)
  const dCourt = Math.hypot(x - JABBA_COURTYARD_POS.x, z - JABBA_COURTYARD_POS.z);
  const courtBlend = 1.0 - smoothstep(dCourt, 15.0, 26.5);
  const rampEndX = JABBA_COURTYARD_POS.x + 4.5; // -460.5
  const rampEndZ = JABBA_COURTYARD_POS.z - 8.5; // 326.5
  const rampSeg = distToSegment(x, z, RAMP_START_X, RAMP_START_Z, rampEndX, rampEndZ);
  const rampMask = 1.0 - smoothstep(rampSeg.dist, 5.5, 11.5);
  const rampElev = 1.8 + rampSeg.t * 7.4;

  // Backdrop mesa cliff sits strictly behind the palace citadel, never spilling onto courtyard or blast door
  const dDoor = Math.hypot(x - JABBA_PALACE_DOOR_POS.x, z - JABBA_PALACE_DOOR_POS.z);
  const dAnchor = Math.hypot(x - JABBA_ANCHOR_POS.x, z - JABBA_ANCHOR_POS.z);
  const dCitadel = Math.hypot(x - (JABBA_CITADEL_MESA_POS.x - 14.0), z - (JABBA_CITADEL_MESA_POS.z + 18.0));
  const doorClearMask = smoothstep(dDoor, 16.0, 28.0) * smoothstep(dAnchor, 13.0, 23.0);
  const citadelMesa =
    dCitadel < 34 ? smoothstep(dCitadel, 34, 14) * 14.0 * (1.0 - courtBlend) * doorClearMask : 0;

  if (courtBlend > 0.96) {
    return 9.2 + outerWall;
  }

  // 3. Beggar's Canyon Highway Corridor & Terraced Canyon Walls (North-South Central Spine)
  const onHighwayZ = z >= -555 && z <= 62;
  const distFromTrail = onHighwayZ ? Math.abs(x - getHighwayCenterX(z)) : 999;

  // Wide arroyo pass cuts branching off the central canyon highway to West & East regions
  const westPassSouth = Math.exp(-Math.pow((z - 14) / 34, 2) - Math.pow((x + 44) / 42, 2));
  const westPassWay = Math.exp(-Math.pow((z + 138) / 40, 2) - Math.pow((x + 34) / 46, 2));
  const westPassNorth = Math.exp(-Math.pow((z + 360) / 38, 2) - Math.pow((x + 38) / 44, 2));
  const westPassCut = Math.max(westPassSouth, westPassWay, westPassNorth);

  const eastPassSouth = Math.exp(-Math.pow((z - 18) / 36, 2) - Math.pow((x - 42) / 40, 2));
  const eastPassWay = Math.exp(-Math.pow((z + 138) / 42, 2) - Math.pow((x - 44) / 46, 2));
  const eastPassKrayt = Math.exp(-Math.pow((z + 245) / 52, 2) - Math.pow((x - 58) / 60, 2));
  const eastPassNorth = Math.exp(-Math.pow((z + 375) / 42, 2) - Math.pow((x - 42) / 44, 2));
  const eastPassCut = Math.max(eastPassSouth, eastPassWay, eastPassKrayt, eastPassNorth);

  const minBranchDist = getBranchRoadDistance(x, z);
  const branchFlatten = smoothstep(minBranchDist, 8.0, 22.0);

  let canyonRidge = 0;
  if (onHighwayZ && distFromTrail < 98) {
    const ridgeDist = Math.max(0, distFromTrail - 14.5);
    const shoulderFalloff = 1.0 - smoothstep(distFromTrail, 44.0, 96.0);
    const passCut = x < getHighwayCenterX(z) ? westPassCut : eastPassCut;
    const rawWallH = Math.pow(Math.min(18.0, ridgeDist * 0.68), 1.18) * 0.72;
    const cliffNoise = (fbm3(x * 0.025, z * 0.025) - 0.35) * 3.2 * smoothstep(ridgeDist, 4.0, 20.0);
    const stepped = smoothTerrace(Math.max(0, rawWallH + cliffNoise), 2.8, 0.45);
    canyonRidge = stepped * shoulderFalloff * (1.0 - passCut * 0.92) * lerp(0.18, 1.0, branchFlatten);
  }

  // 4. Western Dune Sea (Domain-warped windward/slip-face Barchan Dunes, X < -28)
  let westDunes = 0;
  if (x < -26) {
    const westBlend = smoothstep(-x, 26.0, 92.0);
    const warpX = (fbm3(x * 0.0055 + 2.1, z * 0.0055 - 1.4) - 0.5) * 92.0;
    const warpZ = (fbm3(x * 0.0055 - 4.7, z * 0.0055 + 3.9) - 0.5) * 92.0;
    const wx = x + warpX;
    const wz = z + warpZ;

    // Asymmetric barchan dune trains swept WSW -> ENE
    const trainA = (wx * 0.82 + wz * 0.57) * 0.0175;
    const sawA = Math.sin(trainA) + 0.32 * Math.sin(trainA * 2.0 - 0.65);
    const sharpCrestA = Math.pow(clamp(1.0 - Math.abs(sawA * 0.78), 0, 1), 1.65) * 5.6;

    const trainB = (wx * 0.42 - wz * 0.91) * 0.012;
    const sawB = Math.sin(trainB) + 0.25 * Math.sin(trainB * 2.0 + 0.5);
    const swellB = (sawB * 0.5 + 0.5) * 4.2;

    const macroUndulation = (fbm3(x * 0.0042 + 8.0, z * 0.0042 - 5.0) - 0.25) * 6.5;
    const broadSwells = Math.max(0.2, sharpCrestA + swellB + macroUndulation + 0.9);

    // Alkali Salt Flats ultra-flat mirage pan (84m flat disc so 78m crust sits 100% flush!)
    const dSalt = Math.hypot((x - SALT_FLATS_POS.x) / 1.18, z - SALT_FLATS_POS.z);
    const saltFlatMask = smoothstep(dSalt, 84.0, 138.0);
    // Low shoreline berm ringing the dry lakebed
    const saltShoreBerm = Math.exp(-Math.pow((dSalt - 96.0) / 18.0, 2)) * 1.45;

    // Flat outpost pads for Jawa Sandcrawler, Nomad Colony, Cartel Checkpost, Jabba Approach
    const dJawa = Math.hypot(x - SANDCRAWLER_POS.x, z - SANDCRAWLER_POS.z);
    const jawaFlat = smoothstep(dJawa, 26.0, 52.0);

    const dNomad = Math.hypot(x - NOMAD_COLONY_POS.x, z - NOMAD_COLONY_POS.z);
    const nomadFlat = smoothstep(dNomad, 24.0, 48.0);

    const dCheck = Math.hypot(x - CARTEL_CHECKPOST_POS.x, z - CARTEL_CHECKPOST_POS.z);
    const checkFlat = smoothstep(dCheck, 22.0, 44.0);

    const dJabbaApron = Math.hypot(x - (JABBA_COURTYARD_POS.x + 18.0), z - (JABBA_COURTYARD_POS.z - 28.0));
    const jabbaApproachFlat = smoothstep(dJabbaApron, 24.0, 56.0);

    // Lars Sunken Moisture Farm: flat +4.2m upper rim terrace (r=16.5..40) & flat 0.0m sunken courtyard pit (r <= 11.4)
    const dFarm = Math.hypot(x - MOISTURE_FARM_POS.x, z - MOISTURE_FARM_POS.z);
    const farmFlat = smoothstep(dFarm, 40.0, 62.0);
    const farmTerrace = (1.0 - smoothstep(dFarm, 40.0, 58.0)) * 4.2;
    const farmDepression = dFarm < 16.5 ? (1.0 - smoothstep(dFarm, 11.4, 16.5)) * 4.2 : 0;

    // Great Pit of Carkoon: broad raised crater ejecta rim (~5.0m) at r=12..34, carved -4.6m Sarlacc funnel at r=0..11.5
    const dCarkoon = Math.hypot(x - CARKOON_PIT_POS.x, z - CARKOON_PIT_POS.z);
    const carkoonPadFlat = smoothstep(dCarkoon, 24.0, 46.0);
    const carkoonRimLift =
      (1.0 - smoothstep(dCarkoon, 13.5, 34.0)) * 4.4 +
      Math.exp(-Math.pow((dCarkoon - 12.5) / 4.8, 2)) * 1.1;
    const carkoonFunnel = dCarkoon < 12.0 ? (1.0 - smoothstep(dCarkoon, 2.0, 11.5)) * 4.8 : 0;

    const flatMod = saltFlatMask * jawaFlat * nomadFlat * checkFlat * jabbaApproachFlat * farmFlat * carkoonPadFlat * branchFlatten;
    westDunes = (broadSwells * flatMod + saltShoreBerm + farmTerrace + carkoonRimLift - farmDepression - carkoonFunnel) * westBlend;
  }

  // 5. Eastern Jundland Badlands, Terraced Mesas & Canyon Gorges (X > 26)
  let eastHighlands = 0;
  if (x > 26) {
    const eastBlend = smoothstep(x, 26.0, 92.0);
    const warpEx = (fbm3(x * 0.008 + 11.3, z * 0.008 + 4.2) - 0.5) * 48.0;
    const warpEz = (fbm3(x * 0.008 - 6.1, z * 0.008 - 9.4) - 0.5) * 48.0;
    const rawMesa =
      fbm3((x + warpEx) * 0.0085, (z + warpEz) * 0.0085) * 14.5 +
      Math.max(0, Math.sin((x + warpEx) * 0.014 - (z + warpEz) * 0.011)) * 4.2;
    const highlands = smoothTerrace(Math.max(0, rawMesa - 1.2), 3.4, 0.48) + 0.6;

    // Krayt Hunting Bowl at (110, -245): wide flat combat arena rimmed by sandstone ridges
    const dBoss = Math.hypot(x - KRAYT_BOSS_HOME.x, z - KRAYT_BOSS_HOME.z);
    const bossArenaMask = smoothstep(dBoss, 30.0, 62.0);

    // Krayt Dragon Graveyard gulch at (310, -90): wide level canyon floor carved below canyon shoulder
    const dKrayt = Math.hypot(x - KRAYT_BONES_POS.x, z - KRAYT_BONES_POS.z);
    const kraytFlat = smoothstep(dKrayt, 24.0, 48.0);
    const kraytShelf = (1.0 - smoothstep(dKrayt, 22.0, 42.0)) * 2.6;
    const kraytGulch = dKrayt < 24 ? (1.0 - smoothstep(dKrayt, 6.0, 23.0)) * 2.1 : 0;

    // Weathered Ruins terraced shelf at (225, -145): flat stone perch so ruined columns & lintel stay level
    const dRuins = Math.hypot(x - 225.0, z - (-145.0));
    const ruinsFlat = smoothstep(dRuins, 12.0, 28.0);
    const ruinsShelf = (1.0 - smoothstep(dRuins, 10.0, 24.0)) * 2.4;

    // Kenobi's Hermitage flat escarpment terrace at (360, -410)
    const dKenobi = Math.hypot(x - KENOBI_HUT_POS.x, z - KENOBI_HUT_POS.z);
    const kenobiFlat = smoothstep(dKenobi, 18.0, 38.0);
    const kenobiPad = (1.0 - smoothstep(dKenobi, 16.0, 34.0)) * 4.6;

    // Crashed Escape Pod impact trench + raised blast berm at (460, -280)
    const dPod = Math.hypot(x - CRASHED_POD_POS.x, z - CRASHED_POD_POS.z);
    const podFlat = smoothstep(dPod, 18.0, 36.0);
    const podBerm = (1.0 - smoothstep(dPod, 13.0, 30.0)) * 2.3 + Math.exp(-Math.pow((dPod - 11.5) / 4.2, 2)) * 1.1;
    const podCrater = dPod < 11 ? (1.0 - smoothstep(dPod, 2.5, 10.5)) * 1.9 : 0;

    // Tusken Raider Stronghold flat valley at (450, 130)
    const dTusken = Math.hypot(x - TUSKEN_CAMP_POS.x, z - TUSKEN_CAMP_POS.z);
    const tuskenFlat = smoothstep(dTusken, 22.0, 44.0);

    // Republic Relay Spire overlook plateau at (190, -360)
    const dRelay = Math.hypot(x - REPUBLIC_RELAY_POS.x, z - REPUBLIC_RELAY_POS.z);
    const relayFlat = smoothstep(dRelay, 18.0, 38.0);
    const relayPlateau = (1.0 - smoothstep(dRelay, 16.0, 36.0)) * 5.4;

    // Homestead Overlook terrace around (115, 78) + Scavenger Store (106, 72)
    const dHome = Math.hypot(x - 111.0, z - 75.5);
    const homeFlat = smoothstep(dHome, 22.0, 42.0);
    const homePlateau = (1.0 - smoothstep(dHome, 20.0, 38.0)) * 1.6;

    const flatMod = bossArenaMask * kraytFlat * ruinsFlat * kenobiFlat * podFlat * tuskenFlat * relayFlat * homeFlat * branchFlatten;
    eastHighlands =
      (highlands * flatMod + kraytShelf + ruinsShelf + kenobiPad + relayPlateau + homePlateau + podBerm - kraytGulch - podCrater) * eastBlend;
  }

  // 6. Southern Gate Basin, Droid Shipment & Waystation Staging Flats
  const dWay = Math.hypot(x - CANYON_WAYSTATION_POS.x, z - CANYON_WAYSTATION_POS.z);
  const wayFlat = smoothstep(dWay, 18.0, 36.0);
  const dSouthGate = Math.hypot(x, z - 44.0);
  const southGateFlat = smoothstep(dSouthGate, 20.0, 40.0);
  const dNorthGate = Math.hypot(x, z - (-532.0));
  const northGateFlat = smoothstep(dNorthGate, 20.0, 40.0);
  const dShipment = Math.hypot(x - DROID_SHIPMENT_POS.x, z - DROID_SHIPMENT_POS.z);
  const shipmentFlat = smoothstep(dShipment, 10.0, 22.0);

  // Subtle surface sand ripples outside ultra-flat pads & salt pan
  const dSaltGlobal = Math.hypot((x - SALT_FLATS_POS.x) / 1.18, z - SALT_FLATS_POS.z);
  const saltRippleSuppress = smoothstep(dSaltGlobal, 78.0, 125.0);
  const rippleMask = Math.min(1.0, branchFlatten) * wayFlat * southGateFlat * northGateFlat * shipmentFlat * saltRippleSuppress;
  const ripple =
    ((noise2D(x * 0.08 + 5.1, z * 0.08 - 2.3) - 0.5) * 0.36 +
      Math.sin(x * 0.14 + z * 0.11) * 0.14) *
    rippleMask;

  // Highway floor smoothing & gentle wash depression
  const onHwy = z >= -548 && z <= 56;
  const hwyFlat = onHwy ? smoothstep(Math.abs(x - getHighwayCenterX(z)), 7.5, 19.0) : 1.0;

  const baseTerrain = Math.max(
    0,
    (ripple + canyonRidge + westDunes + eastHighlands) * wayFlat * southGateFlat * northGateFlat * hwyFlat
  );

  const rampAndCourt = Math.max(baseTerrain, baseTerrain * (1 - rampMask) + rampElev * rampMask);
  const finalMesa = rampAndCourt * (1 - courtBlend) + 9.2 * courtBlend;

  return Math.max(0, finalMesa + citadelMesa + outerWall);
}

/**
 * Finite-difference world surface normal for orienting terrain boulders, scree, flora & decals cleanly.
 */
export function getJundlandTerrainNormal(x: number, z: number, step = 1.2): [number, number, number] {
  const hL = getJundlandTerrainHeight(x - step, z);
  const hR = getJundlandTerrainHeight(x + step, z);
  const hD = getJundlandTerrainHeight(x, z - step);
  const hU = getJundlandTerrainHeight(x, z + step);
  const nx = hL - hR;
  const ny = 2.0 * step;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1.0;
  return [nx / len, ny / len, nz / len];
}
