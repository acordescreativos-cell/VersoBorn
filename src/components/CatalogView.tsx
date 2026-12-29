import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Eye,
  Flame,
  Heart,
  RefreshCw,
  Search,
  ShieldAlert,
  Star,
  User,
  X,
} from 'lucide-react';
import { COMIC_GENRES, type ComicGenre, type ComicWork, type ReadingProgress } from '../types';
import { fetchPublishedComics } from '../services/comicService';
import { recordCatalogVisit } from '../services/trafficService';
import {
  computeDiscoveryScore,
  formatCompactCount,
  getRemainingBoostDays,
  isComicActivelyFeatured,
  normalizeTag,
} from '../utils/discoveryAlgorithm';
import { CoverArtwork } from './CoverArtwork';
import { VersoBornLogoMark } from './VersoBornLogo';

interface CatalogViewProps {
  onBack: () => void;
  onSelectComic: (comic: ComicWork) => void;
  onOpenReaderProfile: () => void;
  hasReaderProfile: boolean;
  hasUnreadNotifications?: boolean;
  favoriteIds: Set<string>;
  readingProgressMap?: Record<string, ReadingProgress>;
  onToggleFavorite: (comic: ComicWork) => void;
  disableTrafficTracking?: boolean;
}

type GenreFilter = 'Todos' | ComicGenre;
type SortMode = 'trending' | 'popular' | 'recent';

