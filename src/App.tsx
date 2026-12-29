import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { MessageSquareWarning } from 'lucide-react';
import { auth, db } from './firebase';
import {
  addFavoriteComic,
  fetchAllReadingProgress,
  fetchAuthorNotifications,
  fetchAuthorProfile,
  fetchFavoriteComics,
  fetchFollowedAuthors,
  fetchReaderProfile,
  followAuthor,
  removeFavoriteComic,
  saveReaderProfile,
  unfollowAuthor,
} from './services/comicService';
import { LIMITS, type AppView, type AuthorProfile, type BugReportScreen, type ComicWork, type ReaderProfile, type ReadingProgress } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeShowcaseSlide } from './components/HomeShowcaseSlide';
import { CatalogView } from './components/CatalogView';
import { ReaderProfileView } from './components/ReaderProfileView';
import { PublishPromoSlide } from './components/PublishPromoSlide';
import { AuthorRegisterView } from './components/AuthorRegisterView';
import { AuthorStudioView } from './components/AuthorStudioView';
import { ComicReaderView } from './components/ComicReaderView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { BugReportModal } from './components/BugReportModal';
import { ThemeCustomizerButton } from './components/ThemeCustomizerButton';
import { AtmosphereParticles } from './components/AtmosphereParticles';
import { ADMIN_HASH_ROUTE, isSuperAdminEmail } from './utils/admin';
import {
  applyThemeToDocument,
  loadThemePreferences,
  saveThemePreferences,
  type ThemePreferences,
} from './utils/theme';
import {
  applyTrafficModeFromUrl,
  isOwnTrafficExcluded,
  recordSiteVisit,
  setOwnTrafficExcluded,
} from './services/trafficService';

