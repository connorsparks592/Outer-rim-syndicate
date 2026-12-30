import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_REPUTATION,
  MAX_REPUTATION,
  OUTER_RIM_FACTION_ORDER,
  FACTION_REQUISITIONS,
  createEmptyFactionStanding,
  sanitizeFactionStanding,
  getReputationTier,
  getFactionRankSnapshot,
  getGuildLevelInfo,
  computeCombinedFactionGuildPerks,
  applyReputationDelta,
  generateRotatingFactionContracts,
  activateFactionContract,
  getActiveFactionWaypoint,
  advanceFactionHuntContract,
  advanceFactionWaypointContract,
  sanitizeGuildName,
  sanitizeGuildTag,
  sanitizeGuildMotto,
  sanitizeLocalGuildState,
} from './factions';
import { computeClassStats } from './classes';
import { ITEMS } from './items';

test('getReputationTier and getFactionRankSnapshot map all 7 reputation tiers accurately', () => {
  assert.equal(getReputationTier(-1000).id, 'hostile');
  assert.equal(getReputationTier(-351).id, 'hostile');
  assert.equal(getReputationTier(-350).id, 'unfriendly');
  assert.equal(getReputationTier(-100).id, 'unfriendly');
  assert.equal(getReputationTier(-99).id, 'neutral');
  assert.equal(getReputationTier(0).id, 'neutral');
  assert.equal(getReputationTier(149).id, 'neutral');
  assert.equal(getReputationTier(150).id, 'friendly');
  assert.equal(getReputationTier(400).id, 'honored');
  assert.equal(getReputationTier(800).id, 'revered');
  assert.equal(getReputationTier(1400).id, 'exalted');
  assert.equal(getReputationTier(9999).id, 'exalted');

  const hostileSnap = getFactionRankSnapshot('jawa_clans', -500);
  assert.equal(hostileSnap.rank, 0);
  assert.equal(hostileSnap.title, 'Marked Hostile');
  assert.equal(hostileSnap.nextThreshold, -350);

  const neutralSnap = getFactionRankSnapshot('guild', 0);
  assert.equal(neutralSnap.rank, 1);
  assert.equal(neutralSnap.title, 'Freelance Tracker');
  assert.equal(neutralSnap.nextThreshold, 150);

  const exaltedSnap = getFactionRankSnapshot('guild', 2500);
  assert.equal(exaltedSnap.rank, 5);
  assert.equal(exaltedSnap.title, 'Apex Bounty Legend');
  assert.equal(exaltedSnap.nextThreshold, null);
  assert.equal(exaltedSnap.progressPct, 100);
});

test('applyReputationDelta applies ally spillover, rival friction, pledge bonus, guild bonus, and clamping', () => {
  const base = createEmptyFactionStanding();

  // Standard Bounty Guild gain: +100 guild -> +15 spacers (ally), -12 syndicate (rival)
  const r1 = applyReputationDelta(base, 'guild', 100);
  assert.equal(r1.next.guild, 100);
  assert.equal(r1.next.spacers, 15);
  assert.equal(r1.next.syndicate, -12);
  assert.equal(r1.next.hutt_cartel, 0);
  assert.equal(r1.next.jawa_clans, 0);

  // Pledge bonus (+25%) + Guild Level 8 (+15%) => 100 * 1.15 * 1.25 = 143.75 -> 144
  const pledged = { ...base, pledgedFaction: 'guild' as const };
  const r2 = applyReputationDelta(pledged, 'guild', 100, { guildLevel: 8 });
  assert.equal(r2.next.guild, 144);
  assert.equal(r2.next.spacers, 15);
  assert.equal(r2.next.syndicate, -12);

  // Guild Level 4 (+10%) without pledge, skipSpillover true
  const r3 = applyReputationDelta(base, 'guild', 100, { guildLevel: 4, skipSpillover: true });
  assert.equal(r3.next.guild, 110);
  assert.equal(r3.next.spacers, 0);
  assert.equal(r3.next.syndicate, 0);

  // Rank-up detection crossing 150
  const r4 = applyReputationDelta({ ...base, guild: 120 }, 'guild', 50, { skipSpillover: true });
  assert.equal(r4.changes[0].rankUp, true);
  assert.equal(r4.changes[0].oldRank, 1);
  assert.equal(r4.changes[0].newRank, 2);
  assert.equal(r4.changes[0].newTierLabel, 'Friendly');

  // Clamping upper and lower bounds
  const rMax = applyReputationDelta({ ...base, guild: MAX_REPUTATION - 10 }, 'guild', 500, { skipSpillover: true });
  assert.equal(rMax.next.guild, MAX_REPUTATION);
  const rMin = applyReputationDelta({ ...base, syndicate: MIN_REPUTATION + 10 }, 'syndicate', -500);
  assert.equal(rMin.next.syndicate, MIN_REPUTATION);
});

