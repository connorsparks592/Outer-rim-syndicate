import React from 'react';
import { ITEMS } from '../game/items';

export type MosEspaShopId =
  | 'wattos_shop'
  | 'mos_espa_armory'
  | 'mos_espa_cantina'
  | 'mos_espa_market'
  | 'mos_espa_speeder';

export interface MosEspaShopItemDef {
  id: string;
  name: string;
  description: string;
  creditCost: number;
  scrapCost?: number;
  kind:
    | 'bacta'
    | 'gear_item'
    | 'boost_upgrade'
    | 'speed_upgrade'
    | 'radar_upgrade'
    | 'capacitor_tune'
    | 'instant_heal';
  itemId?: string;
  qty?: number;
}

export interface MosEspaShopDef {
  id: MosEspaShopId;
  title: string;
  subtitle: string;
  vendorName: string;
  greeting: string;
  accentHex: string;
  borderClass: string;
  allowScrapBarter?: boolean;
  allowSellValuables?: boolean;
  items: MosEspaShopItemDef[];
}

export const MOS_ESPA_SHOPS: Record<MosEspaShopId, MosEspaShopDef> = {
  wattos_shop: {
    id: 'wattos_shop',
    title: "Watto's Junk & Scrap Shop",
    subtitle: 'East Salvage Row · Parts, Armor & Podracer Barter',
    vendorName: 'Watto',
    greeting:
      '"Eh? Mind tricks don\'t work on-a me, spacer—only money! Or bring me some good droid scrap, we deal!"',
    accentHex: '#fbbf24',
    borderClass: 'border-amber-500/80',
    allowScrapBarter: true,
    allowSellValuables: true,
    items: [
      {
        id: 'watto_bacta',
        name: 'Pressurized Bacta Vial',
        description: 'Restored medical stimulator from a wrecked med-shuttle. (+1 Bacta Stim)',
        creditCost: 30,
        scrapCost: 1,
        kind: 'bacta',
        qty: 1,
      },
      {
        id: 'watto_plate',
        name: "Watto's Salvaged Armor Plate",
        description: 'Hand-riveted starfighter hull plating. Permanently adds +15 Max HP.',
        creditCost: 140,
        scrapCost: 4,
        kind: 'gear_item',
        itemId: 'watto_durasteel_plate',
      },
      {
        id: 'watto_capacitor',
        name: 'Podracer Power Converter',
        description: 'High-output energy cell pulled from a Boonta Eve sled. Permanently adds +20 Max Energy.',
        creditCost: 165,
        scrapCost: 5,
        kind: 'gear_item',
        itemId: 'tact_capacitor',
      },
      {
        id: 'watto_boost',
        name: 'Repulsor Overcharger',
        description: 'Unlocks +25% longer turbo boost duration on Landspeeders and Swoop Bikes.',
        creditCost: 85,
        scrapCost: 3,
        kind: 'boost_upgrade',
      },
      {
        id: 'watto_speed',
        name: 'Swoop Ion Bypass Relay',
        description: 'Boosts cruising top speed by +12% across Jundland Dunes.',
        creditCost: 110,
        scrapCost: 4,
        kind: 'speed_upgrade',
      },
    ],
  },
  mos_espa_armory: {
    id: 'mos_espa_armory',
    title: 'Krayt Fang Armory',
    subtitle: 'East Armory Plaza · Heavy Combat Outfitter',
    vendorName: 'Garrick Vance',
    greeting:
      '"Out past the canyon gates, blaster bolts do the talking. Pick up Tibanna chambers or genuine Beskar plates."',
    accentHex: '#f97316',
    borderClass: 'border-orange-500/80',
    allowScrapBarter: false,
    allowSellValuables: true,
    items: [
      {
        id: 'armory_barrel',
        name: 'Tibanna Overcharge Chamber',
        description: 'Machined barrel modification that permanently boosts Blaster Bolt damage by +6.',
        creditCost: 260,
        kind: 'gear_item',
        itemId: 'heavy_blaster_kit',
      },
      {
        id: 'armory_pauldrons',
        name: 'Outer Rim Beskar Pauldrons',
        description: 'Reinforced shoulder and chest armor. Permanently adds +25 Max HP.',
        creditCost: 310,
        kind: 'gear_item',
        itemId: 'beskar_pauldrons',
      },
      {
        id: 'armory_cap_tune',
        name: 'Combat Cooling Fins',
        description: 'Ventilated sidearm coils adding +2 permanent Blaster Energy recharge rate.',
        creditCost: 90,
        kind: 'capacitor_tune',
      },
      {
        id: 'armory_bacta_case',
        name: 'Field Medic Trio',
        description: 'Three combat-sealed Bacta Stims ready for hotkey [1]. (+3 Bacta Stims)',
        creditCost: 85,
        kind: 'bacta',
        qty: 3,
      },
    ],
  },
  mos_espa_cantina: {
    id: 'mos_espa_cantina',
    title: "Dewback's Rest Cantina",
    subtitle: 'West Cross-Street · Refreshments & Stims',
    vendorName: 'Sela Venn',
    greeting:
      '"Dust off your boots and grab a cold glass before the next Boonta Eve heat kicks up."',
    accentHex: '#2dd4bf',
    borderClass: 'border-teal-500/80',
    allowScrapBarter: false,
    allowSellValuables: false,
    items: [
      {
        id: 'cantina_tonic',
        name: 'Blue Milk & Corellian Tonic',
        description: 'Served cold at the bar: immediately restores Full HP and Full Blaster Energy.',
        creditCost: 25,
        kind: 'instant_heal',
      },
      {
        id: 'cantina_bacta',
        name: 'Spacer Med-Flask',
        description: 'Carry-along Bacta Stim vial for tough canyon ambushes. (+1 Bacta Stim)',
        creditCost: 32,
        kind: 'bacta',
        qty: 1,
      },
      {
        id: 'cantina_pack',
        name: 'Smuggler Twin-Vial Pack',
        description: 'Two Bacta Stims plus a refreshing chaser for the road. (+2 Bacta Stims)',
        creditCost: 58,
        kind: 'bacta',
        qty: 2,
      },
    ],
  },
  mos_espa_market: {
    id: 'mos_espa_market',
    title: 'Nomad Provisions Stall',
    subtitle: 'Central Fountain Plaza · Medical & Trade Goods',
    vendorName: 'Jora Tahn',
    greeting:
      '"Fresh bacta off the freighter and top credit rates for canyon pearls and salvaged alloy."',
    accentHex: '#38bdf8',
    borderClass: 'border-sky-500/80',
    allowScrapBarter: false,
    allowSellValuables: true,
    items: [
      {
        id: 'market_bacta_1',
        name: 'Bacta Stim Vial',
        description: 'Standard Tatooine med-vial (+45 HP on [1]). (+1 Bacta Stim)',
        creditCost: 34,
        kind: 'bacta',
        qty: 1,
      },
      {
        id: 'market_bacta_3',
        name: 'Wastes Expedition Pack',
        description: 'Bundled trio of Bacta Stims for long Dune Sea patrols. (+3 Bacta Stims)',
        creditCost: 92,
        kind: 'bacta',
        qty: 3,
      },
      {
        id: 'market_ration',
        name: 'Spiced Dewback Jerky & Tea',
        description: 'Quick street refreshment that immediately restores Full HP & Energy.',
        creditCost: 28,
        kind: 'instant_heal',
      },
    ],
  },
  mos_espa_speeder: {
    id: 'mos_espa_speeder',
    title: 'Repulsor & Speeder Parts',
    subtitle: 'East Plaza Curb · Vehicle Tuning & Sensors',
    vendorName: 'Kip Vane',
    greeting:
      '"Looking to tune your X-34 or Swoop before hitting Jundland Canyon? I stock genuine turbine kits."',
    accentHex: '#34d399',
    borderClass: 'border-emerald-500/80',
    allowScrapBarter: false,
    allowSellValuables: false,
    items: [
      {
        id: 'speeder_boost',
        name: 'Repulsor Overcharger',
        description: 'Extends speeder turbo boost capacity by +25%.',
        creditCost: 85,
        kind: 'boost_upgrade',
      },
      {
        id: 'speeder_speed',
        name: 'Swoop Ion Bypass Relay',
        description: 'Increases top cruising speed across desert dunes by +12%.',
        creditCost: 110,
        kind: 'speed_upgrade',
      },
      {
        id: 'speeder_radar',
        name: 'Long-Range Dune Transponder',
        description: 'Widens radar detection sweep by +40m for distant pods and wrecks.',
        creditCost: 70,
        kind: 'radar_upgrade',
      },
      {
        id: 'speeder_bacta',
        name: 'Pilot Emergency Stim',
        description: 'Pocket bacta injector in case raiders ambush your craft. (+1 Bacta Stim)',
        creditCost: 35,
        kind: 'bacta',
        qty: 1,
      },
    ],
  },
};

