import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DailyTrafficStat } from '../types';
import { ADMIN_HASH_ROUTE } from '../utils/admin';

const SESSION_KEY = 'vb_visit_recorded_v1';
const UNIQUE_DAY_KEY = 'vb_visit_unique_day_v1';
const EXCLUDE_DEVICE_KEY = 'vb_exclude_own_traffic_v1';
const FUNNEL_CATALOG_KEY = 'vb_funnel_catalog_v1';
const FUNNEL_WORKS_KEY = 'vb_funnel_works_v1';
const FUNNEL_EPISODES_KEY = 'vb_funnel_episodes_v1';

let visitInFlight = false;

export function getTrafficDayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isOwnTrafficExcluded(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(EXCLUDE_DEVICE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnTrafficExcluded(excluded: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (excluded) {
      window.localStorage.setItem(EXCLUDE_DEVICE_KEY, '1');
    } else {
      window.localStorage.removeItem(EXCLUDE_DEVICE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Allows the owner to mark/unmark any phone or browser quickly with:
 * - ?modo=revision (or ?vb_ignore=1) -> marks device as owner review (excluded from public stats)
 * - ?modo=publico  (or ?vb_ignore=0) -> removes exclusion for real incognito testing
 */
export function applyTrafficModeFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const modo = params.get('modo')?.trim().toLowerCase();
    const ignore = params.get('vb_ignore')?.trim();
    if (modo === 'revision' || ignore === '1') {
      setOwnTrafficExcluded(true);
    } else if (modo === 'publico' || ignore === '0') {
      setOwnTrafficExcluded(false);
    }
  } catch {
    // Ignore URL parse errors
  }
}

/**
 * Detects link-preview crawlers & automated bots while explicitly KEEPING
 * real human visitors inside Facebook / Instagram / Messenger in-app browsers (FBAN/FBAV/FB_IAB).
 */
export function isBotUserAgent(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  if (!ua) return true;
  return /facebookexternalhit|Facebot|Meta-ExternalAgent|Meta-ExternalFetcher|Twitterbot|WhatsApp|TelegramBot|Slackbot|Discordbot|LinkedInBot|Googlebot|bingbot|YandexBot|DuckDuckBot|Applebot|Pinterestbot|HeadlessChrome|Lighthouse|GTmetrix|UptimeRobot|Pingdom/i.test(
    ua,
  );
}

function detectIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const narrow = window.innerWidth < 768;
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|FBAN|FBAV|Instagram/i.test(
    window.navigator.userAgent || '',
  );
  return narrow || mobileUa;
}

function buildBaseCountersPatch(dayKey: string) {
  return {
    dayKey,
    visits: increment(0),
    uniqueVisitors: increment(0),
    signedInVisits: increment(0),
    mobileVisits: increment(0),
    desktopVisits: increment(0),
    updatedAt: serverTimestamp(),
  };
}

function hasSessionSetEntry(storageKey: string, value: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return false;
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.includes(value);
  } catch {
    return false;
  }
}

function addSessionSetEntry(storageKey: string, value: string): void {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    if (!list.includes(value)) {
      list.push(value);
      window.sessionStorage.setItem(storageKey, JSON.stringify(list.slice(-50)));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Records one session visit per browser tab into /siteTraffic/{YYYY-MM-DD}:
 * - Bots/crawlers (Facebook link preview, WhatsApp, Googlebot, etc.) -> botVisits
 * - Owner/admin or marked review devices -> internalVisits
 * - Real human visitors (including FB/IG mobile in-app browsers) -> visits + uniqueVisitors
 * Only marks sessionStorage/localStorage AFTER the Firestore write succeeds so transient
 * mobile hiccups never permanently lose a real visit.
 */
export async function recordSiteVisit(options: {
  isSignedIn: boolean;
  isSuperAdmin?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined' || visitInFlight) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') return;
  } catch {
    // Continue gracefully
  }

  visitInFlight = true;
  const dayKey = getTrafficDayKey();

  try {
    if (isBotUserAgent()) {
      await setDoc(
        doc(db, 'siteTraffic', dayKey),
        {
          ...buildBaseCountersPatch(dayKey),
          botVisits: increment(1),
        },
        { merge: true },
      );
      try {
        window.sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        // Ignore
      }
      return;
    }

    if (options.isSuperAdmin || isOwnTrafficExcluded()) {
      if (options.isSuperAdmin) setOwnTrafficExcluded(true);
      await setDoc(
        doc(db, 'siteTraffic', dayKey),
        {
          ...buildBaseCountersPatch(dayKey),
          internalVisits: increment(1),
        },
        { merge: true },
      );
      try {
        window.sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        // Ignore
      }
      return;
    }

    let isUniqueToday = true;
    try {
      if (window.localStorage.getItem(UNIQUE_DAY_KEY) === dayKey) {
        isUniqueToday = false;
      }
    } catch {
      isUniqueToday = true;
    }

    const isMobile = detectIsMobile();

    await setDoc(
      doc(db, 'siteTraffic', dayKey),
      {
        dayKey,
        visits: increment(1),
        uniqueVisitors: increment(isUniqueToday ? 1 : 0),
        signedInVisits: increment(options.isSignedIn ? 1 : 0),
        mobileVisits: increment(isMobile ? 1 : 0),
        desktopVisits: increment(isMobile ? 0 : 1),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
      if (isUniqueToday) {
        window.localStorage.setItem(UNIQUE_DAY_KEY, dayKey);
      }
    } catch {
      // Ignore storage errors
    }
  } catch (err) {
    console.warn('No se pudo registrar la visita diaria:', err);
  } finally {
    visitInFlight = false;
  }
}

/**
 * Funnel Step 2: real visitor entered the public catalog (deduped once per session).
 */
export async function recordCatalogVisit(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isBotUserAgent() || isOwnTrafficExcluded()) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;

  try {
    if (window.sessionStorage.getItem(FUNNEL_CATALOG_KEY) === '1') return;
  } catch {
    // Continue
  }

  const dayKey = getTrafficDayKey();
  try {
    await setDoc(
      doc(db, 'siteTraffic', dayKey),
      {
        ...buildBaseCountersPatch(dayKey),
        catalogVisits: increment(1),
      },
      { merge: true },
    );
    try {
      window.sessionStorage.setItem(FUNNEL_CATALOG_KEY, '1');
    } catch {
      // Ignore
    }
  } catch (err) {
    console.warn('No se pudo registrar entrada al catálogo:', err);
  }
}

/**
 * Funnel Step 3: real visitor opened a published work cover (deduped per work per session).
 */
export async function recordWorkOpen(comicId: string): Promise<void> {
  if (typeof window === 'undefined' || !comicId) return;
  if (isBotUserAgent() || isOwnTrafficExcluded()) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;
  if (hasSessionSetEntry(FUNNEL_WORKS_KEY, comicId)) return;

  const dayKey = getTrafficDayKey();
  try {
    await setDoc(
      doc(db, 'siteTraffic', dayKey),
      {
        ...buildBaseCountersPatch(dayKey),
        workOpens: increment(1),
      },
      { merge: true },
    );
    addSessionSetEntry(FUNNEL_WORKS_KEY, comicId);
  } catch (err) {
    console.warn('No se pudo registrar apertura de obra:', err);
  }
}

/**
 * Funnel Step 4: real visitor swiped past the cover and read actual chapter content
 * (deduped per episode per session).
 */
export async function recordChapterReadEvent(comicId: string, episodeId: string): Promise<void> {
  if (typeof window === 'undefined' || !comicId || !episodeId) return;
  if (isBotUserAgent() || isOwnTrafficExcluded()) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;
  const dedupeKey = `${comicId}:${episodeId}`;
  if (hasSessionSetEntry(FUNNEL_EPISODES_KEY, dedupeKey)) return;

  const dayKey = getTrafficDayKey();
  try {
    await setDoc(
      doc(db, 'siteTraffic', dayKey),
      {
        ...buildBaseCountersPatch(dayKey),
        chapterReads: increment(1),
      },
      { merge: true },
    );
    addSessionSetEntry(FUNNEL_EPISODES_KEY, dedupeKey);
  } catch (err) {
    console.warn('No se pudo registrar evento de lectura:', err);
  }
}

/**
 * Superadmin tool: reclassifies previously mixed test/preview visits from a day
 * out of `visits` (and optionally `uniqueVisitors`) into `internalVisits`.
 */
export async function reclassifyVisitsAsInternal(
  row: DailyTrafficStat,
  visitsToMove: number,
  uniqueToMove: number,
): Promise<DailyTrafficStat> {
  const safeVisitsMove = Math.max(0, Math.min(row.visits, Math.floor(visitsToMove)));
  const safeUniqueMove = Math.max(0, Math.min(row.uniqueVisitors, Math.floor(uniqueToMove)));
  const nextVisits = Math.max(0, row.visits - safeVisitsMove);
  const nextUnique = Math.max(0, row.uniqueVisitors - safeUniqueMove);
  const nextInternal = Math.max(0, (row.internalVisits ?? 0) + safeVisitsMove);
  const path = `siteTraffic/${row.dayKey}`;

  try {
    await updateDoc(doc(db, 'siteTraffic', row.dayKey), {
      visits: nextVisits,
      uniqueVisitors: nextUnique,
      internalVisits: nextInternal,
      updatedAt: serverTimestamp(),
    });
    return {
      ...row,
      visits: nextVisits,
      uniqueVisitors: nextUnique,
      internalVisits: nextInternal,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSiteTraffic(maxDocs = 60): Promise<DailyTrafficStat[]> {
  try {
    const safeLimit = Math.max(7, Math.min(90, maxDocs));
    const snap = await getDocs(query(collection(db, 'siteTraffic'), limit(safeLimit)));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Partial<DailyTrafficStat>;
        return {
          dayKey: typeof raw.dayKey === 'string' ? raw.dayKey : d.id,
          visits: typeof raw.visits === 'number' ? raw.visits : 0,
          uniqueVisitors: typeof raw.uniqueVisitors === 'number' ? raw.uniqueVisitors : 0,
          signedInVisits: typeof raw.signedInVisits === 'number' ? raw.signedInVisits : 0,
          mobileVisits: typeof raw.mobileVisits === 'number' ? raw.mobileVisits : 0,
          desktopVisits: typeof raw.desktopVisits === 'number' ? raw.desktopVisits : 0,
          internalVisits: typeof raw.internalVisits === 'number' ? raw.internalVisits : 0,
          botVisits: typeof raw.botVisits === 'number' ? raw.botVisits : 0,
          catalogVisits: typeof raw.catalogVisits === 'number' ? raw.catalogVisits : 0,
          workOpens: typeof raw.workOpens === 'number' ? raw.workOpens : 0,
          chapterReads: typeof raw.chapterReads === 'number' ? raw.chapterReads : 0,
          updatedAt: raw.updatedAt,
        };
      })
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'siteTraffic');
  }
}

export function buildDailyTrafficSeries(
  rows: DailyTrafficStat[],
  days: number,
): DailyTrafficStat[] {
  const byDay = new Map<string, DailyTrafficStat>();
  for (const r of rows) {
    byDay.set(r.dayKey, r);
  }

  const today = new Date();
  const series: DailyTrafficStat[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = getTrafficDayKey(d);
    series.push(
      byDay.get(key) ?? {
        dayKey: key,
        visits: 0,
        uniqueVisitors: 0,
        signedInVisits: 0,
        mobileVisits: 0,
        desktopVisits: 0,
        internalVisits: 0,
        botVisits: 0,
        catalogVisits: 0,
        workOpens: 0,
        chapterReads: 0,
      },
    );
  }
  return series;
}
