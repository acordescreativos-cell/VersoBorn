import { useEffect, useMemo, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Clock,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  BUG_REPORT_SCREEN_LABELS,
  BUG_REPORT_STATUS_META,
  deleteBugReport,
  fetchBugReports,
  updateBugReportStatus,
} from '../services/bugReportService';
import { LIMITS, type BugReport, type BugReportStatus } from '../types';

interface AdminBugReportsTabProps {
  onToast: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
}

type StatusFilter = 'all' | BugReportStatus;

const ROLE_LABELS: Record<BugReport['reporterRole'], string> = {
  invitado: 'Invitado',
  lector: 'Lector',
  autor: 'Autor',
};

function formatDateTime(raw: unknown): string {
  const sec = (raw as { seconds?: number } | undefined)?.seconds;
  if (!sec) return 'Reciente';
  return new Date(sec * 1000).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminBugReportsTab({
  onToast,
  onPendingCountChange,
}: AdminBugReportsTabProps) {
  const [reports, setReports] = useState<BugReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, BugReportStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadReports = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchBugReports(120);
      setReports(data);
      const nextStatuses: Record<string, BugReportStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const r of data) {
        nextStatuses[r.reportId] = r.status;
        nextNotes[r.reportId] = r.adminNotes ?? '';
      }
      setDraftStatuses(nextStatuses);
      setDraftNotes(nextNotes);
      onPendingCountChange?.(data.filter((r) => r.status === 'pendiente').length);
    } catch {
      setErrorMsg('No pudimos cargar los reportes de fallas en este momento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    let pendiente = 0;
    let en_revision = 0;
    let resuelto = 0;
    let descartado = 0;
    for (const r of reports) {
      if (r.status === 'pendiente') pendiente += 1;
      else if (r.status === 'en_revision') en_revision += 1;
      else if (r.status === 'resuelto') resuelto += 1;
      else descartado += 1;
    }
    return {
      total: reports.length,
      pendiente,
      en_revision,
      resuelto,
      descartado,
    };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.message.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        BUG_REPORT_SCREEN_LABELS[r.screen].toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.contactEmail.toLowerCase().includes(q) ||
        r.deviceInfo.toLowerCase().includes(q) ||
        r.adminNotes.toLowerCase().includes(q)
      );
    });
  }, [reports, statusFilter, searchQuery]);

  const handleSave = async (report: BugReport) => {
    const nextStatus = draftStatuses[report.reportId] ?? report.status;
    const nextNotes = (draftNotes[report.reportId] ?? report.adminNotes ?? '').trim();
    setSavingId(report.reportId);
    try {
      await updateBugReportStatus(report.reportId, nextStatus, nextNotes);
      setReports((prev) => {
        const nextList = prev.map((item) =>
          item.reportId === report.reportId
            ? {
                ...item,
                status: nextStatus,
                adminNotes: nextNotes,
                updatedAt: { seconds: Math.floor(Date.now() / 1000) },
              }
            : item,
        );
        onPendingCountChange?.(nextList.filter((r) => r.status === 'pendiente').length);
        return nextList;
      });
      onToast('Seguimiento del reporte guardado.');
    } catch {
      onToast('No pudimos guardar el seguimiento. Inténtalo de nuevo.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (reportId: string) => {
    setDeletingId(reportId);
    try {
      await deleteBugReport(reportId);
      setReports((prev) => {
        const nextList = prev.filter((item) => item.reportId !== reportId);
        onPendingCountChange?.(nextList.filter((r) => r.status === 'pendiente').length);
        return nextList;
      });
      onToast('Reporte eliminado.');
    } catch {
      onToast('No pudimos eliminar el reporte.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F9F4E8] inline-flex items-center gap-2">
            <Bug className="w-5 h-5 text-[#FF7B85]" />
            <span>Reportes de fallas</span>
          </h2>
          <p className="text-xs text-[#B0B7CF] mt-0.5">
            Mensajes enviados desde Bienvenida, Catálogo, Perfil del lector y Perfil de autor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#111526] border border-[#F4C96B]/22 hover:bg-[#191F36] text-xs font-semibold text-[#F9F4E8] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#111526] border border-[#F4C96B]/18 p-4">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#F4C96B]" />
            <span>Pendientes</span>
          </p>
          <p className="font-display text-2xl font-extrabold text-[#F4C96B] mt-1 tabular-nums">
            {counts.pendiente}
          </p>
        </div>
        <div className="rounded-2xl bg-[#111526] border border-[#4D9EFF]/20 p-4">
          <p className="text-[11px] text-[#B0B7CF]">En revisión</p>
          <p className="font-display text-2xl font-extrabold text-[#7AB8FF] mt-1 tabular-nums">
            {counts.en_revision}
          </p>
        </div>
        <div className="rounded-2xl bg-[#111526] border border-[#34D399]/20 p-4">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#6EE7B7]" />
            <span>Resueltos</span>
          </p>
          <p className="font-display text-2xl font-extrabold text-[#6EE7B7] mt-1 tabular-nums">
            {counts.resuelto}
          </p>
        </div>
        <div className="rounded-2xl bg-[#111526] border border-[#F4C96B]/12 p-4">
          <p className="text-[11px] text-[#B0B7CF]">Total recibidos</p>
          <p className="font-display text-2xl font-extrabold text-[#F9F4E8] mt-1 tabular-nums">
            {counts.total}
          </p>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `Todos (${counts.total})` },
              { id: 'pendiente', label: `Pendientes (${counts.pendiente})` },
              { id: 'en_revision', label: `En revisión (${counts.en_revision})` },
              { id: 'resuelto', label: `Resueltos (${counts.resuelto})` },
              { id: 'descartado', label: `Descartados (${counts.descartado})` },
            ] as const
          ).map(({ id, label }) => {
            const active = statusFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#111526] text-[#B0B7CF] hover:text-[#F9F4E8] border border-[#F4C96B]/14'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <label className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#8C94B0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar reporte..."
            className="min-h-[38px] w-full rounded-xl bg-[#111526] border border-[#F4C96B]/18 pl-9 pr-3 text-xs text-[#F9F4E8] placeholder:text-[#6E7694] focus:outline-none focus:ring-2 focus:ring-[#F4C96B]"
          />
        </label>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="p-3.5 rounded-xl bg-[#DC323C]/14 border border-[#DC323C]/40 text-xs text-[#FFB3B9]"
        >
          {errorMsg}
        </p>
      )}

      {loading ? (
        <div className="rounded-2xl bg-[#111526] p-8 text-center text-sm text-[#B0B7CF]">
          Cargando reportes...
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-2xl bg-[#111526] border border-[#F4C96B]/12 p-8 text-center text-sm text-[#B0B7CF]">
          {reports.length === 0
            ? 'Todavía no hay reportes de fallas.'
            : 'No hay reportes que coincidan con ese filtro.'}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {filteredReports.map((r) => {
            const meta = BUG_REPORT_STATUS_META[r.status];
            const draftStatus = draftStatuses[r.reportId] ?? r.status;
            const draftNote = draftNotes[r.reportId] ?? r.adminNotes ?? '';
            const hasChanges =
              draftStatus !== r.status || draftNote.trim() !== (r.adminNotes ?? '').trim();

            return (
              <article
                key={r.reportId}
                className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-xs font-semibold text-[#F9F4E8]">{r.category}</span>
                    <span className="text-[#6E7694]">·</span>
                    <span className="text-xs text-[#F4C96B]">
                      {BUG_REPORT_SCREEN_LABELS[r.screen]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#8C94B0]">
                      {formatDateTime(r.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(r.reportId)}
                      disabled={deletingId === r.reportId}
                      aria-label="Eliminar reporte"
                      className="min-h-[32px] min-w-[32px] rounded-lg text-[#8C94B0] hover:text-[#FF7B85] hover:bg-[#191F36] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#F9F4E8] leading-relaxed whitespace-pre-wrap bg-[#090B14]/70 border border-[#F4C96B]/10 rounded-xl p-3">
                  {r.message}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#B0B7CF]">
                  <span>
                    <strong className="text-[#D4DAEE]">Reportó:</strong>{' '}
                    {r.reporterName || 'Anónimo'} ({ROLE_LABELS[r.reporterRole]})
                  </span>
                  {r.contactEmail && (
                    <span className="inline-flex items-center gap-1 text-[#7AB8FF]">
                      <Mail className="w-3 h-3" />
                      <span>{r.contactEmail}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[#8C94B0]">
                    <MonitorSmartphone className="w-3 h-3" />
                    <span>{r.deviceInfo || 'Sin datos de dispositivo'}</span>
                  </span>
                </div>

                <div className="pt-2 border-t border-[#F4C96B]/12 flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <label className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-semibold text-[#B0B7CF]">Estado:</span>
                      <select
                        value={draftStatus}
                        onChange={(e) =>
                          setDraftStatuses((prev) => ({
                            ...prev,
                            [r.reportId]: e.target.value as BugReportStatus,
                          }))
                        }
                        className="min-h-[36px] rounded-lg bg-[#090B14] border border-[#F4C96B]/22 px-2.5 text-xs text-[#F9F4E8] focus:outline-none focus:ring-2 focus:ring-[#F4C96B]"
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="en_revision">En revisión</option>
                        <option value="resuelto">Resuelto</option>
                        <option value="descartado">Descartado</option>
                      </select>
                    </label>

                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({
                            ...prev,
                            [r.reportId]: e.target.value.slice(0, LIMITS.bugAdminNotesMax),
                          }))
                        }
                        maxLength={LIMITS.bugAdminNotesMax}
                        placeholder="Nota interna de seguimiento (ej. revisado en celular, corregido...)"
                        className="min-h-[36px] w-full rounded-lg bg-[#090B14] border border-[#F4C96B]/18 px-3 text-xs text-[#F9F4E8] placeholder:text-[#6E7694] focus:outline-none focus:ring-2 focus:ring-[#F4C96B]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSave(r)}
                      disabled={savingId === r.reportId || !hasChanges}
                      className="min-h-[36px] px-3.5 rounded-lg bg-[#F4C96B] hover:bg-[#F9D989] disabled:opacity-45 text-[#090B14] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingId === r.reportId ? 'Guardando...' : 'Guardar seguimiento'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
