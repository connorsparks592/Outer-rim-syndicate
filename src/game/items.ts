export interface ItemDef {
  id: string;
  name: string;
  category: 'weapon' | 'consumable' | 'quest' | 'gear';
  description: string;
  value: number;
  tradeable?: boolean;
  keepMinQty?: number;
}

export const ITEMS: Record<string, ItemDef> = {
  dl18_blaster: {
    id: 'dl18_blaster',
    name: 'DL-18 Spacer Blaster',
    category: 'weapon',
    description: 'Reliable Outer Rim sidearm. Deals 24 plasma damage per bolt.',
    value: 150,
    tradeable: true,
    keepMinQty: 1,
  },
  bacta_vial: {
    id: 'bacta_vial',
    name: 'Bacta Stim Vial',
    category: 'consumable',
    description: 'Press [1] to inject and restore +45 HP immediately.',
    value: 35,
    tradeable: true,
    keepMinQty: 0,
  },
  bounty_puck: {
    id: 'bounty_puck',
    name: 'Encrypted Bounty Puck',
    category: 'quest',
    description: 'Contract issued by WA-7: Eliminate Raider Captain Skar in the dunes.',
    value: 0,
    tradeable: false,
  },
  krayt_core: {
    id: 'krayt_core',
    name: 'Stolen Hyperdrive Coil',
    category: 'quest',
    description: 'Recovered from Captain Skar. Return this to WA-7 at the Cantina bar.',
    value: 350,
    tradeable: true,
    keepMinQty: 0,
  },
  beskar_charm: {
    id: 'beskar_charm',
    name: 'Reinforced Durasteel Vest',
    category: 'gear',
    description: 'Bolted armor plating awarded by WA-7. Increases Max HP by +25.',
    value: 200,
    tradeable: true,
    keepMinQty: 0,
  },
  mos_espa_pass: {
    id: 'mos_espa_pass',
    name: 'Mos Espa Courier Marker',
    category: 'quest',
    description: 'Dispatch pass issued by Jek. Waives the 15 Cr City Gate Speeder Taxi fare.',
    value: 0,
    tradeable: false,
  },
  droid_shipment: {
    id: 'droid_shipment',
    name: 'Stolen Droid Shipment',
    category: 'quest',
    description: 'Encrypted droid core crates recovered from smugglers in Jundland Wastes. Deliver to Orrik.',
    value: 250,
    tradeable: false,
  },
  krayt_pearl: {
    id: 'krayt_pearl',
    name: 'Krayt Dragon Pearl',
    category: 'gear',
    description: 'Lustrous crystalline core harvested from an Apex Dune Krayt. Prized by black-market smiths.',
    value: 450,
    tradeable: true,
    keepMinQty: 0,
  },
  raider_scrap: {
    id: 'raider_scrap',
    name: 'Salvaged Beskar Alloy',
    category: 'gear',
    description: 'Tempered alloy plates recovered from patrol droids and dune captains.',
    value: 95,
    tradeable: true,
    keepMinQty: 0,
  },
  carkoon_strongbox: {
    id: 'carkoon_strongbox',
    name: "Hutt's Carkoon Strongbox",
    category: 'quest',
    description: 'Acid-scarred Hutt ledger strongbox pried from Vekkar the Skiffmaster at the Great Pit of Carkoon.',
    value: 0,
    tradeable: false,
  },
  hutt_signet: {
    id: 'hutt_signet',
    name: 'Hutt Cartel Safe-Conduct Signet',
    category: 'gear',
    description: 'Stamped bronze Hutt crest awarded by Gorgath. Grants +15 Max HP and Cartel recognition.',
    value: 300,
    tradeable: false,
  },
  rancor_tooth: {
    id: 'rancor_tooth',
    name: 'Bull Rancor Fang Trophy',
    category: 'gear',
    description: 'Serrated ivory fang snapped from Jabba\'s Rancor below the Throne Room. Worth a fortune to Outer Rim collectors.',
    value: 650,
    tradeable: true,
    keepMinQty: 0,
  },
  palace_master_key: {
    id: 'palace_master_key',
    name: 'B\'omarr Monastery Passcode',
    category: 'gear',
    description: 'Antique brass cipher granted by Jabba the Hutt. Increases Blaster Capacitor max energy by +20.',
    value: 450,
    tradeable: false,
  },
  watto_durasteel_plate: {
    id: 'watto_durasteel_plate',
    name: "Watto's Salvaged Armor Plate",
    category: 'gear',
    description: 'Hand-riveted starfighter hull plating from Watto\'s Junkshop. Permanently increases Max HP by +15.',
    value: 140,
    tradeable: true,
    keepMinQty: 0,
  },
  tact_capacitor: {
    id: 'tact_capacitor',
    name: 'Podracer Power Converter',
    category: 'gear',
    description: 'High-output energy cell tuned at Watto\'s bench. Increases Max Blaster Energy by +20.',
    value: 165,
    tradeable: true,
    keepMinQty: 0,
  },
  heavy_blaster_kit: {
    id: 'heavy_blaster_kit',
    name: 'Tibanna Overcharge Chamber',
    category: 'gear',
    description: 'Precision armory barrel mod from Krayt Fang Armory. Increases Blaster Bolt damage by +6.',
    value: 260,
    tradeable: true,
    keepMinQty: 0,
  },
  beskar_pauldrons: {
    id: 'beskar_pauldrons',
    name: 'Outer Rim Beskar Pauldrons',
    category: 'gear',
    description: 'Tempered shoulder & chest reinforcement forged in Mos Espa. Increases Max HP by +25.',
    value: 310,
    tradeable: true,
    keepMinQty: 0,
  },
  guild_rangefinder: {
    id: 'guild_rangefinder',
    name: 'Guild Targeting Rangefinder',
    category: 'gear',
    description: 'Bounty Hunters’ Guild optical HUD rangefinder. Permanently increases Blaster Damage by +5.',
    value: 240,
    tradeable: false,
  },
  syndicate_holocloak: {
    id: 'syndicate_holocloak',
    name: 'Crimson Cipher Wristband',
    category: 'gear',
    description: 'Crimson Syndicate capacitor weave. Permanently adds +15 Max Energy and +3 Energy Regen.',
    value: 260,
    tradeable: false,
  },
  spacer_flight_harness: {
    id: 'spacer_flight_harness',
    name: 'Free Spacer Flight Harness',
    category: 'gear',
    description: 'Free Spacers Coalition servo harness. Permanently adds +20 Max HP and +5% Move Speed.',
    value: 230,
    tradeable: false,
  },
  hutt_beskar_medallion: {
    id: 'hutt_beskar_medallion',
    name: 'Kajidic Enforcer Medallion',
    category: 'gear',
    description: 'Gilded Hutt Cartel crest forged in Mos Espa. Permanently increases Max HP by +30.',
    value: 340,
    tradeable: false,
  },
  jawa_ion_coil: {
    id: 'jawa_ion_coil',
    name: 'Jawa Overclocked Ion Coil',
    category: 'gear',
    description: 'Jawa Trade Clan plasma accelerator. Permanently adds +8 Blaster Damage and +15 Max Energy.',
    value: 360,
    tradeable: false,
  },
};

export function isItemTradeable(itemId: string): boolean {
  const def = ITEMS[itemId];
  return Boolean(def && def.tradeable !== false);
}

export function getMaxTradeableQty(itemId: string, ownedQty: number): number {
  const def = ITEMS[itemId];
  if (!def || def.tradeable === false) return 0;
  const keepMin = def.keepMinQty ?? 0;
  return Math.max(0, Math.floor(ownedQty) - keepMin);
}
