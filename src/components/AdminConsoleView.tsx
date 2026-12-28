import { useEffect, useMemo, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  BellRing,
  Bug,
  CheckCircle2,
  Coins,
  Eye,
  FileText,
  Flame,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Rocket,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  deleteModerationNotice,
  fetchAdminSnapshot,
  fetchAuthorPrivateEmail,
  sendModerationNotice,
  setComicBlockedState,
  toggleComicFeatured,
  type AdminSnapshotData,
} from '../services/adminService';
import { fetchComicEpisodes, fetchEpisodePanels } from '../services/comicService';
import { isSuperAdminEmail } from '../utils/admin';
import {
  computeDiscoveryScore,
  formatCompactCount,
  isComicActivelyFeatured,
} from '../utils/discoveryAlgorithm';
import {
  LIMITS,
  MODERATION_REASON_CATEGORIES,
  type AuthorProfile,
  type ComicEpisode,
  type ComicPanel,
  type ComicWork,
  type ModerationNotice,
  type ModerationReasonCategory,
  type ModerationSeverity,
} from '../types';
import { AdminBoostsTab } from './AdminBoostsTab';
import { AdminBugReportsTab } from './AdminBugReportsTab';
import { AdminRoyaltiesTab } from './AdminRoyaltiesTab';
import { AdminTrafficTab } from './AdminTrafficTab';
import { CoverArtwork } from './CoverArtwork';
import { RichTextRenderer } from './RichTextRenderer';

interface AdminConsoleViewProps {
  user: User | null;
  onBack: () => void;
  onOpenReader: (comic: ComicWork) => void;
}

type AdminTab = 'overview' | 'traffic' | 'rankings' | 'mature' | 'users' | 'royalties' | 'boosts' | 'notices' | 'reports';
type RankingSort = 'trending' | 'popular' | 'engaged' | 'recent';
type ContentFilter = 'all' | 'featured' | 'published' | 'draft' | 'blocked' | 'mature' | 'text' | 'comicart';

