import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import { saveComicArtBundle } from '../services/comicService';
import { compressPanel9x16File } from '../utils/imageUtils';
import {
  COMIC_GENRES,
  LIMITS,
  type AuthorProfile,
  type ComicGenre,
  type ComicStatus,
  type ComicWork,
  type DraftPanelItem,
} from '../types';
import { RoyaltyDisclosureCard } from './RoyaltyDisclosureCard';
import { TagsAndMatureFields } from './TagsAndMatureFields';

interface ComicArtStudioEditorViewProps {
  author: AuthorProfile;
  onCancel: () => void;
  onSaved: (work: ComicWork) => void;
}

export function ComicArtStudioEditorView({
  author,
  onCancel,
  onSaved,
}: ComicArtStudioEditorViewProps) {
  const [panels, setPanels] = useState<DraftPanelItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<ComicGenre>('Fantasía');
  const [synopsis, setSynopsis] = useState('');
  const [episodeTitle, setEpisodeTitle] = useState('');
  const [episodeNotes, setEpisodeNotes] = useState('');
  const [isMature, setIsMature] = useState(false);
  const [tags, setTags] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePanel = panels[selectedIndex] ?? null;

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remaining = LIMITS.maxPanelsPerEpisode - panels.length;
    if (remaining <= 0) {
      setErrorMsg(`Alcanzaste el máximo de ${LIMITS.maxPanelsPerEpisode} paneles por capítulo.`);
      return;
    }

    setErrorMsg(null);
    setUploadNotice(null);
    setUploading(true);

    const toProcess = files.slice(0, remaining);
    const skippedCount = files.length - toProcess.length;
    setUploadProgress({ done: 0, total: toProcess.length });

    const added: DraftPanelItem[] = [];
    let croppedCount = 0;

    try {
      for (let i = 0; i < toProcess.length; i += 1) {
        const file = toProcess[i];
        const result = await compressPanel9x16File(file);
        if (!result.isNearNineBySixteen) croppedCount += 1;
        added.push({
          localId: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
          imageUrl: result.dataUrl,
          caption: '',
          originalWidth: result.originalWidth,
          originalHeight: result.originalHeight,
          isNearNineBySixteen: result.isNearNineBySixteen,
        });
        setUploadProgress({ done: i + 1, total: toProcess.length });
      }

      if (added.length > 0) {
        setPanels((prev) => {
          const next = [...prev, ...added];
          setSelectedIndex(prev.length);
          return next;
        });
        const notices: string[] = [];
        if (croppedCount > 0) {
          notices.push(
            `${croppedCount} ${croppedCount === 1 ? 'imagen se ajustó' : 'imágenes se ajustaron'} al encuadre vertical 9:16 para celular.`,
          );
        }
        if (skippedCount > 0) {
          notices.push(
            `Solo se agregaron ${added.length} imágenes para respetar el límite de ${LIMITS.maxPanelsPerEpisode} paneles por capítulo.`,
          );
        }
        if (notices.length > 0) {
          setUploadNotice(notices.join(' '));
        }
      }
    } catch (err) {
      if (added.length > 0) {
        setPanels((prev) => {
          const next = [...prev, ...added];
          setSelectedIndex(prev.length);
          return next;
        });
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Solo se aceptan archivos JPG o PNG válidos en tamaño 9:16.',
      );
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void processFiles(e.target.files);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) void processFiles(e.dataTransfer.files);
  };

  const movePanel = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= panels.length) return;
    setPanels((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
    setSelectedIndex(target);
  };

  const removePanel = (index: number) => {
    setPanels((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setSelectedIndex((curr) => Math.max(0, Math.min(curr, next.length - 1)));
      return next;
    });
  };

  const updateActiveCaption = (caption: string) => {
    setPanels((prev) =>
      prev.map((item, idx) =>
        idx === selectedIndex
          ? { ...item, caption: caption.slice(0, LIMITS.panelCaptionMax) }
          : item,
      ),
    );
  };

  const handleSave = async (status: ComicStatus) => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const saved = await saveComicArtBundle({
        author,
        title,
        synopsis,
        genre,
        coverUrl: panels[0]?.imageUrl ?? '',
        status,
        episodeTitle,
        episodeNotes,
        panels,
        isMature,
        tags,
      });
      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar tu ComicArt. Verifica los campos y los paneles.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col">
      {/* TikTok Studio-inspired creator bar */}
      <header className="sticky top-0 z-30 bg-[#090B14]/92 backdrop-blur-md border-b border-[#F4C96B]/18">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] -ml-1 px-2 flex items-center gap-1.5 text-sm font-medium text-[#F9F4E8] hover:text-[#F4C96B] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Estudio</span>
          </button>

          <div className="text-center min-w-0">
            <p className="font-display text-sm font-bold tracking-wide text-[#F9F4E8] truncate">
              ComicArt Studio
            </p>
            <p className="text-[11px] text-[#F4C96B] tabular-nums">
              {panels.length}/{LIMITS.maxPanelsPerEpisode} paneles · 9:16 JPG/PNG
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
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-safe">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        {errorMsg && (
          <p
            role="alert"
            className="mb-5 p-3.5 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/45 text-sm text-[#FFB3B9]"
          >
            {errorMsg}
          </p>
        )}

        {uploadNotice && (
          <p className="mb-5 p-3 rounded-xl bg-[#F4C96B]/12 border border-[#F4C96B]/30 text-xs text-[#FFE5A6]">
            {uploadNotice}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT: TikTok Studio-style live 9:16 mobile phone preview */}
          <section className="lg:col-span-5 flex flex-col items-center gap-4">
            <div className="relative w-full max-w-[300px] aspect-[9/16] rounded-[32px] bg-[#06070D] border-[3px] border-[#1F2742] shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col">
              {activePanel ? (
                <>
                  <img
                    src={activePanel.imageUrl}
                    alt={`Panel ${selectedIndex + 1}`}
                    className="w-full h-full object-contain bg-[#06070D]"
                  />
                  {/* Minimal top overlay */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-medium text-[#F9F4E8] drop-shadow">
                    <span className="px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm tabular-nums">
                      Panel {selectedIndex + 1} / {panels.length}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm">
                      9:16
                    </span>
                  </div>

                  {/* Step arrows */}
                  {panels.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                        disabled={selectedIndex === 0}
                        aria-label="Panel anterior"
                        className="absolute left-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 disabled:opacity-25 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIndex((i) => Math.min(panels.length - 1, i + 1))
                        }
                        disabled={selectedIndex === panels.length - 1}
                        aria-label="Siguiente panel"
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 disabled:opacity-25 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}

                  {/* Bottom preview scrim mimicking TikTok Studio live feed caption */}
                  <div className="absolute bottom-0 left-0 right-0 p-4 pt-12 bg-gradient-to-t from-black/88 via-black/45 to-transparent text-left">
                    <p className="text-[11px] font-semibold text-[#F4C96B]">
                      @{author.handle}
                    </p>
                    <p className="font-display text-sm font-bold text-[#F9F4E8] truncate">
                      {title.trim() || 'Título de tu ComicArt'}
                    </p>
                    {activePanel.caption && (
                      <p className="text-xs text-[#E8E4DA] mt-1 line-clamp-2">
                        {activePanel.caption}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex-1 flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors ${
                    isDragging ? 'bg-[#191F36]' : 'bg-[#0C0F1C] hover:bg-[#111526]'
                  }`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-[#DC323C]/16 flex items-center justify-center text-[#FF6B73] mb-4">
                    <ImagePlus className="w-7 h-7" />
                  </div>
                  <p className="font-display text-base font-bold text-[#F9F4E8] mb-1">
                    Sube tus paneles 9:16
                  </p>
                  <p className="text-xs text-[#B0B7CF] leading-relaxed mb-4">
                    Solo imágenes JPG o PNG en formato vertical para celular (1080 × 1920 px).
                  </p>
                  <span className="min-h-[42px] px-4 rounded-xl vb-cta-primary text-xs font-bold text-[#FFF9EE] inline-flex items-center justify-center">
                    {uploading ? 'Procesando...' : 'Elegir archivos JPG / PNG'}
                  </span>
                </div>
              )}
            </div>

            {/* Active panel caption & order controls */}
            {activePanel && (
              <div className="w-full max-w-[340px] flex flex-col gap-2.5 rounded-2xl bg-[#111526] border border-[#F4C96B]/18 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#F4C96B] tabular-nums">
                    Panel {selectedIndex + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => movePanel(selectedIndex, -1)}
                      disabled={selectedIndex === 0}
                      aria-label="Mover antes"
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-[#191F36] disabled:opacity-30 text-[#F9F4E8] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePanel(selectedIndex, 1)}
                      disabled={selectedIndex === panels.length - 1}
                      aria-label="Mover después"
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-[#191F36] disabled:opacity-30 text-[#F9F4E8] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePanel(selectedIndex)}
                      aria-label="Quitar panel"
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-[#191F36] hover:bg-[#DC323C]/25 text-[#FF7B85] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={LIMITS.panelCaptionMax}
                  value={activePanel.caption}
                  onChange={(e) => updateActiveCaption(e.target.value)}
                  placeholder="Pie o diálogo opcional de este panel..."
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#090B14] border border-[#F4C96B]/16 text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>
            )}
          </section>

          {/* RIGHT: Panel sequence strip + Publication details */}
          <section className="lg:col-span-7 flex flex-col gap-5">
            {/* Panel timeline / filmstrip */}
            <div className="rounded-2xl bg-[#111526] border border-[#F4C96B]/18 p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F9F4E8]">
                    Secuencia de paneles (JPG / PNG)
                  </h2>
                  <p className="text-xs text-[#B0B7CF]">
                    El primer panel se usará también como portada 9:16 de la obra.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || panels.length >= LIMITS.maxPanelsPerEpisode}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#191F36] hover:bg-[#222A46] disabled:opacity-45 text-xs font-semibold text-[#F4C96B] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap tabular-nums"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {uploading && uploadProgress
                      ? `${uploadProgress.done}/${uploadProgress.total}...`
                      : 'Añadir'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {panels.map((panel, idx) => (
                  <button
                    key={panel.localId}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`relative w-16 aspect-[9/16] rounded-lg overflow-hidden shrink-0 cursor-pointer transition-all ${
                      idx === selectedIndex
                        ? 'ring-2 ring-[#F4C96B] scale-[1.03]'
                        : 'ring-1 ring-white/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={panel.imageUrl}
                      alt={`Miniatura ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white tabular-nums">
                      {idx + 1}
                    </span>
                  </button>
                ))}

                {panels.length < LIMITS.maxPanelsPerEpisode && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="w-16 aspect-[9/16] rounded-lg border border-dashed border-[#F4C96B]/35 bg-[#090B14] hover:bg-[#191F36] flex flex-col items-center justify-center gap-1 text-[#B0B7CF] shrink-0 cursor-pointer"
                    aria-label="Añadir más paneles"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span className="text-[10px]">+</span>
                  </button>
                )}
              </div>
            </div>

            {/* Metadata form */}
            <div className="rounded-2xl bg-[#111526] border border-[#F4C96B]/18 p-4 sm:p-5 flex flex-col gap-4">
              <h2 className="font-display text-base font-bold text-[#F9F4E8]">
                Detalles de publicación
              </h2>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="ca-title" className="text-xs font-medium text-[#D4DAEE]">
                  Título del ComicArt *
                </label>
                <input
                  id="ca-title"
                  type="text"
                  maxLength={LIMITS.titleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Sombras en el Distrito 9"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ca-genre" className="text-xs font-medium text-[#D4DAEE]">
                    Género *
                  </label>
                  <select
                    id="ca-genre"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as ComicGenre)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] focus:outline-none focus:border-[#F4C96B]"
                  >
                    {COMIC_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ca-ep-title" className="text-xs font-medium text-[#D4DAEE]">
                    Título del capítulo 1 *
                  </label>
                  <input
                    id="ca-ep-title"
                    type="text"
                    maxLength={LIMITS.titleMax}
                    value={episodeTitle}
                    onChange={(e) => setEpisodeTitle(e.target.value)}
                    placeholder="Prólogo"
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="ca-synopsis" className="text-xs font-medium text-[#D4DAEE]">
                    Descripción / Sinopsis *
                  </label>
                  <span className="text-[11px] text-[#8C94B0] tabular-nums">
                    {synopsis.length}/{LIMITS.synopsisMax}
                  </span>
                </div>
                <textarea
                  id="ca-synopsis"
                  rows={3}
                  maxLength={LIMITS.synopsisMax}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Describe brevemente la historia que vivirán los lectores..."
                  className="w-full p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B] resize-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="ca-notes" className="text-xs font-medium text-[#D4DAEE]">
                  Nota del autor (opcional)
                </label>
                <input
                  id="ca-notes"
                  type="text"
                  maxLength={LIMITS.episodeNotesMax}
                  value={episodeNotes}
                  onChange={(e) => setEpisodeNotes(e.target.value)}
                  placeholder="Agradecimientos o fecha del próximo capítulo"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>

              <TagsAndMatureFields
                isMature={isMature}
                onChangeMature={setIsMature}
                tags={tags}
                onChangeTags={setTags}
              />

              <RoyaltyDisclosureCard />

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('draft')}
                  className="min-h-[50px] px-4 rounded-xl bg-[#191F36] hover:bg-[#222A46] disabled:opacity-60 text-sm font-semibold text-[#F9F4E8] cursor-pointer"
                >
                  Guardar borrador
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('published')}
                  className="min-h-[50px] px-4 rounded-xl vb-cta-primary disabled:opacity-60 text-sm font-bold text-[#FFF9EE] cursor-pointer"
                >
                  {saving ? 'Publicando...' : 'Publicar ComicArt'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