test('computeCombinedFactionGuildPerks merges faction tiers, hostile surcharge, guild perks, and primary title', () => {
  const emptyPerks = computeCombinedFactionGuildPerks(createEmptyFactionStanding(), 0);
  assert.equal(emptyPerks.damageMult, 1);
  assert.equal(emptyPerks.creditBonusMult, 1);
  assert.equal(emptyPerks.shopDiscountMult, 1);
  assert.equal(emptyPerks.primaryTitle, 'Outer Rim Spacer');

  // Hostile Jawa Clans applies 15% shop surcharge
  const hostilePerks = computeCombinedFactionGuildPerks(
    { ...createEmptyFactionStanding(), jawa_clans: -500 },
    0
  );
  assert.equal(hostilePerks.shopDiscountMult, 1.15);

  // Exalted across factions + Level 10 Guild Charter
  const maxStanding = sanitizeFactionStanding({
    guild: 1500,
    syndicate: 1500,
    spacers: 1500,
    hutt_cartel: 1500,
    jawa_clans: 1500,
    pledgedFaction: 'hutt_cartel',
    contractsCompleted: 12,
  });
  const maxed = computeCombinedFactionGuildPerks(maxStanding, 10);
  assert.equal(maxed.damageMult, 1.3); // 1.2 + 0.10
  assert.equal(maxed.creditBonusMult, 1.45); // 1.3 + 0.15
  assert.equal(maxed.speedMult, 1.12);
  assert.equal(maxed.bonusMaxHp, 90); // 45 spacers + 25 hutt + 20 guild lv10
  assert.equal(maxed.bonusMaxEnergy, 30); // 20 guild + 10 guild lv5
  assert.equal(maxed.bonusEnergyRegen, 4);
  assert.equal(maxed.wagerBonusMult, 1.25);
  assert.equal(maxed.repGainMult, 1.15);
  assert.equal(maxed.bonusSalvageScrap, 2);
  assert.equal(maxed.taxiDiscountMult, Number((0.5 * 0.85).toFixed(3)));
  assert.equal(maxed.shopDiscountMult, Number((0.75 * 0.85).toFixed(3)));
  assert.equal(maxed.primaryTitle, 'Grand Kajidic Champion');
  assert.equal(maxed.primaryFaction, 'hutt_cartel');
});

test('rotating faction contracts generate deterministically and advance hunt/waypoint contracts', () => {
  const now = 1_700_000_000_000;
  const boardA = generateRotatingFactionContracts('ROOM_ALPHA', now);
  const boardB = generateRotatingFactionContracts('ROOM_ALPHA', now);
  assert.equal(boardA.contracts.length, OUTER_RIM_FACTION_ORDER.length * 2);
  assert.deepEqual(boardA.contracts, boardB.contracts);

  // Every faction gets 2 contracts
  for (const fid of OUTER_RIM_FACTION_ORDER) {
    assert.equal(boardA.contracts.filter((c) => c.faction === fid).length, 2);
  }

  // Test Hunt contract progression
  const huntTemplate = boardA.contracts.find((c) => c.kind === 'hunt' && c.targetEnemyIds && c.targetEnemyIds.length > 0);
  assert.ok(huntTemplate);
  let activeHunt = activateFactionContract(huntTemplate, now);
  assert.equal(activeHunt.progress, 0);
  assert.equal(activeHunt.completed, false);

  // Wrong enemy does not advance
  assert.equal(advanceFactionHuntContract(activeHunt, 'nonexistent_enemy', now + 1000), null);

  // Correct enemy advances until completion
  const targetEnemy = huntTemplate.targetEnemyIds![0];
  for (let i = 0; i < huntTemplate.requiredCount; i++) {
    const step = advanceFactionHuntContract(activeHunt, targetEnemy, now + 2000 + i * 1000);
    assert.ok(step);
    activeHunt = step.updated;
    assert.equal(step.justCompleted, i === huntTemplate.requiredCount - 1);
  }
  assert.equal(activeHunt.completed, true);

  // Test Smuggle/Escort waypoint progression
  const wpTemplate = boardA.contracts.find((c) => (c.kind === 'smuggle' || c.kind === 'escort') && c.waypoints && c.waypoints.length >= 2);
  assert.ok(wpTemplate);
  let activeWp = activateFactionContract(wpTemplate, now);
  const firstWp = getActiveFactionWaypoint(activeWp);
  assert.ok(firstWp);

  // Wrong zone fails
  const wrongZone = advanceFactionWaypointContract(activeWp, 'jabbas_palace', firstWp.x, firstWp.z, 5.5, now + 1000);
  assert.equal(wrongZone.ok, false);

  // Too far fails
  const tooFar = advanceFactionWaypointContract(activeWp, firstWp.zone, firstWp.x + 25, firstWp.z, 5.5, now + 1000);
  assert.equal(tooFar.ok, false);

  // Advance through all waypoints
  for (let i = 0; i < wpTemplate.requiredCount; i++) {
    const curWp = getActiveFactionWaypoint(activeWp);
    assert.ok(curWp);
    const res = advanceFactionWaypointContract(activeWp, curWp.zone, curWp.x + 0.5, curWp.z - 0.5, 5.5, now + 3000 + i * 1000);
    assert.equal(res.ok, true);
    if (res.ok) {
      activeWp = res.updated;
      assert.equal(res.justCompleted, i === wpTemplate.requiredCount - 1);
    }
  }
  assert.equal(activeWp.completed, true);
  assert.equal(getActiveFactionWaypoint(activeWp), null);
});

