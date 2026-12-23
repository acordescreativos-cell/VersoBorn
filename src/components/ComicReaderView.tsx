import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, ExternalLink, Heart } from 'lucide-react';
import {
  fetchAuthorProfile,
  fetchComicEpisodes,
  fetchEpisodePanels,
} from '../services/comicService';
import type { AuthorProfile, ComicEpisode, ComicPanel, ComicWork } from '../types';
import { CoverArtwork } from './CoverArtwork';
import { RichTextRenderer } from './RichTextRenderer';
import { SocialShareBar } from './SocialShareBar';

interface ComicReaderViewProps {
  comic: ComicWork;
  onBack: () => void;
  isFavorite: boolean;
  onToggleFavorite: (comic: ComicWork) => void;
}

export function ComicReaderView({
  comic,
  onBack,
  isFavorite,
  onToggleFavorite,
}: ComicReaderViewProps) {
  const [episodes, setEpisodes] = useState<ComicEpisode[]>([]);
  const [authorProfile, setAuthorProfile] = useState<AuthorProfile | null>(null);
  const [activeEpisode, setActiveEpisode] = useState<ComicEpisode | null>(null);
  const [panels, setPanels] = useState<ComicPanel[]>([]);
  const [loadingPanels, setLoadingPanels] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [eps, author] = await Promise.all([
          fetchComicEpisodes(comic.comicId),
          fetchAuthorProfile(comic.authorId),
        ]);
        if (!active) return;
        setEpisodes(eps);
        setAuthorProfile(author);
      } catch {
        // Keep cover and synopsis readable even if episodes fail
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [comic.comicId, comic.authorId]);

  useEffect(() => {
    let active = true;
    if (!activeEpisode || (activeEpisode.panelCount ?? 0) === 0) {
      setPanels([]);
      setLoadingPanels(false);
      return;
    }
    const loadPanels = async () => {
      setLoadingPanels(true);
      try {
        const fetched = await fetchEpisodePanels(comic.comicId, activeEpisode.episodeId);
        if (active) setPanels(fetched);
      } catch {
        if (active) setPanels([]);
      } finally {
        if (active) setLoadingPanels(false);
      }
    };
    void loadPanels();
    return () => {
      active = false;
    };
  }, [comic.comicId, activeEpisode]);

  if (activeEpisode) {
    const idx = episodes.findIndex((ep) => ep.episodeId === activeEpisode.episodeId);
    const nextEpisode = idx >= 0 ? episodes[idx + 1] : undefined;
    const hasPanels = panels.length > 0;
    const hasLegacyPages = activeEpisode.pageUrls.length > 0;
    const hasBody = Boolean(activeEpisode.body && activeEpisode.body.trim().length > 0);
    const wordCount = hasBody
      ? activeEpisode.body!.trim().split(/\s+/).filter(Boolean).length
      : 0;
    const readingMinutes = Math.max(1, Math.round(wordCount / 200));

    return (
      <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
        <header className="sticky top-0 z-30 bg-[#090B14]/92 backdrop-blur-md border-b border-[#F4C96B]/18">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveEpisode(null)}
              className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Capítulos</span>
            </button>
            <p className="text-xs sm:text-sm font-semibold truncate text-center">
              #{activeEpisode.number} · {activeEpisode.title}
            </p>
            <div className="w-16" aria-hidden="true" />
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto flex flex-col pb-safe ${
            hasBody && !hasPanels && !hasLegacyPages ? 'max-w-2xl' : 'max-w-md'
          }`}
        >
          {loadingPanels && (
            <div className="px-6 py-20 text-center text-sm text-[#B0B7CF]">
              Cargando paneles 9:16...
            </div>
          )}

          {!loadingPanels && hasPanels && (
            <div className="flex flex-col w-full gap-1">
              {panels.map((panel, panelIdx) => (
                <figure key={panel.panelId} className="w-full flex flex-col bg-[#090B14]">
                  <div className="w-full aspect-[9/16] bg-[#111526] overflow-hidden">
                    <img
                      src={panel.imageUrl}
                      alt={`${comic.title} capítulo ${activeEpisode.number}, panel ${panelIdx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain bg-[#090B14]"
                      loading="lazy"
                    />
                  </div>
                  {panel.caption && (
                    <figcaption className="px-4 py-3 text-sm text-[#EDE8D8] leading-relaxed text-center bg-[#0D1020]">
                      {panel.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}

          {!loadingPanels && !hasPanels && hasLegacyPages && (
            <div className="flex flex-col w-full">
              {activeEpisode.pageUrls.map((url, pageIdx) => (
                <div
                  key={`${activeEpisode.episodeId}-${pageIdx}`}
                  className="w-full aspect-[9/16] bg-[#111526] overflow-hidden"
                >
                  <img
                    src={url}
                    alt={`${comic.title} capítulo ${activeEpisode.number}, página ${pageIdx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-[#090B14]"
                    loading="lazy"
                  />
                </div>
              ))}
            </div>
          )}

          {hasBody && (
            <article className="px-6 sm:px-8 py-10">
              <header className="mb-8 pb-5 border-b border-[#F4C96B]/18 text-center">
                <p className="text-xs text-[#F4C96B] tracking-[0.14em] uppercase mb-2 tabular-nums">
                  Capítulo {activeEpisode.number} · {readingMinutes} min de lectura
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] text-balance">
                  {activeEpisode.title}
                </h1>
              </header>
              <RichTextRenderer
                text={activeEpisode.body!}
                alignment={activeEpisode.alignment ?? 'left'}
              />
            </article>
          )}

          {activeEpisode.notes && (
            <div className="px-5 py-8 border-t border-[#F4C96B]/12">
              <p className="text-xs text-[#B0B7CF] mb-2">
                {hasPanels || hasLegacyPages || hasBody
                  ? 'Nota del autor'
                  : 'Contenido del capítulo'}
              </p>
              <p className="text-base text-[#EDE8D8] leading-relaxed whitespace-pre-wrap">
                {activeEpisode.notes}
              </p>
            </div>
          )}

          {!loadingPanels && !activeEpisode.notes && !hasPanels && !hasLegacyPages && !hasBody && (
            <div className="px-6 py-20 text-center text-[#B0B7CF] text-sm">
              Este capítulo aún no tiene contenido cargado.
            </div>
          )}

          <div className="px-5 py-8 border-t border-[#F4C96B]/18 flex flex-col gap-3">
            {nextEpisode ? (
              <button
                type="button"
                onClick={() => {
                  setActiveEpisode(nextEpisode);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full min-h-[52px] px-6 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  Siguiente: #{nextEpisode.number} {nextEpisode.title}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveEpisode(null)}
                className="w-full min-h-[50px] px-6 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-[#F9F4E8] text-sm font-semibold cursor-pointer"
              >
                Volver a la ficha de la obra
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#090B14]/88 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Atrás</span>
          </button>
          <span className="text-xs text-[#B0B7CF] truncate">{comic.genre}</span>
          <button
            type="button"
            onClick={() => onToggleFavorite(comic)}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
              isFavorite
                ? 'bg-[#DC323C] text-white'
                : 'bg-[#111526] text-[#F9F4E8] hover:bg-[#191F36]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 pb-safe flex flex-col gap-8">
        <section className="flex flex-col sm:flex-row gap-5 sm:gap-7">
          <div className="w-40 sm:w-44 mx-auto sm:mx-0 aspect-[9/16] rounded-2xl overflow-hidden bg-[#111526] ring-1 ring-[#F4C96B]/22 shrink-0 shadow-2xl shadow-black/60">
            <CoverArtwork
              src={comic.coverUrl}
              alt={`Portada de ${comic.title}`}
              title={comic.title}
              author={comic.authorName}
              genre={comic.genre}
            />
          </div>

          <div className="flex-1 flex flex-col justify-center gap-3 text-center sm:text-left">
            <p className="text-xs text-[#B0B7CF] tabular-nums">
              {comic.genre} · {comic.format === 'text' ? 'Solo texto' : 'ComicArt · 9:16'} ·{' '}
              {comic.episodeCount} {comic.episodeCount === 1 ? 'capítulo' : 'capítulos'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance">
              {comic.title}
            </h1>
            <p className="text-sm text-[#D4DAEE]">
              Por <span className="font-semibold text-[#F9F4E8]">{comic.authorName}</span>{' '}
              <span className="text-[#B0B7CF]">@{comic.authorHandle}</span>
            </p>
            <p className="text-sm text-[#C9CFE6] leading-relaxed">{comic.synopsis}</p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onToggleFavorite(comic)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isFavorite
                    ? 'bg-[#DC323C] text-white'
                    : 'bg-[#191F36] hover:bg-[#222A46] text-[#F9F4E8]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                <span>{isFavorite ? 'En favoritos' : 'Añadir a favoritos'}</span>
              </button>

              {authorProfile?.socialUrl && (
                <a
                  href={authorProfile.socialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-[#111526] hover:bg-[#191F36] text-xs font-medium text-[#DC323C] inline-flex items-center gap-1.5"
                >
                  <span>Seguir autor</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="pt-3">
              <SocialShareBar
                title={comic.title}
                text={`Mira "${comic.title}" de ${comic.authorName} en VersoBorn`}
              />
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold border-b border-[#F4C96B]/18 pb-2">
            Capítulos
          </h2>
          {loading ? (
            <p className="text-sm text-[#B0B7CF] py-4">Cargando capítulos...</p>
          ) : episodes.length === 0 ? (
            <p className="text-sm text-[#B0B7CF] py-6">
              El autor todavía está preparando el primer capítulo.
            </p>
          ) : (
            <div className="divide-y divide-[#F4C96B]/15">
              {episodes.map((ep) => (
                <button
                  key={ep.episodeId}
                  type="button"
                  onClick={() => {
                    setActiveEpisode(ep);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full min-h-[60px] py-3 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-[#F9F4E8] truncate">
                      <span className="text-[#B0B7CF] tabular-nums mr-2.5">#{ep.number}</span>
                      {ep.title}
                    </p>
                    <p className="text-xs text-[#B0B7CF] tabular-nums">
                      {(ep.panelCount ?? 0) > 0
                        ? `${ep.panelCount} ${ep.panelCount === 1 ? 'panel 9:16' : 'paneles 9:16'}`
                        : ep.pageUrls.length > 0
                          ? `${ep.pageUrls.length} ${ep.pageUrls.length === 1 ? 'página 9:16' : 'páginas 9:16'}`
                          : ep.body
                            ? 'Capítulo de texto'
                            : 'Lectura'}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#B0B7CF] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
