import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DEFAULT_CLASS_ID, isValidClassId, type ClassId } from './classes';
import { sanitizeCompanionDroid, type CompanionDroidConfig } from './droids';
import {
  getGuildLevelInfo,
  isValidOuterRimFactionId,
  makeGuildSlugId,
  sanitizeFactionStanding,
  sanitizeGuildLogMessage,
  sanitizeGuildMotto,
  sanitizeGuildName,
  sanitizeGuildTag,
  type FactionStandingState,
  type GuildLogEntry,
  type GuildLogKind,
  type GuildMemberRecord,
  type GuildRecord,
  type GuildRole,
  type OuterRimFactionId,
} from './factions';
import { sanitizeDisplayName, type SyncZoneId } from './multiplayerProtocol';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface CloudSavePayload {
  zone: SyncZoneId;
  playerPos: [number, number, number];
  playerYaw: number;
  classId: ClassId;
  playerName: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  energyRegenBonus: number;
  credits: number;
  questStage: number;
  droidQuestStage: number;
  companionDroid: CompanionDroidConfig | null;
  discoveredMosEspa: boolean;
  discoveredDistricts: string[];
  dayTime: number;
  inventory: { id: string; qty: number }[];
  defeatedEnemies: string[];
  lootedCrates: string[];
  factionStanding?: FactionStandingState;
  guildId?: string | null;
  guildTag?: string | null;
  carkoonBountyStage?: number;
  savedAt: string;
}

export interface TimeTrialLeaderboardEntry {
  ownerId: string;
  callsign: string;
  vehicleKind: 'landspeeder' | 'swoop';
  timeMs: number;
  jawaTuned: boolean;
}

export interface CloudAccountSummary {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

const VALID_ZONES = new Set<SyncZoneId>([
  'cantina',
  'spaceport',
  'jundland',
  'mos_espa',
  'wattos_shop',
  'mos_espa_cantina',
  'mos_espa_armory',
  'casino',
  'jabbas_palace',
  'player_house',
]);
const CALLSIGN_REGEX = /^[a-zA-Z0-9 _'-]+$/;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let connectionTested = false;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!appInstance) {
    appInstance = initializeApp(firebaseConfig);
    if (typeof window !== 'undefined') {
      try {
        dbInstance = initializeFirestore(
          appInstance,
          {
            experimentalAutoDetectLongPolling: true,
            experimentalLongPollingOptions: { timeoutSeconds: 30 },
          },
          firebaseConfig.firestoreDatabaseId
        );
      } catch {
        dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
      }
    } else {
      dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
    }
    authInstance = getAuth(appInstance);
  }
  return { app: appInstance, auth: authInstance!, db: dbInstance! };
}

export function isCapacitorNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
    return true;
  }
  const proto = window.location.protocol;
  if (proto === 'capacitor:' || proto === 'file:') {
    return true;
  }
  return false;
}

export function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isCapacitorNativeApp()) return true;
  const ua = navigator.userAgent || '';
  return /; wv\)/i.test(ua);
}

export function formatFirebaseAuthError(error: unknown): string {
  const errObj = error as { code?: unknown; message?: unknown } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(error || 'Sign-in failed.');
  const host = typeof window !== 'undefined' ? window.location.hostname || window.location.origin : '';

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${host}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by the browser. Allow popups or try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error contacting Google Sign-In. Check your connection and try again.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    rawMessage.toLowerCase().includes('disallowed_useragent')
  ) {
    return 'Google blocks web sign-in inside embedded Android WebViews. Open the web version in Chrome/Safari to sign in.';
  }
  if (rawMessage.includes('Google blocks web sign-in')) {
    return rawMessage;
  }
  return code ? `${rawMessage} (${code})` : rawMessage;
}

export function getFirebaseAuth(): Auth {
  return ensureFirebase().auth;
}

