import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Feather, Pause, Play } from 'lucide-react';
import { SHOWCASE_SLIDES } from '../data/showcase';
import { CoverArtwork } from './CoverArtwork';
import { VersoBornLogo } from './VersoBornLogo';

interface HomeShowcaseSlideProps {
  onReadCatalog: () => void;
  onStartPublish: () => void;
  hasAuthorAccount: boolean;
  onOpenStudio: () => void;
}

const SLIDE_DURATION_MS = 6000;

export function HomeShowcaseSlide({
  onReadCatalog,
  onStartPublish,
  hasAuthorAccount,
  onOpenStudio,
}: HomeShowcaseSlideProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  const total = SHOWCASE_SLIDES.length;
  const activeSlide = SHOWCASE_SLIDES[activeIndex];

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, SLIDE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, paused, total]);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = (e.touches[0]?.clientX ?? 0) - touchStartX.current;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null) return;
    if (touchDeltaX.current > 48) {
      goPrev();
    } else if (touchDeltaX.current < -48) {
      goNext();
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
  };

  return (
    <section
      className="relative w-full h-[100dvh] overflow-hidden bg-[#090B14] select-none flex flex-col justify-between"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-label="Cómics de muestra destacados"
    >
      {/* Full-bleed background layer: sharp edge-to-edge on mobile, atmospheric twilight blur on wide desktop */}
      <div className="absolute inset-0">
        {SHOWCASE_SLIDES.map((slide, idx) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-500 ease-out ${
              idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            aria-hidden={idx !== activeIndex}
          >
            <CoverArtwork
              src={slide.coverUrl}
              alt={slide.title}
              title={slide.title}
              author={slide.author}
              genre={slide.genre}
              className="object-cover object-center lg:scale-110 lg:blur-2xl lg:opacity-45"
            />
          </div>
        ))}
        {/* Measured twilight-indigo + subtle ember scrims */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090B14]/82 via-[#090B14]/15 to-[#090B14]/96 lg:bg-gradient-to-r lg:from-[#090B14]/88 lg:via-[#090B14]/60 lg:to-[#090B14]/88" />
        <div className="hidden lg:block absolute inset-0 bg-gradient-to-t from-[#090B14]/94 via-transparent to-[#090B14]/55" />
      </div>

      {/* Top minimal chrome: story progress bars + VersoBorn emblem */}
      <header className="relative z-20 pt-safe px-4 sm:px-8 lg:px-12 flex flex-col gap-3">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Diapositivas de muestra">
          {SHOWCASE_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`Ver ${slide.title}`}
              onClick={() => setActiveIndex(idx)}
              className="group relative flex-1 h-4 flex items-center cursor-pointer focus-visible:outline-none"
            >
              <span className="block w-full h-[3px] rounded-full bg-[#F9F4E8]/20 overflow-hidden">
                {idx < activeIndex && <span className="block w-full h-full bg-[#F4C96B]" />}
                {idx === activeIndex && (
                  <span
                    key={`${activeIndex}-${paused ? 'p' : 'r'}`}
                    className={`block w-full h-full bg-gradient-to-r from-[#DC323C] to-[#F4C96B] ${
                      paused ? 'scale-x-100' : 'animate-slide-progress'
                    }`}
                  />
                )}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-4">
          <VersoBornLogo size="sm" />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Reanudar presentación' : 'Pausar presentación'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#111526]/65 border border-[#F4C96B]/25 backdrop-blur-md text-[#F9F4E8] hover:border-[#F4C96B]/55 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            {hasAuthorAccount && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="min-h-[40px] px-3.5 rounded-full bg-[#111526]/70 border border-[#F4C96B]/30 backdrop-blur-md text-xs font-semibold text-[#F4C96B] hover:bg-[#191F36] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
              >
                Mi estudio
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Center focal showcase */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 lg:px-12 min-h-0">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Cómic anterior"
          className="absolute left-0 top-0 bottom-0 w-1/5 sm:w-14 sm:left-4 lg:left-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:h-12 sm:w-12 flex items-center justify-center text-white/0 sm:text-[#F9F4E8]/80 sm:hover:text-[#F4C96B] sm:bg-[#111526]/60 sm:border sm:border-[#F4C96B]/25 sm:rounded-full sm:backdrop-blur-md transition-colors cursor-pointer z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronLeft className="hidden sm:block w-6 h-6" />
        </button>

        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-12 items-center max-w-6xl w-full mx-auto h-full py-4">
          <div className="lg:col-span-5 flex items-center justify-center h-full max-h-[68vh]">
            <div className="relative aspect-[2/3] h-full max-h-full rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-[#F4C96B]/30">
              <CoverArtwork
                src={activeSlide.coverUrl}
                alt={activeSlide.title}
                title={activeSlide.title}
                author={activeSlide.author}
                genre={activeSlide.genre}
                className="object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center gap-5 max-w-xl">
            <div className="flex items-center gap-2 text-sm text-[#F4C96B] tabular-nums">
              <span>{activeSlide.indexLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Obra de muestra</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#D4DAEE]">{activeSlide.genre}</span>
            </div>
            <h1 className="font-display text-5xl font-bold tracking-[0.02em] text-[#F9F4E8] leading-[1.08] text-balance vb-headline-glow">
              {activeSlide.title}
            </h1>
            <div
              className="h-[2px] w-28 rounded-full bg-gradient-to-r from-[#DC323C] via-[#F4C96B] to-transparent"
              aria-hidden="true"
            />
            <p className="text-lg text-[#D6DCEE] leading-relaxed max-w-lg">
              {activeSlide.tagline}
            </p>
            <p className="text-sm text-[#B0B7CF]">Por {activeSlide.author}</p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onReadCatalog}
                className="min-h-[52px] px-7 rounded-xl vb-cta-primary active:scale-[0.98] text-[#FFF9EE] text-sm font-bold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>LEER alguna obra</span>
              </button>
              <button
                type="button"
                onClick={onStartPublish}
                className="min-h-[52px] px-7 rounded-xl vb-cta-starlight active:scale-[0.98] backdrop-blur-md text-[#F9F4E8] text-sm font-semibold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
              >
                <Feather className="w-4 h-4 text-[#F4C96B] shrink-0" />
                <span>Publicar mi obra</span>
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Siguiente cómic"
          className="absolute right-0 top-0 bottom-0 w-1/5 sm:w-14 sm:right-4 lg:right-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:h-12 sm:w-12 flex items-center justify-center text-white/0 sm:text-[#F9F4E8]/80 sm:hover:text-[#F4C96B] sm:bg-[#111526]/60 sm:border sm:border-[#F4C96B]/25 sm:rounded-full sm:backdrop-blur-md transition-colors cursor-pointer z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronRight className="hidden sm:block w-6 h-6" />
        </button>
      </div>

      {/* Bottom foot (pie) — compact metadata + the TWO required mobile CTAs */}
      <footer className="relative z-20 px-4 pb-safe pt-6 sm:px-8 lg:px-12">
        <div className="lg:hidden flex flex-col gap-3 max-w-md mx-auto">
          <div className="flex flex-col gap-1 text-left">
            <div className="flex items-center gap-2 text-xs text-[#F4C96B] tabular-nums">
              <span>{activeSlide.indexLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#E4E7F5]">{activeSlide.genre}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-[#C9CFE6]">{activeSlide.author}</span>
            </div>
            <p className="text-sm text-[#F4EFE4]/95 leading-snug line-clamp-2">
              {activeSlide.tagline}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={onReadCatalog}
              className="w-full min-h-[52px] px-5 rounded-xl vb-cta-primary active:scale-[0.98] text-[#FFF9EE] text-sm font-bold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>LEER alguna obra</span>
            </button>
            <button
              type="button"
              onClick={onStartPublish}
              className="w-full min-h-[50px] px-5 rounded-xl vb-cta-starlight active:scale-[0.98] backdrop-blur-md text-[#F9F4E8] text-sm font-semibold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
            >
              <Feather className="w-4 h-4 text-[#F4C96B] shrink-0" />
              <span>Publicar mi obra</span>
            </button>
          </div>
        </div>

        {/* Desktop subtle slide thumbnail switcher */}
        <div className="hidden lg:flex items-center justify-center gap-6 pb-2">
          {SHOWCASE_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`text-xs font-medium transition-colors cursor-pointer whitespace-nowrap pb-1 border-b-2 ${
                idx === activeIndex
                  ? 'text-[#F4C96B] border-[#DC323C]'
                  : 'text-[#B0B7CF] border-transparent hover:text-[#F9F4E8]'
              }`}
            >
              {slide.title}
            </button>
          ))}
        </div>
      </footer>
    </section>
  );
}