export function CatalogView({
  onBack,
  onSelectComic,
  onOpenReaderProfile,
  hasReaderProfile,
  hasUnreadNotifications = false,
  favoriteIds,
  readingProgressMap = {},
  onToggleFavorite,
  disableTrafficTracking = false,
}: CatalogViewProps) {
  const [comics, setComics] = useState<ComicWork[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<GenreFilter>('Todos');
  const [sortMode, setSortMode] = useState<SortMode>('trending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const loadCatalog = async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchPublishedComics(30, forceRefresh);
      setComics(data);
    } catch {
      setErrorMsg('No pudimos cargar el catálogo en este momento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog(false);
    if (!disableTrafficTracking) {
      void recordCatalogVisit();
    }
  }, [disableTrafficTracking]);

  const popularTags = useMemo(() => {
    const freq = new Map<string, number>();
    for (const c of comics) {
      for (const t of c.tags ?? []) {
        freq.set(t, (freq.get(t) ?? 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [comics]);

  const filteredComics = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    const isHashSearch = rawQ.startsWith('#');
    const cleanQ = isHashSearch ? normalizeTag(rawQ) : rawQ;

    const list = comics.filter((c) => {
      if (c.isBlocked) return false;
      if (selectedGenre !== 'Todos' && c.genre !== selectedGenre) return false;
      if (selectedTag && !(c.tags ?? []).includes(selectedTag)) return false;
      if (cleanQ) {
        if (isHashSearch) {
          return (c.tags ?? []).some((t) => t.includes(cleanQ));
        }
        const matchTitle = c.title.toLowerCase().includes(cleanQ);
        const matchAuthor = c.authorName.toLowerCase().includes(cleanQ);
        const matchTag = (c.tags ?? []).some((t) => t.includes(normalizeTag(cleanQ)));
        return matchTitle || matchAuthor || matchTag;
      }
      return true;
    });

    const nowSec = Date.now() / 1000;
    return [...list].sort((a, b) => {
      if (sortMode === 'popular') {
        return (b.readsCount ?? 0) - (a.readsCount ?? 0);
      }
      if (sortMode === 'recent') {
        const aSec =
          (a.updatedAt as { seconds?: number } | undefined)?.seconds ??
          (a.createdAt as { seconds?: number } | undefined)?.seconds ??
          0;
        const bSec =
          (b.updatedAt as { seconds?: number } | undefined)?.seconds ??
          (b.createdAt as { seconds?: number } | undefined)?.seconds ??
          0;
        return bSec - aSec;
      }
      return computeDiscoveryScore(b, nowSec) - computeDiscoveryScore(a, nowSec);
    });
  }, [comics, selectedGenre, selectedTag, searchQuery, sortMode]);

  const availableGenres = useMemo<GenreFilter[]>(() => {
    const present = new Set<ComicGenre>(comics.map((c) => c.genre));
    return ['Todos', ...COMIC_GENRES.filter((g) => present.has(g))];
  }, [comics]);

  const isDefaultUnfilteredView = !searchQuery && selectedGenre === 'Todos' && !selectedTag;

  const featuredComics = useMemo(() => {
    if (!isDefaultUnfilteredView) return [];
    const nowMs = Date.now();
    return comics
      .filter((c) => isComicActivelyFeatured(c, nowMs))
      .sort((a, b) => (b.featuredUntilMs ?? 0) - (a.featuredUntilMs ?? 0));
  }, [comics, isDefaultUnfilteredView]);

  const rankedComics = useMemo(() => {
    if (!isDefaultUnfilteredView || featuredComics.length === 0) return filteredComics;
    const featuredIds = new Set(featuredComics.map((c) => c.comicId));
    return filteredComics.filter((c) => !featuredIds.has(c.comicId));
  }, [filteredComics, featuredComics, isDefaultUnfilteredView]);

  const continueReadingItems = useMemo(() => {
    const byId = new Map(comics.map((c) => [c.comicId, c]));
    return Object.values(readingProgressMap)
      .filter((p) => !p.completed && p.progressPercent > 0 && byId.has(p.comicId))
      .sort((a, b) => {
        const aSec = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      })
      .map((progress) => ({
        progress,
        comic: byId.get(progress.comicId)!,
      }))
      .slice(0, 10);
  }, [comics, readingProgressMap]);

  return (
    <div className="min-h-[100dvh] bg-[#0A0A0D] text-[#F7F5F2] flex flex-col">
      {/* Compact sticky mobile top bar */}
      <header className="sticky top-0 z-30 bg-[#0A0A0D]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F7F5F2] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E63946] rounded-lg"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Inicio</span>
          </button>

          <h1 className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
            Catálogo
          </h1>

          <button
            type="button"
            onClick={onOpenReaderProfile}
            className="relative min-h-[40px] px-3.5 rounded-lg bg-[#E63946] hover:bg-[#F04855] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <User className="w-3.5 h-3.5" />
            <span>{hasReaderProfile ? 'Mi perfil' : 'Registrarse'}</span>
            {hasUnreadNotifications && (
              <span
                aria-label="Tienes nuevas notificaciones"
                className="w-2 h-2 rounded-full bg-[#F4C96B] ring-2 ring-[#E63946] shrink-0"
              />
            )}
          </button>
        </div>

        {/* Ranking tabs, search & genre filter strip when comics are published */}
        {!loading && comics.length > 0 && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
                role="tablist"
                aria-label="Ordenar catálogo"
              >
                {(
                  [
                    { id: 'trending', label: 'Tendencias', icon: Flame },
                    { id: 'popular', label: 'Más leídas', icon: Eye },
                    { id: 'recent', label: 'Recientes', icon: Clock },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = sortMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSortMode(id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F4C96B] text-[#090B14]'
                          : 'bg-[#141419] text-[#B8B4C0] hover:text-[#F7F5F2] hover:bg-[#1C1C23]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[#8C94B0] absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar obra, autor o #etiqueta"
                  aria-label="Buscar obra, autor o etiqueta"
                  className="w-full min-h-[38px] pl-8 pr-8 rounded-lg bg-[#141419] border border-white/10 text-sm sm:text-xs text-[#F7F5F2] placeholder:text-[#7D7985] focus:outline-none focus:border-[#F4C96B]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#9E9BA3] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Filtrar por género">
                {availableGenres.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedGenre(genre)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E63946] ${
                        active
                          ? 'bg-[#F7F5F2] text-[#0A0A0D]'
                          : 'bg-[#141419] text-[#B8B4C0] hover:text-[#F7F5F2] hover:bg-[#1C1C23]'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            </div>

            {popularTags.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-[11px] text-[#7D7985] shrink-0">Etiquetas:</span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className="text-[11px] font-semibold text-[#F4C96B] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                  >
                    <span>#{selectedTag}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {popularTags
                  .filter((t) => t !== selectedTag)
                  .map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(tag)}
                      className="text-[11px] text-[#9E9BA3] hover:text-[#F4C96B] shrink-0 cursor-pointer transition-colors"
                    >
                      #{tag}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-safe flex flex-col">
        {loading && (
          <div
            className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-5 sm:gap-4"
            aria-label="Cargando obras"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5 animate-pulse">
                <div className="aspect-[2/3] w-full rounded-lg bg-[#141419]" />
                <div className="h-3 w-4/5 rounded bg-[#141419]" />
                <div className="h-2.5 w-1/2 rounded bg-[#141419]" />
              </div>
            ))}
          </div>
        )}

        {!loading && errorMsg && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-16 px-4">
            <p className="font-display text-xl font-bold mb-2">Sin conexión al catálogo</p>
            <p className="text-sm text-[#9E9BA3] max-w-xs mb-6">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadCatalog(true)}
              className="min-h-[48px] px-6 rounded-xl bg-[#1C1C23] hover:bg-[#25252F] text-[#F7F5F2] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reintentar</span>
            </button>
          </div>
        )}

        {/* REQUIRED EMPTY STATE: "Los universos se están creando" */}
        {!loading && !errorMsg && comics.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-14 px-4">
            <div className="relative mb-7 flex items-center justify-center">
              <div
                className="absolute w-32 h-32 rounded-full bg-[radial-gradient(circle,rgba(244,201,107,0.22),rgba(220,50,60,0.12)_55%,transparent_75%)] blur-md"
                aria-hidden="true"
              />
              <VersoBornLogoMark className="relative w-28 h-28 drop-shadow-[0_0_24px_rgba(244,201,107,0.32)]" />
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.02em] text-[#F9F4E8] text-balance mb-3 vb-headline-glow">
              Los universos se están creando
            </h2>
            <p className="text-sm sm:text-base text-[#9E9BA3] max-w-sm leading-relaxed mb-8">
              Regístrate gratis para crear tu perfil, subir tu avatar, guardar tus obras favoritas y
              compartirlas en tus redes cuando se publiquen.
            </p>
            <button
              type="button"
              onClick={onOpenReaderProfile}
              className="w-full max-w-xs min-h-[52px] px-6 rounded-xl bg-[#E63946] hover:bg-[#F04855] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <User className="w-4 h-4" />
              <span>{hasReaderProfile ? 'Ir a mi perfil' : 'Registrarse'}</span>
            </button>
          </div>
        )}

        {!loading && !errorMsg && comics.length > 0 && filteredComics.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
            <BookOpen className="w-8 h-8 text-[#9E9BA3] mb-3" />
            <p className="font-display text-lg font-bold mb-1">
              No encontramos obras con esos filtros
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedGenre('Todos');
                setSelectedTag(null);
                setSearchQuery('');
              }}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#1C1C23] text-sm font-medium text-[#F7F5F2] hover:bg-[#25252F] transition-colors cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        )}

        {!loading && !errorMsg && featuredComics.length > 0 && (
          <section
            className="mb-6 flex flex-col gap-2.5 rounded-2xl bg-[#111526]/75 border border-[#F4C96B]/25 p-3.5 sm:p-4"
            aria-label="Obras destacadas e impulsadas"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#F4C96B] inline-flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-current" />
                <span>Obras destacadas</span>
              </h2>
              <span className="text-[11px] text-[#C9CFE6]">
                Impulso activo en portada
              </span>
            </div>
            <div className="flex gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar pb-1">
              {featuredComics.map((comic) => {
                const isFav = favoriteIds.has(comic.comicId);
                const prog = readingProgressMap[comic.comicId];
                const remDays = getRemainingBoostDays(comic);
                return (
                  <div
                    key={comic.comicId}
                    className="group w-[108px] sm:w-[128px] md:w-[140px] shrink-0 flex flex-col gap-1.5"
                  >
                    <div className="relative aspect-[2/3] w-full rounded-lg overflow-hidden bg-[#141419] ring-1 ring-[#F4C96B]/55 shadow-[0_8px_22px_rgba(244,201,107,0.12)]">
                      <button
                        type="button"
                        onClick={() => onSelectComic(comic)}
                        className="w-full h-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
                        aria-label={`Leer ${comic.title}`}
                      >
                        <CoverArtwork
                          src={comic.coverUrl}
                          alt={`Portada de ${comic.title}`}
                          title={comic.title}
                          author={comic.authorName}
                          genre={comic.genre}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <span
                        aria-label="Obra destacada"
                        className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#090B14]/88 backdrop-blur-sm border border-[#F4C96B]/50 text-[#F4C96B] flex items-center justify-center pointer-events-none"
                      >
                        <Star className="w-3 h-3 fill-current" />
                      </span>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(comic)}
                        aria-label={
                          isFav
                            ? `Quitar ${comic.title} de favoritos`
                            : `Añadir ${comic.title} a favoritos`
                        }
                        className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                          isFav
                            ? 'bg-[#E63946] text-white'
                            : 'bg-black/60 text-[#F7F5F2] hover:bg-black/80'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>

                      {prog && prog.progressPercent > 0 && (
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70 pointer-events-none">
                          <div
                            className={`h-full ${
                              prog.completed
                                ? 'bg-[#7DF3B4]'
                                : 'bg-gradient-to-r from-[#DC323C] to-[#F4C96B]'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, prog.progressPercent))}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectComic(comic)}
                      className="text-left flex flex-col gap-0.5 cursor-pointer"
                    >
                      <h3 className="font-display text-[11px] sm:text-xs font-bold text-[#F7F5F2] leading-tight line-clamp-2 group-hover:text-white">
                        {comic.title}
                      </h3>
                      <p className="text-[10px] text-[#9E9BA3] truncate">
                        {comic.authorName}
                      </p>
                      <p className="text-[10px] text-[#F4C96B] inline-flex items-center gap-1 tabular-nums truncate">
                        <Eye className="w-3 h-3 shrink-0" />
                        <span>{formatCompactCount(comic.readsCount ?? 0)}</span>
                        {remDays && (
                          <>
                            <span className="text-[#5E5A68]">·</span>
                            <span>{remDays}d</span>
                          </>
                        )}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {!loading && !errorMsg && continueReadingItems.length > 0 && !searchQuery && selectedGenre === 'Todos' && !selectedTag && (
          <section className="mb-6 flex flex-col gap-2.5" aria-label="Continuar leyendo">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#F9F4E8] inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#F4C96B]" />
                <span>Continuar leyendo</span>
              </h2>
              <span className="text-[11px] text-[#9E9BA3]">Guardado automáticamente</span>
            </div>
            <div className="flex gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar pb-1">
              {continueReadingItems.map(({ comic, progress }) => (
                <button
                  key={comic.comicId}
                  type="button"
                  onClick={() => onSelectComic(comic)}
                  className="group w-[104px] sm:w-[120px] md:w-[132px] shrink-0 flex flex-col gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B] rounded-lg"
                >
                  <div className="relative aspect-[2/3] w-full rounded-lg overflow-hidden bg-[#141419] ring-1 ring-[#F4C96B]/28">
                    <CoverArtwork
                      src={comic.coverUrl}
                      alt={`Continuar ${comic.title}`}
                      title={comic.title}
                      author={comic.authorName}
                      genre={comic.genre}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                      <div
                        className="h-full bg-gradient-to-r from-[#DC323C] to-[#F4C96B]"
                        style={{ width: `${Math.max(4, Math.min(100, progress.progressPercent))}%` }}
                      />
                    </div>
                  </div>
                  <p className="font-display text-[11px] sm:text-xs font-bold text-[#F7F5F2] truncate leading-tight">
                    {comic.title}
                  </p>
                  <p className="text-[10px] text-[#F4C96B] tabular-nums truncate">
                    {progress.episodeNumber > 0 ? `Cap. ${progress.episodeNumber} · ` : ''}
                    {progress.progressPercent}%
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {!loading && !errorMsg && rankedComics.length > 0 && (
          <>
            {featuredComics.length > 0 && (
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#F7F5F2] inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#E63946]" />
                  <span>Ranking de lecturas</span>
                </h2>
                <span className="text-[11px] text-[#9E9BA3] truncate">
                  Por tendencias y lecturas
                </span>
              </div>
            )}
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-6">
              {rankedComics.map((comic) => {
                const isFav = favoriteIds.has(comic.comicId);
                const prog = readingProgressMap[comic.comicId];
                const isFeatured = isComicActivelyFeatured(comic);
                return (
                  <div key={comic.comicId} className="group flex flex-col gap-1.5 min-w-0">
                    <div className="relative aspect-[2/3] w-full rounded-lg overflow-hidden bg-[#141419] ring-1 ring-white/10">
                      <button
                        type="button"
                        onClick={() => onSelectComic(comic)}
                        className="w-full h-full block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E63946]"
                        aria-label={`Leer ${comic.title}`}
                      >
                        <CoverArtwork
                          src={comic.coverUrl}
                          alt={`Portada de ${comic.title}`}
                          title={comic.title}
                          author={comic.authorName}
                          genre={comic.genre}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      {isFeatured && (
                        <span
                          aria-label="Obra destacada"
                          className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#090B14]/88 backdrop-blur-sm border border-[#F4C96B]/50 text-[#F4C96B] flex items-center justify-center pointer-events-none"
                        >
                          <Star className="w-3 h-3 fill-current" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(comic)}
                        aria-label={
                          isFav
                            ? `Quitar ${comic.title} de favoritos`
                            : `Añadir ${comic.title} a favoritos`
                        }
                        className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                          isFav
                            ? 'bg-[#E63946] text-white'
                            : 'bg-black/55 text-[#F7F5F2] hover:bg-black/80'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>

                      {prog && prog.progressPercent > 0 && (
                        <div
                          aria-label={`Avance de lectura: ${prog.progressPercent}%`}
                          className="absolute inset-x-0 bottom-0 h-1 bg-black/70 pointer-events-none"
                        >
                          <div
                            className={`h-full ${
                              prog.completed
                                ? 'bg-[#7DF3B4]'
                                : 'bg-gradient-to-r from-[#DC323C] to-[#F4C96B]'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, prog.progressPercent))}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-0.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectComic(comic)}
                        className="text-left flex flex-col gap-0.5 cursor-pointer min-w-0"
                      >
                        <h3 className="font-display text-[11px] sm:text-xs font-bold text-[#F7F5F2] leading-tight line-clamp-2 group-hover:text-white">
                          {comic.title}
                        </h3>
                        <p className="text-[10px] text-[#9E9BA3] truncate">
                          {comic.authorName}
                        </p>
                        <p className="text-[10px] text-[#B8B4C0] inline-flex items-center gap-1 tabular-nums truncate">
                          <span className="inline-flex items-center gap-0.5 text-[#F4C96B]">
                            <Eye className="w-3 h-3 shrink-0" />
                            {formatCompactCount(comic.readsCount ?? 0)}
                          </span>
                          {comic.isMature && (
                            <span className="inline-flex items-center gap-0.5 text-[#FF7B85] font-bold">
                              <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
                              +18
                            </span>
                          )}
                        </p>
                        {prog && prog.progressPercent > 0 && (
                          <p
                            className={`text-[9px] sm:text-[10px] font-semibold tabular-nums truncate ${
                              prog.completed ? 'text-[#7DF3B4]' : 'text-[#F4C96B]'
                            }`}
                          >
                            {prog.completed
                              ? 'Completada'
                              : `${prog.episodeNumber > 0 ? `Cap. ${prog.episodeNumber} · ` : ''}${prog.progressPercent}%`}
                          </p>
                        )}
                      </button>
                      {comic.tags && comic.tags.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedTag(comic.tags![0])}
                          className="self-start max-w-full truncate text-[10px] px-1.5 py-0.5 mt-0.5 rounded bg-[#1A1A22] text-[#C9CFE6] hover:text-[#F4C96B] transition-colors cursor-pointer"
                        >
                          {comic.tags[0]}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
