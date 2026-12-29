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
import type { DailyReadCountryStat, DailyTrafficStat, TrafficSourceKey } from '../types';
import { ADMIN_HASH_ROUTE } from '../utils/admin';

const SESSION_KEY = 'vb_visit_recorded_v1';
const UNIQUE_DAY_KEY = 'vb_visit_unique_day_v1';
const EXCLUDE_DEVICE_KEY = 'vb_exclude_own_traffic_v1';
const SESSION_SOURCE_KEY = 'vb_traffic_source_v1';
const SESSION_COUNTRY_KEY = 'vb_reader_country_v1';
const FUNNEL_CATALOG_KEY = 'vb_funnel_catalog_v1';
const FUNNEL_WORKS_KEY = 'vb_funnel_works_v1';
const FUNNEL_EPISODES_KEY = 'vb_funnel_episodes_v1';
const FUNNEL_COUNTRY_EPISODES_KEY = 'vb_funnel_country_episodes_v1';

const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
let countryLookupInFlight: Promise<string> | null = null;

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'America/El_Salvador': 'SV',
  'America/Guatemala': 'GT',
  'America/Tegucigalpa': 'HN',
  'America/Managua': 'NI',
  'America/Costa_Rica': 'CR',
  'America/Panama': 'PA',
  'America/Belize': 'BZ',
  'America/Mexico_City': 'MX',
  'America/Monterrey': 'MX',
  'America/Tijuana': 'MX',
  'America/Cancun': 'MX',
  'America/Merida': 'MX',
  'America/Chihuahua': 'MX',
  'America/Hermosillo': 'MX',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Buenos_Aires': 'AR',
  'America/Argentina/Cordoba': 'AR',
  'America/Caracas': 'VE',
  'America/Guayaquil': 'EC',
  'America/La_Paz': 'BO',
  'America/Asuncion': 'PY',
  'America/Montevideo': 'UY',
  'America/Santo_Domingo': 'DO',
  'America/Puerto_Rico': 'PR',
  'America/Havana': 'CU',
  'America/Sao_Paulo': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Miami': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'Europe/Lisbon': 'PT',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Rome': 'IT',
  'Asia/Tokyo': 'JP',
};

let regionDisplayNames: Intl.DisplayNames | null | undefined;

export function getCountryNameEs(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!COUNTRY_CODE_PATTERN.test(normalized) || normalized === 'ZZ') {
    return 'Desconocido';
  }
  try {
    if (regionDisplayNames === undefined) {
      regionDisplayNames =
        typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
          ? new Intl.DisplayNames(['es'], { type: 'region' })
          : null;
    }
    return regionDisplayNames?.of(normalized) || normalized;
  } catch {
    return normalized;
  }
}

export function getCountryFlag(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!COUNTRY_CODE_PATTERN.test(normalized) || normalized === 'ZZ') {
    return '🌐';
  }
  try {
    const first = 127397 + normalized.charCodeAt(0);
    const second = 127397 + normalized.charCodeAt(1);
    return String.fromCodePoint(first, second);
  } catch {
    return '🌐';
  }
}

function fallbackCountryFromBrowser(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      return TIMEZONE_TO_COUNTRY[tz];
    }
  } catch {
    // Ignore Intl errors
  }
  try {
    const langs =
      navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    for (const lang of langs) {
      if (!lang) continue;
      const parts = lang.split(/[-_]/);
      const region = parts.length >= 2 ? parts[1].toUpperCase() : '';
      if (COUNTRY_CODE_PATTERN.test(region)) {
        return region;
      }
    }
  } catch {
    // Ignore navigator errors
  }
  return 'ZZ';
}

/**
 * Resolves the reader's 2-letter ISO country code without storing IP addresses or PII.
 * Uses a lightweight CORS geo-country endpoint with a short timeout and falls back to timezone/locale.
 */
