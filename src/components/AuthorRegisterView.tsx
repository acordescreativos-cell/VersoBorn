import { useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, LogIn } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  fetchAuthorProfile,
  fetchReaderProfile,
  saveAuthorProfile,
  saveReaderProfile,
  validateHandle,
  validateOptionalHttpsUrl,
} from '../services/comicService';
import { LIMITS, type AuthorProfile, type ReaderProfile } from '../types';
import { TermsAndConditionsModal } from './TermsAndConditionsModal';
import { VersoBornLogoMark } from './VersoBornLogo';

interface AuthorRegisterViewProps {
  user: User | null;
  existingProfile: AuthorProfile | null;
  checkingProfile?: boolean;
  onBack: () => void;
  onSuccess: (profile: AuthorProfile) => void;
  onReaderProfileEnsured?: (reader: ReaderProfile) => void;
}

function suggestHandle(user: User): string {
  const base = (user.email?.split('@')[0] || user.displayName || 'autor')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 24);
  return base.length >= 3 ? base : `autor_${user.uid.slice(0, 6)}`;
}

export function AuthorRegisterView({
  user,
  existingProfile,
  checkingProfile = false,
  onBack,
  onSuccess,
  onReaderProfileEnsured,
}: AuthorRegisterViewProps) {
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName ?? user?.displayName ?? '',
  );
  const [handle, setHandle] = useState(
    existingProfile?.handle ?? (user ? suggestHandle(user) : ''),
  );
  const [bio, setBio] = useState(existingProfile?.bio ?? '');
  const [country, setCountry] = useState(existingProfile?.country ?? '');
  const [socialUrl, setSocialUrl] = useState(existingProfile?.socialUrl ?? '');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const foundProfile = await fetchAuthorProfile(cred.user.uid).catch(() => null);
      if (foundProfile) {
        onSuccess(foundProfile);
        return;
      }
      if (!displayName && cred.user.displayName) {
        setDisplayName(cred.user.displayName.slice(0, LIMITS.displayNameMax));
      }
      if (!handle) {
        setHandle(suggestHandle(cred.user));
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Cerraste la ventana antes de completar el inicio de sesión.');
      } else {
        setErrorMsg('No pudimos iniciar sesión con Google. Inténtalo de nuevo.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('Primero inicia sesión con tu cuenta de Google.');
      return;
    }

    setErrorMsg(null);

    if (displayName.trim().length < LIMITS.displayNameMin) {
      setErrorMsg('Escribe tu nombre artístico o nombre de autor (mínimo 2 caracteres).');
      return;
    }

    const handleErr = validateHandle(handle);
    if (handleErr) {
      setErrorMsg(handleErr);
      return;
    }

    const socialErr = validateOptionalHttpsUrl(socialUrl, LIMITS.socialUrlMax, 'Tu red o portafolio');
    if (socialErr) {
      setErrorMsg(socialErr);
      return;
    }

    if (!existingProfile && !acceptedTerms) {
      setErrorMsg('Debes leer y aceptar los Términos y Condiciones para crear tu cuenta de autor.');
      return;
    }

    setSubmitting(true);
    try {
      const safeEmail = (user.email ?? '').trim();
      const safePhoto =
        user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : '';
      const saved = await saveAuthorProfile({
        authorId: user.uid,
        email: safeEmail,
        displayName,
        handle,
        bio,
        country,
        socialUrl,
        photoUrl: safePhoto,
        isNew: !existingProfile,
      });
      if (!existingProfile) {
        try {
          localStorage.setItem('vb_terms_accepted_v1', new Date().toISOString());
        } catch {
          // ignore storage quota/privacy restrictions
        }
        if (safeEmail.length >= 3) {
          try {
            const existingReader = await fetchReaderProfile(user.uid).catch(() => null);
            if (existingReader) {
              onReaderProfileEnsured?.(existingReader);
            } else {
              const autoReader = await saveReaderProfile({
                readerId: user.uid,
                email: safeEmail,
                displayName: saved.displayName,
                handle: saved.handle,
                bio: saved.bio.slice(0, LIMITS.readerBioMax),
                avatarUrl: saved.photoUrl ?? safePhoto,
                isNew: true,
              });
              onReaderProfileEnsured?.(autoReader);
            }
          } catch {
            // Never block author registration if reader auto-activation fails
          }
        }
      }
      onSuccess(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar tu perfil de autor. Revisa los datos e intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#090B14]/88 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC323C] rounded-lg"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Atrás</span>
          </button>
          <h1 className="font-display text-base font-bold truncate">
            {existingProfile ? 'Editar perfil' : user ? 'Completar perfil' : 'Acceso para autores'}
          </h1>
          <div className="w-16" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-7 pb-safe">
        {!user ? (
          <div className="flex flex-col items-center text-center py-8">
            <VersoBornLogoMark className="w-16 h-16 mb-5 drop-shadow-[0_0_20px_rgba(244,201,107,0.34)]" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[0.02em] text-balance mb-3 vb-headline-glow">
              Ingresa o regístrate como autor
            </h2>
            <p className="text-sm text-[#B0B7CF] max-w-sm leading-relaxed mb-8">
              Si ya tienes cuenta de autor, entra con tu Google para ver tus obras y editar tus
              capítulos. Si es tu primera vez, activaremos tu perfil al instante.
            </p>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={authLoading}
              className="w-full max-w-xs min-h-[54px] px-6 rounded-xl bg-[#F9F4E8] hover:bg-white active:scale-[0.98] disabled:opacity-60 text-[#090B14] text-sm font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-lg shadow-black/40"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{authLoading ? 'Verificando cuenta...' : 'Continuar con Google'}</span>
            </button>

            <p className="mt-4 text-xs text-[#8C94B0] max-w-xs leading-relaxed">
              Tus obras y datos previos permanecen intactos al iniciar sesión con la misma cuenta.
            </p>
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="mt-3 text-xs font-medium text-[#F4C96B] underline underline-offset-2 hover:text-[#FFF0C2] transition-colors cursor-pointer"
            >
              Ver Términos y Condiciones
            </button>

            {errorMsg && (
              <p role="alert" className="mt-5 text-sm text-[#FF7B85] max-w-xs">
                {errorMsg}
              </p>
            )}
          </div>
        ) : checkingProfile || authLoading ? (
          <div className="flex flex-col items-center justify-center text-center py-16 gap-4">
            <VersoBornLogoMark className="w-14 h-14 animate-pulse drop-shadow-[0_0_18px_rgba(244,201,107,0.3)]" />
            <p className="text-sm text-[#D4DAEE]">Buscando tu perfil de autor...</p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-5" noValidate>
            <div className="flex items-center gap-3 pb-4 border-b border-[#F4C96B]/18">
              <CheckCircle2 className="w-5 h-5 text-[#F4C96B] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#F9F4E8] truncate">
                  {user.email || 'Cuenta conectada'}
                </p>
                <p className="text-xs text-[#B0B7CF]">
                  {existingProfile
                    ? 'Tu correo es privado y nunca se muestra en el catálogo.'
                    : 'No encontramos un perfil de autor con esta cuenta todavía. Completa estos datos una sola vez para empezar a publicar.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="author-displayName" className="text-sm font-medium text-[#F9F4E8]">
                Nombre artístico o de autor *
              </label>
              <input
                id="author-displayName"
                type="text"
                required
                minLength={LIMITS.displayNameMin}
                maxLength={LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Kevlas H. M."
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#111526] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="author-handle" className="text-sm font-medium text-[#F9F4E8]">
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
                  id="author-handle"
                  type="text"
                  required
                  minLength={LIMITS.handleMin}
                  maxLength={LIMITS.handleMax}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                  placeholder="tu_alias"
                  className="w-full min-h-[48px] pl-8 pr-4 rounded-xl bg-[#111526] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] transition-colors"
                />
              </div>
              <p className="text-xs text-[#B0B7CF]">
                Solo letras, números, guión (-) o guión bajo (_).
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="author-bio" className="text-sm font-medium text-[#F9F4E8]">
                  Biografía corta
                </label>
                <span className="text-xs text-[#8C94B0] tabular-nums">
                  {bio.length}/{LIMITS.bioMax}
                </span>
              </div>
              <textarea
                id="author-bio"
                rows={3}
                maxLength={LIMITS.bioMax}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Cuenta brevemente qué mundos e historias creas..."
                className="w-full p-4 rounded-xl bg-[#111526] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] transition-colors resize-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="author-country" className="text-sm font-medium text-[#F9F4E8]">
                País o ciudad
              </label>
              <input
                id="author-country"
                type="text"
                maxLength={LIMITS.countryMax}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Ej. El Salvador"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#111526] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="author-social" className="text-sm font-medium text-[#F9F4E8]">
                Red social o portafolio (https://)
              </label>
              <input
                id="author-social"
                type="url"
                maxLength={LIMITS.socialUrlMax}
                value={socialUrl}
                onChange={(e) => setSocialUrl(e.target.value)}
                placeholder="https://instagram.com/tu_usuario"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#111526] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] transition-colors"
              />
            </div>

            {!existingProfile && (
              <label
                htmlFor="author-accept-terms"
                className="flex items-start gap-3 p-3.5 rounded-xl bg-[#111526] border border-[#F4C96B]/22 cursor-pointer select-none"
              >
                <input
                  id="author-accept-terms"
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
                  de VersoBorn, incluyendo posibles cambios futuros en porcentajes de monetización y
                  en la plataforma. *
                </span>
              </label>
            )}

            {errorMsg && (
              <p role="alert" className="text-sm text-[#FF7B85]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || (!existingProfile && !acceptedTerms)}
              className="mt-2 w-full min-h-[54px] px-6 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold tracking-tight transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {submitting
                ? 'Guardando perfil...'
                : existingProfile
                  ? 'Guardar cambios'
                  : 'Completar registro y publicar'}
            </button>
          </form>
        )}
      </main>

      <TermsAndConditionsModal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAccept={!existingProfile ? () => {
          setAcceptedTerms(true);
          if (errorMsg?.includes('Términos y Condiciones')) setErrorMsg(null);
        } : undefined}
      />
    </div>
  );
}
