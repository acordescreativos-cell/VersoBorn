import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BUG_REPORT_CATEGORIES,
  LIMITS,
  type BugReport,
  type BugReportCategory,
  type BugReportReporterRole,
  type BugReportScreen,
  type BugReportStatus,
} from '../types';

const BUG_REPORTS_COLLECTION = 'bugReports';

export const BUG_REPORT_SCREEN_LABELS: Record<BugReportScreen, string> = {
  bienvenida: 'Página de bienvenida',
  catalogo: 'Catálogo',
  perfil_lector: 'Perfil del lector',
  perfil_autor: 'Perfil de autor',
};

export const BUG_REPORT_STATUS_META: Record<
  BugReportStatus,
  { label: string; badgeClass: string }
> = {
  pendiente: {
    label: 'Pendiente',
    badgeClass: 'bg-[#F4C96B]/16 text-[#F4C96B] border-[#F4C96B]/35',
  },
  en_revision: {
    label: 'En revisión',
    badgeClass: 'bg-[#4D9EFF]/16 text-[#7AB8FF] border-[#4D9EFF]/35',
  },
  resuelto: {
    label: 'Resuelto',
    badgeClass: 'bg-[#34D399]/16 text-[#6EE7B7] border-[#34D399]/35',
  },
  descartado: {
    label: 'Descartado',
    badgeClass: 'bg-[#9CA3AF]/14 text-[#B0B7CF] border-[#9CA3AF]/28',
  },
};

export interface SubmitBugReportInput {
  screen: BugReportScreen;
  category: BugReportCategory;
  message: string;
  contactEmail?: string;
  reporterId?: string;
  reporterName?: string;
  reporterRole: BugReportReporterRole;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, LIMITS.idMax) || `br_${Date.now()}`;
}

export function collectDeviceSummary(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'Desconocido';
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const deviceLabel = isMobile ? 'Móvil' : 'PC';

  let osLabel = 'SO otro';
  if (/iPhone|iPad|iPod/i.test(ua)) osLabel = 'iOS';
  else if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/Windows/i.test(ua)) osLabel = 'Windows';
  else if (/Mac OS X/i.test(ua)) osLabel = 'macOS';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  let browserLabel = 'Navegador otro';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) browserLabel = 'Facebook App';
  else if (/Instagram/i.test(ua)) browserLabel = 'Instagram App';
  else if (/TikTok|BytedanceWebview/i.test(ua)) browserLabel = 'TikTok App';
  else if (/Edg\//i.test(ua)) browserLabel = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browserLabel = 'Chrome';
  else if (/Firefox\//i.test(ua)) browserLabel = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browserLabel = 'Safari';

  const w = window.innerWidth || 0;
  const h = window.innerHeight || 0;
  const summary = `${deviceLabel} · ${osLabel} · ${browserLabel} · ${w}x${h}`;
  return summary.slice(0, LIMITS.bugDeviceMax);
}

export async function submitBugReport(input: SubmitBugReportInput): Promise<BugReport> {
  const safeMessage = input.message.trim().slice(0, LIMITS.bugMessageMax);
  if (safeMessage.length < LIMITS.bugMessageMin) {
    throw new Error(`Describe la falla con al menos ${LIMITS.bugMessageMin} caracteres.`);
  }

  const safeCategory: BugReportCategory = BUG_REPORT_CATEGORIES.includes(input.category)
    ? input.category
    : 'Otro';
  const safeContactEmail = (input.contactEmail ?? '').trim().slice(0, LIMITS.bugContactMax);
  const safeReporterId = (input.reporterId ?? '').trim().slice(0, LIMITS.idMax);
  const safeReporterName = (input.reporterName ?? '').trim().slice(0, LIMITS.displayNameMax);
  const safeDeviceInfo = collectDeviceSummary();

  const ref = doc(collection(db, BUG_REPORTS_COLLECTION));
  const reportId = sanitizeId(ref.id);
  const docRef = doc(db, BUG_REPORTS_COLLECTION, reportId);

  const payload = {
    reportId,
    screen: input.screen,
    category: safeCategory,
    message: safeMessage,
    contactEmail: safeContactEmail,
    reporterId: safeReporterId,
    reporterName: safeReporterName,
    reporterRole: input.reporterRole,
    deviceInfo: safeDeviceInfo,
    status: 'pendiente' as BugReportStatus,
    adminNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return {
      ...payload,
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${BUG_REPORTS_COLLECTION}/${reportId}`);
    throw err;
  }
}

export async function fetchBugReports(maxDocs = 120): Promise<BugReport[]> {
  try {
    const q = query(collection(db, BUG_REPORTS_COLLECTION), limit(Math.min(Math.max(maxDocs, 1), 200)));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as BugReport);
    items.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, BUG_REPORTS_COLLECTION);
    throw err;
  }
}

export async function updateBugReportStatus(
  reportId: string,
  status: BugReportStatus,
  adminNotes: string,
): Promise<void> {
  const safeId = sanitizeId(reportId);
  const safeNotes = adminNotes.trim().slice(0, LIMITS.bugAdminNotesMax);
  const docRef = doc(db, BUG_REPORTS_COLLECTION, safeId);
  try {
    await updateDoc(docRef, {
      status,
      adminNotes: safeNotes,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${BUG_REPORTS_COLLECTION}/${safeId}`);
    throw err;
  }
}

export async function deleteBugReport(reportId: string): Promise<void> {
  const safeId = sanitizeId(reportId);
  const docRef = doc(db, BUG_REPORTS_COLLECTION, safeId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${BUG_REPORTS_COLLECTION}/${safeId}`);
    throw err;
  }
}