export function getFirebaseDb(): Firestore {
  return ensureFirebase().db;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentAuth = authInstance;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentAuth?.currentUser?.uid,
      email: currentAuth?.currentUser?.email,
      emailVerified: currentAuth?.currentUser?.emailVerified,
      isAnonymous: currentAuth?.currentUser?.isAnonymous,
      tenantId: currentAuth?.currentUser?.tenantId,
      providerInfo:
        currentAuth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (typeof window !== 'undefined') {
      const onOnline = () => {
        window.removeEventListener('online', onOnline);
        void testFirestoreConnection();
      };
      window.addEventListener('online', onOnline, { once: true });
    }
    return;
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVisible);
        void testFirestoreConnection();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return;
  }
  connectionTested = true;
  const { db } = ensureFirebase();
  const attemptProbe = () => getDocFromServer(doc(db, 'test', 'connection'));
  const isTransientOrOffline = (err: unknown): { offlineMsg: boolean; unavailable: boolean } => {
    const msg = err instanceof Error ? err.message : String(err || '');
    const code = (err as { code?: unknown } | null)?.code;
    return {
      offlineMsg: msg.includes('the client is offline'),
      unavailable: code === 'unavailable',
    };
  };

  // Wait until initial synchronous Three.js world build has painted so the main thread
  // does not starve the first Firestore handshake on mobile devices.
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
    });
  }
  await new Promise((r) => setTimeout(r, 2500));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    connectionTested = false;
    return;
  }

  const delays = [2500, 5000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      await attemptProbe();
      return;
    } catch (error) {
      const { offlineMsg, unavailable } = isTransientOrOffline(error);
      if (!offlineMsg && !unavailable) {
        // Reaching server rules (e.g. permission-denied) confirms Firestore backend connectivity
        return;
      }
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          connectionTested = false;
          return;
        }
        continue;
      }
      if (offlineMsg) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

export function subscribeAuthState(
  onChange: (user: User | null) => void
): () => void {
  const { auth } = ensureFirebase();
  void testFirestoreConnection();
  return onAuthStateChanged(auth, onChange);
}

export async function consumeRedirectAuthResult(): Promise<{
  user: User | null;
  error: string | null;
}> {
  return { user: null, error: null };
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  if (isEmbeddedWebView()) {
    throw new Error(
      'Google blocks web sign-in inside the Android APK WebView (403 disallowed_useragent). Open the web build in Chrome to sign in, or configure native Google Sign-In for Android.'
    );
  }
  const { auth } = ensureFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error));
  }
}

export async function signOutCloudAccount(): Promise<void> {
  const { auth } = ensureFirebase();
  await signOut(auth);
}

