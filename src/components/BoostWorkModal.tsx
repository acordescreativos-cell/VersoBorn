import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { recordBoostRequest } from '../services/boostService';
import { formatDonationDate } from '../services/royaltyService';
import { getRemainingBoostDays, isComicActivelyFeatured } from '../utils/discoveryAlgorithm';
import { BOOST_CONFIG, type ComicWork } from '../types';

interface BoostWorkModalProps {
  comic: ComicWork;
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

export function BoostWorkModal({ comic, onClose }: BoostWorkModalProps) {
  const [requestDate] = useState(() => formatDonationDate());
  const [registeredId, setRegisteredId] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const autoRecordedRef = useRef(false);
  const wompiPaymentUrl = toDirectWompiUrl(BOOST_CONFIG.wompiBoostUrl);
  const isActivelyFeatured = isComicActivelyFeatured(comic);
  const remainingDays = getRemainingBoostDays(comic);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const registerBoostOnce = async () => {
    if (autoRecordedRef.current || registeredId || registering) return;
    autoRecordedRef.current = true;
    setRegistering(true);
    setRegisterError(null);
    try {
      const created = await recordBoostRequest(comic);
      setRegisteredId(created.boostId);
    } catch {
      autoRecordedRef.current = false;
      setRegisterError(
        'No pudimos registrar la solicitud automáticamente, pero el enlace de pago en Wompi sigue disponible.',
      );
    } finally {
      setRegistering(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boost-modal-title"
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
              <Rocket className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="boost-modal-title"
                className="font-display text-lg font-bold text-[#F9F4E8] leading-tight"
              >
                Impulsar obra
              </h2>
              <p className="text-xs text-[#B0B7CF] truncate">{comic.title}</p>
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
          Aporta{' '}
          <strong className="text-[#F4C96B]">
            ${BOOST_CONFIG.amount.toFixed(2)} {BOOST_CONFIG.currency}
          </strong>{' '}
          para impulsar <strong className="text-[#F9F4E8]">{comic.title}</strong> en la sección de{' '}
          <strong className="text-[#F9F4E8]">Obras destacadas e impulsadas</strong> durante{' '}
          <strong className="text-[#F4C96B]">{BOOST_CONFIG.durationDays} días</strong>. Las demás
          obras se ordenan según el sistema de ranking de lecturas.
        </p>

        {isActivelyFeatured && (
          <div className="p-3 rounded-xl bg-[#F4C96B]/10 border border-[#F4C96B]/30 text-xs text-[#FDE68A] flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0 text-[#F4C96B]" />
            <span>
              Esta obra ya se encuentra destacada
              {remainingDays ? ` (${remainingDays} ${remainingDays === 1 ? 'día restante' : 'días restantes'})` : ''}.
            </span>
          </div>
        )}

        {comic.status !== 'published' && (
          <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#FDE68A] leading-relaxed">
            Nota: esta obra está en borrador. Recuerda publicarla para que aparezca visible en
            Destacadas una vez confirmemos tu pago.
          </div>
        )}

        {/* Locked non-editable summary fields */}
        <div className="flex flex-col gap-2.5 p-4 rounded-2xl bg-[#090B14] border border-[#F4C96B]/20">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#F4C96B]" />
                Inversión
              </span>
              <input
                type="text"
                value={`$${BOOST_CONFIG.amount.toFixed(2)} ${BOOST_CONFIG.currency}`}
                readOnly
                disabled
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-sm font-bold text-[#F4C96B] tabular-nums cursor-not-allowed select-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#F4C96B]" />
                Duración
              </span>
              <input
                type="text"
                value={`${BOOST_CONFIG.durationDays} días`}
                readOnly
                disabled
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-semibold text-[#F9F4E8] cursor-not-allowed select-none"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#F4C96B]" />
              Concepto
            </span>
            <input
              type="text"
              value={BOOST_CONFIG.concept}
              readOnly
              disabled
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-semibold text-[#F9F4E8] cursor-not-allowed select-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#F4C96B]" />
              Obra y autor
            </span>
            <input
              type="text"
              value={`${comic.title} · ${comic.authorName}`}
              readOnly
              disabled
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-semibold text-[#F9F4E8] cursor-not-allowed select-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9EA7C4] inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#F4C96B]" />
              Fecha de solicitud
            </span>
            <input
              type="text"
              value={requestDate}
              readOnly
              disabled
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#111526] border border-white/10 text-xs font-medium text-[#D4DAEE] tabular-nums cursor-not-allowed select-none"
            />
          </label>
        </div>

        {/* Direct Wompi link — automatically registers pending boost request and opens checkout */}
        <div className="p-4 rounded-2xl bg-[#0D1020] border border-[#F4C96B]/22 flex flex-col items-center gap-2.5 text-center">
          <a
            href={wompiPaymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void registerBoostOnce()}
            className="w-full min-h-[46px] px-5 rounded-lg bg-[#4666FF] hover:bg-[#5775FF] active:scale-[0.99] text-white text-sm font-medium inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(70,102,255,0.28)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Pagar con <strong className="font-bold">Wompi</strong>
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
          </a>

          <p className="text-[11px] text-[#9EA7C4] leading-snug">
            Al presionar el botón, tu solicitud queda registrada para verificación y se abrirá
            Wompi en una nueva pestaña. Una vez confirmado el pago, tu obra aparecerá en Destacadas
            durante {BOOST_CONFIG.durationDays} días.
          </p>
        </div>

        {(registeredId || registerError) && (
          <div className="flex flex-col gap-2">
            {registeredId && (
              <div className="p-3 rounded-xl bg-[#142B22] border border-[#7DF3B4]/35 text-xs text-[#B9F6D8] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#7DF3B4]" />
                <span>
                  Solicitud registrada ({requestDate}). Una vez confirmado tu pago, «{comic.title}»
                  se impulsará en Destacadas por {BOOST_CONFIG.durationDays} días.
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
