import { useRef, useState } from 'react';

interface SwipeHintOverlayProps {
  onDismiss: () => void;
}

/**
 * Right-to-left gesture hint guiding readers to swipe horizontally
 * like turning pages of a physical book instead of scrolling down.
 */
export function SwipeHintOverlay({ onDismiss }: SwipeHintOverlayProps) {
  const [verticalAttemptHint, setVerticalAttemptHint] = useState(false);
  const startRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dist = Math.hypot(dx, dy);

    // Dismiss on explicit tap or intentional horizontal swipe from right to left
    if (dist < 14 || (dx < -35 && Math.abs(dx) > Math.abs(dy) * 1.15)) {
      onDismiss();
      return;
    }

    // If user tries to scroll vertically out of habit, keep overlay and nudge them
    if (Math.abs(dy) >= 24 && Math.abs(dy) >= Math.abs(dx)) {
      setVerticalAttemptHint(true);
    }
  };

  return (
    <div
      data-reader-control="true"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        startRef.current = null;
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Cómo leer las obras"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#090B14]/76 backdrop-blur-[3px] px-6 text-center select-none touch-none overscroll-none animate-fade-in cursor-pointer"
    >
      {/* Glowing right-to-left swipe track with animated pointing hand */}
      <div className="relative w-56 h-24 mb-5 flex items-center justify-center" aria-hidden="true">
        {/* Track trail arc */}
        <svg
          viewBox="0 0 220 48"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-12 overflow-visible"
          fill="none"
        >
          <defs>
            <linearGradient id="vbSwipeTrail" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#F4C96B" stopOpacity="0" />
              <stop offset="45%" stopColor="#F4C96B" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#DC323C" stopOpacity="0.98" />
            </linearGradient>
          </defs>
          <path
            d="M 192 26 Q 110 8 28 26"
            stroke="url(#vbSwipeTrail)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="animate-swipe-trail"
          />
          {/* Left-pointing chevron arrow */}
          <path
            d="M 40 17 L 24 26 L 40 35"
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

      <p className="font-display text-xl sm:text-2xl font-bold text-[#F9F4E8] drop-shadow mb-2 text-balance">
        Desliza de derecha a izquierda
      </p>
      <p className="text-sm text-[#D4DAEE] max-w-xs leading-relaxed">
        Pasa cada página como en un libro real (no hacia abajo). Toca una vez la pantalla para ver
        favoritos, capítulos y opciones.
      </p>

      {verticalAttemptHint && (
        <p className="mt-4 px-3.5 py-2 rounded-xl bg-[#DC323C]/22 border border-[#F4C96B]/45 text-xs font-semibold text-[#FFE5A6] max-w-xs leading-snug">
          Para avanzar, mueve tu dedo de derecha a izquierda ←
        </p>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        className="mt-6 min-h-[46px] px-7 rounded-xl vb-cta-primary text-xs font-bold tracking-[0.12em] uppercase text-[#FFF9EE] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
      >
        Entendido · Comenzar
      </button>
    </div>
  );
}
