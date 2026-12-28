import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Bug, CheckCircle2, Send, X } from 'lucide-react';
import {
  BUG_REPORT_CATEGORIES,
  LIMITS,
  type AuthorProfile,
  type BugReportCategory,
  type BugReportReporterRole,
  type BugReportScreen,
  type ReaderProfile,
} from '../types';
import {
  BUG_REPORT_SCREEN_LABELS,
  submitBugReport,
} from '../services/bugReportService';

interface BugReportModalProps {
  isOpen: boolean;
  screen: BugReportScreen;
  user: User | null;
  authorProfile: AuthorProfile | null;
  readerProfile: ReaderProfile | null;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function BugReportModal({
  isOpen,
  screen,
  user,
  authorProfile,
  readerProfile,
  onClose,
  onSubmitted,
}: BugReportModalProps) {
  const [category, setCategory] = useState<BugReportCategory>('Carga / conexión');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSent(false);
    setCategory(screen === 'perfil_autor' ? 'Cuenta / registro' : 'Carga / conexión');
    setContactEmail(user?.email ?? '');
  }, [isOpen, screen, user?.email]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const reporterRole: BugReportReporterRole =
    screen === 'perfil_autor' && authorProfile
      ? 'autor'
      : user && readerProfile
        ? 'lector'
        : user && authorProfile
          ? 'autor'
          : 'invitado';

  const reporterName =
    reporterRole === 'autor' && authorProfile
      ? `${authorProfile.displayName} (@${authorProfile.handle})`
      : readerProfile
        ? `${readerProfile.displayName} (@${readerProfile.handle})`
        : user?.displayName ?? '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < LIMITS.bugMessageMin) {
      setErrorMsg(`Cuéntanos un poco más (mínimo ${LIMITS.bugMessageMin} caracteres).`);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await submitBugReport({
        screen,
        category,
        message: trimmed,
        contactEmail: contactEmail.trim(),
        reporterId: user?.uid ?? '',
        reporterName,
        reporterRole,
      });
      setMessage('');
      setSent(true);
      onSubmitted?.();
    } catch {
      setErrorMsg('No pudimos enviar tu reporte en este momento. Inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#05060C]/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bug-report-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#111526] border border-[#F4C96B]/28 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#F4C96B]/14 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#DC323C]/16 border border-[#DC323C]/35 flex items-center justify-center shrink-0">
              <Bug className="w-4 h-4 text-[#FF7B85]" />
            </span>
            <div className="min-w-0">
              <h2
                id="bug-report-modal-title"
                className="font-display text-base font-bold text-[#F9F4E8] truncate"
              >
                Reportar falla
              </h2>
              <p className="text-[11px] text-[#B0B7CF] truncate">
                Desde: {BUG_REPORT_SCREEN_LABELS[screen]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[38px] min-w-[38px] rounded-lg text-[#B0B7CF] hover:text-white hover:bg-[#191F36] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          {sent ? (
            <div className="flex flex-col items-center text-center py-6 gap-3">
              <div className="w-14 h-14 rounded-full bg-[#34D399]/16 border border-[#34D399]/35 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-[#6EE7B7]" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F9F4E8]">
                ¡Gracias por avisarnos!
              </h3>
              <p className="text-sm text-[#C9CFE6] leading-relaxed max-w-xs">
                Recibimos tu reporte y le daremos seguimiento para mejorar VersoBorn.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 min-h-[44px] px-6 rounded-xl bg-[#F4C96B] hover:bg-[#F9D989] text-[#090B14] text-sm font-bold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
              <p className="text-xs text-[#B0B7CF] leading-relaxed">
                No necesitas tener cuenta para reportar un problema. Guardaremos datos básicos de
                tu dispositivo y navegador para ayudarte más rápido.
              </p>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#F9F4E8]">Tipo de falla</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BugReportCategory)}
                  className="min-h-[44px] w-full rounded-xl bg-[#090B14] border border-[#F4C96B]/22 px-3 text-sm text-[#F9F4E8] focus:outline-none focus:ring-2 focus:ring-[#F4C96B]"
                >
                  {BUG_REPORT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F9F4E8]">
                    ¿Qué ocurrió? *
                  </span>
                  <span className="text-[11px] text-[#8C94B0] tabular-nums">
                    {message.length}/{LIMITS.bugMessageMax}
                  </span>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, LIMITS.bugMessageMax))}
                  rows={4}
                  required
                  minLength={LIMITS.bugMessageMin}
                  maxLength={LIMITS.bugMessageMax}
                  placeholder="Ejemplo: En mi celular no cargan las portadas del catálogo..."
                  className="w-full rounded-xl bg-[#090B14] border border-[#F4C96B]/22 px-3 py-2.5 text-sm text-[#F9F4E8] placeholder:text-[#6E7694] focus:outline-none focus:ring-2 focus:ring-[#F4C96B] resize-y"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#F9F4E8]">
                  Correo de contacto <span className="font-normal text-[#8C94B0]">(opcional)</span>
                </span>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value.slice(0, LIMITS.bugContactMax))}
                  maxLength={LIMITS.bugContactMax}
                  placeholder="tunombre@correo.com"
                  className="min-h-[44px] w-full rounded-xl bg-[#090B14] border border-[#F4C96B]/22 px-3 text-sm text-[#F9F4E8] placeholder:text-[#6E7694] focus:outline-none focus:ring-2 focus:ring-[#F4C96B]"
                />
              </label>

              {errorMsg && (
                <p
                  role="alert"
                  className="p-3 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/40 text-xs text-[#FFB3B9]"
                >
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-xl bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#D4DAEE] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || message.trim().length < LIMITS.bugMessageMin}
                  className="min-h-[44px] px-5 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Enviando...' : 'Enviar reporte'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
