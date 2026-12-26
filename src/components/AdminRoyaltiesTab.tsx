import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Landmark,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  deleteDonation,
  fetchAllDonations,
  fetchAuthorBankInfoAsAdmin,
  updateDonationStatus,
} from '../services/royaltyService';
import {
  ROYALTY_CONFIG,
  type AuthorBankInfo,
  type AuthorDonation,
  type DonationStatus,
} from '../types';

const STATUS_LABELS: Record<DonationStatus, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  pagada: 'Pagada',
  rechazada: 'Rechazada',
};

const STATUS_STYLES: Record<DonationStatus, string> = {
  pendiente: 'bg-[#F59E0B]/16 text-[#FDE68A] border-[#F59E0B]/35',
  confirmada: 'bg-[#142B22] text-[#7DF3B4] border-[#7DF3B4]/35',
  pagada: 'bg-[#182238] text-[#93C5FD] border-[#93C5FD]/30',
  rechazada: 'bg-[#261015] text-[#FF8A93] border-[#DC323C]/35',
};

interface AdminRoyaltiesTabProps {
  onToast: (msg: string) => void;
}

export function AdminRoyaltiesTab({ onToast }: AdminRoyaltiesTabProps) {
  const [donations, setDonations] = useState<AuthorDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | DonationStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bankMap, setBankMap] = useState<Record<string, AuthorBankInfo | null>>({});
  const [loadingBankId, setLoadingBankId] = useState<string | null>(null);

  const loadDonations = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAllDonations();
      setDonations(list);
    } catch {
      setErrorMsg('No pudimos cargar los registros de donaciones.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDonations();
  }, []);

  const handleStatusChange = async (donationId: string, nextStatus: DonationStatus) => {
    setBusyId(donationId);
    try {
      await updateDonationStatus(donationId, nextStatus);
      setDonations((prev) =>
        prev.map((d) => (d.donationId === donationId ? { ...d, status: nextStatus } : d)),
      );
      onToast(`Estado actualizado a «${STATUS_LABELS[nextStatus]}».`);
    } catch {
      setErrorMsg('No pudimos actualizar el estado de esta donación.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (donationId: string) => {
    setBusyId(donationId);
    try {
      await deleteDonation(donationId);
      setDonations((prev) => prev.filter((d) => d.donationId !== donationId));
      onToast('Registro eliminado.');
    } catch {
      setErrorMsg('No pudimos eliminar este registro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevealBank = async (authorId: string) => {
    if (authorId in bankMap) return;
    setLoadingBankId(authorId);
    try {
      const info = await fetchAuthorBankInfoAsAdmin(authorId);
      setBankMap((prev) => ({ ...prev, [authorId]: info }));
    } finally {
      setLoadingBankId(null);
    }
  };

  const totals = useMemo(() => {
    const valid = donations.filter((d) => d.status !== 'rechazada');
    const confirmed = donations.filter((d) => d.status === 'confirmada');
    const paid = donations.filter((d) => d.status === 'pagada');
    const pending = donations.filter((d) => d.status === 'pendiente');

    const grossConfirmed = confirmed.reduce((s, d) => s + d.amount, 0) + paid.reduce((s, d) => s + d.amount, 0);
    const authorConfirmed = confirmed.reduce((s, d) => s + d.authorShare, 0);
    const platformTotal = confirmed.reduce((s, d) => s + d.platformShare, 0) + paid.reduce((s, d) => s + d.platformShare, 0);
    const paidToAuthors = paid.reduce((s, d) => s + d.authorShare, 0);

    return {
      totalRecords: valid.length,
      pendingCount: pending.length,
      grossConfirmed,
      authorConfirmed,
      platformTotal,
      paidToAuthors,
    };
  }, [donations]);

  const authorSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        authorId: string;
        authorName: string;
        authorHandle: string;
        confirmedCount: number;
        confirmedShare: number;
        pendingCount: number;
        paidShare: number;
      }
    >();
    for (const d of donations) {
      if (d.status === 'rechazada') continue;
      const entry = map.get(d.authorId) ?? {
        authorId: d.authorId,
        authorName: d.authorName,
        authorHandle: d.authorHandle,
        confirmedCount: 0,
        confirmedShare: 0,
        pendingCount: 0,
        paidShare: 0,
      };
      if (d.status === 'confirmada') {
        entry.confirmedCount += 1;
        entry.confirmedShare += d.authorShare;
      } else if (d.status === 'pendiente') {
        entry.pendingCount += 1;
      } else if (d.status === 'pagada') {
        entry.paidShare += d.authorShare;
      }
      map.set(d.authorId, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.confirmedShare - a.confirmedShare);
  }, [donations]);

  const filteredDonations = useMemo(() => {
    if (filterStatus === 'all') return donations;
    return donations.filter((d) => d.status === filterStatus);
  }, [donations, filterStatus]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F9F4E8] inline-flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#F4C96B]" />
            <span>Distribución de regalías</span>
          </h2>
          <p className="text-xs text-[#B0B7CF]">
            Cada donación de ${ROYALTY_CONFIG.donationAmount.toFixed(2)} USD se divide{' '}
            <strong className="text-[#7DF3B4]">70% autor (${ROYALTY_CONFIG.authorShare.toFixed(2)})</strong>{' '}
            / <strong className="text-[#F4C96B]">30% VersoBorn (${ROYALTY_CONFIG.platformShare.toFixed(2)})</strong>
            . Pagos cada día 10 de mes con mínimo de ${ROYALTY_CONFIG.minPayoutUsd.toFixed(2)} USD.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDonations()}
          disabled={loading}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#111526] hover:bg-[#191F36] border border-[#F4C96B]/20 text-xs font-semibold text-[#F4C96B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="p-3.5 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/40 text-xs text-[#FFB3B9]">
          {errorMsg}
        </p>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/16">
          <p className="text-[11px] text-[#B0B7CF]">Total confirmado + pagado</p>
          <p className="font-display text-2xl font-bold text-[#F9F4E8] tabular-nums">
            ${totals.grossConfirmed.toFixed(2)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/16">
          <p className="text-[11px] text-[#B0B7CF]">70% por pagar a autores</p>
          <p className="font-display text-2xl font-bold text-[#7DF3B4] tabular-nums">
            ${totals.authorConfirmed.toFixed(2)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/16">
          <p className="text-[11px] text-[#B0B7CF]">30% comisión VersoBorn</p>
          <p className="font-display text-2xl font-bold text-[#F4C96B] tabular-nums">
            ${totals.platformTotal.toFixed(2)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/16">
          <p className="text-[11px] text-[#B0B7CF]">Pendientes de verificar</p>
          <p className="font-display text-2xl font-bold text-[#FDE68A] tabular-nums">
            {totals.pendingCount}
          </p>
        </div>
      </div>

      {/* Author payout eligibility + private bank details */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-3">
        <h3 className="font-display text-base font-bold text-[#F9F4E8] inline-flex items-center gap-2">
          <Landmark className="w-4 h-4 text-[#F4C96B]" />
          <span>Saldos por autor y datos bancarios</span>
        </h3>

        {authorSummaries.length === 0 ? (
          <p className="text-xs text-[#B0B7CF]">Aún no hay donaciones registradas.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {authorSummaries.map((a) => {
              const eligible = a.confirmedShare >= ROYALTY_CONFIG.minPayoutUsd;
              const bank = bankMap[a.authorId];
              const bankLoaded = a.authorId in bankMap;

              return (
                <div
                  key={a.authorId}
                  className="p-3.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/14 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F9F4E8] truncate">
                        {a.authorName}{' '}
                        <span className="text-xs font-normal text-[#F4C96B]">@{a.authorHandle}</span>
                      </p>
                      <p className="text-[11px] text-[#B0B7CF] tabular-nums">
                        Confirmado (70%):{' '}
                        <strong className="text-[#7DF3B4]">${a.confirmedShare.toFixed(2)} USD</strong>{' '}
                        · {a.confirmedCount} conf. · {a.pendingCount} pend.
                        {a.paidShare > 0 ? ` · Pagado: $${a.paidShare.toFixed(2)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                          eligible
                            ? 'bg-[#142B22] text-[#7DF3B4] border-[#7DF3B4]/35'
                            : 'bg-[#191F36] text-[#B0B7CF] border-white/10'
                        }`}
                      >
                        {eligible ? 'Elegible pago día 10' : 'Bajo mínimo ($10)'}
                      </span>

                      {!bankLoaded && (
                        <button
                          type="button"
                          disabled={loadingBankId === a.authorId}
                          onClick={() => void handleRevealBank(a.authorId)}
                          className="min-h-[32px] px-3 rounded-lg bg-[#191F36] hover:bg-[#222A46] text-[11px] font-semibold text-[#F4C96B] cursor-pointer disabled:opacity-50"
                        >
                          {loadingBankId === a.authorId ? 'Cargando...' : 'Ver banco'}
                        </button>
                      )}
                    </div>
                  </div>

                  {bankLoaded && (
                    <div className="p-3 rounded-lg bg-[#111526] border border-[#F4C96B]/18 text-[11px] text-[#D4DAEE]">
                      {bank ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <p>
                            <span className="text-[#8C94B0]">Banco:</span>{' '}
                            <strong className="text-[#F9F4E8]">{bank.bankName}</strong> ({bank.country})
                          </p>
                          <p>
                            <span className="text-[#8C94B0]">Titular:</span>{' '}
                            <strong className="text-[#F9F4E8]">{bank.accountHolder}</strong>
                          </p>
                          <p className="tabular-nums">
                            <span className="text-[#8C94B0]">Cuenta ({bank.accountType}):</span>{' '}
                            <strong className="text-[#F4C96B]">{bank.accountNumber}</strong>
                          </p>
                          {bank.notes && (
                            <p>
                              <span className="text-[#8C94B0]">SWIFT / Notas:</span> {bank.notes}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[#FFB3B9]">
                          Este autor aún no ha completado sus datos bancarios.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Donations Table */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#F9F4E8]">
            Tabla de donaciones ({filteredDonations.length})
          </h3>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | DonationStatus)}
            aria-label="Filtrar estado de donaciones"
            className="min-h-[38px] px-3 rounded-xl bg-[#090B14] border border-[#F4C96B]/20 text-xs text-[#F9F4E8]"
          >
            <option value="all">Todos los estados</option>
            <option value="pendiente">Pendientes</option>
            <option value="confirmada">Confirmadas</option>
            <option value="pagada">Pagadas</option>
            <option value="rechazada">Rechazadas</option>
          </select>
        </div>

        {loading ? (
          <p className="text-xs text-[#B0B7CF] py-6 text-center">Cargando tabla de regalías...</p>
        ) : filteredDonations.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#090B14] text-center text-xs text-[#B0B7CF]">
            Aún no hay donaciones que coincidan con este filtro.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse min-w-[760px] text-xs">
              <thead>
                <tr className="border-b border-[#F4C96B]/18 text-[#9EA7C4] uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 pr-3">Fecha</th>
                  <th className="py-2.5 pr-3">Autor</th>
                  <th className="py-2.5 pr-3">Obra</th>
                  <th className="py-2.5 pr-3">Concepto</th>
                  <th className="py-2.5 pr-3 text-right">Monto</th>
                  <th className="py-2.5 pr-3 text-right">70% Autor</th>
                  <th className="py-2.5 pr-3 text-right">30% VB</th>
                  <th className="py-2.5 pr-3">Estado</th>
                  <th className="py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredDonations.map((d) => (
                  <tr key={d.donationId} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 text-[#D4DAEE] tabular-nums whitespace-nowrap">
                      {d.donationDate}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#F9F4E8] whitespace-nowrap">{d.authorName}</p>
                      <p className="text-[11px] text-[#F4C96B]">@{d.authorHandle}</p>
                    </td>
                    <td className="py-3 pr-3 text-[#E4E7F5] max-w-[160px] truncate">
                      {d.comicTitle}
                    </td>
                    <td className="py-3 pr-3 text-[#B0B7CF] whitespace-nowrap">{d.concept}</td>
                    <td className="py-3 pr-3 text-right font-semibold text-[#F9F4E8] tabular-nums whitespace-nowrap">
                      ${d.amount.toFixed(2)}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-[#7DF3B4] tabular-nums whitespace-nowrap">
                      ${d.authorShare.toFixed(2)}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-[#F4C96B] tabular-nums whitespace-nowrap">
                      ${d.platformShare.toFixed(2)}
                    </td>
                    <td className="py-3 pr-3">
                      <select
                        value={d.status}
                        disabled={busyId === d.donationId}
                        onChange={(e) =>
                          void handleStatusChange(d.donationId, e.target.value as DonationStatus)
                        }
                        aria-label={`Estado de donación ${d.donationId}`}
                        className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer bg-[#090B14] ${STATUS_STYLES[d.status]}`}
                      >
                        {(Object.keys(STATUS_LABELS) as DonationStatus[]).map((st) => (
                          <option key={st} value={st} className="bg-[#090B14] text-[#F9F4E8]">
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {d.status === 'pendiente' && (
                          <button
                            type="button"
                            disabled={busyId === d.donationId}
                            onClick={() => void handleStatusChange(d.donationId, 'confirmada')}
                            title="Confirmar pago recibido en Wompi"
                            className="min-h-[32px] px-2 rounded-lg bg-[#142B22] hover:bg-[#1C3D30] text-[#7DF3B4] inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirmar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === d.donationId}
                          onClick={() => void handleDelete(d.donationId)}
                          aria-label="Eliminar registro"
                          className="min-h-[32px] min-w-[32px] rounded-lg text-[#8C94B0] hover:text-[#FF7B85] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
