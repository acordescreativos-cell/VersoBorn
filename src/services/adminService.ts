import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ID_PATTERN,
  LIMITS,
  type AuthorProfile,
  type ComicStatus,
  type ComicWork,
  type ModerationNotice,
  type ModerationReasonCategory,
  type ModerationSeverity,
  type ReaderProfile,
} from '../types';
import { generateSafeId } from './comicService';

export interface AdminSnapshotData {
  authors: AuthorProfile[];
  readers: ReaderProfile[];
  comics: ComicWork[];
  notices: ModerationNotice[];
  partialErrors?: string[];
}

export async function fetchAdminSnapshot(): Promise<AdminSnapshotData> {
  const [authorsRes, readersRes, comicsRes, noticesRes] = await Promise.allSettled([
    getDocs(query(collection(db, 'authors'), limit(200))),
    getDocs(query(collection(db, 'readers'), limit(200))),
    getDocs(query(collection(db, 'comics'), limit(200))),
    getDocs(query(collection(db, 'moderationNotices'), limit(200))),
  ]);

  const partialErrors: string[] = [];
  let sawQuotaExceeded = false;
  const labelFor = (name: string, reason: unknown) => {
    const code = (reason as { code?: string } | undefined)?.code;
    const msg = reason instanceof Error ? reason.message : '';
    if (code === 'resource-exhausted' || msg.includes('resource-exhausted') || msg.includes('Quota')) {
      sawQuotaExceeded = true;
      return name;
    }
    return code ? `${name} (${code})` : name;
  };

  if (authorsRes.status === 'rejected') partialErrors.push(labelFor('autores', authorsRes.reason));
  if (readersRes.status === 'rejected') partialErrors.push(labelFor('lectores', readersRes.reason));
  if (comicsRes.status === 'rejected') partialErrors.push(labelFor('obras', comicsRes.reason));
  if (noticesRes.status === 'rejected') partialErrors.push(labelFor('avisos', noticesRes.reason));

  if (partialErrors.length === 4) {
    if (sawQuotaExceeded) {
      throw new Error(
        'Cuota diaria gratuita de Firebase alcanzada. Se reinicia automáticamente a medianoche (hora del Pacífico).',
      );
    }
    throw new Error(`No pudimos cargar las colecciones: ${partialErrors.join(', ')}`);
  }

  if (sawQuotaExceeded && partialErrors.length > 0) {
    const onlyQuota = partialErrors.every((e) => !e.includes('('));
    if (onlyQuota) {
      partialErrors.splice(
        0,
        partialErrors.length,
        `${partialErrors.join(', ')} (cuota diaria gratuita de Firebase alcanzada; se reinicia a medianoche, hora del Pacífico)`,
      );
    }
  }

  const authors =
    authorsRes.status === 'fulfilled'
      ? authorsRes.value.docs.map((d) => d.data() as AuthorProfile)
      : [];
  const readers =
    readersRes.status === 'fulfilled'
      ? readersRes.value.docs.map((d) => d.data() as ReaderProfile)
      : [];
  const comics =
    comicsRes.status === 'fulfilled'
      ? comicsRes.value.docs.map((d) => d.data() as ComicWork)
      : [];
  const notices =
    noticesRes.status === 'fulfilled'
      ? noticesRes.value.docs
          .map((d) => d.data() as ModerationNotice)
          .sort((a, b) => {
            const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            return bSec - aSec;
          })
      : [];

  return { authors, readers, comics, notices, partialErrors };
}

export async function fetchAuthorPrivateEmail(authorId: string): Promise<string | null> {
  if (!ID_PATTERN.test(authorId)) return null;
  try {
    const snap = await getDoc(doc(db, 'authors', authorId, 'private', 'info'));
    if (!snap.exists()) return null;
    const email = (snap.data() as { email?: string }).email;
    return typeof email === 'string' && email.trim() ? email.trim() : null;
  } catch {
    return null;
  }
}