const SELLABLE_LOOT_IDS = ['raider_scrap', 'krayt_core', 'krayt_pearl', 'rancor_tooth'] as const;

export interface MosEspaShopModalProps {
  shopId: MosEspaShopId;
  credits: number;
  scrapCount: number;
  bactaCount: number;
  inventory: { id: string; qty: number }[];
  hasBoostUpgrade: boolean;
  hasSpeedUpgrade: boolean;
  hasRadarUpgrade: boolean;
  onBuyItem: (shopId: MosEspaShopId, item: MosEspaShopItemDef, useScrap: boolean) => void;
  onSellScrapUnit: () => void;
  onSellLootItem: (itemId: string) => void;
  onClose: () => void;
}

export const MosEspaShopModal: React.FC<MosEspaShopModalProps> = ({
  shopId,
  credits,
  scrapCount,
  bactaCount,
  inventory,
  hasBoostUpgrade,
  hasSpeedUpgrade,
  hasRadarUpgrade,
  onBuyItem,
  onSellScrapUnit,
  onSellLootItem,
  onClose,
}) => {
  const shop = MOS_ESPA_SHOPS[shopId];
  const ownedIds = new Set(inventory.filter((i) => i.qty > 0).map((i) => i.id));
  const sellableItems = SELLABLE_LOOT_IDS.flatMap((id) => {
    const qty = inventory.find((it) => it.id === id)?.qty ?? 0;
    const def = ITEMS[id];
    return qty > 0 && def ? [{ id, name: def.name, qty, value: def.value }] : [];
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={shop.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-2xl rounded-xl border-2 ${shop.borderClass} bg-[#140e0a] p-5 shadow-2xl text-amber-50 flex flex-col max-h-[88vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-amber-800/50 pb-3 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-wide text-amber-300">
              {shop.title}
            </h2>
            <p className="text-xs text-amber-200/70">
              {shop.vendorName} · {shop.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded border border-amber-700/60 bg-stone-900 text-xs font-bold text-amber-200 hover:bg-stone-800 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-700/35 bg-stone-900/90 px-3.5 py-2 text-xs sm:text-sm shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-amber-300/80">Credits:</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums">
              {credits.toLocaleString()} CR
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-amber-300/80">Salvaged Scrap:</span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">
              {scrapCount} Units
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-amber-300/80">Bacta Stims:</span>
            <span className="font-mono font-bold text-cyan-300 tabular-nums">{bactaCount}</span>
          </div>
        </div>

        <div className="mb-3 rounded-lg border border-amber-700/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-200/90 italic shrink-0">
          {shop.greeting}
        </div>

        <div className="overflow-y-auto modal-scroll space-y-2.5 pr-1 flex-1">
          {shop.items.map((item) => {
            const isOwned =
              (item.kind === 'boost_upgrade' && hasBoostUpgrade) ||
              (item.kind === 'speed_upgrade' && hasSpeedUpgrade) ||
              (item.kind === 'radar_upgrade' && hasRadarUpgrade) ||
              (item.kind === 'gear_item' && Boolean(item.itemId && ownedIds.has(item.itemId)));

            const canCredits = credits >= item.creditCost;
            const canScrap = Boolean(item.scrapCost && scrapCount >= item.scrapCost);

            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-amber-700/30 bg-stone-900/75 p-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-200 text-sm">{item.name}</span>
                    {isOwned && (
                      <span className="text-[11px] font-semibold text-emerald-400">
                        · Installed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-300/80 mt-0.5">{item.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOwned ? (
                    <span className="px-3 py-1.5 text-xs font-semibold text-emerald-300 border border-emerald-500/35 rounded bg-emerald-950/30">
                      Equipped
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onBuyItem(shopId, item, false)}
                        disabled={!canCredits}
                        className="px-3 py-1.5 text-xs font-bold rounded border border-amber-500/60 bg-amber-900/35 text-amber-100 hover:bg-amber-800/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap tabular-nums"
                      >
                        {item.creditCost} CR
                      </button>
                      {shop.allowScrapBarter && item.scrapCost && item.scrapCost > 0 && (
                        <button
                          type="button"
                          onClick={() => onBuyItem(shopId, item, true)}
                          disabled={!canScrap}
                          className="px-3 py-1.5 text-xs font-bold rounded border border-amber-600/60 bg-stone-800 text-amber-300 hover:bg-amber-950/70 disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          {item.scrapCost} Scrap
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {(shop.allowScrapBarter || (shop.allowSellValuables && sellableItems.length > 0)) && (
            <div className="pt-2 border-t border-amber-800/40 space-y-2">
              <div className="text-xs font-semibold text-amber-300/90">
                Sell Salvage &amp; Trophies
              </div>
              {shop.allowScrapBarter && (
                <div className="flex items-center justify-between rounded-lg border border-amber-700/25 bg-stone-900/60 px-3 py-2">
                  <div>
                    <div className="text-xs font-bold text-amber-200">Salvaged Scrap Unit</div>
                    <div className="text-[11px] text-stone-400">
                      Trade 1 unit of droid/wreck scrap to Watto for crisp credits.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSellScrapUnit}
                    disabled={scrapCount < 1}
                    className="px-3 py-1.5 text-xs font-bold rounded border border-emerald-500/60 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    Sell 1 (+30 CR)
                  </button>
                </div>
              )}
              {sellableItems.map((sl) => (
                <div
                  key={sl.id}
                  className="flex items-center justify-between rounded-lg border border-amber-700/25 bg-stone-900/60 px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-bold text-amber-200">
                      {sl.name} <span className="text-stone-400 font-normal">({sl.qty} owned)</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSellLootItem(sl.id)}
                    className="px-3 py-1.5 text-xs font-bold rounded border border-emerald-500/60 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    Sell 1 (+{sl.value} CR)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-amber-800/40 flex items-center justify-between text-xs text-stone-400 shrink-0">
          <span>Upgrades save automatically to your Spacer profile.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold rounded border border-amber-600/50 bg-stone-900 text-amber-200 hover:bg-stone-800 cursor-pointer"
          >
            Leave Shop
          </button>
        </div>
      </div>
    </div>
  );
};
