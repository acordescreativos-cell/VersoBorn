import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DailyTrafficStat } from '../types';
import { ADMIN_HASH_ROUTE } from '../utils/admin';

const SESSION_KEY = 'vb_visit_recorded_v1';
const UNIQUE_DAY_KEY = 'vb_visit_unique_day_v1';

export function getTrafficDayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function detectIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const narrow = window.innerWidth < 768;
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    window.navigator.userAgent || '',
  );
  return narrow || mobileUa;
}

/**
 * Records a single anonymous session visit inside /siteTraffic/{YYYY-MM-DD}.
 * Never reads the collection from public clients; strictly bounded to +1 increments.
 */
export async function recordSiteVisit(options: { isSignedIn: boolean }): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') return;
    window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Continue gracefully if storage is restricted
  }

  const dayKey = getTrafficDayKey();
  let isUniqueToday = true;
  try {
    if (window.localStorage.getItem(UNIQUE_DAY_KEY) === dayKey) {
      isUniqueToday = false;
    } else {
      window.localStorage.setItem(UNIQUE_DAY_KEY, dayKey);
    }
  } catch {
    isUniqueToday = true;
  }

  const isMobile = detectIsMobile();

  try {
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
  } catch {
    // Keep public browsing silent and resilient if offline or blocked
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
      },
    );
  }
  return series;
}
