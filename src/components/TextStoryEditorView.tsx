import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  ChevronDown,
  ChevronUp,
  Eye,
  Italic,
  PenLine,
  Sparkles,
  Underline,
  Upload,
} from 'lucide-react';
import { saveTextStoryBundle } from '../services/comicService';
import { compressCover9x16File } from '../utils/imageUtils';
import {
  COMIC_GENRES,
  LIMITS,
  type AuthorProfile,
  type ComicGenre,
  type ComicStatus,
  type ComicWork,
  type TextAlignment,
} from '../types';
import { CoverArtwork } from './CoverArtwork';
import { RichTextRenderer } from './RichTextRenderer';
import { RoyaltyDisclosureCard } from './RoyaltyDisclosureCard';
import { TagsAndMatureFields } from './TagsAndMatureFields';

interface TextStoryEditorViewProps {
  author: AuthorProfile;
  onCancel: () => void;
  onSaved: (work: ComicWork) => void;
}

export function TextStoryEditorView({
  author,
  onCancel,
  onSaved,
}: TextStoryEditorViewProps) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<ComicGenre>('Fantasía');
  const [synopsis, setSynopsis] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterBody, setChapterBody] = useState('');
  const [authorNote, setAuthorNote] = useState('');
  const [alignment, setAlignment] = useState<TextAlignment>('left');
  const [isMature, setIsMature] = useState(false);
  const [tags, setTags] = useState<string[]>([]);

  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [showFormatToolbar, setShowFormatToolbar] = useState(true);
  const [showDetails, setShowDetails] = useState(true);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const wordCount = chapterBody.trim()
    ? chapterBody.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));

  const wrapSelection = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = chapterBody.slice(start, end) || fallback;
    const next = chapterBody.slice(0, start) + before + selected + after + chapterBody.slice(end);
    setChapterBody(next.slice(0, LIMITS.episodeBodyMax));

    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertSceneBreak = () => {
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : chapterBody.length;
    const snippet = `\n\n✦\n\n`;
    const next = chapterBody.slice(0, pos) + snippet + chapterBody.slice(pos);
    setChapterBody(next.slice(0, LIMITS.episodeBodyMax));
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(pos + snippet.length, pos + snippet.length);
    });
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingCover(true);
    try {
      const result = await compressCover9x16File(file);
      setCoverUrl(result.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos cargar la portada.');
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleSave = async (status: ComicStatus) => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const saved = await saveTextStoryBundle({
        author,
        title,
        synopsis,
        genre,
        coverUrl,
        status,
        chapterTitle,
        chapterBody,
        alignment,
        authorNote,
        isMature,
        tags,
      });
      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar tu obra de texto. Revisa los campos obligatorios.',
      );
    } finally {
      setSaving(false);
    }
  };

  const alignClass =
    alignment === 'center'
      ? 'text-center'
      : alignment === 'right'
        ? 'text-right'
        : 'text-left';

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      {/* Wattpad-inspired top publishing bar */}
      <header className="sticky top-0 z-30 bg-[#090B14]/92 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] -ml-1 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-[#F4C96B] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Estudio</span>
          </button>

          <div className="min-w-0 text-center flex-1 px-1">
            <p className="text-xs font-semibold text-[#F9F4E8] truncate">
              {chapterTitle.trim() || 'Capítulo 1'}
            </p>
            <p className="text-[11px] text-[#B0B7CF] tabular-nums">
              {wordCount} {wordCount === 1 ? 'palabra' : 'palabras'} · ~{readingMinutes} min
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('draft')}
              className="min-h-[38px] px-3 rounded-lg bg-[#191F36] hover:bg-[#222A46] disabled:opacity-60 text-xs font-medium text-[#F9F4E8] cursor-pointer whitespace-nowrap"
            >
              Borrador
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('published')}
              className="min-h-[38px] px-3.5 rounded-lg vb-cta-primary disabled:opacity-60 text-xs font-bold text-[#FFF9EE] cursor-pointer whitespace-nowrap"
            >
              {saving ? '...' : 'Publicar'}
            </button>
          </div>
        </div>

        {/* Always-accessible toggle row + Write / Preview switch */}
        <div className="max-w-4xl mx-auto px-3 sm:px-6 pb-2 flex items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#D4DAEE] cursor-pointer select-none min-h-[30px]">
            <input
              type="checkbox"
              checked={showFormatToolbar}
              onChange={(e) => setShowFormatToolbar(e.target.checked)}
              className="h-4 w-4 rounded accent-[#F4C96B] cursor-pointer shrink-0"
            />
            <span>Mostrar barra de formato</span>
          </label>

          <div className="flex items-center gap-1 p-0.5 bg-[#111526] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setMode('write')}
              className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                mode === 'write' ? 'bg-[#191F36] text-[#F9F4E8]' : 'text-[#B0B7CF]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Escribir</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                mode === 'preview' ? 'bg-[#191F36] text-[#F4C96B]' : 'text-[#B0B7CF]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Vista</span>
            </button>
          </div>
        </div>

        {/* Sticky Formatting Toolbar (visible by default, toggleable via checkbox above) */}
        {showFormatToolbar && (
          <div className="max-w-4xl mx-auto px-3 sm:px-6 pb-2.5 overflow-x-auto no-scrollbar border-t border-[#F4C96B]/10 pt-2">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => wrapSelection('**', '**', 'negrita')}
                aria-label="Negrita"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#F9F4E8] flex items-center justify-center cursor-pointer"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('*', '*', 'cursiva')}
                aria-label="Cursiva"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#F9F4E8] flex items-center justify-center cursor-pointer"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('__', '__', 'subrayado')}
                aria-label="Subrayado"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#F9F4E8] flex items-center justify-center cursor-pointer"
              >
                <Underline className="w-4 h-4" />
              </button>

              <span className="h-5 w-[1px] bg-[#F4C96B]/18 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setAlignment('left')}
                aria-label="Alinear a la izquierda"
                className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                  alignment === 'left'
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF] hover:text-white'
                }`}
              >
                <AlignLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAlignment('center')}
                aria-label="Centrar texto"
                className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                  alignment === 'center'
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF] hover:text-white'
                }`}
              >
                <AlignCenter className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAlignment('right')}
                aria-label="Alinear a la derecha"
                className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                  alignment === 'right'
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF] hover:text-white'
                }`}
              >
                <AlignRight className="w-4 h-4" />
              </button>

              <span className="h-5 w-[1px] bg-[#F4C96B]/18 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={insertSceneBreak}
                aria-label="Insertar separador de escena"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#111526] hover:bg-[#191F36] text-[#F4C96B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Escena</span>
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-5 pb-safe flex flex-col gap-5">
        {errorMsg && (
          <p
            role="alert"
            className="p-3.5 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/45 text-sm text-[#FFB3B9]"
          >
            {errorMsg}
          </p>
        )}

        {/* Collapsible story details card */}
        <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/18 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            className="w-full min-h-[48px] px-4 sm:px-5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4C96B]">
                Ficha de la obra · Solo texto
              </p>
              <p className="text-xs text-[#B0B7CF] truncate">
                {title.trim() ? `${title} · ${genre}` : 'Título, género, sinopsis y portada 9:16'}
              </p>
            </div>
            {showDetails ? (
              <ChevronUp className="w-4 h-4 text-[#B0B7CF] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#B0B7CF] shrink-0" />
            )}
          </button>

          {showDetails && (
            <div className="px-4 sm:px-5 pb-5 pt-1 flex flex-col gap-4 border-t border-[#F4C96B]/12">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex flex-col items-center gap-2 shrink-0 pt-2">
                  <div className="w-24 aspect-[9/16] rounded-xl overflow-hidden bg-[#090B14] border border-dashed border-[#F4C96B]/30">
                    <CoverArtwork
                      src={coverUrl}
                      alt="Portada"
                      title={title || 'Obra'}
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
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="w-24 min-h-[34px] rounded-lg bg-[#191F36] text-[11px] font-medium text-[#F9F4E8] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{uploadingCover ? '...' : 'Portada'}</span>
                  </button>
                </div>

                <div className="flex-1 flex flex-col gap-3 pt-2 min-w-0">
                  <input
                    type="text"
                    maxLength={LIMITS.titleMax}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Título de la obra *"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                  />
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as ComicGenre)}
                    aria-label="Género"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] focus:outline-none focus:border-[#F4C96B]"
                  >
                    {COMIC_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    maxLength={LIMITS.synopsisMax}
                    value={synopsis}
                    onChange={(e) => setSynopsis(e.target.value)}
                    placeholder="Sinopsis breve para atrapar a tus lectores * (mín. 10 caracteres)"
                    className="w-full p-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B] resize-none"
                  />
                </div>
              </div>

              <TagsAndMatureFields
                isMature={isMature}
                onChangeMature={setIsMature}
                tags={tags}
                onChangeTags={setTags}
              />

              <RoyaltyDisclosureCard />
            </div>
          )}
        </section>

        {/* Wattpad-style clean distraction-free manuscript canvas */}
        <section className="flex-1 flex flex-col gap-4 rounded-2xl bg-[#0E1220]/90 border border-[#F4C96B]/14 p-5 sm:p-8 min-h-[55vh]">
          {mode === 'write' ? (
            <>
              <input
                type="text"
                maxLength={LIMITS.titleMax}
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="Título del capítulo 1..."
                className="w-full bg-transparent font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] placeholder:text-[#5E6684] focus:outline-none border-b border-[#F4C96B]/15 pb-3 text-center"
              />

              <textarea
                ref={textareaRef}
                value={chapterBody}
                maxLength={LIMITS.episodeBodyMax}
                onChange={(e) => {
                  const el = e.currentTarget;
                  const nextVal = el.value.replace(/-/g, '—');
                  const start = el.selectionStart;
                  const end = el.selectionEnd;
                  setChapterBody(nextVal);
                  if (nextVal !== el.value) {
                    window.requestAnimationFrame(() => {
                      if (textareaRef.current) {
                        textareaRef.current.setSelectionRange(start, end);
                      }
                    });
                  }
                }}
                placeholder="Empieza a escribir tu historia aquí... Al escribir «-» se convierte automáticamente en raya de diálogo «—»."
                className={`flex-1 w-full min-h-[340px] bg-transparent text-base sm:text-[17px] leading-[1.85] text-[#EDE8D8] placeholder:text-[#5E6684] focus:outline-none resize-none ${alignClass}`}
              />

              <div className="pt-4 border-t border-[#F4C96B]/12 flex flex-col gap-2">
                <label htmlFor="text-author-note" className="text-xs text-[#B0B7CF]">
                  Nota del autor al final del capítulo (opcional)
                </label>
                <input
                  id="text-author-note"
                  type="text"
                  maxLength={LIMITS.episodeNotesMax}
                  value={authorNote}
                  onChange={(e) => setAuthorNote(e.target.value)}
                  placeholder="Gracias por leer, ¿qué te pareció este inicio?"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/16 text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-6 max-w-xl mx-auto w-full">
              <div className="text-center border-b border-[#F4C96B]/18 pb-4">
                <p className="text-xs text-[#F4C96B] mb-1">{title || 'Vista previa'}</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8]">
                  {chapterTitle || 'Capítulo 1'}
                </h2>
              </div>
              {chapterBody.trim() ? (
                <RichTextRenderer text={chapterBody} alignment={alignment} />
              ) : (
                <p className="text-center text-sm text-[#8C94B0] py-12">
                  Todavía no has escrito texto en este capítulo.
                </p>
              )}
              {authorNote.trim() && (
                <div className="mt-4 pt-4 border-t border-[#F4C96B]/15 text-xs text-[#B0B7CF]">
                  <span className="font-semibold text-[#F4C96B]">Nota del autor: </span>
                  {authorNote}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
