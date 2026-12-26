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
  ROYALTY_CONFIG,
  type AuthorBankInfo,
  type AuthorDonation,
  type ComicWork,
  type DonationStatus,
} from '../types';
import { generateSafeId } from './comicService';

export function formatDonationDate(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface RecordDonationInput {
  comic: ComicWork;
  donorId?: string | null;
  donorName?: string | null;
}

export async function recordAuthorDonation(input: RecordDonationInput): Promise<AuthorDonation> {
  const { comic } = input;
  const donationId = generateSafeId('don');
  const path = `donations/${donationId}`;
  const donationDate = formatDonationDate();

  const safeAuthorName =
    comic.authorName.trim().slice(0, LIMITS.displayNameMax) || 'Autor VB';
  const safeHandle = comic.authorHandle
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, LIMITS.handleMax);
  const safeTitle = comic.title.trim().slice(0, LIMITS.titleMax) || 'Obra';
  const safeDonorId = (input.donorId ?? '').trim().slice(0, LIMITS.idMax);
  const safeDonorName = (input.donorName ?? '').trim().slice(0, LIMITS.displayNameMax);

  const payload = {
    donationId,
    authorId: comic.authorId,
    authorName: safeAuthorName.length >= LIMITS.displayNameMin ? safeAuthorName : 'Autor VB',
    authorHandle: safeHandle.length >= LIMITS.handleMin ? safeHandle : 'autor_vb',
    comicId: comic.comicId,
    comicTitle: safeTitle.length >= LIMITS.titleMin ? safeTitle : 'Obra VB',
    donorId: safeDonorId,
    donorName: safeDonorName,
    amount: ROYALTY_CONFIG.donationAmount,
    authorShare: ROYALTY_CONFIG.authorShare,
    platformShare: ROYALTY_CONFIG.platformShare,
    concept: ROYALTY_CONFIG.concept,
    donationDate,
    status: 'pendiente' as DonationStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'donations', donationId), payload);
    return {
      ...payload,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyBankInfo(authorId: string): Promise<AuthorBankInfo | null> {
  if (!ID_PATTERN.test(authorId)) return null;
  try {
    const snap = await getDoc(doc(db, 'authors', authorId, 'private', 'bank'));
    if (!snap.exists()) return null;
    return snap.data() as AuthorBankInfo;
  } catch {
    return null;
  }
}

export async function fetchAuthorBankInfoAsAdmin(
  authorId: string,
): Promise<AuthorBankInfo | null> {
  if (!ID_PATTERN.test(authorId)) return null;
  try {
    const snap = await getDoc(doc(db, 'authors', authorId, 'private', 'bank'));
    if (!snap.exists()) return null;
    return snap.data() as AuthorBankInfo;
  } catch {
    return null;
  }
}

export interface SaveBankInfoInput {
  authorId: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  accountType: 'ahorro' | 'corriente';
  country: string;
  notes?: string;
}

export async function saveMyBankInfo(input: SaveBankInfoInput): Promise<AuthorBankInfo> {
  const bankName = input.bankName.trim().slice(0, LIMITS.bankNameMax);
  const accountHolder = input.accountHolder.trim().slice(0, LIMITS.accountHolderMax);
  const accountNumber = input.accountNumber.trim().slice(0, LIMITS.accountNumberMax);
  const country = input.country.trim().slice(0, LIMITS.countryMax);
  const notes = (input.notes ?? '').trim().slice(0, LIMITS.bankNotesMax);

  if (bankName.length < 2) throw new Error('Ingresa el nombre del banco.');
  if (accountHolder.length < 2) throw new Error('Ingresa el nombre del titular de la cuenta.');
  if (accountNumber.length < 4) throw new Error('Ingresa un número de cuenta válido.');
  if (country.length < 2) throw new Error('Ingresa el país de tu banco.');

  const path = `authors/${input.authorId}/private/bank`;
  const payload = {
    authorId: input.authorId,
    bankName,
    accountHolder,
    accountNumber,
    accountType: input.accountType,
    country,
    notes,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'authors', input.authorId, 'private', 'bank'), payload);
    return {
      ...payload,
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMyDonations(authorId: string): Promise<AuthorDonation[]> {
  if (!ID_PATTERN.test(authorId)) return [];
  try {
    const q = query(
      collection(db, 'donations'),
      where('authorId', '==', authorId),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AuthorDonation)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
  } catch {
    return [];
  }
}

export async function fetchAllDonations(): Promise<AuthorDonation[]> {
  try {
    const snap = await getDocs(query(collection(db, 'donations'), limit(300)));
    return snap.docs
      .map((d) => d.data() as AuthorDonation)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'donations');
  }
}

export async function updateDonationStatus(
  donationId: string,
  status: DonationStatus,
): Promise<void> {
  if (!ID_PATTERN.test(donationId)) return;
  const path = `donations/${donationId}`;
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDonation(donationId: string): Promise<void> {
  if (!ID_PATTERN.test(donationId)) return;
  const path = `donations/${donationId}`;
  try {
    await deleteDoc(doc(db, 'donations', donationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
