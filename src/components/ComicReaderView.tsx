import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Home,
  List,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  fetchAuthorProfile,
  fetchComicEpisodes,
  fetchEpisodePanels,
} from '../services/comicService';
import { paginateStoryText } from '../utils/textPagination';
import type { AuthorProfile, ComicEpisode, ComicPanel, ComicWork } from '../types';
import { CoverArtwork } from './CoverArtwork';
import { RichTextRenderer } from './RichTextRenderer';
import { SocialShareBar } from './SocialShareBar';
import { SwipeHintOverlay } from './SwipeHintOverlay';

interface ComicReaderViewProps {
  comic: ComicWork;
  onBack: () => void;
  onGoHome: () => void;
  isFavorite: boolean;
  onToggleFavorite: (comic: ComicWork) => void;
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

interface FlipState {
  direction: 'forward' | 'backward';
  fromIndex: number;
  toIndex: number;
}

const SWIPE_HINT_STORAGE_KEY = 'vb_reader_swipe_hint_seen_v1';
const FLIP_DURATION_MS = 620;

export function ComicReaderView({
  comic,
  onBack,
  onGoHome,
  isFavorite,
  onToggleFavorite,
}: ComicReaderViewProps) {
  const [episodes, setEpisodes] = useState<ComicEpisode[]>([]);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfile | null>(null);
  const [panelsByEpisode, setPanelsByEpisode] = useState<Record<string, ComicPanel[]>>({});
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [flip, setFlip] = useState<FlipState | null>(null);
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Single-tap floating HUD controls
  const [showHud, setShowHud] = useState(false);
  const [showChaptersSheet, setShowChaptersSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);

  // TikTok-style right-to-left finger swipe hint
  const [showSwipeHint, setShowSwipeHint] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SWIPE_HINT_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const fetchingEpisodeIdsRef = useRef<Set<string>>(new Set());

  const dismissSwipeHint = useCallback(() => {
    setShowSwipeHint(false);
    try {
      sessionStorage.setItem(SWIPE_HINT_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Auto-dismiss hint gently after 6 seconds if user hasn't interacted yet
  useEffect(() => {
    if (!showSwipeHint) return;
    const t = window.setTimeout(() => {
      dismissSwipeHint();
    }, 6000);
    return () => window.clearTimeout(t);
  }, [showSwipeHint, dismissSwipeHint]);

  // Reset book state whenever the selected work changes
  useEffect(() => {
    let active = true;
    setCurrentIndex(0);
    setFlip(null);
    setShowHud(false);
    setShowChaptersSheet(false);
    setShowShareSheet(false);
    setPanelsByEpisode({});
    fetchingEpisodeIdsRef.current.clear();

    const loadBook = async () => {
      setLoadingInitial(true);
      try {
        const [eps, author] = await Promise.all([
          fetchComicEpisodes(comic.comicId),
          fetchAuthorProfile(comic.authorId),
        ]);
        if (!active) return;
        setEpisodes(eps);
        setAuthorProfile(author);

        // Immediately load the first episode's panels so turning from Cover -> Page 1 is instant
        const firstEp = eps[0];
        if (firstEp && (firstEp.panelCount ?? 0) > 0) {
          fetchingEpisodeIdsRef.current.add(firstEp.episodeId);
          const fetchedPanels = await fetchEpisodePanels(comic.comicId, firstEp.episodeId).catch(
            () => [],
          );
          if (active) {
            setPanelsByEpisode((prev) => ({
              ...prev,
              [firstEp.episodeId]: fetchedPanels,
            }));
          }
        }
      } catch {
        // Keep cover readable even if network hiccups
      } finally {
        if (active) setLoadingInitial(false);
      }
    };

    void loadBook();
    return () => {
      active = false;
    };
  }, [comic.comicId, comic.authorId]);

  // Ensure panels are loaded for any episode we approach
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

  // Flatten cover + all episodes (panels or paginated prose) + notes + end page into a real book sequence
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

  // Keep index valid if panels resolve and expand the page count
  const safeIndex = Math.min(currentIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[safeIndex];

  // Prefetch panels for current & next episode as reader flips through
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

  // Preload upcoming panel images in memory for buttery paper flips
  useEffect(() => {
    for (let offset = 1; offset <= 2; offset += 1) {
      const next = pages[safeIndex + offset];
      if (next?.kind === 'panel') {
        const img = new Image();
        img.src = next.imageUrl;
      }
    }
  }, [safeIndex, pages]);

  // Cleanup animation timer on unmount
  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  const turnToPage = useCallback(
    (targetIndex: number) => {
      if (flip) return;
      const clamped = Math.max(0, Math.min(pages.length - 1, targetIndex));
      if (clamped === safeIndex) return;

      dismissSwipeHint();
      setShowShareSheet(false);

      const direction: 'forward' | 'backward' = clamped > safeIndex ? 'forward' : 'backward';
      setFlip({ direction, fromIndex: safeIndex, toIndex: clamped });
      setDragDeltaX(0);
      setIsDragging(false);

      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
      flipTimerRef.current = window.setTimeout(() => {
        setCurrentIndex(clamped);
        setFlip(null);
        flipTimerRef.current = null;
      }, FLIP_DURATION_MS);
    },
    [flip, pages.length, safeIndex, dismissSwipeHint],
  );

  // Keyboard navigation for desktop readers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showChaptersSheet || showShareSheet) {
        if (e.key === 'Escape') {
          setShowChaptersSheet(false);
          setShowShareSheet(false);
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        turnToPage(safeIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnToPage(safeIndex - 1);
      } else if (e.key === 'Escape') {
        setShowHud((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [safeIndex, turnToPage, showChaptersSheet, showShareSheet]);

  const jumpToEpisode = (episode: ComicEpisode) => {
    void ensureEpisodePanels(episode);
    const idx = pages.findIndex((p) => p.episodeId === episode.episodeId);
    setShowChaptersSheet(false);
    setShowHud(false);
    if (idx >= 0) {
      setCurrentIndex(idx);
      setFlip(null);
    }
  };

  // Interactive pointer / touch swipe handling + single-tap HUD toggle
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (flip || showChaptersSheet || showShareSheet) return;
    if ((e.target as HTMLElement).closest('[data-reader-control="true"]')) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current || flip) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
      if (showSwipeHint) dismissSwipeHint();
      // Gentle real-time paper curl feedback while dragging
      const bounded = Math.max(-180, Math.min(180, dx));
      setDragDeltaX(bounded);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setIsDragging(false);

    if (!start || flip) {
      setDragDeltaX(0);
      return;
    }

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const moved = Math.hypot(dx, dy);

    // Horizontal swipe -> realistic paper page turn
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        // Right to left -> Next page
        turnToPage(safeIndex + 1);
      } else {
        // Left to right -> Previous page
        turnToPage(safeIndex - 1);
      }
      return;
    }

    setDragDeltaX(0);

    // Single tap -> toggle floating buttons (favoritos, seguir, volver al inicio, capítulos)
    if (moved < 12) {
      if (showSwipeHint) {
        dismissSwipeHint();
        return;
      }
      setShowShareSheet(false);
      setShowHud((prev) => !prev);
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
    setIsDragging(false);
    setDragDeltaX(0);
  };

  const renderPageContent = (page: ReaderPage) => {
    if (page.kind === 'cover') {
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#090B14] overflow-hidden select-none">
          {/* Atmospheric blurred backdrop */}
          {comic.coverUrl && (
            <img
              src={comic.coverUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#090B14] via-[#090B14]/45 to-[#090B14]/65" />

          {/* Crisp centered 9:16 cover art */}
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

            <p className="text-[11px] uppercase tracking-[0.18em] text-[#F4C96B] font-medium mb-1.5 text-center">
              {comic.genre} · {comic.format === 'text' ? 'Solo texto' : 'ComicArt'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F9F4E8] text-center text-balance leading-tight drop-shadow mb-1.5">
              {comic.title}
            </h1>
            <p className="text-sm text-[#D4DAEE] text-center mb-3">
              Por <span className="font-semibold text-[#F9F4E8]">{comic.authorName}</span>
            </p>
            <p className="text-xs text-[#C9CFE6] text-center line-clamp-3 max-w-xs leading-relaxed">
              {comic.synopsis}
            </p>

            <p className="mt-6 text-[11px] tracking-[0.14em] uppercase text-[#F4C96B]/85 animate-pulse">
              {loadingInitial
                ? 'Abriendo libro...'
                : episodes.length > 0
                  ? '← Desliza para empezar'
                  : 'Próximamente capítulo 1'}
            </p>
          </div>
        </div>
      );
    }

    if (page.kind === 'loading-episode') {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#0D1020] px-6 text-center select-none">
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
        <div className="relative w-full h-full flex items-center justify-center bg-[#07080F] select-none overflow-hidden">
          <img
            src={page.imageUrl}
            alt={`${comic.title} cap. ${page.episodeNumber}, panel ${page.panelNumber}`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />

          {/* Subtle bottom caption if the author wrote one for this panel */}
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

          {/* Minimal unobtrusive page corner folio */}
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
        <div className="relative w-full h-full bg-[radial-gradient(ellipse_at_top,#1B2138_0%,#111526_65%,#0C0F1C_100%)] flex flex-col justify-between px-6 sm:px-10 py-8 sm:py-10 select-none overflow-hidden">
          {/* Subtle inner book frame line */}
          <div
            className="pointer-events-none absolute inset-3 sm:inset-5 rounded-xl border border-[#F4C96B]/14"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-lg w-full mx-auto flex-1 flex flex-col justify-center overflow-y-auto no-scrollbar py-2">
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
        <div className="relative w-full h-full bg-[radial-gradient(ellipse_at_top,#1B2138_0%,#111526_70%,#0C0F1C_100%)] flex flex-col items-center justify-center px-7 text-center select-none">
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

    // End of work page
    return (
      <div className="relative w-full h-full bg-[radial-gradient(ellipse_at_center,#171D33_0%,#090B14_80%)] flex flex-col items-center justify-center px-6 text-center select-none">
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

          <div
            data-reader-control="true"
            className="w-full flex flex-col gap-2.5 pt-2"
          >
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

            {authorProfile?.socialUrl && (
              <a
                href={authorProfile.socialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#111526] border border-[#F4C96B]/28 text-[#F4C96B] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>Seguir a {comic.authorName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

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

  // Compute the pages displayed in the 3D paper-turn stack
  const isFlippingForward = flip?.direction === 'forward';
  const isFlippingBackward = flip?.direction === 'backward';
  const topLeafPage = flip
    ? isFlippingForward
      ? pages[flip.fromIndex]
      : pages[flip.toIndex]
    : currentPage;
  const underLeafPage = flip
    ? isFlippingForward
      ? pages[flip.toIndex]
      : pages[flip.fromIndex]
    : dragDeltaX < 0
      ? pages[safeIndex + 1]
      : dragDeltaX > 0
        ? pages[safeIndex - 1]
        : null;

  // Live drag rotation angle so the page lifts smoothly under the reader's thumb
  const dragAngleDeg =
    !flip && isDragging && dragDeltaX !== 0
      ? dragDeltaX < 0
        ? Math.max(-72, dragDeltaX * 0.45)
        : Math.min(22, dragDeltaX * 0.14)
      : 0;

  return (
    <div className="fixed inset-0 z-40 h-[100dvh] w-full max-w-[100vw] bg-[#06070D] text-[#F9F4E8] overflow-hidden overflow-x-clip overscroll-none touch-pan-y">
      {/* === Two-Sided 3D Paper Page-Turn Reading Stage === */}
      <div
        className="reader-stage relative w-full h-full cursor-pointer"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {/* Underlying page revealed beneath the turning sheet */}
        {underLeafPage && (
          <div className="absolute inset-0 w-full h-full overflow-hidden">
            {renderPageContent(underLeafPage)}
            {/* Realistic cast shadow from the turning paper leaf */}
            {flip && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 ${
                  isFlippingForward ? 'paper-shadow-forward' : 'paper-shadow-backward'
                }`}
              />
            )}
          </div>
        )}

        {/* Active two-sided turning paper sheet (Front = Page, Back = Crisp White Paper) */}
        {topLeafPage && (
          <div
            key={flip ? `flip-${flip.fromIndex}-${flip.toIndex}` : topLeafPage.key}
            style={
              !flip && dragAngleDeg !== 0
                ? {
                    transform: `rotateY(${dragAngleDeg}deg)`,
                    boxShadow: '18px 0 38px rgba(0,0,0,0.58)',
                  }
                : undefined
            }
            className={`paper-sheet absolute inset-0 w-full h-full ${
              isFlippingForward
                ? 'paper-flip-forward'
                : isFlippingBackward
                  ? 'paper-flip-backward'
                  : ''
            }`}
          >
            {/* FRONT FACE: ComicArt panel / Cover / Story text */}
            <div className="paper-sheet-face">
              {renderPageContent(topLeafPage)}

              {/* Left book-spine crease shadow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-black/55 to-transparent"
              />
              {/* Right paper-edge sheen when dragging or turning */}
              {(flip || dragAngleDeg !== 0) && (
                <div
                  aria-hidden="true"
                  className="paper-curl-highlight pointer-events-none absolute inset-0"
                />
              )}
            </div>

            {/* BACK FACE: Realistic matte white paper reverse side visible as page flips past 90deg */}
            <div className="paper-sheet-face paper-sheet-back" aria-hidden="true">
              {/* Faint inner margin bleed-through lines to reinforce printed paper realism */}
              <div className="absolute inset-8 sm:inset-12 border border-[#B8B09E]/25 rounded-sm pointer-events-none flex flex-col justify-between p-6 opacity-35">
                <div className="h-[1px] w-1/3 bg-[#B8B09E]/40 self-center" />
                <p className="font-display text-[11px] tracking-[0.25em] uppercase text-[#8A8170] text-center">
                  VersoBorn
                </p>
                <div className="h-[1px] w-1/4 bg-[#B8B09E]/35 self-center" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* === TikTok-style Right-to-Left Finger Swipe Hint === */}
      {showSwipeHint && !loadingInitial && <SwipeHintOverlay onDismiss={dismissSwipeHint} />}

      {/* === Single-Tap Floating HUD Controls (strictly contained, zero horizontal overflow) === */}
      <div
        data-reader-control="true"
        className={`pointer-events-none fixed inset-0 z-30 w-full max-w-[100vw] overflow-hidden flex flex-col justify-between transition-opacity duration-200 ${
          showHud ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!showHud}
      >
        {/* Top bar: Atrás · Title/Page · Inicio */}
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

        {/* Right-side vertical TikTok-style Action Rail (contained via opacity/scale, no translateX overflow) */}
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

          {authorProfile?.socialUrl ? (
            <a
              href={authorProfile.socialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-1 group"
            >
              <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 backdrop-blur-md text-[#F4C96B] group-hover:bg-black/85 flex items-center justify-center shadow-lg">
                <UserPlus className="w-5 h-5" />
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
                Seguir
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setShowChaptersSheet(true)}
              className="flex flex-col items-center gap-1 cursor-pointer group"
            >
              <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/60 backdrop-blur-md text-[#F4C96B] group-hover:bg-black/85 flex items-center justify-center shadow-lg">
                <UserPlus className="w-5 h-5" />
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-[#F9F4E8] drop-shadow">
                Autor
              </span>
            </button>
          )}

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

        {/* Bottom scrubber + author info */}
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
                onClick={() => turnToPage(safeIndex - 1)}
                disabled={safeIndex === 0}
                aria-label="Página anterior"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => turnToPage(safeIndex + 1)}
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
                  const nextIdx = Number(e.target.value);
                  setCurrentIndex(nextIdx);
                  setFlip(null);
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
          className="fixed inset-x-0 bottom-24 z-50 px-4 flex justify-center"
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
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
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

            {authorProfile?.socialUrl && (
              <a
                href={authorProfile.socialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 rounded-xl bg-[#191F36] text-xs font-semibold text-[#F4C96B] inline-flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>Seguir a {comic.authorName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <div className="border-t border-[#F4C96B]/18 pt-3 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowChaptersSheet(false);
                  setShowHud(false);
                  setCurrentIndex(0);
                  setFlip(null);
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
    </div>
  );
}
