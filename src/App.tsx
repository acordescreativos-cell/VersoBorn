import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  addFavoriteComic,
  fetchAuthorProfile,
  fetchFavoriteComics,
  fetchReaderProfile,
  removeFavoriteComic,
} from './services/comicService';
import type { AppView, AuthorProfile, ComicWork, ReaderProfile } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeShowcaseSlide } from './components/HomeShowcaseSlide';
import { CatalogView } from './components/CatalogView';
import { ReaderProfileView } from './components/ReaderProfileView';
import { PublishPromoSlide } from './components/PublishPromoSlide';
import { AuthorRegisterView } from './components/AuthorRegisterView';
import { AuthorStudioView } from './components/AuthorStudioView';
import { ComicReaderView } from './components/ComicReaderView';
import { AtmosphereParticles } from './components/AtmosphereParticles';

function AppShell() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfile | null>(null);
  const [checkingAuthorProfile, setCheckingAuthorProfile] = useState(false);
  const [readerProfile, setReaderProfile] = useState<ReaderProfile | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [selectedComic, setSelectedComic] = useState<ComicWork | null>(null);
  const [readerReturnView, setReaderReturnView] = useState<AppView>('catalog');
  const [pendingFavoriteComic, setPendingFavoriteComic] = useState<ComicWork | null>(null);
  const [readerProfileReturnView, setReaderProfileReturnView] = useState<AppView>('catalog');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const pendingFavoriteRef = useRef<ComicWork | null>(null);
  const returnViewRef = useRef<AppView>('catalog');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const completePendingFavorite = async (uid: string, currentFavIds: Set<string>) => {
    const target = pendingFavoriteRef.current;
    if (!target) return;
    pendingFavoriteRef.current = null;
    setPendingFavoriteComic(null);

    const dest = returnViewRef.current;
    if (!currentFavIds.has(target.comicId)) {
      try {
        await addFavoriteComic(uid, target);
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          next.add(target.comicId);
          return next;
        });
        showToast(`«${target.title}» se añadió a tus favoritos`);
      } catch {
        showToast('No pudimos guardar el favorito. Inténtalo de nuevo.');
      }
    } else {
      showToast(`«${target.title}» ya está en tus favoritos`);
    }

    if (dest === 'reader') {
      setSelectedComic(target);
      setView('reader');
    } else {
      setView(dest);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setAuthorProfile(null);
        setCheckingAuthorProfile(false);
        setReaderProfile(null);
        setFavoriteIds(new Set());
        return;
      }
      setCheckingAuthorProfile(true);
      void (async () => {
        try {
          const [author, reader] = await Promise.all([
            fetchAuthorProfile(firebaseUser.uid).catch(() => null),
            fetchReaderProfile(firebaseUser.uid).catch(() => null),
          ]);
          setAuthorProfile(author);
          setReaderProfile(reader);
          if (reader) {
            const favs = await fetchFavoriteComics(firebaseUser.uid).catch(() => []);
            const nextIds = new Set(favs.map((f) => f.comicId));
            setFavoriteIds(nextIds);
            if (pendingFavoriteRef.current) {
              await completePendingFavorite(firebaseUser.uid, nextIds);
            }
          } else {
            setFavoriteIds(new Set());
          }
        } catch {
          // Leave signed-in user able to register
        } finally {
          setCheckingAuthorProfile(false);
        }
      })();
    });
    return unsubscribe;
  }, []);

  const navigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const handleStartPublishingFromPromo = () => {
    if (user && authorProfile) {
      navigate('studio');
    } else {
      navigate('register');
    }
  };

  const handleOpenReader = (comic: ComicWork, from: AppView) => {
    setSelectedComic(comic);
    setReaderReturnView(from);
    navigate('reader');
  };

  const handleOpenComicById = async (comicId: string) => {
    try {
      const snap = await getDoc(doc(db, 'comics', comicId));
      if (snap.exists()) {
        handleOpenReader(snap.data() as ComicWork, 'reader-profile');
      } else {
        navigate('catalog');
      }
    } catch {
      navigate('catalog');
    }
  };

  const handleToggleFavorite = async (comic: ComicWork) => {
    if (!user || !readerProfile) {
      pendingFavoriteRef.current = comic;
      returnViewRef.current = view;
      setPendingFavoriteComic(comic);
      setReaderProfileReturnView(view);
      if (view !== 'reader') {
        setSelectedComic(comic);
      }
      navigate('reader-profile');
      return;
    }
    const exists = favoriteIds.has(comic.comicId);
    const next = new Set(favoriteIds);
    if (exists) {
      next.delete(comic.comicId);
      setFavoriteIds(next);
      try {
        await removeFavoriteComic(user.uid, comic.comicId);
      } catch {
        setFavoriteIds(new Set(favoriteIds));
      }
    } else {
      next.add(comic.comicId);
      setFavoriteIds(next);
      try {
        await addFavoriteComic(user.uid, comic);
      } catch {
        setFavoriteIds(new Set(favoriteIds));
      }
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#090B14] text-[#F9F4E8]">
      <AtmosphereParticles />
      <div className="relative z-10 w-full overflow-x-clip">
      {view === 'home' && (
        <HomeShowcaseSlide
          onReadCatalog={() => navigate('catalog')}
          onStartPublish={() => navigate('publish-promo')}
          hasAuthorAccount={Boolean(user && authorProfile)}
          onOpenStudio={() => navigate('studio')}
        />
      )}

      {view === 'catalog' && (
        <CatalogView
          onBack={() => navigate('home')}
          onSelectComic={(comic) => handleOpenReader(comic, 'catalog')}
          onOpenReaderProfile={() => navigate('reader-profile')}
          hasReaderProfile={Boolean(user && readerProfile)}
          favoriteIds={favoriteIds}
          onToggleFavorite={(comic) => void handleToggleFavorite(comic)}
        />
      )}

      {view === 'reader-profile' && (
        <ReaderProfileView
          user={user}
          profile={readerProfile}
          pendingFavoriteTitle={pendingFavoriteComic?.title ?? null}
          backLabel={readerProfileReturnView === 'reader' ? 'Volver' : 'Catálogo'}
          onBack={() => {
            pendingFavoriteRef.current = null;
            setPendingFavoriteComic(null);
            navigate(readerProfileReturnView);
          }}
          onProfileSaved={(profile) => {
            setReaderProfile(profile);
            void (async () => {
              const favs = await fetchFavoriteComics(profile.readerId).catch(() => []);
              const nextIds = new Set(favs.map((f) => f.comicId));
              setFavoriteIds(nextIds);
              if (pendingFavoriteRef.current) {
                await completePendingFavorite(profile.readerId, nextIds);
              }
            })();
          }}
          onSignedOut={() => {
            setReaderProfile(null);
            setAuthorProfile(null);
            setFavoriteIds(new Set());
            pendingFavoriteRef.current = null;
            setPendingFavoriteComic(null);
            navigate('catalog');
          }}
          onFavoriteRemoved={(comicId) => {
            setFavoriteIds((prev) => {
              const next = new Set(prev);
              next.delete(comicId);
              return next;
            });
          }}
          onOpenComicById={(comicId) => void handleOpenComicById(comicId)}
        />
      )}

      {view === 'publish-promo' && (
        <PublishPromoSlide
          onBack={() => navigate('home')}
          onStartPublishing={handleStartPublishingFromPromo}
          hasAuthorAccount={Boolean(user && authorProfile)}
        />
      )}

      {view === 'register' && (
        <AuthorRegisterView
          user={user}
          existingProfile={authorProfile}
          checkingProfile={checkingAuthorProfile}
          onBack={() => navigate(authorProfile ? 'studio' : 'publish-promo')}
          onSuccess={(profile) => {
            setAuthorProfile(profile);
            navigate('studio');
          }}
        />
      )}

      {view === 'studio' && authorProfile && (
        <AuthorStudioView
          author={authorProfile}
          onBack={() => navigate('home')}
          onEditProfile={() => navigate('register')}
          onOpenCatalog={() => navigate('catalog')}
          onSignedOut={() => {
            setAuthorProfile(null);
            setReaderProfile(null);
            setFavoriteIds(new Set());
            navigate('home');
          }}
          onPreviewComic={(comic) => handleOpenReader(comic, 'studio')}
        />
      )}

      {view === 'studio' && !authorProfile && (
        <AuthorRegisterView
          user={user}
          existingProfile={null}
          checkingProfile={checkingAuthorProfile}
          onBack={() => navigate('home')}
          onSuccess={(profile) => {
            setAuthorProfile(profile);
            navigate('studio');
          }}
        />
      )}

      {view === 'reader' && selectedComic && (
        <ComicReaderView
          comic={selectedComic}
          onBack={() => navigate(readerReturnView)}
          onGoHome={() => navigate('home')}
          isFavorite={favoriteIds.has(selectedComic.comicId)}
          onToggleFavorite={(comic) => void handleToggleFavorite(comic)}
        />
      )}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] px-4 py-3 rounded-xl bg-[#111526]/95 border border-[#F4C96B]/40 text-xs sm:text-sm font-medium text-[#F9F4E8] shadow-2xl text-center backdrop-blur-md pointer-events-none"
        >
          {toastMsg}
        </div>
      )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
