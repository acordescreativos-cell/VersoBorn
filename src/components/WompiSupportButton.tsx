import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown, ExternalLink, Heart, ShieldCheck, Sparkles, X } from 'lucide-react';

interface WompiSupportButtonProps {
  compact?: boolean;
}

interface SupportTier {
  id: string;
  amount: string;
  title: string;
  subtitle: string;
  url: string;
  accent: 'basic' | 'community' | 'sponsor';
}

const SUPPORT_TIERS: SupportTier[] = [
  {
    id: 'basico',
    amount: '$3',
    title: 'APOYO BÁSICO',
    subtitle: 'Ayudas a mantener la plataforma en línea y libre para todos.',
    url: 'https://pagos.wompi.sv/IntentoPago/Redirect?id=c29c94b5-8fea-4de4-8f28-8aa5373578c7&esWidget=1',
    accent: 'basic',
  },
  {
    id: 'comunidad',
    amount: '$10',
    title: 'IMPULSO A LA COMUNIDAD',
    subtitle: 'Respaldas nuevas herramientas y visibilidad para creadores.',
    url: 'https://pagos.wompi.sv/IntentoPago/Redirect?id=de84376a-3afb-4fbe-ae72-453da69eb124&esWidget=1',
    accent: 'community',
  },
  {
    id: 'patrocinador',
    amount: '$25',
    title: 'PATROCINADOR DESTACADO',
    subtitle: 'Impulso mayor para hacer crecer los universos de VersoBorn.',
    url: 'https://pagos.wompi.sv/IntentoPago/Redirect?id=41bc5e56-b55f-430d-b98a-976af4cb33ae&esWidget=1',
    accent: 'sponsor',
  },
];

function toDirectWompiUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete('esWidget');
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function WompiSupportButton({ compact = false }: WompiSupportButtonProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <div
        className={`flex flex-col items-center text-center ${
          compact ? 'gap-2' : 'gap-2.5 pt-3 border-t border-[#F4C96B]/18'
        }`}
      >
        <p className="text-xs text-[#D4DAEE] leading-snug">
          Apoya este proyecto con un aporte voluntario
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-[46px] px-7 rounded-xl bg-gradient-to-r from-[#DC323C] via-[#E85B3F] to-[#F4C96B] hover:brightness-110 active:scale-[0.97] text-[#090B14] text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(244,201,107,0.28)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
        >
          <Heart className="w-4 h-4 fill-current shrink-0" />
          <span>APOYAR $</span>
        </button>
      </div>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/78 backdrop-blur-sm p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wompi-support-title"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/25 p-5 sm:p-6 pb-safe flex flex-col gap-4 shadow-2xl text-[#F9F4E8]"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden shrink-0"
                aria-hidden="true"
              />

              <div className="flex items-start justify-between gap-3">
                <div className="text-left min-w-0">
                  <h2
                    id="wompi-support-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#F9F4E8] leading-tight"
                  >
                    Apoyar a VersoBorn
                  </h2>
                  <p className="text-xs text-[#B0B7CF] mt-0.5 leading-snug">
                    Elige el nivel de apoyo con pago seguro mediante Wompi (USD).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Cerrar"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#B0B7CF] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {SUPPORT_TIERS.map((tier) => {
                  const isCommunity = tier.accent === 'community';
                  const isSponsor = tier.accent === 'sponsor';

                  return (
                    <div
                      key={tier.id}
                      className={`p-4 rounded-2xl border flex flex-col gap-3 text-left transition-colors ${
                        isSponsor
                          ? 'bg-[#191628] border-[#F4C96B]/50'
                          : isCommunity
                            ? 'bg-[#141A30] border-[#DC323C]/40'
                            : 'bg-[#090B14] border-[#F4C96B]/18'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isSponsor
                                ? 'bg-[#F4C96B]/18 text-[#F4C96B]'
                                : isCommunity
                                  ? 'bg-[#DC323C]/18 text-[#FF7B85]'
                                  : 'bg-[#191F36] text-[#D4DAEE]'
                            }`}
                          >
                            {isSponsor ? (
                              <Crown className="w-4 h-4" />
                            ) : isCommunity ? (
                              <Sparkles className="w-4 h-4" />
                            ) : (
                              <Heart className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#F9F4E8] leading-tight">
                              {tier.title}
                            </h3>
                            <p className="text-[11px] text-[#B0B7CF] leading-snug mt-0.5">
                              {tier.subtitle}
                            </p>
                          </div>
                        </div>

                        <span className="font-display text-xl sm:text-2xl font-extrabold text-[#F4C96B] tabular-nums shrink-0">
                          {tier.amount}
                        </span>
                      </div>

                      {/* Direct Wompi link — opens standalone checkout reliably in a new tab */}
                      <a
                        href={toDirectWompiUrl(tier.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[44px] px-4 rounded-lg bg-[#4666FF] hover:bg-[#5775FF] active:scale-[0.99] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(70,102,255,0.22)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4C96B]"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>
                          Pagar {tier.amount} con <strong className="font-bold">Wompi</strong>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
                      </a>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full min-h-[46px] rounded-xl bg-[#191F36] hover:bg-[#222A46] text-sm font-medium text-[#F9F4E8] transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
