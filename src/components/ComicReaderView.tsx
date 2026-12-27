import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Heart,
  Home,
  List,
  Share2,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  fetchAuthorProfile,
  fetchComicEpisodes,
  fetchEpisodePanels,
  fetchReadingProgress,
  recordChapterRead,
  recordEngagedReadProgress,
  saveReadingProgress,
  type SaveReadingProgressInput,
} from '../services/comicService';
import { recordChapterReadEvent, recordWorkOpen } from '../services/trafficService';
import { formatCompactCount } from '../utils/discoveryAlgorithm';
import { paginateStoryText } from '../utils/textPagination';
import type { AuthorProfile, ComicEpisode, ComicPanel, ComicWork, ReadingProgress } from '../types';
import { AuthorProfileSheet } from './AuthorProfileSheet';
import { CoverArtwork } from './CoverArtwork';
import { RichTextRenderer } from './RichTextRenderer';
import { SocialShareBar } from './SocialShareBar';
import { SupportAuthorModal } from './SupportAuthorModal';
import { SwipeHintOverlay } from './SwipeHintOverlay';

interface ComicReaderViewProps {
  comic: ComicWork;
  readerId?: string | null;
  readerName?: string | null;
  disableReadTracking?: boolean;
  onBack: () => void;
  onGoHome: () => void;
  isFavorite: boolean;
  onToggleFavorite: (comic: ComicWork) => void;
  isFollowingAuthor: boolean;
  onToggleFollowAuthor: (author: AuthorProfile) => void;
  onSelectComic?: (comic: ComicWork) => void;
  onProgressSaved?: (progress: ReadingProgress) => void;
}

type ReaderPage =
  | {
      kind: 'cover';
      key: string;
      episodeId?: undefined;
    }
  | {
      kind: 'panel';
      key: string;
      episodeId: string;
      episodeNumber: number;
      episodeTitle: string;
      imageUrl: string;
      caption?: string;
      panelNumber: number;
      panelTotal: number;
    }
  | {
      kind: 'text';
      key: string;
      episodeId: string;
      episodeNumber: number;
      episodeTitle: string;
      content: string;
      alignment: 'left' | 'center' | 'right';
      isFirstPageOfEpisode: boolean;
      chapterPageNumber: number;
      chapterPageTotal: number;
      readingMinutes: number;
    }
  | {
      kind: 'note';
      key: string;
      episodeId: string;
      episodeNumber: number;
      episodeTitle: string;
      notes: string;
    }
  | {
      kind: 'loading-episode';
      key: string;
      episodeId: string;
      episodeNumber: number;
      episodeTitle: string;
    }
  | {
      kind: 'end';
      key: string;
      episodeId?: undefined;
    };

/**
 * Interactive paper curl state.
 * `curl` goes strictly from 0 (page flat on screen) -> 1 (page completely peeled off left).
 * - Turning forward (right -> left): frontIdx = currentIndex, underIdx = currentIndex + 1, curl 0 -> 1
 * - Turning backward (left -> right): frontIdx = currentIndex - 1, underIdx = currentIndex, curl 1 -> 0
 */
interface ActiveCurl {
  direction: 'forward' | 'backward';
  frontIdx: number;
  underIdx: number;
  targetIdx: number;
  /** 0 = front page completely covers screen; 1 = front page completely peeled off to the left */
  curl: number;
  /** Normalized vertical grab point (0 = top, 0.5 = center, 1 = bottom) */
  grabY: number;
}

