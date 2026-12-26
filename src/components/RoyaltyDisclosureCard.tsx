import { Calendar, Coins, Landmark } from 'lucide-react';
import { ROYALTY_CONFIG } from '../types';

export function RoyaltyDisclosureCard() {
  return (
    <div className="p-4 rounded-2xl bg-[#161B2E] border border-[#F4C96B]/28 flex flex-col gap-2.5 text-left">
      <div className="flex items-center gap-2 text-[#F4C96B]">
        <Coins className="w-4 h-4 shrink-0" />
        <p className="font-display text-xs sm:text-sm font-bold">
          Apoya al autor · Distribución de regalías
        </p>
      </div>

      <p className="text-xs text-[#E4E7F5] leading-relaxed">
        Cada obra publicada incluye automáticamente el botón{' '}
        <strong className="text-[#F9F4E8]">«Apoya al autor»</strong> para que tus lectores puedan
        donarte <strong className="text-[#F4C96B]">${ROYALTY_CONFIG.donationAmount.toFixed(2)} USD</strong>.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div className="p-2.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/14 flex items-center justify-between gap-2">
          <span className="text-[#B0B7CF]">Tu regalía ({ROYALTY_CONFIG.authorSharePercent}%)</span>
          <strong className="text-[#7DF3B4] tabular-nums">
            ${ROYALTY_CONFIG.authorShare.toFixed(2)} USD
          </strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/14 flex items-center justify-between gap-2">
          <span className="text-[#B0B7CF]">VersoBorn ({ROYALTY_CONFIG.platformSharePercent}%)</span>
          <strong className="text-[#F9F4E8] tabular-nums">
            ${ROYALTY_CONFIG.platformShare.toFixed(2)} USD
          </strong>
        </div>
      </div>

      <div className="flex flex-col gap-1 text-[11px] text-[#C9CFE6] leading-snug pt-0.5">
        <p className="inline-flex items-start gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-[#F4C96B] shrink-0 mt-0.5" />
          <span>
            Las transferencias se realizan cada <strong className="text-[#F9F4E8]">día 10 de mes</strong>{' '}
            siempre que hayas acumulado un mínimo de{' '}
            <strong className="text-[#F9F4E8]">${ROYALTY_CONFIG.minPayoutUsd.toFixed(2)} USD</strong>{' '}
            en donaciones confirmadas.
          </span>
        </p>
        <p className="inline-flex items-start gap-1.5">
          <Landmark className="w-3.5 h-3.5 text-[#F4C96B] shrink-0 mt-0.5" />
          <span>
            Recuerda completar la sección <strong className="text-[#F9F4E8]">Datos bancarios</strong>{' '}
            en tu perfil de autor para recibir tus pagos.
          </span>
        </p>
      </div>
    </div>
  );
}
