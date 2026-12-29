import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Feather, Pause, Play, ShieldCheck } from 'lucide-react';
import { SHOWCASE_SLIDES } from '../data/showcase';
import type { ShowcaseSlide } from '../types';
import { CoverArtwork } from './CoverArtwork';
import { VersoBornLogo } from './VersoBornLogo';

interface HomeShowcaseSlideProps {
  onReadCatalog: () => void;
  onStartPublish: () => void;
  hasAuthorAccount: boolean;
  onOpenStudio: () => void;
  isSuperAdmin?: boolean;
  onOpenAdmin?: () => void;
}

const SLIDE_DURATION_MS = 6500;

function FeaturedCoversGallery({
  covers,
  signature,
  compact = false,
}: {
  covers: NonNullable<ShowcaseSlide['galleryCovers']>;
  signature?: string;
  compact?: boolean;
}) {
  const left = covers[0];
  const center = covers[1];
  const right = covers[2];
  const accent = covers[3];

  return (
    <div
      className={`relative flex flex-col items-center justify-center w-full select-none ${
        compact ? 'py-2' : 'py-4'
      }`}
    >
      {/* Subtle warm starlight halo behind the gallery */}
      <div
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(244,201,107,0.22),rgba(220,50,60,0.12)_50%,transparent_75%)] blur-2xl"
        aria-hidden="true"
      />

      <div
        className={`relative flex items-center justify-center ${
          compact ? 'h-[280px] sm:h-[330px] w-full max-w-[360px]' : 'h-[400px] xl:h-[460px] w-full max-w-[460px]'
        }`}
      >
        {/* Top-rear subtle cover (El Imperio Central) */}
        {accent && (
          <div
            className={`absolute top-0 right-[12%] aspect-[2/3] rounded-xl overflow-hidden shadow-2xl ring-1 ring-[#F4C96B]/20 opacity-75 rotate-[8deg] -translate-y-2 ${
              compact ? 'w-[100px]' : 'w-[140px] xl:w-[155px]'
            }`}
          >
            <img
              src={accent.src}
              alt={accent.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Left wing cover (NECHI) */}
        {left && (
          <div
            className={`absolute left-[4%] bottom-[12%] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_18px_40px_rgba(0,0,0,0.75)] ring-1 ring-[#F4C96B]/25 -rotate-[11deg] z-10 ${
              compact ? 'w-[116px] sm:w-[132px]' : 'w-[160px] xl:w-[180px]'
            }`}
          >
            <img
              src={left.src}
              alt={left.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Right wing cover (OKISEU) */}
        {right && (
          <div
            className={`absolute right-[4%] bottom-[10%] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_18px_40px_rgba(0,0,0,0.75)] ring-1 ring-[#F4C96B]/25 rotate-[10deg] z-10 ${
              compact ? 'w-[116px] sm:w-[132px]' : 'w-[160px] xl:w-[180px]'
            }`}
          >
            <img
              src={right.src}
              alt={right.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Center hero cover (Lord HAUD) */}
        {center && (
          <div
            className={`relative aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_26px_65px_rgba(0,0,0,0.88)] ring-2 ring-[#F4C96B]/55 z-20 ${
              compact ? 'w-[150px] sm:w-[172px]' : 'w-[210px] xl:w-[235px]'
            }`}
          >
            <img
              src={center.src}
              alt={center.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>

      {signature && (
        <p className="relative z-20 mt-2 font-display text-xs sm:text-sm tracking-[0.16em] uppercase text-[#F4C96B] drop-shadow">
          {signature}
        </p>
      )}
    </div>
  );
}

export function HomeShowcaseSlide({
  onReadCatalog,
  onStartPublish,
  hasAuthorAccount,
  onOpenStudio,
  isSuperAdmin = false,
  onOpenAdmin,
}: HomeShowcaseSlideProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const logoTapsRef = useRef<{ count: number; firstAt: number }>({ count: 0, firstAt: 0 });

  const handleLogoTap = () => {
    if (!onOpenAdmin) return;
    const now = Date.now();
    if (now - logoTapsRef.current.firstAt > 3000) {
      logoTapsRef.current = { count: 1, firstAt: now };
      return;
    }
    logoTapsRef.current.count += 1;
    if (logoTapsRef.current.count >= 5) {
      logoTapsRef.current = { count: 0, firstAt: 0 };
      onOpenAdmin();
    }
  };

  const total = SHOWCASE_SLIDES.length;
  const activeSlide = SHOWCASE_SLIDES[activeIndex];
  const isGallerySlide = Boolean(activeSlide.galleryCovers && activeSlide.galleryCovers.length > 0);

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
      data-vb-preserve-dark="true"
      className="relative w-full h-[100dvh] overflow-hidden bg-[#090B14] select-none flex flex-col justify-between"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-label="Presentación de VersoBorn"
    >
      {/* Full-bleed background layer */}
      <div className="absolute inset-0">
        {SHOWCASE_SLIDES.map((slide, idx) => {
          const isSlideGallery = Boolean(slide.galleryCovers && slide.galleryCovers.length > 0);
          return (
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
                eager={idx === activeIndex}
                className={`object-cover object-center ${
                  isSlideGallery
                    ? 'scale-110 blur-2xl opacity-35'
                    : 'lg:scale-110 lg:blur-2xl lg:opacity-40'
                }`}
              />
            </div>
          );
        })}
        {/* Balanced twilight-indigo scrims for crisp readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090B14]/84 via-[#090B14]/22 to-[#090B14]/96 lg:bg-gradient-to-r lg:from-[#090B14]/90 lg:via-[#090B14]/65 to-[#090B14]/90" />
        <div className="hidden lg:block absolute inset-0 bg-gradient-to-t from-[#090B14]/95 via-transparent to-[#090B14]/55" />
      </div>

      {/* Top chrome: story progress bars + VersoBorn logo */}
      <header className="relative z-20 pt-safe px-4 sm:px-8 lg:px-12 flex flex-col gap-3">
        <div
          className="flex items-center gap-1.5"
          role="tablist"
          aria-label="Diapositivas de bienvenida"
        >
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
          <div onClick={handleLogoTap} className="inline-flex items-center">
            <VersoBornLogo size="sm" />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSuperAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                aria-label="Panel privado"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#111526]/70 border border-[#F4C96B]/40 backdrop-blur-md text-[#F4C96B] hover:bg-[#191F36] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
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
          aria-label="Diapositiva anterior"
          className="absolute left-0 top-0 bottom-0 w-1/5 sm:w-14 sm:left-4 lg:left-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:h-12 sm:w-12 flex items-center justify-center text-white/0 sm:text-[#F9F4E8]/80 sm:hover:text-[#F4C96B] sm:bg-[#111526]/60 sm:border sm:border-[#F4C96B]/25 sm:rounded-full sm:backdrop-blur-md transition-colors cursor-pointer z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronLeft className="hidden sm:block w-6 h-6" />
        </button>

        {/* Mobile center gallery only on Slide 04 / 04 */}
        {isGallerySlide && activeSlide.galleryCovers && (
          <div className="lg:hidden w-full flex items-center justify-center">
            <FeaturedCoversGallery
              covers={activeSlide.galleryCovers}
              signature={activeSlide.signature}
              compact
            />
          </div>
        )}

        {/* Desktop side-by-side layout */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-12 items-center max-w-6xl w-full mx-auto h-full py-4">
          <div className="lg:col-span-5 flex items-center justify-center h-full max-h-[68vh]">
            {isGallerySlide && activeSlide.galleryCovers ? (
              <FeaturedCoversGallery
                covers={activeSlide.galleryCovers}
                signature={activeSlide.signature}
              />
            ) : (
              <div className="relative aspect-[9/16] h-full max-h-full rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.78)] ring-1 ring-[#F4C96B]/30">
                <CoverArtwork
                  src={activeSlide.coverUrl}
                  alt={activeSlide.title}
                  title={activeSlide.title}
                  author={activeSlide.author}
                  genre={activeSlide.genre}
                  eager
                  className="object-cover"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center gap-5 max-w-xl">
            <div className="flex items-center gap-2 text-sm text-[#F4C96B] tabular-nums">
              <span>{activeSlide.indexLabel}</span>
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
            <p className="text-xl text-[#F4EFE4] leading-relaxed max-w-lg">
              {activeSlide.tagline}
            </p>
            {activeSlide.highlight && (
              <p className="text-base font-semibold text-[#F4C96B] leading-snug max-w-lg drop-shadow">
                {activeSlide.highlight}
              </p>
            )}
            <p className="text-sm text-[#B0B7CF]">{activeSlide.author}</p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onReadCatalog}
                className="min-h-[52px] px-7 rounded-xl vb-cta-primary active:scale-[0.98] text-[#FFF9EE] text-sm font-bold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Ver Catálogo</span>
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
          aria-label="Siguiente diapositiva"
          className="absolute right-0 top-0 bottom-0 w-1/5 sm:w-14 sm:right-4 lg:right-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:h-12 sm:w-12 flex items-center justify-center text-white/0 sm:text-[#F9F4E8]/80 sm:hover:text-[#F4C96B] sm:bg-[#111526]/60 sm:border sm:border-[#F4C96B]/25 sm:rounded-full sm:backdrop-blur-md transition-colors cursor-pointer z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronRight className="hidden sm:block w-6 h-6" />
        </button>
      </div>

      {/* Bottom foot (pie) — concise onboarding message + TWO required mobile CTAs */}
      <footer className="relative z-20 px-4 pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-safe pt-6 sm:px-8 lg:px-12">
        <div className="lg:hidden flex flex-col gap-3.5 max-w-md mx-auto">
          <div className="flex flex-col gap-1.5 text-left">
            <div className="flex items-center gap-2 text-xs text-[#F4C96B] tabular-nums">
              <span>{activeSlide.indexLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#E4E7F5]">{activeSlide.genre}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F9F4E8] leading-tight vb-headline-glow">
              {activeSlide.title}
            </h2>
            <p className="text-sm text-[#F4EFE4]/95 leading-snug">
              {activeSlide.tagline}
            </p>
            {activeSlide.highlight && (
              <p className="text-xs sm:text-sm font-semibold text-[#F4C96B] leading-snug">
                {activeSlide.highlight}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={onReadCatalog}
              className="w-full min-h-[52px] px-5 rounded-xl vb-cta-primary active:scale-[0.98] text-[#FFF9EE] text-sm font-bold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Ver Catálogo</span>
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

        {/* Desktop subtle slide switcher */}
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
