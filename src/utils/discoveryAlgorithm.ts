import type { ComicWork } from '../types';

/**
 * Formats read counts compactly just like Wattpad:
 * 0..999 -> exact integer ("42", "999")
 * 1,000+ -> rounded to 1 decimal ("1.2K", "15K", "1.4M")
 */
export function formatCompactCount(raw = 0): string {
  const n = Math.max(0, Math.floor(raw));
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const k = n / 1000;
    return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
  }
  const m = n / 1_000_000;
  return `${m >= 100 ? Math.round(m) : Number(m.toFixed(1))}M`;
}

/**
 * Normalizes a user-typed hashtag into a clean slug without leading '#'.
 */
export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_áéíóúñü-]/g, '')
    .slice(0, 30);
}

/**
 * Internal VersoBorn discovery ranking algorithm inspired by Wattpad:
 * Balances 4 signals rather than raw lifetime reads alone so smaller/newer works can compete:
 *  1. Velocity / relative growth (recentReads normalized by age)
 *  2. Retention quality (engagedReaders / uniqueReaders ratio + reads per reader)
 *  3. Social signals (favorites / reads ratio + absolute saves)
 *  4. Freshness (recency boost based on last updatedAt / createdAt)
 */
export function computeDiscoveryScore(comic: ComicWork, nowSec = Date.now() / 1000): number {
  const reads = Math.max(0, comic.readsCount ?? 0);
  const unique = Math.max(0, comic.uniqueReadersCount ?? 0);
  const engaged = Math.max(0, comic.engagedReadersCount ?? 0);
  const favorites = Math.max(0, comic.favoritesCount ?? 0);
  const recentReads = Math.max(0, comic.recentReadsCount ?? reads);

  const createdSec =
    (comic.createdAt as { seconds?: number } | undefined)?.seconds ?? nowSec;
  const updatedSec =
    (comic.updatedAt as { seconds?: number } | undefined)?.seconds ?? createdSec;

  const daysSinceCreated = Math.max(1, (nowSec - createdSec) / 86400);
  const daysSinceUpdated = Math.max(0, (nowSec - updatedSec) / 86400);

  // 1. Velocity / relative momentum (helps emerging stories compete fairly)
  const velocityRatio = (recentReads + 1) / Math.sqrt(reads + 10);
  const dailyPace = reads / Math.min(daysSinceCreated, 90);
  const velocityScore = Math.log10(1 + velocityRatio * 10 + dailyPace * 4) * 30;

  // 2. Retention quality (Engaged Readers = >= 5 min in last 365 days)
  const engagementRate = unique > 0 ? Math.min(1, engaged / unique) : 0;
  const readsPerReader = unique > 0 ? Math.min(10, reads / unique) : 0;
  const retentionScore = engagementRate * 34 + Math.log10(1 + readsPerReader) * 14;

  // 3. Social signals (saves / favorites relative to reads)
  const saveRate = reads > 0 ? Math.min(1, favorites / Math.max(reads, 1)) : favorites > 0 ? 0.5 : 0;
  const socialScore = saveRate * 26 + Math.log10(1 + favorites) * 12;

  // 4. Freshness boost (soft exponential decay, half-life ~14 days)
  const freshnessScore = 24 * Math.exp(-daysSinceUpdated / 20);

  // Slight bonus for works tagged with '#' metadata to reward discoverability setup
  const tagBonus = (comic.tags?.length ?? 0) > 0 ? Math.min(6, (comic.tags?.length ?? 0) * 1.2) : 0;

  return velocityScore + retentionScore + socialScore + freshnessScore + tagBonus;
}

/**
 * Returns true when a comic is actively featured/boosted (not blocked and within its 30-day window if set).
 */
export function isComicActivelyFeatured(comic: ComicWork, nowMs = Date.now()): boolean {
  if (!comic.isFeatured || comic.isBlocked) return false;
  if (typeof comic.featuredUntilMs === 'number' && comic.featuredUntilMs > 0) {
    return comic.featuredUntilMs > nowMs;
  }
  return true;
}

/**
 * Returns remaining whole days for a timed boost, or null if manual/no expiration.
 */
export function getRemainingBoostDays(comic: ComicWork, nowMs = Date.now()): number | null {
  if (!isComicActivelyFeatured(comic, nowMs)) return null;
  if (typeof comic.featuredUntilMs !== 'number' || comic.featuredUntilMs <= 0) return null;
  return Math.max(1, Math.ceil((comic.featuredUntilMs - nowMs) / 86_400_000));
}
