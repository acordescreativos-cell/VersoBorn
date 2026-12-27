import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  ExternalLink,
  Heart,
  MapPin,
  UserPlus,
  X,
} from 'lucide-react';
import { fetchPublishedComicsByAuthor } from '../services/comicService';
import type { AuthorProfile, ComicWork } from '../types';
import { CoverArtwork } from './CoverArtwork';

interface AuthorProfileSheetProps {
  author: AuthorProfile;
  currentComicId: string;
  isFollowing: boolean;
  onToggleFollow: (author: AuthorProfile) => void;
  onSupportAuthor?: () => void;
  onSelectComic?: (comic: ComicWork) => void;
  onClose: () => void;
}

export function AuthorProfileSheet({
  author,
  currentComicId,
  isFollowing,
  onToggleFollow,
  onSupportAuthor,
  onSelectComic,
  onClose,
}: AuthorProfileSheetProps) {
  const [works, setWorks] = useState<ComicWork[]>([]);
  const [loadingWorks, setLoadingWorks] = useState(true);

  useEffect(() => {
    let active = true;
    const loadWorks = async () => {
      setLoadingWorks(true);
      try {
        const list = await fetchPublishedComicsByAuthor(author.authorId);
        if (active) setWorks(list);
      } catch {
        if (active) setWorks([]);
      } finally {
        if (active) setLoadingWorks(false);
      }
    };
    void loadWorks();
    return () => {
      active = false;
    };
  }, [author.authorId]);

  const initial = (author.displayName || 'A').trim().charAt(0).toUpperCase();

  return (
    <div
      data-reader-control="true"
      className="fixed inset-0 z-[60] bg-black/72 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Perfil de ${author.displayName}`}
        className="w-full sm:max-w-md max-h-[84dvh] rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/22 p-5 pb-safe flex flex-col gap-4 overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-full overflow-hidden bg-[#191F36] ring-1 ring-[#F4C96B]/35 shrink-0 flex items-center justify-center">
              {author.photoUrl ? (
                <img
                  src={author.photoUrl}
                  alt={author.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold text-[#F4C96B]">{initial}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#F9F4E8] truncate">
                {author.displayName}
              </h2>
              <p className="text-xs text-[#F4C96B] truncate">@{author.handle}</p>
              {author.country && (
                <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{author.country}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfil del autor"
            className="min-h-[40px] min-w-[40px] rounded-lg text-[#B0B7CF] hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {author.bio && (
          <p className="text-xs sm:text-sm text-[#D4DAEE] leading-relaxed">{author.bio}</p>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onToggleFollow(author)}
            className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isFollowing
                ? 'bg-[#F4C96B] hover:bg-[#F7D78A] text-[#090B14]'
                : 'bg-[#DC323C] hover:bg-[#EE444F] text-white'
            }`}
          >
            {isFollowing ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Siguiendo a este autor</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Seguir a este autor</span>
              </>
            )}
          </button>

          {onSupportAuthor && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSupportAuthor();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#F4C96B]/20 to-[#DC323C]/20 border border-[#F4C96B]/45 hover:border-[#F4C96B] text-sm font-bold text-[#F4C96B] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Heart className="w-4 h-4 fill-current shrink-0" />
              <span>Apoya al autor · $1.99</span>
            </button>
          )}

          <p className="text-[11px] text-[#B0B7CF] flex items-center justify-center gap-1.5 text-center leading-snug">
            <Bell className="w-3.5 h-3.5 text-[#F4C96B] shrink-0" />
            <span>
              {isFollowing
                ? 'Te avisaremos en tu perfil cuando publique un nuevo capítulo u obra.'
                : 'Recibirás notificaciones en tu perfil cuando publique un nuevo capítulo u obra.'}
            </span>
          </p>

          {author.socialUrl && (
            <a
              href={author.socialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 min-h-[42px] px-4 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-medium text-[#D4DAEE] hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Ver red social externa</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="border-t border-[#F4C96B]/18 pt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#F9F4E8] inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#F4C96B]" />
              <span>Obras publicadas</span>
            </h3>
            {!loadingWorks && (
              <span className="text-[11px] text-[#B0B7CF] tabular-nums">
                {works.length} {works.length === 1 ? 'obra' : 'obras'}
              </span>
            )}
          </div>

          {loadingWorks ? (
            <p className="text-xs text-[#B0B7CF] py-2">Cargando obras del autor...</p>
          ) : works.length === 0 ? (
            <p className="text-xs text-[#B0B7CF] py-2">
              Aún no hay otras obras publicadas por este autor.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {works.map((work) => {
                const isCurrent = work.comicId === currentComicId;
                return (
                  <button
                    key={work.comicId}
                    type="button"
                    disabled={isCurrent || !onSelectComic}
                    onClick={() => {
                      if (!isCurrent && onSelectComic) {
                        onClose();
                        onSelectComic(work);
                      }
                    }}
                    className={`w-full p-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                      isCurrent
                        ? 'bg-[#191F36]/75 ring-1 ring-[#F4C96B]/28 cursor-default'
                        : 'bg-[#0D1020] hover:bg-[#191F36] cursor-pointer'
                    }`}
                  >
                    <div className="w-11 aspect-[9/16] rounded-md overflow-hidden bg-[#191F36] shrink-0">
                      <CoverArtwork
                        src={work.coverUrl}
                        alt={work.title}
                        title={work.title}
                        author={work.authorName}
                        genre={work.genre}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-bold text-[#F9F4E8] truncate">
                        {work.title}
                      </p>
                      <p className="text-[11px] text-[#B0B7CF] truncate">
                        {work.genre} · {work.format === 'text' ? 'Solo texto' : 'ComicArt'} ·{' '}
                        {work.episodeCount} {work.episodeCount === 1 ? 'cap.' : 'caps.'}
                        {isCurrent ? ' · Leyendo' : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
