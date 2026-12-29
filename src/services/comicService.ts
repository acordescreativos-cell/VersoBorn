import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fetchComicEpisodesRest,
  fetchEpisodePanelsRest,
  fetchPublishedComicsRest,
} from './firestoreRestFallback';
import { normalizeTag } from '../utils/discoveryAlgorithm';
import {
  DATA_IMAGE_PATTERN,
  HANDLE_PATTERN,
  HTTPS_URL_PATTERN,
  ID_PATTERN,
  LIMITS,
  type AuthorProfile,
  type AuthorUpdate,
  type AuthorUpdateType,
  type ComicEpisode,
  type ComicGenre,
  type ComicPanel,
  type ComicStatus,
  type ComicWork,
  type DraftPanelItem,
  type FavoriteComic,
  type FollowedAuthor,
  type ReaderComicStat,
  type ReaderProfile,
  type ReadingProgress,
  type TextAlignment,
  type WorkFormat,
} from '../types';

function sanitizeTags(rawTags?: string[]): string[] {
  if (!rawTags || rawTags.length === 0) return [];
  const unique = new Set<string>();
  for (const tag of rawTags) {
    const clean = normalizeTag(tag);
    if (clean.length >= LIMITS.tagMin) {
      unique.add(clean);
      if (unique.size >= LIMITS.maxTagsPerWork) break;
    }
  }
  return Array.from(unique);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.idMax);
}

export function validateHandle(raw: string): string | null {
  const value = raw.trim();
  if (value.length < LIMITS.handleMin || value.length > LIMITS.handleMax) {
    return `El alias debe tener entre ${LIMITS.handleMin} y ${LIMITS.handleMax} caracteres.`;
  }
  if (!HANDLE_PATTERN.test(value)) {
    return 'El alias solo puede contener letras, números, guiones y guión bajo.';
  }
  return null;
}

export function validateOptionalHttpsUrl(raw: string, maxLen: number, label: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.length > maxLen) {
    return `${label} supera el límite de ${maxLen} caracteres.`;
  }
  if (!HTTPS_URL_PATTERN.test(value)) {
    return `${label} debe iniciar con https://`;
  }
  return null;
}

export function validateOptionalImageSource(
  raw: string,
  maxLen: number,
  label: string,
): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.length > maxLen) {
    return `${label} supera el tamaño máximo permitido.`;
  }
  if (!HTTPS_URL_PATTERN.test(value) && !DATA_IMAGE_PATTERN.test(value)) {
    return `${label} debe ser una imagen subida o un enlace https:// válido.`;
  }
  return null;
}

// === Authors ===
export async function fetchAuthorProfile(uid: string): Promise<AuthorProfile | null> {
  if (!ID_PATTERN.test(uid)) return null;
  const path = `authors/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'authors', uid));
    if (!snap.exists()) return null;
    return snap.data() as AuthorProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveAuthorInput {
  authorId: string;
  email: string;
  displayName: string;
  handle: string;
  bio: string;
  country?: string;
  socialUrl?: string;
  photoUrl?: string;
  isNew: boolean;
}

export async function saveAuthorProfile(input: SaveAuthorInput): Promise<AuthorProfile> {
  const displayName = input.displayName.trim().slice(0, LIMITS.displayNameMax);
  const handle = input.handle.trim().slice(0, LIMITS.handleMax);
  const bio = input.bio.trim().slice(0, LIMITS.bioMax);
  const country = (input.country ?? '').trim().slice(0, LIMITS.countryMax);
  const socialUrl = (input.socialUrl ?? '').trim().slice(0, LIMITS.socialUrlMax);
  const photoUrl = (input.photoUrl ?? '').trim().slice(0, LIMITS.avatarMax);
  const email = input.email.trim().slice(0, 160);

  if (displayName.length < LIMITS.displayNameMin) {
    throw new Error('El nombre artístico debe tener al menos 2 caracteres.');
  }
  const handleErr = validateHandle(handle);
  if (handleErr) throw new Error(handleErr);

  const socialErr = validateOptionalHttpsUrl(socialUrl, LIMITS.socialUrlMax, 'El enlace social');
  if (socialErr) throw new Error(socialErr);

  const photoErr = validateOptionalImageSource(photoUrl, LIMITS.avatarMax, 'La foto de perfil');
  if (photoErr) throw new Error(photoErr);

  const path = `authors/${input.authorId}`;
  try {
    const authorRef = doc(db, 'authors', input.authorId);
    const privateRef = doc(db, 'authors', input.authorId, 'private', 'info');
    const batch = writeBatch(db);

    if (input.isNew) {
      batch.set(authorRef, {
        authorId: input.authorId,
        displayName,
        handle,
        bio,
        country,
        socialUrl,
        photoUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(authorRef, {
        displayName,
        handle,
        bio,
        country,
        socialUrl,
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(privateRef, {
      authorId: input.authorId,
      email,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      authorId: input.authorId,
      displayName,
      handle,
      bio,
      country,
      socialUrl,
      photoUrl,
    };
  } catch (error) {
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// === Readers & Favorites ===
export async function fetchReaderProfile(uid: string): Promise<ReaderProfile | null> {
  if (!ID_PATTERN.test(uid)) return null;
  const path = `readers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'readers', uid));
    if (!snap.exists()) return null;
    return snap.data() as ReaderProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveReaderInput {
  readerId: string;
  email: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  isNew: boolean;
}

