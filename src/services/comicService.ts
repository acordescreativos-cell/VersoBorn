import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
  DATA_IMAGE_PATTERN,
  HANDLE_PATTERN,
  HTTPS_URL_PATTERN,
  ID_PATTERN,
  LIMITS,
  type AuthorProfile,
  type ComicEpisode,
  type ComicGenre,
  type ComicStatus,
  type ComicWork,
  type FavoriteComic,
  type ReaderProfile,
} from '../types';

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
    return favData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFavoriteComic(readerId: string, comicId: string): Promise<void> {
  const path = `readers/${readerId}/favorites/${comicId}`;
  try {
    await deleteDoc(doc(db, 'readers', readerId, 'favorites', comicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === Comics ===
export async function fetchPublishedComics(maxItems = 50): Promise<ComicWork[]> {
  const path = 'comics';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(maxItems));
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
  status: ComicStatus;
  language?: string;
  coverUrl: string;
}

export async function saveComic(input: SaveComicInput): Promise<ComicWork> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const synopsis = input.synopsis.trim().slice(0, LIMITS.synopsisMax);
  const coverUrl = input.coverUrl.trim();
  const language = (input.language ?? 'es').trim().slice(0, LIMITS.languageMax) || 'es';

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
        status: input.status,
        language,
        coverUrl,
        episodeCount: 0,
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
        status: input.status,
        language,
        coverUrl,
        updatedAt: serverTimestamp(),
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
      status: input.status,
      language,
      coverUrl,
      episodeCount: 0,
    };
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeComic(comicId: string): Promise<void> {
  const path = `comics/${comicId}`;
  try {
    await deleteDoc(doc(db, 'comics', comicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchComicEpisodes(comicId: string): Promise<ComicEpisode[]> {
  const path = `comics/${comicId}/episodes`;
  try {
    const q = query(
      collection(db, 'comics', comicId, 'episodes'),
      orderBy('number', 'asc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ComicEpisode);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateEpisodeInput {
  comicId: string;
  authorId: string;
  number: number;
  title: string;
  notes: string;
  pageUrls: string[];
  currentEpisodeCount: number;
}

export async function addComicEpisode(input: CreateEpisodeInput): Promise<ComicEpisode> {
  const title = input.title.trim().slice(0, LIMITS.titleMax);
  const notes = input.notes.trim().slice(0, LIMITS.episodeNotesMax);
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

    return {
      episodeId,
      comicId: input.comicId,
      authorId: input.authorId,
      number,
      title,
      notes,
      pageUrls: cleanUrls,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeComicEpisode(
  comicId: string,
  episodeId: string,
  currentEpisodeCount: number,
): Promise<void> {
  const path = `comics/${comicId}/episodes/${episodeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'comics', comicId, 'episodes', episodeId));
    batch.update(doc(db, 'comics', comicId), {
      episodeCount: Math.max(0, currentEpisodeCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
