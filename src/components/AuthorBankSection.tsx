import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Landmark, Lock } from 'lucide-react';
import {
  fetchMyBankInfo,
  fetchMyDonations,
  saveMyBankInfo,
} from '../services/royaltyService';
import { ROYALTY_CONFIG, type AuthorDonation } from '../types';

interface AuthorBankSectionProps {
  authorId: string;
}

export function AuthorBankSection({ authorId }: AuthorBankSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountType, setAccountType] = useState<'ahorro' | 'corriente'>('ahorro');
  const [country, setCountry] = useState('');
  const [notes, setNotes] = useState('');
  const [hasSavedBank, setHasSavedBank] = useState(false);

  const [donations, setDonations] = useState<AuthorDonation[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const [bank, myDonations] = await Promise.all([
        fetchMyBankInfo(authorId),
        fetchMyDonations(authorId),
      ]);
      if (!active) return;
      if (bank) {
        setBankName(bank.bankName);
        setAccountHolder(bank.accountHolder);
        setAccountNumber(bank.accountNumber);
        setAccountType(bank.accountType);
        setCountry(bank.country);
        setNotes(bank.notes ?? '');
        setHasSavedBank(true);
      }
      setDonations(myDonations);
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [authorId]);

  const confirmedBalance = donations
    .filter((d) => d.status === 'confirmada')
    .reduce((sum, d) => sum + d.authorShare, 0);
  const pendingCount = donations.filter((d) => d.status === 'pendiente').length;
  const paidTotal = donations
    .filter((d) => d.status === 'pagada')
    .reduce((sum, d) => sum + d.authorShare, 0);
  const progressPct = Math.min(100, (confirmedBalance / ROYALTY_CONFIG.minPayoutUsd) * 100);
  const eligible = confirmedBalance >= ROYALTY_CONFIG.minPayoutUsd;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedOk(false);
    setSaving(true);
    try {
      await saveMyBankInfo({
        authorId,
        bankName,
        accountHolder,
        accountNumber,
        accountType,
        country,
        notes,
      });
      setHasSavedBank(true);
      setSavedOk(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar tus datos bancarios. Revisa los campos.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/20 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[56px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F4C96B]/14 text-[#F4C96B] flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-bold text-[#F9F4E8] truncate">
              Datos bancarios y regalías
            </p>
            <p className="text-[11px] text-[#B0B7CF] truncate tabular-nums">
              {loading
                ? 'Cargando resumen...'
                : `Saldo confirmado: $${confirmedBalance.toFixed(2)} / $${ROYALTY_CONFIG.minPayoutUsd.toFixed(2)} USD · ${
                    hasSavedBank ? 'Cuenta registrada' : 'Completa tu cuenta'
                  }`}
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-[#B0B7CF] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#B0B7CF] shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#F4C96B]/14 flex flex-col gap-4">
          {/* Royalty summary & progress bar */}
          <div className="p-4 rounded-xl bg-[#090B14] border border-[#F4C96B]/16 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#D4DAEE]">
                Acumulado confirmado ({ROYALTY_CONFIG.authorSharePercent}% de cada $1.99)
              </span>
              <strong
                className={`tabular-nums ${eligible ? 'text-[#7DF3B4]' : 'text-[#F4C96B]'}`}
              >
                ${confirmedBalance.toFixed(2)} / ${ROYALTY_CONFIG.minPayoutUsd.toFixed(2)} USD
              </strong>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  eligible ? 'bg-[#7DF3B4]' : 'bg-[#F4C96B]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#B0B7CF] leading-snug">
              Pagos el <strong className="text-[#F9F4E8]">día 10 de cada mes</strong> al alcanzar
              un mínimo de <strong className="text-[#F9F4E8]">$10.00 USD</strong>.
              {pendingCount > 0 ? ` (${pendingCount} donaciones en verificación)` : ''}
              {paidTotal > 0 ? ` · Pagado histórico: $${paidTotal.toFixed(2)} USD` : ''}
            </p>
          </div>

          <p className="text-[11px] text-[#9EA7C4] inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#F4C96B] shrink-0" />
            <span>
              Tus datos bancarios son privados y solo se utilizan para transferir tus regalías.
            </span>
          </p>

          {errorMsg && (
            <p role="alert" className="text-xs text-[#FFB3B9] bg-[#DC323C]/12 p-3 rounded-xl">
              {errorMsg}
            </p>
          )}

          {savedOk && (
            <p className="text-xs text-[#B9F6D8] bg-[#142B22] border border-[#7DF3B4]/30 p-3 rounded-xl inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#7DF3B4]" />
              <span>Datos bancarios guardados correctamente.</span>
            </p>
          )}

          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="bank-name" className="text-xs font-medium text-[#D4DAEE]">
                  Banco *
                </label>
                <input
                  id="bank-name"
                  type="text"
                  required
                  maxLength={100}
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Ej. Banco Agrícola / BAC / Davivienda"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="bank-country" className="text-xs font-medium text-[#D4DAEE]">
                  País *
                </label>
                <input
                  id="bank-country"
                  type="text"
                  required
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Ej. El Salvador"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="bank-holder" className="text-xs font-medium text-[#D4DAEE]">
                Nombre del titular de la cuenta *
              </label>
              <input
                id="bank-holder"
                type="text"
                required
                maxLength={100}
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Nombre completo tal como aparece en el banco"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="bank-number" className="text-xs font-medium text-[#D4DAEE]">
                  Número de cuenta / IBAN *
                </label>
                <input
                  id="bank-number"
                  type="text"
                  required
                  maxLength={60}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="0000-0000-0000"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B] tabular-nums"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="bank-type" className="text-xs font-medium text-[#D4DAEE]">
                  Tipo de cuenta *
                </label>
                <select
                  id="bank-type"
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as 'ahorro' | 'corriente')}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] focus:outline-none focus:border-[#F4C96B]"
                >
                  <option value="ahorro">Cuenta de ahorro</option>
                  <option value="corriente">Cuenta corriente</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="bank-notes" className="text-xs font-medium text-[#D4DAEE]">
                Código SWIFT / datos adicionales (opcional)
              </label>
              <input
                id="bank-notes"
                type="text"
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Referencia adicional para transferencias internacionales"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-sm sm:text-xs text-[#F9F4E8] placeholder:text-[#6C7492] focus:outline-none focus:border-[#F4C96B]"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-[#F4C96B] hover:bg-[#F7D78A] disabled:opacity-60 text-xs font-bold text-[#090B14] cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar datos bancarios'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
