interface VersoBornLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function VersoBornLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vbm-gold" x1="64" y1="16" x2="64" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF2CC" />
          <stop offset="55%" stopColor="#F4C96B" />
          <stop offset="100%" stopColor="#D99438" />
        </linearGradient>
        <linearGradient id="vbm-crimson" x1="64" y1="64" x2="64" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B73" />
          <stop offset="45%" stopColor="#DC323C" />
          <stop offset="100%" stopColor="#7A131C" />
        </linearGradient>
        <linearGradient id="vbm-horizon" x1="12" y1="64" x2="116" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DC323C" stopOpacity="0" />
          <stop offset="28%" stopColor="#DC323C" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#FFF3D1" />
          <stop offset="72%" stopColor="#DC323C" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#DC323C" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect
        x="4"
        y="4"
        width="120"
        height="120"
        rx="28"
        fill="#0D1020"
        stroke="#F4C96B"
        strokeOpacity="0.32"
        strokeWidth="3"
      />
      <circle cx="64" cy="52" r="28" fill="#F4C96B" fillOpacity="0.16" />
      <circle cx="64" cy="76" r="22" fill="#DC323C" fillOpacity="0.18" />

      {/* Winged starlight crest (Sky) */}
      <path d="M64 56 L22 36 L38 56 L64 64 Z" fill="url(#vbm-gold)" />
      <path d="M64 56 L106 36 L90 56 L64 64 Z" fill="url(#vbm-gold)" />
      <path d="M64 16 L76 46 L64 64 L52 46 Z" fill="#FFF7DF" />

      {/* Inverted ember reflection (Stranger Things) */}
      <path d="M64 72 L26 90 L42 72 L64 64 Z" fill="url(#vbm-crimson)" />
      <path d="M64 72 L102 90 L86 72 L64 64 Z" fill="url(#vbm-crimson)" />
      <path d="M64 112 L75 82 L64 64 L53 82 Z" fill="url(#vbm-crimson)" />

      {/* Horizon rift */}
      <rect x="14" y="62.5" width="100" height="3" rx="1.5" fill="url(#vbm-horizon)" />
      <circle cx="64" cy="64" r="4.5" fill="#FFF7DF" />
    </svg>
  );
}

export function VersoBornLogo({
  size = 'sm',
  showWordmark = true,
  className = '',
}: VersoBornLogoProps) {
  const iconSize =
    size === 'lg' ? 'w-14 h-14' : size === 'md' ? 'w-9 h-9' : 'w-7 h-7';
  const textSize =
    size === 'lg' ? 'text-2xl' : size === 'md' ? 'text-lg' : 'text-base';

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 whitespace-nowrap ${className}`}>
      <VersoBornLogoMark className={`${iconSize} shrink-0 drop-shadow-[0_0_10px_rgba(244,201,107,0.3)]`} />
      {showWordmark && (
        <span className="inline-flex flex-col leading-none">
          <span
            className={`font-display ${textSize} font-bold tracking-[0.06em] text-[#F9F4E8] drop-shadow-[0_0_12px_rgba(220,50,60,0.45)]`}
          >
            VERSO<span className="text-[#F4C96B]">BORN</span>
          </span>
          {size !== 'sm' && (
            <span
              className="mt-1 h-[1.5px] w-full rounded-full bg-gradient-to-r from-[#DC323C] via-[#F4C96B] to-[#DC323C] opacity-85"
              aria-hidden="true"
            />
          )}
        </span>
      )}
    </span>
  );
}
