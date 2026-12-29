import { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Ban,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  ImagePlus,
  Layers,
  LogOut,
  Plus,
  Rocket,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { auth } from '../firebase';
import { fetchMyModerationNotices, markModerationNoticeRead } from '../services/adminService';
import {
  addComicArtEpisodeWithPanels,
  addComicEpisode,
  fetchAuthorComics,
  fetchComicEpisodes,
  removeComic,
  removeComicEpisode,
  saveComic,
} from '../services/comicService';
import { compressCover9x16File, compressPanel9x16File } from '../utils/imageUtils';
import { formatCompactCount } from '../utils/discoveryAlgorithm';
import {
  COMIC_GENRES,
  LIMITS,
  type AuthorProfile,
  type ComicEpisode,
  type ComicGenre,
  type ComicStatus,
  type ComicWork,
  type DraftPanelItem,
  type ModerationNotice,
  type TextAlignment,
  type WorkFormat,
} from '../types';
import { AuthorBankSection } from './AuthorBankSection';
import { ComicArtStudioEditorView } from './ComicArtStudioEditorView';
import { CoverArtwork } from './CoverArtwork';
import { getRemainingBoostDays, isComicActivelyFeatured } from '../utils/discoveryAlgorithm';
import { BoostWorkModal } from './BoostWorkModal';
import { WompiSupportButton } from './WompiSupportButton';
import { TagsAndMatureFields } from './TagsAndMatureFields';
import { TextStoryEditorView } from './TextStoryEditorView';
import { WorkTypePickerModal } from './WorkTypePickerModal';

interface AuthorStudioViewProps {
  author: AuthorProfile;
  onBack: () => void;
  onEditProfile: () => void;
  onOpenCatalog: () => void;
  onSignedOut: () => void;
  onPreviewComic: (comic: ComicWork) => void;
}

export function AuthorStudioView({
  author,
  onBack,
  onEditProfile,
  onOpenCatalog,
  onSignedOut,
  onPreviewComic,
}: AuthorStudioViewProps) {
  const [comics, setComics] = useState<ComicWork[]>([]);
  const [notices, setNotices] = useState<ModerationNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Format picker & full-screen pre-publication editors
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [activeEditorFormat, setActiveEditorFormat] = useState<WorkFormat | null>(null);

  // Comic edit metadata form state
  const [showComicForm, setShowComicForm] = useState(false);
  const [editingComic, setEditingComic] = useState<ComicWork | null>(null);
  const [title, setTitle] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [genre, setGenre] = useState<ComicGenre>('Fantasía');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [status, setStatus] = useState<ComicStatus>('published');
  const [isMature, setIsMature] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [savingComic, setSavingComic] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  // Boost modal state (exact PayPal subscription form)
  const [boostTargetComic, setBoostTargetComic] = useState<ComicWork | null>(null);

  // Episodes drawer state
  const [activeComicForEpisodes, setActiveComicForEpisodes] = useState<ComicWork | null>(null);
  const [episodes, setEpisodes] = useState<ComicEpisode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [epNumber, setEpNumber] = useState(1);
  const [epTitle, setEpTitle] = useState('');
  const [epNotes, setEpNotes] = useState('');
  const [epUrlsText, setEpUrlsText] = useState('');
  const [epBody, setEpBody] = useState('');
  const [epAlignment, setEpAlignment] = useState<TextAlignment>('left');
  const [epPanels, setEpPanels] = useState<DraftPanelItem[]>([]);
  const [uploadingEpPanels, setUploadingEpPanels] = useState(false);
  const [savingEp, setSavingEp] = useState(false);
  const epPanelInputRef = useRef<HTMLInputElement | null>(null);

  // Inline delete confirmation
  const [confirmDeleteComicId, setConfirmDeleteComicId] = useState<string | null>(null);

  const loadMyComics = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, authorNotices] = await Promise.all([
        fetchAuthorComics(author.authorId),
        fetchMyModerationNotices(author.authorId).catch(() => []),
      ]);
      setComics(data);
      setNotices(authorNotices);
    } catch {
      setErrorMsg('No pudimos cargar tus obras. Intenta recargar.');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkNoticeRead = async (noticeId: string) => {
    try {
      await markModerationNoticeRead(noticeId);
      setNotices((prev) =>
        prev.map((n) => (n.noticeId === noticeId ? { ...n, readByAuthor: true } : n)),
      );
    } catch {
      // Silently ignore retryable read state errors
    }
  };

  useEffect(() => {
    void loadMyComics();
  }, [author.authorId]);

  const openNewWorkPicker = () => {
    setErrorMsg(null);
    setShowComicForm(false);
    setActiveComicForEpisodes(null);
    setShowTypePicker(true);
  };

  const openEditComicForm = (comic: ComicWork) => {
    setEditingComic(comic);
    setTitle(comic.title);
    setSynopsis(comic.synopsis);
    setGenre(comic.genre);
    setCoverUrl(comic.coverUrl);
    setCoverNotice(null);
    setStatus(comic.status);
    setIsMature(Boolean(comic.isMature));
    setTags(comic.tags ?? []);
    setErrorMsg(null);
    setShowComicForm(true);
    setActiveComicForEpisodes(null);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setCoverNotice(null);
    setUploadingCover(true);
    try {
      const result = await compressCover9x16File(file);
      setCoverUrl(result.dataUrl);
      if (result.isNearNineBySixteen) {
        setCoverNotice(
          `Portada ajustada a formato celular 9:16 (original ${result.originalWidth}×${result.originalHeight} px).`,
        );
      } else {
        setCoverNotice(
          `Tu imagen (${result.originalWidth}×${result.originalHeight} px) fue encuadrada al centro en 9:16 para celulares.`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos procesar la portada.');
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleSaveComic = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavingComic(true);
    try {
      await saveComic({
        comicId: editingComic?.comicId,
        author,
        title,
        synopsis,
        genre,
        format: editingComic?.format ?? 'comicart',
        status: editingComic?.isBlocked ? 'draft' : status,
        previousStatus: editingComic?.status,
        coverUrl,
        isMature,
        tags,
      });
      setShowComicForm(false);
      await loadMyComics();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar la obra. Verifica los campos.',
      );
    } finally {
      setSavingComic(false);
    }
  };

  const handleDeleteComic = async (comicId: string) => {
    setErrorMsg(null);
    try {
      await removeComic(comicId);
      setConfirmDeleteComicId(null);
      await loadMyComics();
    } catch {
      setErrorMsg('No pudimos eliminar la obra.');
    }
  };

  const openEpisodesPanel = async (comic: ComicWork) => {
    setActiveComicForEpisodes(comic);
    setShowComicForm(false);
    setLoadingEpisodes(true);
    setErrorMsg(null);
    try {
      const list = await fetchComicEpisodes(comic.comicId, true);
      setEpisodes(list);
      const maxNum = list.reduce((acc, ep) => Math.max(acc, ep.number), 0);
      setEpNumber(maxNum + 1);
      setEpTitle('');
      setEpNotes('');
      setEpUrlsText('');
      setEpBody('');
      setEpAlignment('left');
      setEpPanels([]);
    } catch {
      setErrorMsg('No pudimos cargar los capítulos.');
    } finally {
      setLoadingEpisodes(false);
    }
  };

  const handleEpPanelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setUploadingEpPanels(true);
    try {
      const remaining = Math.max(0, LIMITS.maxPanelsPerEpisode - epPanels.length);
      if (remaining === 0) {
        setErrorMsg(`Máximo ${LIMITS.maxPanelsPerEpisode} paneles 9:16 por capítulo.`);
        return;
      }
      const files = Array.from(fileList).slice(0, remaining);
      const nextItems: DraftPanelItem[] = [];
      for (const file of files) {
        const result = await compressPanel9x16File(file);
        nextItems.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          imageUrl: result.dataUrl,
          caption: '',
          originalWidth: result.originalWidth,
          originalHeight: result.originalHeight,
          isNearNineBySixteen: result.isNearNineBySixteen,
        });
      }
      setEpPanels((prev) => [...prev, ...nextItems].slice(0, LIMITS.maxPanelsPerEpisode));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Usa imágenes JPG o PNG en formato 9:16.',
      );
    } finally {
      setUploadingEpPanels(false);
      if (epPanelInputRef.current) epPanelInputRef.current.value = '';
    }
  };

  const moveEpPanel = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= epPanels.length) return;
    setEpPanels((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComicForEpisodes) return;
    setErrorMsg(null);
    setSavingEp(true);
    try {
      let created: ComicEpisode;
      if (activeComicForEpisodes.format === 'text') {
        if (epBody.trim().length < 10) {
          throw new Error('Escribe al menos unas líneas en el capítulo antes de guardar.');
        }
        created = await addComicEpisode({
          comicId: activeComicForEpisodes.comicId,
          authorId: author.authorId,
          number: epNumber,
          title: epTitle,
          notes: epNotes,
          body: epBody.trim(),
          alignment: epAlignment,
          pageUrls: [],
          currentEpisodeCount: episodes.length,
          comicTitle: activeComicForEpisodes.title,
          comicStatus: activeComicForEpisodes.status,
          coverUrl: activeComicForEpisodes.coverUrl,
          authorName: author.displayName,
          authorHandle: author.handle,
        });
      } else if (epPanels.length > 0) {
        created = await addComicArtEpisodeWithPanels({
          comicId: activeComicForEpisodes.comicId,
          authorId: author.authorId,
          number: epNumber,
          title: epTitle,
          notes: epNotes,
          panels: epPanels,
          currentEpisodeCount: episodes.length,
          comicTitle: activeComicForEpisodes.title,
          comicStatus: activeComicForEpisodes.status,
          coverUrl: activeComicForEpisodes.coverUrl,
          authorName: author.displayName,
          authorHandle: author.handle,
        });
      } else {
        const urls = epUrlsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        created = await addComicEpisode({
          comicId: activeComicForEpisodes.comicId,
          authorId: author.authorId,
          number: epNumber,
          title: epTitle,
          notes: epNotes,
          pageUrls: urls,
          currentEpisodeCount: episodes.length,
          comicTitle: activeComicForEpisodes.title,
          comicStatus: activeComicForEpisodes.status,
          coverUrl: activeComicForEpisodes.coverUrl,
          authorName: author.displayName,
          authorHandle: author.handle,
        });
      }
      const updated = [...episodes, created].sort((a, b) => a.number - b.number);
      setEpisodes(updated);
      setEpNumber(created.number + 1);
      setEpTitle('');
      setEpNotes('');
      setEpUrlsText('');
      setEpBody('');
      setEpAlignment('left');
      setEpPanels([]);
      setComics((prev) =>
        prev.map((c) =>
          c.comicId === activeComicForEpisodes.comicId
            ? { ...c, episodeCount: updated.length }
            : c,
        ),
      );
      setActiveComicForEpisodes((prev) =>
        prev ? { ...prev, episodeCount: updated.length } : null,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar el capítulo. Revisa los campos e intenta de nuevo.',
      );
    } finally {
      setSavingEp(false);
    }
  };

  const handleDeleteEpisode = async (ep: ComicEpisode) => {
    if (!activeComicForEpisodes) return;
    setErrorMsg(null);
    const epReads = Math.max(0, ep.readsCount ?? 0);
    const currentComicReads = Math.max(0, activeComicForEpisodes.readsCount ?? 0);
    const nextComicReads = Math.max(0, currentComicReads - epReads);
    try {
      await removeComicEpisode(
        activeComicForEpisodes.comicId,
        ep.episodeId,
        episodes.length,
        epReads,
        currentComicReads,
      );
      const next = episodes.filter((item) => item.episodeId !== ep.episodeId);
      setEpisodes(next);
      setComics((prev) =>
        prev.map((c) =>
          c.comicId === activeComicForEpisodes.comicId
            ? { ...c, episodeCount: next.length, readsCount: nextComicReads }
            : c,
        ),
      );
      setActiveComicForEpisodes((prev) =>
        prev ? { ...prev, episodeCount: next.length, readsCount: nextComicReads } : null,
      );
    } catch {
      setErrorMsg('No pudimos eliminar el capítulo.');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    onSignedOut();
  };

  if (activeEditorFormat === 'text') {
    return (
      <TextStoryEditorView
        author={author}
        onCancel={() => setActiveEditorFormat(null)}
        onSaved={() => {
          setActiveEditorFormat(null);
          void loadMyComics();
        }}
      />
    );
  }

  if (activeEditorFormat === 'comicart') {
    return (
      <ComicArtStudioEditorView
        author={author}
        onCancel={() => setActiveEditorFormat(null)}
        onSaved={() => {
          setActiveEditorFormat(null);
          void loadMyComics();
        }}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#090B14]/88 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Inicio</span>
          </button>

          <h1 className="font-display text-base font-bold truncate">Perfil de autor</h1>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onEditProfile}
              aria-label="Editar perfil de autor"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#D4DAEE] hover:text-white hover:bg-[#191F36] transition-colors cursor-pointer"
            >
              <UserCog className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Cerrar sesión"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#D4DAEE] hover:text-[#FF7B85] hover:bg-[#191F36] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 pb-safe flex flex-col gap-6">
        {/* Author header */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#F4C96B]/18">
          <div className="min-w-0">
            <p className="text-xs text-[#B0B7CF]">@{author.handle} · Autor</p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
              {author.displayName}
            </h2>
            {author.bio && (
              <p className="text-sm text-[#C9CFE6] mt-1 line-clamp-2 max-w-lg">{author.bio}</p>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCatalog}
              className="min-h-[44px] px-4 rounded-xl bg-[#111526] hover:bg-[#191F36] text-sm font-medium text-[#F9F4E8] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>Catálogo</span>
            </button>
            <button
              type="button"
              onClick={openNewWorkPicker}
              className="min-h-[44px] px-4 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-sm font-bold text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva obra</span>
            </button>
          </div>
        </section>

        <AuthorBankSection authorId={author.authorId} />

        {notices.length > 0 && (
          <section className="flex flex-col gap-3" aria-label="Avisos de moderación">
            {notices.map((notice) => {
              const isBlockedNotice = notice.severity === 'blocked';
              const isUrgent = notice.severity === 'urgent';
              return (
                <div
                  key={notice.noticeId}
                  className={`p-4 rounded-2xl border flex flex-col gap-2 ${
                    isBlockedNotice
                      ? 'bg-[#1F0D12] border-[#DC323C]/55 text-[#FFD2D6]'
                      : isUrgent
                        ? 'bg-[#22160D] border-[#F59E0B]/50 text-[#FDE68A]'
                        : 'bg-[#161B2E] border-[#F4C96B]/35 text-[#F9F4E8]'
                  } ${notice.readByAuthor ? 'opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2 min-w-0">
                      {isBlockedNotice ? (
                        <Ban className="w-4 h-4 text-[#FF5A65] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isUrgent ? 'text-[#F59E0B]' : 'text-[#F4C96B]'
                          }`}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold">
                          {isBlockedNotice
                            ? 'Bloqueo de obra'
                            : isUrgent
                              ? 'Advertencia urgente'
                              : 'Aviso preventivo'}{' '}
                          · {notice.reasonCategory}
                        </p>
                        {notice.comicTitle && (
                          <p className="text-[11px] opacity-85 truncate">
                            Obra afectada: {notice.comicTitle}
                          </p>
                        )}
                      </div>
                    </div>

                    {!notice.readByAuthor ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkNoticeRead(notice.noticeId)}
                        className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Marcar como leído</span>
                      </button>
                    ) : (
                      <span className="text-[11px] opacity-65 shrink-0">Leído</span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed whitespace-pre-wrap">{notice.message}</p>
                </div>
              );
            })}
          </section>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="p-3.5 rounded-xl bg-[#DC323C]/12 border border-[#DC323C]/40 text-sm text-[#FFB3B9]"
          >
            {errorMsg}
          </p>
        )}

        {/* Create / Edit Comic Form (9:16 mobile size enforced) */}
        {showComicForm && (
          <section className="rounded-2xl bg-[#111526] p-5 sm:p-6 border border-[#F4C96B]/18">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="font-display text-xl font-bold">
                  {editingComic ? 'Editar obra' : 'Subir nueva obra'}
                </h3>
                <p className="text-xs text-[#B0B7CF]">Formato obligatorio para celular: 9:16</p>
              </div>
              <button
                type="button"
                onClick={() => setShowComicForm(false)}
                className="min-h-[40px] px-3 text-xs font-medium text-[#B0B7CF] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveComic(e)}
              className="flex flex-col gap-4"
              noValidate
            >
              <div className="flex flex-col sm:flex-row gap-5">
                {/* 9:16 cover upload + live preview */}
                <div className="flex flex-col items-center sm:items-start gap-2.5 shrink-0">
                  <div className="w-36 aspect-[9/16] rounded-xl overflow-hidden bg-[#090B14] border border-dashed border-white/25 flex items-center justify-center relative">
                    <CoverArtwork
                      src={coverUrl}
                      alt="Vista previa 9:16"
                      title={title || 'Portada 9:16'}
                      author={author.displayName}
                      genre={genre}
                    />
                  </div>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleCoverUpload(e)}
                    className="hidden"
                    id="comic-cover-file"
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="w-36 min-h-[42px] px-3 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{uploadingCover ? 'Ajustando...' : 'Subir 9:16'}</span>
                  </button>
                </div>

                <div className="flex-1 flex flex-col gap-4 min-w-0">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="comic-title" className="text-sm font-medium">
                      Título de la obra *
                    </label>
                    <input
                      id="comic-title"
                      type="text"
                      required
                      minLength={LIMITS.titleMin}
                      maxLength={LIMITS.titleMax}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ej. Crónicas del Eclipse"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="comic-genre" className="text-sm font-medium">
                        Género *
                      </label>
                      <select
                        id="comic-genre"
                        value={genre}
                        onChange={(e) => setGenre(e.target.value as ComicGenre)}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] focus:outline-none focus:border-[#DC323C]"
                      >
                        {COMIC_GENRES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="comic-status" className="text-sm font-medium">
                        Visibilidad *
                      </label>
                      <select
                        id="comic-status"
                        value={editingComic?.isBlocked ? 'draft' : status}
                        disabled={Boolean(editingComic?.isBlocked)}
                        onChange={(e) => setStatus(e.target.value as ComicStatus)}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] focus:outline-none focus:border-[#DC323C] disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="published" disabled={Boolean(editingComic?.isBlocked)}>
                          Publicado en el catálogo
                        </option>
                        <option value="draft">Guardar como borrador</option>
                      </select>
                      {editingComic?.isBlocked && (
                        <p className="text-[11px] text-[#FF7B85] leading-snug">
                          Esta obra está bloqueada temporalmente y no puede republicarse hasta su
                          revisión.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="comic-cover" className="text-xs font-medium text-[#D4DAEE]">
                      O pega una URL de portada 9:16 (https:// · 1080 × 1920 px recomendado)
                    </label>
                    <input
                      id="comic-cover"
                      type="url"
                      value={coverUrl.startsWith('data:') ? '' : coverUrl}
                      onChange={(e) => {
                        setCoverNotice(null);
                        setCoverUrl(e.target.value);
                      }}
                      placeholder="https://ejemplo.com/mi-portada-9x16.jpg"
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C]"
                    />
                    {coverNotice && (
                      <p className="text-xs text-[#D4DAEE] leading-snug">{coverNotice}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="comic-synopsis" className="text-sm font-medium">
                    Sinopsis *
                  </label>
                  <span className="text-xs text-[#8C94B0] tabular-nums">
                    {synopsis.length}/{LIMITS.synopsisMax}
                  </span>
                </div>
                <textarea
                  id="comic-synopsis"
                  required
                  rows={4}
                  minLength={LIMITS.synopsisMin}
                  maxLength={LIMITS.synopsisMax}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Resume la premisa de tu historia para atrapar a tus lectores..."
                  className="w-full p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] resize-none"
                />
              </div>

              <TagsAndMatureFields
                isMature={isMature}
                onChangeMature={setIsMature}
                tags={tags}
                onChangeTags={setTags}
              />

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowComicForm(false)}
                  className="min-h-[48px] px-5 rounded-xl bg-[#191F36] text-sm font-medium text-[#F9F4E8] hover:bg-[#222A46] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingComic}
                  className="min-h-[48px] px-6 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-60 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {savingComic
                    ? 'Guardando...'
                    : editingComic
                      ? 'Guardar cambios'
                      : status === 'published'
                        ? 'Publicar obra'
                        : 'Guardar borrador'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Episodes Manager */}
        {activeComicForEpisodes && (
          <section className="rounded-2xl bg-[#111526] p-5 sm:p-6 border border-[#F4C96B]/18 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[#B0B7CF]">Capítulos (formato celular 9:16)</p>
                <h3 className="font-display text-xl font-bold truncate">
                  {activeComicForEpisodes.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveComicForEpisodes(null)}
                className="min-h-[40px] px-3 text-xs font-medium text-[#B0B7CF] hover:text-white cursor-pointer shrink-0"
              >
                Cerrar
              </button>
            </div>

            {loadingEpisodes ? (
              <p className="text-sm text-[#B0B7CF]">Cargando capítulos...</p>
            ) : episodes.length === 0 ? (
              <p className="text-sm text-[#B0B7CF]">
                Aún no hay capítulos agregados. Añade el capítulo 1 aquí abajo.
              </p>
            ) : (
              <div className="divide-y divide-[#F4C96B]/15">
                {episodes.map((ep) => (
                  <div
                    key={ep.episodeId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        <span className="text-[#B0B7CF] tabular-nums mr-2">#{ep.number}</span>
                        {ep.title}
                      </p>
                      <p className="text-xs text-[#B0B7CF] tabular-nums">
                        {(ep.panelCount ?? 0) > 0
                          ? `${ep.panelCount} ${ep.panelCount === 1 ? 'panel 9:16' : 'paneles 9:16'}`
                          : ep.pageUrls.length > 0
                            ? `${ep.pageUrls.length} ${ep.pageUrls.length === 1 ? 'página 9:16' : 'páginas 9:16'}`
                            : ep.body
                              ? `${ep.body.trim().split(/\s+/).length} palabras`
                              : 'Sin contenido aún'}
                        {' · '}
                        {formatCompactCount(ep.readsCount ?? 0)} lect.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEpisode(ep)}
                      aria-label={`Eliminar capítulo ${ep.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#B0B7CF] hover:text-[#FF7B85] hover:bg-white/5 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => void handleAddEpisode(e)}
              className="pt-4 border-t border-[#F4C96B]/18 flex flex-col gap-3.5"
            >
              <h4 className="font-display text-base font-bold">
                {activeComicForEpisodes.format === 'text'
                  ? 'Añadir capítulo de texto'
                  : 'Añadir capítulo (paneles 9:16 JPG/PNG)'}
              </h4>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1 flex flex-col gap-1">
                  <label htmlFor="ep-number" className="text-xs font-medium text-[#D4DAEE]">
                    Número
                  </label>
                  <input
                    id="ep-number"
                    type="number"
                    min={LIMITS.episodeNumberMin}
                    max={LIMITS.episodeNumberMax}
                    value={epNumber}
                    onChange={(e) => setEpNumber(Number(e.target.value) || 1)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm tabular-nums text-[#F9F4E8] focus:outline-none focus:border-[#DC323C]"
                  />
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <label htmlFor="ep-title" className="text-xs font-medium text-[#D4DAEE]">
                    Título del capítulo *
                  </label>
                  <input
                    id="ep-title"
                    type="text"
                    required
                    minLength={LIMITS.titleMin}
                    maxLength={LIMITS.titleMax}
                    value={epTitle}
                    onChange={(e) => setEpTitle(e.target.value)}
                    placeholder="El despertar"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C]"
                  />
                </div>
              </div>

              {activeComicForEpisodes.format === 'text' ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="ep-body" className="text-xs font-medium text-[#D4DAEE]">
                      Texto del capítulo * (**negrita**, *cursiva*, __subrayado__ · «-» → «—»)
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      {(
                        [
                          { val: 'left', icon: AlignLeft, label: 'Izquierda' },
                          { val: 'center', icon: AlignCenter, label: 'Centrar' },
                          { val: 'right', icon: AlignRight, label: 'Derecha' },
                        ] as const
                      ).map(({ val, icon: Icon, label }) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setEpAlignment(val)}
                          aria-label={label}
                          className={`min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                            epAlignment === val
                              ? 'bg-[#F4C96B] text-[#090B14]'
                              : 'bg-[#090B14] text-[#B0B7CF] hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    id="ep-body"
                    rows={8}
                    required
                    maxLength={LIMITS.episodeBodyMax}
                    value={epBody}
                    onChange={(e) => {
                      const el = e.currentTarget;
                      const nextVal = el.value.replace(/-/g, '—');
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      setEpBody(nextVal);
                      if (nextVal !== el.value) {
                        window.requestAnimationFrame(() => {
                          el.setSelectionRange(start, end);
                        });
                      }
                    }}
                    placeholder="Escribe el contenido de tu capítulo... Al usar «-» se convertirá en «—»."
                    className={`w-full p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B] leading-relaxed resize-y ${
                      epAlignment === 'center'
                        ? 'text-center'
                        : epAlignment === 'right'
                          ? 'text-right'
                          : 'text-left'
                    }`}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <input
                    ref={epPanelInputRef}
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    multiple
                    onChange={(e) => void handleEpPanelUpload(e)}
                    className="hidden"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#D4DAEE]">
                      Paneles 9:16 (JPG/PNG · máx. {LIMITS.maxPanelsPerEpisode})
                    </span>
                    <button
                      type="button"
                      onClick={() => epPanelInputRef.current?.click()}
                      disabled={uploadingEpPanels || epPanels.length >= LIMITS.maxPanelsPerEpisode}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#191F36] hover:bg-[#222A46] disabled:opacity-50 text-xs font-semibold text-[#F9F4E8] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4 text-[#F4C96B]" />
                      <span>{uploadingEpPanels ? 'Procesando...' : 'Subir paneles 9:16'}</span>
                    </button>
                  </div>

                  {epPanels.length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar">
                      {epPanels.map((p, idx) => (
                        <div key={p.localId} className="w-24 shrink-0 flex flex-col gap-1.5">
                          <div className="relative aspect-[9/16] rounded-lg overflow-hidden bg-[#090B14] ring-1 ring-[#F4C96B]/25">
                            <img
                              src={p.imageUrl}
                              alt={`Panel ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-1 left-1 text-[10px] font-bold bg-black/75 text-[#F9F4E8] px-1.5 py-0.5 rounded tabular-nums">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEpPanels((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Quitar panel ${idx + 1}`}
                              className="absolute top-1 right-1 w-6 h-6 rounded bg-black/75 text-[#FF7B85] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => moveEpPanel(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Mover a la izquierda"
                              className="flex-1 min-h-[28px] rounded bg-[#090B14] disabled:opacity-30 text-[#D4DAEE] flex items-center justify-center cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveEpPanel(idx, 1)}
                              disabled={idx === epPanels.length - 1}
                              aria-label="Mover a la derecha"
                              className="flex-1 min-h-[28px] rounded bg-[#090B14] disabled:opacity-30 text-[#D4DAEE] flex items-center justify-center cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {epPanels.length === 0 && (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="ep-urls" className="text-[11px] text-[#B0B7CF]">
                        O pega URLs de páginas 9:16 (opcional, una por línea, https://)
                      </label>
                      <textarea
                        id="ep-urls"
                        rows={2}
                        value={epUrlsText}
                        onChange={(e) => setEpUrlsText(e.target.value)}
                        placeholder="https://ejemplo.com/pagina-1-9x16.jpg"
                        className="w-full p-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] resize-none"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="ep-notes" className="text-xs font-medium text-[#D4DAEE]">
                  Nota del autor (opcional)
                </label>
                <textarea
                  id="ep-notes"
                  rows={2}
                  maxLength={LIMITS.episodeNotesMax}
                  value={epNotes}
                  onChange={(e) => setEpNotes(e.target.value)}
                  placeholder="Comparte un mensaje para tus lectores..."
                  className="w-full p-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#DC323C] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingEp}
                className="min-h-[48px] px-5 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-60 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                {savingEp ? 'Publicando capítulo...' : 'Guardar capítulo'}
              </button>
            </form>
          </section>
        )}

        {/* Author's Works List — every published work has TWO prominent buttons: Editar & Impulsar */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Mis obras (9:16)</h3>
            <span className="text-xs text-[#B0B7CF] tabular-nums">{comics.length}</span>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="h-32 rounded-xl bg-[#111526] animate-pulse" />
              ))}
            </div>
          ) : comics.length === 0 ? (
            <div className="rounded-2xl bg-[#111526] p-8 text-center">
              <p className="font-display text-lg font-bold mb-1">Aún no has publicado obras</p>
              <p className="text-sm text-[#B0B7CF] mb-5">
                Sube tu primer cómic en formato vertical para celular (9:16) para aparecer en el
                catálogo.
              </p>
              <button
                type="button"
                onClick={openNewWorkPicker}
                className="min-h-[48px] px-6 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-sm font-bold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Publicar mi primera obra</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[#F4C96B]/15">
              {comics.map((comic) => (
                <article key={comic.comicId} className="py-5 flex gap-4 items-start">
                  <button
                    type="button"
                    onClick={() => onPreviewComic(comic)}
                    className="w-20 aspect-[9/16] rounded-lg overflow-hidden bg-[#111526] shrink-0 cursor-pointer ring-1 ring-[#F4C96B]/22"
                  >
                    <CoverArtwork
                      src={comic.coverUrl}
                      alt={comic.title}
                      title={comic.title}
                      author={comic.authorName}
                      genre={comic.genre}
                    />
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h4 className="font-display text-base sm:text-lg font-bold leading-snug truncate">
                        {comic.title}
                      </h4>
                      {isComicActivelyFeatured(comic) && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#F4C96B] shrink-0">
                          <Star className="w-3 h-3 fill-current" />
                          {(() => {
                            const days = getRemainingBoostDays(comic);
                            return days ? `Impulsada · ${days}d` : 'Destacada';
                          })()}
                        </span>
                      )}
                      {comic.isBlocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#FF5A65] shrink-0">
                          <Ban className="w-3 h-3" />
                          Bloqueada
                        </span>
                      )}
                      {comic.isMature && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#FF7B85] shrink-0">
                          <ShieldAlert className="w-3 h-3" />
                          +18
                        </span>
                      )}
                    </div>
                    {comic.isBlocked && comic.blockedReason && (
                      <p className="text-[11px] text-[#FFB3B9] bg-[#DC323C]/12 px-2.5 py-1.5 rounded-lg leading-snug">
                        Motivo: {comic.blockedReason}
                      </p>
                    )}
                    <p className="text-xs text-[#B0B7CF] tabular-nums">
                      {comic.isBlocked
                        ? 'Bloqueada'
                        : comic.status === 'published'
                          ? 'Publicado'
                          : 'Borrador'}{' '}
                      · {comic.genre} · {comic.format === 'text' ? 'Solo texto' : 'ComicArt 9:16'} ·{' '}
                      {comic.episodeCount} {comic.episodeCount === 1 ? 'capítulo' : 'capítulos'}
                    </p>
                    {/* 3 key Wattpad-style reading metrics */}
                    <p className="text-[11px] text-[#F4C96B] inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        {formatCompactCount(comic.readsCount ?? 0)} lecturas
                      </span>
                      <span className="text-[#B0B7CF]">·</span>
                      <span className="text-[#D4DAEE]">
                        {formatCompactCount(comic.uniqueReadersCount ?? 0)} únicos
                      </span>
                      <span className="text-[#B0B7CF]">·</span>
                      <span className="text-[#D4DAEE]">
                        {formatCompactCount(comic.engagedReadersCount ?? 0)} comprometidos
                      </span>
                    </p>
                    <p className="text-xs text-[#C9CFE6] line-clamp-2 leading-relaxed">
                      {comic.synopsis}
                    </p>
                    {comic.tags && comic.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {comic.tags.slice(0, 4).map((tag) => (
                          <span key={tag} className="text-[11px] text-[#8C94B0]">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Primary TWO buttons required on every published work: Editar & Impulsar */}
                    <div className="grid grid-cols-2 gap-2 pt-2 max-w-xs">
                      <button
                        type="button"
                        onClick={() => openEditComicForm(comic)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#F9F4E8] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBoostTargetComic(comic)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        <span>Impulsar</span>
                      </button>
                    </div>

                    {/* Secondary management links */}
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void openEpisodesPanel(comic)}
                        className="text-xs text-[#D4DAEE] hover:text-white inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Gestionar capítulos</span>
                      </button>

                      {confirmDeleteComicId === comic.comicId ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteComic(comic.comicId)}
                            className="text-xs font-bold text-[#FF7B85] cursor-pointer min-h-[36px]"
                          >
                            Confirmar eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteComicId(null)}
                            className="text-xs text-[#B0B7CF] cursor-pointer min-h-[36px]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteComicId(comic.comicId)}
                          className="text-xs text-[#B0B7CF] hover:text-[#FF7B85] inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="pt-4">
          <WompiSupportButton />
        </div>
      </main>

      {showTypePicker && (
        <WorkTypePickerModal
          onSelect={(format) => {
            setShowTypePicker(false);
            setActiveEditorFormat(format);
          }}
          onClose={() => setShowTypePicker(false)}
        />
      )}

      {boostTargetComic && (
        <BoostWorkModal comic={boostTargetComic} onClose={() => setBoostTargetComic(null)} />
      )}
    </div>
  );
}
