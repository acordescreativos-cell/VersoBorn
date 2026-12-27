import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOST_CONFIG,
  ID_PATTERN,
  LIMITS,
  type BoostStatus,
  type ComicBoost,
  type ComicWork,
} from '../types';
import { generateSafeId } from './comicService';
import { formatDonationDate } from './royaltyService';

export async function recordBoostRequest(comic: ComicWork): Promise<ComicBoost> {
  const boostId = generateSafeId('bst');
  const path = `boosts/${boostId}`;
  const requestDate = formatDonationDate();

  const safeAuthorName =
    comic.authorName.trim().slice(0, LIMITS.displayNameMax) || 'Autor VB';
  const safeHandle = comic.authorHandle
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, LIMITS.handleMax);
  const safeTitle = comic.title.trim().slice(0, LIMITS.titleMax) || 'Obra';

  const payload = {
    boostId,
    authorId: comic.authorId,
    authorName: safeAuthorName.length >= LIMITS.displayNameMin ? safeAuthorName : 'Autor VB',
    authorHandle: safeHandle.length >= LIMITS.handleMin ? safeHandle : 'autor_vb',
    comicId: comic.comicId,
    comicTitle: safeTitle.length >= LIMITS.titleMin ? safeTitle : 'Obra VB',
    amount: BOOST_CONFIG.amount,
    durationDays: BOOST_CONFIG.durationDays,
    concept: BOOST_CONFIG.concept,
    requestDate,
    status: 'pendiente' as BoostStatus,
    activatedAt: '',
    expiresAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'boosts', boostId), payload);
    return {
      ...payload,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyBoosts(authorId: string): Promise<ComicBoost[]> {
  if (!ID_PATTERN.test(authorId)) return [];
  try {
    const q = query(
      collection(db, 'boosts'),
      where('authorId', '==', authorId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ComicBoost)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
  } catch {
    return [];
  }
}

export async function fetchAllBoosts(): Promise<ComicBoost[]> {
  try {
    const snap = await getDocs(query(collection(db, 'boosts'), limit(300)));
    return snap.docs
      .map((d) => d.data() as ComicBoost)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'boosts');
  }
}

/**
 * Superuser confirms a $5 boost payment: atomically sets the boost to 'confirmada'
 * for 30 days and marks the target comic as actively featured until expiresAtMs.
 */
export async function confirmBoostAndFeatureComic(
  boost: ComicBoost,
): Promise<{ activatedAt: string; expiresAtMs: number }> {
  const path = `boosts/${boost.boostId}`;
  const nowMs = Date.now();
  const activatedAt = formatDonationDate(new Date(nowMs));
  const expiresAtMs = nowMs + boost.durationDays * 86_400_000;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'boosts', boost.boostId), {
      status: 'confirmada',
      activatedAt,
      expiresAtMs,
      updatedAt: serverTimestamp(),
    });
    if (ID_PATTERN.test(boost.comicId)) {
      batch.update(doc(db, 'comics', boost.comicId), {
        isFeatured: true,
        featuredUntilMs: expiresAtMs,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { activatedAt, expiresAtMs };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates boost status (e.g., 'rechazada', 'expirada', or 'pendiente').
 * When expiring or rejecting a confirmed boost, removes the featured state from the comic.
 */
export async function updateBoostStatus(
  boost: ComicBoost,
  nextStatus: BoostStatus,
): Promise<void> {
  if (!ID_PATTERN.test(boost.boostId)) return;
  const path = `boosts/${boost.boostId}`;

  try {
    const batch = writeBatch(db);
    const shouldClearComicFeature = nextStatus === 'expirada' || nextStatus === 'rechazada';

    batch.update(doc(db, 'boosts', boost.boostId), {
      status: nextStatus,
      ...(shouldClearComicFeature ? { expiresAtMs: 0 } : {}),
      updatedAt: serverTimestamp(),
    });

    if (shouldClearComicFeature && boost.status === 'confirmada' && ID_PATTERN.test(boost.comicId)) {
      batch.update(doc(db, 'comics', boost.comicId), {
        isFeatured: false,
        featuredUntilMs: 0,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBoost(boostId: string): Promise<void> {
  if (!ID_PATTERN.test(boostId)) return;
  const path = `boosts/${boostId}`;
  try {
    await deleteDoc(doc(db, 'boosts', boostId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
