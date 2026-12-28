import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface CoverArtworkProps {
  src: string;
  alt: string;
  title: string;
  author?: string;
  genre?: string;
  className?: string;
  eager?: boolean;
}

const FALLBACK_GRADIENTS: Record<string, string> = {
  Fantasía: 'from-[#1f2440] via-[#12131f] to-[#090b14]',
  'Ciencia ficción': 'from-[#142a33] via-[#101920] to-[#090b14]',
  Acción: 'from-[#3a161b] via-[#191114] to-[#090b14]',
  'Fantasía oscura': 'from-[#1d1c26] via-[#111116] to-[#090b14]',
  Aventura: 'from-[#332414] via-[#171310] to-[#090b14]',
  Drama: 'from-[#281c29] via-[#131117] to-[#090b14]',
  Horror: 'from-[#2d1215] via-[#120c0e] to-[#090b14]',
  Comedia: 'from-[#2d2614] via-[#151310] to-[#090b14]',
};

export function CoverArtwork({
  src,
  alt,
  title,
  author,
  genre = 'Otro',
  className = '',
  eager = false,
}: CoverArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const gradient = FALLBACK_GRADIENTS[genre] ?? 'from-[#191f36] via-[#121216] to-[#090b14]';
    return (
      <div
        className={`relative flex flex-col justify-between p-5 bg-gradient-to-br ${gradient} overflow-hidden ${className}`}
      >
        <div className="flex items-center justify-between text-[#B0B7CF]">
          <span className="text-[11px] font-medium tracking-wide truncate">{genre}</span>
          <BookOpen className="w-4 h-4 shrink-0 opacity-60" />
        </div>
        <div className="my-auto py-4">
          <p className="font-display text-xl sm:text-2xl font-bold text-[#F9F4E8] leading-tight line-clamp-4">
            {title}
          </p>
        </div>
        {author ? (
          <p className="text-xs text-[#B0B7CF] truncate">{author}</p>
        ) : (
          <div className="h-3" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover w-full h-full ${className}`}
    />
  );
}