function formatDate(raw: unknown): string {
  const sec = (raw as { seconds?: number } | undefined)?.seconds;
  if (!sec) return 'Reciente';
  return new Date(sec * 1000).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const SEVERITY_LABELS: Record<ModerationSeverity, string> = {
  warning: 'Aviso preventivo',
  urgent: 'Advertencia urgente',
  blocked: 'Bloqueo de obra',
};

const QUICK_TEMPLATES: { label: string; category: ModerationReasonCategory; severity: ModerationSeverity; block: boolean; text: string }[] = [
  {
    label: 'Etiquetar +18',
    category: 'Contenido +18 sin etiquetar',
    severity: 'warning',
    block: false,
    text: 'Hemos revisado tu obra y contiene temas dirigidos a adultos. Por favor edita la ficha y activa la casilla "+18" en las próximas 24 horas para evitar un bloqueo temporal.',
  },
  {
    label: 'Infracción legal',
    category: 'Contenido ilegal',
    severity: 'blocked',
    block: true,
    text: 'Tu obra ha sido retirada temporalmente del catálogo público por posible incumplimiento de nuestras normas o leyes vigentes. Si consideras que se trata de un error, responde con las aclaraciones correspondientes.',
  },
  {
    label: 'Derechos de autor',
    category: 'Derechos de autor',
    severity: 'urgent',
    block: false,
    text: 'Se requiere verificar que posees los derechos de las imágenes o textos publicados en esta obra. Si no es contenido original o autorizado, retíralo o se bloqueará preventivamente.',
  },
];

export function AdminConsoleView({ user, onBack, onOpenReader }: AdminConsoleViewProps) {
  const isAuthorized = isSuperAdminEmail(user?.email, user?.emailVerified);

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingReportsCount, setPendingReportsCount] = useState<number | null>(null);

  const [snapshot, setSnapshot] = useState<AdminSnapshotData>({
    authors: [],
    readers: [],
    comics: [],
    notices: [],
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [rankingSort, setRankingSort] = useState<RankingSort>('trending');
  const [contentFilter, setContentFilter] = useState<ContentFilter>('all');
  const [usersSubTab, setUsersSubTab] = useState<'authors' | 'readers'>('authors');

  // Revealed author emails (fetched on demand via single-doc get)
  const [authorEmails, setAuthorEmails] = useState<Record<string, string | null>>({});

  // Content inspector modal
  const [inspectComic, setInspectComic] = useState<ComicWork | null>(null);
  const [inspectEpisodes, setInspectEpisodes] = useState<ComicEpisode[]>([]);
  const [inspectPanels, setInspectPanels] = useState<Record<string, ComicPanel[]>>({});
  const [inspectLoading, setInspectLoading] = useState(false);

  // Notice / block modal
  const [noticeTarget, setNoticeTarget] = useState<{
    authorId: string;
    authorName: string;
    authorHandle: string;
    comic?: ComicWork;
  } | null>(null);
  const [noticeSeverity, setNoticeSeverity] = useState<ModerationSeverity>('warning');
  const [noticeCategory, setNoticeCategory] = useState<ModerationReasonCategory>(
    'Contenido +18 sin etiquetar',
  );
  const [noticeMessage, setNoticeMessage] = useState('');
  const [alsoBlockWork, setAlsoBlockWork] = useState(false);
  const [sendingNotice, setSendingNotice] = useState(false);
  const [busyComicId, setBusyComicId] = useState<string | null>(null);

  const showNoticeToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const loadData = async () => {
    if (!isAuthorized) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminSnapshot();
      setSnapshot(data);
      if (data.partialErrors && data.partialErrors.length > 0) {
        setErrorMsg(`Algunas secciones no cargaron: ${data.partialErrors.join(', ')}.`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'No pudimos cargar el resumen de la plataforma.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      void loadData();
    }
  }, [isAuthorized]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isSuperAdminEmail(cred.user.email, cred.user.emailVerified)) {
        setAuthError('Esta cuenta no tiene permisos para acceder a esta sección.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Inicio de sesión cancelado.'
          : 'No se pudo completar el inicio de sesión.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleToggleFeatured = async (comic: ComicWork) => {
    setBusyComicId(comic.comicId);
    const nextVal = !isComicActivelyFeatured(comic);
    try {
      await toggleComicFeatured(comic.comicId, nextVal);
      setSnapshot((prev) => ({
        ...prev,
        comics: prev.comics.map((c) =>
          c.comicId === comic.comicId ? { ...c, isFeatured: nextVal, featuredUntilMs: 0 } : c,
        ),
      }));
      showNoticeToast(nextVal ? `«${comic.title}» marcada como destacada.` : 'Obra quitada de destacadas.');
    } catch {
      setErrorMsg('No pudimos actualizar el estado destacado.');
    } finally {
      setBusyComicId(null);
    }
  };

  const handleUnblockComic = async (comic: ComicWork) => {
    setBusyComicId(comic.comicId);
    try {
      await setComicBlockedState(comic.comicId, false, '', 'published');
      setSnapshot((prev) => ({
        ...prev,
        comics: prev.comics.map((c) =>
          c.comicId === comic.comicId
            ? { ...c, isBlocked: false, blockedReason: '', status: 'published' }
            : c,
        ),
      }));
      showNoticeToast(`«${comic.title}» desbloqueada y publicada nuevamente.`);
    } catch {
      setErrorMsg('No pudimos desbloquear esta obra.');
    } finally {
      setBusyComicId(null);
    }
  };

  const openInspector = async (comic: ComicWork) => {
    setInspectComic(comic);
    setInspectEpisodes([]);
    setInspectPanels({});
    setInspectLoading(true);
    try {
      const eps = await fetchComicEpisodes(comic.comicId);
      setInspectEpisodes(eps);
      const loadedPanels: Record<string, ComicPanel[]> = {};
      await Promise.all(
        eps.slice(0, 3).map(async (ep) => {
          if ((ep.panelCount ?? 0) > 0) {
            const p = await fetchEpisodePanels(comic.comicId, ep.episodeId).catch(() => []);
            loadedPanels[ep.episodeId] = p;
          }
        }),
      );
      setInspectPanels(loadedPanels);
    } catch {
      setErrorMsg('No pudimos cargar el contenido completo de la obra.');
    } finally {
      setInspectLoading(false);
    }
  };

  const loadPanelsForEpisode = async (comicId: string, episodeId: string) => {
    if (inspectPanels[episodeId]) return;
    const p = await fetchEpisodePanels(comicId, episodeId).catch(() => []);
    setInspectPanels((prev) => ({ ...prev, [episodeId]: p }));
  };

  const openNoticeModal = (target: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    comic?: ComicWork;
  }) => {
    setNoticeTarget(target);
    setNoticeSeverity(target.comic?.isMature ? 'warning' : 'warning');
    setNoticeCategory(
      target.comic?.isMature ? 'Otro' : 'Contenido +18 sin etiquetar',
    );
    setNoticeMessage('');
    setAlsoBlockWork(false);
    setErrorMsg(null);
  };

  const handleSendNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTarget) return;
    setSendingNotice(true);
    setErrorMsg(null);
    try {
      const created = await sendModerationNotice({
        authorId: noticeTarget.authorId,
        authorName: noticeTarget.authorName,
        authorHandle: noticeTarget.authorHandle,
        comicId: noticeTarget.comic?.comicId,
        comicTitle: noticeTarget.comic?.title,
        severity: noticeSeverity,
        reasonCategory: noticeCategory,
        message: noticeMessage,
        alsoBlockWork: Boolean(noticeTarget.comic && alsoBlockWork),
      });

      setSnapshot((prev) => ({
        ...prev,
        notices: [created, ...prev.notices],
        comics:
          noticeTarget.comic && alsoBlockWork
            ? prev.comics.map((c) =>
                c.comicId === noticeTarget.comic!.comicId
                  ? {
                      ...c,
                      isBlocked: true,
                      blockedReason: `${noticeCategory}: ${noticeMessage}`.slice(
                        0,
                        LIMITS.blockedReasonMax,
                      ),
                      status: 'draft',
                    }
                  : c,
              )
            : prev.comics,
      }));

      showNoticeToast(
        alsoBlockWork && noticeTarget.comic
          ? `Aviso enviado y «${noticeTarget.comic.title}» bloqueada del catálogo.`
          : `Aviso enviado a ${noticeTarget.authorName}.`,
      );
      setNoticeTarget(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos enviar el aviso.',
      );
    } finally {
      setSendingNotice(false);
    }
  };

  const handleDeleteNotice = async (noticeId: string) => {
    try {
      await deleteModerationNotice(noticeId);
      setSnapshot((prev) => ({
        ...prev,
        notices: prev.notices.filter((n) => n.noticeId !== noticeId),
      }));
      showNoticeToast('Aviso eliminado del historial.');
    } catch {
      setErrorMsg('No pudimos eliminar el aviso.');
    }
  };

  const handleRevealEmail = async (authorId: string) => {
    if (authorId in authorEmails) return;
    const email = await fetchAuthorPrivateEmail(authorId);
    setAuthorEmails((prev) => ({ ...prev, [authorId]: email }));
  };

  // === Derived metrics ===
  const metrics = useMemo(() => {
    const { authors, readers, comics, notices } = snapshot;
    const publishedCount = comics.filter((c) => c.status === 'published' && !c.isBlocked).length;
    const draftCount = comics.filter((c) => c.status === 'draft' && !c.isBlocked).length;
    const blockedCount = comics.filter((c) => Boolean(c.isBlocked)).length;
    const featuredCount = comics.filter((c) => isComicActivelyFeatured(c)).length;
    const matureComics = comics.filter((c) => Boolean(c.isMature));
    const matureAuthorIds = new Set(matureComics.map((c) => c.authorId));
    const textCount = comics.filter((c) => c.format === 'text').length;
    const comicArtCount = comics.filter((c) => c.format !== 'text').length;
    const totalReads = comics.reduce((acc, c) => acc + Math.max(0, c.readsCount ?? 0), 0);
    const totalUnique = comics.reduce((acc, c) => acc + Math.max(0, c.uniqueReadersCount ?? 0), 0);
    const totalEngaged = comics.reduce((acc, c) => acc + Math.max(0, c.engagedReadersCount ?? 0), 0);

    const genreCounts = new Map<string, number>();
    for (const c of comics) {
      genreCounts.set(c.genre, (genreCounts.get(c.genre) ?? 0) + 1);
    }
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      totalAuthors: authors.length,
      totalReaders: readers.length,
      totalComics: comics.length,
      publishedCount,
      draftCount,
      blockedCount,
      featuredCount,
      matureCount: matureComics.length,
      matureAuthorsCount: matureAuthorIds.size,
      textCount,
      comicArtCount,
      totalReads,
      totalUnique,
      totalEngaged,
      totalNotices: notices.length,
      unreadNotices: notices.filter((n) => !n.readByAuthor).length,
      topGenres,
    };
  }, [snapshot]);

  const filteredComics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = snapshot.comics.filter((c) => {
      if (tab === 'mature' && !c.isMature) return false;
      if (contentFilter === 'featured' && !isComicActivelyFeatured(c)) return false;
      if (contentFilter === 'published' && (c.status !== 'published' || c.isBlocked)) return false;
      if (contentFilter === 'draft' && (c.status !== 'draft' || c.isBlocked)) return false;
      if (contentFilter === 'blocked' && !c.isBlocked) return false;
      if (contentFilter === 'mature' && !c.isMature) return false;
      if (contentFilter === 'text' && c.format !== 'text') return false;
      if (contentFilter === 'comicart' && c.format === 'text') return false;

      if (q) {
        const hitTitle = c.title.toLowerCase().includes(q);
        const hitAuthor = c.authorName.toLowerCase().includes(q) || c.authorHandle.toLowerCase().includes(q);
        const hitGenre = c.genre.toLowerCase().includes(q);
        const hitTag = (c.tags ?? []).some((t) => t.includes(q.replace(/^#/, '')));
        return hitTitle || hitAuthor || hitGenre || hitTag;
      }
      return true;
    });

    const nowSec = Date.now() / 1000;
    return [...list].sort((a, b) => {
      if (rankingSort === 'popular') return (b.readsCount ?? 0) - (a.readsCount ?? 0);
      if (rankingSort === 'engaged') {
        return (b.engagedReadersCount ?? 0) - (a.engagedReadersCount ?? 0);
      }
      if (rankingSort === 'recent') {
        const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      }
      return computeDiscoveryScore(b, nowSec) - computeDiscoveryScore(a, nowSec);
    });
  }, [snapshot.comics, tab, contentFilter, searchQuery, rankingSort]);

  const matureAuthorsSummary = useMemo(() => {
    const map = new Map<
      string,
      { authorId: string; authorName: string; authorHandle: string; matureWorks: ComicWork[]; totalReads: number }
    >();
    for (const c of snapshot.comics) {
      if (!c.isMature) continue;
      const entry = map.get(c.authorId) ?? {
        authorId: c.authorId,
        authorName: c.authorName,
        authorHandle: c.authorHandle,
        matureWorks: [],
        totalReads: 0,
      };
      entry.matureWorks.push(c);
      entry.totalReads += Math.max(0, c.readsCount ?? 0);
      map.set(c.authorId, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.matureWorks.length - a.matureWorks.length);
  }, [snapshot.comics]);

  const authorStatsMap = useMemo(() => {
    const map = new Map<string, { works: number; mature: number; reads: number; blocked: number; notices: number }>();
    for (const c of snapshot.comics) {
      const curr = map.get(c.authorId) ?? { works: 0, mature: 0, reads: 0, blocked: 0, notices: 0 };
      curr.works += 1;
      if (c.isMature) curr.mature += 1;
      if (c.isBlocked) curr.blocked += 1;
      curr.reads += Math.max(0, c.readsCount ?? 0);
      map.set(c.authorId, curr);
    }
    for (const n of snapshot.notices) {
      const curr = map.get(n.authorId) ?? { works: 0, mature: 0, reads: 0, blocked: 0, notices: 0 };
      curr.notices += 1;
      map.set(n.authorId, curr);
    }
    return map;
  }, [snapshot.comics, snapshot.notices]);

  // === Neutral Private Gate (reveals ZERO platform information to unauthorized users) ===
  if (!user || !isAuthorized) {
    return (
      <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl bg-[#111526] border border-[#F4C96B]/20 p-6 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#191F36] flex items-center justify-center text-[#F4C96B]">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-bold">Acceso restringido</h1>
          <p className="text-xs text-[#B0B7CF] leading-relaxed">
            {user
              ? 'Tu sesión actual no tiene autorización para esta sección.'
              : 'Inicia sesión con la cuenta autorizada para continuar.'}
          </p>

          {(authError || (user && !isAuthorized)) && (
            <p role="alert" className="text-xs text-[#FF7B85]">
              {authError || 'Acceso denegado.'}
            </p>
          )}

          {!user ? (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={authLoading}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#F9F4E8] hover:bg-white text-[#090B14] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Verificando...' : 'Continuar con Google'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full min-h-[46px] px-5 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cambiar cuenta</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBack}
            className="text-xs text-[#B0B7CF] hover:text-white cursor-pointer mt-1"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#090B14]/94 backdrop-blur-md border-b border-[#F4C96B]/22">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-[#F4C96B] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Inicio</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#F4C96B] shrink-0" />
            <h1 className="font-display text-sm sm:text-base font-bold truncate">
              Panel de control privado
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Actualizar datos"
              className="min-h-[38px] min-w-[38px] rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#F4C96B] flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth).then(onBack)}
              aria-label="Cerrar sesión"
              className="min-h-[38px] min-w-[38px] rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#D4DAEE] hover:text-[#FF7B85] flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1" role="tablist" aria-label="Secciones de control">
            {(
              [
                { id: 'overview', label: 'Resumen', icon: BarChart3 },
                { id: 'traffic', label: 'Tráfico', icon: Activity },
                { id: 'rankings', label: 'Rankings y obras', icon: Flame },
                { id: 'mature', label: `Moderación +18 (${metrics.matureCount})`, icon: ShieldAlert },
                { id: 'users', label: `Usuarios (${metrics.totalAuthors + metrics.totalReaders})`, icon: Users },
                { id: 'royalties', label: 'Distribución de regalías', icon: Coins },
                { id: 'boosts', label: 'Impulsos ($5)', icon: Rocket },
                { id: 'notices', label: `Avisos (${metrics.totalNotices})`, icon: BellRing },
                {
                  id: 'reports',
                  label:
                    pendingReportsCount !== null && pendingReportsCount > 0
                      ? `Reportes (${pendingReportsCount})`
                      : 'Reportes',
                  icon: Bug,
                },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(id);
                    if (id === 'mature') setContentFilter('mature');
                    else if (id === 'rankings' && contentFilter === 'mature') setContentFilter('all');
                  }}
                  className={`min-h-[42px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#F4C96B] text-[#F4C96B]'
                      : 'border-transparent text-[#B0B7CF] hover:text-[#F9F4E8]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-safe flex flex-col gap-6">
        {errorMsg && (
          <p
            role="alert"
            className="p-3.5 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/45 text-sm text-[#FFB3B9]"
          >
            {errorMsg}
          </p>
        )}

        {/* === TAB 1: OVERVIEW === */}
        {tab === 'overview' && (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {[
                { label: 'Autores registrados', value: metrics.totalAuthors, accent: 'text-[#F4C96B]' },
                { label: 'Lectores registrados', value: metrics.totalReaders, accent: 'text-[#F9F4E8]' },
                { label: 'Obras publicadas', value: metrics.publishedCount, accent: 'text-[#7DF3B4]' },
                { label: 'Obras +18', value: metrics.matureCount, accent: 'text-[#FF7B85]' },
                { label: 'Lecturas totales', value: formatCompactCount(metrics.totalReads), accent: 'text-[#F4C96B]' },
                { label: 'Lectores únicos', value: formatCompactCount(metrics.totalUnique), accent: 'text-[#F9F4E8]' },
                { label: 'Comprometidos (5m+)', value: formatCompactCount(metrics.totalEngaged), accent: 'text-[#7DF3B4]' },
                { label: 'Obras bloqueadas', value: metrics.blockedCount, accent: 'text-[#FF7B85]' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/14 flex flex-col gap-1"
                >
                  <p className="text-[11px] text-[#B0B7CF]">{kpi.label}</p>
                  <p className={`font-display text-2xl sm:text-3xl font-bold tabular-nums ${kpi.accent}`}>
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Content Breakdown */}
              <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/14 p-5 flex flex-col gap-3">
                <h2 className="font-display text-base font-bold text-[#F9F4E8]">
                  Resumen de contenido
                </h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#090B14] flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[#D4DAEE]">
                      <FileText className="w-4 h-4 text-[#F4C96B]" /> Solo texto
                    </span>
                    <strong className="tabular-nums text-[#F9F4E8]">{metrics.textCount}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#090B14] flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[#D4DAEE]">
                      <ImageIcon className="w-4 h-4 text-[#FF7B85]" /> ComicArt 9:16
                    </span>
                    <strong className="tabular-nums text-[#F9F4E8]">{metrics.comicArtCount}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#090B14] flex items-center justify-between">
                    <span className="text-[#D4DAEE]">Borradores</span>
                    <strong className="tabular-nums text-[#F9F4E8]">{metrics.draftCount}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#090B14] flex items-center justify-between">
                    <span className="text-[#D4DAEE]">Destacadas</span>
                    <strong className="tabular-nums text-[#F4C96B]">{metrics.featuredCount}</strong>
                  </div>
                </div>
                {metrics.topGenres.length > 0 && (
                  <div className="pt-2 border-t border-[#F4C96B]/10 flex flex-col gap-2">
                    <p className="text-[11px] uppercase tracking-wider text-[#8C94B0]">
                      Géneros más activos
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {metrics.topGenres.map(([g, count]) => (
                        <span key={g} className="text-xs text-[#D4DAEE]">
                          {g}: <strong className="text-[#F4C96B] tabular-nums">{count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Top Trending quick list */}
              <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/14 p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#F9F4E8]">
                    Top 5 en tendencias
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('rankings')}
                    className="text-xs text-[#F4C96B] hover:underline cursor-pointer"
                  >
                    Ver todas
                  </button>
                </div>
                <div className="flex flex-col divide-y divide-[#F4C96B]/10">
                  {[...snapshot.comics]
                    .sort((a, b) => computeDiscoveryScore(b) - computeDiscoveryScore(a))
                    .slice(0, 5)
                    .map((comic, idx) => (
                      <div key={comic.comicId} className="py-2.5 flex items-center gap-3">
                        <span className="w-5 text-xs font-bold text-[#F4C96B] tabular-nums">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold truncate text-[#F9F4E8]">
                            {comic.title}{' '}
                            {comic.isMature && (
                              <span className="text-[10px] text-[#FF7B85] font-bold ml-1">+18</span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#B0B7CF] truncate tabular-nums">
                            {comic.authorName} · {formatCompactCount(comic.readsCount ?? 0)} lect. ·{' '}
                            {formatCompactCount(comic.engagedReadersCount ?? 0)} compr.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openInspector(comic)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#191F36] text-[11px] text-[#F9F4E8] hover:bg-[#222A46] cursor-pointer shrink-0"
                        >
                          Revisar
                        </button>
                      </div>
                    ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* === TAB 1B: VISITOR TRAFFIC === */}
        {tab === 'traffic' && <AdminTrafficTab />}

        {/* === TAB 2 & 3: RANKINGS / ALL WORKS & +18 MODERATION === */}
        {(tab === 'rankings' || tab === 'mature') && (
          <div className="flex flex-col gap-5">
            {tab === 'mature' && matureAuthorsSummary.length > 0 && (
              <section className="rounded-2xl bg-[#111526] border border-[#DC323C]/30 p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#FFB3B9] inline-flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Autores con publicaciones +18 ({matureAuthorsSummary.length})</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {matureAuthorsSummary.map((item) => (
                    <div
                      key={item.authorId}
                      className="p-3 rounded-xl bg-[#090B14] border border-[#DC323C]/22 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F9F4E8] truncate">
                          {item.authorName}
                        </p>
                        <p className="text-[11px] text-[#B0B7CF] truncate tabular-nums">
                          @{item.authorHandle} · {item.matureWorks.length}{' '}
                          {item.matureWorks.length === 1 ? 'obra +18' : 'obras +18'} ·{' '}
                          {formatCompactCount(item.totalReads)} lect.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openNoticeModal({
                            authorId: item.authorId,
                            authorName: item.authorName,
                            authorHandle: item.authorHandle,
                          })
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#DC323C]/20 hover:bg-[#DC323C]/35 text-[11px] font-semibold text-[#FFB3B9] cursor-pointer shrink-0"
                      >
                        Aviso
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#8C94B0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar obra, autor, género o #etiqueta..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#111526] border border-[#F4C96B]/18 text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tab === 'rankings' && (
                  <select
                    value={contentFilter}
                    onChange={(e) => setContentFilter(e.target.value as ContentFilter)}
                    aria-label="Filtrar obras"
                    className="min-h-[42px] px-3 rounded-xl bg-[#111526] border border-[#F4C96B]/18 text-xs text-[#F9F4E8]"
                  >
                    <option value="all">Todas las obras</option>
                    <option value="featured">Destacadas</option>
                    <option value="published">Publicadas</option>
                    <option value="draft">Borradores</option>
                    <option value="mature">Solo +18</option>
                    <option value="blocked">Bloqueadas</option>
                    <option value="text">Solo texto</option>
                    <option value="comicart">Solo ComicArt</option>
                  </select>
                )}

                <select
                  value={rankingSort}
                  onChange={(e) => setRankingSort(e.target.value as RankingSort)}
                  aria-label="Ordenar obras"
                  className="min-h-[42px] px-3 rounded-xl bg-[#111526] border border-[#F4C96B]/18 text-xs text-[#F9F4E8]"
                >
                  <option value="trending">Tendencias (algoritmo)</option>
                  <option value="popular">Más leídas</option>
                  <option value="engaged">Más comprometidos</option>
                  <option value="recent">Más recientes</option>
                </select>
              </div>
            </div>

            {/* Works Table/List */}
            {filteredComics.length === 0 ? (
              <div className="rounded-2xl bg-[#111526] p-8 text-center text-sm text-[#B0B7CF]">
                No hay obras que coincidan con este filtro.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredComics.map((comic, idx) => (
                  <article
                    key={comic.comicId}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row gap-4 items-start ${
                      comic.isBlocked
                        ? 'bg-[#1A0D12] border-[#DC323C]/45'
                        : comic.isFeatured
                          ? 'bg-[#14192E] border-[#F4C96B]/40'
                          : 'bg-[#111526] border-[#F4C96B]/14'
                    }`}
                  >
                    <div className="flex items-start gap-3 shrink-0">
                      <span className="text-xs font-bold text-[#F4C96B] tabular-nums w-6 pt-1">
                        #{idx + 1}
                      </span>
                      <div className="w-16 aspect-[9/16] rounded-lg overflow-hidden bg-[#090B14] ring-1 ring-white/10">
                        <CoverArtwork
                          src={comic.coverUrl}
                          alt={comic.title}
                          title={comic.title}
                          author={comic.authorName}
                          genre={comic.genre}
                        />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1.5 w-full">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-[#F9F4E8] truncate">
                          {comic.title}
                        </h3>
                        {comic.isFeatured && (
                          <span className="text-[11px] font-bold text-[#F4C96B] inline-flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-current" /> Destacada
                          </span>
                        )}
                        {comic.isMature && (
                          <span className="text-[11px] font-bold text-[#FF7B85] inline-flex items-center gap-0.5">
                            <ShieldAlert className="w-3 h-3" /> +18
                          </span>
                        )}
                        {comic.isBlocked ? (
                          <span className="text-[11px] font-bold text-[#FF5A65] inline-flex items-center gap-0.5">
                            <Ban className="w-3 h-3" /> Bloqueada
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#B0B7CF]">
                            {comic.status === 'published' ? 'Publicada' : 'Borrador'}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#B0B7CF] truncate">
                        {comic.authorName} (@{comic.authorHandle}) · {comic.genre} ·{' '}
                        {comic.format === 'text' ? 'Solo texto' : 'ComicArt 9:16'} ·{' '}
                        {comic.episodeCount} caps.
                      </p>

                      <p className="text-[11px] text-[#F4C96B] tabular-nums">
                        {formatCompactCount(comic.readsCount ?? 0)} lecturas ·{' '}
                        {formatCompactCount(comic.uniqueReadersCount ?? 0)} únicos ·{' '}
                        {formatCompactCount(comic.engagedReadersCount ?? 0)} comprometidos ·{' '}
                        {formatCompactCount(comic.favoritesCount ?? 0)} favs
                      </p>

                      <p className="text-xs text-[#C9CFE6] line-clamp-2">{comic.synopsis}</p>

                      {comic.tags && comic.tags.length > 0 && (
                        <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                          {comic.tags.slice(0, 6).map((tag) => (
                            <span key={tag} className="text-[11px] text-[#8C94B0]">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {comic.isBlocked && comic.blockedReason && (
                        <p className="text-[11px] text-[#FFB3B9] bg-[#DC323C]/12 p-2 rounded-lg">
                          Motivo de bloqueo: {comic.blockedReason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        <button
                          type="button"
                          onClick={() => void openInspector(comic)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#191F36] hover:bg-[#222A46] text-xs font-medium text-[#F9F4E8] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#F4C96B]" />
                          <span>Inspeccionar</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyComicId === comic.comicId}
                          onClick={() => void handleToggleFeatured(comic)}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                            comic.isFeatured
                              ? 'bg-[#F4C96B] text-[#090B14]'
                              : 'bg-[#191F36] hover:bg-[#222A46] text-[#F4C96B]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${comic.isFeatured ? 'fill-current' : ''}`} />
                          <span>{comic.isFeatured ? 'Quitar destacada' : 'Destacar'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openNoticeModal({
                              authorId: comic.authorId,
                              authorName: comic.authorName,
                              authorHandle: comic.authorHandle,
                              comic,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg bg-[#DC323C]/20 hover:bg-[#DC323C]/35 text-xs font-semibold text-[#FFB3B9] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Aviso / Bloquear</span>
                        </button>

                        {comic.isBlocked && (
                          <button
                            type="button"
                            disabled={busyComicId === comic.comicId}
                            onClick={() => void handleUnblockComic(comic)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#1F4B38] hover:bg-[#286148] text-xs font-semibold text-[#B9F6D8] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Desbloquear</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === TAB 4: USERS === */}
        {tab === 'users' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUsersSubTab('authors')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
                  usersSubTab === 'authors'
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF]'
                }`}
              >
                Autores ({snapshot.authors.length})
              </button>
              <button
                type="button"
                onClick={() => setUsersSubTab('readers')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
                  usersSubTab === 'readers'
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF]'
                }`}
              >
                Lectores ({snapshot.readers.length})
              </button>
            </div>

            {usersSubTab === 'authors' ? (
              <div className="flex flex-col gap-2.5">
                {snapshot.authors.map((a: AuthorProfile) => {
                  const st = authorStatsMap.get(a.authorId) ?? {
                    works: 0,
                    mature: 0,
                    reads: 0,
                    blocked: 0,
                    notices: 0,
                  };
                  const emailVal = authorEmails[a.authorId];
                  return (
                    <div
                      key={a.authorId}
                      className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/14 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-[#F9F4E8] truncate">
                          {a.displayName}{' '}
                          <span className="text-xs font-sans font-normal text-[#F4C96B]">
                            @{a.handle}
                          </span>
                        </p>
                        <p className="text-xs text-[#B0B7CF] tabular-nums">
                          {st.works} obras · {st.mature} +18 · {formatCompactCount(st.reads)} lecturas
                          {st.blocked > 0 ? ` · ${st.blocked} bloq.` : ''}
                          {st.notices > 0 ? ` · ${st.notices} avisos` : ''}
                        </p>
                        {a.country && (
                          <p className="text-[11px] text-[#8C94B0]">{a.country}</p>
                        )}
                        {a.authorId in authorEmails && (
                          <p className="text-[11px] text-[#D4DAEE] mt-1">
                            Correo: {emailVal || 'No disponible'}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!(a.authorId in authorEmails) && (
                          <button
                            type="button"
                            onClick={() => void handleRevealEmail(a.authorId)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#191F36] hover:bg-[#222A46] text-xs text-[#D4DAEE] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Ver correo</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            openNoticeModal({
                              authorId: a.authorId,
                              authorName: a.displayName,
                              authorHandle: a.handle,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-lg bg-[#DC323C]/20 hover:bg-[#DC323C]/35 text-xs font-semibold text-[#FFB3B9] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar aviso</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {snapshot.readers.map((r) => (
                  <div
                    key={r.readerId}
                    className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/12 flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#191F36] overflow-hidden shrink-0 flex items-center justify-center text-[#F4C96B] font-bold">
                      {r.avatarUrl ? (
                        <img
                          src={r.avatarUrl}
                          alt={r.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        r.displayName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F9F4E8] truncate">{r.displayName}</p>
                      <p className="text-xs text-[#F4C96B] truncate">@{r.handle}</p>
                      {r.bio && (
                        <p className="text-[11px] text-[#B0B7CF] line-clamp-1 mt-0.5">{r.bio}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === TAB 5: DIST. DE REGALÍAS === */}
        {tab === 'royalties' && <AdminRoyaltiesTab onToast={showNoticeToast} />}

        {/* === TAB 5B: IMPULSOS ($5 / 30 DÍAS) === */}
        {tab === 'boosts' && (
          <AdminBoostsTab
            onToast={showNoticeToast}
            onComicFeaturedUpdated={(comicId, isFeatured, featuredUntilMs) => {
              setSnapshot((prev) => ({
                ...prev,
                comics: prev.comics.map((c) =>
                  c.comicId === comicId ? { ...c, isFeatured, featuredUntilMs } : c,
                ),
              }));
            }}
          />
        )}

        {/* === TAB 5C: BUG REPORTS === */}
        {tab === 'reports' && (
          <AdminBugReportsTab
            onToast={showNoticeToast}
            onPendingCountChange={setPendingReportsCount}
          />
        )}

        {/* === TAB 6: SENT NOTICES === */}
        {tab === 'notices' && (
          <div className="flex flex-col gap-3">
            {snapshot.notices.length === 0 ? (
              <div className="rounded-2xl bg-[#111526] p-8 text-center text-sm text-[#B0B7CF]">
                Aún no has enviado avisos ni bloqueos.
              </div>
            ) : (
              snapshot.notices.map((n: ModerationNotice) => (
                <div
                  key={n.noticeId}
                  className={`p-4 rounded-2xl border flex flex-col gap-2 ${
                    n.severity === 'blocked'
                      ? 'bg-[#1A0D12] border-[#DC323C]/45'
                      : n.severity === 'urgent'
                        ? 'bg-[#1A150E] border-[#F4C96B]/40'
                        : 'bg-[#111526] border-[#F4C96B]/16'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            n.severity === 'blocked'
                              ? 'text-[#FF5A65]'
                              : n.severity === 'urgent'
                                ? 'text-[#F4C96B]'
                                : 'text-[#D4DAEE]'
                          }`}
                        >
                          {SEVERITY_LABELS[n.severity]}
                        </span>
                        <span className="text-[#8C94B0]">·</span>
                        <span className="text-[#B0B7CF]">{n.reasonCategory}</span>
                        <span className="text-[#8C94B0]">·</span>
                        <span className="text-[#8C94B0]">{formatDate(n.createdAt)}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#F9F4E8] mt-1">
                        Para: {n.authorName} (@{n.authorHandle})
                        {n.comicTitle ? ` · Obra: «${n.comicTitle}»` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteNotice(n.noticeId)}
                      aria-label="Eliminar aviso"
                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#8C94B0] hover:text-[#FF7B85] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[#E4E7F5] leading-relaxed whitespace-pre-wrap">
                    {n.message}
                  </p>
                  <p className="text-[11px] inline-flex items-center gap-1 text-[#B0B7CF]">
                    {n.readByAuthor ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#7DF3B4]" />
                        <span>Leído por el autor</span>
                      </>
                    ) : (
                      <span>Pendiente de lectura por el autor</span>
                    )}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* === CONTENT INSPECTOR MODAL === */}
      {inspectComic && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setInspectComic(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Inspeccionar ${inspectComic.title}`}
            className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-[#111526] border border-[#F4C96B]/25 p-5 flex flex-col gap-4 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-[#F4C96B] uppercase tracking-wider">
                  Inspección de contenido · {inspectComic.isMature ? '+18 Adultos' : 'Público general'}
                </p>
                <h2 className="font-display text-xl font-bold text-[#F9F4E8] truncate">
                  {inspectComic.title}
                </h2>
                <p className="text-xs text-[#B0B7CF]">
                  {inspectComic.authorName} (@{inspectComic.authorHandle}) · {inspectComic.genre} ·{' '}
                  {inspectComic.format === 'text' ? 'Solo texto' : 'ComicArt 9:16'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectComic(null)}
                className="min-h-[38px] min-w-[38px] rounded-lg text-[#B0B7CF] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090B14] text-xs text-[#D4DAEE] leading-relaxed">
              <p className="font-semibold text-[#F4C96B] mb-1">Sinopsis:</p>
              <p>{inspectComic.synopsis}</p>
              {inspectComic.tags && inspectComic.tags.length > 0 && (
                <p className="mt-2 text-[#9EA7C4]">
                  Etiquetas: {inspectComic.tags.map((t) => `#${t}`).join(' ')}
                </p>
              )}
            </div>

            {inspectLoading ? (
              <p className="text-xs text-[#B0B7CF] py-6 text-center">Cargando capítulos...</p>
            ) : inspectEpisodes.length === 0 ? (
              <p className="text-xs text-[#B0B7CF] py-4">Esta obra no tiene capítulos cargados.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {inspectEpisodes.map((ep) => {
                  const panels = inspectPanels[ep.episodeId];
                  return (
                    <div
                      key={ep.episodeId}
                      className="p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/14 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#F9F4E8]">
                          Cap. {ep.number}: {ep.title}
                        </p>
                        {(ep.panelCount ?? 0) > 0 && !panels && (
                          <button
                            type="button"
                            onClick={() => void loadPanelsForEpisode(inspectComic.comicId, ep.episodeId)}
                            className="text-xs text-[#F4C96B] hover:underline cursor-pointer"
                          >
                            Cargar {ep.panelCount} paneles
                          </button>
                        )}
                      </div>
                      {ep.body && (
                        <div className="max-h-60 overflow-y-auto p-3 rounded-lg bg-[#111526] text-xs">
                          <RichTextRenderer text={ep.body} alignment={ep.alignment ?? 'left'} />
                        </div>
                      )}
                      {panels && panels.length > 0 && (
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {panels.map((p) => (
                            <img
                              key={p.panelId}
                              src={p.imageUrl}
                              alt={`Panel ${p.order}`}
                              className="h-36 aspect-[9/16] rounded-lg object-cover shrink-0 ring-1 ring-white/15"
                            />
                          ))}
                        </div>
                      )}
                      {ep.notes && (
                        <p className="text-[11px] text-[#9EA7C4]">Nota del autor: {ep.notes}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F4C96B]/14">
              <button
                type="button"
                onClick={() => {
                  const target = inspectComic;
                  setInspectComic(null);
                  onOpenReader(target);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] cursor-pointer"
              >
                Abrir en lector completo
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectComic;
                  setInspectComic(null);
                  openNoticeModal({
                    authorId: target.authorId,
                    authorName: target.authorName,
                    authorHandle: target.authorHandle,
                    comic: target,
                  });
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-xs font-bold text-white cursor-pointer"
              >
                Enviar aviso o bloquear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === SEND WARNING / BLOCK MODAL === */}
      {noticeTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNoticeTarget(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Enviar aviso de moderación"
            onSubmit={(e) => void handleSendNotice(e)}
            className="w-full max-w-lg rounded-2xl bg-[#111526] border border-[#DC323C]/40 p-5 flex flex-col gap-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F9F4E8]">
                  Enviar aviso de moderación
                </h2>
                <p className="text-xs text-[#B0B7CF]">
                  Autor: <strong className="text-[#F4C96B]">{noticeTarget.authorName}</strong> (@
                  {noticeTarget.authorHandle})
                  {noticeTarget.comic ? ` · «${noticeTarget.comic.title}»` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoticeTarget(null)}
                className="min-h-[36px] min-w-[36px] text-[#B0B7CF] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setNoticeCategory(tpl.category);
                    setNoticeSeverity(tpl.severity);
                    setNoticeMessage(tpl.text);
                    if (noticeTarget.comic) setAlsoBlockWork(tpl.block);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[#191F36] hover:bg-[#222A46] text-[#F4C96B] cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="mod-severity" className="text-xs text-[#D4DAEE]">
                  Nivel de aviso
                </label>
                <select
                  id="mod-severity"
                  value={noticeSeverity}
                  onChange={(e) => {
                    const val = e.target.value as ModerationSeverity;
                    setNoticeSeverity(val);
                    if (val === 'blocked' && noticeTarget.comic) setAlsoBlockWork(true);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8]"
                >
                  <option value="warning">Aviso preventivo</option>
                  <option value="urgent">Advertencia urgente</option>
                  <option value="blocked">Bloqueo</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="mod-category" className="text-xs text-[#D4DAEE]">
                  Motivo
                </label>
                <select
                  id="mod-category"
                  value={noticeCategory}
                  onChange={(e) => setNoticeCategory(e.target.value as ModerationReasonCategory)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8]"
                >
                  {MODERATION_REASON_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="mod-message" className="text-xs text-[#D4DAEE]">
                Mensaje para el autor * (mín. 10 caracteres)
              </label>
              <textarea
                id="mod-message"
                rows={4}
                required
                minLength={LIMITS.noticeMessageMin}
                maxLength={LIMITS.noticeMessageMax}
                value={noticeMessage}
                onChange={(e) => setNoticeMessage(e.target.value)}
                placeholder="Explica qué norma se incumple y qué debe corregir el autor..."
                className="w-full p-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] resize-none"
              />
            </div>

            {noticeTarget.comic && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1A0D12] border border-[#DC323C]/35 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlockWork}
                  onChange={(e) => setAlsoBlockWork(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#DC323C] shrink-0"
                />
                <span className="text-xs text-[#FFB3B9] leading-snug">
                  Bloquear inmediatamente «{noticeTarget.comic.title}» y ocultarla del catálogo
                  público hasta nueva revisión.
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNoticeTarget(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#191F36] text-xs font-medium text-[#F9F4E8] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sendingNotice}
                className="min-h-[44px] px-5 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
              >
                {sendingNotice
                  ? 'Enviando...'
                  : alsoBlockWork && noticeTarget.comic
                    ? 'Enviar y bloquear obra'
                    : 'Enviar aviso'}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#111526]/95 border border-[#F4C96B]/45 text-xs font-medium text-[#F9F4E8] shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
