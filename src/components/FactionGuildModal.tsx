import React, { useMemo, useState } from 'react';
import { getClassDef, type ClassId } from '../game/classes';
import {
  FACTION_REQUISITIONS,
  FACTION_SALVAGE_TURNINS,
  GUILD_CREATE_COST_CR,
  GUILD_MOTTO_MAX,
  GUILD_NAME_MAX,
  GUILD_TAG_MAX,
  OUTER_RIM_FACTIONS,
  OUTER_RIM_FACTION_ORDER,
  PRESET_OUTER_RIM_GUILDS,
  computeCombinedFactionGuildPerks,
  generateRotatingFactionContracts,
  getActiveFactionWaypoint,
  getGuildLevelInfo,
  sanitizeGuildTag,
  type ActiveFactionContractDTO,
  type FactionContractDTO,
  type FactionStandingState,
  type GuildRecord,
  type LocalGuildState,
  type OuterRimFactionId,
} from '../game/factions';
import { useModalTouchScroll } from './modalTouchScroll';

export type FactionGuildTab = 'standings' | 'contracts' | 'requisitions' | 'guilds';

export interface FactionGuildModalProps {
  initialTab?: FactionGuildTab;
  standing: FactionStandingState;
  activeContract: ActiveFactionContractDTO | null;
  guildState: LocalGuildState;
  publicCloudGuilds: GuildRecord[];
  guildBusy: boolean;
  guildFeedback: string | null;
  isCloudSignedIn: boolean;
  selfActorId: string;
  credits: number;
  inventory: { id: string; qty: number }[];
  roomCode: string;
  zoneNames: Record<string, string>;
  isCssRotatedLandscape?: boolean;
  onClose: () => void;
  onPledgeFaction: (factionId: OuterRimFactionId | null) => void;
  onTurnInSalvage: (factionId: OuterRimFactionId, itemId: string) => void;
  onAcceptContract: (contract: FactionContractDTO) => void;
  onAbandonContract: () => void;
  onBuyRequisition: (reqId: string) => void;
  onRefreshDirectory: () => void;
  onCreateGuild: (params: {
    name: string;
    tag: string;
    motto: string;
    factionId: OuterRimFactionId;
    isPublic: boolean;
  }) => void;
  onJoinGuild: (guild: GuildRecord | string) => void;
  onLeaveGuild: () => void;
  onDisbandGuild: () => void;
  onDonateGuild: (amount: number) => void;
  onPostAnnouncement: (message: string) => void;
  onUpdateGuildCharter: (params: {
    name: string;
    motto: string;
    factionId: OuterRimFactionId;
    isPublic: boolean;
  }) => void;
  onSetMemberRole: (memberId: string, role: 'officer' | 'member') => void;
  onKickMember: (memberId: string) => void;
}