function sanitizeCallsignForRules(raw: unknown): string {
  const base = sanitizeDisplayName(raw);
  const filtered = base.replace(/[^a-zA-Z0-9 _'-]/g, '').trim().slice(0, 16);
  if (filtered.length >= 1 && CALLSIGN_REGEX.test(filtered)) {
    return filtered;
  }
  return 'Spacer';
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeSaveForCloud(raw: CloudSavePayload, uid: string) {
  const safeZone: SyncZoneId = VALID_ZONES.has(raw.zone) ? raw.zone : 'cantina';
  const safeClass: ClassId = isValidClassId(raw.classId) ? raw.classId : DEFAULT_CLASS_ID;
  const posX = clampNum(raw.playerPos?.[0], 0, -2500, 2500);
  const posY = clampNum(raw.playerPos?.[1], 0, -200, 500);
  const posZ = clampNum(raw.playerPos?.[2], 0, -2500, 2500);
  const yaw = clampNum(raw.playerYaw, 0, -100, 100);
  const maxHp = Math.round(clampNum(raw.maxHp, 100, 50, 500));
  const hp = Math.round(clampNum(raw.hp, maxHp, 0, maxHp));
  const maxEnergy = Math.round(clampNum(raw.maxEnergy, 100, 50, 500));
  const energy = Math.round(clampNum(raw.energy, maxEnergy, 0, maxEnergy));
  const energyRegenBonus = clampNum(raw.energyRegenBonus, 0, 0, 50);
  const credits = Math.round(clampNum(raw.credits, 80, 0, 100000000));
  const questStage = Math.round(clampNum(raw.questStage, 0, 0, 10));
  const droidQuestStage = Math.round(clampNum(raw.droidQuestStage, 0, 0, 10));
  const dayTime = clampNum(raw.dayTime, 0.35, 0, 1);

  const safeDistricts = Array.isArray(raw.discoveredDistricts)
    ? raw.discoveredDistricts
        .filter((d): d is string => typeof d === 'string' && d.length > 0 && d.length <= 48)
        .slice(0, 24)
    : ['cantina_courtyard'];

  const safeInventory = Array.isArray(raw.inventory)
    ? raw.inventory
        .filter((item) => item && typeof item.id === 'string' && item.id.length > 0)
        .slice(0, 64)
        .map((item) => ({
          id: String(item.id).slice(0, 48),
          qty: Math.max(1, Math.min(999, Math.round(Number(item.qty) || 1))),
        }))
    : [];

  const safeEnemies = Array.isArray(raw.defeatedEnemies)
    ? raw.defeatedEnemies
        .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 48)
        .slice(0, 64)
    : [];

  const safeCrates = Array.isArray(raw.lootedCrates)
    ? raw.lootedCrates
        .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 48)
        .slice(0, 64)
    : [];

  const factionStanding = sanitizeFactionStanding(raw.factionStanding);
  const safeGuildId =
    typeof raw.guildId === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(raw.guildId)
      ? raw.guildId
      : null;
  const safeGuildTag =
    typeof raw.guildTag === 'string' && /^[A-Z0-9]{2,4}$/.test(raw.guildTag)
      ? raw.guildTag
      : null;

  return {
    ownerId: uid,
    callsign: sanitizeCallsignForRules(raw.playerName),
    classId: safeClass,
    zone: safeZone,
    playerPos: [posX, posY, posZ] as [number, number, number],
    playerYaw: yaw,
    hp,
    maxHp,
    energy,
    maxEnergy,
    energyRegenBonus,
    credits,
    questStage,
    droidQuestStage,
    companionDroid: sanitizeCompanionDroid(raw.companionDroid) ?? null,
    discoveredMosEspa: Boolean(raw.discoveredMosEspa),
    discoveredDistricts: safeDistricts,
    dayTime,
    inventory: safeInventory,
    defeatedEnemies: safeEnemies,
    lootedCrates: safeCrates,
    factionStanding,
    guildId: safeGuildId,
    guildTag: safeGuildTag,
    carkoonBountyStage: Math.round(clampNum(raw.carkoonBountyStage, 0, 0, 5)),
    clientSavedAt: String(raw.savedAt || new Date().toLocaleTimeString()).slice(0, 40),
  };
}

export async function syncPrivateAccountRecord(user: User): Promise<void> {
  const { db } = ensureFirebase();
  const path = `users/${user.uid}/private/account`;
  const ref = doc(db, 'users', user.uid, 'private', 'account');
  const payload = {
    ownerId: user.uid,
    email: String(user.email || '').slice(0, 256),
    displayName: String(user.displayName || 'Spacer').slice(0, 80),
  };
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      try {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (createErr) {
        const code = (createErr as { code?: unknown } | null)?.code;
        if (code === 'permission-denied' || code === 'already-exists') {
          await updateDoc(ref, {
            email: payload.email,
            displayName: payload.displayName,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw createErr;
        }
      }
    } else {
      await updateDoc(ref, {
        email: payload.email,
        displayName: payload.displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudCharacterProfile(
  uid: string
): Promise<CloudSavePayload | null> {
  const { db } = ensureFirebase();
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      zone: VALID_ZONES.has(d.zone) ? d.zone : 'cantina',
      playerPos:
        Array.isArray(d.playerPos) && d.playerPos.length === 3
          ? [Number(d.playerPos[0]) || 0, Number(d.playerPos[1]) || 0, Number(d.playerPos[2]) || 0]
          : [0, 0, 5.5],
      playerYaw: Number(d.playerYaw) || 0,
      classId: isValidClassId(d.classId) ? d.classId : DEFAULT_CLASS_ID,
      playerName: sanitizeDisplayName(d.callsign),
      hp: Number(d.hp) || 100,
      maxHp: Number(d.maxHp) || 100,
      energy: Number(d.energy) || 100,
      maxEnergy: Number(d.maxEnergy) || 100,
      energyRegenBonus: Number(d.energyRegenBonus) || 0,
      credits: Number(d.credits) ?? 80,
      questStage: Number(d.questStage) || 0,
      droidQuestStage: Number(d.droidQuestStage) || 0,
      companionDroid: sanitizeCompanionDroid(d.companionDroid) ?? null,
      discoveredMosEspa: Boolean(d.discoveredMosEspa),
      discoveredDistricts: Array.isArray(d.discoveredDistricts)
        ? d.discoveredDistricts.map(String)
        : ['cantina_courtyard'],
      dayTime: typeof d.dayTime === 'number' ? d.dayTime : 0.35,
      inventory: Array.isArray(d.inventory)
        ? d.inventory.map((i: { id?: unknown; qty?: unknown }) => ({
            id: String(i.id || ''),
            qty: Number(i.qty) || 1,
          }))
        : [],
      defeatedEnemies: Array.isArray(d.defeatedEnemies) ? d.defeatedEnemies.map(String) : [],
      lootedCrates: Array.isArray(d.lootedCrates) ? d.lootedCrates.map(String) : [],
      factionStanding: sanitizeFactionStanding(d.factionStanding),
      guildId: typeof d.guildId === 'string' && d.guildId.length >= 3 ? d.guildId : null,
      guildTag: typeof d.guildTag === 'string' && d.guildTag.length >= 2 ? d.guildTag : null,
      carkoonBountyStage: typeof d.carkoonBountyStage === 'number' ? d.carkoonBountyStage : 0,
      savedAt: typeof d.clientSavedAt === 'string' ? d.clientSavedAt : 'Cloud Save',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudCharacterProfile(
  uid: string,
  save: CloudSavePayload,
  profileExists?: boolean
): Promise<boolean> {
  const { db } = ensureFirebase();
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const sanitized = sanitizeSaveForCloud(save, uid);
  const { ownerId: _ignoredOwner, ...updatable } = sanitized;
  let resolvedOp: OperationType = existsFallbackOp(profileExists);
  try {
    // Only trust profileExists === true directly; verify false/undefined against server/cache
    let exists = profileExists === true;
    if (!exists) {
      const snap = await getDoc(ref);
      exists = snap.exists();
    }
    if (!exists) {
      resolvedOp = OperationType.CREATE;
      try {
        await setDoc(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (createErr) {
        // If doc already existed on server (stale offline cache), update without touching immutable createdAt/ownerId
        const code = (createErr as { code?: unknown } | null)?.code;
        if (code === 'permission-denied' || code === 'already-exists') {
          resolvedOp = OperationType.UPDATE;
          await updateDoc(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
          return true;
        }
        throw createErr;
      }
    }
    resolvedOp = OperationType.UPDATE;
    try {
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (updErr) {
      const code = (updErr as { code?: unknown } | null)?.code;
      if (code === 'not-found') {
        resolvedOp = OperationType.CREATE;
        await setDoc(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      }
      throw updErr;
    }
  } catch (error) {
    handleFirestoreError(error, resolvedOp, path);
  }
}

function existsFallbackOp(exists?: boolean): OperationType {
  return exists === false ? OperationType.CREATE : OperationType.UPDATE;
}

function getTimeTrialCollection(kind: 'landspeeder' | 'swoop'): 'timeTrialLandspeeder' | 'timeTrialSwoop' {
  return kind === 'swoop' ? 'timeTrialSwoop' : 'timeTrialLandspeeder';
}

export async function fetchTimeTrialLeaderboard(
  vehicleKind: 'landspeeder' | 'swoop',
  maxEntries = 15
): Promise<TimeTrialLeaderboardEntry[]> {
  const { db } = ensureFirebase();
  const colName = getTimeTrialCollection(vehicleKind);
  const capped = Math.max(1, Math.min(25, Math.round(maxEntries)));
  try {
    const q = query(
      collection(db, colName),
      where('timeMs', '>=', 15000),
      where('timeMs', '<=', 600000),
      orderBy('timeMs', 'asc'),
      limit(capped)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ownerId: String(d.ownerId || docSnap.id),
        callsign: sanitizeCallsignForRules(d.callsign),
        vehicleKind: d.vehicleKind === 'swoop' ? 'swoop' : 'landspeeder',
        timeMs: Math.round(clampNum(d.timeMs, 600000, 15000, 600000)),
        jawaTuned: Boolean(d.jawaTuned),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function submitTimeTrialRun(params: {
  uid: string;
  callsign: string;
  vehicleKind: 'landspeeder' | 'swoop';
  timeMs: number;
  jawaTuned: boolean;
}): Promise<{ saved: boolean; isNewBest: boolean; previousBestMs: number | null }> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || user.uid !== params.uid || !user.emailVerified) {
    return { saved: false, isNewBest: false, previousBestMs: null };
  }
  const safeMs = Math.round(clampNum(params.timeMs, 600000, 15000, 600000));
  const colName = getTimeTrialCollection(params.vehicleKind);
  const path = `${colName}/${params.uid}`;
  const ref = doc(db, colName, params.uid);
  const safeCallsign = sanitizeCallsignForRules(params.callsign);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: params.uid,
        callsign: safeCallsign,
        vehicleKind: params.vehicleKind,
        timeMs: safeMs,
        jawaTuned: Boolean(params.jawaTuned),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { saved: true, isNewBest: true, previousBestMs: null };
    }
    const existingMs = Number(snap.data()?.timeMs);
    const prevBest = Number.isFinite(existingMs) ? existingMs : null;
    if (prevBest !== null && safeMs >= prevBest) {
      return { saved: false, isNewBest: false, previousBestMs: prevBest };
    }
    await updateDoc(ref, {
      callsign: safeCallsign,
      timeMs: safeMs,
      jawaTuned: Boolean(params.jawaTuned),
      updatedAt: serverTimestamp(),
    });
    return { saved: true, isNewBest: true, previousBestMs: prevBest };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// CLOUD GUILDS (FIRESTORE) — PUBLIC DIRECTORY, ROSTER, TREASURY & BULLETIN
// ============================================================================

function toMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function mapDocToGuildRecord(guildId: string, d: Record<string, unknown>): GuildRecord {
  const xp = Math.max(0, Math.min(1000000, Math.round(Number(d.xp) || 0)));
  return {
    guildId,
    name: sanitizeGuildName(d.name) || 'Outer Rim Guild',
    tag: sanitizeGuildTag(d.tag) || 'RIM',
    motto: sanitizeGuildMotto(d.motto),
    factionId: isValidOuterRimFactionId(d.factionId) ? d.factionId : 'guild',
    leaderId: String(d.leaderId || ''),
    leaderName: sanitizeCallsignForRules(d.leaderName),
    isPublic: Boolean(d.isPublic),
    level: Math.max(1, Math.min(10, Math.round(Number(d.level) || getGuildLevelInfo(xp).level))),
    xp,
    treasuryCredits: Math.max(0, Math.round(Number(d.treasuryCredits) || 0)),
    memberCount: Math.max(1, Math.min(50, Math.round(Number(d.memberCount) || 1))),
    isPreset: false,
    updatedAtMs: toMs(d.updatedAt),
  };
}

export async function listPublicCloudGuilds(maxEntries = 20): Promise<GuildRecord[]> {
  const { db } = ensureFirebase();
  const capped = Math.max(1, Math.min(25, Math.round(maxEntries)));
  try {
    const q = query(
      collection(db, 'guilds'),
      where('isPublic', '==', true),
      limit(capped)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapDocToGuildRecord(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => b.xp - a.xp || b.memberCount - a.memberCount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guilds');
  }
}

export async function loadCloudGuildDetails(guildId: string): Promise<{
  guild: GuildRecord;
  members: GuildMemberRecord[];
  logs: GuildLogEntry[];
} | null> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !/^[a-zA-Z0-9_-]{3,64}$/.test(guildId)) {
    return null;
  }
  const guildPath = `guilds/${guildId}`;
  try {
    const gSnap = await getDoc(doc(db, 'guilds', guildId));
    if (!gSnap.exists()) return null;
    const guild = mapDocToGuildRecord(gSnap.id, gSnap.data() as Record<string, unknown>);

    const [membersSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(db, 'guilds', guildId, 'members'), limit(50))),
      getDocs(query(collection(db, 'guilds', guildId, 'logs'), orderBy('createdAt', 'desc'), limit(20))),
    ]);

    const members: GuildMemberRecord[] = membersSnap.docs
      .map((mSnap) => {
        const d = mSnap.data();
        const role: GuildRole =
          d.role === 'leader' || d.role === 'officer' ? d.role : 'member';
        return {
          memberId: String(d.memberId || mSnap.id),
          guildId,
          callsign: sanitizeCallsignForRules(d.callsign),
          classId: isValidClassId(d.classId) ? d.classId : DEFAULT_CLASS_ID,
          role,
          contributionXp: Math.max(0, Math.round(Number(d.contributionXp) || 0)),
          donatedCredits: Math.max(0, Math.round(Number(d.donatedCredits) || 0)),
          joinedAtMs: toMs(d.joinedAt),
        };
      })
      .sort((a, b) => {
        const rankOrder = { leader: 0, officer: 1, member: 2 };
        return rankOrder[a.role] - rankOrder[b.role] || b.contributionXp - a.contributionXp;
      });

    const logs: GuildLogEntry[] = logsSnap.docs.map((lSnap) => {
      const d = lSnap.data();
      const kind: GuildLogKind =
        d.kind === 'announcement' || d.kind === 'donation' || d.kind === 'milestone'
          ? d.kind
          : 'join';
      return {
        id: lSnap.id,
        guildId,
        authorId: String(d.authorId || ''),
        authorName: sanitizeCallsignForRules(d.authorName),
        kind,
        message: sanitizeGuildLogMessage(d.message),
        createdAtMs: toMs(d.createdAt),
      };
    });

    return { guild, members, logs };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, guildPath);
  }
}

export async function createCloudGuild(params: {
  name: string;
  tag: string;
  motto: string;
  factionId: OuterRimFactionId;
  isPublic: boolean;
  leaderCallsign: string;
  leaderClassId: ClassId;
}): Promise<{ guild: GuildRecord; members: GuildMemberRecord[]; logs: GuildLogEntry[] }> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to found a Cloud Guild.');
  }
  const cleanName = sanitizeGuildName(params.name);
  const cleanTag = sanitizeGuildTag(params.tag);
  const cleanMotto = sanitizeGuildMotto(params.motto);
  const cleanCallsign = sanitizeCallsignForRules(params.leaderCallsign);
  if (cleanName.length < 3) throw new Error('Guild name must be 3–28 letters or numbers.');
  if (cleanTag.length < 2) throw new Error('Guild tag must be 2–4 uppercase letters/numbers.');

  const guildId = makeGuildSlugId(cleanTag);
  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', user.uid);
  const logId = `log_init_${Date.now().toString(36)}`;
  const logRef = doc(db, 'guilds', guildId, 'logs', logId);

  try {
    const batch = writeBatch(db);
    batch.set(guildRef, {
      guildId,
      name: cleanName,
      tag: cleanTag,
      motto: cleanMotto,
      factionId: params.factionId,
      leaderId: user.uid,
      leaderName: cleanCallsign,
      isPublic: Boolean(params.isPublic),
      level: 1,
      xp: 0,
      treasuryCredits: 0,
      memberCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      memberId: user.uid,
      guildId,
      callsign: cleanCallsign,
      classId: isValidClassId(params.leaderClassId) ? params.leaderClassId : DEFAULT_CLASS_ID,
      role: 'leader',
      contributionXp: 0,
      donatedCredits: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(logRef, {
      guildId,
      authorId: user.uid,
      authorName: cleanCallsign,
      kind: 'milestone',
      message: `${cleanCallsign} founded [${cleanTag}] ${cleanName}!`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const now = Date.now();
    return {
      guild: {
        guildId,
        name: cleanName,
        tag: cleanTag,
        motto: cleanMotto,
        factionId: params.factionId,
        leaderId: user.uid,
        leaderName: cleanCallsign,
        isPublic: Boolean(params.isPublic),
        level: 1,
        xp: 0,
        treasuryCredits: 0,
        memberCount: 1,
        isPreset: false,
        updatedAtMs: now,
      },
      members: [
        {
          memberId: user.uid,
          guildId,
          callsign: cleanCallsign,
          classId: params.leaderClassId,
          role: 'leader',
          contributionXp: 0,
          donatedCredits: 0,
          joinedAtMs: now,
        },
      ],
      logs: [
        {
          id: logId,
          guildId,
          authorId: user.uid,
          authorName: cleanCallsign,
          kind: 'milestone',
          message: `${cleanCallsign} founded [${cleanTag}] ${cleanName}!`,
          createdAtMs: now,
        },
      ],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `guilds/${guildId}`);
  }
}

export async function joinCloudGuild(params: {
  guildId: string;
  callsign: string;
  classId: ClassId;
}): Promise<{ guild: GuildRecord; members: GuildMemberRecord[]; logs: GuildLogEntry[] }> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to join a Cloud Guild.');
  }
  const guildId = params.guildId.trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(guildId)) {
    throw new Error('Invalid Guild ID format.');
  }
  const cleanCallsign = sanitizeCallsignForRules(params.callsign);
  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', user.uid);

  try {
    const gSnap = await getDoc(guildRef);
    if (!gSnap.exists()) throw new Error('Guild charter not found.');
    const gData = gSnap.data() as Record<string, unknown>;
    if (!gData.isPublic) throw new Error('This guild is currently invite-only.');
    const curCount = Math.max(1, Math.round(Number(gData.memberCount) || 1));
    if (curCount >= 50) throw new Error('This guild has reached its 50-member cap.');

    const existingMember = await getDoc(memberRef).catch(() => null);
    if (!existingMember || !existingMember.exists()) {
      const logId = `log_join_${Date.now().toString(36)}`;
      const batch = writeBatch(db);
      batch.set(memberRef, {
        memberId: user.uid,
        guildId,
        callsign: cleanCallsign,
        classId: isValidClassId(params.classId) ? params.classId : DEFAULT_CLASS_ID,
        role: 'member',
        contributionXp: 0,
        donatedCredits: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(guildRef, {
        memberCount: curCount + 1,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'guilds', guildId, 'logs', logId), {
        guildId,
        authorId: user.uid,
        authorName: cleanCallsign,
        kind: 'join',
        message: `${cleanCallsign} joined the guild roster.`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    }
    const details = await loadCloudGuildDetails(guildId);
    if (!details) throw new Error('Failed to load guild roster after joining.');
    return details;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `guilds/${guildId}`);
  }
}

export async function leaveCloudGuild(guildId: string): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', user.uid);
  try {
    const gSnap = await getDoc(guildRef);
    if (!gSnap.exists()) return;
    const gData = gSnap.data() as Record<string, unknown>;
    if (gData.leaderId === user.uid) {
      throw new Error('Guild leaders must disband the guild instead of leaving.');
    }
    const curCount = Math.max(2, Math.round(Number(gData.memberCount) || 2));
    const batch = writeBatch(db);
    batch.delete(memberRef);
    batch.update(guildRef, {
      memberCount: Math.max(1, curCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guilds/${guildId}/members/${user.uid}`);
  }
}

export async function disbandCloudGuild(guildId: string): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', user.uid);
  try {
    await deleteDoc(memberRef).catch(() => {});
    await deleteDoc(guildRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guilds/${guildId}`);
  }
}

export async function contributeToCloudGuild(params: {
  guildId: string;
  callsign: string;
  classId: ClassId;
  addXp: number;
  addCredits: number;
  logMessage?: string;
}): Promise<{ guild: GuildRecord; members: GuildMemberRecord[]; logs: GuildLogEntry[] } | null> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const guildRef = doc(db, 'guilds', params.guildId);
  const memberRef = doc(db, 'guilds', params.guildId, 'members', user.uid);
  const safeAddXp = Math.max(0, Math.min(5000, Math.round(params.addXp)));
  const safeAddCr = Math.max(0, Math.min(100000, Math.round(params.addCredits)));
  const cleanCallsign = sanitizeCallsignForRules(params.callsign);

  try {
    const [gSnap, mSnap] = await Promise.all([getDoc(guildRef), getDoc(memberRef)]);
    if (!gSnap.exists() || !mSnap.exists()) return null;
    const gData = gSnap.data() as Record<string, unknown>;
    const mData = mSnap.data() as Record<string, unknown>;
    const nextXp = Math.min(1000000, Math.max(0, Math.round(Number(gData.xp) || 0)) + safeAddXp);
    const nextLevel = getGuildLevelInfo(nextXp).level;
    const nextTreasury = Math.min(
      100000000,
      Math.max(0, Math.round(Number(gData.treasuryCredits) || 0)) + safeAddCr
    );
    const nextMemberXp = Math.min(
      1000000,
      Math.max(0, Math.round(Number(mData.contributionXp) || 0)) + safeAddXp
    );
    const nextMemberCr = Math.min(
      100000000,
      Math.max(0, Math.round(Number(mData.donatedCredits) || 0)) + safeAddCr
    );

    const batch = writeBatch(db);
    batch.update(guildRef, {
      xp: nextXp,
      level: nextLevel,
      treasuryCredits: nextTreasury,
      updatedAt: serverTimestamp(),
    });
    batch.update(memberRef, {
      callsign: cleanCallsign,
      classId: isValidClassId(params.classId) ? params.classId : DEFAULT_CLASS_ID,
      contributionXp: nextMemberXp,
      donatedCredits: nextMemberCr,
      updatedAt: serverTimestamp(),
    });
    if (params.logMessage) {
      const msg = sanitizeGuildLogMessage(params.logMessage);
      if (msg) {
        const logId = `log_contrib_${Date.now().toString(36)}`;
        batch.set(doc(db, 'guilds', params.guildId, 'logs', logId), {
          guildId: params.guildId,
          authorId: user.uid,
          authorName: cleanCallsign,
          kind: safeAddCr > 0 ? 'donation' : 'milestone',
          message: msg,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return await loadCloudGuildDetails(params.guildId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guilds/${params.guildId}`);
  }
}

export async function postCloudGuildAnnouncement(params: {
  guildId: string;
  callsign: string;
  message: string;
}): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const cleanMsg = sanitizeGuildLogMessage(params.message);
  if (!cleanMsg) return;
  const logId = `log_msg_${Date.now().toString(36)}`;
  const path = `guilds/${params.guildId}/logs/${logId}`;
  try {
    await setDoc(doc(db, 'guilds', params.guildId, 'logs', logId), {
      guildId: params.guildId,
      authorId: user.uid,
      authorName: sanitizeCallsignForRules(params.callsign),
      kind: 'announcement',
      message: cleanMsg,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudGuildCharter(params: {
  guildId: string;
  name: string;
  motto: string;
  factionId: OuterRimFactionId;
  isPublic: boolean;
}): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `guilds/${params.guildId}`;
  try {
    await updateDoc(doc(db, 'guilds', params.guildId), {
      name: sanitizeGuildName(params.name),
      motto: sanitizeGuildMotto(params.motto),
      factionId: params.factionId,
      isPublic: Boolean(params.isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setCloudGuildMemberRole(
  guildId: string,
  targetMemberId: string,
  nextRole: 'officer' | 'member'
): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `guilds/${guildId}/members/${targetMemberId}`;
  try {
    await updateDoc(doc(db, 'guilds', guildId, 'members', targetMemberId), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function kickCloudGuildMember(guildId: string, targetMemberId: string): Promise<void> {
  const { auth, db } = ensureFirebase();
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const guildRef = doc(db, 'guilds', guildId);
  const memberRef = doc(db, 'guilds', guildId, 'members', targetMemberId);
  try {
    const gSnap = await getDoc(guildRef);
    if (!gSnap.exists()) return;
    const curCount = Math.max(2, Math.round(Number(gSnap.data().memberCount) || 2));
    const batch = writeBatch(db);
    batch.delete(memberRef);
    batch.update(guildRef, {
      memberCount: Math.max(1, curCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guilds/${guildId}/members/${targetMemberId}`);
  }
}

