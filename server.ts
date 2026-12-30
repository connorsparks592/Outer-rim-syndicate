import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import { unzipSync } from 'fflate';
import { WebSocketServer, WebSocket } from 'ws';
import {
  RoomRegistry,
  SERVER_HOST_ID,
  dispatchSabaccBundle,
  routeHostClientMessage,
  type ClientMessage,
  type ServerMessage,
} from './src/game/multiplayerProtocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Allow CORS on API endpoints so shared previews & iframes never fail preflight
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Model-Meta, X-Texture-Meta');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const registry = new RoomRegistry();
  const socketsByPlayer = new Map<string, WebSocket>();
  const httpClients = new Map<string, { queue: ServerMessage[]; lastPollAt: number }>();

  const deliverToPlayer = (playerId: string, msg: ServerMessage) => {
    const ws = socketsByPlayer.get(playerId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return;
    }
    const hc = httpClients.get(playerId);
    if (hc) {
      // Replace older queued race:sync so HTTP polling clients always receive only the freshest race frame
      if (msg.type === 'race:sync') {
        const idx = hc.queue.findIndex((queued) => queued.type === 'race:sync');
        if (idx !== -1) {
          hc.queue[idx] = msg;
          return;
        }
      }
      if (hc.queue.length >= 100) hc.queue.shift();
      hc.queue.push(msg);
    }
  };

  const broadcastToRoom = (roomCode: string, msg: ServerMessage, excludePlayerId?: string) => {
    const players = registry.getRoomPlayers(roomCode);
    for (const p of players) {
      if (excludePlayerId && p.id === excludePlayerId) continue;
      deliverToPlayer(p.id, msg);
    }
  };

  const handleDisconnect = (playerId: string) => {
    socketsByPlayer.delete(playerId);
    httpClients.delete(playerId);
    const left = registry.leaveRoom(playerId);
    if (left) {
      if (left.sabaccUpdate) {
        dispatchSabaccBundle(left.sabaccUpdate, deliverToPlayer, broadcastToRoom);
      }
      if (left.tradeClosed) {
        for (const nid of left.tradeClosed.notifyIds) {
          if (nid !== playerId) {
            deliverToPlayer(nid, {
              type: 'trade:closed',
              tradeId: left.tradeClosed.tradeId,
              reason: left.tradeClosed.reason,
            });
          }
        }
      }
      left.partyUpdates?.updatedPlayers.forEach((p) => {
        broadcastToRoom(left.roomCode, { type: 'player:updated', roomCode: left.roomCode, player: p });
      });
      broadcastToRoom(left.roomCode, {
        type: 'player:left',
        roomCode: left.roomCode,
        playerId,
        hostId: left.hostId,
      });
    }
  };

  const handleClientMessage = (playerId: string, msg: ClientMessage) => {
    if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
    routeHostClientMessage(registry, playerId, msg, deliverToPlayer, broadcastToRoom);
  };

  // Authoritative Server Host loop: drives Tatooine clock, Mos Espa podraces & bet settlements independently of any browser
  let lastRaceTickAt = Date.now();
  const raceTickTimer = setInterval(() => {
    const nowTick = Date.now();
    const dtSec = Math.max(0.01, Math.min(0.25, (nowTick - lastRaceTickAt) / 1000));
    lastRaceTickAt = nowTick;
    const roomUpdates = registry.stepRooms(dtSec);
    for (const upd of roomUpdates) {
      broadcastToRoom(upd.roomCode, {
        type: 'race:sync',
        roomCode: upd.roomCode,
        snapshot: upd.snapshot,
      });
      if (upd.droidPitSnapshot) {
        broadcastToRoom(upd.roomCode, {
          type: 'droidPit:sync',
          roomCode: upd.roomCode,
          snapshot: upd.droidPitSnapshot,
        });
      }
      for (const settlement of upd.settlements) {
        deliverToPlayer(settlement.playerId, {
          type: 'race:betSettled',
          settlement,
        });
      }
      for (const settlement of (upd.droidPitSettlements ?? [])) {
        deliverToPlayer(settlement.playerId, {
          type: 'droidPit:betSettled',
          settlement,
        });
      }
      for (const bundle of upd.sabaccUpdates) {
        dispatchSabaccBundle(bundle, deliverToPlayer, broadcastToRoom);
      }
      if (upd.combatUpdate) {
        broadcastToRoom(upd.roomCode, {
          type: 'combat:sync',
          roomCode: upd.roomCode,
          snapshot: upd.combatUpdate.snapshot,
        });
        for (const shot of upd.combatUpdate.shots) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:enemyShot',
            roomCode: upd.roomCode,
            shot,
          });
        }
        for (const burst of upd.combatUpdate.aoeBursts) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:aoeBurst',
            roomCode: upd.roomCode,
            burst,
          });
        }
        if (upd.combatUpdate.respawnedBoss) {
          broadcastToRoom(upd.roomCode, {
            type: 'combat:bossRespawned',
            roomCode: upd.roomCode,
          });
        }
      }
    }
  }, 100);
  raceTickTimer.unref?.();

  // Prune stale HTTP-polling players & expired empty rooms
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    const cutoff = now - 16000;
    httpClients.forEach((hc, pid) => {
      if (hc.lastPollAt < cutoff) {
        handleDisconnect(pid);
      }
    });
    registry.pruneExpiredRooms(now);
  }, 5000);
  pruneTimer.unref?.();

  // Health & room lookup endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverHosted: true, hostId: SERVER_HOST_ID, rooms: registry.getRoomCount() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    res.json(registry.getRoomInfo(String(req.params.code || '')));
  });

  // HTTP Polling Fallback Multiplayer Endpoints (resilient when WS upgrades fail on proxies)
  app.post('/api/mp/join', (req, res) => {
    const body = req.body ?? {};
    const existingId = typeof body.playerId === 'string' && body.playerId.length >= 6 && body.playerId.length <= 24
      ? body.playerId
      : crypto.randomUUID().slice(0, 12);
    if (!httpClients.has(existingId)) {
      httpClients.set(existingId, { queue: [], lastPollAt: Date.now() });
    } else {
      const hc = httpClients.get(existingId)!;
      hc.lastPollAt = Date.now();
    }
    handleClientMessage(existingId, {
      type: 'room:join',
      roomCode: String(body.roomCode || ''),
      player: body.player,
    });
    const hc = httpClients.get(existingId);
    const events = hc ? hc.queue.splice(0, hc.queue.length) : [];
    res.json({ ok: true, playerId: existingId, events });
  });

  app.post('/api/mp/send', (req, res) => {
    const body = req.body ?? {};
    const pid = typeof body.playerId === 'string' ? body.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    if (body.msg && typeof body.msg === 'object') {
      handleClientMessage(pid, body.msg as ClientMessage);
    }
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.get('/api/mp/poll', (req, res) => {
    const pid = typeof req.query.playerId === 'string' ? req.query.playerId : '';
    const hc = httpClients.get(pid);
    if (!pid || !hc) {
      res.status(404).json({ ok: false, message: 'HTTP multiplayer session expired.' });
      return;
    }
    hc.lastPollAt = Date.now();
    const events = hc.queue.splice(0, hc.queue.length);
    res.json({ ok: true, events });
  });

  app.post('/api/mp/leave', (req, res) => {
    const pid = typeof req.body?.playerId === 'string' ? req.body.playerId : '';
    if (pid) handleDisconnect(pid);
    res.json({ ok: true });
  });

  // ==========================================================================
  // PERMANENT PROJECT GLB & FBX MODEL STORAGE (public/models/* + manifest.json)
  // ==========================================================================
  const modelsDir = path.resolve(__dirname, 'public', 'models');
  const distModelsDir = path.resolve(__dirname, 'dist', 'models');
  const manifestPath = path.join(modelsDir, 'manifest.json');
  const ensureModelsDir = () => {
    if (!fs.existsSync(modelsDir)) fs.mkdirSync(modelsDir, { recursive: true });
  };
  const modelsTexDir = path.join(modelsDir, 'textures');
  const distModelsTexDir = path.join(distModelsDir, 'textures');
  const syncDistModels = (onlyFilename?: string) => {
    const distRoot = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distRoot) || !fs.existsSync(modelsDir)) return;
    try {
      if (!fs.existsSync(distModelsDir)) fs.mkdirSync(distModelsDir, { recursive: true });
      const distManifest = path.join(distModelsDir, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        fs.copyFileSync(manifestPath, distManifest);
      }
      if (onlyFilename) {
        const srcFile = path.join(modelsDir, onlyFilename);
        const dstFile = path.join(distModelsDir, onlyFilename);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, dstFile);
        }
      } else {
        for (const f of fs.readdirSync(modelsDir)) {
          if (f.startsWith('.tmp_upload_')) continue;
          const srcFile = path.join(modelsDir, f);
          const dstFile = path.join(distModelsDir, f);
          const srcStat = fs.statSync(srcFile);
          if (!srcStat.isFile()) continue;
          if (!fs.existsSync(dstFile) || fs.statSync(dstFile).size !== srcStat.size) {
            fs.copyFileSync(srcFile, dstFile);
          }
        }
      }
      if (fs.existsSync(modelsTexDir)) {
        if (!fs.existsSync(distModelsTexDir)) fs.mkdirSync(distModelsTexDir, { recursive: true });
        for (const sub of fs.readdirSync(modelsTexDir)) {
          const srcSub = path.join(modelsTexDir, sub);
          const dstSub = path.join(distModelsTexDir, sub);
          if (!fs.statSync(srcSub).isDirectory()) continue;
          if (!fs.existsSync(dstSub)) fs.mkdirSync(dstSub, { recursive: true });
          for (const tf of fs.readdirSync(srcSub)) {
            const srcT = path.join(srcSub, tf);
            const dstT = path.join(dstSub, tf);
            const tStat = fs.statSync(srcT);
            if (!tStat.isFile()) continue;
            if (!fs.existsSync(dstT) || fs.statSync(dstT).size !== tStat.size) {
              fs.copyFileSync(srcT, dstT);
            }
          }
        }
      }
    } catch {
      // non-fatal mirror warning ignored
    }
  };
  const isModelExt = (name: string): boolean => !name.startsWith('.tmp_upload_') && /\.(glb|fbx|usdz)$/i.test(name);
  const safeModelFilename = (raw: string, fallbackExt: '.glb' | '.fbx' | '.usdz' = '.glb'): string => {
    const cleanRaw = path.basename(raw || `model${fallbackExt}`);
    const ext = /\.fbx$/i.test(cleanRaw)
      ? '.fbx'
      : /\.usdz$/i.test(cleanRaw)
      ? '.usdz'
      : /\.glb$/i.test(cleanRaw)
      ? '.glb'
      : fallbackExt;
    const base = cleanRaw.replace(/\.(glb|fbx|usdz)$/i, '');
    const slug = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'model';
    return `${slug}${ext}`;
  };
  const resolveSafeModelFile = (filename: string): string | null => {
    const clean = path.basename(filename);
    if (!isModelExt(clean)) return null;
    const resolved = path.resolve(modelsDir, clean);
    if (!resolved.startsWith(modelsDir + path.sep)) return null;
    return resolved;
  };
  interface DiskManifest {
    assets: Array<{
      id: string;
      name: string;
      category: 'character' | 'prop' | 'building' | 'animation';
      format?: 'glb' | 'fbx' | 'usdz';
      source: 'bundled';
      url: string;
      filename: string;
      companionTextures?: string[];
      sizeBytes: number;
      addedAt: number;
      triangles: number;
      dimensions: [number, number, number];
      boneNames: string[];
      clipNames: string[];
    }>;
    slots: Record<string, unknown>;
    placements: Array<Record<string, unknown>>;
  }
  const adoptStrayModelsToPublicModels = () => {
    ensureModelsDir();
    const strayDirs = [
      __dirname,
      path.resolve(__dirname, 'public', 'assets', 'aistudio'),
      path.resolve(__dirname, 'public', 'assets'),
    ];
    for (const dir of strayDirs) {
      if (!fs.existsSync(dir)) continue;
      let entries: string[] = [];
      try {
        entries = fs.readdirSync(dir);
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!isModelExt(entry)) continue;
        const srcPath = path.join(dir, entry);
        try {
          const stat = fs.statSync(srcPath);
          if (!stat.isFile() || stat.size < 16) continue;
          const head = Buffer.alloc(Math.min(2048, stat.size));
          const fd = fs.openSync(srcPath, 'r');
          try {
            fs.readSync(fd, head, 0, head.length, 0);
          } finally {
            fs.closeSync(fd);
          }
          if (!detectModelMagic(head, entry).ok) continue;
          const lower = entry.toLowerCase();
          const destName =
            lower.includes('storm') && lower.endsWith('.glb')
              ? CANONICAL_MODEL_TARGETS.player.filename
              : (lower.includes('blaster') || lower.includes('e-11') || lower.includes('e11')) &&
                lower.endsWith('.glb')
              ? CANONICAL_MODEL_TARGETS.blaster.filename
              : safeModelFilename(entry, lower.endsWith('.fbx') ? '.fbx' : lower.endsWith('.usdz') ? '.usdz' : '.glb');
          const destPath = path.join(modelsDir, destName);
          if (!fs.existsSync(destPath)) {
            fs.renameSync(srcPath, destPath);
          }
        } catch {
          // ignore unreadable or cross-device move failure
        }
      }
    }
  };

  const isTexExt = (name: string): boolean => /\.(png|jpe?g|webp)$/i.test(name);
  const getModelTexStem = (filenameOrId: string): string =>
    path
      .basename(filenameOrId)
      .replace(/\.(glb|fbx|usdz)$/i, '')
      .replace(/[^a-z0-9_-]+/gi, '_')
      .slice(0, 48) || 'model';

  const collectCompanionTexturesForAsset = (filename: string, assetId: string): string[] => {
    const found = new Set<string>();
    const stem = getModelTexStem(filename || assetId);
    const subDir = path.join(modelsTexDir, stem);
    if (fs.existsSync(subDir)) {
      try {
        for (const f of fs.readdirSync(subDir)) {
          const full = path.join(subDir, f);
          if (isTexExt(f) && fs.statSync(full).isFile()) {
            found.add(`./models/textures/${stem}/${f}`);
          }
        }
      } catch {
        // ignore unreadable texture subdir
      }
    }
    const baseStemLower = path.basename(filename || '', path.extname(filename || '')).toLowerCase();
    if (baseStemLower && fs.existsSync(modelsDir)) {
      try {
        for (const f of fs.readdirSync(modelsDir)) {
          if (!isTexExt(f)) continue;
          const full = path.join(modelsDir, f);
          if (!fs.statSync(full).isFile()) continue;
          const fl = f.toLowerCase();
          const isR2Match =
            (baseStemLower.includes('r2d2') || baseStemLower.includes('astromech')) &&
            (fl.includes('r2d2') || fl.includes('r2_d2') || fl.includes('r2-d2') || fl.includes('astromech'));
          if (isR2Match || fl.startsWith(baseStemLower)) {
            found.add(`./models/${f}`);
          }
        }
      } catch {
        // ignore unreadable modelsDir
      }
    }
    return Array.from(found);
  };

  const readDiskManifest = (): DiskManifest => {
    adoptStrayModelsToPublicModels();
    let parsed: Partial<DiskManifest> = {};
    if (fs.existsSync(manifestPath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<DiskManifest>;
      } catch {
        parsed = {};
      }
    }
    const assets = Array.isArray(parsed.assets) ? parsed.assets.filter((a) => a && typeof a.id === 'string') : [];
    const knownFiles = new Set(assets.map((a) => path.basename(a.filename || a.url || '')));
    // Also auto-discover any .glb, .fbx, or .usdz files manually dropped into public/models/
    const files = fs.readdirSync(modelsDir).filter((f) => isModelExt(f));
    let dirty = false;
    const nextSlots: Record<string, unknown> =
      parsed.slots && typeof parsed.slots === 'object' ? { ...parsed.slots } : {};
    for (const file of files) {
      if (knownFiles.has(file)) continue;
      const stat = fs.statSync(path.join(modelsDir, file));
      const isFbx = /\.fbx$/i.test(file);
      const isUsdz = /\.usdz$/i.test(file);
      const baseName = file.replace(/\.(glb|fbx|usdz)$/i, '');
      const isDefaultTrooper =
        file === CANONICAL_MODEL_TARGETS.player.filename ||
        file === 'stormtrooper.glb' ||
        file === 'storm_trooper.glb';
      const isDefaultBlaster =
        file === CANONICAL_MODEL_TARGETS.blaster.filename ||
        file === 'e11_blaster.glb' ||
        file === 'blaster.glb';
      const isDefaultR2d2 =
        file === 'r2d2_astromech.fbx' ||
        file === 'r2d2_astromech.glb' ||
        /^r2[\s_-]*d2/i.test(baseName) ||
        /astromech/i.test(baseName);
      const isDefaultMouseDroid =
        file === 'imperial_msemouse_droid.glb' || /mouse[\s_-]*droid|msemouse/i.test(baseName);
      const isDefaultGonkDroid =
        file === 'rustbucket_desert_gonk_droid.glb' || /gonk[\s_-]*droid/i.test(baseName);
      const isDefaultBantha =
        file === 'star_wars_bantha_walk.glb' || /bantha/i.test(baseName);
      const isDefaultSullustan =
        file === 'sullustan_star_wars_pnj.glb' || /sullustan/i.test(baseName);
      const isDefaultBattlefrontX2 =
        file === 'star_wars_battlefront_3_x2.glb' || /battlefront.*x2/i.test(baseName);
      const isDefaultJynErso =
        file === 'jyn_erso.glb' || /jyn[\s_-]*erso/i.test(baseName);
      const isDefaultC3po =
        file === 'star_wars_-_c3po.glb' || /c[\s_-]*3po|protocol[\s_-]*droid/i.test(baseName);
      const isDefaultTwilek =
        /twi['\s_-]*lek/i.test(baseName);
      const isDefaultAtSt =
        /at[\s_-]*st|chicken[\s_-]*walker/i.test(baseName);
      const isCharName = /trooper|character|rigged|player|npc|pnj|droid|r2[\s_-]*d2|c[\s_-]*3po|astromech|bantha|sullustan|battlefront|jyn|twi['\s_-]*lek|at[\s_-]*st|walker/i.test(baseName);
      const isPropName = /blaster|weapon|speeder|sandcrawler|crawler|crate|barrel|prop|lamp/i.test(baseName);
      const isBuildingName = /cantina|palace|building|bldg|house|compound|interior|arena|spaceport/i.test(baseName);
      const assetId = isDefaultTrooper
        ? CANONICAL_MODEL_TARGETS.player.id
        : isDefaultBlaster
        ? CANONICAL_MODEL_TARGETS.blaster.id
        : isDefaultR2d2
        ? CANONICAL_MODEL_TARGETS.r2d2.id
        : isDefaultMouseDroid
        ? 'model_imperial_msemouse_droid'
        : isDefaultGonkDroid
        ? 'model_rustbucket_desert_gonk_droid'
        : isDefaultBantha
        ? 'model_star_wars_bantha_walk'
        : isDefaultSullustan
        ? 'model_sullustan_star_wars_pnj'
        : isDefaultBattlefrontX2
        ? 'model_star_wars_battlefront_3_x2'
        : isDefaultJynErso
        ? 'model_jyn_erso'
        : isDefaultC3po
        ? 'model_star_wars_-_c3po'
        : isDefaultTwilek
        ? 'model_twilek_standard_walk'
        : isDefaultAtSt
        ? 'model_star_wars_at-st_rigged'
        : `model_${baseName}`;
      const discoveredTextures = collectCompanionTexturesForAsset(file, assetId);
      assets.push({
        id: assetId,
        name: isDefaultTrooper
          ? CANONICAL_MODEL_TARGETS.player.defaultName
          : isDefaultBlaster
          ? CANONICAL_MODEL_TARGETS.blaster.defaultName
          : isDefaultR2d2
          ? CANONICAL_MODEL_TARGETS.r2d2.defaultName
          : isDefaultMouseDroid
          ? 'Imperial MSE-6 Mouse Droid'
          : isDefaultGonkDroid
          ? 'Rustbucket Desert Gonk Droid'
          : isDefaultBantha
          ? 'Tatooine Bantha'
          : isDefaultSullustan
          ? 'Sullustan Spacer NPC'
          : isDefaultBattlefrontX2
          ? 'Battlefront 3 X2 (Player)'
          : isDefaultJynErso
          ? 'Jyn Erso (Female NPC)'
          : isDefaultC3po
          ? 'C-3PO (Protocol Droid)'
          : isDefaultTwilek
          ? "Twi'lek NPC"
          : isDefaultAtSt
          ? 'Imperial AT-ST Walker'
          : baseName.replace(/[_-]+/g, ' '),
        category: isDefaultTrooper
          ? 'character'
          : isDefaultBlaster
          ? 'prop'
          : isFbx
          ? 'animation'
          : isDefaultR2d2 || isDefaultMouseDroid || isDefaultGonkDroid || isDefaultBantha || isDefaultSullustan || isDefaultBattlefrontX2 || isDefaultJynErso || isDefaultC3po || isDefaultTwilek || isDefaultAtSt || isCharName
          ? 'character'
          : isPropName
          ? 'prop'
          : isBuildingName
          ? 'building'
          : 'prop',
        format: isFbx ? 'fbx' : isUsdz ? 'usdz' : 'glb',
        source: 'bundled',
        url: `./models/${file}`,
        filename: file,
        ...(discoveredTextures.length > 0 ? { companionTextures: discoveredTextures } : {}),
        sizeBytes: stat.size,
        addedAt: Math.round(stat.mtimeMs),
        triangles: isDefaultTrooper
          ? 34702
          : isDefaultBlaster
          ? 7910
          : isDefaultR2d2
          ? 20737
          : isDefaultMouseDroid
          ? 3102
          : isDefaultGonkDroid
          ? 11348
          : isDefaultBantha
          ? 71776
          : isDefaultSullustan
          ? 44922
          : isDefaultBattlefrontX2
          ? 5148
          : isDefaultJynErso
          ? 6860
          : isDefaultC3po
          ? 8920
          : isDefaultTwilek
          ? 52563
          : isDefaultAtSt
          ? 77589
          : 0,
        dimensions: isDefaultTrooper
          ? [1.25, 1.82, 0.41]
          : isDefaultBlaster
          ? [4.65, 1.59, 0.81]
          : isDefaultR2d2
          ? [0.7, 1.08, 0.7]
          : isDefaultMouseDroid
          ? [0.16, 0.32, 0.32]
          : isDefaultGonkDroid
          ? [0.7, 2.0, 0.93]
          : isDefaultBantha
          ? [0.85, 1.32, 2.7]
          : isDefaultSullustan
          ? [1.01, 1.64, 0.53]
          : isDefaultBattlefrontX2
          ? [4.48, 7.36, 2.11]
          : isDefaultJynErso
          ? [0.8, 2.11, 0.53]
          : isDefaultC3po
          ? [1.25, 1.84, 0.37]
          : isDefaultTwilek
          ? [2.02, 3.24, 0.94]
          : isDefaultAtSt
          ? [2.34, 5.1, 3.66]
          : [1, 1, 1],
        boneNames: [],
        clipNames: isDefaultTrooper
          ? Object.values(DEFAULT_STORMTROOPER_CLIP_MAP)
          : isDefaultR2d2
          ? ['Rove around']
          : isDefaultBantha
          ? ['Bantha_Walk']
          : isDefaultSullustan
          ? ['Sullustran_Walk']
          : isDefaultJynErso
          ? ['Take 001']
          : isDefaultTwilek
          ? ['Unreal Take']
          : isDefaultAtSt
          ? ['ATST Armature|Stationary pose', 'ATST Armature|Walking action']
          : isFbx
          ? ['mixamo.com']
          : [],
      });
      if (isDefaultBattlefrontX2 && !nextSlots.player) {
        nextSlots.player = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: { ...DEFAULT_BATTLEFRONT_X2_CLIP_MAP },
        };
      } else if (isDefaultTrooper && !nextSlots.player) {
        nextSlots.player = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: { ...DEFAULT_STORMTROOPER_CLIP_MAP },
        };
      }
      if (isDefaultTrooper && !nextSlots.npc_guard) {
        nextSlots.npc_guard = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: { ...DEFAULT_STORMTROOPER_CLIP_MAP },
        };
      } else if (isDefaultJynErso && !nextSlots.npc_female) {
        nextSlots.npc_female = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'Take 001',
            walk: 'ext:model_sullustan_star_wars_pnj::Sullustran_Walk',
            run: 'ext:model_sullustan_star_wars_pnj::Sullustran_Walk',
          },
        };
      } else if (isDefaultR2d2 && !nextSlots.r2d2) {
        nextSlots.r2d2 = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'Rove around',
            walk: 'Rove around',
            run: 'Rove around',
          },
        };
      } else if (isDefaultMouseDroid && !nextSlots.mouse_droid) {
        nextSlots.mouse_droid = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: -31,
          clipMap: {},
        };
      } else if (isDefaultGonkDroid && !nextSlots.gonk_droid) {
        nextSlots.gonk_droid = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {},
        };
      } else if (isDefaultBantha && !nextSlots.bantha) {
        nextSlots.bantha = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: -35,
          clipMap: {
            idle: 'Bantha_Walk',
            walk: 'Bantha_Walk',
            run: 'Bantha_Walk',
          },
        };
      } else if (isDefaultSullustan && !nextSlots.npc_sullustan) {
        nextSlots.npc_sullustan = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'Sullustran_Walk',
            walk: 'Sullustran_Walk',
            run: 'Sullustran_Walk',
          },
        };
      } else if (isDefaultC3po && !nextSlots.npc_droid) {
        nextSlots.npc_droid = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {},
        };
      } else if (isDefaultTwilek && !nextSlots.npc_twilek) {
        nextSlots.npc_twilek = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'Unreal Take',
            walk: 'Unreal Take',
            run: 'Unreal Take',
          },
        };
      } else if (isDefaultAtSt && !nextSlots.at_st) {
        nextSlots.at_st = {
          assetId,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'ATST Armature|Stationary pose',
            walk: 'ATST Armature|Walking action',
            run: 'ATST Armature|Walking action',
          },
        };
      }
      dirty = true;
    }
    const cleanAssetsRaw = assets.filter((a) => {
      const f = path.basename(a.filename || a.url || '');
      return Boolean(f && !f.startsWith('.tmp_upload_') && fs.existsSync(path.join(modelsDir, f)));
    });
    // Deduplicate by id, keeping the richer metadata entry (bones/clips/triangles)
    const dedupMap = new Map<string, DiskManifest['assets'][number]>();
    for (const a of cleanAssetsRaw) {
      const prev = dedupMap.get(a.id);
      if (!prev) {
        dedupMap.set(a.id, a);
      } else {
        const score = (x: DiskManifest['assets'][number]) =>
          (x.triangles > 0 ? 4 : 0) + (x.boneNames.length > 0 ? 2 : 0) + (x.clipNames.length > 0 ? 2 : 0);
        if (score(a) >= score(prev)) dedupMap.set(a.id, a);
        dirty = true;
      }
    }
    const cleanAssets = Array.from(dedupMap.values()).map((a) => {
      const file = path.basename(a.filename || a.url || '');
      const discovered = collectCompanionTexturesForAsset(file, a.id);
      const existing = Array.isArray(a.companionTextures)
        ? a.companionTextures.filter((t) => {
            if (typeof t !== 'string' || !t.startsWith('./models/')) return false;
            const rel = t.slice('./models/'.length);
            const abs = path.resolve(modelsDir, rel);
            return abs.startsWith(modelsDir + path.sep) && fs.existsSync(abs);
          })
        : [];
      const merged = Array.from(new Set([...existing, ...discovered]));
      const prevLen = Array.isArray(a.companionTextures) ? a.companionTextures.length : 0;
      if (merged.length !== prevLen || merged.some((u, idx) => u !== a.companionTextures?.[idx])) {
        dirty = true;
      }
      if (merged.length > 0) {
        return { ...a, companionTextures: merged };
      }
      if (a.companionTextures) {
        const next = { ...a };
        delete next.companionTextures;
        return next;
      }
      return a;
    });
    if (cleanAssets.length !== assets.length) dirty = true;
    const trooperAsset = cleanAssets.find(
      (a) =>
        a.id === 'model_ue4_storm_trooper_rigged__game_ready' ||
        /storm.?trooper/i.test(a.filename || '')
    );
    if (trooperAsset) {
      const neededClips = ['Patrol Rifle Idle', 'Patrol Rifle Walk'];
      for (const cn of neededClips) {
        if (!trooperAsset.clipNames.includes(cn)) {
          trooperAsset.clipNames.push(cn);
          dirty = true;
        }
      }
      const migrateTrooperSlot = (slotKey: 'player' | 'npc_guard') => {
        if (!nextSlots[slotKey]) {
          if (slotKey === 'npc_guard') {
            nextSlots[slotKey] = {
              assetId: trooperAsset.id,
              scale: 1,
              yOffset: 0,
              yawOffsetDeg: 0,
              clipMap: { ...DEFAULT_STORMTROOPER_PATROL_CLIP_MAP },
            };
            dirty = true;
          }
          return;
        }
        const slotObj = nextSlots[slotKey] as { assetId?: string; clipMap?: Record<string, string> };
        if (slotObj.assetId !== trooperAsset.id) return;
        const cm = { ...DEFAULT_STORMTROOPER_PATROL_CLIP_MAP, ...(slotObj.clipMap || {}) };
        let changed = false;
        if (!cm.idle || cm.idle.startsWith('ext:model_rifle_idle_3')) {
          cm.idle = 'Patrol Rifle Idle';
          changed = true;
        }
        if (cm.idle_3 && cm.idle_3.startsWith('ext:model_rifle_idle_3')) {
          cm.idle_3 = 'Patrol Rifle Idle';
          changed = true;
        }
        if (!cm.walk || cm.walk.startsWith('ext:model_rifle_walk_1')) {
          cm.walk = 'Patrol Rifle Walk';
          changed = true;
        }
        if (changed) {
          slotObj.clipMap = cm;
          dirty = true;
        }
      };
      migrateTrooperSlot('player');
      migrateTrooperSlot('npc_guard');
    }
    const jynAsset = cleanAssets.find(
      (a) => a.id === 'model_jyn_erso' || /jyn[\s_-]*erso/i.test(a.filename || '')
    );
    if (jynAsset) {
      if (!nextSlots.npc_female) {
        nextSlots.npc_female = {
          assetId: jynAsset.id,
          scale: 1,
          yOffset: 0,
          yawOffsetDeg: 0,
          clipMap: {
            idle: 'Take 001',
          },
        };
        dirty = true;
      }
      // Auto-bind only unarmed female/civilian .fbx locomotion animations onto Jyn Erso (never trooper rifle packs)
      const fbxAnims = cleanAssets.filter(
        (a) =>
          a.format === 'fbx' &&
          a.category === 'animation' &&
          !/rifle|patrol|trooper|guard|firing|aim/i.test(`${a.name} ${a.filename}`)
      );
      const femaleSlot = nextSlots.npc_female as { assetId?: string; clipMap?: Record<string, string> };
      if (fbxAnims.length > 0 && femaleSlot?.assetId === jynAsset.id) {
        const cm = { ...(femaleSlot.clipMap || {}) };
        let cmChanged = false;
        const pickFbx = (rx: RegExp) => fbxAnims.find((a) => rx.test(`${a.name} ${a.filename}`));
        const walkFbx = pickFbx(/walk/i);
        const runFbx = pickFbx(/run|sprint|jog/i);
        const idleFbx = pickFbx(/idle|stand|breath/i);
        if (walkFbx && (!cm.walk || cm.walk.includes('model_sullustan'))) {
          cm.walk = `ext:${walkFbx.id}`;
          cmChanged = true;
        }
        if (runFbx && (!cm.run || cm.run.includes('model_sullustan'))) {
          cm.run = `ext:${runFbx.id}`;
          cmChanged = true;
        } else if (walkFbx && (!cm.run || cm.run.includes('model_sullustan'))) {
          cm.run = `ext:${walkFbx.id}`;
          cmChanged = true;
        }
        if (idleFbx && (!cm.idle || cm.idle === 'Take 001')) {
          cm.idle = `ext:${idleFbx.id}`;
          cmChanged = true;
        }
        if (cmChanged) {
          femaleSlot.clipMap = cm;
          dirty = true;
        }
      }
    }
    const result: DiskManifest = {
      assets: cleanAssets,
      slots: nextSlots,
      placements: Array.isArray(parsed.placements) ? parsed.placements : [],
    };
    if (dirty || !fs.existsSync(manifestPath)) {
      fs.writeFileSync(manifestPath, JSON.stringify(result, null, 2), 'utf8');
    }
    return result;
  };
  const writeDiskManifest = (m: DiskManifest, changedModelFilename?: string) => {
    ensureModelsDir();
    fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2), 'utf8');
    syncDistModels(changedModelFilename);
  };

  const detectModelMagic = (
    head: Buffer,
    filenameHint?: string
  ): { ok: boolean; isGlb: boolean; detectedExt: '.glb' | '.fbx' | '.usdz' } => {
    if (head.length < 16) return { ok: false, isGlb: false, detectedExt: '.glb' };
    const isGlb = head.readUInt32LE(0) === 0x46546c67;
    const isBinaryFbx = head.subarray(0, 18).toString('ascii') === 'Kaydara FBX Binary';
    const isCrateUsdc = head.subarray(0, 8).toString('ascii') === 'PXR-USDC';
    const isZipHeader =
      head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
    const isUsdzHint = !filenameHint || /\.(usdz|usd[ac]?)$/i.test(filenameHint);
    const isUsdzZip = !isGlb && !isBinaryFbx && isZipHeader && isUsdzHint;
    const headText =
      !isGlb && !isBinaryFbx && !isCrateUsdc && !isUsdzZip
        ? head.subarray(0, Math.min(2048, head.length)).toString('utf8')
        : '';
    const isAsciiFbx =
      !isGlb && !isBinaryFbx && (/^;\s*FBX\s+/m.test(headText) || headText.includes('FBXHeaderExtension'));
    const isAsciiUsda = !isGlb && !isBinaryFbx && !isAsciiFbx && /^#usda\s+\d/m.test(headText);
    const isUsdz = isCrateUsdc || isUsdzZip || isAsciiUsda;
    return {
      ok: isGlb || isBinaryFbx || isAsciiFbx || isUsdz,
      isGlb,
      detectedExt: isGlb ? '.glb' : isUsdz ? '.usdz' : '.fbx',
    };
  };

  const CANONICAL_MODEL_TARGETS = {
    player: {
      filename: 'ue4_storm_trooper_rigged__game_ready.glb',
      id: 'model_ue4_storm_trooper_rigged__game_ready',
      category: 'character' as const,
      defaultName: 'Stormtrooper (UE4 Rigged)',
    },
    blaster: {
      filename: 'star_wars_blaster_e-11_free.glb',
      id: 'model_star_wars_blaster_e-11_free',
      category: 'prop' as const,
      defaultName: 'Imperial E-11 Blaster',
    },
    r2d2: {
      filename: 'r2-d2_-_star_wars.glb',
      id: 'model_r2d2_astromech',
      category: 'character' as const,
      defaultName: 'R2-D2 (Astromech)',
    },
    cantina: {
      filename: 'mos_eisley_cantina_star_wars.glb',
      id: 'model_mos_eisley_cantina_star_wars',
      category: 'building' as const,
      defaultName: 'Mos Eisley Cantina',
    },
    mos_eisley_pack: {
      filename: 'mos_eisley_buildings_props.glb',
      id: 'model_mos_eisley_buildings_props',
      category: 'building' as const,
      defaultName: 'Mos Eisley Market & Props Pack',
    },
    mos_eisley_buildings: {
      filename: 'mos_eisley_buildings.glb',
      id: 'model_mos_eisley_buildings',
      category: 'building' as const,
      defaultName: 'Mos Eisley Buildings Pack',
    },
  };
  type CanonicalSlotKey = keyof typeof CANONICAL_MODEL_TARGETS;
  const DEFAULT_STORMTROOPER_CLIP_MAP: Record<string, string> = {
    idle: 'Pack Idle',
    aim: 'Pack Idle Aiming',
    walk: 'Pack Walk Forward',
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
  };
  const DEFAULT_STORMTROOPER_PATROL_CLIP_MAP: Record<string, string> = {
    ...DEFAULT_STORMTROOPER_CLIP_MAP,
    idle: 'Patrol Rifle Idle',
    idle_3: 'Patrol Rifle Idle',
    walk: 'Patrol Rifle Walk',
  };
  const DEFAULT_BATTLEFRONT_X2_CLIP_MAP: Record<string, string> = Object.fromEntries(
    Object.entries(DEFAULT_STORMTROOPER_CLIP_MAP).map(([role, clipName]) => [
      role,
      `ext:model_ue4_storm_trooper_rigged__game_ready::${clipName}`,
    ])
  );
  const parseCanonicalSlot = (raw: unknown): CanonicalSlotKey | null => {
    if (
      raw === 'player' ||
      raw === 'blaster' ||
      raw === 'r2d2' ||
      raw === 'cantina' ||
      raw === 'mos_eisley_pack' ||
      raw === 'mos_eisley_buildings'
    ) {
      return raw;
    }
    return null;
  };
  const getMosEisleyPackFiles = (): string[] => {
    ensureModelsDir();
    return fs
      .readdirSync(modelsDir)
      .filter(
        (f) =>
          isModelExt(f) &&
          (f === CANONICAL_MODEL_TARGETS.mos_eisley_pack.filename || f.startsWith('mos_eisley_pack_'))
      )
      .sort();
  };
  const getMosEisleyBuildingsFiles = (): string[] => {
    ensureModelsDir();
    return fs
      .readdirSync(modelsDir)
      .filter(
        (f) =>
          isModelExt(f) &&
          (f === CANONICAL_MODEL_TARGETS.mos_eisley_buildings.filename ||
            f.startsWith('mos_eisley_bldg_'))
      )
      .sort();
  };
  const findCanonicalR2d2Filename = (): string | undefined => {
    ensureModelsDir();
    for (const candidate of ['r2-d2_-_star_wars.glb', 'r2d2_astromech.glb', 'r2d2_astromech.fbx']) {
      if (fs.existsSync(path.join(modelsDir, candidate))) return candidate;
    }
    return fs
      .readdirSync(modelsDir)
      .find((f) => isModelExt(f) && (/^r2[\s_-]*d2/i.test(f) || /astromech/i.test(f)));
  };
  const getDiskDefaultStatus = (): {
    player: boolean;
    blaster: boolean;
    r2d2: boolean;
    r2d2Filename?: string;
    cantina: boolean;
    mosEisleyPack: boolean;
    mosEisleyPackFiles: string[];
    mosEisleyBuildings: boolean;
    mosEisleyBuildingsFiles: string[];
  } => {
    ensureModelsDir();
    const mosEisleyPackFiles = getMosEisleyPackFiles();
    const mosEisleyBuildingsFiles = getMosEisleyBuildingsFiles();
    const r2d2Filename = findCanonicalR2d2Filename();
    return {
      player:
        fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.player.filename)) ||
        fs.existsSync(path.join(modelsDir, 'stormtrooper.glb')),
      blaster:
        fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.blaster.filename)) ||
        fs.existsSync(path.join(modelsDir, 'e11_blaster.glb')) ||
        fs.existsSync(path.join(modelsDir, 'blaster.glb')),
      r2d2: Boolean(r2d2Filename),
      r2d2Filename,
      cantina: fs.existsSync(path.join(modelsDir, CANONICAL_MODEL_TARGETS.cantina.filename)),
      mosEisleyPack: mosEisleyPackFiles.length > 0,
      mosEisleyPackFiles,
      mosEisleyBuildings: mosEisleyBuildingsFiles.length > 0,
      mosEisleyBuildingsFiles,
    };
  };

  const commitUploadedModel = (
    metaIn: Record<string, unknown>,
    detectedExt: '.glb' | '.fbx' | '.usdz',
    isGlb: boolean,
    sizeBytes: number,
    writeDestFile: (destPath: string) => void
  ) => {
    ensureModelsDir();
    const canonicalSlot = parseCanonicalSlot(metaIn.canonicalSlot);
    if (canonicalSlot && canonicalSlot !== 'r2d2' && !isGlb) {
      throw new Error('This permanent default slot requires a valid .glb binary file.');
    }
    const isMosEisleyPackMember = metaIn.packGroup === 'mos_eisley_pack';
    const isMosEisleyBuildingMember = metaIn.packGroup === 'mos_eisley_buildings';
    const isAnyPackMember = isMosEisleyPackMember || isMosEisleyBuildingMember;
    const canonical = canonicalSlot ? CANONICAL_MODEL_TARGETS[canonicalSlot] : null;
    const requestedName = typeof metaIn.filename === 'string' ? metaIn.filename : `model${detectedExt}`;
    let filename = canonical
      ? canonicalSlot === 'r2d2'
        ? `r2d2_astromech${detectedExt}`
        : canonical.filename
      : safeModelFilename(requestedName, detectedExt);
    if (!canonical && isMosEisleyPackMember && !filename.startsWith('mos_eisley_pack_')) {
      const stem = filename.replace(/\.(glb|fbx|usdz)$/i, '').slice(0, 48);
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : /\.usdz$/i.test(filename) ? '.usdz' : '.glb';
      filename = `mos_eisley_pack_${stem}${ext}`;
    } else if (!canonical && isMosEisleyBuildingMember && !filename.startsWith('mos_eisley_bldg_')) {
      const stem = filename.replace(/\.(glb|fbx|usdz)$/i, '').slice(0, 48);
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : /\.usdz$/i.test(filename) ? '.usdz' : '.glb';
      filename = `mos_eisley_bldg_${stem}${ext}`;
    }
    let dest = resolveSafeModelFile(filename);
    if (!dest) {
      throw new Error('Invalid filename.');
    }
    if (!canonical && !isAnyPackMember && fs.existsSync(dest)) {
      const stem = filename.replace(/\.(glb|fbx|usdz)$/i, '');
      const ext = /\.fbx$/i.test(filename) ? '.fbx' : /\.usdz$/i.test(filename) ? '.usdz' : '.glb';
      filename = `${stem}_${Date.now().toString(36).slice(-4)}${ext}`;
      dest = resolveSafeModelFile(filename)!;
    }
    // Read manifest BEFORE placing file so auto-discovery doesn't insert a duplicate stub
    const manifest = readDiskManifest();
    writeDestFile(dest);

    const allowedCats = ['character', 'prop', 'building', 'animation'] as const;
    const cat = canonical
      ? canonical.category
      : typeof metaIn.category === 'string' && (allowedCats as readonly string[]).includes(metaIn.category)
      ? (metaIn.category as 'character' | 'prop' | 'building' | 'animation')
      : isGlb
      ? 'character'
      : detectedExt === '.usdz'
      ? 'prop'
      : 'animation';

    const dimsRaw = Array.isArray(metaIn.dimensions) ? metaIn.dimensions : [1, 1, 1];
    const stemName = filename.replace(/\.(glb|fbx|usdz)$/i, '');
    const assetId = canonical ? canonical.id : `model_${stemName}`;
    const companionTextures = collectCompanionTexturesForAsset(filename, assetId);
    const asset = {
      id: assetId,
      name: canonical
        ? canonical.defaultName
        : typeof metaIn.name === 'string' && metaIn.name.trim()
        ? metaIn.name.trim().slice(0, 80)
        : stemName,
      category: cat,
      format: (isGlb ? 'glb' : detectedExt === '.usdz' ? 'usdz' : 'fbx') as 'glb' | 'fbx' | 'usdz',
      source: 'bundled' as const,
      url: `./models/${filename}`,
      filename,
      ...(companionTextures.length > 0 ? { companionTextures } : {}),
      sizeBytes,
      addedAt: Date.now(),
      triangles: typeof metaIn.triangles === 'number' && Number.isFinite(metaIn.triangles) ? Math.max(0, Math.round(metaIn.triangles)) : 0,
      dimensions: [
        Number(dimsRaw[0]) || 1,
        Number(dimsRaw[1]) || 1,
        Number(dimsRaw[2]) || 1,
      ] as [number, number, number],
      boneNames: Array.isArray(metaIn.boneNames) ? metaIn.boneNames.filter((b): b is string => typeof b === 'string').slice(0, 200) : [],
      clipNames: Array.isArray(metaIn.clipNames) ? metaIn.clipNames.filter((c): c is string => typeof c === 'string').slice(0, 64) : [],
    };
    manifest.assets = manifest.assets.filter(
      (a) => a.id !== asset.id && path.basename(a.filename || a.url || '') !== filename
    );
    manifest.assets.unshift(asset);

    if (canonicalSlot === 'r2d2') {
      const altExt = detectedExt === '.fbx' ? '.glb' : '.fbx';
      const altFile = `r2d2_astromech${altExt}`;
      const altPath = path.join(modelsDir, altFile);
      if (fs.existsSync(altPath)) {
        try {
          fs.unlinkSync(altPath);
        } catch {
          // ignore
        }
      }
      const distAltPath = path.join(distModelsDir, altFile);
      if (fs.existsSync(distAltPath)) {
        try {
          fs.unlinkSync(distAltPath);
        } catch {
          // ignore
        }
      }
    }

    if (canonicalSlot === 'player') {
      const hasDefaultPack = asset.clipNames.some((c) => c.toLowerCase() === 'pack idle');
      const hasUe4Rig = asset.boneNames.includes('pelvis_01');
      if (asset.clipNames.length === 0 && hasUe4Rig) {
        asset.clipNames = Object.values(DEFAULT_STORMTROOPER_CLIP_MAP);
      }
      const prevSlot =
        manifest.slots.player && typeof manifest.slots.player === 'object'
          ? (manifest.slots.player as Record<string, unknown>)
          : {};
      const nextClipMap =
        hasDefaultPack || hasUe4Rig
          ? { ...DEFAULT_STORMTROOPER_CLIP_MAP }
          : prevSlot.assetId === asset.id && prevSlot.clipMap && typeof prevSlot.clipMap === 'object'
          ? (prevSlot.clipMap as Record<string, string>)
          : {};
      manifest.slots.player = {
        assetId: asset.id,
        scale: typeof prevSlot.scale === 'number' && Number.isFinite(prevSlot.scale) ? prevSlot.scale : 1,
        yOffset: typeof prevSlot.yOffset === 'number' && Number.isFinite(prevSlot.yOffset) ? prevSlot.yOffset : 0,
        yawOffsetDeg:
          typeof prevSlot.yawOffsetDeg === 'number' && Number.isFinite(prevSlot.yawOffsetDeg)
            ? prevSlot.yawOffsetDeg
            : 0,
        clipMap: nextClipMap,
      };
    } else if (canonicalSlot === 'r2d2') {
      const prevSlot =
        manifest.slots.r2d2 && typeof manifest.slots.r2d2 === 'object'
          ? (manifest.slots.r2d2 as Record<string, unknown>)
          : {};
      manifest.slots.r2d2 = {
        assetId: asset.id,
        scale: typeof prevSlot.scale === 'number' && Number.isFinite(prevSlot.scale) ? prevSlot.scale : 1,
        yOffset: typeof prevSlot.yOffset === 'number' && Number.isFinite(prevSlot.yOffset) ? prevSlot.yOffset : 0,
        yawOffsetDeg:
          typeof prevSlot.yawOffsetDeg === 'number' && Number.isFinite(prevSlot.yawOffsetDeg)
            ? prevSlot.yawOffsetDeg
            : 0,
        clipMap:
          prevSlot.assetId === asset.id && prevSlot.clipMap && typeof prevSlot.clipMap === 'object'
            ? (prevSlot.clipMap as Record<string, string>)
            : {},
      };
    } else if (canonicalSlot === 'cantina') {
      const hasCantinaPlacement = manifest.placements.some(
        (p) =>
          p.id === 'place_default_mos_eisley_cantina' ||
          p.assetId === CANONICAL_MODEL_TARGETS.cantina.id
      );
      if (!hasCantinaPlacement) {
        manifest.placements.push({
          id: 'place_default_mos_eisley_cantina',
          assetId: CANONICAL_MODEL_TARGETS.cantina.id,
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
        });
      }
    }

    writeDiskManifest(manifest, filename);
    syncDistModels(filename);
    return { asset, manifest, diskStatus: getDiskDefaultStatus() };
  };

  interface ChunkedUploadSession {
    tmpPath: string;
    metaIn: Record<string, unknown>;
    expectedSize: number;
    receivedBytes: number;
    isGlb: boolean;
    detectedExt: '.glb' | '.fbx' | '.usdz';
    updatedAt: number;
  }
  const activeChunkUploads = new Map<string, ChunkedUploadSession>();
  const cleanupStaleChunkUploads = () => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    activeChunkUploads.forEach((sess, id) => {
      if (sess.updatedAt < cutoff) {
        try {
          if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
        } catch {
          // ignore
        }
        activeChunkUploads.delete(id);
      }
    });
    if (fs.existsSync(modelsDir)) {
      for (const f of fs.readdirSync(modelsDir)) {
        if (!f.startsWith('.tmp_upload_')) continue;
        const p = path.join(modelsDir, f);
        try {
          if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p);
        } catch {
          // ignore
        }
      }
    }
  };

  // Serve permanent project models + Three.js Draco glTF decoders cleanly in both dev and production
  app.use('/models', express.static(modelsDir));
  app.use('/models', (req, res) => {
    res.status(404).json({ error: `Model file not found: /models${req.path}` });
  });
  const dracoGltfDir = path.resolve(__dirname, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
  if (fs.existsSync(dracoGltfDir)) {
    app.use('/draco', express.static(dracoGltfDir));
  }

  app.get('/api/models/download/:filename', (req, res) => {
    try {
      const requested = path.basename(String(req.params.filename || ''));
      const filePath = resolveSafeModelFile(requested);
      if (!filePath || !fs.existsSync(filePath)) {
        res.status(404).json({ error: `Model file not found: ${requested}` });
        return;
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${requested}"`);
      res.sendFile(filePath);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to download model.' });
    }
  });

  app.get('/api/models', (_req, res) => {
    try {
      res.json({ ...readDiskManifest(), diskStatus: getDiskDefaultStatus() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read models manifest.' });
    }
  });

  app.post('/api/models/upload/init', (req, res) => {
    try {
      cleanupStaleChunkUploads();
      ensureModelsDir();
      const body = (req.body ?? {}) as { totalSize?: number; meta?: Record<string, unknown> };
      const totalSize = Number(body.totalSize || 0);
      if (!Number.isFinite(totalSize) || totalSize < 16) {
        res.status(400).json({ error: 'Empty or truncated 3D model file.' });
        return;
      }
      const uploadId = crypto.randomUUID();
      const tmpPath = path.join(os.tmpdir(), `outer_rim_upload_${uploadId}`);
      fs.writeFileSync(tmpPath, Buffer.alloc(0));
      activeChunkUploads.set(uploadId, {
        tmpPath,
        metaIn: body.meta && typeof body.meta === 'object' ? body.meta : {},
        expectedSize: totalSize,
        receivedBytes: 0,
        isGlb: true,
        detectedExt: '.glb',
        updatedAt: Date.now(),
      });
      res.json({ ok: true, uploadId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to initialize model upload.' });
    }
  });

  app.post(
    '/api/models/upload/chunk/:uploadId',
    express.raw({ type: () => true, limit: '16mb' }),
    (req, res) => {
      const uploadId = String(req.params.uploadId || '');
      const sess = activeChunkUploads.get(uploadId);
      if (!sess) {
        res.status(404).json({ error: 'Upload session not found or expired.' });
        return;
      }
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: 'Empty upload chunk.' });
          return;
        }
        const rawOffset = req.query.offset;
        const hasExplicitOffset =
          typeof rawOffset === 'string' && /^\d+$/.test(rawOffset);
        const writeOffset = hasExplicitOffset ? Number(rawOffset) : sess.receivedBytes;
        if (!Number.isSafeInteger(writeOffset) || writeOffset < 0 || writeOffset > sess.expectedSize) {
          res.status(400).json({ error: 'Invalid chunk offset.' });
          return;
        }
        if (writeOffset === 0) {
          const filenameHint = typeof sess.metaIn.filename === 'string' ? sess.metaIn.filename : undefined;
          const magic = detectModelMagic(buf, filenameHint);
          if (!magic.ok) {
            try {
              if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
            } catch {
              // ignore
            }
            activeChunkUploads.delete(uploadId);
            res.status(400).json({ error: 'Unsupported 3D file (must be a valid .glb, .fbx, or .usdz file).' });
            return;
          }
          sess.isGlb = magic.isGlb;
          sess.detectedExt = magic.detectedExt;
        }
        if (hasExplicitOffset) {
          const fd = fs.openSync(sess.tmpPath, 'r+');
          try {
            fs.writeSync(fd, buf, 0, buf.length, writeOffset);
          } finally {
            fs.closeSync(fd);
          }
          sess.receivedBytes = Math.max(sess.receivedBytes, writeOffset + buf.length);
        } else {
          fs.appendFileSync(sess.tmpPath, buf);
          sess.receivedBytes += buf.length;
        }
        sess.updatedAt = Date.now();
        res.json({ ok: true, receivedBytes: sess.receivedBytes });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to write upload chunk.' });
      }
    }
  );

  app.post('/api/models/upload/complete/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeChunkUploads.get(uploadId);
    if (!sess) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }
    try {
      if (!fs.existsSync(sess.tmpPath)) {
        activeChunkUploads.delete(uploadId);
        res.status(400).json({ error: 'Uploaded temp file missing.' });
        return;
      }
      const stat = fs.statSync(sess.tmpPath);
      if (stat.size < 16 || stat.size !== sess.expectedSize) {
        fs.unlinkSync(sess.tmpPath);
        activeChunkUploads.delete(uploadId);
        res.status(400).json({
          error: `Upload size mismatch (${stat.size} of ${sess.expectedSize} bytes received).`,
        });
        return;
      }
      const result = commitUploadedModel(sess.metaIn, sess.detectedExt, sess.isGlb, stat.size, (destPath) => {
        try {
          fs.renameSync(sess.tmpPath, destPath);
        } catch {
          fs.copyFileSync(sess.tmpPath, destPath);
          fs.unlinkSync(sess.tmpPath);
        }
      });
      activeChunkUploads.delete(uploadId);
      res.json({ ok: true, ...result });
    } catch (err) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeChunkUploads.delete(uploadId);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to finalize 3D model upload.' });
    }
  });

  app.delete('/api/models/upload/chunk/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeChunkUploads.get(uploadId);
    if (sess) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeChunkUploads.delete(uploadId);
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/models/upload',
    express.raw({ type: () => true, limit: '2gb' }),
    (req, res) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length < 16) {
          res.status(400).json({ error: 'Empty or truncated 3D model file.' });
          return;
        }
        const rawHeader = typeof req.headers['x-model-meta'] === 'string' ? req.headers['x-model-meta'] : '{}';
        let metaIn: Record<string, unknown> = {};
        try {
          metaIn = JSON.parse(decodeURIComponent(rawHeader)) as Record<string, unknown>;
        } catch {
          metaIn = {};
        }
        const filenameHint = typeof metaIn.filename === 'string' ? metaIn.filename : undefined;
        const magic = detectModelMagic(buf, filenameHint);
        if (!magic.ok) {
          res.status(400).json({ error: 'Unsupported 3D file (must be a valid .glb, .fbx, or .usdz file).' });
          return;
        }
        const result = commitUploadedModel(metaIn, magic.detectedExt, magic.isGlb, buf.length, (destPath) => {
          fs.writeFileSync(destPath, buf);
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save 3D model file.' });
      }
    }
  );

  app.patch('/api/models/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      const allowedCats = ['character', 'prop', 'building', 'animation'] as const;
      const cat = req.body?.category;
      if (typeof cat !== 'string' || !(allowedCats as readonly string[]).includes(cat)) {
        res.status(400).json({ error: 'Invalid category.' });
        return;
      }
      const manifest = readDiskManifest();
      const target = manifest.assets.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Model not found.' });
        return;
      }
      target.category = cat as 'character' | 'prop' | 'building' | 'animation';
      writeDiskManifest(manifest);
      res.json({ ok: true, asset: target });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update model.' });
    }
  });

  app.post(
    '/api/models/:id/textures',
    express.raw({ type: () => true, limit: '32mb' }),
    (req, res) => {
      try {
        const id = String(req.params.id || '');
        const rawTexName = String(req.query.filename || '');
        const cleanBase = path.basename(rawTexName).replace(/[^a-z0-9._-]+/gi, '_');
        if (!cleanBase || !/\.(png|jpe?g|webp)$/i.test(cleanBase)) {
          res.status(400).json({ error: 'Invalid companion texture filename (must be .png, .jpg, or .webp).' });
          return;
        }
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length < 16) {
          res.status(400).json({ error: 'Empty companion texture file.' });
          return;
        }
        const manifest = readDiskManifest();
        const target = manifest.assets.find((a) => a.id === id);
        if (!target) {
          res.status(404).json({ error: 'Model asset not found.' });
          return;
        }
        const stem = (target.filename || target.id)
          .replace(/\.(glb|fbx|usdz)$/i, '')
          .replace(/[^a-z0-9_-]+/gi, '_')
          .slice(0, 48) || 'model';
        const assetTexDir = path.join(modelsTexDir, stem);
        if (!fs.existsSync(assetTexDir)) fs.mkdirSync(assetTexDir, { recursive: true });
        const destFile = path.join(assetTexDir, cleanBase);
        if (!path.resolve(destFile).startsWith(assetTexDir + path.sep)) {
          res.status(400).json({ error: 'Invalid texture path.' });
          return;
        }
        fs.writeFileSync(destFile, buf);
        const texUrl = `./models/textures/${stem}/${cleanBase}`;
        const existing = Array.isArray(target.companionTextures) ? target.companionTextures : [];
        if (!existing.includes(texUrl)) {
          target.companionTextures = [...existing, texUrl];
        }
        writeDiskManifest(manifest);
        res.json({ ok: true, url: texUrl, manifest });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save companion texture.' });
      }
    }
  );

  app.delete('/api/models/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      const manifest = readDiskManifest();
      const idx = manifest.assets.findIndex((a) => a.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Model not found.' });
        return;
      }
      const removed = manifest.assets[idx];
      const filePath = resolveSafeModelFile(removed.filename || removed.url || '');
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (filePath) {
        const distFile = path.join(distModelsDir, path.basename(filePath));
        if (fs.existsSync(distFile)) {
          try {
            fs.unlinkSync(distFile);
          } catch {
            // ignore
          }
        }
      }
      const stem = (removed.filename || removed.id)
        .replace(/\.(glb|fbx|usdz)$/i, '')
        .replace(/[^a-z0-9_-]+/gi, '_')
        .slice(0, 48);
      if (stem) {
        for (const dirRoot of [modelsTexDir, distModelsTexDir]) {
          const texSub = path.join(dirRoot, stem);
          if (fs.existsSync(texSub)) {
            try {
              fs.rmSync(texSub, { recursive: true, force: true });
            } catch {
              // ignore
            }
          }
        }
      }
      manifest.assets.splice(idx, 1);
      for (const slotKey of Object.keys(manifest.slots)) {
        const s = manifest.slots[slotKey] as { assetId?: string; clipMap?: Record<string, string> } | undefined;
        if (s?.assetId === id) {
          delete manifest.slots[slotKey];
        } else if (s?.clipMap && typeof s.clipMap === 'object') {
          for (const roleKey of Object.keys(s.clipMap)) {
            const val = s.clipMap[roleKey];
            if (typeof val === 'string' && (val === `ext:${id}` || val.startsWith(`ext:${id}::`))) {
              delete s.clipMap[roleKey];
            }
          }
        }
      }
      manifest.placements = manifest.placements.filter((p) => (p as { assetId?: string }).assetId !== id);
      writeDiskManifest(manifest);
      res.json({ ok: true, manifest, diskStatus: getDiskDefaultStatus() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete model.' });
    }
  });

  app.put('/api/models/manifest', (req, res) => {
    try {
      const manifest = readDiskManifest();
      if (req.body?.slots && typeof req.body.slots === 'object' && !Array.isArray(req.body.slots)) {
        manifest.slots = req.body.slots as Record<string, unknown>;
      }
      if (Array.isArray(req.body?.placements)) {
        manifest.placements = req.body.placements as Array<Record<string, unknown>>;
      }
      writeDiskManifest(manifest);
      res.json({ ok: true, manifest });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save manifest.' });
    }
  });

  // ==========================================================================
  // PERMANENT PROJECT TEXTURE STORAGE (public/textures/* + manifest.json)
  // ==========================================================================
  const texturesDir = path.resolve(__dirname, 'public', 'textures');
  const distTexturesDir = path.resolve(__dirname, 'dist', 'textures');
  const texturesManifestPath = path.join(texturesDir, 'manifest.json');
  const TEXTURE_SLOTS = [
    'desert_sand',
    'cobblestone_paving',
    'stone_wall_arcade',
    'metal_floor',
    'metal_plating',
    'cargo_stripe',
    'cloth_fabric',
    'bark_wood',
  ] as const;
  type ServerTextureSlotId = (typeof TEXTURE_SLOTS)[number];
  const isTextureSlotId = (v: unknown): v is ServerTextureSlotId =>
    typeof v === 'string' && (TEXTURE_SLOTS as readonly string[]).includes(v);

  const ensureTexturesDir = () => {
    if (!fs.existsSync(texturesDir)) fs.mkdirSync(texturesDir, { recursive: true });
  };
  const syncDistTextures = (onlyFilename?: string) => {
    const distRoot = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distRoot) || !fs.existsSync(texturesDir)) return;
    try {
      if (!fs.existsSync(distTexturesDir)) fs.mkdirSync(distTexturesDir, { recursive: true });
      const distManifest = path.join(distTexturesDir, 'manifest.json');
      if (fs.existsSync(texturesManifestPath)) {
        fs.copyFileSync(texturesManifestPath, distManifest);
      }
      if (onlyFilename) {
        const srcFile = path.join(texturesDir, onlyFilename);
        const dstFile = path.join(distTexturesDir, onlyFilename);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, dstFile);
        }
        return;
      }
      for (const f of fs.readdirSync(texturesDir)) {
        const srcFile = path.join(texturesDir, f);
        const dstFile = path.join(distTexturesDir, f);
        const stat = fs.statSync(srcFile);
        if (!stat.isFile()) continue;
        if (!fs.existsSync(dstFile) || fs.statSync(dstFile).size !== stat.size) {
          fs.copyFileSync(srcFile, dstFile);
        }
      }
    } catch {
      // non-fatal mirror warning ignored
    }
  };

  const isTextureExt = (name: string): boolean => /\.(png|jpe?g|webp|bmp)$/i.test(name);
  const safeTextureFilename = (raw: string, fallbackExt: string): string => {
    const cleanRaw = path.basename(raw || `texture${fallbackExt}`);
    const base = cleanRaw.replace(/\.(png|jpe?g|webp|bmp)$/i, '');
    const slug =
      base
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64) || 'texture';
    return `${slug}${fallbackExt}`;
  };
  const resolveSafeTextureFile = (filename: string): string | null => {
    const clean = path.basename(filename);
    if (!isTextureExt(clean)) return null;
    const resolved = path.resolve(texturesDir, clean);
    if (!resolved.startsWith(texturesDir + path.sep)) return null;
    return resolved;
  };
  const detectTextureMagic = (
    buf: Buffer
  ): { ok: boolean; ext: '.png' | '.jpg' | '.webp' | '.bmp' } => {
    if (buf.length < 12) return { ok: false, ext: '.png' };
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    ) {
      return { ok: true, ext: '.png' };
    }
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { ok: true, ext: '.jpg' };
    }
    // WEBP: RIFF....WEBP
    if (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { ok: true, ext: '.webp' };
    }
    // BMP: 42 4D
    if (buf[0] === 0x42 && buf[1] === 0x4d) {
      return { ok: true, ext: '.bmp' };
    }
    return { ok: false, ext: '.png' };
  };
  const inferTextureSlotFromName = (nameOrFile: string): ServerTextureSlotId | null => {
    const lower = nameOrFile.toLowerCase();
    if (/gravel+y|gravely|gravel|desert.?sand|orange.?sand|\bsand\b/i.test(lower)) return 'desert_sand';
    if (/bark|wood|timber|plank|lumber|oak|walnut|pine|parquet|palm/i.test(lower)) return 'bark_wood';
    if (/metal.?plate|steel.?plate|metal.?floor|metal.?ground|floor.?plate|deck.?plate|diamond.?plate|tread.?plate|metal.?deck/i.test(lower)) return 'metal_floor';
    if (/cobble|paving|pave|brick.?floor|worn.?brick|brick|flagstone|sidewalk|walkway|courtyard|plaza|road|street|terrace|floor/i.test(lower)) return 'cobblestone_paving';
    if (/stone.?wall|adobe|sandstone|stucco|plaster|limestone|mud.?brick|masonry|rock.?wall/i.test(lower)) return 'stone_wall_arcade';
    if (/metal|durasteel|plating|steel|iron|aluminum|chrome|alloy/i.test(lower)) return 'metal_plating';
    if (/cargo|stripe|crate/i.test(lower)) return 'cargo_stripe';
    if (/cloth|fabric|awning|canopy/i.test(lower)) return 'cloth_fabric';
    return null;
  };

  interface DiskTextureAsset {
    id: string;
    name: string;
    filename: string;
    url: string;
    ext: string;
    sizeBytes: number;
    addedAt: number;
  }
  interface DiskTextureManifest {
    assets: DiskTextureAsset[];
    slots: Partial<Record<ServerTextureSlotId, string>>;
    normalSlots?: Partial<Record<ServerTextureSlotId, string>>;
  }

  const inferTextureRoleFromName = (filename: string): 'albedo' | 'normal' | 'utility' => {
    const stem = filename.toLowerCase().replace(/\.(png|jpe?g|webp|bmp)$/i, '');
    if (/(?:^|[_\-.])(?:diff(?:use)?|albedo|base[_\s-]?color|basecolor|color|col|bc|alb)(?:$|[_\-.0-9])/i.test(stem)) {
      return 'albedo';
    }
    if (/(?:^|[_\-.])(?:nor(?:mal)?(?:_?(?:gl|dx))?|nrm|norm|normalmap)(?:$|[_\-.0-9])/i.test(stem)) {
      return 'normal';
    }
    if (/(?:^|[_\-.])(?:rough(?:ness)?|ao|ambient[_\s-]?occlusion|disp(?:lacement)?|height|bump|arm|orm|spec(?:ular)?|gloss(?:iness)?|metal(?:lic|ness)?|opacity|alpha|mask|curv(?:ature)?|cavity|preview|thumb(?:nail)?)(?:$|[_\-.0-9])/i.test(stem)) {
      return 'utility';
    }
    return 'albedo';
  };

  const readDiskTexturesManifest = (): DiskTextureManifest => {
    ensureTexturesDir();
    let parsed: Partial<DiskTextureManifest> = {};
    if (fs.existsSync(texturesManifestPath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(texturesManifestPath, 'utf8')) as Partial<DiskTextureManifest>;
      } catch {
        parsed = {};
      }
    }
    const assets: DiskTextureAsset[] = Array.isArray(parsed.assets)
      ? parsed.assets.filter((a) => a && typeof a.id === 'string')
      : [];
    const knownFiles = new Set(assets.map((a) => path.basename(a.filename || a.url || '')));
    const nextSlots: Partial<Record<ServerTextureSlotId, string>> = {};
    const nextNormalSlots: Partial<Record<ServerTextureSlotId, string>> = {};
    if (parsed.slots && typeof parsed.slots === 'object') {
      for (const k of TEXTURE_SLOTS) {
        const val = parsed.slots[k];
        if (typeof val === 'string' && val.trim()) {
          nextSlots[k] = val;
        }
      }
    }
    if (parsed.normalSlots && typeof parsed.normalSlots === 'object') {
      for (const k of TEXTURE_SLOTS) {
        const val = parsed.normalSlots[k];
        if (typeof val === 'string' && val.trim()) {
          nextNormalSlots[k] = val;
        }
      }
    }
    let dirty = false;
    const files = fs.readdirSync(texturesDir).filter((f) => isTextureExt(f));
    for (const file of files) {
      if (knownFiles.has(file)) continue;
      const stat = fs.statSync(path.join(texturesDir, file));
      const extMatch = file.match(/\.(png|jpe?g|webp|bmp)$/i);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
      const stem = file.replace(/\.(png|jpe?g|webp|bmp)$/i, '');
      const asset: DiskTextureAsset = {
        id: `tex_${stem}`,
        name: stem.replace(/[_-]+/g, ' '),
        filename: file,
        url: `./textures/${file}`,
        ext,
        sizeBytes: stat.size,
        addedAt: Math.round(stat.mtimeMs),
      };
      assets.push(asset);
      const inferred = inferTextureSlotFromName(file);
      const role = inferTextureRoleFromName(file);
      if (inferred) {
        if (role === 'normal' && !nextNormalSlots[inferred]) {
          nextNormalSlots[inferred] = asset.id;
        } else if (role === 'albedo' && !nextSlots[inferred]) {
          nextSlots[inferred] = asset.id;
        }
      }
      dirty = true;
    }

    const cleanAssets = assets.filter((a) => {
      const f = path.basename(a.filename || a.url || '');
      return Boolean(f && fs.existsSync(path.join(texturesDir, f)));
    });
    if (cleanAssets.length !== assets.length) dirty = true;
    const validIds = new Set(cleanAssets.map((a) => a.id));
    for (const k of TEXTURE_SLOTS) {
      if (nextSlots[k] && !validIds.has(nextSlots[k]!)) {
        delete nextSlots[k];
        dirty = true;
      }
      if (nextNormalSlots[k] && !validIds.has(nextNormalSlots[k]!)) {
        delete nextNormalSlots[k];
        dirty = true;
      }
    }
    const result: DiskTextureManifest = {
      assets: cleanAssets,
      slots: nextSlots,
      normalSlots: nextNormalSlots,
    };
    if (dirty || !fs.existsSync(texturesManifestPath)) {
      fs.writeFileSync(texturesManifestPath, JSON.stringify(result, null, 2), 'utf8');
      syncDistTextures();
    }
    return result;
  };
  const writeDiskTexturesManifest = (m: DiskTextureManifest, changedFilename?: string) => {
    ensureTexturesDir();
    fs.writeFileSync(texturesManifestPath, JSON.stringify(m, null, 2), 'utf8');
    syncDistTextures(changedFilename);
  };

  const commitUploadedTexture = (
    metaIn: Record<string, unknown>,
    detectedExt: '.png' | '.jpg' | '.webp' | '.bmp',
    sizeBytes: number,
    writeDestFile: (destPath: string) => void
  ): { asset: DiskTextureAsset; manifest: DiskTextureManifest } => {
    ensureTexturesDir();
    const manifest = readDiskTexturesManifest();
    const requestedName = typeof metaIn.filename === 'string' ? metaIn.filename : `texture${detectedExt}`;
    let filename = safeTextureFilename(requestedName, detectedExt);
    let dest = resolveSafeTextureFile(filename);
    if (!dest) {
      throw new Error('Invalid texture filename.');
    }
    const stem = filename.replace(/\.(png|jpe?g|webp|bmp)$/i, '');
    const existingAsset = manifest.assets.find((a) => path.basename(a.filename || '') === filename);
    if (existingAsset && !isTextureSlotId(metaIn.slot)) {
      filename = `${stem}_${Date.now().toString(36).slice(-4)}${detectedExt}`;
      dest = resolveSafeTextureFile(filename)!;
    }

    writeDestFile(dest);
    const assetStem = filename.replace(/\.(png|jpe?g|webp|bmp)$/i, '');
    const displayName =
      typeof metaIn.name === 'string' && metaIn.name.trim()
        ? metaIn.name.trim().slice(0, 80)
        : assetStem.replace(/[_-]+/g, ' ');
    const asset: DiskTextureAsset = {
      id: `tex_${assetStem}`,
      name: displayName,
      filename,
      url: `./textures/${filename}`,
      ext: detectedExt.slice(1),
      sizeBytes,
      addedAt: Date.now(),
    };
    manifest.assets = manifest.assets.filter(
      (a) => a.id !== asset.id && path.basename(a.filename || '') !== filename
    );
    manifest.assets.unshift(asset);

    const roleRaw = metaIn.role;
    const role: 'albedo' | 'normal' | 'utility' =
      roleRaw === 'albedo' || roleRaw === 'normal' || roleRaw === 'utility'
        ? roleRaw
        : inferTextureRoleFromName(requestedName);
    const explicitSlot = isTextureSlotId(metaIn.slot) ? metaIn.slot : null;
    const autoSlot = explicitSlot ?? inferTextureSlotFromName(`${requestedName} ${displayName}`);
    if (autoSlot) {
      if (role === 'normal') {
        manifest.normalSlots = manifest.normalSlots ?? {};
        manifest.normalSlots[autoSlot] = asset.id;
      } else if (role === 'albedo') {
        manifest.slots[autoSlot] = asset.id;
      }
    }

    writeDiskTexturesManifest(manifest, filename);
    return { asset, manifest };
  };

  interface TextureChunkSession {
    tmpPath: string;
    metaIn: Record<string, unknown>;
    expectedSize: number;
    receivedBytes: number;
    detectedExt: '.png' | '.jpg' | '.webp' | '.bmp';
    updatedAt: number;
  }
  const activeTextureChunks = new Map<string, TextureChunkSession>();
  const cleanupStaleTextureChunks = () => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    activeTextureChunks.forEach((sess, id) => {
      if (sess.updatedAt < cutoff) {
        try {
          if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
        } catch {
          // ignore
        }
        activeTextureChunks.delete(id);
      }
    });
  };

  app.use('/textures', express.static(texturesDir));
  app.use('/textures', (req, res) => {
    res.status(404).json({ error: `Texture file not found: /textures${req.path}` });
  });

  app.get('/api/textures', (_req, res) => {
    try {
      res.json(readDiskTexturesManifest());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read textures manifest.' });
    }
  });

  app.post('/api/textures/upload/init', (req, res) => {
    try {
      cleanupStaleTextureChunks();
      ensureTexturesDir();
      const body = (req.body ?? {}) as { totalSize?: number; meta?: Record<string, unknown> };
      const totalSize = Number(body.totalSize || 0);
      if (!Number.isFinite(totalSize) || totalSize < 12) {
        res.status(400).json({ error: 'Empty or truncated texture file.' });
        return;
      }
      const uploadId = crypto.randomUUID();
      const tmpPath = path.join(os.tmpdir(), `outer_rim_tex_upload_${uploadId}`);
      fs.writeFileSync(tmpPath, Buffer.alloc(0));
      activeTextureChunks.set(uploadId, {
        tmpPath,
        metaIn: body.meta && typeof body.meta === 'object' ? body.meta : {},
        expectedSize: totalSize,
        receivedBytes: 0,
        detectedExt: '.png',
        updatedAt: Date.now(),
      });
      res.json({ ok: true, uploadId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to initialize texture upload.' });
    }
  });

  app.post(
    '/api/textures/upload/chunk/:uploadId',
    express.raw({ type: () => true, limit: '16mb' }),
    (req, res) => {
      const uploadId = String(req.params.uploadId || '');
      const sess = activeTextureChunks.get(uploadId);
      if (!sess) {
        res.status(404).json({ error: 'Upload session not found or expired.' });
        return;
      }
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: 'Empty texture chunk.' });
          return;
        }
        const rawOffset = req.query.offset;
        const hasExplicitOffset = typeof rawOffset === 'string' && /^\d+$/.test(rawOffset);
        const writeOffset = hasExplicitOffset ? Number(rawOffset) : sess.receivedBytes;
        if (!Number.isSafeInteger(writeOffset) || writeOffset < 0 || writeOffset > sess.expectedSize) {
          res.status(400).json({ error: 'Invalid chunk offset.' });
          return;
        }
        if (writeOffset === 0) {
          const magic = detectTextureMagic(buf);
          if (!magic.ok) {
            try {
              if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
            } catch {
              // ignore
            }
            activeTextureChunks.delete(uploadId);
            res.status(400).json({
              error: 'Unsupported image format. Please upload a valid .png, .jpg, .jpeg, .webp, .bmp, or .zip texture pack.',
            });
            return;
          }
          sess.detectedExt = magic.ext;
        }
        if (hasExplicitOffset) {
          const fd = fs.openSync(sess.tmpPath, 'r+');
          try {
            fs.writeSync(fd, buf, 0, buf.length, writeOffset);
          } finally {
            fs.closeSync(fd);
          }
          sess.receivedBytes = Math.max(sess.receivedBytes, writeOffset + buf.length);
        } else {
          fs.appendFileSync(sess.tmpPath, buf);
          sess.receivedBytes += buf.length;
        }
        sess.updatedAt = Date.now();
        res.json({ ok: true, receivedBytes: sess.receivedBytes });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to write texture chunk.' });
      }
    }
  );

  app.post('/api/textures/upload/complete/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeTextureChunks.get(uploadId);
    if (!sess) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }
    try {
      if (!fs.existsSync(sess.tmpPath)) {
        activeTextureChunks.delete(uploadId);
        res.status(400).json({ error: 'Uploaded temp texture file missing.' });
        return;
      }
      const stat = fs.statSync(sess.tmpPath);
      if (stat.size < 12 || stat.size !== sess.expectedSize) {
        fs.unlinkSync(sess.tmpPath);
        activeTextureChunks.delete(uploadId);
        res.status(400).json({
          error: `Texture upload size mismatch (${stat.size} of ${sess.expectedSize} bytes received).`,
        });
        return;
      }
      const result = commitUploadedTexture(sess.metaIn, sess.detectedExt, stat.size, (destPath) => {
        try {
          fs.renameSync(sess.tmpPath, destPath);
        } catch {
          fs.copyFileSync(sess.tmpPath, destPath);
          fs.unlinkSync(sess.tmpPath);
        }
      });
      activeTextureChunks.delete(uploadId);
      res.json({ ok: true, ...result });
    } catch (err) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeTextureChunks.delete(uploadId);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to finalize texture upload.' });
    }
  });

  app.delete('/api/textures/upload/chunk/:uploadId', (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeTextureChunks.get(uploadId);
    if (sess) {
      try {
        if (fs.existsSync(sess.tmpPath)) fs.unlinkSync(sess.tmpPath);
      } catch {
        // ignore
      }
      activeTextureChunks.delete(uploadId);
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/textures/upload',
    express.raw({ type: () => true, limit: '512mb' }),
    (req, res) => {
      try {
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length < 12) {
          res.status(400).json({ error: 'Empty or truncated image file.' });
          return;
        }
        const rawHeader = typeof req.headers['x-texture-meta'] === 'string' ? req.headers['x-texture-meta'] : '{}';
        let metaIn: Record<string, unknown> = {};
        try {
          metaIn = JSON.parse(decodeURIComponent(rawHeader)) as Record<string, unknown>;
        } catch {
          metaIn = {};
        }

        // Fallback: if a .zip archive was posted directly, extract valid image entries server-side
        const isZip = buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);
        if (isZip) {
          const unzipped = unzipSync(new Uint8Array(buf));
          let firstResult: { asset: DiskTextureAsset; manifest: DiskTextureManifest } | null = null;
          const keys = Object.keys(unzipped).sort();
          for (const entryPath of keys) {
            const base = path.basename(entryPath);
            if (!base || entryPath.endsWith('/') || entryPath.includes('__MACOSX/') || base.startsWith('._')) continue;
            const entryBuf = Buffer.from(unzipped[entryPath]);
            const entryMagic = detectTextureMagic(entryBuf);
            if (!entryMagic.ok) continue;
            const role = inferTextureRoleFromName(base);
            const entryRes = commitUploadedTexture(
              {
                filename: base,
                name: base.replace(/\.(png|jpe?g|webp|bmp)$/i, ''),
                slot: metaIn.slot,
                role,
              },
              entryMagic.ext,
              entryBuf.length,
              (destPath) => fs.writeFileSync(destPath, entryBuf)
            );
            if (!firstResult || role === 'albedo') {
              firstResult = entryRes;
            }
          }
          if (!firstResult) {
            res.status(400).json({
              error: 'No .png, .jpg, .jpeg, .webp, or .bmp texture images were found inside that .zip file.',
            });
            return;
          }
          res.json({ ok: true, asset: firstResult.asset, manifest: readDiskTexturesManifest() });
          return;
        }

        const magic = detectTextureMagic(buf);
        if (!magic.ok) {
          res.status(400).json({
            error: 'Unsupported image format. Please upload a valid .png, .jpg, .jpeg, .webp, .bmp, or .zip texture pack.',
          });
          return;
        }

        const result = commitUploadedTexture(metaIn, magic.ext, buf.length, (destPath) => {
          fs.writeFileSync(destPath, buf);
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save texture file.' });
      }
    }
  );

  app.put('/api/textures/slot', (req, res) => {
    try {
      const slot = req.body?.slot;
      const assetId = req.body?.assetId;
      if (!isTextureSlotId(slot)) {
        res.status(400).json({ error: 'Invalid texture slot.' });
        return;
      }
      const manifest = readDiskTexturesManifest();
      if (assetId === null || assetId === '' || assetId === undefined) {
        delete manifest.slots[slot];
        if (manifest.normalSlots) delete manifest.normalSlots[slot];
      } else if (typeof assetId === 'string') {
        const exists = manifest.assets.some((a) => a.id === assetId);
        if (!exists) {
          res.status(404).json({ error: 'Texture asset not found.' });
          return;
        }
        manifest.slots[slot] = assetId;
      }
      writeDiskTexturesManifest(manifest);
      res.json({ ok: true, manifest });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update texture slot.' });
    }
  });

  app.delete('/api/textures/:id', (req, res) => {
    try {
      const id = String(req.params.id || '');
      const manifest = readDiskTexturesManifest();
      const idx = manifest.assets.findIndex((a) => a.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Texture not found.' });
        return;
      }
      const removed = manifest.assets[idx];
      const filePath = resolveSafeTextureFile(removed.filename || removed.url || '');
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (filePath) {
        const distFile = path.join(distTexturesDir, path.basename(filePath));
        if (fs.existsSync(distFile)) {
          try {
            fs.unlinkSync(distFile);
          } catch {
            // ignore
          }
        }
      }
      manifest.assets.splice(idx, 1);
      for (const k of TEXTURE_SLOTS) {
        if (manifest.slots[k] === id) {
          delete manifest.slots[k];
        }
        if (manifest.normalSlots?.[k] === id) {
          delete manifest.normalSlots[k];
        }
      }
      writeDiskTexturesManifest(manifest);
      res.json({ ok: true, manifest });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete texture.' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }
    const protocol = req.headers['sec-websocket-protocol'];
    const isViteWs = !isProd && (protocol === 'vite-hmr' || protocol === 'vite-ping');
    if (!isViteWs) {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    const playerId = crypto.randomUUID().slice(0, 12);
    socketsByPlayer.set(playerId, ws);

    ws.on('message', (rawBuf) => {
      let msg: ClientMessage | null = null;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientMessage;
      } catch {
        deliverToPlayer(playerId, { type: 'room:error', message: 'Invalid JSON payload.' });
        return;
      }
      handleClientMessage(playerId, msg);
    });

    ws.on('close', () => {
      handleDisconnect(playerId);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[OuterRimServer] Listening on http://0.0.0.0:${PORT} (WebSocket /ws + HTTP /api/mp fallback)`);
  });
}

startServer().catch((err) => {
  console.error('[OuterRimServer] Fatal error:', err);
  process.exit(1);
});