export async function saveReaderProfile(input: SaveReaderInput): Promise<ReaderProfile> {
  const displayName = input.displayName.trim().slice(0, LIMITS.displayNameMax);
  const handle = input.handle.trim().slice(0, LIMITS.handleMax);
  const bio = input.bio.trim().slice(0, LIMITS.readerBioMax);
  const avatarUrl = input.avatarUrl.trim();
  const email = input.email.trim().slice(0, 160);

  if (displayName.length < LIMITS.displayNameMin) {
    throw new Error('Tu nombre debe tener al menos 2 caracteres.');
  }
  const handleErr = validateHandle(handle);
  if (handleErr) throw new Error(handleErr);

  const avatarErr = validateOptionalImageSource(avatarUrl, LIMITS.avatarMax, 'Tu avatar');
  if (avatarErr) throw new Error(avatarErr);

  const path = `readers/${input.readerId}`;
  try {
    const readerRef = doc(db, 'readers', input.readerId);
    const privateRef = doc(db, 'readers', input.readerId, 'private', 'info');
    const batch = writeBatch(db);

    if (input.isNew) {
      batch.set(readerRef, {
        readerId: input.readerId,
        displayName,
        handle,
        bio,
        avatarUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(readerRef, {
        displayName,
        handle,
        bio,
        avatarUrl,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(privateRef, {
      readerId: input.readerId,
      email,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      readerId: input.readerId,
      displayName,
      handle,
      bio,
      avatarUrl,
    };
  } catch (error) {
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchFavoriteComics(readerId: string): Promise<FavoriteComic[]> {
  if (!ID_PATTERN.test(readerId)) return [];
  const path = `readers/${readerId}/favorites`;
  try {
    const q = query(collection(db, 'readers', readerId, 'favorites'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FavoriteComic);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFavoriteComic(
  readerId: string,
  comic: ComicWork,
): Promise<FavoriteComic> {
  const path = `readers/${readerId}/favorites/${comic.comicId}`;
  try {
    const favData: FavoriteComic = {
      comicId: comic.comicId,
      readerId,
      title: comic.title.slice(0, LIMITS.titleMax),
      authorName: comic.authorName.slice(0, LIMITS.displayNameMax),
      genre: comic.genre,
      coverUrl: comic.coverUrl.slice(0, LIMITS.coverUrlMax),
    };
    await setDoc(doc(db, 'readers', readerId, 'favorites', comic.comicId), {
      ...favData,
      addedAt: serverTimestamp(),
    });
    // Best-effort social signal counter for internal discovery algorithm
    try {
      await updateDoc(doc(db, 'comics', comic.comicId), {
        favoritesCount: increment(1),
      });
    } catch {
      // Non-blocking: never fail favorite save if metric increment is rejected
    }
    return favData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFavoriteComic(
  readerId: string,
  comicId: string,
  currentFavoritesCount?: number,
): Promise<void> {
  const path = `readers/${readerId}/favorites/${comicId}`;
  try {
    await deleteDoc(doc(db, 'readers', readerId, 'favorites', comicId));
    if (currentFavoritesCount === undefined || currentFavoritesCount > 0) {
      try {
        await updateDoc(doc(db, 'comics', comicId), {
          favoritesCount: increment(-1),
        });
      } catch {
        // Non-blocking
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Wattpad-style Read Metrics (Total Reads, Unique Readers 24h, Engaged Readers 5min/365d) ===
export interface RecordChapterReadInput {
  comicId: string;
  episodeId: string;
  readerId?: string | null;
}

export async function recordChapterRead(input: RecordChapterReadInput): Promise<void> {
  if (!ID_PATTERN.test(input.comicId) || !ID_PATTERN.test(input.episodeId)) return;

  const comicRef = doc(db, 'comics', input.comicId);
  const episodeRef = doc(db, 'comics', input.comicId, 'episodes', input.episodeId);

  // 1. Total Reads + recent velocity + per-episode reads (counts guests & signed-in readers independently)
  const results = await Promise.allSettled([
    updateDoc(comicRef, {
      readsCount: increment(1),
      recentReadsCount: increment(1),
    }),
    updateDoc(episodeRef, {
      readsCount: increment(1),
    }),
  ]);
  if (results[0].status === 'rejected') {
    console.warn('No se pudo incrementar readsCount en comic:', input.comicId, results[0].reason);
  }
  if (results[1].status === 'rejected') {
    console.warn('No se pudo incrementar readsCount en episode:', input.episodeId, results[1].reason);
  }

  // 2. Unique Readers (~24h UTC window, signed-in readers only)
  const readerId = input.readerId ?? '';
  if (!readerId || !ID_PATTERN.test(readerId)) return;

  const todayKey = new Date().toISOString().slice(0, 10);
  const statRef = doc(db, 'readers', readerId, 'readStats', input.comicId);

  try {
    const snap = await getDoc(statRef);
    const existing = snap.exists() ? (snap.data() as ReaderComicStat) : null;
    const isNewDailyUnique = !existing || existing.lastUniqueDayKey !== todayKey;

    if (isNewDailyUnique) {
      const payload: Record<string, unknown> = {
        comicId: input.comicId,
        readerId,
        lastUniqueDayKey: todayKey,
        engagedSeconds: Math.max(0, Math.floor(existing?.engagedSeconds ?? 0)),
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (existing?.engagedAt) {
        payload.engagedAt = existing.engagedAt;
      }
      await setDoc(statRef, payload);
      await updateDoc(comicRef, {
        uniqueReadersCount: increment(1),
      });
    } else {
      await updateDoc(statRef, {
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking
  }
}

export interface RecordEngagedProgressInput {
  comicId: string;
  readerId: string;
  addedSeconds: number;
}

export async function recordEngagedReadProgress(
  input: RecordEngagedProgressInput,
): Promise<void> {
  if (!ID_PATTERN.test(input.comicId) || !ID_PATTERN.test(input.readerId)) return;
  const delta = Math.floor(input.addedSeconds);
  if (delta <= 0) return;

  const statRef = doc(db, 'readers', input.readerId, 'readStats', input.comicId);
  const comicRef = doc(db, 'comics', input.comicId);
  const todayKey = new Date().toISOString().slice(0, 10);
  const nowSec = Math.floor(Date.now() / 1000);
  const rollingYearSec = 365 * 86400;

  try {
    const snap = await getDoc(statRef);
    const existing = snap.exists() ? (snap.data() as ReaderComicStat) : null;
    const prevSeconds = Math.max(0, Math.floor(existing?.engagedSeconds ?? 0));
    const nextSeconds = Math.min(1000000, prevSeconds + delta);

    const prevEngagedSec =
      (existing?.engagedAt as { seconds?: number } | undefined)?.seconds ?? 0;
    const qualifiedWithinYear = prevEngagedSec > 0 && nowSec - prevEngagedSec < rollingYearSec;
    const newlyQualified =
      nextSeconds >= LIMITS.engagedThresholdSeconds && !qualifiedWithinYear;

    const payload: Record<string, unknown> = {
      comicId: input.comicId,
      readerId: input.readerId,
      lastUniqueDayKey: existing?.lastUniqueDayKey ?? todayKey,
      engagedSeconds: nextSeconds,
      lastReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (newlyQualified) {
      payload.engagedAt = serverTimestamp();
    } else if (existing?.engagedAt) {
      payload.engagedAt = existing.engagedAt;
    }

    await setDoc(statRef, payload);

    if (newlyQualified) {
      await updateDoc(comicRef, {
        engagedReadersCount: increment(1),
      });
    }
  } catch {
    // Non-blocking
  }
}

// === Automatic Reading Progress (Netflix/HBO-style resume across devices) ===
export async function fetchReadingProgress(
  readerId: string,
  comicId: string,
): Promise<ReadingProgress | null> {
  if (!ID_PATTERN.test(readerId) || !ID_PATTERN.test(comicId)) return null;
  try {
    const snap = await getDoc(doc(db, 'readers', readerId, 'readingProgress', comicId));
    if (!snap.exists()) return null;
    return snap.data() as ReadingProgress;
  } catch {
    return null;
  }
}

export async function fetchAllReadingProgress(readerId: string): Promise<ReadingProgress[]> {
  if (!ID_PATTERN.test(readerId)) return [];
  const path = `readers/${readerId}/readingProgress`;
  try {
    const q = query(collection(db, 'readers', readerId, 'readingProgress'), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as ReadingProgress);
    return items.sort((a, b) => {
      const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveReadingProgressInput {
  readerId: string;
  comic: ComicWork;
  episodeId: string;
  episodeNumber: number;
  episodeTitle: string;
  pageKey: string;
  pageIndex: number;
  totalPages: number;
  completed: boolean;
}

export async function saveReadingProgress(
  input: SaveReadingProgressInput,
): Promise<ReadingProgress | null> {
  if (!ID_PATTERN.test(input.readerId) || !ID_PATTERN.test(input.comic.comicId)) return null;
  if (input.comic.status !== 'published') return null;

  const safeEpisodeId = input.episodeId && ID_PATTERN.test(input.episodeId) ? input.episodeId : '';
  const safeTotal = Math.max(1, Math.min(5000, Math.floor(input.totalPages)));
  const safeIndex = Math.max(0, Math.min(safeTotal - 1, Math.floor(input.pageIndex)));
  const safePercent = input.completed
    ? 100
    : Math.max(0, Math.min(99, Math.round((safeIndex / Math.max(1, safeTotal - 1)) * 100)));

  const safeTitle = input.comic.title.trim().slice(0, LIMITS.titleMax);
  const safeAuthorName = input.comic.authorName.trim().slice(0, LIMITS.displayNameMax);
  if (safeTitle.length < LIMITS.titleMin || safeAuthorName.length < LIMITS.displayNameMin) {
    return null;
  }

  // Stop duplicating heavy base64 cover images in readingProgress (resolves from cached catalog in UI)
  const safePageKey = (input.pageKey || `page-${safeIndex}`).slice(0, 200);
  const payload: ReadingProgress = {
    comicId: input.comic.comicId,
    readerId: input.readerId,
    title: safeTitle,
    authorName: safeAuthorName,
    genre: input.comic.genre,
    coverUrl: '',
    episodeId: safeEpisodeId,
    episodeNumber: Math.max(0, Math.min(LIMITS.episodeNumberMax, Math.floor(input.episodeNumber))),
    episodeTitle: (input.episodeTitle ?? '').trim().slice(0, LIMITS.titleMax),
    pageKey: safePageKey,
    pageIndex: safeIndex,
    totalPages: safeTotal,
    progressPercent: safePercent,
    completed: Boolean(input.completed),
  };

  try {
    await setDoc(doc(db, 'readers', input.readerId, 'readingProgress', input.comic.comicId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return {
      ...payload,
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch {
    // Non-blocking: never interrupt reading experience
    return null;
  }
}

export async function deleteReadingProgress(readerId: string, comicId: string): Promise<void> {
  if (!ID_PATTERN.test(readerId) || !ID_PATTERN.test(comicId)) return;
  const path = `readers/${readerId}/readingProgress/${comicId}`;
  try {
    await deleteDoc(doc(db, 'readers', readerId, 'readingProgress', comicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Following Authors & In-Profile Notifications ===
export async function fetchFollowedAuthors(readerId: string): Promise<FollowedAuthor[]> {
  if (!ID_PATTERN.test(readerId)) return [];
  const path = `readers/${readerId}/following`;
  try {
    const q = query(collection(db, 'readers', readerId, 'following'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FollowedAuthor);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function followAuthor(
  readerId: string,
  author: Pick<AuthorProfile, 'authorId' | 'displayName' | 'handle' | 'photoUrl'>,
): Promise<FollowedAuthor> {
  const path = `readers/${readerId}/following/${author.authorId}`;
  const rawPhoto = (author.photoUrl ?? '').trim().slice(0, LIMITS.avatarMax);
  const safePhoto =
    rawPhoto && (HTTPS_URL_PATTERN.test(rawPhoto) || DATA_IMAGE_PATTERN.test(rawPhoto))
      ? rawPhoto
      : '';
  const safeDisplayName =
    author.displayName.trim().slice(0, LIMITS.displayNameMax) || 'Autor';
  const safeHandle = author.handle.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.handleMax);

  const followData: FollowedAuthor = {
    authorId: author.authorId,
    readerId,
    displayName: safeDisplayName.length >= LIMITS.displayNameMin ? safeDisplayName : 'Autor VB',
    handle: safeHandle.length >= LIMITS.handleMin ? safeHandle : 'autor_vb',
    photoUrl: safePhoto,
  };

  try {
    await setDoc(doc(db, 'readers', readerId, 'following', author.authorId), {
      ...followData,
      followedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    return followData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unfollowAuthor(readerId: string, authorId: string): Promise<void> {
  const path = `readers/${readerId}/following/${authorId}`;
  try {
    await deleteDoc(doc(db, 'readers', readerId, 'following', authorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markFollowedAuthorsSeen(
  readerId: string,
  authorIds: string[],
): Promise<void> {
  const validIds = Array.from(new Set(authorIds)).filter((id) => ID_PATTERN.test(id)).slice(0, 50);
  if (validIds.length === 0) return;
  const path = `readers/${readerId}/following`;
  try {
    const batch = writeBatch(db);
    for (const authorId of validIds) {
      batch.update(doc(db, 'readers', readerId, 'following', authorId), {
        lastSeenAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

interface EmitAuthorUpdateInput {
  authorId: string;
  authorName: string;
  authorHandle: string;
  comicId: string;
  comicTitle: string;
  type: AuthorUpdateType;
  chapterNumber: number;
  chapterTitle: string;
  coverUrl: string;
}

async function emitAuthorUpdate(input: EmitAuthorUpdateInput): Promise<void> {
  if (!ID_PATTERN.test(input.authorId) || !ID_PATTERN.test(input.comicId)) return;
  const updateId = generateSafeId('upd');
  const rawCover = (input.coverUrl ?? '').trim().slice(0, LIMITS.coverUrlMax);
  const safeCover =
    rawCover && (HTTPS_URL_PATTERN.test(rawCover) || DATA_IMAGE_PATTERN.test(rawCover))
      ? rawCover
      : '';
  const safeAuthorName = input.authorName.trim().slice(0, LIMITS.displayNameMax);
  const safeHandle = input.authorHandle
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, LIMITS.handleMax);
  const safeTitle = input.comicTitle.trim().slice(0, LIMITS.titleMax);

  if (
    safeAuthorName.length < LIMITS.displayNameMin ||
    safeHandle.length < LIMITS.handleMin ||
    safeTitle.length < LIMITS.titleMin
  ) {
    return;
  }

  try {
    await setDoc(doc(db, 'authorUpdates', updateId), {
      updateId,
      authorId: input.authorId,
      authorName: safeAuthorName,
      authorHandle: safeHandle,
      comicId: input.comicId,
      comicTitle: safeTitle,
      type: input.type,
      chapterNumber: Math.max(0, Math.min(LIMITS.episodeNumberMax, Math.floor(input.chapterNumber))),
      chapterTitle: input.chapterTitle.trim().slice(0, LIMITS.titleMax),
      coverUrl: safeCover,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking: never fail work/chapter publishing if notification feed write fails
  }
}

export async function fetchAuthorNotifications(authorIds: string[]): Promise<AuthorUpdate[]> {
  const uniqueIds = Array.from(new Set(authorIds)).filter((id) => ID_PATTERN.test(id));
  if (uniqueIds.length === 0) return [];
  const path = 'authorUpdates';
  try {
    const results: AuthorUpdate[] = [];
    for (let i = 0; i < uniqueIds.length; i += 30) {
      const chunk = uniqueIds.slice(i, i + 30);
      const q = query(collection(db, path), where('authorId', 'in', chunk), limit(30));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        results.push(d.data() as AuthorUpdate);
      });
    }
    return results.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedComicsByAuthor(authorId: string): Promise<ComicWork[]> {
  if (!ID_PATTERN.test(authorId)) return [];
  const path = 'comics';
  try {
    const q = query(
      collection(db, path),
      where('authorId', '==', authorId),
      where('status', '==', 'published'),
      limit(20),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as ComicWork);
    return items.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// === Mobile-resilient query timeout & quota-saving memory + localStorage cache ===
const SDK_PUBLIC_READ_TIMEOUT_MS = 4500;
const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;
const EPISODES_CACHE_TTL_MS = 15 * 60 * 1000;
const PANELS_CACHE_TTL_MS = 30 * 60 * 1000;
const LOCAL_CACHE_PREFIX = 'vb_fs_cache_v1_';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const publishedComicsCache = new Map<number, CacheEntry<ComicWork[]>>();
const publishedComicsInFlight = new Map<number, Promise<ComicWork[]>>();
const episodesCache = new Map<string, CacheEntry<ComicEpisode[]>>();
const episodesInFlight = new Map<string, Promise<ComicEpisode[]>>();
const panelsCache = new Map<string, CacheEntry<ComicPanel[]>>();
const panelsInFlight = new Map<string, Promise<ComicPanel[]>>();

function readLocalCache<T>(key: string, allowStale = false): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T> | null;
    if (!parsed || !('data' in parsed) || typeof parsed.expiresAt !== 'number') return null;
    if (allowStale || parsed.expiresAt > Date.now()) {
      return parsed.data;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T, ttlMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: CacheEntry<T> = { data, expiresAt: Date.now() + ttlMs };
    window.localStorage.setItem(LOCAL_CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore localStorage quota/privacy errors; in-memory cache still works
  }
}

function removeLocalCacheByPrefix(prefix: string): void {
  if (typeof window === 'undefined') return;
  try {
    const fullPrefix = LOCAL_CACHE_PREFIX + prefix;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(fullPrefix)) toRemove.push(k);
    }
    for (const k of toRemove) window.localStorage.removeItem(k);
  } catch {
    // Ignore
  }
}

export function getCachedPublishedCoverMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of publishedComicsCache.values()) {
    for (const c of entry.data) {
      if (c.comicId && c.coverUrl) map[c.comicId] = c.coverUrl;
    }
  }
  const stored = readLocalCache<ComicWork[]>('catalog_30', true);
  if (Array.isArray(stored)) {
    for (const c of stored) {
      if (c?.comicId && c?.coverUrl && !map[c.comicId]) map[c.comicId] = c.coverUrl;
    }
  }
  return map;
}

export function invalidateComicCaches(comicId?: string): void {
  publishedComicsCache.clear();
  removeLocalCacheByPrefix('catalog_');
  if (comicId) {
    episodesCache.delete(comicId);
    removeLocalCacheByPrefix(`episodes_${comicId}`);
    const prefix = `${comicId}:`;
    for (const key of panelsCache.keys()) {
      if (key.startsWith(prefix)) panelsCache.delete(key);
    }
    removeLocalCacheByPrefix(`panels_${comicId}_`);
  } else {
    episodesCache.clear();
    panelsCache.clear();
    removeLocalCacheByPrefix('episodes_');
    removeLocalCacheByPrefix('panels_');
  }
}

function isQuotaError(err: unknown): boolean {
  const code = (err as { code?: string } | undefined)?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'resource-exhausted' || msg.includes('resource-exhausted') || msg.includes('Quota');
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      reject(new Error(`Firestore read timeout after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// === Comics & Text Stories ===
export async function fetchPublishedComics(
  maxItems = 30,
  forceRefresh = false,
): Promise<ComicWork[]> {
  const path = 'comics';
  const localKey = `catalog_${maxItems}`;
  const now = Date.now();

  if (!forceRefresh) {
    const cached = publishedComicsCache.get(maxItems);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    const stored = readLocalCache<ComicWork[]>(localKey, false);
    if (stored && stored.length > 0) {
      publishedComicsCache.set(maxItems, { data: stored, expiresAt: now + CATALOG_CACHE_TTL_MS });
      return stored;
    }
    const existing = publishedComicsInFlight.get(maxItems);
    if (existing) return existing;
  }

  const req = (async (): Promise<ComicWork[]> => {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(maxItems));

    try {
      const snap = await withTimeout(getDocsFromServer(q), SDK_PUBLIC_READ_TIMEOUT_MS);
      if (snap.empty && snap.metadata.fromCache) {
        throw new Error('Empty snapshot from cache');
      }
      const items = snap.docs
        .map((d) => d.data() as ComicWork)
        .sort((a, b) => {
          const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return bSec - aSec;
        });
      publishedComicsCache.set(maxItems, {
        data: items,
        expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
      });
      writeLocalCache(localKey, items, CATALOG_CACHE_TTL_MS);
      return items;
    } catch (sdkError) {
      if (isQuotaError(sdkError)) {
        const stale =
          publishedComicsCache.get(maxItems)?.data ?? readLocalCache<ComicWork[]>(localKey, true);
        if (stale && stale.length > 0) return stale;
        handleFirestoreError(sdkError, OperationType.LIST, path);
      }
      console.warn('SDK catálogo lento o no disponible en móvil; usando respaldo REST:', sdkError);
      try {
        const items = await fetchPublishedComicsRest(maxItems);
        publishedComicsCache.set(maxItems, {
          data: items,
          expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
        });
        writeLocalCache(localKey, items, CATALOG_CACHE_TTL_MS);
        return items;
      } catch (restError) {
        const stale =
          publishedComicsCache.get(maxItems)?.data ?? readLocalCache<ComicWork[]>(localKey, true);
        if (stale && stale.length > 0) {
          return stale;
        }
        handleFirestoreError(restError, OperationType.LIST, path);
      }
    } finally {
      publishedComicsInFlight.delete(maxItems);
    }
  })();

  publishedComicsInFlight.set(maxItems, req);
  return req;
}

export async function fetchAuthorComics(authorId: string): Promise<ComicWork[]> {
  const path = 'comics';
  try {
    const q = query(collection(db, path), where('authorId', '==', authorId), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as ComicWork);
    return items.sort((a, b) => {
      const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveComicInput {
  comicId?: string;
  author: AuthorProfile;
  title: string;
  synopsis: string;
  genre: ComicGenre;
  format: WorkFormat;
  status: ComicStatus;
  previousStatus?: ComicStatus;
  language?: string;
  coverUrl: string;
  isMature?: boolean;
  tags?: string[];
}

export async function saveComic(input: SaveComicInput): Promise<ComicWork> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const synopsis = input.synopsis.trim().slice(0, LIMITS.synopsisMax);
  const coverUrl = input.coverUrl.trim();
  const language = (input.language ?? 'es').trim().slice(0, LIMITS.languageMax) || 'es';
  const isMature = Boolean(input.isMature);
  const tags = sanitizeTags(input.tags);

  if (title.length < LIMITS.titleMin) {
    throw new Error('El título debe tener al menos 2 caracteres.');
  }
  if (synopsis.length < LIMITS.synopsisMin) {
    throw new Error('La sinopsis debe tener al menos 10 caracteres.');
  }
  const coverErr = validateOptionalImageSource(coverUrl, LIMITS.coverUrlMax, 'La portada 9:16');
  if (coverErr) throw new Error(coverErr);

  const isCreate = !input.comicId;
  const comicId = input.comicId ?? generateSafeId('comic');
  const path = `comics/${comicId}`;

  try {
    if (isCreate) {
      await setDoc(doc(db, 'comics', comicId), {
        comicId,
        authorId: input.author.authorId,
        authorName: input.author.displayName,
        authorHandle: input.author.handle,
        title,
        synopsis,
        genre: input.genre,
        format: input.format,
        status: input.status,
        language,
        coverUrl,
        episodeCount: 0,
        isMature,
        tags,
        readsCount: 0,
        uniqueReadersCount: 0,
        engagedReadersCount: 0,
        favoritesCount: 0,
        recentReadsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'comics', comicId), {
        authorName: input.author.displayName,
        authorHandle: input.author.handle,
        title,
        synopsis,
        genre: input.genre,
        format: input.format,
        status: input.status,
        language,
        coverUrl,
        isMature,
        tags,
        updatedAt: serverTimestamp(),
      });
    }

    invalidateComicCaches(comicId);

    if (input.status === 'published' && (isCreate || input.previousStatus === 'draft')) {
      await emitAuthorUpdate({
        authorId: input.author.authorId,
        authorName: input.author.displayName,
        authorHandle: input.author.handle,
        comicId,
        comicTitle: title,
        type: 'new_work',
        chapterNumber: 0,
        chapterTitle: '',
        coverUrl,
      });
    }

    return {
      comicId,
      authorId: input.author.authorId,
      authorName: input.author.displayName,
      authorHandle: input.author.handle,
      title,
      synopsis,
      genre: input.genre,
      format: input.format,
      status: input.status,
      language,
      coverUrl,
      episodeCount: 0,
      isMature,
      tags,
    };
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeComic(comicId: string): Promise<void> {
  const path = `comics/${comicId}`;
  try {
    await deleteDoc(doc(db, 'comics', comicId));
    invalidateComicCaches(comicId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchComicEpisodes(
  comicId: string,
  forceRefresh = false,
): Promise<ComicEpisode[]> {
  const path = `comics/${comicId}/episodes`;
  const localKey = `episodes_${comicId}`;
  const now = Date.now();

  if (!forceRefresh) {
    const cached = episodesCache.get(comicId);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    const stored = readLocalCache<ComicEpisode[]>(localKey, false);
    if (stored && stored.length > 0) {
      episodesCache.set(comicId, { data: stored, expiresAt: now + EPISODES_CACHE_TTL_MS });
      return stored;
    }
    const existing = episodesInFlight.get(comicId);
    if (existing) return existing;
  }

  const req = (async (): Promise<ComicEpisode[]> => {
    const q = query(
      collection(db, 'comics', comicId, 'episodes'),
      orderBy('number', 'asc'),
      limit(50),
    );
    try {
      const snap = await withTimeout(getDocsFromServer(q), SDK_PUBLIC_READ_TIMEOUT_MS);
      if (snap.empty && snap.metadata.fromCache) {
        throw new Error('Empty episodes snapshot from cache');
      }
      const items = snap.docs.map((d) => d.data() as ComicEpisode);
      episodesCache.set(comicId, {
        data: items,
        expiresAt: Date.now() + EPISODES_CACHE_TTL_MS,
      });
      writeLocalCache(localKey, items, EPISODES_CACHE_TTL_MS);
      return items;
    } catch (sdkError) {
      if (isQuotaError(sdkError)) {
        const stale =
          episodesCache.get(comicId)?.data ?? readLocalCache<ComicEpisode[]>(localKey, true);
        if (stale && stale.length > 0) return stale;
        handleFirestoreError(sdkError, OperationType.LIST, path);
      }
      console.warn('SDK episodios lento o no disponible; usando respaldo REST:', sdkError);
      try {
        const items = await fetchComicEpisodesRest(comicId);
        episodesCache.set(comicId, {
          data: items,
          expiresAt: Date.now() + EPISODES_CACHE_TTL_MS,
        });
        writeLocalCache(localKey, items, EPISODES_CACHE_TTL_MS);
        return items;
      } catch (restError) {
        const stale =
          episodesCache.get(comicId)?.data ?? readLocalCache<ComicEpisode[]>(localKey, true);
        if (stale && stale.length > 0) {
          return stale;
        }
        handleFirestoreError(restError, OperationType.LIST, path);
      }
    } finally {
      episodesInFlight.delete(comicId);
    }
  })();

  episodesInFlight.set(comicId, req);
  return req;
}

export async function fetchEpisodePanels(
  comicId: string,
  episodeId: string,
  forceRefresh = false,
): Promise<ComicPanel[]> {
  const path = `comics/${comicId}/episodes/${episodeId}/panels`;
  const cacheKey = `${comicId}:${episodeId}`;
  const localKey = `panels_${comicId}_${episodeId}`;
  const now = Date.now();

  if (!forceRefresh) {
    const cached = panelsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    const stored = readLocalCache<ComicPanel[]>(localKey, false);
    if (stored && stored.length > 0) {
      panelsCache.set(cacheKey, { data: stored, expiresAt: now + PANELS_CACHE_TTL_MS });
      return stored;
    }
    const existing = panelsInFlight.get(cacheKey);
    if (existing) return existing;
  }

  const req = (async (): Promise<ComicPanel[]> => {
    const q = query(
      collection(db, 'comics', comicId, 'episodes', episodeId, 'panels'),
      orderBy('order', 'asc'),
      limit(LIMITS.maxPanelsPerEpisode),
    );
    try {
      const snap = await withTimeout(getDocsFromServer(q), SDK_PUBLIC_READ_TIMEOUT_MS);
      if (snap.empty && snap.metadata.fromCache) {
        throw new Error('Empty panels snapshot from cache');
      }
      const items = snap.docs.map((d) => d.data() as ComicPanel);
      panelsCache.set(cacheKey, {
        data: items,
        expiresAt: Date.now() + PANELS_CACHE_TTL_MS,
      });
      writeLocalCache(localKey, items, PANELS_CACHE_TTL_MS);
      return items;
    } catch (sdkError) {
      if (isQuotaError(sdkError)) {
        const stale =
          panelsCache.get(cacheKey)?.data ?? readLocalCache<ComicPanel[]>(localKey, true);
        if (stale && stale.length > 0) return stale;
        handleFirestoreError(sdkError, OperationType.LIST, path);
      }
      console.warn('SDK paneles lento o no disponible; usando respaldo REST:', sdkError);
      try {
        const items = await fetchEpisodePanelsRest(comicId, episodeId, LIMITS.maxPanelsPerEpisode);
        panelsCache.set(cacheKey, {
          data: items,
          expiresAt: Date.now() + PANELS_CACHE_TTL_MS,
        });
        writeLocalCache(localKey, items, PANELS_CACHE_TTL_MS);
        return items;
      } catch (restError) {
        const stale =
          panelsCache.get(cacheKey)?.data ?? readLocalCache<ComicPanel[]>(localKey, true);
        if (stale && stale.length > 0) {
          return stale;
        }
        handleFirestoreError(restError, OperationType.LIST, path);
      }
    } finally {
      panelsInFlight.delete(cacheKey);
    }
  })();

  panelsInFlight.set(cacheKey, req);
  return req;
}

export interface CreateEpisodeInput {
  comicId: string;
  authorId: string;
  number: number;
  title: string;
  notes: string;
  body?: string;
  alignment?: TextAlignment;
  pageUrls: string[];
  currentEpisodeCount: number;
  comicTitle?: string;
  comicStatus?: ComicStatus;
  coverUrl?: string;
  authorName?: string;
  authorHandle?: string;
}

export async function addComicEpisode(input: CreateEpisodeInput): Promise<ComicEpisode> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const notes = input.notes.trim().slice(0, LIMITS.episodeNotesMax);
  const body = (input.body ?? '').slice(0, LIMITS.episodeBodyMax);
  const alignment: TextAlignment = input.alignment ?? 'left';
  const cleanUrls = input.pageUrls
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, LIMITS.episodePagesMax);

  if (title.length < LIMITS.titleMin) {
    throw new Error('El título del capítulo debe tener al menos 2 caracteres.');
  }
  for (const url of cleanUrls) {
    const err = validateOptionalHttpsUrl(url, LIMITS.episodePageUrlMax, 'Cada URL de página');
    if (err) throw new Error(err);
  }

  const number = Math.max(
    LIMITS.episodeNumberMin,
    Math.min(LIMITS.episodeNumberMax, Math.floor(input.number)),
  );
  const episodeId = generateSafeId('ep');
  const path = `comics/${input.comicId}/episodes/${episodeId}`;

  try {
    const batch = writeBatch(db);
    const episodeRef = doc(db, 'comics', input.comicId, 'episodes', episodeId);
    const comicRef = doc(db, 'comics', input.comicId);

    batch.set(episodeRef, {
      episodeId,
      comicId: input.comicId,
      authorId: input.authorId,
      number,
      title,
      notes,
      body,
      alignment,
      panelCount: 0,
      readsCount: 0,
      pageUrls: cleanUrls,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nextCount = Math.min(LIMITS.episodeNumberMax, Math.max(0, input.currentEpisodeCount) + 1);
    batch.update(comicRef, {
      episodeCount: nextCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    invalidateComicCaches(input.comicId);

    if (
      input.comicStatus === 'published' &&
      input.comicTitle &&
      input.authorName &&
      input.authorHandle
    ) {
      await emitAuthorUpdate({
        authorId: input.authorId,
        authorName: input.authorName,
        authorHandle: input.authorHandle,
        comicId: input.comicId,
        comicTitle: input.comicTitle,
        type: 'new_chapter',
        chapterNumber: number,
        chapterTitle: title,
        coverUrl: input.coverUrl ?? '',
      });
    }

    return {
      episodeId,
      comicId: input.comicId,
      authorId: input.authorId,
      number,
      title,
      notes,
      body,
      alignment,
      panelCount: 0,
      readsCount: 0,
      pageUrls: cleanUrls,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface SaveTextStoryBundleInput {
  author: AuthorProfile;
  title: string;
  synopsis: string;
  genre: ComicGenre;
  coverUrl: string;
  status: ComicStatus;
  chapterTitle: string;
  chapterBody: string;
  alignment: TextAlignment;
  authorNote?: string;
  isMature?: boolean;
  tags?: string[];
}

export async function saveTextStoryBundle(
  input: SaveTextStoryBundleInput,
): Promise<ComicWork> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const synopsis = input.synopsis.trim().slice(0, LIMITS.synopsisMax);
  const coverUrl = input.coverUrl.trim();
  const chapterTitle = input.chapterTitle.trim().slice(0, LIMITS.titleMax);
  const body = input.chapterBody.trim().slice(0, LIMITS.episodeBodyMax);
  const notes = (input.authorNote ?? '').trim().slice(0, LIMITS.episodeNotesMax);
  const isMature = Boolean(input.isMature);
  const tags = sanitizeTags(input.tags);

  if (title.length < LIMITS.titleMin) {
    throw new Error('Escribe un título para tu obra (mínimo 2 caracteres).');
  }
  if (synopsis.length < LIMITS.synopsisMin) {
    throw new Error('Escribe una sinopsis de al menos 10 caracteres.');
  }
  if (chapterTitle.length < LIMITS.titleMin) {
    throw new Error('Escribe un título para el capítulo 1.');
  }
  if (body.length < 10) {
    throw new Error('Escribe al menos unas líneas en tu capítulo antes de guardar.');
  }
  const coverErr = validateOptionalImageSource(coverUrl, LIMITS.coverUrlMax, 'La portada');
  if (coverErr) throw new Error(coverErr);

  const comicId = generateSafeId('text');
  const episodeId = generateSafeId('ep');
  const path = `comics/${comicId}`;

  try {
    // 1. Create parent comic first so Master Gate parent exists() passes for episode write
    await setDoc(doc(db, 'comics', comicId), {
      comicId,
      authorId: input.author.authorId,
      authorName: input.author.displayName,
      authorHandle: input.author.handle,
      title,
      synopsis,
      genre: input.genre,
      format: 'text',
      status: input.status,
      language: 'es',
      coverUrl,
      episodeCount: 1,
      isMature,
      tags,
      readsCount: 0,
      uniqueReadersCount: 0,
      engagedReadersCount: 0,
      favoritesCount: 0,
      recentReadsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Save Chapter 1
    await setDoc(doc(db, 'comics', comicId, 'episodes', episodeId), {
      episodeId,
      comicId,
      authorId: input.author.authorId,
      number: 1,
      title: chapterTitle,
      notes,
      body,
      alignment: input.alignment,
      panelCount: 0,
      readsCount: 0,
      pageUrls: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    invalidateComicCaches(comicId);

    if (input.status === 'published') {
      await emitAuthorUpdate({
        authorId: input.author.authorId,
        authorName: input.author.displayName,
        authorHandle: input.author.handle,
        comicId,
        comicTitle: title,
        type: 'new_work',
        chapterNumber: 1,
        chapterTitle,
        coverUrl,
      });
    }

    return {
      comicId,
      authorId: input.author.authorId,
      authorName: input.author.displayName,
      authorHandle: input.author.handle,
      title,
      synopsis,
      genre: input.genre,
      format: 'text',
      status: input.status,
      language: 'es',
      coverUrl,
      episodeCount: 1,
      isMature,
      tags,
      readsCount: 0,
      uniqueReadersCount: 0,
      engagedReadersCount: 0,
      favoritesCount: 0,
      recentReadsCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface SaveComicArtBundleInput {
  author: AuthorProfile;
  title: string;
  synopsis: string;
  genre: ComicGenre;
  coverUrl: string;
  status: ComicStatus;
  episodeTitle: string;
  episodeNotes: string;
  panels: DraftPanelItem[];
  isMature?: boolean;
  tags?: string[];
}

export async function saveComicArtBundle(
  input: SaveComicArtBundleInput,
): Promise<ComicWork> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const synopsis = input.synopsis.trim().slice(0, LIMITS.synopsisMax);
  const episodeTitle = input.episodeTitle.trim().slice(0, LIMITS.titleMax);
  const notes = input.episodeNotes.trim().slice(0, LIMITS.episodeNotesMax);
  const panels = input.panels.slice(0, LIMITS.maxPanelsPerEpisode);
  const isMature = Boolean(input.isMature);
  const tags = sanitizeTags(input.tags);

  if (title.length < LIMITS.titleMin) {
    throw new Error('Escribe un título para tu ComicArt (mínimo 2 caracteres).');
  }
  if (synopsis.length < LIMITS.synopsisMin) {
    throw new Error('Escribe una sinopsis de al menos 10 caracteres.');
  }
  if (episodeTitle.length < LIMITS.titleMin) {
    throw new Error('Escribe un título para el primer capítulo.');
  }
  if (panels.length === 0) {
    throw new Error('Sube al menos 1 panel 9:16 (JPG o PNG) para publicar tu ComicArt.');
  }

  // Default cover to the first 9:16 panel if no custom cover was chosen
  const coverUrl = (input.coverUrl.trim() || panels[0].imageUrl).slice(0, LIMITS.coverUrlMax);
  const coverErr = validateOptionalImageSource(coverUrl, LIMITS.coverUrlMax, 'La portada 9:16');
  if (coverErr) throw new Error(coverErr);

  const comicId = generateSafeId('comic');
  const episodeId = generateSafeId('ep');
  const path = `comics/${comicId}`;

  try {
    // 1. Create parent comic first so Master Gate parent exists() passes for episode & panels
    await setDoc(doc(db, 'comics', comicId), {
      comicId,
      authorId: input.author.authorId,
      authorName: input.author.displayName,
      authorHandle: input.author.handle,
      title,
      synopsis,
      genre: input.genre,
      format: 'comicart',
      status: input.status,
      language: 'es',
      coverUrl,
      episodeCount: 1,
      isMature,
      tags,
      readsCount: 0,
      uniqueReadersCount: 0,
      engagedReadersCount: 0,
      favoritesCount: 0,
      recentReadsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create Episode 1
    await setDoc(doc(db, 'comics', comicId, 'episodes', episodeId), {
      episodeId,
      comicId,
      authorId: input.author.authorId,
      number: 1,
      title: episodeTitle,
      notes,
      body: '',
      alignment: 'left',
      panelCount: panels.length,
      readsCount: 0,
      pageUrls: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3. Batch-write ordered 9:16 JPG/PNG panel docs into subcollection
    const batch = writeBatch(db);
    panels.forEach((panel, index) => {
      const panelId = generateSafeId(`p${index + 1}`);
      batch.set(doc(db, 'comics', comicId, 'episodes', episodeId, 'panels', panelId), {
        panelId,
        episodeId,
        comicId,
        authorId: input.author.authorId,
        order: index + 1,
        imageUrl: panel.imageUrl,
        caption: panel.caption.trim().slice(0, LIMITS.panelCaptionMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    invalidateComicCaches(comicId);

    if (input.status === 'published') {
      await emitAuthorUpdate({
        authorId: input.author.authorId,
        authorName: input.author.displayName,
        authorHandle: input.author.handle,
        comicId,
        comicTitle: title,
        type: 'new_work',
        chapterNumber: 1,
        chapterTitle: episodeTitle,
        coverUrl,
      });
    }

    return {
      comicId,
      authorId: input.author.authorId,
      authorName: input.author.displayName,
      authorHandle: input.author.handle,
      title,
      synopsis,
      genre: input.genre,
      format: 'comicart',
      status: input.status,
      language: 'es',
      coverUrl,
      episodeCount: 1,
      isMature,
      tags,
      readsCount: 0,
      uniqueReadersCount: 0,
      engagedReadersCount: 0,
      favoritesCount: 0,
      recentReadsCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addComicArtEpisodeWithPanels(input: {
  comicId: string;
  authorId: string;
  number: number;
  title: string;
  notes: string;
  panels: DraftPanelItem[];
  currentEpisodeCount: number;
  comicTitle?: string;
  comicStatus?: ComicStatus;
  coverUrl?: string;
  authorName?: string;
  authorHandle?: string;
}): Promise<ComicEpisode> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const notes = input.notes.trim().slice(0, LIMITS.episodeNotesMax);
  const panels = input.panels.slice(0, LIMITS.maxPanelsPerEpisode);

  if (title.length < LIMITS.titleMin) {
    throw new Error('Escribe el título del capítulo.');
  }
  if (panels.length === 0) {
    throw new Error('Sube al menos 1 panel 9:16 (JPG o PNG).');
  }

  const number = Math.max(
    LIMITS.episodeNumberMin,
    Math.min(LIMITS.episodeNumberMax, Math.floor(input.number)),
  );
  const episodeId = generateSafeId('ep');
  const path = `comics/${input.comicId}/episodes/${episodeId}`;

  try {
    await setDoc(doc(db, 'comics', input.comicId, 'episodes', episodeId), {
      episodeId,
      comicId: input.comicId,
      authorId: input.authorId,
      number,
      title,
      notes,
      body: '',
      alignment: 'left',
      panelCount: panels.length,
      readsCount: 0,
      pageUrls: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    panels.forEach((panel, idx) => {
      const panelId = generateSafeId(`p${idx + 1}`);
      batch.set(doc(db, 'comics', input.comicId, 'episodes', episodeId, 'panels', panelId), {
        panelId,
        episodeId,
        comicId: input.comicId,
        authorId: input.authorId,
        order: idx + 1,
        imageUrl: panel.imageUrl,
        caption: panel.caption.trim().slice(0, LIMITS.panelCaptionMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const nextCount = Math.min(LIMITS.episodeNumberMax, Math.max(0, input.currentEpisodeCount) + 1);
    batch.update(doc(db, 'comics', input.comicId), {
      episodeCount: nextCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    invalidateComicCaches(input.comicId);

    if (
      input.comicStatus === 'published' &&
      input.comicTitle &&
      input.authorName &&
      input.authorHandle
    ) {
      await emitAuthorUpdate({
        authorId: input.authorId,
        authorName: input.authorName,
        authorHandle: input.authorHandle,
        comicId: input.comicId,
        comicTitle: input.comicTitle,
        type: 'new_chapter',
        chapterNumber: number,
        chapterTitle: title,
        coverUrl: input.coverUrl ?? '',
      });
    }

    return {
      episodeId,
      comicId: input.comicId,
      authorId: input.authorId,
      number,
      title,
      notes,
      body: '',
      alignment: 'left',
      panelCount: panels.length,
      readsCount: 0,
      pageUrls: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeComicEpisode(
  comicId: string,
  episodeId: string,
  currentEpisodeCount: number,
  episodeReadsCount = 0,
  currentComicReadsCount = 0,
): Promise<void> {
  const path = `comics/${comicId}/episodes/${episodeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'comics', comicId, 'episodes', episodeId));
    batch.update(doc(db, 'comics', comicId), {
      episodeCount: Math.max(0, currentEpisodeCount - 1),
      readsCount: Math.max(0, Math.floor(currentComicReadsCount) - Math.max(0, Math.floor(episodeReadsCount))),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    invalidateComicCaches(comicId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
