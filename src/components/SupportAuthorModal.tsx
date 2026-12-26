import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ExternalLink, Heart, Lock, ShieldCheck, X } from 'lucide-react';
import { formatDonationDate, recordAuthorDonation } from '../services/royaltyService';
import { ROYALTY_CONFIG, type ComicWork } from '../types';

interface SupportAuthorModalProps {
  comic: ComicWork;
  donorId?: string | null;
  donorName?: string | null;
  onClose: () => void;
}

function toDirectWompiUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete('esWidget');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function SupportAuthorModal({
  comic,
  donorId = null,
  donorName = null,
  onClose,
}: SupportAuthorModalProps) {
  const [donationDate] = useState(() => formatDonationDate());
  const [registeredId, setRegisteredId] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const autoRecordedRef = useRef(false);
  const wompiPaymentUrl = toDirectWompiUrl(ROYALTY_CONFIG.wompiSupportAuthorUrl);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const registerDonationOnce = async () => {
    if (autoRecordedRef.current || registeredId || registering) return;
    if (comic.status !== 'published') return;
    autoRecordedRef.current = true;
    setRegistering(true);
    setRegisterError(null);
    try {
      const created = await recordAuthorDonation({
        comic,
        donorId,
        donorName,
      });
      setRegisteredId(created.donationId);
    } catch {
      autoRecordedRef.current = false;
      setRegisterError(
        'No pudimos guardar el registro de esta donación, pero el pago en Wompi sigue disponible.',
      );
    } finally {
      setRegistering(false);
    }
  };

  return createPortal(
    <div
      data-reader-control="true"
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-author-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/28 p-5 sm:p-6 pb-safe flex flex-col gap-4 shadow-2xl text-[#F9F4E8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden shrink-0"
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#DC323C]/18 text-[#FF7B85] flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div className="min-w-0">
              <h2
                id="support-author-modal-title"
                className="font-display text-lg font-bold text-[#F9F4E8] leading-tight"
              >
                Apoya al autor
              </h2>
              <p className="text-xs text-[#B0B7CF] truncate">Obra: {comic.title}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] rounded-lg text-[#B0B7CF] hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[#D4DAEE] leading-relaxed">
          Los siguientes datos están bloqueados para asegurar el registro exacto de regalías del
          autor (70% para el creador y 30% para VersoBorn).
        </p>

        {/* Locked non-editable fields */}
        <div className="flex flex-col gap-2.5 p-4 rounded-2xl bg-[#090B14] border border-[#F4C96B]/20">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#F4C96B]" />
                Cantidad
              </span>
              <input
                type="text"
                value={`$${ROYALTY_CONFIG.donationAmount.toFixed(2)} USD`}
                readOnly
                disabled
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-sm font-bold text-[#F4C96B] tabular-nums cursor-not-allowed select-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#F4C96B]" />
                Concepto
              </span>
              <input
                type="text"
                value={ROYALTY_CONFIG.concept}
                readOnly
                disabled
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-semibold text-[#F9F4E8] cursor-not-allowed select-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#F4C96B]" />
              Autor de la obra
            </span>
            <input
              type="text"
              value={`${comic.authorName} (@${comic.authorHandle})`}
              readOnly
              disabled
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-semibold text-[#F9F4E8] cursor-not-allowed select-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#F4C96B]" />
              Fecha de la donación
            </span>
            <input
              type="text"
              value={donationDate}
              readOnly
              disabled
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-medium text-[#D4DAEE] tabular-nums cursor-not-allowed select-none"
            />
          </label>
        </div>

        {/* Direct Wompi link — opens standalone checkout reliably without iframe/modal clipping and records internally */}
        <div className="p-4 rounded-2xl bg-[#0D1020] border border-[#F4C96B]/22 flex flex-col items-center gap-2.5 text-center">
          <a
            href={wompiPaymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void registerDonationOnce()}
            className="w-full min-h-[46px] px-5 rounded-lg bg-[#4666FF] hover:bg-[#5775FF] active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(70,102,255,0.28)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Pagar con <strong className="font-bold">Wompi</strong>
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
          </a>

          <p className="text-[11px] text-[#9EA7C4] leading-snug">
            Se abrirá la pasarela segura de Wompi en una nueva pestaña. Al presionar el botón, el
            apoyo se registra automáticamente para verificación en distribución de regalías.
          </p>
        </div>

        {comic.status === 'published' && (registeredId || registerError) && (
          <div className="flex flex-col gap-2">
            {registeredId && (
              <div className="p-3 rounded-xl bg-[#142B22] border border-[#7DF3B4]/35 text-xs text-[#B9F6D8] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#7DF3B4]" />
                <span>
                  Donación registrada para verificación de regalías ({donationDate}). ¡Gracias por
                  apoyar a {comic.authorName}!
                </span>
              </div>
            )}
            {registerError && <p className="text-[11px] text-[#FFB3B9]">{registerError}</p>}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-transparent hover:bg-white/5 text-xs font-medium text-[#B0B7CF] cursor-pointer"
        >
          Cerrar
        </button>
      </div>
    </div>,
    document.body,
  );
}
