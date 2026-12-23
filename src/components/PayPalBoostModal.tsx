import { Rocket, X } from 'lucide-react';
import type { ComicWork } from '../types';

interface PayPalBoostModalProps {
  comic: ComicWork;
  onClose: () => void;
}

export function PayPalBoostModal({ comic, onClose }: PayPalBoostModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boost-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/20 p-6 pb-safe flex flex-col gap-5 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 text-left">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#DC323C]/15 flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5 text-[#DC323C]" />
            </div>
            <div className="min-w-0">
              <h2 id="boost-modal-title" className="font-display text-lg font-bold leading-tight">
                Impulsar obra
              </h2>
              <p className="text-xs text-[#B0B7CF] truncate">{comic.title}</p>
            </div>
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

        <p className="text-sm text-[#D6D3DC] leading-relaxed">
          Activa la suscripción de impulso con PayPal para destacar{' '}
          <span className="font-semibold text-[#F9F4E8]">{comic.title}</span> y llegar a más
          lectores en la plataforma.
        </p>

        {/* Exact PayPal Boost subscription form supplied by user */}
        <div className="py-4 px-3 rounded-2xl bg-[#090B14] border border-[#F4C96B]/18 flex flex-col items-center gap-2">
          <form
            action="https://www.paypal.com/cgi-bin/webscr"
            method="post"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center"
          >
            <input type="hidden" name="cmd" value="_s-xclick" />
            <input type="hidden" name="hosted_button_id" value="XKKC63EVK7WA2" />
            <input type="hidden" name="currency_code" value="USD" />
            <input
              type="image"
              src="https://www.paypalobjects.com/es_XC/i/btn/btn_subscribe_LG.gif"
              name="submit"
              title="PayPal es una forma segura y fácil de pagar en línea."
              alt="Suscribirse"
              className="h-12 w-auto cursor-pointer rounded-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC323C]"
            />
          </form>
          <p className="text-[11px] text-[#B0B7CF]">Se abrirá PayPal en una nueva pestaña (USD).</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl bg-[#191F36] hover:bg-[#222A46] text-sm font-medium text-[#F9F4E8] transition-colors cursor-pointer"
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