function formatTimerShort(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function FactionGuildModal({
  initialTab = 'standings',
  standing,
  activeContract,
  guildState,
  publicCloudGuilds,
  guildBusy,
  guildFeedback,
  isCloudSignedIn,
  selfActorId,
  credits,
  inventory,
  roomCode,
  zoneNames,
  isCssRotatedLandscape = false,
  onClose,
  onPledgeFaction,
  onTurnInSalvage,
  onAcceptContract,
  onAbandonContract,
  onBuyRequisition,
  onRefreshDirectory,
  onCreateGuild,
  onJoinGuild,
  onLeaveGuild,
  onDisbandGuild,
  onDonateGuild,
  onPostAnnouncement,
  onUpdateGuildCharter,
  onSetMemberRole,
  onKickMember,
}: FactionGuildModalProps) {
  const [tab, setTab] = useState<FactionGuildTab>(initialTab);
  const [contractFilter, setContractFilter] = useState<OuterRimFactionId | 'all'>('all');
  const [reqFilter, setReqFilter] = useState<OuterRimFactionId | 'all'>('all');

  // Guild creation form state
  const [newName, setNewName] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newMotto, setNewMotto] = useState('');
  const [newFaction, setNewFaction] = useState<OuterRimFactionId>('guild');
  const [newPublic, setNewPublic] = useState(true);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  // Guild management form state
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmDanger, setConfirmDanger] = useState(false);
  const [editingCharter, setEditingCharter] = useState(false);
  const [editMotto, setEditMotto] = useState('');
  const [editFaction, setEditFaction] = useState<OuterRimFactionId>('guild');
  const [editPublic, setEditPublic] = useState(true);

  const scrollTouchProps = useModalTouchScroll(isCssRotatedLandscape);
  const now = Date.now();

  const currentGuild = guildState.guild;
  const guildLevelInfo = currentGuild ? getGuildLevelInfo(currentGuild.xp) : null;
  const perks = useMemo(
    () => computeCombinedFactionGuildPerks(standing, guildLevelInfo?.level ?? 0),
    [standing, guildLevelInfo?.level]
  );

  const board = useMemo(
    () => generateRotatingFactionContracts(roomCode || 'LOCAL', now),
    // Refresh board per rotation minute or room change
    [roomCode, Math.floor(now / 60000)]
  );

  const invMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const item of inventory) {
      m[item.id] = (m[item.id] || 0) + item.qty;
    }
    return m;
  }, [inventory]);

  const selfMember = useMemo(() => {
    if (!currentGuild) return null;
    return (
      guildState.members.find((m) => m.memberId === selfActorId) ||
      guildState.members.find((m) => m.memberId === 'local_player') ||
      null
    );
  }, [currentGuild, guildState.members, selfActorId]);

  const isLeader = Boolean(
    currentGuild &&
      !currentGuild.isPreset &&
      (currentGuild.leaderId === selfActorId || selfMember?.role === 'leader')
  );
  const canPostAnnouncement = Boolean(
    currentGuild &&
      (isLeader || selfMember?.role === 'officer' || currentGuild.isPreset || !isCloudSignedIn)
  );

  const activeWaypoint = getActiveFactionWaypoint(activeContract);

  const filteredContracts =
    contractFilter === 'all'
      ? board.contracts
      : board.contracts.filter((c) => c.faction === contractFilter);

  const filteredRequisitions =
    reqFilter === 'all'
      ? FACTION_REQUISITIONS
      : FACTION_REQUISITIONS.filter((r) => r.faction === reqFilter);

  const handleCopyGuildId = async () => {
    if (!currentGuild) return;
    try {
      await navigator.clipboard.writeText(currentGuild.guildId);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateGuild({
      name: newName,
      tag: newTag,
      motto: newMotto,
      factionId: newFaction,
      isPublic: newPublic,
    });
  };

  const handlePostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementDraft.trim()) return;
    onPostAnnouncement(announcementDraft.trim());
    setAnnouncementDraft('');
  };

  const startEditCharter = () => {
    if (!currentGuild) return;
    setEditMotto(currentGuild.motto);
    setEditFaction(currentGuild.factionId);
    setEditPublic(currentGuild.isPublic);
    setEditingCharter(true);
  };

  const saveCharter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGuild) return;
    onUpdateGuildCharter({
      name: currentGuild.name,
      motto: editMotto,
      factionId: editFaction,
      isPublic: editPublic,
    });
    setEditingCharter(false);
  };

  return (
    <div
      className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center safe-modal-inset"
      role="dialog"
      aria-modal="true"
      aria-label="Factions and Guilds Terminal"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-[660px] max-h-full flex flex-col bg-[#160e09] border-2 border-amber-600/80 text-amber-50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Pinned Terminal Header */}
        <div className="shrink-0 bg-[#160e09] px-3 sm:px-5 pt-2.5 sm:pt-4 pb-2 border-b border-amber-800/60">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-amber-300">
                Outer Rim Factions &amp; Guilds
              </h2>
              <p className="text-[10px] sm:text-[11px] text-amber-300/85 font-hud-mono truncate">
                {currentGuild ? `[${currentGuild.tag}] ${currentGuild.name}` : 'Unaffiliated Spacer'} ·{' '}
                {perks.primaryTitle} · <span className="tabular-nums">{credits} CR</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] px-3.5 py-1 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer shrink-0"
            >
              Close
            </button>
          </div>

          {/* 4-Tab Bar */}
          <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Faction and Guild sections">
            {(
              [
                { id: 'standings', label: 'Standings' },
                { id: 'contracts', label: activeContract ? 'Contracts (1)' : 'Contracts' },
                { id: 'requisitions', label: 'Requisitions' },
                { id: 'guilds', label: currentGuild ? `Guild [${currentGuild.tag}]` : 'Guilds' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-[34px] px-1.5 py-1 text-[11px] sm:text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap truncate ${
                  tab === t.id
                    ? 'bg-amber-700 border-amber-400 text-white'
                    : 'bg-[#21150e] border-amber-800/70 text-amber-200 hover:bg-amber-950/70'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Feedback Banner */}
        {guildFeedback && (
          <div className="shrink-0 bg-[#1f160e] border-b border-amber-700/60 px-3 sm:px-5 py-1.5 text-[11px] font-hud-mono text-amber-200">
            {guildFeedback}
          </div>
        )}

        {/* Scrollable Modal Body */}
        <div className="flex-1 min-h-0 modal-scroll p-3 sm:p-5" {...scrollTouchProps}>
          {/* TAB 1: STANDINGS */}
          {tab === 'standings' && (
            <div className="space-y-3">
              {/* Active Combined Bonuses Summary */}
              <div className="bg-[#1d130d] border border-amber-700/60 p-2.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-400 font-bold">
                    Active Faction &amp; Guild Bonuses
                  </span>
                  <span className="text-[10px] font-hud-mono text-amber-300/80 tabular-nums">
                    Contracts Done: {standing.contractsCompleted}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-hud-mono tabular-nums">
                  <div className="bg-[#120b07] border border-amber-900/50 px-2 py-1">
                    <span className="text-amber-400/75">DMG </span>
                    <span className="text-amber-100 font-bold">
                      +{Math.round((perks.damageMult - 1) * 100)}%
                    </span>
                  </div>
                  <div className="bg-[#120b07] border border-amber-900/50 px-2 py-1">
                    <span className="text-amber-400/75">CR </span>
                    <span className="text-amber-100 font-bold">
                      +{Math.round((perks.creditBonusMult - 1) * 100)}%
                    </span>
                  </div>
                  <div className="bg-[#120b07] border border-amber-900/50 px-2 py-1">
                    <span className="text-amber-400/75">HP/EN </span>
                    <span className="text-amber-100 font-bold">
                      +{perks.bonusMaxHp}/+{perks.bonusMaxEnergy}
                    </span>
                  </div>
                  <div className="bg-[#120b07] border border-amber-900/50 px-2 py-1">
                    <span className="text-amber-400/75">SHOPS </span>
                    <span className="text-amber-100 font-bold">
                      {perks.shopDiscountMult <= 1
                        ? `-${Math.round((1 - perks.shopDiscountMult) * 100)}%`
                        : `+${Math.round((perks.shopDiscountMult - 1) * 100)}%`}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5 Outer Rim Factions */}
              <div className="space-y-2.5">
                {OUTER_RIM_FACTION_ORDER.map((fid) => {
                  const def = OUTER_RIM_FACTIONS[fid];
                  const snap = perks.ranks[fid];
                  const isPledged = standing.pledgedFaction === fid;
                  const allyName = def.allyId ? OUTER_RIM_FACTIONS[def.allyId].shortName : null;
                  const rivalName = def.rivalId ? OUTER_RIM_FACTIONS[def.rivalId].shortName : null;

                  const carriedTurnIns = FACTION_SALVAGE_TURNINS.filter(
                    (t) => (invMap[t.itemId] ?? 0) > 0
                  );

                  return (
                    <div
                      key={fid}
                      className={`bg-[#1e140e] border p-3 ${
                        isPledged ? def.borderCss : 'border-amber-800/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-hud-mono font-bold text-[#140d07] shrink-0"
                              style={{ backgroundColor: def.accentHex }}
                            >
                              {def.sigil}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-amber-100 truncate">
                              {def.name}
                            </span>
                            {isPledged && (
                              <span className="text-[10px] font-hud-mono font-bold text-amber-300 uppercase">
                                · Pledged (+25% Rep)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-hud-mono text-amber-300/75 mt-0.5">
                            HQ: {def.hqLabel}
                            {allyName ? ` · Ally: ${allyName}` : ''}
                            {rivalName ? ` · Rival: ${rivalName}` : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onPledgeFaction(isPledged ? null : fid)}
                          className={`min-h-[30px] px-2.5 py-1 text-[11px] font-bold border cursor-pointer shrink-0 ${
                            isPledged
                              ? 'bg-amber-700 border-amber-400 text-white'
                              : 'bg-[#2a1c13] hover:bg-amber-900/60 border-amber-700/70 text-amber-100'
                          }`}
                        >
                          {isPledged ? 'Unpledge' : 'Pledge (+25% Rep)'}
                        </button>
                      </div>

                      <p className="text-[11px] text-amber-100/75 mt-1.5 leading-snug">
                        {def.description}
                      </p>

                      {/* Standing Bar */}
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-[11px] font-hud-mono mb-1">
                          <span>
                            <strong className={snap.tier.colorCss}>{snap.tier.label}</strong>
                            <span className="text-amber-300/80"> · {snap.title}</span>
                          </span>
                          <span className="text-amber-200 tabular-nums">
                            {snap.rep}
                            {snap.nextThreshold !== null ? ` / ${snap.nextThreshold}` : ' MAX'}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-[#0e0805] border border-amber-900/60 overflow-hidden">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${snap.progressPct}%`,
                              backgroundColor: def.accentHex,
                            }}
                          />
                        </div>
                        <div className="text-[10px] font-hud-mono text-amber-300/90 mt-1">
                          Active Perk: {snap.perkSummary}
                        </div>
                      </div>

                      {/* Salvage Turn-Ins if carrying salvage */}
                      {carriedTurnIns.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-amber-900/50 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-hud-mono text-amber-400/85 uppercase mr-1">
                            Deliver Salvage:
                          </span>
                          {carriedTurnIns.map((turnIn) => {
                            const qty = invMap[turnIn.itemId] ?? 0;
                            const isPref = turnIn.preferredFactions.includes(fid);
                            const repBonus = Math.round(turnIn.repGain * (isPref ? 1.25 : 1));
                            return (
                              <button
                                key={turnIn.itemId}
                                type="button"
                                onClick={() => onTurnInSalvage(fid, turnIn.itemId)}
                                className="px-2 py-1 bg-[#281b12] hover:bg-amber-800/70 border border-amber-600/60 text-[10px] font-hud-mono text-amber-100 cursor-pointer"
                              >
                                {turnIn.label} (x{qty}) → +{repBonus} Rep · +{turnIn.creditPayout} CR
                                {isPref ? ' ★' : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: ROTATING CONTRACTS */}
          {tab === 'contracts' && (
            <div className="space-y-3">
              {/* Active Contract Tracker */}
              {activeContract ? (
                <div className="bg-[#23160d] border-2 border-amber-500/80 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-hud-mono uppercase tracking-wider text-amber-300">
                        Active Contract · {OUTER_RIM_FACTIONS[activeContract.faction].shortName} ·{' '}
                        {activeContract.kind.toUpperCase()}
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">{activeContract.title}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-hud-mono text-cyan-300 tabular-nums">
                        {formatTimerShort(activeContract.expiresAt - now)} left
                      </span>
                      <button
                        type="button"
                        onClick={onAbandonContract}
                        className="px-2.5 py-1 bg-red-950/80 hover:bg-red-900 border border-red-600/70 text-[11px] font-bold text-red-100 cursor-pointer"
                      >
                        Abandon
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-amber-100/85 mt-1">{activeContract.briefing}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-hud-mono">
                    <span className="text-emerald-300 tabular-nums">
                      Progress: {activeContract.progress} / {activeContract.requiredCount}
                    </span>
                    <span className="text-amber-300 tabular-nums">
                      Reward: {activeContract.rewardCredits} CR · +{activeContract.rewardRep} Rep · +
                      {activeContract.rewardGuildXp} Guild XP
                    </span>
                  </div>
                  {activeWaypoint && (
                    <div className="mt-2 bg-[#140d08] border border-cyan-700/60 px-2.5 py-1.5 text-[11px] font-hud-mono text-cyan-200">
                      Next Checkpoint: <strong>{activeWaypoint.label}</strong> in{' '}
                      {zoneNames[activeWaypoint.zone] ?? activeWaypoint.zone} — approach beacon &amp;
                      press USE [E].
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-[#1b120c] border border-amber-800/60 px-3 py-2 text-xs text-amber-200/85">
                  No active faction contract. Accept one below to earn Credits, Faction Reputation,
                  and Guild XP.
                </div>
              )}

              {/* Filter & Rotation Timer */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setContractFilter('all')}
                    className={`px-2 py-1 text-[10px] font-hud-mono border cursor-pointer ${
                      contractFilter === 'all'
                        ? 'bg-amber-700 border-amber-400 text-white'
                        : 'bg-[#21150e] border-amber-800/60 text-amber-200'
                    }`}
                  >
                    All ({board.contracts.length})
                  </button>
                  {OUTER_RIM_FACTION_ORDER.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setContractFilter(fid)}
                      className={`px-2 py-1 text-[10px] font-hud-mono border cursor-pointer ${
                        contractFilter === fid
                          ? 'bg-amber-700 border-amber-400 text-white'
                          : 'bg-[#21150e] border-amber-800/60 text-amber-200'
                      }`}
                    >
                      {OUTER_RIM_FACTIONS[fid].sigil}
                    </button>
                  ))}
                </div>
                <span className="text-[10px] font-hud-mono text-amber-400/80 tabular-nums">
                  Board rotates in {formatTimerShort(board.rotationEndsAt - now)}
                </span>
              </div>

              {/* Contract Listings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredContracts.map((c) => {
                  const fac = OUTER_RIM_FACTIONS[c.faction];
                  const isCurrent = activeContract?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      className="bg-[#1e140e] border border-amber-800/60 p-2.5 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-hud-mono">
                          <span className={`font-bold ${fac.accentTextCss}`}>
                            {fac.shortName} · {c.kind.toUpperCase()}
                          </span>
                          <span className="text-amber-300/75">
                            {zoneNames[c.targetZone] ?? c.targetZone}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-amber-100 mt-0.5">{c.title}</div>
                        <p className="text-[11px] text-amber-100/75 mt-1 leading-snug">
                          {c.briefing}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-amber-900/50 flex items-center justify-between gap-2">
                        <div className="text-[10px] font-hud-mono text-amber-300 tabular-nums">
                          {c.rewardCredits} CR · +{c.rewardRep} Rep · +{c.rewardGuildXp} GXP
                        </div>
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => onAcceptContract(c)}
                          className="min-h-[30px] px-2.5 py-1 bg-amber-700 hover:bg-amber-600 disabled:opacity-45 text-[11px] font-bold text-white cursor-pointer shrink-0"
                        >
                          {isCurrent ? 'Active' : activeContract ? 'Replace' : 'Accept'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: QUARTERMASTER REQUISITIONS */}
          {tab === 'requisitions' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1b120c] border border-amber-800/60 px-3 py-2">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setReqFilter('all')}
                    className={`px-2 py-1 text-[10px] font-hud-mono border cursor-pointer ${
                      reqFilter === 'all'
                        ? 'bg-amber-700 border-amber-400 text-white'
                        : 'bg-[#21150e] border-amber-800/60 text-amber-200'
                    }`}
                  >
                    All Gear
                  </button>
                  {OUTER_RIM_FACTION_ORDER.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setReqFilter(fid)}
                      className={`px-2 py-1 text-[10px] font-hud-mono border cursor-pointer ${
                        reqFilter === fid
                          ? 'bg-amber-700 border-amber-400 text-white'
                          : 'bg-[#21150e] border-amber-800/60 text-amber-200'
                      }`}
                    >
                      {OUTER_RIM_FACTIONS[fid].sigil}
                    </button>
                  ))}
                </div>
                <span className="text-[10px] font-hud-mono text-amber-300/85 tabular-nums">
                  Your Balance: {credits} CR
                  {perks.shopDiscountMult < 1
                    ? ` · ${Math.round((1 - perks.shopDiscountMult) * 100)}% Clan/Guild Off`
                    : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredRequisitions.map((req) => {
                  const fac = OUTER_RIM_FACTIONS[req.faction];
                  const snap = perks.ranks[req.faction];
                  const reqRankDef = fac.ranks.find((r) => r.rank === req.minRank);
                  const ownedUnique = req.isUniqueGear && (invMap[req.itemId] ?? 0) > 0;
                  const finalPrice = Math.max(
                    10,
                    Math.round((req.creditCost * perks.shopDiscountMult) / 5) * 5
                  );
                  const rankOk = snap.rank >= req.minRank;
                  const canBuy = rankOk && !ownedUnique && credits >= finalPrice;

                  return (
                    <div
                      key={req.id}
                      className="bg-[#1e140e] border border-amber-800/60 p-2.5 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-hud-mono">
                          <span className={`font-bold ${fac.accentTextCss}`}>{fac.shortName}</span>
                          <span className={rankOk ? 'text-emerald-300' : 'text-red-300'}>
                            Requires {reqRankDef?.title ?? `Rank ${req.minRank}`}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-amber-100 mt-0.5">{req.name}</div>
                        <p className="text-[11px] text-amber-100/75 mt-1 leading-snug">
                          {req.description}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-amber-900/50 flex items-center justify-between gap-2">
                        <div className="text-xs font-hud-mono font-bold text-amber-300 tabular-nums">
                          {finalPrice} CR
                          {finalPrice < req.creditCost && (
                            <span className="ml-1.5 text-[10px] line-through text-amber-500/70">
                              {req.creditCost}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={() => onBuyRequisition(req.id)}
                          className="min-h-[30px] px-2.5 py-1 bg-amber-700 hover:bg-amber-600 disabled:opacity-40 text-[11px] font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                        >
                          {ownedUnique
                            ? 'Owned'
                            : !rankOk
                            ? 'Locked'
                            : credits < finalPrice
                            ? 'Need CR'
                            : 'Requisition'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: PLAYER GUILDS */}
          {tab === 'guilds' && (
            <div className="space-y-3">
              {!currentGuild ? (
                <>
                  {/* Found New Guild Form */}
                  <form
                    onSubmit={handleCreateSubmit}
                    className="bg-[#1e140e] border border-amber-700/70 p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-amber-200 uppercase tracking-wider">
                          Found a New Guild
                        </div>
                        <div className="text-[10px] font-hud-mono text-amber-300/80">
                          {isCloudSignedIn
                            ? 'Cloud Guild (Firestore) — shared roster, treasury & bulletin across players'
                            : 'Local Charter Mode — sign in via Datapad for shared Cloud Guilds'}
                        </div>
                      </div>
                      <span className="text-xs font-hud-mono font-bold text-amber-300 tabular-nums">
                        Charter Fee: {GUILD_CREATE_COST_CR} CR
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="guild-name-input"
                          className="block text-[10px] font-hud-mono text-amber-300/90 mb-0.5"
                        >
                          Guild Name (3–{GUILD_NAME_MAX} chars)
                        </label>
                        <input
                          id="guild-name-input"
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value.slice(0, GUILD_NAME_MAX))}
                          placeholder="e.g. Sandcrawler Cartel"
                          className="w-full bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="guild-tag-input"
                          className="block text-[10px] font-hud-mono text-amber-300/90 mb-0.5"
                        >
                          Tag (2–{GUILD_TAG_MAX})
                        </label>
                        <input
                          id="guild-tag-input"
                          type="text"
                          value={newTag}
                          onChange={(e) => setNewTag(sanitizeGuildTag(e.target.value))}
                          placeholder="RIM"
                          maxLength={GUILD_TAG_MAX}
                          className="w-full bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs font-hud-mono uppercase tracking-wider text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="guild-faction-select"
                          className="block text-[10px] font-hud-mono text-amber-300/90 mb-0.5"
                        >
                          Aligned Outer Rim Faction
                        </label>
                        <select
                          id="guild-faction-select"
                          value={newFaction}
                          onChange={(e) => setNewFaction(e.target.value as OuterRimFactionId)}
                          className="w-full bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs text-amber-100 focus:outline-none focus:border-amber-400"
                        >
                          {OUTER_RIM_FACTION_ORDER.map((fid) => (
                            <option key={fid} value={fid}>
                              {OUTER_RIM_FACTIONS[fid].name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="guild-motto-input"
                          className="block text-[10px] font-hud-mono text-amber-300/90 mb-0.5"
                        >
                          Charter Motto
                        </label>
                        <input
                          id="guild-motto-input"
                          type="text"
                          value={newMotto}
                          onChange={(e) => setNewMotto(e.target.value.slice(0, GUILD_MOTTO_MAX))}
                          placeholder="Optional guild motto..."
                          className="w-full bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs text-amber-100 placeholder:text-amber-500/50 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPublic}
                          onChange={(e) => setNewPublic(e.target.checked)}
                          className="accent-amber-500"
                        />
                        <span>Open Public Recruitment</span>
                      </label>
                      <button
                        type="submit"
                        disabled={
                          guildBusy ||
                          credits < GUILD_CREATE_COST_CR ||
                          newName.trim().length < 3 ||
                          newTag.trim().length < 2
                        }
                        className="min-h-[34px] px-3.5 py-1 bg-amber-700 hover:bg-amber-600 disabled:opacity-45 text-xs font-bold text-white cursor-pointer"
                      >
                        {guildBusy ? 'Registering...' : `Found Guild (${GUILD_CREATE_COST_CR} CR)`}
                      </button>
                    </div>
                  </form>

                  {/* Join Cloud Guild by ID */}
                  {isCloudSignedIn && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!joinCodeInput.trim()) return;
                        onJoinGuild(joinCodeInput.trim());
                        setJoinCodeInput('');
                      }}
                      className="bg-[#1b120c] border border-cyan-800/60 p-2.5 flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.slice(0, 64))}
                        placeholder="Enter Cloud Guild ID (e.g. gld_rim_x8k2ab)"
                        className="flex-1 min-w-[180px] bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs font-hud-mono text-amber-100 placeholder:text-amber-500/50"
                      />
                      <button
                        type="submit"
                        disabled={guildBusy || joinCodeInput.trim().length < 3}
                        className="min-h-[32px] px-3 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-45 text-xs font-bold text-white cursor-pointer"
                      >
                        Join by ID
                      </button>
                    </form>
                  )}

                  {/* Directory */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-hud-mono uppercase tracking-wider text-amber-400 font-bold">
                        Guild Directory ({publicCloudGuilds.length + PRESET_OUTER_RIM_GUILDS.length})
                      </span>
                      <button
                        type="button"
                        disabled={guildBusy}
                        onClick={onRefreshDirectory}
                        className="px-2.5 py-1 bg-[#241710] hover:bg-amber-900/60 border border-amber-700/70 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                      >
                        {guildBusy ? 'Refreshing...' : 'Refresh Directory'}
                      </button>
                    </div>

                    {publicCloudGuilds.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-[10px] font-hud-mono uppercase text-cyan-300">
                          Player-Founded Cloud Guilds
                        </div>
                        {publicCloudGuilds.map((g) => {
                          const fac = OUTER_RIM_FACTIONS[g.factionId];
                          return (
                            <div
                              key={g.guildId}
                              className="bg-[#1b1410] border border-cyan-800/60 p-2.5 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-amber-100">
                                  <span className="font-hud-mono text-cyan-300">[{g.tag}]</span>{' '}
                                  {g.name}
                                </div>
                                <div className="text-[10px] font-hud-mono text-amber-300/80">
                                  {fac.shortName} · Lv {g.level} · {g.memberCount} Members ·
                                  Treasury {g.treasuryCredits} CR
                                </div>
                                {g.motto && (
                                  <div className="text-[11px] text-amber-100/70 mt-0.5 truncate">
                                    {g.motto}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={guildBusy || !isCloudSignedIn}
                                onClick={() => onJoinGuild(g)}
                                className="min-h-[32px] px-3 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-45 text-xs font-bold text-white cursor-pointer shrink-0"
                              >
                                {isCloudSignedIn ? 'Join Cloud' : 'Sign In'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="text-[10px] font-hud-mono uppercase text-amber-400/90">
                        Outer Rim Charter Guilds (Instant Join)
                      </div>
                      {PRESET_OUTER_RIM_GUILDS.map((g) => {
                        const fac = OUTER_RIM_FACTIONS[g.factionId];
                        return (
                          <div
                            key={g.guildId}
                            className="bg-[#1e140e] border border-amber-800/60 p-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-amber-100">
                                <span className={`font-hud-mono ${fac.accentTextCss}`}>
                                  [{g.tag}]
                                </span>{' '}
                                {g.name}
                              </div>
                              <div className="text-[10px] font-hud-mono text-amber-300/80">
                                {fac.shortName} · Lv {g.level} · {g.memberCount} Members · Treasury{' '}
                                {g.treasuryCredits} CR
                              </div>
                              <div className="text-[11px] text-amber-100/70 mt-0.5">{g.motto}</div>
                            </div>
                            <button
                              type="button"
                              disabled={guildBusy}
                              onClick={() => onJoinGuild(g)}
                              className="min-h-[32px] px-3 bg-amber-700 hover:bg-amber-600 disabled:opacity-45 text-xs font-bold text-white cursor-pointer shrink-0"
                            >
                              Join Charter
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                /* ACTIVE GUILD HALL VIEW */
                <div className="space-y-3">
                  {/* Guild Banner */}
                  <div className="bg-[#21150e] border-2 border-amber-600/80 p-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 bg-amber-600 text-[#140d07] font-hud-mono text-xs font-bold">
                            [{currentGuild.tag}]
                          </span>
                          <span className="text-sm sm:text-base font-bold text-white truncate">
                            {currentGuild.name}
                          </span>
                        </div>
                        <div className="text-[10px] font-hud-mono text-amber-300/85 mt-0.5">
                          Aligned: {OUTER_RIM_FACTIONS[currentGuild.factionId].name} ·{' '}
                          {currentGuild.isPreset
                            ? 'Outer Rim Charter'
                            : isCloudSignedIn
                            ? 'Cloud Guild'
                            : 'Local Charter'}{' '}
                          · {currentGuild.isPublic ? 'Open' : 'Invite-Only'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!currentGuild.isPreset && (
                          <button
                            type="button"
                            onClick={() => void handleCopyGuildId()}
                            className="px-2 py-1 bg-[#2b1d14] hover:bg-amber-900/60 border border-amber-700/70 text-[10px] font-hud-mono text-amber-100 cursor-pointer"
                          >
                            {copiedCode ? 'Copied ID' : `ID: ${currentGuild.guildId}`}
                          </button>
                        )}
                        {isLeader && (
                          <button
                            type="button"
                            onClick={startEditCharter}
                            className="px-2 py-1 bg-[#2b1d14] hover:bg-amber-900/60 border border-amber-700/70 text-[10px] font-hud-mono text-amber-200 cursor-pointer"
                          >
                            Edit Charter
                          </button>
                        )}
                      </div>
                    </div>

                    {currentGuild.motto && (
                      <p className="text-xs italic text-amber-100/85">&ldquo;{currentGuild.motto}&rdquo;</p>
                    )}

                    {/* Level & Treasury Bar */}
                    {guildLevelInfo && (
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-hud-mono mb-1 tabular-nums">
                          <span className="text-amber-200 font-bold">
                            Guild Level {guildLevelInfo.level}
                          </span>
                          <span className="text-amber-300">
                            XP {guildLevelInfo.xp}
                            {guildLevelInfo.nextLevelXp !== null
                              ? ` / ${guildLevelInfo.nextLevelXp}`
                              : ' MAX'}{' '}
                            · Treasury {currentGuild.treasuryCredits} CR
                          </span>
                        </div>
                        <div className="h-2 w-full bg-[#0e0805] border border-amber-900/60 overflow-hidden">
                          <div
                            className="h-full bg-amber-500 transition-all"
                            style={{ width: `${guildLevelInfo.progressPct}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-hud-mono text-emerald-300/90">
                          <span>Active: {guildLevelInfo.unlockedPerks[guildLevelInfo.unlockedPerks.length - 1]}</span>
                          {guildLevelInfo.nextPerkPreview && (
                            <span className="text-amber-400/80">Next: {guildLevelInfo.nextPerkPreview}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Leader Charter Editor */}
                  {editingCharter && isLeader && (
                    <form
                      onSubmit={saveCharter}
                      className="bg-[#1b120c] border border-amber-600/70 p-3 space-y-2"
                    >
                      <div className="text-[11px] font-hud-mono uppercase text-amber-300 font-bold">
                        Update Guild Charter
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editMotto}
                          onChange={(e) => setEditMotto(e.target.value.slice(0, GUILD_MOTTO_MAX))}
                          placeholder="Guild motto"
                          className="bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs text-amber-100"
                        />
                        <select
                          value={editFaction}
                          onChange={(e) => setEditFaction(e.target.value as OuterRimFactionId)}
                          className="bg-[#100a06] border border-amber-700/70 px-2 py-1.5 text-xs text-amber-100"
                        >
                          {OUTER_RIM_FACTION_ORDER.map((fid) => (
                            <option key={fid} value={fid}>
                              {OUTER_RIM_FACTIONS[fid].name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editPublic}
                            onChange={(e) => setEditPublic(e.target.checked)}
                            className="accent-amber-500"
                          />
                          <span>Public Directory Listing</span>
                        </label>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingCharter(false)}
                            className="px-2.5 py-1 bg-[#2a1c13] border border-amber-700/60 text-xs text-amber-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={guildBusy}
                            className="px-3 py-1 bg-amber-700 hover:bg-amber-600 text-xs font-bold text-white cursor-pointer"
                          >
                            Save Charter
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Treasury Donations */}
                  <div className="bg-[#1d130d] border border-amber-800/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div>
                        <div className="text-[11px] font-hud-mono uppercase text-amber-400 font-bold">
                          Guild Treasury Contributions
                        </div>
                        <div className="text-[10px] text-amber-200/75">
                          Donations level up your Guild Perks and earn aligned{' '}
                          {OUTER_RIM_FACTIONS[currentGuild.factionId].shortName} Reputation.
                        </div>
                      </div>
                      <span className="text-xs font-hud-mono text-amber-300 tabular-nums">
                        Carried: {credits} CR
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[50, 150, 500].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={guildBusy || credits < amt}
                          onClick={() => onDonateGuild(amt)}
                          className="min-h-[34px] px-3 bg-[#281b12] hover:bg-amber-800/70 disabled:opacity-40 border border-amber-600/70 text-xs font-hud-mono font-bold text-amber-100 cursor-pointer"
                        >
                          Donate {amt} CR (+{Math.round(amt * 0.8)} GXP · +{Math.round(amt * 0.35)}{' '}
                          Rep)
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Roster & Bulletin Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Roster */}
                    <div className="bg-[#1b120c] border border-amber-800/60 p-2.5 space-y-2">
                      <div className="text-[11px] font-hud-mono uppercase text-amber-400 font-bold">
                        Roster ({guildState.members.length} / {currentGuild.memberCount})
                      </div>
                      <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                        {guildState.members.map((m) => {
                          const cls = getClassDef(m.classId as ClassId);
                          const isSelf = m.memberId === selfActorId || m.memberId === 'local_player';
                          return (
                            <div
                              key={m.memberId}
                              className="bg-[#120b07] border border-amber-900/50 px-2 py-1.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-amber-100 truncate">
                                  {m.callsign}
                                  {isSelf ? ' (You)' : ''}
                                </div>
                                <div className="text-[10px] font-hud-mono text-amber-300/75">
                                  {m.role.toUpperCase()} · {cls.shortName} · {m.contributionXp} XP
                                </div>
                              </div>
                              {isLeader && !isSelf && m.role !== 'leader' && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={guildBusy}
                                    onClick={() =>
                                      onSetMemberRole(
                                        m.memberId,
                                        m.role === 'officer' ? 'member' : 'officer'
                                      )
                                    }
                                    className="px-1.5 py-0.5 bg-[#2a1c13] hover:bg-amber-800 border border-amber-700/60 text-[10px] font-hud-mono text-amber-100 cursor-pointer"
                                  >
                                    {m.role === 'officer' ? 'Demote' : 'Officer'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={guildBusy}
                                    onClick={() => onKickMember(m.memberId)}
                                    className="px-1.5 py-0.5 bg-red-950 hover:bg-red-900 border border-red-700/70 text-[10px] font-hud-mono text-red-200 cursor-pointer"
                                  >
                                    Kick
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bulletin & Activity Log */}
                    <div className="bg-[#1b120c] border border-amber-800/60 p-2.5 flex flex-col gap-2">
                      <div className="text-[11px] font-hud-mono uppercase text-amber-400 font-bold">
                        Guild Bulletin &amp; Log
                      </div>
                      {canPostAnnouncement && (
                        <form onSubmit={handlePostSubmit} className="flex gap-1.5">
                          <input
                            type="text"
                            value={announcementDraft}
                            onChange={(e) => setAnnouncementDraft(e.target.value.slice(0, 140))}
                            placeholder="Post guild dispatch..."
                            className="flex-1 min-w-0 bg-[#100a06] border border-amber-700/70 px-2 py-1 text-xs text-amber-100 placeholder:text-amber-500/50"
                          />
                          <button
                            type="submit"
                            disabled={guildBusy || !announcementDraft.trim()}
                            className="px-2.5 py-1 bg-amber-700 hover:bg-amber-600 disabled:opacity-45 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Post
                          </button>
                        </form>
                      )}
                      <div className="space-y-1.5 max-h-[175px] overflow-y-auto pr-1">
                        {guildState.logs.length === 0 ? (
                          <div className="text-[11px] text-amber-300/60 italic">
                            No dispatches posted yet.
                          </div>
                        ) : (
                          guildState.logs.map((entry) => (
                            <div
                              key={entry.id}
                              className="bg-[#120b07] border border-amber-900/40 px-2 py-1 text-[11px]"
                            >
                              <div className="text-[10px] font-hud-mono text-amber-400/85">
                                {entry.authorName} · {entry.kind.toUpperCase()}
                              </div>
                              <div className="text-amber-100/90 leading-snug">{entry.message}</div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Leave / Disband Footer */}
                  <div className="border-t border-amber-800/60 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-hud-mono text-amber-400/75">
                      {isLeader
                        ? 'As Guild Leader, disbanding closes this charter.'
                        : 'You may leave this guild at any time to join or found another.'}
                    </span>
                    {!confirmDanger ? (
                      <button
                        type="button"
                        disabled={guildBusy}
                        onClick={() => setConfirmDanger(true)}
                        className="px-3 py-1 bg-red-950/80 hover:bg-red-900 border border-red-700/70 text-xs font-bold text-red-200 cursor-pointer"
                      >
                        {isLeader ? 'Disband Guild' : 'Leave Guild'}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDanger(false)}
                          className="px-2.5 py-1 bg-[#2a1c13] border border-amber-700/60 text-xs text-amber-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={guildBusy}
                          onClick={() => {
                            setConfirmDanger(false);
                            if (isLeader) onDisbandGuild();
                            else onLeaveGuild();
                          }}
                          className="px-3 py-1 bg-red-700 hover:bg-red-600 text-xs font-bold text-white cursor-pointer"
                        >
                          Confirm {isLeader ? 'Disband' : 'Leave'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
