import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Camera,
  Heart,
  LogIn,
  LogOut,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  fetchFavoriteComics,
  removeFavoriteComic,
  saveReaderProfile,
  validateHandle,
} from '../services/comicService';
import { compressAvatarFile } from '../utils/imageUtils';
import { LIMITS, type FavoriteComic, type ReaderProfile } from '../types';
import { CoverArtwork } from './CoverArtwork';
import { SocialShareBar } from './SocialShareBar';

interface ReaderProfileViewProps {
  user: User | null;
  profile: ReaderProfile | null;
  pendingFavoriteTitle?: string | null;
  backLabel?: string;
  onBack: () => void;
  onProfileSaved: (profile: ReaderProfile) => void;
  onSignedOut: () => void;
  onFavoriteRemoved: (comicId: string) => void;
  onOpenComicById: (comicId: string) => void;
}

function suggestHandle(user: User): string {
  const base = (user.email?.split('@')[0] || user.displayName || 'lector')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 24);
  return base.length >= 3 ? base : `lector_${user.uid.slice(0, 6)}`;
}

export function ReaderProfileView({
  user,
  profile,
  pendingFavoriteTitle,
  backLabel = 'Catálogo',
  onBack,
  onProfileSaved,
  onSignedOut,
  onFavoriteRemoved,
  onOpenComicById,
}: ReaderProfileViewProps) {
  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? user?.displayName ?? '',
  );
  const [handle, setHandle] = useState(profile?.handle ?? (user ? suggestHandle(user) : ''));
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? user?.photoURL ?? '');
  const [editing, setEditing] = useState(!profile);

  const [favorites, setFavorites] = useState<FavoriteComic[]>([]);
  const [loadingFavs, setLoadingFavs] = useState(false);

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
      return;
    }
    let active = true;
    const loadFavs = async () => {
      setLoadingFavs(true);
      try {
        const list = await fetchFavoriteComics(user.uid);
        if (active) setFavorites(list);
      } catch {
        // Keep profile usable even if favorites fail to load
      } finally {
        if (active) setLoadingFavs(false);
      }
    };
    void loadFavs();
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

  const handleLogout = async () => {
    await signOut(auth);
    onSignedOut();
  };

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
              {pendingFavoriteTitle
                ? `Inicia sesión para añadir «${pendingFavoriteTitle}» a tus favoritos. Al terminar volverás automáticamente a la obra.`
                : 'Crea tu perfil para subir tu propio avatar, armar tu lista de cómics favoritos y compartirla por WhatsApp, Instagram o Facebook.'}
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

                <button
                  type="submit"
                  disabled={saving}
                  className="mt-1 w-full min-h-[52px] rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-60 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar perfil'}
                </button>
              </form>
            )}

            {/* Favorites List & Social Share */}
            {profile && (
              <section className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Heart className="w-5 h-5 text-[#DC323C]" />
                    <h3 className="font-display text-xl font-bold">Mis obras favoritas</h3>
                  </div>
                  <span className="text-xs text-[#B0B7CF] tabular-nums">
                    {favorites.length} {favorites.length === 1 ? 'obra' : 'obras'}
                  </span>
                </div>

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
                            <p className="font-display text-sm font-bold truncate">{fav.title}</p>
                            <p className="text-[11px] text-[#B0B7CF] truncate">{fav.authorName}</p>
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
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
