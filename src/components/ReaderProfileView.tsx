import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCheck,
  Clock,
  Heart,
  LogIn,
  LogOut,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  deleteReadingProgress,
  fetchAuthorNotifications,
  fetchFavoriteComics,
  fetchFollowedAuthors,
  getCachedPublishedCoverMap,
  markFollowedAuthorsSeen,
  removeFavoriteComic,
  saveReaderProfile,
  unfollowAuthor,
  validateHandle,
} from '../services/comicService';
import { compressAvatarFile } from '../utils/imageUtils';
import {
  LIMITS,
  type AuthorUpdate,
  type FavoriteComic,
  type FollowedAuthor,
  type ReaderProfile,
  type ReadingProgress,
} from '../types';
import { CoverArtwork } from './CoverArtwork';
import { SocialShareBar } from './SocialShareBar';
import { TermsAndConditionsModal } from './TermsAndConditionsModal';

type ProfileTab = 'continue' | 'favorites' | 'notifications' | 'following';

interface ReaderProfileViewProps {
  user: User | null;
  profile: ReaderProfile | null;
  pendingFavoriteTitle?: string | null;
  pendingFollowAuthorName?: string | null;
  backLabel?: string;
  onBack: () => void;
  onProfileSaved: (profile: ReaderProfile) => void;
  onSignedOut: () => void;
  onFavoriteRemoved: (comicId: string) => void;
  onAuthorUnfollowed: (authorId: string) => void;
  readingProgressMap?: Record<string, ReadingProgress>;
  onProgressRemoved?: (comicId: string) => void;
  onNotificationsSeen: () => void;
  onOpenComicById: (comicId: string) => void;
}

function suggestHandle(user: User): string {
  const base = (user.email?.split('@')[0] || user.displayName || 'lector')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 24);
  return base.length >= 3 ? base : `lector_${user.uid.slice(0, 6)}`;
}