const SWIPE_HINT_STORAGE_KEY = 'vb_reader_swipe_hint_seen_v2';

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function ComicReaderView({
  comic,
  readerId = null,
  readerName = null,
  disableReadTracking = false,
  onBack,
  onGoHome,
  isFavorite,
  onToggleFavorite,
  isFollowingAuthor,
  onToggleFollowAuthor,
  onSelectComic,
  onProgressSaved,
}: ComicReaderViewProps) {
  const [episodes, setEpisodes] = useState<ComicEpisode[]>([]);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfile | null>(null);
  const [panelsByEpisode, setPanelsByEpisode] = useState<Record<string, ComicPanel[]>>({});
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [matureAccepted, setMatureAccepted] = useState(!comic.isMature);
  const [localReadsDelta, setLocalReadsDelta] = useState(0);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeCurl, setActiveCurl] = useState<ActiveCurl | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  });

  // Single-tap floating HUD controls
  const [showHud, setShowHud] = useState(false);
  const [showAuthorSheet, setShowAuthorSheet] = useState(false);
  const [showChaptersSheet, setShowChaptersSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);

  // Right-to-left finger swipe hint (persisted per device in localStorage)
  const [showSwipeHint, setShowSwipeHint] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SWIPE_HINT_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  // Netflix/HBO-style automatic reading checkpoint restore
  const [pendingResume, setPendingResume] = useState<ReadingProgress | null>(null);
  const [resumeBanner, setResumeBanner] = useState<{ label: string; percent: number } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeCurlRef = useRef<ActiveCurl | null>(null);
  const rafRef = useRef<number | null>(null);
  const fetchingEpisodeIdsRef = useRef<Set<string>>(new Set());
  const countedEpisodeIdsRef = useRef<Set<string>>(new Set());
  const pendingEngagedSecRef = useRef(0);
  const restoreResolvedRef = useRef(false);
  const lastSavedPageKeyRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestSavePayloadRef = useRef<SaveReadingProgressInput | null>(null);
  const resumeBannerTimerRef = useRef<number | null>(null);
  const onProgressSavedRef = useRef(onProgressSaved);
  onProgressSavedRef.current = onProgressSaved;

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    grabY: number;
    lockedAxis: 'none' | 'x' | 'y';
    direction: 'forward' | 'backward' | null;
  } | null>(null);

  const setCurlSync = useCallback((next: ActiveCurl | null) => {
    activeCurlRef.current = next;
    setActiveCurl(next);
  }, []);

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Keep stage dimensions accurate for crisp pixel-exact paper curl polygons
  useEffect(() => {
    const updateSize = () => {
      if (stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setStageSize({ w: rect.width, h: rect.height });
        }
      } else {
        setStageSize({ w: window.innerWidth, h: window.innerHeight });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  useEffect(() => {
    return () => cancelAnimation();
  }, [cancelAnimation]);

  const dismissSwipeHint = useCallback(() => {
    setShowSwipeHint(false);
    try {
      localStorage.setItem(SWIPE_HINT_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissResumeBanner = useCallback(() => {
    if (resumeBannerTimerRef.current !== null) {
      window.clearTimeout(resumeBannerTimerRef.current);
      resumeBannerTimerRef.current = null;
    }
    setResumeBanner(null);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeBannerTimerRef.current !== null) {
        window.clearTimeout(resumeBannerTimerRef.current);
      }
    };
  }, []);

  // Reset book state whenever the selected work changes
  useEffect(() => {
    let active = true;
    cancelAnimation();
    setCurlSync(null);
    setCurrentIndex(0);
    setShowHud(false);
    setShowAuthorSheet(false);
    setShowChaptersSheet(false);
    setShowShareSheet(false);
    setPanelsByEpisode({});
    setMatureAccepted(!comic.isMature);
    setLocalReadsDelta(0);
    setPendingResume(null);
    dismissResumeBanner();
    fetchingEpisodeIdsRef.current.clear();
    countedEpisodeIdsRef.current.clear();
    pendingEngagedSecRef.current = 0;
    restoreResolvedRef.current = false;
    lastSavedPageKeyRef.current = null;
    latestSavePayloadRef.current = null;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const loadBook = async () => {
      setLoadingInitial(true);
      if (!disableReadTracking && comic.status === 'published') {
        void recordWorkOpen(comic.comicId);
      }

      // Fetch author profile in background — never blocks mobile first-panel painting
      void fetchAuthorProfile(comic.authorId)
        .then((author) => {
          if (active) setAuthorProfile(author);
        })
        .catch(() => {});

      try {
        const canSyncProgress =
          Boolean(readerId) && !disableReadTracking && comic.status === 'published';

        const [eps, savedProgress] = await Promise.all([
          fetchComicEpisodes(comic.comicId),
          canSyncProgress && readerId
            ? fetchReadingProgress(readerId, comic.comicId).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        setEpisodes(eps);

        // Decide whether we should auto-resume where the signed-in reader left off
        const shouldResume = Boolean(
          savedProgress &&
            eps.length > 0 &&
            savedProgress.pageIndex > 0 &&
            (!savedProgress.completed ||
              (savedProgress.episodeId &&
                eps[eps.length - 1]?.episodeId !== savedProgress.episodeId)),
        );

        const targetPreloadEp = shouldResume
          ? eps.find((e) => e.episodeId === savedProgress?.episodeId) ?? eps[0]
          : eps[0];

        if (shouldResume && savedProgress) {
          setPendingResume(savedProgress);
        } else {
          restoreResolvedRef.current = true;
        }

        // Release cover & swipe hint immediately while panel images finish streaming in parallel
        if (targetPreloadEp && (targetPreloadEp.panelCount ?? 0) > 0) {
          fetchingEpisodeIdsRef.current.add(targetPreloadEp.episodeId);
          const panelPromise = fetchEpisodePanels(
            comic.comicId,
            targetPreloadEp.episodeId,
          ).catch(() => []);
          if (!shouldResume) {
            setLoadingInitial(false);
          }
          const fetchedPanels = await panelPromise;
          if (active) {
            setPanelsByEpisode((prev) => ({
              ...prev,
              [targetPreloadEp.episodeId]: fetchedPanels,
            }));
          }
        }
      } catch {
        // Keep cover readable even if network hiccups
        if (active) restoreResolvedRef.current = true;
      } finally {
        if (active) setLoadingInitial(false);
      }
    };

    void loadBook();
    return () => {
      active = false;
    };
  }, [
    comic.comicId,
    comic.authorId,
    comic.isMature,
    comic.status,
    disableReadTracking,
    readerId,
    cancelAnimation,
    setCurlSync,
    dismissResumeBanner,
  ]);

  const ensureEpisodePanels = useCallback(
    async (episode: ComicEpisode) => {
      if ((episode.panelCount ?? 0) === 0) return;
      if (panelsByEpisode[episode.episodeId]) return;
      if (fetchingEpisodeIdsRef.current.has(episode.episodeId)) return;

      fetchingEpisodeIdsRef.current.add(episode.episodeId);
      try {
        const fetched = await fetchEpisodePanels(comic.comicId, episode.episodeId);
        setPanelsByEpisode((prev) => ({
          ...prev,
          [episode.episodeId]: fetched,
        }));
      } catch {
        fetchingEpisodeIdsRef.current.delete(episode.episodeId);
      }
    },
    [comic.comicId, panelsByEpisode],
  );

  const pages = useMemo<ReaderPage[]>(() => {
    const list: ReaderPage[] = [{ kind: 'cover', key: `cover-${comic.comicId}` }];

    for (const ep of episodes) {
      const panelCount = ep.panelCount ?? 0;
      const loadedPanels = panelsByEpisode[ep.episodeId];
      const hasLegacyPages = ep.pageUrls.length > 0;
      const hasBody = Boolean(ep.body && ep.body.trim().length > 0);

      if (panelCount > 0) {
        if (!loadedPanels) {
          list.push({
            kind: 'loading-episode',
            key: `loading-${ep.episodeId}`,
            episodeId: ep.episodeId,
            episodeNumber: ep.number,
            episodeTitle: ep.title,
          });
        } else if (loadedPanels.length > 0) {
          loadedPanels.forEach((panel, idx) => {
            list.push({
              kind: 'panel',
              key: `panel-${panel.panelId}`,
              episodeId: ep.episodeId,
              episodeNumber: ep.number,
              episodeTitle: ep.title,
              imageUrl: panel.imageUrl,
              caption: panel.caption || undefined,
              panelNumber: idx + 1,
              panelTotal: loadedPanels.length,
            });
          });
        }
      } else if (hasLegacyPages) {
        ep.pageUrls.forEach((url, idx) => {
          list.push({
            kind: 'panel',
            key: `legacy-${ep.episodeId}-${idx}`,
            episodeId: ep.episodeId,
            episodeNumber: ep.number,
            episodeTitle: ep.title,
            imageUrl: url,
            panelNumber: idx + 1,
            panelTotal: ep.pageUrls.length,
          });
        });
      }

      if (hasBody) {
        const textChunks = paginateStoryText(ep.body!, 640);
        const totalWords = ep.body!.trim().split(/\s+/).filter(Boolean).length;
        const readingMinutes = Math.max(1, Math.round(totalWords / 200));

        textChunks.forEach((chunk, idx) => {
          list.push({
            kind: 'text',
            key: `text-${ep.episodeId}-${idx}`,
            episodeId: ep.episodeId,
            episodeNumber: ep.number,
            episodeTitle: ep.title,
            content: chunk,
            alignment: ep.alignment ?? 'left',
            isFirstPageOfEpisode: idx === 0,
            chapterPageNumber: idx + 1,
            chapterPageTotal: textChunks.length,
            readingMinutes,
          });
        });
      }

      if (ep.notes && ep.notes.trim().length > 0) {
        list.push({
          kind: 'note',
          key: `note-${ep.episodeId}`,
          episodeId: ep.episodeId,
          episodeNumber: ep.number,
          episodeTitle: ep.title,
          notes: ep.notes.trim(),
        });
      }
    }

    list.push({ kind: 'end', key: `end-${comic.comicId}` });
    return list;
  }, [comic.comicId, episodes, panelsByEpisode]);

  const safeIndex = Math.min(currentIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[safeIndex];

  useEffect(() => {
    const activeEpId = currentPage?.episodeId;
    if (activeEpId) {
      const epIdx = episodes.findIndex((e) => e.episodeId === activeEpId);
      if (epIdx >= 0) {
        void ensureEpisodePanels(episodes[epIdx]);
        if (episodes[epIdx + 1]) void ensureEpisodePanels(episodes[epIdx + 1]);
      }
    } else if (safeIndex === 0 && episodes[0]) {
      void ensureEpisodePanels(episodes[0]);
    }
  }, [safeIndex, currentPage, episodes, ensureEpisodePanels]);

  // Preload next & previous panel images so peeling shows crisp pages with zero delay
  useEffect(() => {
    for (const offset of [-1, 1, 2]) {
      const p = pages[safeIndex + offset];
      if (p?.kind === 'panel') {
        const img = new Image();
        img.src = p.imageUrl;
      }
    }
  }, [safeIndex, pages]);

  // === Wattpad-style Cover Displacement Read Trigger (never counts just landing on cover) ===
  useEffect(() => {
    if (disableReadTracking || comic.status !== 'published') return;
    if (!currentPage) return;
    if (
      currentPage.kind !== 'panel' &&
      currentPage.kind !== 'text' &&
      currentPage.kind !== 'note'
    ) {
      return;
    }
    const epId = currentPage.episodeId;
    if (!epId || countedEpisodeIdsRef.current.has(epId)) return;

    countedEpisodeIdsRef.current.add(epId);
    setLocalReadsDelta((prev) => prev + 1);
    void recordChapterRead({
      comicId: comic.comicId,
      episodeId: epId,
      readerId,
    });
    void recordChapterReadEvent(comic.comicId, epId);
  }, [comic.comicId, comic.status, currentPage, disableReadTracking, readerId]);

  // === Engaged Readers Timer (batched every 30s, signed-in readers only, visible tab, past cover) ===
  const isReadingContent =
    currentPage?.kind === 'panel' ||
    currentPage?.kind === 'text' ||
    currentPage?.kind === 'note';

  useEffect(() => {
    if (disableReadTracking || !readerId || comic.status !== 'published' || !isReadingContent) return;

    const flush = (minSeconds: number) => {
      const accumulated = pendingEngagedSecRef.current;
      if (accumulated >= minSeconds) {
        pendingEngagedSecRef.current = 0;
        void recordEngagedReadProgress({
          comicId: comic.comicId,
          readerId,
          addedSeconds: accumulated,
        });
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pendingEngagedSecRef.current += 1;
      if (pendingEngagedSecRef.current >= 30) {
        flush(30);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      flush(10);
    };
  }, [comic.comicId, comic.status, disableReadTracking, isReadingContent, readerId]);

  // === Restore Saved Reading Position (Netflix/HBO-style automatic resume) ===
  useEffect(() => {
    if (loadingInitial || !pendingResume || pages.length <= 1) return;
    if (comic.isMature && !matureAccepted) return;

    const exactIdx = pages.findIndex((p) => p.key === pendingResume.pageKey);
    if (exactIdx >= 0) {
      setCurrentIndex(exactIdx);
      lastSavedPageKeyRef.current = pages[exactIdx].key;
      setPendingResume(null);
      restoreResolvedRef.current = true;
      if (exactIdx > 0) {
        const pct = Math.max(
          1,
          Math.min(99, Math.round((exactIdx / Math.max(1, pages.length - 1)) * 100)),
        );
        const label =
          pendingResume.episodeNumber > 0
            ? `Cap. ${pendingResume.episodeNumber}`
            : `Pág. ${exactIdx + 1}`;
        setResumeBanner({ label, percent: pct });
        if (resumeBannerTimerRef.current !== null) {
          window.clearTimeout(resumeBannerTimerRef.current);
        }
        resumeBannerTimerRef.current = window.setTimeout(() => {
          setResumeBanner(null);
          resumeBannerTimerRef.current = null;
        }, 4800);
      }
      return;
    }

    // Wait while the target episode's panels finish fetching
    if (pendingResume.episodeId) {
      const targetEp = episodes.find((e) => e.episodeId === pendingResume.episodeId);
      const isLoadingTarget = pages.some(
        (p) => p.kind === 'loading-episode' && p.episodeId === pendingResume.episodeId,
      );
      if (isLoadingTarget && targetEp) {
        void ensureEpisodePanels(targetEp);
        return;
      }

      const epStartIdx = pages.findIndex((p) => p.episodeId === pendingResume.episodeId);
      if (epStartIdx > 0) {
        setCurrentIndex(epStartIdx);
        lastSavedPageKeyRef.current = pages[epStartIdx].key;
        setPendingResume(null);
        restoreResolvedRef.current = true;
        setResumeBanner({
          label: `Cap. ${pendingResume.episodeNumber || 1}`,
          percent: Math.max(
            1,
            Math.min(99, Math.round((epStartIdx / Math.max(1, pages.length - 1)) * 100)),
          ),
        });
        resumeBannerTimerRef.current = window.setTimeout(() => {
          setResumeBanner(null);
          resumeBannerTimerRef.current = null;
        }, 4800);
        return;
      }
    }

    const fallbackIdx = clamp(pendingResume.pageIndex, 0, pages.length - 1);
    if (fallbackIdx > 0) {
      setCurrentIndex(fallbackIdx);
      lastSavedPageKeyRef.current = pages[fallbackIdx].key;
    }
    setPendingResume(null);
    restoreResolvedRef.current = true;
  }, [
    loadingInitial,
    pendingResume,
    pages,
    episodes,
    comic.isMature,
    matureAccepted,
    ensureEpisodePanels,
  ]);

  // === Auto-Save Reading Progress (debounced + flush on hide/unmount, signed-in only) ===
  const flushPendingProgressSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const payload = latestSavePayloadRef.current;
    if (!payload) return;
    latestSavePayloadRef.current = null;
    lastSavedPageKeyRef.current = payload.pageKey;
    void saveReadingProgress(payload).then((saved) => {
      if (saved) onProgressSavedRef.current?.(saved);
    });
  }, []);

  useEffect(() => {
    if (
      disableReadTracking ||
      !readerId ||
      comic.status !== 'published' ||
      loadingInitial ||
      !restoreResolvedRef.current ||
      !currentPage ||
      currentPage.kind === 'loading-episode' ||
      pages.length <= 1
    ) {
      return;
    }

    // Avoid saving cover page right on mount before the reader has moved anywhere
    if (safeIndex === 0 && lastSavedPageKeyRef.current === null) {
      return;
    }
    if (currentPage.key === lastSavedPageKeyRef.current) {
      return;
    }

    const isEndPage = currentPage.kind === 'end' && episodes.length > 0;
    const lastEp = episodes.length > 0 ? episodes[episodes.length - 1] : null;
    const epId =
      currentPage.episodeId ?? (isEndPage ? lastEp?.episodeId ?? '' : '');
    const epObj = epId ? episodes.find((e) => e.episodeId === epId) : null;
    const epNumber =
      currentPage.kind === 'panel' ||
      currentPage.kind === 'text' ||
      currentPage.kind === 'note'
        ? currentPage.episodeNumber
        : epObj?.number ?? 0;
    const epTitle =
      currentPage.kind === 'panel' ||
      currentPage.kind === 'text' ||
      currentPage.kind === 'note'
        ? currentPage.episodeTitle
        : epObj?.title ?? '';

    latestSavePayloadRef.current = {
      readerId,
      comic,
      episodeId: epId,
      episodeNumber: epNumber,
      episodeTitle: epTitle,
      pageKey: currentPage.key,
      pageIndex: safeIndex,
      totalPages: pages.length,
      completed: isEndPage,
    };

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      flushPendingProgressSave();
    }, 1200);
  }, [
    comic,
    currentPage,
    disableReadTracking,
    episodes,
    flushPendingProgressSave,
    loadingInitial,
    pages.length,
    readerId,
    safeIndex,
  ]);

  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingProgressSave();
      }
    };
    window.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('visibilitychange', onVisChange);
      flushPendingProgressSave();
    };
  }, [flushPendingProgressSave]);

  /**
   * Gently settles the active paper sheet from its current curl fraction to `endCurl`
   * using requestAnimationFrame ease-out (proportional duration so releasing at 80% finishes quickly & softly).
   */
  const animateCurlTo = useCallback(
    (curlState: ActiveCurl, endCurl: number, commitIndex: number | null) => {
      cancelAnimation();
      const startCurl = curlState.curl;
      const dist = Math.abs(endCurl - startCurl);
      const duration = Math.max(180, Math.min(620, dist * 580));
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const t = clamp(elapsed / duration, 0, 1);
        const eased = easeOutCubic(t);
        const nextCurlVal = startCurl + (endCurl - startCurl) * eased;

        if (t >= 1) {
          rafRef.current = null;
          if (commitIndex !== null) {
            setCurrentIndex(commitIndex);
          }
          setCurlSync(null);
          return;
        }

        setCurlSync({ ...curlState, curl: nextCurlVal });
        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation, setCurlSync],
  );

  // Triggered by arrow buttons or keyboard arrows — glides with the exact same soft paper curl
  const turnPageWithCurl = useCallback(
    (direction: 'forward' | 'backward') => {
      if (direction === 'forward' && safeIndex === 0 && comic.isMature && !matureAccepted) {
        return;
      }
      const targetIdx = direction === 'forward' ? safeIndex + 1 : safeIndex - 1;
      if (targetIdx < 0 || targetIdx >= pages.length) return;
      dismissSwipeHint();
      setShowShareSheet(false);

      const initial: ActiveCurl =
        direction === 'forward'
          ? {
              direction: 'forward',
              frontIdx: safeIndex,
              underIdx: targetIdx,
              targetIdx,
              curl: 0,
              grabY: 0.72,
            }
          : {
              direction: 'backward',
              frontIdx: targetIdx,
              underIdx: safeIndex,
              targetIdx,
              curl: 1,
              grabY: 0.72,
            };

      setCurlSync(initial);
      animateCurlTo(initial, direction === 'forward' ? 1 : 0, targetIdx);
    },
    [safeIndex, pages.length, comic.isMature, matureAccepted, dismissSwipeHint, setCurlSync, animateCurlTo],
  );

  const resolvedAuthor = useMemo<AuthorProfile>(
    () =>
      authorProfile ?? {
        authorId: comic.authorId,
        displayName: comic.authorName,
        handle: comic.authorHandle,
        bio: '',
        photoUrl: '',
      },
    [authorProfile, comic.authorId, comic.authorName, comic.authorHandle],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showAuthorSheet || showChaptersSheet || showShareSheet) {
        if (e.key === 'Escape') {
          setShowAuthorSheet(false);
          setShowChaptersSheet(false);
          setShowShareSheet(false);
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        turnPageWithCurl('forward');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnPageWithCurl('backward');
      } else if (e.key === 'Escape') {
        setShowHud((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [turnPageWithCurl, showAuthorSheet, showChaptersSheet, showShareSheet]);

  const jumpToEpisode = (episode: ComicEpisode) => {
    if (comic.isMature && !matureAccepted) {
      setShowChaptersSheet(false);
      setShowHud(false);
      return;
    }
    cancelAnimation();
    setCurlSync(null);
    void ensureEpisodePanels(episode);
    const idx = pages.findIndex((p) => p.episodeId === episode.episodeId);
    setShowChaptersSheet(false);
    setShowHud(false);
    if (idx >= 0) {
      setCurrentIndex(idx);
    }
  };

  // === 1:1 Pointer / Touch Gesture Handlers (Mouse & Finger both control the exact paper fold!) ===
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (showAuthorSheet || showChaptersSheet || showShareSheet) return;
    if ((e.target as HTMLElement).closest('[data-reader-control="true"]')) return;
    // Only primary mouse button on desktop
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    cancelAnimation();
    const rect = stageRef.current?.getBoundingClientRect();
    const h = rect?.height || window.innerHeight;
    const grabY = clamp((e.clientY - (rect?.top || 0)) / h, 0.08, 0.92);

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      grabY,
      lockedAxis: 'none',
      direction: null,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe ignore on browsers without capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    // Smooth rolling velocity (px/ms) for natural flick feel
    const instantVx = (e.clientX - d.lastX) / dt;
    d.velocityX = d.velocityX * 0.55 + instantVx * 0.45;
    d.lastX = e.clientX;
    d.lastTime = now;

    if (d.lockedAxis === 'none') {
      if (Math.hypot(dx, dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        d.lockedAxis = 'x';
        if (showSwipeHint) dismissSwipeHint();
      } else {
        d.lockedAxis = 'y';
        return;
      }
    }

    if (d.lockedAxis !== 'x') return;

    const width = Math.max(1, stageSize.w);

    // Choose direction on initial horizontal move (and gracefully prevent going out of book bounds)
    if (!d.direction) {
      if (dx < 0 && safeIndex < pages.length - 1) {
        if (safeIndex === 0 && comic.isMature && !matureAccepted) return;
        d.direction = 'forward';
      } else if (dx > 0 && safeIndex > 0) {
        d.direction = 'backward';
      } else {
        return;
      }
    }

    if (d.direction === 'forward') {
      const targetIdx = safeIndex + 1;
      const progress = clamp(-dx / (width * 0.92), 0, 1);
      setCurlSync({
        direction: 'forward',
        frontIdx: safeIndex,
        underIdx: targetIdx,
        targetIdx,
        curl: progress,
        grabY: d.grabY,
      });
    } else {
      const targetIdx = safeIndex - 1;
      // Moving right un-peels previous page from curl=1 down to curl=0
      const progress = clamp(1 - dx / (width * 0.92), 0, 1);
      setCurlSync({
        direction: 'backward',
        frontIdx: targetIdx,
        underIdx: safeIndex,
        targetIdx,
        curl: progress,
        grabY: d.grabY,
      });
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Safe ignore
    }

    const totalMove = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    const currentCurl = activeCurlRef.current;

    // Single tap -> toggle HUD controls
    if (totalMove < 10 && !currentCurl) {
      if (showSwipeHint) {
        dismissSwipeHint();
        return;
      }
      setShowShareSheet(false);
      setShowHud((prev) => !prev);
      return;
    }

    if (!currentCurl) return;

    // Decide whether to complete the page turn OR softly let the paper fall back flat
    if (currentCurl.direction === 'forward') {
      const shouldCommit = currentCurl.curl > 0.28 || d.velocityX < -0.35;
      if (shouldCommit) {
        animateCurlTo(currentCurl, 1, currentCurl.targetIdx);
      } else {
        animateCurlTo(currentCurl, 0, null);
      }
    } else {
      const shouldCommit = currentCurl.curl < 0.72 || d.velocityX > 0.35;
      if (shouldCommit) {
        animateCurlTo(currentCurl, 0, currentCurl.targetIdx);
      } else {
        animateCurlTo(currentCurl, 1, null);
      }
    }
  };

  const renderPageContent = (page: ReaderPage) => {
    if (page.kind === 'cover') {
      return (
        <div className="relative isolate w-full h-full flex flex-col items-center justify-center bg-[#090B14] overflow-hidden select-none">
          {comic.coverUrl && (
            <img
              src={comic.coverUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35 pointer-events-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#090B14] via-[#090B14]/45 to-[#090B14]/65" />

          <div className="relative z-10 flex flex-col items-center justify-center w-full h-full px-6 py-10 max-w-md mx-auto">
            <div className="w-[68%] max-w-[260px] aspect-[9/16] rounded-xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)] ring-1 ring-[#F4C96B]/30 mb-6 bg-[#111526]">
              <CoverArtwork
                src={comic.coverUrl}
                alt={`Portada de ${comic.title}`}
                title={comic.title}
                author={comic.authorName}
                genre={comic.genre}
              />
            </div>

            <p className="text-[11px] uppercase tracking-[0.18em] text-[#F4C96B] font-medium mb-1.5 text-center inline-flex items-center gap-2">
              <span>
                {comic.genre} · {comic.format === 'text' ? 'Solo texto' : 'ComicArt'}
              </span>
              {comic.isMature && (
                <span className="inline-flex items-center gap-0.5 text-[#FF7B85] font-bold">
                  <ShieldAlert className="w-3 h-3" />
                  +18
                </span>
              )}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F9F4E8] text-center text-balance leading-tight drop-shadow mb-1.5">
              {comic.title}
            </h1>
            <p className="text-sm text-[#D4DAEE] text-center mb-1.5">
              Por <span className="font-semibold text-[#F9F4E8]">{comic.authorName}</span>
            </p>
            <p className="text-[11px] text-[#F4C96B]/90 inline-flex items-center gap-1.5 mb-2.5 tabular-nums">
              <Eye className="w-3.5 h-3.5" />
              <span>{formatCompactCount((comic.readsCount ?? 0) + localReadsDelta)} lecturas</span>
              <span className="text-[#8C94B0]">·</span>
              <span className="text-[#D4DAEE]">
                {comic.episodeCount} {comic.episodeCount === 1 ? 'capítulo' : 'capítulos'}
              </span>
            </p>
            <p className="text-xs text-[#C9CFE6] text-center line-clamp-3 max-w-xs leading-relaxed">
              {comic.synopsis}
            </p>

            {comic.tags && comic.tags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap justify-center gap-x-2 gap-y-0.5 max-w-xs">
                {comic.tags.slice(0, 4).map((tag) => (
                  <span key={tag} className="text-[11px] text-[#9EA7C4]">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {comic.isMature && !matureAccepted ? (
              <div
                data-reader-control="true"
                className="mt-5 w-full max-w-xs p-3.5 rounded-xl bg-[#191F36]/90 border border-[#DC323C]/50 text-center flex flex-col gap-2.5"
              >
                <p className="text-[11px] text-[#FFB3B9] leading-relaxed">
                  Esta obra está marcada como contenido para adultos (+18). Confirma que eres mayor
                  de 18 años para empezar a leer.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMatureAccepted(true);
                    if (!showSwipeHint && !pendingResume && pages.length > 1) {
                      window.setTimeout(() => setCurrentIndex(1), 80);
                    }
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-xs font-bold text-white cursor-pointer"
                >
                  Soy mayor de 18 · Entrar a leer
                </button>
              </div>
            ) : (
              <p className="mt-6 text-[11px] tracking-[0.14em] uppercase text-[#F4C96B]/85 animate-pulse">
                {loadingInitial
                  ? 'Abriendo libro...'
                  : episodes.length > 0
                    ? '← Desliza para empezar'
                    : 'Próximamente capítulo 1'}
              </p>
            )}
          </div>
        </div>
      );
    }

    if (page.kind === 'loading-episode') {
      return (
        <div className="relative isolate w-full h-full flex flex-col items-center justify-center bg-[#0D1020] px-6 text-center select-none">
          <BookOpen className="w-8 h-8 text-[#F4C96B] mb-3 animate-pulse" />
          <p className="font-display text-lg font-bold text-[#F9F4E8]">
            Capítulo {page.episodeNumber}
          </p>
          <p className="text-sm text-[#B0B7CF] mt-1">Cargando páginas de {page.episodeTitle}...</p>
        </div>
      );
    }

    if (page.kind === 'panel') {
      return (
        <div className="relative isolate w-full h-full flex items-center justify-center bg-[#07080F] select-none overflow-hidden">
          <img
            src={page.imageUrl}
            alt={`${comic.title} cap. ${page.episodeNumber}, panel ${page.panelNumber}`}
            referrerPolicy="no-referrer"
            draggable={false}
            decoding="async"
            fetchPriority="high"
            className="w-full h-full object-contain pointer-events-none"
          />

          {page.caption && (
            <div
              className={`absolute inset-x-0 bottom-0 px-5 pt-10 pb-8 bg-gradient-to-t from-black/88 via-black/55 to-transparent text-center transition-opacity duration-200 ${
                showHud ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <p className="text-sm text-[#F9F4E8] leading-relaxed max-w-md mx-auto drop-shadow">
                {page.caption}
              </p>
            </div>
          )}

          {!showHud && (
            <span className="absolute bottom-2.5 right-3 text-[10px] font-medium text-[#D4DAEE]/55 tabular-nums pointer-events-none">
              {page.panelNumber}/{page.panelTotal}
            </span>
          )}
        </div>
      );
    }

    if (page.kind === 'text') {
      return (
        <div className="relative isolate w-full h-full bg-[radial-gradient(ellipse_at_top,#1B2138_0%,#111526_65%,#0C0F1C_100%)] flex flex-col justify-between px-6 sm:px-10 py-8 sm:py-10 select-none overflow-hidden">
          <div
            className="pointer-events-none absolute inset-3 sm:inset-5 rounded-xl border border-[#F4C96B]/14"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-lg w-full mx-auto flex-1 flex flex-col justify-center overflow-hidden py-2">
            {page.isFirstPageOfEpisode && (
              <header className="mb-6 pb-4 border-b border-[#F4C96B]/18 text-center">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#F4C96B] mb-1.5 tabular-nums">
                  Capítulo {page.episodeNumber} · {page.readingMinutes} min
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] text-balance leading-snug">
                  {page.episodeTitle}
                </h2>
              </header>
            )}
            <RichTextRenderer text={page.content} alignment={page.alignment} />
          </div>

          <footer className="relative z-10 max-w-lg w-full mx-auto pt-4 flex items-center justify-between text-[11px] text-[#B0B7CF]/70 tabular-nums">
            <span className="truncate pr-3">
              Cap. {page.episodeNumber} · {page.episodeTitle}
            </span>
            <span className="shrink-0">
              {page.chapterPageNumber}/{page.chapterPageTotal}
            </span>
          </footer>
        </div>
      );
    }

    if (page.kind === 'note') {
      return (
        <div className="relative isolate w-full h-full bg-[radial-gradient(ellipse_at_top,#1B2138_0%,#111526_70%,#0C0F1C_100%)] flex flex-col items-center justify-center px-7 text-center select-none">
          <div className="max-w-md flex flex-col items-center gap-4">
            <span className="text-sm text-[#F4C96B]" aria-hidden="true">
              ✦
            </span>
            <p className="text-xs uppercase tracking-[0.18em] text-[#F4C96B]">Nota del autor</p>
            <h2 className="font-display text-xl font-bold text-[#F9F4E8]">
              Cap. {page.episodeNumber} · {page.episodeTitle}
            </h2>
            <p className="text-base text-[#E6E2D6] leading-relaxed whitespace-pre-wrap">
              {page.notes}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="relative isolate w-full h-full bg-[radial-gradient(ellipse_at_center,#171D33_0%,#090B14_80%)] flex flex-col items-center justify-center px-6 text-center select-none">
        <div className="max-w-sm w-full flex flex-col items-center gap-4">
          <span className="text-lg text-[#F4C96B]" aria-hidden="true">
            ✦
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] text-balance">
            {episodes.length === 0 ? 'Los capítulos vienen en camino' : 'Has llegado al final'}
          </h2>
          <p className="text-sm text-[#C9CFE6] leading-relaxed">
            {episodes.length === 0
              ? `Guarda "${comic.title}" en favoritos para no perderte su estreno.`
              : `Gracias por leer "${comic.title}" de ${comic.authorName}.`}
          </p>

          <div data-reader-control="true" className="w-full flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(comic)}
              className={`w-full min-h-[50px] px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-[#DC323C] text-white'
                  : 'bg-[#191F36] hover:bg-[#222A46] text-[#F9F4E8]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'En tus favoritos' : 'Añadir a favoritos'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFollowAuthor(resolvedAuthor)}
              className={`w-full min-h-[48px] px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isFollowingAuthor
                  ? 'bg-[#F4C96B] text-[#090B14] hover:bg-[#F7D78A]'
                  : 'bg-[#111526] border border-[#F4C96B]/30 text-[#F4C96B] hover:bg-[#191F36]'
              }`}
            >
              {isFollowingAuthor ? (
                <UserCheck className="w-4 h-4 shrink-0" />
              ) : (
                <UserPlus className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isFollowingAuthor
                  ? `Siguiendo a ${comic.authorName}`
                  : `Seguir a ${comic.authorName}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowSupportModal(true)}
              className="w-full min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-[#F4C96B]/22 to-[#DC323C]/22 border border-[#F4C96B]/50 hover:border-[#F4C96B] text-sm font-bold text-[#F4C96B] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Coins className="w-4 h-4 shrink-0" />
              <span>Apoya al autor · $1.99</span>
            </button>

            <button
              type="button"
              onClick={onGoHome}
              className="w-full min-h-[48px] px-5 rounded-xl bg-transparent hover:bg-white/5 text-sm font-medium text-[#D4DAEE] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Volver al inicio</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  // === Real-Time Diagonal Paper Curl Polygon & Shadow Geometry ===
  const curlGeometry = useMemo(() => {
    if (!activeCurl) return null;
    const { w: W, h: H } = stageSize;
    const p = activeCurl.curl; // 0 = flat, 1 = fully turned off left
    const tilt = (activeCurl.grabY - 0.5) * 2; // -1 (top) .. +1 (bottom)

    // Natural diagonal paper bend proportional to sin(p * PI) so edges settle flat at 0 and 1
    const sinP = Math.sin(p * Math.PI);
    const maxSlant = Math.min(W * 0.24, 96);
    const slant = tilt * sinP * maxSlant;

    // Fold crease crossing top edge (xTop, 0) and bottom edge (xBot, H)
    const centerX = W * (1 - p);
    const xTop = centerX + slant;
    const xBot = centerX - slant;

    // Remaining flat front page polygon (left of fold line)
    const frontClip = `polygon(0px 0px, ${xTop.toFixed(1)}px 0px, ${xBot.toFixed(1)}px ${H}px, 0px ${H}px)`;

    // White paper reverse flap peeled over to the LEFT of the fold line!
    // Mirrors the distance from the right edge (with 0.88 foreshortening for natural paper arc curve)
    const topPeelSpan = Math.max(0, W - xTop) * 0.88;
    const botPeelSpan = Math.max(0, W - xBot) * 0.88;
    const xBackTop = xTop - Math.min(topPeelSpan, W * 0.62);
    const xBackBot = xBot - Math.min(botPeelSpan, W * 0.62);

    const backClip = `polygon(${xBackTop.toFixed(1)}px 0px, ${xTop.toFixed(1)}px 0px, ${xBot.toFixed(1)}px ${H}px, ${xBackBot.toFixed(1)}px ${H}px)`;

    // Gradient angle perpendicular to the fold crease so lighting tracks the exact paper bend
    const creaseAngleRad = Math.atan2(xBot - xTop, H);
    const normalDeg = (creaseAngleRad * 180) / Math.PI + 90;

    // Dynamic shadow cast onto the underlying revealed page (right of fold crease)
    const shadowBand = Math.max(24, Math.min(110, sinP * 115));
    const shadowClip = `polygon(${xTop.toFixed(1)}px 0px, ${(xTop + shadowBand).toFixed(1)}px 0px, ${(xBot + shadowBand).toFixed(1)}px ${H}px, ${xBot.toFixed(1)}px ${H}px)`;

    // Soft cast shadow falling from the curled white flap onto the flat left page
    const flapShadowBand = Math.max(12, Math.min(54, sinP * 56));
    const flapShadowClip = `polygon(${(xBackTop - flapShadowBand).toFixed(1)}px 0px, ${xBackTop.toFixed(1)}px 0px, ${xBackBot.toFixed(1)}px ${H}px, ${(xBackBot - flapShadowBand).toFixed(1)}px ${H}px)`;

    // Crease line geometry so lighting & shadows track the exact diagonal fold angle
    const skewDeg = (-Math.atan2(xBot - xTop, H) * 180) / Math.PI;
    const foldCenterX = (xTop + xBot) / 2;
    const backCenterX = (xBackTop + xBackBot) / 2;
    const flapWidth = Math.max(8, foldCenterX - backCenterX);
    const foldLineWidth = Math.max(16, Math.min(68, sinP * 72));
    const flapMidX = (foldCenterX + backCenterX) / 2;

    return {
      frontClip,
      backClip,
      shadowClip,
      flapShadowClip,
      normalDeg,
      sinP,
      skewDeg,
      foldCenterX,
      backCenterX,
      flapWidth,
      foldLineWidth,
      flapMidX,
      xTop,
      xBot,
      H,
    };
  }, [activeCurl, stageSize]);

  const frontPage = activeCurl ? pages[activeCurl.frontIdx] : currentPage;
  const underPage = activeCurl ? pages[activeCurl.underIdx] : null;

  return (
    <div className="fixed inset-0 z-40 h-[100dvh] w-full max-w-[100vw] bg-[#06070D] text-[#F9F4E8] overflow-hidden overflow-x-clip overscroll-none select-none">
      {/* === Interactive 1:1 Finger/Mouse Paper-Curl Stage === */}
      <div
        ref={stageRef}
        className="relative isolate z-0 w-full h-full overflow-hidden touch-pan-y cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        {/* 1. Underlying page revealed smoothly as the top sheet peels away */}
        {underPage && (
          <div
            className="absolute inset-0 z-0 isolate w-full h-full overflow-hidden bg-[#090B14]"
            style={{
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            {renderPageContent(underPage)}
          </div>
        )}

        {/* 2. Dynamic cast shadow thrown by the lifted paper sheet onto the page beneath */}
        {curlGeometry && curlGeometry.sinP > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              clipPath: curlGeometry.shadowClip,
              WebkitClipPath: curlGeometry.shadowClip,
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              background: `linear-gradient(${curlGeometry.normalDeg.toFixed(1)}deg, rgba(0,0,0,${(0.56 * curlGeometry.sinP).toFixed(3)}) 0%, rgba(0,0,0,${(0.18 * curlGeometry.sinP).toFixed(3)}) 48%, rgba(0,0,0,0) 100%)`,
            }}
          />
        )}

        {/* 3. Flat left portion of the front page (clipped right along the diagonal fold line!) */}
        {frontPage && (
          <div
            className="absolute inset-0 z-20 isolate w-full h-full overflow-hidden bg-[#090B14]"
            style={{
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              ...(curlGeometry
                ? {
                    clipPath: curlGeometry.frontClip,
                    WebkitClipPath: curlGeometry.frontClip,
                    willChange: 'clip-path',
                  }
                : {}),
            }}
          >
            {renderPageContent(frontPage)}

            {/* Gentle darkening crease approaching the fold on the flat side */}
            {curlGeometry && curlGeometry.sinP > 0.02 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 z-20"
                style={{
                  left: `${curlGeometry.foldCenterX - curlGeometry.foldLineWidth * 1.4}px`,
                  width: `${curlGeometry.foldLineWidth * 1.5}px`,
                  background: `linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,${(0.28 * curlGeometry.sinP).toFixed(3)}) 100%)`,
                  transform: `skewX(${curlGeometry.skewDeg}deg)`,
                }}
              />
            )}
          </div>
        )}

        {/* 4. Soft drop shadow cast by the curled white reverse flap back onto the flat left page */}
        {curlGeometry && curlGeometry.sinP > 0.02 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30"
            style={{
              clipPath: curlGeometry.flapShadowClip,
              WebkitClipPath: curlGeometry.flapShadowClip,
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              background: `linear-gradient(${curlGeometry.normalDeg.toFixed(1)}deg, rgba(0,0,0,0) 0%, rgba(0,0,0,${(0.36 * curlGeometry.sinP).toFixed(3)}) 100%)`,
            }}
          />
        )}

        {/* 5. Peeling matte WHITE PAPER reverse flap curving across the diagonal crease */}
        {curlGeometry && curlGeometry.sinP > 0.005 && (
          <div
            aria-hidden="true"
            className="paper-curl-back-surface pointer-events-none absolute inset-0 z-40 isolate overflow-hidden"
            style={{
              clipPath: curlGeometry.backClip,
              WebkitClipPath: curlGeometry.backClip,
              transform: 'translateZ(0)',
              WebkitTransform: 'translateZ(0)',
              willChange: 'clip-path',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            {/* Cylindrical paper curve lighting aligned 1:1 with the diagonal fold flap */}
            <div
              className="absolute inset-y-0"
              style={{
                left: `${curlGeometry.backCenterX}px`,
                width: `${curlGeometry.flapWidth + 2}px`,
                transform: `skewX(${curlGeometry.skewDeg}deg)`,
                background:
                  'linear-gradient(90deg, #DCD6CA 0%, #FFFFFF 14%, #F6F2E9 52%, #C4BCAC 84%, #8E8371 100%)',
                boxShadow: 'inset 2px 0 3px rgba(255,255,255,0.9)',
              }}
            />

            {/* Subtle soft white-paper watermark centered inside the reverse flap */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{
                opacity: clamp(curlGeometry.sinP * 0.28, 0, 0.24),
              }}
            >
              <span
                className="font-display text-xs tracking-[0.28em] uppercase text-[#7B7261]"
                style={{
                  transform: `translateX(${curlGeometry.flapMidX - stageSize.w / 2}px) scaleX(-1)`,
                }}
              >
                VersoBorn
              </span>
            </div>
          </div>
        )}
      </div>

      {/* === Right-to-Left Finger Swipe Hint (always shown once on cover/info after load) === */}
      {showSwipeHint && !loadingInitial && matureAccepted && (
        <SwipeHintOverlay onDismiss={dismissSwipeHint} />
      )}

      {/* === Automatic Resume Pill Banner (Netflix/HBO-style) === */}
      {resumeBanner && !showSwipeHint && (
        <div
          data-reader-control="true"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[55] max-w-[92vw] px-4 py-2.5 rounded-2xl bg-[#111526]/95 border border-[#F4C96B]/40 shadow-2xl backdrop-blur-md flex items-center gap-3 animate-fade-in"
          role="status"
          aria-live="polite"
        >
          <span className="text-xs text-[#F9F4E8] truncate">
            Retomando en <strong className="text-[#F4C96B]">{resumeBanner.label}</strong> ({resumeBanner.percent}%)
          </span>
          <button
            type="button"
            onClick={() => {
              dismissResumeBanner();
              cancelAnimation();
              setCurlSync(null);
              setCurrentIndex(0);
            }}
            className="text-[11px] font-bold text-[#F4C96B] hover:text-[#FFE5A6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ir al inicio
          </button>
          <button
            type="button"
            onClick={dismissResumeBanner}
            aria-label="Cerrar aviso"
            className="text-[#9EA7C4] hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* === Single-Tap Floating HUD Controls (strictly contained, zero horizontal overflow) === */}
      <div
        data-reader-control="true"
        className={`pointer-events-none fixed inset-0 z-50 w-full max-w-[100vw] overflow-hidden flex flex-col justify-between transition-opacity duration-200 ${
          showHud ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!showHud}
      >
        <header
          className={`pt-safe px-3 sm:px-5 pb-4 bg-gradient-to-b from-black/88 via-black/55 to-transparent flex items-center justify-between gap-2 min-w-0 ${
            showHud ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver al catálogo"
              className="min-h-[42px] px-2.5 rounded-xl bg-black/55 backdrop-blur-md text-xs sm:text-sm font-medium text-[#F9F4E8] hover:bg-black/80 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Atrás</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              aria-label="Volver al inicio"
              className="min-h-[42px] px-2.5 rounded-xl bg-black/55 backdrop-blur-md text-xs sm:text-sm font-medium text-[#F9F4E8] hover:bg-black/80 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Inicio</span>
            </button>
          </div>

          <div className="min-w-0 flex-1 text-center px-1">
            <p className="font-display text-xs sm:text-sm font-bold text-[#F9F4E8] truncate">
              {comic.title}
            </p>
            <p className="text-[11px] text-[#F4C96B] tabular-nums">
              Pág. {safeIndex + 1} / {pages.length}
            </p>
          </div>

          <div className="w-10 sm:w-20 shrink-0" aria-hidden="true" />
        </header>

        <aside
          className={`self-end mr-2.5 sm:mr-5 my-auto flex flex-col items-center gap-3.5 transition-transform duration-200 ${
            showHud ? 'pointer-events-auto scale-100' : 'pointer-events-none scale-95'
          }`}
        >
          <button
            type="button"
            onClick={() => onToggleFavorite(comic)}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-colors shadow-lg ${
                isFavorite
                  ? 'bg-[#DC323C] text-white'
                  : 'bg-black/60 text-[#F9F4E8] group-hover:bg-black/85'
              }`}
            >
              <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
              {isFavorite ? 'Favorito' : 'Guardar'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowShareSheet(false);
              setShowChaptersSheet(false);
              setShowAuthorSheet(true);
            }}
            aria-label={`Ver perfil y seguir a ${comic.authorName}`}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-colors shadow-lg ${
                isFollowingAuthor
                  ? 'bg-[#F4C96B] text-[#090B14]'
                  : 'bg-black/60 text-[#F4C96B] group-hover:bg-black/85'
              }`}
            >
              {isFollowingAuthor ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <UserPlus className="w-5 h-5" />
              )}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
              {isFollowingAuthor ? 'Siguiendo' : 'Autor'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowShareSheet(false);
              setShowChaptersSheet(false);
              setShowAuthorSheet(false);
              setShowSupportModal(true);
            }}
            aria-label={`Apoya al autor ${comic.authorName}`}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#F4C96B]/90 to-[#DC323C]/90 text-[#090B14] group-hover:brightness-110 flex items-center justify-center shadow-lg transition-all">
              <Coins className="w-5 h-5" />
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-[#F4C96B] drop-shadow">
              Apoyar
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowShareSheet((prev) => !prev)}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 backdrop-blur-md text-[#F9F4E8] group-hover:bg-black/85 flex items-center justify-center shadow-lg">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
              Compartir
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowChaptersSheet(true)}
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 backdrop-blur-md text-[#F9F4E8] group-hover:bg-black/85 flex items-center justify-center shadow-lg">
              <List className="w-5 h-5" />
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
              Capítulos
            </span>
          </button>
        </aside>

        <footer
          className={`pb-safe px-3.5 sm:px-6 pt-8 bg-gradient-to-t from-black/92 via-black/62 to-transparent flex flex-col gap-3 min-w-0 ${
            showHud ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4C96B] truncate">
                @{comic.authorHandle} · {comic.authorName}
              </p>
              <p className="text-xs text-[#D4DAEE] truncate">
                {currentPage?.kind === 'panel' ||
                currentPage?.kind === 'text' ||
                currentPage?.kind === 'note'
                  ? `Capítulo ${currentPage.episodeNumber}: ${currentPage.episodeTitle}`
                  : currentPage?.kind === 'cover'
                    ? 'Portada'
                    : 'Final de lectura'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => turnPageWithCurl('backward')}
                disabled={safeIndex === 0}
                aria-label="Página anterior"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => turnPageWithCurl('forward')}
                disabled={safeIndex >= pages.length - 1}
                aria-label="Página siguiente"
                className="w-10 h-10 rounded-full bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {pages.length > 1 && (
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[#D4DAEE] tabular-nums w-7 text-right">
                {safeIndex + 1}
              </span>
              <input
                type="range"
                min={0}
                max={pages.length - 1}
                value={safeIndex}
                onChange={(e) => {
                  cancelAnimation();
                  setCurlSync(null);
                  setCurrentIndex(Number(e.target.value));
                }}
                aria-label="Ir a página"
                className="flex-1 accent-[#F4C96B] h-1.5 bg-white/20 rounded-lg cursor-pointer"
              />
              <span className="text-[11px] text-[#D4DAEE] tabular-nums w-7">{pages.length}</span>
            </div>
          )}
        </footer>
      </div>

      {/* === Share Sheet Overlay === */}
      {showShareSheet && (
        <div
          data-reader-control="true"
          className="fixed inset-x-0 bottom-24 z-[60] px-4 flex justify-center"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#111526]/95 backdrop-blur-md border border-[#F4C96B]/25 p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-[#F9F4E8]">Compartir obra</p>
              <button
                type="button"
                onClick={() => setShowShareSheet(false)}
                aria-label="Cerrar compartir"
                className="w-8 h-8 rounded-lg text-[#B0B7CF] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <SocialShareBar
              title={comic.title}
              text={`Estoy leyendo "${comic.title}" de ${comic.authorName} en VersoBorn`}
            />
          </div>
        </div>
      )}

      {/* === Chapters & Author Info Bottom Sheet === */}
      {showChaptersSheet && (
        <div
          data-reader-control="true"
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowChaptersSheet(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[82dvh] rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/22 p-5 pb-safe flex flex-col gap-4 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#F9F4E8] truncate">
                  {comic.title}
                </h2>
                <p className="text-xs text-[#B0B7CF]">
                  Por {comic.authorName} · @{comic.authorHandle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowChaptersSheet(false)}
                aria-label="Cerrar capítulos"
                className="min-h-[38px] min-w-[38px] rounded-lg text-[#B0B7CF] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#C9CFE6] leading-relaxed">{comic.synopsis}</p>

            <div className="border-t border-[#F4C96B]/18 pt-3 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  cancelAnimation();
                  setCurlSync(null);
                  setShowChaptersSheet(false);
                  setShowHud(false);
                  setCurrentIndex(0);
                }}
                className={`w-full min-h-[46px] px-3 rounded-xl text-left text-sm font-medium flex items-center justify-between cursor-pointer ${
                  safeIndex === 0
                    ? 'bg-[#DC323C]/18 text-[#F9F4E8]'
                    : 'hover:bg-white/5 text-[#D4DAEE]'
                }`}
              >
                <span>Portada</span>
                <ChevronRight className="w-4 h-4 opacity-60" />
              </button>

              {episodes.map((ep) => {
                const isActive = currentPage?.episodeId === ep.episodeId;
                return (
                  <button
                    key={ep.episodeId}
                    type="button"
                    onClick={() => jumpToEpisode(ep)}
                    className={`w-full min-h-[52px] px-3 rounded-xl text-left flex items-center justify-between gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-[#DC323C]/18 text-[#F9F4E8]'
                        : 'hover:bg-white/5 text-[#D4DAEE]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        <span className="text-[#F4C96B] tabular-nums mr-2">#{ep.number}</span>
                        {ep.title}
                      </p>
                      <p className="text-[11px] text-[#B0B7CF] tabular-nums">
                        {(ep.panelCount ?? 0) > 0
                          ? `${ep.panelCount} paneles 9:16`
                          : ep.pageUrls.length > 0
                            ? `${ep.pageUrls.length} páginas`
                            : ep.body
                              ? 'Capítulo de texto'
                              : 'Lectura'}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === Author Profile & Follow Sheet === */}
      {showAuthorSheet && (
        <AuthorProfileSheet
          author={resolvedAuthor}
          currentComicId={comic.comicId}
          isFollowing={isFollowingAuthor}
          onToggleFollow={onToggleFollowAuthor}
          onSupportAuthor={() => setShowSupportModal(true)}
          onSelectComic={onSelectComic}
          onClose={() => setShowAuthorSheet(false)}
        />
      )}

      {/* === Apoya al autor ($1.99 locked Wompi modal) === */}
      {showSupportModal && (
        <SupportAuthorModal
          comic={comic}
          donorId={readerId}
          donorName={readerName}
          onClose={() => setShowSupportModal(false)}
        />
      )}
    </div>
  );
}
