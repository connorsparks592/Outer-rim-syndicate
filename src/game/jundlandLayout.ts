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

export function smoothstep(x: number, min: number, max: number): number {
  if (min < max) {
    if (x <= min) return 0;
    if (x >= max) return 1;
    const t = (x - min) / (max - min);
    return t * t * (3 - 2 * t);
  }
  // Descending range support smoothstep(x, hi, lo) -> 1 near lo, 0 outside hi
  if (x >= min) return 0;
  if (x <= max) return 1;
  const t = (min - x) / (min - max);
  return t * t * (3 - 2 * t);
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

/**
 * Biome influence weights used for both vertex coloration and satMap shading.
 */
export function getJundlandBiomeWeights(x: number, z: number): {
  highway: number;
  saltFlats: number;
  duneSea: number;
  eastNeedles: number;
  mesaSouth: number;
} {
  const roadDist = z >= -546 && z <= 54 ? Math.abs(x - getHighwayCenterX(z)) : 999;
  const highway = 1.0 - smoothstep(roadDist, 6.5, 16.0);

  const dSalt = Math.hypot((x - SALT_FLATS_POS.x) / 1.25, (z - SALT_FLATS_POS.z) / 1.0);
  const saltFlats = 1.0 - smoothstep(dSalt, 55.0, 118.0);

  const duneSea = smoothstep(-x, 35.0, 130.0) * (1.0 - saltFlats * 0.85);
  const eastNeedles = smoothstep(x, 40.0, 140.0);
  const mesaSouth = smoothstep(z, 120.0, 260.0) * smoothstep(-x, 80.0, 240.0);

  return { highway, saltFlats, duneSea, eastNeedles, mesaSouth };
}

/**
 * Canonical deterministic terrain elevation for the 1400m x 1400m Jundland Wastes.
 * Identical on client Three.js mesh, client physics, satMap renderer, and server CombatSimulation.
 */
export function getJundlandTerrainHeight(x: number, z: number): number {
  // 1. Natural outer containment mesa cliffs beyond the 1340m x 1180m playable basin
  const distX = Math.max(0, Math.abs(x) - JUNDLAND_WORLD_BOUNDS.wallThresholdX);
  const distN = Math.max(0, -z + JUNDLAND_WORLD_BOUNDS.wallThresholdNorthZ);
  const distS = Math.max(0, z - JUNDLAND_WORLD_BOUNDS.wallThresholdSouthZ);
  const outerWall =
    Math.pow(distX * 0.36, 1.55) +
    Math.pow(distN * 0.36, 1.55) +
    Math.pow(distS * 0.36, 1.55);

  // 2. Jabba's Palace Courtyard Terrace & Switchback Approach Causeway (Southwest Mesa)
  const dCourt = Math.hypot(x - JABBA_COURTYARD_POS.x, z - JABBA_COURTYARD_POS.z);
  const courtBlend = 1.0 - smoothstep(dCourt, 13.5, 24.0);
  const rampStartX = JABBA_COURTYARD_POS.x + 19.5; // -445.5
  const rampStartZ = JABBA_COURTYARD_POS.z - 25.5; // 309.5
  const rampEndX = JABBA_COURTYARD_POS.x + 4.5; // -460.5
  const rampEndZ = JABBA_COURTYARD_POS.z - 8.5; // 326.5
  const rampSeg = distToSegment(x, z, rampStartX, rampStartZ, rampEndX, rampEndZ);
  const rampMask = 1.0 - smoothstep(rampSeg.dist, 5.2, 11.0);
  const rampElev = 2.0 + rampSeg.t * 7.2;

  const dCitadel = Math.hypot(x - JABBA_CITADEL_MESA_POS.x, z - JABBA_CITADEL_MESA_POS.z);
  const citadelMesa = dCitadel < 26 ? smoothstep(dCitadel, 26, 14) * 14.0 : 0;

  if (courtBlend > 0.96) {
    return 9.2 + citadelMesa + outerWall;
  }

  // 3. Beggar's Canyon Highway Corridor (North-South Central Spine)
  const onHighwayZ = z >= -555 && z <= 62;
  const distFromTrail = onHighwayZ ? Math.abs(x - getHighwayCenterX(z)) : 999;

  // Wide pass cuts branching off the central canyon highway to West & East regions
  const westPassSouth = Math.exp(-Math.pow((z - 12) / 30, 2) - Math.pow((x + 42) / 38, 2));
  const westPassWay = Math.exp(-Math.pow((z + 138) / 36, 2) - Math.pow((x + 30) / 42, 2));
  const westPassNorth = Math.exp(-Math.pow((z + 360) / 36, 2) - Math.pow((x + 36) / 42, 2));
  const westPassCut = Math.max(westPassSouth, westPassWay, westPassNorth);

  const eastPassSouth = Math.exp(-Math.pow((z - 18) / 34, 2) - Math.pow((x - 42) / 38, 2));
  const eastPassWay = Math.exp(-Math.pow((z + 138) / 38, 2) - Math.pow((x - 44) / 42, 2));
  const eastPassKrayt = Math.exp(-Math.pow((z + 245) / 48, 2) - Math.pow((x - 56) / 56, 2));
  const eastPassNorth = Math.exp(-Math.pow((z + 390) / 38, 2) - Math.pow((x - 42) / 42, 2));
  const eastPassCut = Math.max(eastPassSouth, eastPassWay, eastPassKrayt, eastPassNorth);

  let canyonRidge = 0;
  if (onHighwayZ && distFromTrail < 95) {
    const ridgeDist = Math.max(0, distFromTrail - 16.0);
    // Gentle framing shoulders peaking ~3.8m high along the canyon highway, dropping smoothly at intersections & outer basins
    const shoulderFalloff = 1.0 - smoothstep(distFromTrail, 42.0, 92.0);
    const passCut = x < getHighwayCenterX(z) ? westPassCut : eastPassCut;
    canyonRidge = Math.pow(Math.min(12.0, ridgeDist), 1.15) * 0.48 * shoulderFalloff * (1.0 - passCut * 0.9);
  }

  // 4. Trail / Road Flat Cuts to Major Outposts & Landmarks
  const roadWest = distToSegment(x, z, -8, 18, SANDCRAWLER_POS.x + 22, SANDCRAWLER_POS.z);
  const roadCartel = distToSegment(x, z, -12, 32, CARTEL_CHECKPOST_POS.x, CARTEL_CHECKPOST_POS.z);
  const roadPalace = distToSegment(x, z, CARTEL_CHECKPOST_POS.x, CARTEL_CHECKPOST_POS.z, rampStartX, rampStartZ);
  const roadFarm = distToSegment(x, z, 18, -135, MOISTURE_FARM_POS.x + 20, MOISTURE_FARM_POS.z);
  const roadKrayt = distToSegment(x, z, 28, -140, KRAYT_BONES_POS.x - 16, KRAYT_BONES_POS.z);
  const roadBoss = distToSegment(x, z, 28, -140, KRAYT_BOSS_HOME.x, KRAYT_BOSS_HOME.z);
  const minBranchDist = Math.min(
    roadWest.dist,
    roadCartel.dist,
    roadPalace.dist,
    roadFarm.dist,
    roadKrayt.dist,
    roadBoss.dist
  );
  const branchFlatten = smoothstep(minBranchDist, 9.0, 24.0);

  // 5. Western Dune Sea (Rolling knife-edge sand dunes, X < -45)
  let westDunes = 0;
  if (x < -30) {
    const westBlend = smoothstep(-x, 30.0, 95.0);
    const warpW = Math.sin(z * 0.015 + x * 0.009) * 14.0;
    const ridgePhase = (x * 0.85 + (z + warpW) * 0.45) * 0.022;
    const knifeRidge = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin(ridgePhase))), 1.5) * 5.2;
    const broadSwells =
      Math.sin(x * 0.014 + z * 0.011) * 3.1 +
      Math.cos(x * 0.01 - z * 0.013) * 2.6 +
      knifeRidge +
      1.8;

    // Alkali Salt Flats ultra-flat mirage basin at (-260, -460)
    const dSalt = Math.hypot((x - SALT_FLATS_POS.x) / 1.25, z - SALT_FLATS_POS.z);
    const saltFlatMask = smoothstep(dSalt, 65.0, 125.0);

    // Flat pads for Jawa Sandcrawler, Nomad Colony, Cartel Checkpost
    const dJawa = Math.hypot(x - SANDCRAWLER_POS.x, z - SANDCRAWLER_POS.z);
    const jawaFlat = smoothstep(dJawa, 24.0, 50.0);

    const dNomad = Math.hypot(x - NOMAD_COLONY_POS.x, z - NOMAD_COLONY_POS.z);
    const nomadFlat = smoothstep(dNomad, 22.0, 44.0);

    const dCheck = Math.hypot(x - CARTEL_CHECKPOST_POS.x, z - CARTEL_CHECKPOST_POS.z);
    const checkFlat = smoothstep(dCheck, 20.0, 42.0);

    const dJabbaApron = Math.hypot(x - (JABBA_COURTYARD_POS.x + 18.0), z - (JABBA_COURTYARD_POS.z - 28.0));
    const jabbaApproachFlat = smoothstep(dJabbaApron, 24.0, 56.0);

    // Sunken Moisture Farm basin at (-220, -130)
    const dFarm = Math.hypot(x - MOISTURE_FARM_POS.x, z - MOISTURE_FARM_POS.z);
    const farmDepression = dFarm < 26 ? (1.0 - smoothstep(dFarm, 8.0, 26.0)) * 3.0 : 0;

    // Great Pit of Carkoon Sarlacc funnel at (-460, -390)
    const dCarkoon = Math.hypot(x - CARKOON_PIT_POS.x, z - CARKOON_PIT_POS.z);
    const carkoonFunnel = dCarkoon < 24 ? (1.0 - smoothstep(dCarkoon, 4.0, 24.0)) * 4.8 : 0;

    const flatMod = saltFlatMask * jawaFlat * nomadFlat * checkFlat * jabbaApproachFlat * branchFlatten;
    westDunes = (broadSwells * flatMod - farmDepression - carkoonFunnel) * westBlend;
  }

  // 6. Eastern Jundland Needles & Highland Gorges (X > 30)
  let eastHighlands = 0;
  if (x > 30) {
    const eastBlend = smoothstep(x, 30.0, 95.0);
    const highlands =
      Math.sin(x * 0.016 - z * 0.014) * 3.4 +
      Math.cos(x * 0.011 + z * 0.012) * 2.8 +
      Math.sin(x * 0.032 + z * 0.025) * 1.1 +
      4.4;

    // Krayt Hunting Bowl at (110, -245): wide flat arena rimmed naturally by highland ridges
    const dBoss = Math.hypot(x - KRAYT_BOSS_HOME.x, z - KRAYT_BOSS_HOME.z);
    const bossArenaMask = smoothstep(dBoss, 28.0, 58.0);

    // Krayt Dragon Skeleton gulch at (310, -90)
    const dKrayt = Math.hypot(x - KRAYT_BONES_POS.x, z - KRAYT_BONES_POS.z);
    const kraytFlat = smoothstep(dKrayt, 20.0, 42.0);
    const kraytGulch = dKrayt < 24 ? (1.0 - smoothstep(dKrayt, 6.0, 24.0)) * 2.4 : 0;

    // Kenobi's Hermitage flat ridge perch at (360, -410)
    const dKenobi = Math.hypot(x - KENOBI_HUT_POS.x, z - KENOBI_HUT_POS.z);
    const kenobiPad = (1.0 - smoothstep(dKenobi, 14.0, 30.0)) * 4.5;

    // Crashed Escape Pod trench at (460, -280)
    const dPod = Math.hypot(x - CRASHED_POD_POS.x, z - CRASHED_POD_POS.z);
    const podCrater = dPod < 18 ? (1.0 - smoothstep(dPod, 4.5, 18.0)) * 2.2 : 0;

    // Tusken Raider Stronghold flat valley at (450, 130)
    const dTusken = Math.hypot(x - TUSKEN_CAMP_POS.x, z - TUSKEN_CAMP_POS.z);
    const tuskenFlat = smoothstep(dTusken, 18.0, 38.0);

    // Republic Relay Spire overlook pad at (190, -360)
    const dRelay = Math.hypot(x - REPUBLIC_RELAY_POS.x, z - REPUBLIC_RELAY_POS.z);
    const relayPlateau = (1.0 - smoothstep(dRelay, 15.0, 34.0)) * 5.2;

    // Homestead Overlook plateau around (115, 78)
    const dHome = Math.hypot(x - JUNDLAND_HOMESTEAD_POS.x, z - JUNDLAND_HOMESTEAD_POS.z);
    const homeFlat = smoothstep(dHome, 18.0, 36.0);

    const flatMod = bossArenaMask * kraytFlat * tuskenFlat * homeFlat * branchFlatten;
    eastHighlands =
      (highlands * flatMod + kenobiPad + relayPlateau - kraytGulch - podCrater) * eastBlend;
  }

  // 7. Southern Gate Basin & Waystation Staging Flats (keep gate spawns & Waystation level)
  const dWay = Math.hypot(x - CANYON_WAYSTATION_POS.x, z - CANYON_WAYSTATION_POS.z);
  const wayFlat = smoothstep(dWay, 16.0, 32.0);
  const dSouthGate = Math.hypot(x, z - 44.0);
  const southGateFlat = smoothstep(dSouthGate, 18.0, 38.0);
  const dNorthGate = Math.hypot(x, z - (-532.0));
  const northGateFlat = smoothstep(dNorthGate, 18.0, 38.0);

  // Subtle surface sand ripples everywhere outside ultra-flat pads
  const rippleMask = Math.min(1.0, branchFlatten) * wayFlat * southGateFlat * northGateFlat;
  const ripple =
    (Math.sin(x * 0.14 + z * 0.11) * 0.22 + Math.cos(x * 0.08 - z * 0.12) * 0.26) *
    rippleMask;

  const baseTerrain = Math.max(
    0,
    (ripple + canyonRidge + westDunes + eastHighlands) * wayFlat * southGateFlat * northGateFlat
  );

  const rampAndCourt = Math.max(baseTerrain, baseTerrain * (1 - rampMask) + rampElev * rampMask);
  const finalMesa = rampAndCourt * (1 - courtBlend) + 9.2 * courtBlend;

  return Math.max(0, finalMesa + citadelMesa + outerWall);
}
