import { useState } from 'react';
import { Hash, Plus, ShieldAlert, X } from 'lucide-react';
import { LIMITS } from '../types';
import { normalizeTag } from '../utils/discoveryAlgorithm';

const SUGGESTED_TAGS = [
  'misterio',
  'romance',
  'distopia',
  'magia',
  'fantasiaoscura',
  'drama',
  'accion',
  'giro',
  'sobrenatural',
  'cyberpunk',
];

interface TagsAndMatureFieldsProps {
  isMature: boolean;
  onChangeMature: (val: boolean) => void;
  tags: string[];
  onChangeTags: (tags: string[]) => void;
}

export function TagsAndMatureFields({
  isMature,
  onChangeMature,
  tags,
  onChangeTags,
}: TagsAndMatureFieldsProps) {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (clean.length < LIMITS.tagMin) return;
    if (tags.includes(clean)) {
      setDraft('');
      return;
    }
    if (tags.length >= LIMITS.maxTagsPerWork) return;
    onChangeTags([...tags, clean]);
    setDraft('');
  };

  const removeTag = (target: string) => {
    onChangeTags(tags.filter((t) => t !== target));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  const availableSuggestions = SUGGESTED_TAGS.filter((t) => !tags.includes(t)).slice(0, 6);

  return (
    <div className="flex flex-col gap-4 pt-2 border-t border-[#F4C96B]/12">
      {/* Hashtags section for internal discovery algorithm */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="vb-tags-input"
            className="text-xs font-medium text-[#D4DAEE] inline-flex items-center gap-1.5"
          >
            <Hash className="w-3.5 h-3.5 text-[#F4C96B]" />
            <span>Etiquetas (#) para el algoritmo</span>
          </label>
          <span className="text-[11px] text-[#8C94B0] tabular-nums">
            {tags.length}/{LIMITS.maxTagsPerWork}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <span
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-[#F4C96B] font-bold"
            >
              #
            </span>
            <input
              id="vb-tags-input"
              type="text"
              maxLength={LIMITS.tagMax + 1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={tags.length >= LIMITS.maxTagsPerWork}
              placeholder="Ej. magia, plotwist, misterio (Enter para añadir)"
              className="w-full min-h-[42px] pl-7 pr-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#7C84A0] focus:outline-none focus:border-[#F4C96B] disabled:opacity-50"
            />
          </div>
          <button
            type="button"
            onClick={() => addTag(draft)}
            disabled={tags.length >= LIMITS.maxTagsPerWork || normalizeTag(draft).length < LIMITS.tagMin}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#191F36] hover:bg-[#222A46] disabled:opacity-45 text-xs font-semibold text-[#F4C96B] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir</span>
          </button>
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4C96B]/12 text-[#F4C96B] text-xs font-medium"
              >
                <span>#{tag}</span>
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={`Quitar etiqueta #${tag}`}
                  className="hover:text-white cursor-pointer p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {availableSuggestions.length > 0 && tags.length < LIMITS.maxTagsPerWork && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8C94B0]">Sugeridas:</span>
            {availableSuggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => addTag(tag)}
                className="text-[11px] text-[#B0B7CF] hover:text-[#F4C96B] transition-colors cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Wattpad-style +18 Mature Content toggle */}
      <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#090B14]/85 border border-[#F4C96B]/18 cursor-pointer hover:border-[#DC323C]/50 transition-colors">
        <input
          type="checkbox"
          checked={isMature}
          onChange={(e) => onChangeMature(e.target.checked)}
          className="mt-0.5 h-5 w-5 rounded accent-[#DC323C] cursor-pointer shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <ShieldAlert
              className={`w-4 h-4 shrink-0 ${isMature ? 'text-[#DC323C]' : 'text-[#B0B7CF]'}`}
            />
            <span className="text-xs sm:text-sm font-semibold text-[#F9F4E8]">
              Contenido para adultos (+18)
            </span>
          </div>
          <p className="text-[11px] text-[#B0B7CF] leading-relaxed mt-0.5">
            Activa esta opción si tu obra contiene temas maduros, violencia explícita, lenguaje
            fuerte o situaciones dirigidas exclusivamente a mayores de 18 años.
          </p>
        </div>
      </label>
    </div>
  );
}
