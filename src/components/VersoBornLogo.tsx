interface VersoBornLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export const VERSOBORN_ICON_URL = '/assets/aistudio/Gemini_Generated_Image__3__1ebcb248.jpeg';

export function VersoBornLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[22%] overflow-hidden bg-[#0E1016] shrink-0 ${className}`}
      aria-hidden="true"
    >
      <img
        src={VERSOBORN_ICON_URL}
        alt=""
        draggable={false}
        className="w-full h-full object-cover scale-[1.30] pointer-events-none select-none"
      />
    </span>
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