export async function resolveReaderCountryCode(): Promise<string> {
  if (typeof window === 'undefined') return 'ZZ';

  try {
    const cached = window.sessionStorage.getItem(SESSION_COUNTRY_KEY);
    if (cached && COUNTRY_CODE_PATTERN.test(cached)) {
      return cached;
    }
  } catch {
    // Ignore storage errors
  }

  if (countryLookupInFlight) return countryLookupInFlight;

  countryLookupInFlight = (async () => {
    let resolved = '';
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId =
      controller !== null ? window.setTimeout(() => controller.abort(), 2500) : null;

    try {
      const resp = await fetch('https://get.geojs.io/v1/ip/country.json', {
        method: 'GET',
        signal: controller?.signal,
        cache: 'force-cache',
      });
      if (resp.ok) {
        const data = (await resp.json()) as { country?: unknown };
        const code = typeof data?.country === 'string' ? data.country.trim().toUpperCase() : '';
        if (COUNTRY_CODE_PATTERN.test(code)) {
          resolved = code;
        }
      }
    } catch {
      // Fallback cleanly to timezone/locale when offline or blocked
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }

    if (!resolved) {
      resolved = fallbackCountryFromBrowser();
    }

    if (resolved !== 'ZZ') {
      try {
        window.sessionStorage.setItem(SESSION_COUNTRY_KEY, resolved);
      } catch {
        // Ignore storage errors
      }
    }
    return resolved;
  })().finally(() => {
    countryLookupInFlight = null;
  });

  return countryLookupInFlight;
}

export function warmUpReaderCountry(): void {
  if (typeof window === 'undefined') return;
  if (isBotUserAgent() || isOwnTrafficExcluded()) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;
  void resolveReaderCountryCode();
}

let visitInFlight = false;

export interface TrafficSourceMeta {
  key: TrafficSourceKey;
  label: string;
  utmValue: string | null;
  barColor: string;
  textColor: string;
}

export const TRAFFIC_SOURCE_META: readonly TrafficSourceMeta[] = [
  {
    key: 'sourceFacebook',
    label: 'Facebook',
    utmValue: 'facebook',
    barColor: 'bg-[#4D9EFF]',
    textColor: 'text-[#7AB8FF]',
  },
  {
    key: 'sourceInstagram',
    label: 'Instagram',
    utmValue: 'instagram',
    barColor: 'bg-[#F472B6]',
    textColor: 'text-[#F9A8D4]',
  },
  {
    key: 'sourceTiktok',
    label: 'TikTok',
    utmValue: 'tiktok',
    barColor: 'bg-[#2DD4BF]',
    textColor: 'text-[#5EEAD4]',
  },
  {
    key: 'sourceWhatsapp',
    label: 'WhatsApp',
    utmValue: 'whatsapp',
    barColor: 'bg-[#4ADE80]',
    textColor: 'text-[#86EFAC]',
  },
  {
    key: 'sourceYoutube',
    label: 'YouTube',
    utmValue: 'youtube',
    barColor: 'bg-[#F87171]',
    textColor: 'text-[#FCA5A5]',
  },
  {
    key: 'sourceX',
    label: 'X / Twitter',
    utmValue: 'x',
    barColor: 'bg-[#CBD5E1]',
    textColor: 'text-[#E2E8F0]',
  },
  {
    key: 'sourceTelegram',
    label: 'Telegram',
    utmValue: 'telegram',
    barColor: 'bg-[#38BDF8]',
    textColor: 'text-[#7DD3FC]',
  },
  {
    key: 'sourceGoogle',
    label: 'Google',
    utmValue: 'google',
    barColor: 'bg-[#FBBF24]',
    textColor: 'text-[#FCD34D]',
  },
  {
    key: 'sourceDirect',
    label: 'Directo',
    utmValue: null,
    barColor: 'bg-[#F4C96B]',
    textColor: 'text-[#F4C96B]',
  },
  {
    key: 'sourceOther',
    label: 'Otros',
    utmValue: null,
    barColor: 'bg-[#94A3B8]',
    textColor: 'text-[#CBD5E1]',
  },
] as const;

const VALID_SOURCE_KEYS = new Set<string>(TRAFFIC_SOURCE_META.map((m) => m.key));

function mapSourceTokenToKey(raw: string): TrafficSourceKey | null {
  const token = raw.trim().toLowerCase();
  if (!token) return null;
  if (token === 'fb' || token === 'facebook' || token === 'meta' || token === 'messenger') {
    return 'sourceFacebook';
  }
  if (token === 'ig' || token === 'insta' || token === 'instagram') {
    return 'sourceInstagram';
  }
  if (token === 'tt' || token === 'tiktok' || token === 'tik-tok' || token === 'tik_tok') {
    return 'sourceTiktok';
  }
  if (token === 'wa' || token === 'wsp' || token === 'wp' || token === 'whatsapp') {
    return 'sourceWhatsapp';
  }
  if (token === 'yt' || token === 'youtube' || token === 'youtu') {
    return 'sourceYoutube';
  }
  if (token === 'x' || token === 'twitter' || token === 'tw') {
    return 'sourceX';
  }
  if (token === 'tg' || token === 'telegram') {
    return 'sourceTelegram';
  }
  if (token === 'google' || token === 'goo' || token === 'seo') {
    return 'sourceGoogle';
  }
  if (token === 'direct' || token === 'directo') {
    return 'sourceDirect';
  }
  return 'sourceOther';
}

