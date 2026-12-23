import { useEffect, useState } from 'react';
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
            setFavoriteIds(new Set(favs.map((f) => f.comicId)));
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
    window.scrollTo({ top: 0, behavior: 'auto' });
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
    <div className="relative min-h-[100dvh] bg-[#090B14] text-[#F9F4E8]">
      <AtmosphereParticles />
      <div className="relative z-10">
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
          onBack={() => navigate('catalog')}
          onProfileSaved={(profile) => {
            setReaderProfile(profile);
            void fetchFavoriteComics(profile.readerId)
              .then((favs) => setFavoriteIds(new Set(favs.map((f) => f.comicId))))
              .catch(() => {});
          }}
          onSignedOut={() => {
            setReaderProfile(null);
            setAuthorProfile(null);
            setFavoriteIds(new Set());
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
