import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { PUBLISH_PROMO_SLIDES } from '../data/showcase';
import { CoverArtwork } from './CoverArtwork';
import { WompiSupportButton } from './WompiSupportButton';
import { VersoBornLogoMark } from './VersoBornLogo';

interface PublishPromoSlideProps {
  onBack: () => void;
  onStartPublishing: () => void;
  hasAuthorAccount: boolean;
}

const PROMO_INTERVAL_MS = 6500;

export function PublishPromoSlide({
  onBack,
  onStartPublishing,
  hasAuthorAccount,
}: PublishPromoSlideProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  const total = PUBLISH_PROMO_SLIDES.length;
  const activeSlide = PUBLISH_PROMO_SLIDES[activeIndex];

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, PROMO_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, paused, total]);

  const goPrev = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const goNext = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev + 1) % total);
  };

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
      className="relative w-full min-h-[100dvh] overflow-hidden bg-[#090B14] flex flex-col justify-between select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-label="Promoción para autores de cómic"
    >
      {/* Full-screen twilight darkened editorial backdrop */}
      <div className="absolute inset-0">
        {PUBLISH_PROMO_SLIDES.map((slide, idx) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-500 ease-out ${
              idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            aria-hidden={idx !== activeIndex}
          >
            <CoverArtwork
              src={slide.backdropUrl}
              alt=""
              title=""
              className="object-cover object-center scale-105 blur-[2px] opacity-38"
            />
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090B14]/88 via-[#090B14]/72 to-[#090B14]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(244,201,107,0.12),transparent_60%)]" />
      </div>

      {/* Header with back button + progress bars */}
      <header className="relative z-20 pt-safe px-4 sm:px-8 lg:px-12 flex flex-col gap-3">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Ventajas para autores">
          {PUBLISH_PROMO_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`Diapositiva ${idx + 1}`}
              onClick={() => {
                setPaused(true);
                setActiveIndex(idx);
              }}
              className="flex-1 h-4 flex items-center cursor-pointer focus-visible:outline-none"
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
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-[#F4C96B] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B] rounded-lg"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Inicio</span>
          </button>
          <span className="text-xs text-[#F4C96B] tabular-nums whitespace-nowrap shrink-0">
            {activeSlide.indexLabel}
          </span>
        </div>
      </header>

      {/* Main centered editorial slide + central CTA button */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 sm:px-10 py-6 text-center max-w-2xl mx-auto w-full">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Mensaje anterior"
          className="hidden sm:flex absolute left-4 lg:left-10 top-1/2 -translate-y-1/2 h-12 w-12 items-center justify-center rounded-full bg-[#111526]/70 border border-[#F4C96B]/25 hover:border-[#F4C96B]/60 text-[#F9F4E8] backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <VersoBornLogoMark className="w-14 h-14 mb-5 drop-shadow-[0_0_20px_rgba(244,201,107,0.38)]" />

        <p className="text-xs sm:text-sm font-medium text-[#F4C96B] tracking-wide mb-3">
          {activeSlide.kicker}
        </p>

        <h1 className="font-display text-[clamp(1.85rem,5.5vw,3.1rem)] font-bold tracking-[0.02em] text-[#F9F4E8] leading-[1.12] text-balance mb-4 vb-headline-glow">
          {activeSlide.headline}
        </h1>

        <p className="text-sm sm:text-base text-[#D6DCEE] leading-relaxed max-w-md mb-8">
          {activeSlide.subcopy}
        </p>

        {/* Central primary button */}
        <button
          type="button"
          onClick={onStartPublishing}
          className="w-full max-w-xs min-h-[54px] px-7 rounded-xl vb-cta-primary active:scale-[0.98] text-[#FFF9EE] text-base font-bold tracking-tight flex items-center justify-center gap-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <span>{hasAuthorAccount ? 'Ir a mi estudio' : 'Empezar a publicar'}</span>
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>

        {/* Mobile slide step controls */}
        <div className="flex sm:hidden items-center justify-center gap-4 mt-6">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Anterior"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#111526]/75 border border-[#F4C96B]/25 text-[#F9F4E8] active:scale-95 transition-transform cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs text-[#C9CFE6] tabular-nums">Desliza para ver más</span>
          <button
            type="button"
            onClick={goNext}
            aria-label="Siguiente"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#111526]/75 border border-[#F4C96B]/25 text-[#F9F4E8] active:scale-95 transition-transform cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Siguiente mensaje"
          className="hidden sm:flex absolute right-4 lg:right-10 top-1/2 -translate-y-1/2 h-12 w-12 items-center justify-center rounded-full bg-[#111526]/70 border border-[#F4C96B]/25 hover:border-[#F4C96B]/60 text-[#F9F4E8] backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </main>

      {/* Voluntary Wompi Support Footer */}
      <footer className="relative z-20 px-6 pb-safe pt-2 max-w-md mx-auto w-full">
        <WompiSupportButton />
      </footer>
    </section>
  );
}
