import { BookText, Smartphone, X } from 'lucide-react';
import type { WorkFormat } from '../types';

interface WorkTypePickerModalProps {
  onSelect: (format: WorkFormat) => void;
  onClose: () => void;
}

export function WorkTypePickerModal({ onSelect, onClose }: WorkTypePickerModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-type-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/22 p-6 pb-safe flex flex-col gap-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="work-type-picker-title"
              className="font-display text-xl sm:text-2xl font-bold text-[#F9F4E8]"
            >
              ¿Qué vas a crear?
            </h2>
            <p className="text-xs sm:text-sm text-[#B0B7CF] mt-1">
              Elige el formato para abrir el editor de pre-publicación adecuado.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#B0B7CF] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => onSelect('text')}
            className="group text-left p-5 rounded-2xl bg-[#090B14] border border-[#F4C96B]/20 hover:border-[#F4C96B]/70 active:scale-[0.98] transition-all flex flex-col gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
          >
            <div className="w-11 h-11 rounded-xl bg-[#F4C96B]/14 flex items-center justify-center text-[#F4C96B]">
              <BookText className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-display text-base font-bold text-[#F9F4E8] group-hover:text-[#F4C96B] transition-colors">
                Obra de solo texto
              </h3>
              <p className="text-xs text-[#B0B7CF] leading-relaxed">
                Novelas, relatos o guiones en un editor de capítulos limpio estilo Wattpad.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelect('comicart')}
            className="group text-left p-5 rounded-2xl bg-[#090B14] border border-[#DC323C]/28 hover:border-[#DC323C]/80 active:scale-[0.98] transition-all flex flex-col gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC323C]"
          >
            <div className="w-11 h-11 rounded-xl bg-[#DC323C]/16 flex items-center justify-center text-[#FF6B73]">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-display text-base font-bold text-[#F9F4E8] group-hover:text-[#FF6B73] transition-colors">
                ComicArt (9:16)
              </h3>
              <p className="text-xs text-[#B0B7CF] leading-relaxed">
                Estudio vertical estilo TikTok Studio para subir tus paneles JPG o PNG en 9:16.
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
