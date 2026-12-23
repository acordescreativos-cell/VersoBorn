interface SwipeHintOverlayProps {
  onDismiss: () => void;
}

/**
 * TikTok-style gesture hint guiding readers to swipe from right to left
 * to flip pages like a physical book.
 */
export function SwipeHintOverlay({ onDismiss }: SwipeHintOverlayProps) {
  return (
    <div
      onClick={onDismiss}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090B14]/60 backdrop-blur-[2px] px-6 text-center select-none animate-fade-in cursor-pointer"
    >
      {/* Glowing right-to-left swipe track with animated pointing hand */}
      <div className="relative w-52 h-24 mb-5 flex items-center justify-center" aria-hidden="true">
        {/* Track trail arc */}
        <svg
          viewBox="0 0 220 48"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-12 overflow-visible"
          fill="none"
        >
          <defs>
            <linearGradient id="vbSwipeTrail" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#F4C96B" stopOpacity="0" />
              <stop offset="45%" stopColor="#F4C96B" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#DC323C" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <path
            d="M 188 26 Q 110 8 32 26"
            stroke="url(#vbSwipeTrail)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="animate-swipe-trail"
          />
          {/* Left-pointing chevron arrow */}
          <path
            d="M 42 18 L 28 26 L 42 34"
            stroke="#FFE5A6"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Animated finger / hand sliding from right to left */}
        <div className="animate-swipe-finger absolute top-5 right-3 flex flex-col items-center">
          <span className="w-8 h-8 rounded-full bg-[#F4C96B]/30 border border-[#FFE5A6]/70 -mb-6 animate-pulse" />
          <svg
            viewBox="0 0 48 48"
            className="relative w-12 h-12 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
            fill="none"
          >
            <path
              d="M21 8.5c0-2 1.6-3.5 3.5-3.5S28 6.5 28 8.5V21h1.5c1.9 0 3.5 1.3 3.8 3.1.4-.1.8-.1 1.2-.1 2.2 0 4 1.8 4 4v2.5c0 7.2-5.4 13-12.5 13h-3.6c-4.7 0-8.9-2.8-10.7-7.1l-3.8-9c-.8-1.9.1-4.1 2-4.9 1.8-.8 3.9 0 4.8 1.8L18 28V8.5h3Z"
              fill="#F9F4E8"
              stroke="#090B14"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <p className="font-display text-xl sm:text-2xl font-bold text-[#F9F4E8] drop-shadow mb-2">
        Desliza de derecha a izquierda
      </p>
      <p className="text-sm text-[#D4DAEE] max-w-xs leading-relaxed">
        Pasa cada página como en un libro real. Toca una vez la pantalla para ver favoritos,
        capítulos y opciones.
      </p>

      <span className="mt-6 text-xs font-medium tracking-[0.14em] uppercase text-[#F4C96B]">
        Toca para comenzar
      </span>
    </div>
  );
}