function mapReferrerHostToSource(hostname: string): TrafficSourceKey {
  const host = hostname.trim().toLowerCase();
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host)) return 'sourceFacebook';
  if (/(^|\.)(instagram\.com|instagr\.am)$/.test(host)) return 'sourceInstagram';
  if (/(^|\.)(tiktok\.com)$/.test(host)) return 'sourceTiktok';
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'sourceWhatsapp';
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'sourceYoutube';
  if (/(^|\.)(twitter\.com|x\.com|t\.co)$/.test(host)) return 'sourceX';
  if (/(^|\.)(t\.me|telegram\.org|telegram\.me)$/.test(host)) return 'sourceTelegram';
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'sourceGoogle';
  return 'sourceOther';
}

/**
 * Detects the originating platform for a visit without storing any personal data.
 * Priority: explicit URL/UTM params & click IDs -> social in-app browser UA -> external referrer -> direct.
 */
export function detectTrafficSource(): TrafficSourceKey {
  if (typeof window === 'undefined') return 'sourceDirect';

  try {
    const cached = window.sessionStorage.getItem(SESSION_SOURCE_KEY);
    if (cached && VALID_SOURCE_KEYS.has(cached)) {
      return cached as TrafficSourceKey;
    }
  } catch {
    // Ignore storage errors
  }

  let detected: TrafficSourceKey = 'sourceDirect';

  try {
    const params = new URLSearchParams(window.location.search);
    const explicit =
      params.get('utm_source') ||
      params.get('src') ||
      params.get('origen') ||
      params.get('ref') ||
      '';

    if (explicit) {
      detected = mapSourceTokenToKey(explicit) ?? 'sourceOther';
    } else if (params.has('igshid') || params.has('igsh')) {
      detected = 'sourceInstagram';
    } else if (params.has('ttclid')) {
      detected = 'sourceTiktok';
    } else if (params.has('fbclid')) {
      detected = 'sourceFacebook';
    } else if (params.has('gclid')) {
      detected = 'sourceGoogle';
    } else {
      const ua = window.navigator.userAgent || '';
      if (/Instagram/i.test(ua)) {
        detected = 'sourceInstagram';
      } else if (/TikTok|BytedanceWebview|musical_ly|trill/i.test(ua)) {
        detected = 'sourceTiktok';
      } else if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger/i.test(ua)) {
        detected = 'sourceFacebook';
      } else if (/Twitter/i.test(ua)) {
        detected = 'sourceX';
      } else if (/Telegram/i.test(ua)) {
        detected = 'sourceTelegram';
      } else if (/WhatsApp/i.test(ua)) {
        detected = 'sourceWhatsapp';
      } else if (document.referrer) {
        try {
          const refUrl = new URL(document.referrer);
          if (refUrl.hostname && refUrl.hostname !== window.location.hostname) {
            detected = mapReferrerHostToSource(refUrl.hostname);
          }
        } catch {
          detected = 'sourceOther';
        }
      }
    }
  } catch {
    detected = 'sourceDirect';
  }

  try {
    window.sessionStorage.setItem(SESSION_SOURCE_KEY, detected);
  } catch {
    // Ignore storage errors
  }

  return detected;
}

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
    // Capture arrival source immediately before any in-app navigation alters URL/state
    detectTrafficSource();
    // Warm up reader country code (non-blocking) for accurate read attribution
    warmUpReaderCountry();
  } catch {
    // Ignore URL parse errors
  }
}