test('guild levels, input sanitizers, and local guild sanitization behave cleanly', () => {
  assert.equal(getGuildLevelInfo(0).level, 1);
  assert.equal(getGuildLevelInfo(249).level, 1);
  assert.equal(getGuildLevelInfo(250).level, 2);
  assert.equal(getGuildLevelInfo(10000).level, 10);
  assert.equal(getGuildLevelInfo(10000).nextLevelXp, null);
  assert.equal(getGuildLevelInfo(10000).progressPct, 100);

  assert.equal(sanitizeGuildName('  Dune!!  Mandalorians@@  '), 'Dune Mandalorians');
  assert.equal(sanitizeGuildTag('mnd!@#99'), 'MND9');
  assert.equal(sanitizeGuildMotto('Hello\n\tOuter   Rim'), 'Hello Outer Rim');

  const sanitized = sanitizeLocalGuildState({
    guild: {
      guildId: 'gld_test_1',
      name: 'Sand Raiders',
      tag: 'snd',
      motto: 'Hold the canyon',
      factionId: 'invalid_faction',
      xp: 700,
      treasuryCredits: -50,
      memberCount: 2,
    },
    members: [
      { memberId: 'u1', callsign: 'Mando', classId: 'bounty_hunter', role: 'leader', contributionXp: 700, donatedCredits: 100 },
    ],
    logs: [
      { id: 'l1', authorId: 'u1', authorName: 'Mando', kind: 'announcement', message: 'Meet at Mos Espa', createdAtMs: 1234 },
      { id: 'l2', authorId: 'u1', authorName: 'Mando', kind: 'join', message: '   ', createdAtMs: 1235 },
    ],
  });

  assert.ok(sanitized.guild);
  assert.equal(sanitized.guild.tag, 'SND');
  assert.equal(sanitized.guild.factionId, 'guild'); // fallback on invalid faction
  assert.equal(sanitized.guild.level, 3); // 700 xp -> Lv 3
  assert.equal(sanitized.guild.treasuryCredits, 0);
  assert.equal(sanitized.logs.length, 1); // empty log filtered out
});

test('all faction requisitions reference valid items and faction gear relics boost computeClassStats', () => {
  for (const req of FACTION_REQUISITIONS) {
    assert.ok(ITEMS[req.itemId], `Requisition ${req.id} references missing item ${req.itemId}`);
  }

  const base = computeClassStats('bounty_hunter');
  const upgraded = computeClassStats('bounty_hunter', {
    hasGuildRangefinder: true, // +5 dmg
    hasSyndicateBand: true, // +15 energy, +3 regen
    hasSpacerHarness: true, // +20 hp, *1.05 speed
    hasHuttMedallion: true, // +30 hp
    hasJawaIonCoil: true, // +8 dmg, +15 energy
    factionBonusMaxHp: 25,
    factionBonusMaxEnergy: 10,
    factionBonusEnergyRegen: 2,
    factionDamageMult: 1.2,
    factionSpeedMult: 1.1,
  });

  assert.equal(upgraded.maxHp, base.maxHp + 20 + 30 + 25);
  assert.equal(upgraded.maxEnergy, base.maxEnergy + 15 + 15 + 10);
  assert.equal(upgraded.energyRegenBonus, base.energyRegenBonus + 3 + 2);
  assert.equal(upgraded.blasterDamage, Math.round((base.blasterDamage + 5 + 8) * 1.2));
  assert.equal(upgraded.speedMultiplier, Number((base.speedMultiplier * 1.05 * 1.1).toFixed(3)));
});