function formatRelativeTime(createdAt: unknown): string {
  const sec = (createdAt as { seconds?: number } | undefined)?.seconds;
  if (!sec) return 'Reciente';
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000 - sec));
  if (diffSec < 60) return 'Hace un momento';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
  return new Date(sec * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function ReaderProfileView({
  user,
  profile,
  pendingFavoriteTitle,
  pendingFollowAuthorName,
  backLabel = 'Catálogo',
  onBack,
  onProfileSaved,
  onSignedOut,
  onFavoriteRemoved,
  onAuthorUnfollowed,
  readingProgressMap = {},
  onProgressRemoved,
  onNotificationsSeen,
  onOpenComicById,
}: ReaderProfileViewProps) {
  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? user?.displayName ?? '',
  );
  const [handle, setHandle] = useState(profile?.handle ?? (user ? suggestHandle(user) : ''));
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? user?.photoURL ?? '');
  const [editing, setEditing] = useState(!profile);

  const [activeTab, setActiveTab] = useState<ProfileTab>('favorites');
  const [favorites, setFavorites] = useState<FavoriteComic[]>([]);
  const [following, setFollowing] = useState<FollowedAuthor[]>([]);
  const [notifications, setNotifications] = useState<AuthorUpdate[]>([]);
  const [loadingFavs, setLoadingFavs] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [markingSeen, setMarkingSeen] = useState(false);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setHandle(profile.handle);
      setBio(profile.bio);
      setAvatarUrl(profile.avatarUrl);
      setEditing(false);
    } else if (user) {
      setDisplayName((prev) => prev || user.displayName || '');
      setHandle((prev) => prev || suggestHandle(user));
      setAvatarUrl((prev) =>
        prev || (user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : ''),
      );
      setEditing(true);
    }
  }, [profile, user]);

  useEffect(() => {
    if (!user || !profile) {
      setFavorites([]);
      setFollowing([]);
      setNotifications([]);
      return;
    }
    let active = true;
    const loadProfileData = async () => {
      setLoadingFavs(true);
      setLoadingFeed(true);
      try {
        const [favList, followList] = await Promise.all([
          fetchFavoriteComics(user.uid).catch(() => []),
          fetchFollowedAuthors(user.uid).catch(() => []),
        ]);
        if (!active) return;
        setFavorites(favList);
        setFollowing(followList);
        setLoadingFavs(false);

        if (followList.length > 0) {
          const updates = await fetchAuthorNotifications(followList.map((f) => f.authorId)).catch(
            () => [],
          );
          if (active) setNotifications(updates);
        } else {
          setNotifications([]);
        }
      } finally {
        if (active) {
          setLoadingFavs(false);
          setLoadingFeed(false);
        }
      }
    };
    void loadProfileData();
    return () => {
      active = false;
    };
  }, [user, profile]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!displayName && cred.user.displayName) {
        setDisplayName(cred.user.displayName.slice(0, LIMITS.displayNameMax));
      }
      if (!handle) {
        setHandle(suggestHandle(cred.user));
      }
      if (!avatarUrl && cred.user.photoURL && cred.user.photoURL.startsWith('https://')) {
        setAvatarUrl(cred.user.photoURL);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      setErrorMsg(
        msg.includes('popup-closed-by-user')
          ? 'Cerraste la ventana antes de completar el inicio de sesión.'
          : 'No pudimos iniciar sesión con Google. Inténtalo de nuevo.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setAvatarLoading(true);
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarUrl(compressed);
      setEditing(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos cargar tu avatar.');
    } finally {
      setAvatarLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (displayName.trim().length < LIMITS.displayNameMin) {
      setErrorMsg('Escribe tu nombre (mínimo 2 caracteres).');
      return;
    }
    const handleErr = validateHandle(handle);
    if (handleErr) {
      setErrorMsg(handleErr);
      return;
    }

    if (!profile && !acceptedTerms) {
      setErrorMsg('Debes leer y aceptar los Términos y Condiciones para crear tu cuenta.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveReaderProfile({
        readerId: user.uid,
        email: user.email ?? '',
        displayName,
        handle,
        bio,
        avatarUrl,
        isNew: !profile,
      });
      if (!profile) {
        try {
          localStorage.setItem('vb_terms_accepted_v1', new Date().toISOString());
        } catch {
          // ignore storage quota/privacy restrictions
        }
      }
      onProfileSaved(saved);
      setEditing(false);
      setSuccessMsg('Perfil guardado correctamente.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar tu perfil. Revisa los campos e intenta de nuevo.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFavorite = async (comicId: string) => {
    if (!user) return;
    try {
      await removeFavoriteComic(user.uid, comicId);
      setFavorites((prev) => prev.filter((f) => f.comicId !== comicId));
      onFavoriteRemoved(comicId);
    } catch {
      setErrorMsg('No pudimos quitar esta obra de favoritos.');
    }
  };

  const handleRemoveProgress = async (comicId: string) => {
    if (!user) return;
    try {
      await deleteReadingProgress(user.uid, comicId);
      onProgressRemoved?.(comicId);
    } catch {
      setErrorMsg('No pudimos borrar el progreso de esta obra.');
    }
  };

  const handleUnfollow = async (authorId: string) => {
    if (!user) return;
    try {
      await unfollowAuthor(user.uid, authorId);
      setFollowing((prev) => prev.filter((f) => f.authorId !== authorId));
      setNotifications((prev) => prev.filter((n) => n.authorId !== authorId));
      onAuthorUnfollowed(authorId);
    } catch {
      setErrorMsg('No pudimos dejar de seguir a este autor.');
    }
  };

  const handleMarkNotificationsSeen = async () => {
    if (!user || following.length === 0) return;
    setMarkingSeen(true);
    try {
      await markFollowedAuthorsSeen(
        user.uid,
        following.map((f) => f.authorId),
      );
      const nowSec = Math.floor(Date.now() / 1000) + 1;
      setFollowing((prev) => prev.map((f) => ({ ...f, lastSeenAt: { seconds: nowSec } })));
      onNotificationsSeen();
    } catch {
      setErrorMsg('No pudimos marcar las notificaciones como leídas.');
    } finally {
      setMarkingSeen(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    onSignedOut();
  };

  const lastSeenByAuthor = new Map<string, number>();
  for (const f of following) {
    const seenSec = (f.lastSeenAt as { seconds?: number } | undefined)?.seconds ?? 0;
    const followedSec = (f.followedAt as { seconds?: number } | undefined)?.seconds ?? 0;
    lastSeenByAuthor.set(f.authorId, Math.max(seenSec, followedSec));
  }

  const unreadCount = notifications.filter((n) => {
    const createdSec = (n.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
    return createdSec > (lastSeenByAuthor.get(n.authorId) ?? 0);
  }).length;

  const cachedCoverMap = getCachedPublishedCoverMap();
  const favCoverMap = new Map(favorites.map((f) => [f.comicId, f.coverUrl]));

  const progressList = Object.values(readingProgressMap).sort((a, b) => {
    const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
    const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
    return bSec - aSec;
  });

  const favoritesShareText =
    favorites.length > 0
      ? `Mis cómics favoritos en VersoBorn (@${profile?.handle ?? handle}):\n${favorites
          .map((f, i) => `${i + 1}. ${f.title} (${f.authorName})`)
          .join('\n')}`
      : `Estoy descubriendo cómics digitales independientes en VersoBorn.`;

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#090B14]/88 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{backLabel}</span>
          </button>

          <h1 className="font-display text-base font-bold truncate">
            {user ? 'Mi perfil' : 'Registrarse'}
          </h1>

          {user ? (
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Cerrar sesión"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#D4DAEE] hover:text-[#FF7B85] hover:bg-[#191F36] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10" aria-hidden="true" />
          )}
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 pb-safe flex flex-col gap-7">
        {!user ? (
          <div className="flex flex-col items-center text-center py-10">
            <div className="w-16 h-16 rounded-full bg-[#111526] border border-[#F4C96B]/20 flex items-center justify-center mb-5">
              <UserIcon className="w-7 h-7 text-[#DC323C]" />
            </div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance mb-3">
              Únete como lector
            </h2>
            <p className="text-sm text-[#B0B7CF] max-w-sm leading-relaxed mb-8">
              {pendingFollowAuthorName
                ? `Inicia sesión para seguir a «${pendingFollowAuthorName}» y recibir notificaciones en tu perfil cuando publique un nuevo capítulo u obra.`
                : pendingFavoriteTitle
                  ? `Inicia sesión para añadir «${pendingFavoriteTitle}» a tus favoritos. Al terminar volverás automáticamente a la obra.`
                  : 'Crea tu perfil para subir tu propio avatar, seguir a tus autores favoritos, recibir sus novedades y compartir tus obras.'}
            </p>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={authLoading}
              className="w-full max-w-xs min-h-[54px] px-6 rounded-xl bg-[#F9F4E8] hover:bg-white active:scale-[0.98] disabled:opacity-60 text-[#090B14] text-sm font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-lg shadow-black/40"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{authLoading ? 'Conectando...' : 'Registrarse con Google'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="mt-4 text-xs font-medium text-[#F4C96B] underline underline-offset-2 hover:text-[#FFF0C2] transition-colors cursor-pointer"
            >
              Ver Términos y Condiciones
            </button>

            {errorMsg && (
              <p role="alert" className="mt-5 text-sm text-[#FF7B85] max-w-xs">
                {errorMsg}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Profile identity & avatar upload */}
            <section className="flex flex-col items-center text-center gap-4 pb-6 border-b border-[#F4C96B]/18">
              <div className="relative">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-[#111526] ring-2 ring-white/15 flex items-center justify-center">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName || 'Avatar de usuario'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserIcon className="w-10 h-10 text-[#B0B7CF]" />
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleAvatarUpload(e)}
                  className="hidden"
                  id="reader-avatar-input"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={avatarLoading}
                  aria-label="Subir avatar"
                  className="absolute -bottom-1 -right-1 min-h-[40px] min-w-[40px] rounded-full bg-[#DC323C] hover:bg-[#EE444F] text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarLoading}
                className="text-xs font-medium text-[#DC323C] hover:underline cursor-pointer"
              >
                {avatarLoading ? 'Procesando avatar...' : 'Subir mi propio avatar'}
              </button>

              {!editing && profile && (
                <div className="flex flex-col gap-1 max-w-sm">
                  <h2 className="font-display text-2xl font-extrabold tracking-tight">
                    {profile.displayName}
                  </h2>
                  <p className="text-xs text-[#B0B7CF]">@{profile.handle}</p>
                  {profile.bio && (
                    <p className="text-sm text-[#D4DAEE] leading-relaxed mt-1">{profile.bio}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setSuccessMsg(null);
                    }}
                    className="mt-3 min-h-[40px] px-4 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] transition-colors cursor-pointer self-center"
                  >
                    Editar perfil
                  </button>
                </div>
              )}
            </section>

            {errorMsg && (
              <p
                role="alert"
                className="p-3.5 rounded-xl bg-[#DC323C]/12 border border-[#DC323C]/40 text-sm text-[#FFB3B9]"
              >
                {errorMsg}
              </p>
            )}

            {successMsg && (
              <p className="p-3.5 rounded-xl bg-white/5 border border-white/15 text-sm text-[#F9F4E8]">
                {successMsg}
              </p>
            )}

            {editing && (
              <form
                onSubmit={(e) => void handleSave(e)}
                className="flex flex-col gap-4 rounded-2xl bg-[#111526] p-5 border border-[#F4C96B]/18"
                noValidate
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold">
                    {profile ? 'Editar datos' : 'Completa tu perfil'}
                  </h3>
                  {profile && (
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="text-xs text-[#B0B7CF] hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                {!profile && (pendingFollowAuthorName || pendingFavoriteTitle) && (
                  <p className="text-xs text-[#F4C96B] leading-relaxed">
                    {pendingFollowAuthorName
                      ? `Al guardar tu perfil seguirás automáticamente a «${pendingFollowAuthorName}» y volverás a tu lectura.`
                      : `Al guardar tu perfil añadiremos «${pendingFavoriteTitle}» a tus favoritos y volverás a la obra.`}
                  </p>
                )}

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reader-name" className="text-sm font-medium">
                    Nombre *
                  </label>
                  <input
                    id="reader-name"
                    type="text"
                    required
                    minLength={LIMITS.displayNameMin}
                    maxLength={LIMITS.displayNameMax}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-base sm:text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reader-handle" className="text-sm font-medium">
                    Usuario / Alias *
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-[#7C84A0]"
                    >
                      @
                    </span>
                    <input
                      id="reader-handle"
                      type="text"
                      required
                      minLength={LIMITS.handleMin}
                      maxLength={LIMITS.handleMax}
                      value={handle}
                      onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                      placeholder="lector_comic"
                      className="w-full min-h-[48px] pl-8 pr-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-base sm:text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="reader-bio" className="text-sm font-medium">
                      Sobre mí (opcional)
                    </label>
                    <span className="text-xs text-[#8C94B0] tabular-nums">
                      {bio.length}/{LIMITS.readerBioMax}
                    </span>
                  </div>
                  <textarea
                    id="reader-bio"
                    rows={3}
                    maxLength={LIMITS.readerBioMax}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Qué géneros de cómic disfrutas leer..."
                    className="w-full p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-base sm:text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] resize-none"
                  />
                </div>

                {!profile && (
                  <label
                    htmlFor="reader-accept-terms"
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/22 cursor-pointer select-none"
                  >
                    <input
                      id="reader-accept-terms"
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (e.target.checked && errorMsg?.includes('Términos y Condiciones')) {
                          setErrorMsg(null);
                        }
                      }}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#DC323C] cursor-pointer"
                    />
                    <span className="text-xs leading-relaxed text-[#D4DAEE]">
                      He leído y acepto los{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setTermsOpen(true);
                        }}
                        className="font-semibold text-[#F4C96B] underline underline-offset-2 hover:text-[#FFF0C2] cursor-pointer"
                      >
                        Términos y Condiciones
                      </button>{' '}
                      de VersoBorn, incluyendo posibles cambios futuros en porcentajes de
                      monetización y en la plataforma. *
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={saving || (!profile && !acceptedTerms)}
                  className="mt-1 w-full min-h-[52px] rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-50 disabled:cursor-not-allowed text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar perfil'}
                </button>
              </form>
            )}

            {/* Profile Tabs: Favoritos · Notificaciones · Siguiendo */}
            {profile && (
              <section className="flex flex-col gap-5">
                <div
                  role="tablist"
                  aria-label="Secciones del perfil"
                  className="flex items-center gap-1 border-b border-[#F4C96B]/18 overflow-x-auto no-scrollbar"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'continue'}
                    onClick={() => setActiveTab('continue')}
                    className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'continue'
                        ? 'border-[#F4C96B] text-[#F9F4E8]'
                        : 'border-transparent text-[#B0B7CF] hover:text-white'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-[#F4C96B]" />
                    <span>Continuar</span>
                    <span className="text-[11px] opacity-75 tabular-nums">{progressList.length}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'favorites'}
                    onClick={() => setActiveTab('favorites')}
                    className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'favorites'
                        ? 'border-[#F4C96B] text-[#F9F4E8]'
                        : 'border-transparent text-[#B0B7CF] hover:text-white'
                    }`}
                  >
                    <Heart className="w-4 h-4 text-[#DC323C]" />
                    <span>Favoritos</span>
                    <span className="text-[11px] opacity-75 tabular-nums">{favorites.length}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'notifications'}
                    onClick={() => setActiveTab('notifications')}
                    className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'notifications'
                        ? 'border-[#F4C96B] text-[#F9F4E8]'
                        : 'border-transparent text-[#B0B7CF] hover:text-white'
                    }`}
                  >
                    <Bell className="w-4 h-4 text-[#F4C96B]" />
                    <span>Notificaciones</span>
                    {unreadCount > 0 && (
                      <span
                        aria-label={`${unreadCount} sin leer`}
                        className="w-2 h-2 rounded-full bg-[#DC323C] shrink-0"
                      />
                    )}
                    <span className="text-[11px] opacity-75 tabular-nums">
                      {unreadCount > 0 ? unreadCount : notifications.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'following'}
                    onClick={() => setActiveTab('following')}
                    className={`min-h-[44px] px-3.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'following'
                        ? 'border-[#F4C96B] text-[#F9F4E8]'
                        : 'border-transparent text-[#B0B7CF] hover:text-white'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-[#F4C96B]" />
                    <span>Siguiendo</span>
                    <span className="text-[11px] opacity-75 tabular-nums">{following.length}</span>
                  </button>
                </div>

                {activeTab === 'continue' && (
                  <div className="flex flex-col gap-3">
                    {progressList.length === 0 ? (
                      <div className="rounded-2xl bg-[#111526] p-6 text-center">
                        <Clock className="w-6 h-6 text-[#F4C96B] mx-auto mb-2.5" />
                        <p className="text-sm font-semibold text-[#F9F4E8] mb-1">
                          Aún no tienes lecturas en progreso
                        </p>
                        <p className="text-xs text-[#B0B7CF] mb-4">
                          Cada página que leas con tu sesión iniciada se guardará automáticamente
                          para retomarla justo donde te quedaste.
                        </p>
                        <button
                          type="button"
                          onClick={onBack}
                          className="min-h-[44px] px-5 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] transition-colors cursor-pointer"
                        >
                          Explorar catálogo
                        </button>
                      </div>
                    ) : (
                      progressList.map((item) => (
                        <div
                          key={item.comicId}
                          className="p-3 rounded-xl bg-[#111526] border border-[#F4C96B]/18 flex items-center gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenComicById(item.comicId)}
                            className="relative w-12 aspect-[9/16] rounded-md overflow-hidden bg-[#090B14] shrink-0 cursor-pointer"
                          >
                            <CoverArtwork
                              src={
                                item.coverUrl ||
                                cachedCoverMap[item.comicId] ||
                                favCoverMap.get(item.comicId) ||
                                ''
                              }
                              alt={item.title}
                              title={item.title}
                              author={item.authorName}
                              genre={item.genre}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenComicById(item.comicId)}
                            className="min-w-0 flex-1 text-left flex flex-col gap-1 cursor-pointer"
                          >
                            <p className="font-display text-sm font-bold text-[#F9F4E8] truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#B0B7CF] truncate">
                              {item.completed
                                ? 'Lectura completada'
                                : item.episodeNumber > 0
                                  ? `Cap. ${item.episodeNumber}${item.episodeTitle ? ` · ${item.episodeTitle}` : ''}`
                                  : `Pág. ${item.pageIndex + 1} de ${item.totalPages}`}
                            </p>
                            <div className="w-full h-1.5 rounded-full bg-[#191F36] overflow-hidden mt-0.5">
                              <div
                                className={`h-full rounded-full ${
                                  item.completed
                                    ? 'bg-[#7DF3B4]'
                                    : 'bg-gradient-to-r from-[#DC323C] to-[#F4C96B]'
                                }`}
                                style={{
                                  width: `${Math.max(4, Math.min(100, item.progressPercent))}%`,
                                }}
                              />
                            </div>
                            <p className="text-[10px] text-[#9EA7C4] tabular-nums">
                              {item.progressPercent}% · {formatRelativeTime(item.updatedAt)}
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleRemoveProgress(item.comicId)}
                            aria-label={`Quitar avance de ${item.title}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#B0B7CF] hover:text-[#FF7B85] hover:bg-white/5 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'favorites' && (
                  <>
                    {loadingFavs ? (
                      <p className="text-sm text-[#B0B7CF]">Cargando tu lista...</p>
                    ) : favorites.length === 0 ? (
                      <div className="rounded-2xl bg-[#111526] p-6 text-center">
                        <p className="text-sm font-semibold text-[#F9F4E8] mb-1">
                          Tu lista de favoritos está vacía
                        </p>
                        <p className="text-xs text-[#B0B7CF] mb-4">
                          Explora el catálogo y toca el corazón en las obras que te gusten para
                          guardarlas aquí.
                        </p>
                        <button
                          type="button"
                          onClick={onBack}
                          className="min-h-[44px] px-5 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] transition-colors cursor-pointer"
                        >
                          Explorar catálogo
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {favorites.map((fav) => (
                          <div key={fav.comicId} className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenComicById(fav.comicId)}
                              className="aspect-[9/16] w-full rounded-xl overflow-hidden bg-[#111526] ring-1 ring-[#F4C96B]/22 cursor-pointer text-left"
                            >
                              <CoverArtwork
                                src={fav.coverUrl}
                                alt={fav.title}
                                title={fav.title}
                                author={fav.authorName}
                                genre={fav.genre}
                              />
                            </button>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold truncate">
                                  {fav.title}
                                </p>
                                <p className="text-[11px] text-[#B0B7CF] truncate">
                                  {fav.authorName}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRemoveFavorite(fav.comicId)}
                                aria-label={`Quitar ${fav.title} de favoritos`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#B0B7CF] hover:text-[#FF7B85] hover:bg-white/5 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-4 border-t border-[#F4C96B]/18">
                      <SocialShareBar
                        title={`Lista de favoritos de ${profile.displayName}`}
                        text={favoritesShareText}
                      />
                    </div>
                  </>
                )}

                {activeTab === 'notifications' && (
                  <div className="flex flex-col gap-3">
                    {unreadCount > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-[#F4C96B] tabular-nums">
                          {unreadCount} {unreadCount === 1 ? 'novedad nueva' : 'novedades nuevas'}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleMarkNotificationsSeen()}
                          disabled={markingSeen}
                          className="min-h-[36px] px-3 rounded-lg bg-[#191F36] hover:bg-[#222A46] disabled:opacity-50 text-xs font-medium text-[#F9F4E8] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5 text-[#F4C96B]" />
                          <span>{markingSeen ? 'Actualizando...' : 'Marcar como leídas'}</span>
                        </button>
                      </div>
                    )}

                    {loadingFeed ? (
                      <p className="text-sm text-[#B0B7CF]">Buscando novedades...</p>
                    ) : following.length === 0 ? (
                      <div className="rounded-2xl bg-[#111526] p-6 text-center">
                        <Bell className="w-6 h-6 text-[#F4C96B] mx-auto mb-2.5" />
                        <p className="text-sm font-semibold text-[#F9F4E8] mb-1">
                          Aún no sigues a ningún autor
                        </p>
                        <p className="text-xs text-[#B0B7CF]">
                          Abre una obra, toca el botón Autor y síguelo para enterarte aquí cuando
                          publique un nuevo capítulo u obra.
                        </p>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="rounded-2xl bg-[#111526] p-6 text-center">
                        <p className="text-sm font-semibold text-[#F9F4E8] mb-1">
                          Sin novedades por ahora
                        </p>
                        <p className="text-xs text-[#B0B7CF]">
                          Cuando los autores que sigues publiquen un capítulo o una obra nueva,
                          aparecerá aquí.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {notifications.map((item) => {
                          const createdSec =
                            (item.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
                          const isUnread = createdSec > (lastSeenByAuthor.get(item.authorId) ?? 0);
                          return (
                            <button
                              key={item.updateId}
                              type="button"
                              onClick={() => onOpenComicById(item.comicId)}
                              className={`w-full p-3 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                isUnread
                                  ? 'bg-[#191F36] ring-1 ring-[#F4C96B]/30 hover:bg-[#222A46]'
                                  : 'bg-[#111526] hover:bg-[#191F36]'
                              }`}
                            >
                              <div className="w-11 aspect-[9/16] rounded-md overflow-hidden bg-[#090B14] shrink-0">
                                <CoverArtwork
                                  src={item.coverUrl}
                                  alt={item.comicTitle}
                                  title={item.comicTitle}
                                  author={item.authorName}
                                  genre="Otro"
                                />
                              </div>
                              <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  {isUnread && (
                                    <span
                                      className="w-2 h-2 rounded-full bg-[#DC323C] shrink-0"
                                      aria-label="Nueva"
                                    />
                                  )}
                                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#F4C96B] font-semibold truncate">
                                    {item.type === 'new_work'
                                      ? 'Nueva obra'
                                      : `Capítulo ${item.chapterNumber}`}
                                  </p>
                                </div>
                                <p className="font-display text-sm font-bold text-[#F9F4E8] truncate">
                                  {item.comicTitle}
                                </p>
                                {item.chapterTitle && item.type === 'new_chapter' && (
                                  <p className="text-xs text-[#D4DAEE] truncate">
                                    {item.chapterTitle}
                                  </p>
                                )}
                                <p className="text-[11px] text-[#B0B7CF] truncate">
                                  {item.authorName} · {formatRelativeTime(item.createdAt)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'following' && (
                  <div className="flex flex-col gap-2.5">
                    {loadingFeed ? (
                      <p className="text-sm text-[#B0B7CF]">Cargando autores...</p>
                    ) : following.length === 0 ? (
                      <div className="rounded-2xl bg-[#111526] p-6 text-center">
                        <UserCheck className="w-6 h-6 text-[#F4C96B] mx-auto mb-2.5" />
                        <p className="text-sm font-semibold text-[#F9F4E8] mb-1">
                          No sigues a ningún autor todavía
                        </p>
                        <p className="text-xs text-[#B0B7CF]">
                          Descubre creadores en el catálogo y toca el botón Autor mientras lees para
                          seguirlos.
                        </p>
                      </div>
                    ) : (
                      following.map((author) => {
                        const initial = (author.displayName || 'A').trim().charAt(0).toUpperCase();
                        return (
                          <div
                            key={author.authorId}
                            className="p-3 rounded-xl bg-[#111526] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full overflow-hidden bg-[#191F36] ring-1 ring-[#F4C96B]/25 shrink-0 flex items-center justify-center">
                                {author.photoUrl ? (
                                  <img
                                    src={author.photoUrl}
                                    alt={author.displayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="font-display text-base font-bold text-[#F4C96B]">
                                    {initial}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[#F9F4E8] truncate">
                                  {author.displayName}
                                </p>
                                <p className="text-xs text-[#B0B7CF] truncate">@{author.handle}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleUnfollow(author.authorId)}
                              className="min-h-[38px] px-3 rounded-lg bg-[#191F36] hover:bg-[#DC323C]/20 text-xs font-medium text-[#D4DAEE] hover:text-[#FFB3B9] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Dejar de seguir</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      <TermsAndConditionsModal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAccept={
          !profile
            ? () => {
                setAcceptedTerms(true);
                if (errorMsg?.includes('Términos y Condiciones')) setErrorMsg(null);
              }
            : undefined
        }
      />
    </div>
  );
}