/**
 * Detects link-preview crawlers & automated bots while explicitly KEEPING
 * real human visitors inside Facebook / Instagram / Messenger / TikTok mobile in-app browsers.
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
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|FBAN|FBAV|Instagram|TikTok/i.test(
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
 * - Real human visitors (including FB/IG/TikTok in-app browsers) -> visits + uniqueVisitors + source*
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
    const sourceKey = detectTrafficSource();

    await setDoc(
      doc(db, 'siteTraffic', dayKey),
      {
        dayKey,
        visits: increment(1),
        uniqueVisitors: increment(isUniqueToday ? 1 : 0),
        signedInVisits: increment(options.isSignedIn ? 1 : 0),
        mobileVisits: increment(isMobile ? 1 : 0),
        desktopVisits: increment(isMobile ? 0 : 1),
        [sourceKey]: increment(1),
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

async function recordCountryRead(dayKey: string, dedupeKey: string): Promise<void> {
  if (hasSessionSetEntry(FUNNEL_COUNTRY_EPISODES_KEY, dedupeKey)) return;
  const countryCode = await resolveReaderCountryCode();
  const safeCode = COUNTRY_CODE_PATTERN.test(countryCode) ? countryCode : 'ZZ';
  const entryId = `${dayKey}_${safeCode}`;

  try {
    await setDoc(
      doc(db, 'readCountries', entryId),
      {
        entryId,
        dayKey,
        countryCode: safeCode,
        reads: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    addSessionSetEntry(FUNNEL_COUNTRY_EPISODES_KEY, dedupeKey);
  } catch (err) {
    console.warn('No se pudo registrar el país de la lectura:', err);
  }
}

/**
 * Funnel Step 4: real visitor swiped past the cover and read actual chapter content
 * (deduped per episode per session). Also records aggregated country read count.
 */
export async function recordChapterReadEvent(comicId: string, episodeId: string): Promise<void> {
  if (typeof window === 'undefined' || !comicId || !episodeId) return;
  if (isBotUserAgent() || isOwnTrafficExcluded()) return;
  if (window.location.hash === ADMIN_HASH_ROUTE) return;
  const dedupeKey = `${comicId}:${episodeId}`;
  const dayKey = getTrafficDayKey();

  if (!hasSessionSetEntry(FUNNEL_EPISODES_KEY, dedupeKey)) {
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

  await recordCountryRead(dayKey, dedupeKey);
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

function hydrateTrafficRow(dayKey: string, raw: Partial<DailyTrafficStat>): DailyTrafficStat {
  return {
    dayKey,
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
    sourceFacebook: typeof raw.sourceFacebook === 'number' ? raw.sourceFacebook : 0,
    sourceInstagram: typeof raw.sourceInstagram === 'number' ? raw.sourceInstagram : 0,
    sourceTiktok: typeof raw.sourceTiktok === 'number' ? raw.sourceTiktok : 0,
    sourceWhatsapp: typeof raw.sourceWhatsapp === 'number' ? raw.sourceWhatsapp : 0,
    sourceYoutube: typeof raw.sourceYoutube === 'number' ? raw.sourceYoutube : 0,
    sourceX: typeof raw.sourceX === 'number' ? raw.sourceX : 0,
    sourceTelegram: typeof raw.sourceTelegram === 'number' ? raw.sourceTelegram : 0,
    sourceGoogle: typeof raw.sourceGoogle === 'number' ? raw.sourceGoogle : 0,
    sourceDirect: typeof raw.sourceDirect === 'number' ? raw.sourceDirect : 0,
    sourceOther: typeof raw.sourceOther === 'number' ? raw.sourceOther : 0,
    updatedAt: raw.updatedAt,
  };
}

export async function fetchSiteTraffic(maxDocs = 60): Promise<DailyTrafficStat[]> {
  try {
    const safeLimit = Math.max(7, Math.min(90, maxDocs));
    const snap = await getDocs(query(collection(db, 'siteTraffic'), limit(safeLimit)));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Partial<DailyTrafficStat>;
        return hydrateTrafficRow(typeof raw.dayKey === 'string' ? raw.dayKey : d.id, raw);
      })
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'siteTraffic');
  }
}

export async function fetchReadCountries(maxDocs = 200): Promise<DailyReadCountryStat[]> {
  try {
    const safeLimit = Math.max(20, Math.min(300, maxDocs));
    const snap = await getDocs(query(collection(db, 'readCountries'), limit(safeLimit)));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Partial<DailyReadCountryStat>;
        const dayKey = typeof raw.dayKey === 'string' ? raw.dayKey : '';
        const countryCode =
          typeof raw.countryCode === 'string' ? raw.countryCode.trim().toUpperCase() : 'ZZ';
        return {
          entryId: typeof raw.entryId === 'string' ? raw.entryId : d.id,
          dayKey,
          countryCode: COUNTRY_CODE_PATTERN.test(countryCode) ? countryCode : 'ZZ',
          reads: typeof raw.reads === 'number' ? raw.reads : 0,
          updatedAt: raw.updatedAt,
        };
      })
      .filter((r) => r.dayKey.length === 10 && r.reads > 0)
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey) || b.reads - a.reads);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'readCountries');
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
    series.push(byDay.get(key) ?? hydrateTrafficRow(key, {}));
  }
  return series;
}
