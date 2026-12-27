import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Rocket,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  confirmBoostAndFeatureComic,
  deleteBoost,
  fetchAllBoosts,
  updateBoostStatus,
} from '../services/boostService';
import { BOOST_CONFIG, type BoostStatus, type ComicBoost } from '../types';

const STATUS_LABELS: Record<BoostStatus, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Activa (30 días)',
  expirada: 'Expirada',
  rechazada: 'Rechazada',
};

const STATUS_STYLES: Record<BoostStatus, string> = {
  pendiente: 'bg-[#F59E0B]/16 text-[#FDE68A] border-[#F59E0B]/35',
  confirmada: 'bg-[#142B22] text-[#7DF3B4] border-[#7DF3B4]/35',
  expirada: 'bg-[#182238] text-[#B0B7CF] border-[#93C5FD]/25',
  rechazada: 'bg-[#261015] text-[#FF8A93] border-[#DC323C]/35',
};

function formatExpiry(expiresAtMs: number): string {
  if (!expiresAtMs || expiresAtMs <= 0) return 'Sin activar';
  return new Date(expiresAtMs).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function remainingDaysLabel(boost: ComicBoost): string {
  if (boost.status !== 'confirmada' || !boost.expiresAtMs) return '—';
  const diffMs = boost.expiresAtMs - Date.now();
  if (diffMs <= 0) return 'Plazo cumplido';
  const days = Math.max(1, Math.ceil(diffMs / 86_400_000));
  return `${days} ${days === 1 ? 'día restante' : 'días restantes'}`;
}

interface AdminBoostsTabProps {
  onToast: (msg: string) => void;
  onComicFeaturedUpdated?: (comicId: string, isFeatured: boolean, featuredUntilMs: number) => void;
}

export function AdminBoostsTab({ onToast, onComicFeaturedUpdated }: AdminBoostsTabProps) {
  const [boosts, setBoosts] = useState<ComicBoost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | BoostStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBoosts = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAllBoosts();
      setBoosts(list);
    } catch {
      setErrorMsg('No pudimos cargar las solicitudes de impulso.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBoosts();
  }, []);

  const handleConfirm = async (boost: ComicBoost) => {
    setBusyId(boost.boostId);
    setErrorMsg(null);
    try {
      const { activatedAt, expiresAtMs } = await confirmBoostAndFeatureComic(boost);
      setBoosts((prev) =>
        prev.map((b) =>
          b.boostId === boost.boostId
            ? { ...b, status: 'confirmada', activatedAt, expiresAtMs }
            : b,
        ),
      );
      onComicFeaturedUpdated?.(boost.comicId, true, expiresAtMs);
      onToast(`«${boost.comicTitle}» confirmada e impulsada por ${boost.durationDays} días.`);
    } catch {
      setErrorMsg('No pudimos confirmar y activar el impulso.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (boost: ComicBoost, nextStatus: BoostStatus) => {
    setBusyId(boost.boostId);
    setErrorMsg(null);
    try {
      await updateBoostStatus(boost, nextStatus);
      const shouldClear = nextStatus === 'expirada' || nextStatus === 'rechazada';
      setBoosts((prev) =>
        prev.map((b) =>
          b.boostId === boost.boostId
            ? {
                ...b,
                status: nextStatus,
                ...(shouldClear ? { expiresAtMs: 0 } : {}),
              }
            : b,
        ),
      );
      if (shouldClear && boost.status === 'confirmada') {
        onComicFeaturedUpdated?.(boost.comicId, false, 0);
      }
      onToast(`Estado actualizado a «${STATUS_LABELS[nextStatus]}».`);
    } catch {
      setErrorMsg('No pudimos actualizar el estado de este impulso.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (boostId: string) => {
    setBusyId(boostId);
    setErrorMsg(null);
    try {
      await deleteBoost(boostId);
      setBoosts((prev) => prev.filter((b) => b.boostId !== boostId));
      onToast('Registro de impulso eliminado.');
    } catch {
      setErrorMsg('No pudimos eliminar este registro.');
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const now = Date.now();
    const pending = boosts.filter((b) => b.status === 'pendiente');
    const active = boosts.filter(
      (b) => b.status === 'confirmada' && b.expiresAtMs > now,
    );
    const confirmedRevenue = boosts
      .filter((b) => b.status === 'confirmada' || b.status === 'expirada')
      .reduce((sum, b) => sum + b.amount, 0);
    const ended = boosts.filter(
      (b) =>
        b.status === 'rechazada' ||
        b.status === 'expirada' ||
        (b.status === 'confirmada' && b.expiresAtMs > 0 && b.expiresAtMs <= now),
    );

    return {
      pendingCount: pending.length,
      activeCount: active.length,
      confirmedRevenue,
      endedCount: ended.length,
    };
  }, [boosts]);

  const filtered = useMemo(() => {
    if (filterStatus === 'all') return boosts;
    return boosts.filter((b) => b.status === filterStatus);
  }, [boosts, filterStatus]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F9F4E8] inline-flex items-center gap-2">
            <Rocket className="w-5 h-5 text-[#F4C96B]" />
            <span>Impulsos de obras (${BOOST_CONFIG.amount} USD / {BOOST_CONFIG.durationDays} días)</span>
          </h2>
          <p className="text-xs text-[#B0B7CF] mt-0.5">
            Confirma los pagos realizados en Wompi para activar automáticamente la obra en la
            sección de Destacadas por {BOOST_CONFIG.durationDays} días.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBoosts()}
          disabled={loading}
          className="min-h-[38px] px-3.5 rounded-lg bg-[#111526] hover:bg-[#191F36] border border-[#F4C96B]/20 text-xs font-semibold text-[#F4C96B] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="p-3.5 rounded-xl bg-[#DC323C]/12 border border-[#DC323C]/40 text-xs text-[#FFB3B9]"
        >
          {errorMsg}
        </p>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F59E0B]/25">
          <p className="text-[11px] text-[#B0B7CF]">Pendientes por confirmar</p>
          <p className="font-display text-2xl font-bold text-[#FDE68A] tabular-nums mt-1">
            {stats.pendingCount}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#7DF3B4]/25">
          <p className="text-[11px] text-[#B0B7CF]">Impulsos activos</p>
          <p className="font-display text-2xl font-bold text-[#7DF3B4] tabular-nums mt-1">
            {stats.activeCount}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/25">
          <p className="text-[11px] text-[#B0B7CF]">Ingresos confirmados</p>
          <p className="font-display text-2xl font-bold text-[#F4C96B] tabular-nums mt-1">
            ${stats.confirmedRevenue.toFixed(2)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10">
          <p className="text-[11px] text-[#B0B7CF]">Expirados / rechazados</p>
          <p className="font-display text-2xl font-bold text-[#D4DAEE] tabular-nums mt-1">
            {stats.endedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'all', label: `Todas (${boosts.length})` },
            { id: 'pendiente', label: 'Pendientes' },
            { id: 'confirmada', label: 'Activas' },
            { id: 'expirada', label: 'Expiradas' },
            { id: 'rechazada', label: 'Rechazadas' },
          ] as const
        ).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilterStatus(id)}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              filterStatus === id
                ? 'bg-[#F4C96B] text-[#090B14]'
                : 'bg-[#111526] text-[#B0B7CF] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Table / list */}
      {loading ? (
        <div className="rounded-2xl bg-[#111526] p-8 text-center text-sm text-[#B0B7CF]">
          Cargando solicitudes de impulso...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#111526] p-8 text-center text-sm text-[#B0B7CF]">
          No hay solicitudes de impulso en esta categoría.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((boost) => {
            const isExpiredNow =
              boost.status === 'confirmada' && boost.expiresAtMs > 0 && boost.expiresAtMs <= Date.now();
            const isBusy = busyId === boost.boostId;
            return (
              <div
                key={boost.boostId}
                className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/16 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[#F9F4E8] truncate">
                        {boost.comicTitle}
                      </h3>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          isExpiredNow ? STATUS_STYLES.expirada : STATUS_STYLES[boost.status]
                        }`}
                      >
                        {isExpiredNow ? 'Plazo cumplido' : STATUS_LABELS[boost.status]}
                      </span>
                    </div>
                    <p className="text-xs text-[#B0B7CF] mt-1">
                      Autor: <span className="text-[#F9F4E8]">{boost.authorName}</span> (@
                      {boost.authorHandle}) · Solicitud: {boost.requestDate}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-display text-lg font-bold text-[#F4C96B] tabular-nums">
                      ${boost.amount.toFixed(2)} USD
                    </p>
                    <p className="text-[11px] text-[#9EA7C4] tabular-nums">
                      {boost.durationDays} días en Destacadas
                    </p>
                  </div>
                </div>

                {boost.status === 'confirmada' && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#D4DAEE] bg-[#090B14]/70 rounded-xl px-3.5 py-2 border border-white/5">
                    <span>Activada: {boost.activatedAt || '—'}</span>
                    <span>Vence: {formatExpiry(boost.expiresAtMs)}</span>
                    <span className="inline-flex items-center gap-1 text-[#7DF3B4] font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      {remainingDaysLabel(boost)}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {boost.status !== 'confirmada' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleConfirm(boost)}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#142B22] hover:bg-[#1B3B2E] border border-[#7DF3B4]/35 text-xs font-bold text-[#7DF3B4] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirmar pago y activar {boost.durationDays} días</span>
                    </button>
                  )}

                  {boost.status === 'confirmada' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(boost, 'expirada')}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#191F36] hover:bg-[#222A46] text-xs font-semibold text-[#D4DAEE] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Finalizar impulso</span>
                    </button>
                  )}

                  {boost.status === 'pendiente' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(boost, 'rechazada')}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#261015] hover:bg-[#3A161F] border border-[#DC323C]/35 text-xs font-semibold text-[#FF8A93] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Rechazar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(boost.boostId)}
                    aria-label="Eliminar registro"
                    className="min-h-[38px] min-w-[38px] ml-auto rounded-lg text-[#8C94B0] hover:text-[#FF7B85] hover:bg-white/5 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
