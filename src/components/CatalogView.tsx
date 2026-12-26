import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Heart, RefreshCw, User } from 'lucide-react';
import { COMIC_GENRES, type ComicGenre, type ComicWork } from '../types';
import { fetchPublishedComics } from '../services/comicService';
import { CoverArtwork } from './CoverArtwork';
import { VersoBornLogoMark } from './VersoBornLogo';

interface CatalogViewProps {
  onBack: () => void;
  onSelectComic: (comic: ComicWork) => void;
  onOpenReaderProfile: () => void;
  hasReaderProfile: boolean;
  hasUnreadNotifications?: boolean;
  favoriteIds: Set<string>;
  onToggleFavorite: (comic: ComicWork) => void;
}

type GenreFilter = 'Todos' | ComicGenre;

export function CatalogView({
  onBack,
  onSelectComic,
  onOpenReaderProfile,
  hasReaderProfile,
  hasUnreadNotifications = false,
  favoriteIds,
  onToggleFavorite,
}: CatalogViewProps) {
  const [comics, setComics] = useState<ComicWork[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<GenreFilter>('Todos');

  const loadCatalog = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchPublishedComics(50);
      setComics(data);
    } catch {
      setErrorMsg('No pudimos cargar el catálogo en este momento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const filteredComics = useMemo(() => {
    if (selectedGenre === 'Todos') return comics;
    return comics.filter((c) => c.genre === selectedGenre);
  }, [comics, selectedGenre]);

  const availableGenres = useMemo<GenreFilter[]>(() => {
    const present = new Set<ComicGenre>(comics.map((c) => c.genre));
    return ['Todos', ...COMIC_GENRES.filter((g) => present.has(g))];
  }, [comics]);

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

        {/* Genre filter strip when comics are published */}
        {!loading && comics.length > 0 && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 overflow-x-auto no-scrollbar">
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
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E63946] ${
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
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-safe flex flex-col">
        {loading && (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6"
            aria-label="Cargando obras"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-2.5 animate-pulse">
                <div className="aspect-[9/16] w-full rounded-xl bg-[#141419]" />
                <div className="h-4 w-3/4 rounded bg-[#141419]" />
                <div className="h-3 w-1/2 rounded bg-[#141419]" />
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
              onClick={() => void loadCatalog()}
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
              Sin obras en {selectedGenre} todavía
            </p>
            <button
              type="button"
              onClick={() => setSelectedGenre('Todos')}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#1C1C23] text-sm font-medium text-[#F7F5F2] hover:bg-[#25252F] transition-colors cursor-pointer"
            >
              Ver todos los géneros
            </button>
          </div>
        )}

        {!loading && !errorMsg && filteredComics.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {filteredComics.map((comic) => {
              const isFav = favoriteIds.has(comic.comicId);
              return (
                <div key={comic.comicId} className="group flex flex-col gap-2.5">
                  <div className="relative aspect-[9/16] w-full rounded-xl overflow-hidden bg-[#141419] ring-1 ring-white/10">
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

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(comic)}
                      aria-label={
                        isFav
                          ? `Quitar ${comic.title} de favoritos`
                          : `Añadir ${comic.title} a favoritos`
                      }
                      className={`absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] rounded-full backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                        isFav
                          ? 'bg-[#E63946] text-white'
                          : 'bg-black/50 text-[#F7F5F2] hover:bg-black/75'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectComic(comic)}
                    className="text-left flex flex-col gap-0.5 px-0.5 cursor-pointer"
                  >
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#F7F5F2] leading-snug line-clamp-2 group-hover:text-white">
                      {comic.title}
                    </h3>
                    <p className="text-xs text-[#9E9BA3] truncate">
                      {comic.authorName} · {comic.genre}
                    </p>
                    <p className="text-[11px] text-[#7D7985] tabular-nums">
                      {comic.episodeCount}{' '}
                      {comic.episodeCount === 1 ? 'capítulo' : 'capítulos'} ·{' '}
                      {comic.format === 'text' ? 'Solo texto' : '9:16'}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