function AppShell() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfile | null>(null);
  const [checkingAuthorProfile, setCheckingAuthorProfile] = useState(false);
  const [readerProfile, setReaderProfile] = useState<ReaderProfile | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [followedAuthorIds, setFollowedAuthorIds] = useState<Set<string>>(new Set());
  const [readingProgressMap, setReadingProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [selectedComic, setSelectedComic] = useState<ComicWork | null>(null);
  const [readerReturnView, setReaderReturnView] = useState<AppView>('catalog');
  const [pendingFavoriteComic, setPendingFavoriteComic] = useState<ComicWork | null>(null);
  const [pendingFollowAuthor, setPendingFollowAuthor] = useState<AuthorProfile | null>(null);
  const [readerProfileReturnView, setReaderProfileReturnView] = useState<AppView>('catalog');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [bugReportScreen, setBugReportScreen] = useState<BugReportScreen | null>(null);
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePreferences());

  const pendingFavoriteRef = useRef<ComicWork | null>(null);
  const pendingFollowRef = useRef<AuthorProfile | null>(null);
  const returnViewRef = useRef<AppView>('catalog');
  const toastTimerRef = useRef<number | null>(null);
  const visitTrackedRef = useRef(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    applyThemeToDocument(themePrefs);
    saveThemePreferences(themePrefs);
  }, [themePrefs]);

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

  const loadFollowsAndUnread = async (uid: string): Promise<Set<string>> => {
    const followed = await fetchFollowedAuthors(uid).catch(() => []);
    const nextFollowIds = new Set(followed.map((f) => f.authorId));
    setFollowedAuthorIds(nextFollowIds);

    if (followed.length === 0) {
      setUnreadNotificationsCount(0);
      return nextFollowIds;
    }

    const lastSeenByAuthor = new Map<string, number>();
    for (const f of followed) {
      const seenSec = (f.lastSeenAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const followedSec = (f.followedAt as { seconds?: number } | undefined)?.seconds ?? 0;
      lastSeenByAuthor.set(f.authorId, Math.max(seenSec, followedSec));
    }

    const updates = await fetchAuthorNotifications(followed.map((f) => f.authorId)).catch(() => []);
    const unread = updates.filter((u) => {
      const createdSec = (u.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const seenSec = lastSeenByAuthor.get(u.authorId) ?? 0;
      return createdSec > seenSec;
    }).length;
    setUnreadNotificationsCount(unread);
    return nextFollowIds;
  };

  const completePendingFollow = async (uid: string, currentFollowIds: Set<string>) => {
    const target = pendingFollowRef.current;
    if (!target) return;
    pendingFollowRef.current = null;
    setPendingFollowAuthor(null);

    const dest = returnViewRef.current;
    if (!currentFollowIds.has(target.authorId)) {
      try {
        await followAuthor(uid, target);
        setFollowedAuthorIds((prev) => {
          const next = new Set(prev);
          next.add(target.authorId);
          return next;
        });
        showToast(`Ahora sigues a ${target.displayName}. Te avisaremos de sus novedades.`);
      } catch {
        showToast('No pudimos seguir al autor. Inténtalo de nuevo.');
      }
    } else {
      showToast(`Ya sigues a ${target.displayName}`);
    }

    setView(dest);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  useEffect(() => {
    applyTrafficModeFromUrl();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      const isOwnerAdmin = isSuperAdminEmail(firebaseUser?.email, firebaseUser?.emailVerified);
      if (isOwnerAdmin) {
        setOwnTrafficExcluded(true);
      }
      if (!visitTrackedRef.current) {
        visitTrackedRef.current = true;
        if (window.location.hash !== ADMIN_HASH_ROUTE) {
          void recordSiteVisit({
            isSignedIn: Boolean(firebaseUser),
            isSuperAdmin: isOwnerAdmin,
          });
        }
      }
      if (!firebaseUser) {
        setAuthorProfile(null);
        setCheckingAuthorProfile(false);
        setReaderProfile(null);
        setFavoriteIds(new Set());
        setFollowedAuthorIds(new Set());
        setReadingProgressMap({});
        setUnreadNotificationsCount(0);
        return;
      }
      setCheckingAuthorProfile(true);
      void (async () => {
        try {
          const [author, reader, progressList] = await Promise.all([
            fetchAuthorProfile(firebaseUser.uid).catch(() => null),
            fetchReaderProfile(firebaseUser.uid).catch(() => null),
            fetchAllReadingProgress(firebaseUser.uid).catch(() => []),
          ]);
          const nextProgressMap: Record<string, ReadingProgress> = {};
          for (const item of progressList) {
            nextProgressMap[item.comicId] = item;
          }
          setReadingProgressMap(nextProgressMap);
          let resolvedReader = reader;
          if (author && !resolvedReader && (firebaseUser.email ?? '').trim().length >= 3) {
            try {
              resolvedReader = await saveReaderProfile({
                readerId: firebaseUser.uid,
                email: (firebaseUser.email ?? '').trim(),
                displayName: author.displayName,
                handle: author.handle,
                bio: author.bio.slice(0, LIMITS.readerBioMax),
                avatarUrl:
                  author.photoUrl ||
                  (firebaseUser.photoURL && firebaseUser.photoURL.startsWith('https://')
                    ? firebaseUser.photoURL
                    : ''),
                isNew: true,
              });
            } catch {
              resolvedReader = null;
            }
          }
          setAuthorProfile(author);
          setReaderProfile(resolvedReader);
          if (resolvedReader) {
            const [favs, nextFollowIds] = await Promise.all([
              fetchFavoriteComics(firebaseUser.uid).catch(() => []),
              loadFollowsAndUnread(firebaseUser.uid),
            ]);
            const nextIds = new Set(favs.map((f) => f.comicId));
            setFavoriteIds(nextIds);
            if (pendingFavoriteRef.current) {
              await completePendingFavorite(firebaseUser.uid, nextIds);
            } else if (pendingFollowRef.current) {
              await completePendingFollow(firebaseUser.uid, nextFollowIds);
            }
          } else {
            setFavoriteIds(new Set());
            setFollowedAuthorIds(new Set());
            setUnreadNotificationsCount(0);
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

  const isSuperAdmin = isSuperAdminEmail(user?.email, user?.emailVerified);

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === ADMIN_HASH_ROUTE) {
        setView('admin');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setView('admin');
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = (next: AppView) => {
    if (next !== 'admin' && window.location.hash === ADMIN_HASH_ROUTE) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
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
      pendingFollowRef.current = null;
      setPendingFollowAuthor(null);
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
        await removeFavoriteComic(user.uid, comic.comicId, comic.favoritesCount);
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

  const handleToggleFollowAuthor = async (author: AuthorProfile) => {
    if (!user || !readerProfile) {
      pendingFavoriteRef.current = null;
      setPendingFavoriteComic(null);
      pendingFollowRef.current = author;
      returnViewRef.current = view;
      setPendingFollowAuthor(author);
      setReaderProfileReturnView(view);
      navigate('reader-profile');
      return;
    }

    const exists = followedAuthorIds.has(author.authorId);
    const next = new Set(followedAuthorIds);
    if (exists) {
      next.delete(author.authorId);
      setFollowedAuthorIds(next);
      try {
        await unfollowAuthor(user.uid, author.authorId);
        showToast(`Dejaste de seguir a ${author.displayName}`);
      } catch {
        setFollowedAuthorIds(new Set(followedAuthorIds));
        showToast('No pudimos actualizar tu suscripción.');
      }
    } else {
      next.add(author.authorId);
      setFollowedAuthorIds(next);
      try {
        await followAuthor(user.uid, author);
        showToast(`Ahora sigues a ${author.displayName}. Te avisaremos de sus novedades.`);
      } catch {
        setFollowedAuthorIds(new Set(followedAuthorIds));
        showToast('No pudimos seguir al autor. Inténtalo de nuevo.');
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
          isSuperAdmin={isSuperAdmin}
          onOpenAdmin={() => navigate('admin')}
        />
      )}

      {view === 'catalog' && (
        <CatalogView
          onBack={() => navigate('home')}
          onSelectComic={(comic) => handleOpenReader(comic, 'catalog')}
          onOpenReaderProfile={() => navigate('reader-profile')}
          hasReaderProfile={Boolean(user && readerProfile)}
          hasUnreadNotifications={unreadNotificationsCount > 0}
          favoriteIds={favoriteIds}
          readingProgressMap={readingProgressMap}
          onToggleFavorite={(comic) => void handleToggleFavorite(comic)}
          disableTrafficTracking={isSuperAdmin || isOwnTrafficExcluded()}
        />
      )}

      {view === 'reader-profile' && (
        <ReaderProfileView
          user={user}
          profile={readerProfile}
          pendingFavoriteTitle={pendingFavoriteComic?.title ?? null}
          pendingFollowAuthorName={pendingFollowAuthor?.displayName ?? null}
          backLabel={readerProfileReturnView === 'reader' ? 'Volver' : 'Catálogo'}
          onBack={() => {
            pendingFavoriteRef.current = null;
            pendingFollowRef.current = null;
            setPendingFavoriteComic(null);
            setPendingFollowAuthor(null);
            navigate(readerProfileReturnView);
          }}
          onProfileSaved={(profile) => {
            setReaderProfile(profile);
            void (async () => {
              const [favs, nextFollowIds] = await Promise.all([
                fetchFavoriteComics(profile.readerId).catch(() => []),
                loadFollowsAndUnread(profile.readerId),
              ]);
              const nextIds = new Set(favs.map((f) => f.comicId));
              setFavoriteIds(nextIds);
              if (pendingFavoriteRef.current) {
                await completePendingFavorite(profile.readerId, nextIds);
              } else if (pendingFollowRef.current) {
                await completePendingFollow(profile.readerId, nextFollowIds);
              }
            })();
          }}
          onSignedOut={() => {
            setReaderProfile(null);
            setAuthorProfile(null);
            setFavoriteIds(new Set());
            setFollowedAuthorIds(new Set());
            setReadingProgressMap({});
            setUnreadNotificationsCount(0);
            pendingFavoriteRef.current = null;
            pendingFollowRef.current = null;
            setPendingFavoriteComic(null);
            setPendingFollowAuthor(null);
            navigate('catalog');
          }}
          onFavoriteRemoved={(comicId) => {
            setFavoriteIds((prev) => {
              const next = new Set(prev);
              next.delete(comicId);
              return next;
            });
          }}
          onAuthorUnfollowed={(authorId) => {
            setFollowedAuthorIds((prev) => {
              const next = new Set(prev);
              next.delete(authorId);
              return next;
            });
          }}
          readingProgressMap={readingProgressMap}
          onProgressRemoved={(comicId) => {
            setReadingProgressMap((prev) => {
              const next = { ...prev };
              delete next[comicId];
              return next;
            });
          }}
          onNotificationsSeen={() => setUnreadNotificationsCount(0)}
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
          onReaderProfileEnsured={(ensuredReader) => {
            setReaderProfile((prev) => prev ?? ensuredReader);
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
            setFollowedAuthorIds(new Set());
            setReadingProgressMap({});
            setUnreadNotificationsCount(0);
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

      {view === 'admin' && (
        <AdminConsoleView
          user={user}
          onBack={() => navigate('home')}
          onOpenReader={(comic) => handleOpenReader(comic, 'admin')}
        />
      )}

      {view === 'reader' && selectedComic && (
        <ComicReaderView
          comic={selectedComic}
          readerId={user?.uid ?? null}
          readerName={readerProfile?.displayName ?? user?.displayName ?? null}
          disableReadTracking={
            readerReturnView === 'admin' ||
            readerReturnView === 'studio' ||
            isSuperAdmin ||
            isOwnTrafficExcluded() ||
            Boolean(user && selectedComic.authorId === user.uid)
          }
          onBack={() => navigate(readerReturnView)}
          onGoHome={() => navigate('home')}
          isFavorite={favoriteIds.has(selectedComic.comicId)}
          onToggleFavorite={(comic) => void handleToggleFavorite(comic)}
          isFollowingAuthor={followedAuthorIds.has(selectedComic.authorId)}
          onToggleFollowAuthor={(author) => void handleToggleFollowAuthor(author)}
          onSelectComic={(nextComic) => handleOpenReader(nextComic, readerReturnView)}
          onProgressSaved={(progress) => {
            setReadingProgressMap((prev) => ({
              ...prev,
              [progress.comicId]: progress,
            }));
          }}
        />
      )}
      {view !== 'reader' && (
        <div className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:right-5 sm:bottom-5 z-[45] flex items-center gap-2">
          <ThemeCustomizerButton prefs={themePrefs} onChange={setThemePrefs} />
          {view !== 'admin' && (
            <button
              type="button"
              onClick={() => {
                const screen: BugReportScreen =
                  view === 'catalog'
                    ? 'catalogo'
                    : view === 'reader-profile'
                      ? 'perfil_lector'
                      : view === 'studio' || view === 'register'
                        ? 'perfil_autor'
                        : 'bienvenida';
                setBugReportScreen(screen);
              }}
              aria-label="Reportar falla"
              title="Reportar falla"
              className="vb-theme-fab h-11 w-11 rounded-full backdrop-blur-md shadow-lg shadow-black/40 border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2"
            >
              <MessageSquareWarning className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
      {bugReportScreen !== null && (
        <BugReportModal
          isOpen={true}
          screen={bugReportScreen}
          user={user}
          authorProfile={authorProfile}
          readerProfile={readerProfile}
          onClose={() => setBugReportScreen(null)}
          onSubmitted={() => showToast('Reporte enviado. ¡Gracias por ayudarnos a mejorar!')}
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
