import { useState } from 'react';

interface VersoBornLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export const VERSOBORN_ICON_URL = '/assets/optimized/vb-icon.jpg';

export function VersoBornLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className={`inline-flex items-center justify-center rounded-[22%] overflow-hidden bg-gradient-to-br from-[#1B1F36] via-[#101322] to-[#0A0C16] border border-[#F4C96B]/30 shrink-0 ${className}`}
      aria-hidden="true"
    >
      {imgFailed ? (
        <span className="font-display font-bold tracking-wider text-[#F4C96B] text-[38%] leading-none select-none">
          VB
        </span>
      ) : (
        <img
          src={VERSOBORN_ICON_URL}
          alt=""
          decoding="async"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-[1.30] pointer-events-none select-none"
        />
      )}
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