export async function toggleComicFeatured(comicId: string, nextFeatured: boolean): Promise<void> {
  if (!ID_PATTERN.test(comicId)) return;
  const path = `comics/${comicId}`;
  try {
    await updateDoc(doc(db, 'comics', comicId), {
      isFeatured: Boolean(nextFeatured),
      featuredUntilMs: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setComicBlockedState(
  comicId: string,
  isBlocked: boolean,
  blockedReason: string,
  nextStatus: ComicStatus,
): Promise<void> {
  if (!ID_PATTERN.test(comicId)) return;
  const path = `comics/${comicId}`;
  try {
    await updateDoc(doc(db, 'comics', comicId), {
      isBlocked: Boolean(isBlocked),
      blockedReason: blockedReason.trim().slice(0, LIMITS.blockedReasonMax),
      status: isBlocked ? 'draft' : nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface SendModerationNoticeInput {
  authorId: string;
  authorName: string;
  authorHandle: string;
  comicId?: string;
  comicTitle?: string;
  severity: ModerationSeverity;
  reasonCategory: ModerationReasonCategory;
  message: string;
  alsoBlockWork?: boolean;
}

export async function sendModerationNotice(
  input: SendModerationNoticeInput,
): Promise<ModerationNotice> {
  const message = input.message.trim().slice(0, LIMITS.noticeMessageMax);
  if (message.length < LIMITS.noticeMessageMin) {
    throw new Error('Escribe un mensaje de aviso de al menos 10 caracteres.');
  }

  const comicId = (input.comicId ?? '').trim();
  const comicTitle = (input.comicTitle ?? '').trim().slice(0, LIMITS.titleMax);
  const safeAuthorName = input.authorName.trim().slice(0, LIMITS.displayNameMax) || 'Autor';
  const safeHandle = input.authorHandle
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, LIMITS.handleMax);

  const noticeId = generateSafeId('mod');
  const path = `moderationNotices/${noticeId}`;

  const effectiveSeverity: ModerationSeverity = input.alsoBlockWork ? 'blocked' : input.severity;

  try {
    await setDoc(doc(db, 'moderationNotices', noticeId), {
      noticeId,
      authorId: input.authorId,
      authorName: safeAuthorName.length >= LIMITS.displayNameMin ? safeAuthorName : 'Autor VB',
      authorHandle: safeHandle.length >= LIMITS.handleMin ? safeHandle : 'autor_vb',
      comicId,
      comicTitle,
      severity: effectiveSeverity,
      reasonCategory: input.reasonCategory,
      message,
      readByAuthor: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.alsoBlockWork && comicId && ID_PATTERN.test(comicId)) {
      await setComicBlockedState(
        comicId,
        true,
        `${input.reasonCategory}: ${message}`.slice(0, LIMITS.blockedReasonMax),
        'draft',
      );
    }

    return {
      noticeId,
      authorId: input.authorId,
      authorName: safeAuthorName.length >= LIMITS.displayNameMin ? safeAuthorName : 'Autor VB',
      authorHandle: safeHandle.length >= LIMITS.handleMin ? safeHandle : 'autor_vb',
      comicId,
      comicTitle,
      severity: effectiveSeverity,
      reasonCategory: input.reasonCategory,
      message,
      readByAuthor: false,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteModerationNotice(noticeId: string): Promise<void> {
  if (!ID_PATTERN.test(noticeId)) return;
  const path = `moderationNotices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'moderationNotices', noticeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Author-side reading & acknowledgement of received notices ===
export async function fetchMyModerationNotices(authorId: string): Promise<ModerationNotice[]> {
  if (!ID_PATTERN.test(authorId)) return [];
  const path = 'moderationNotices';
  try {
    const q = query(
      collection(db, path),
      where('authorId', '==', authorId),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ModerationNotice)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
  } catch {
    return [];
  }
}

export async function markModerationNoticeRead(noticeId: string): Promise<void> {
  if (!ID_PATTERN.test(noticeId)) return;
  const path = `moderationNotices/${noticeId}`;
  try {
    await updateDoc(doc(db, 'moderationNotices', noticeId), {
      readByAuthor: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
