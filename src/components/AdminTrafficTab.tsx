import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  BookOpen,
  Check,
  Copy,
  EyeOff,
  Filter,
  Globe2,
  Link2,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  buildDailyTrafficSeries,
  fetchReadCountries,
  fetchSiteTraffic,
  getCountryFlag,
  getCountryNameEs,
  getTrafficDayKey,
  isOwnTrafficExcluded,
  reclassifyVisitsAsInternal,
  setOwnTrafficExcluded,
  TRAFFIC_SOURCE_META,
} from '../services/trafficService';
import type { DailyReadCountryStat, DailyTrafficStat } from '../types';
import { formatCompactCount } from '../utils/discoveryAlgorithm';

type RangeDays = 7 | 14 | 30;

function formatDayShort(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  if (!y || !m || !d) return dayKey;
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
  });
}

function formatDayCompact(dayKey: string): string {
  const [, m, d] = dayKey.split('-');
  if (!m || !d) return dayKey;
  return `${d}/${m}`;
}

function getTopSourceForDay(day: DailyTrafficStat): { label: string; count: number; textColor: string } | null {
  let best: { label: string; count: number; textColor: string } | null = null;
  for (const meta of TRAFFIC_SOURCE_META) {
    const count = day[meta.key] ?? 0;
    if (count > 0 && (!best || count > best.count)) {
      best = { label: meta.label, count, textColor: meta.textColor };
    }
  }
  return best;
}

export function AdminTrafficTab() {
  const [rows, setRows] = useState<DailyTrafficStat[]>([]);
  const [countryRows, setCountryRows] = useState<DailyReadCountryStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => getTrafficDayKey());

  // Device exclusion controls
  const [deviceExcluded, setDeviceExcluded] = useState<boolean>(() => isOwnTrafficExcluded());
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedUtmKey, setCopiedUtmKey] = useState<string | null>(null);

  // Reclassification tool for today's mixed test visits
  const [showReclassify, setShowReclassify] = useState(false);
  const [visitsToMoveInput, setVisitsToMoveInput] = useState('');
  const [uniqueToMoveInput, setUniqueToMoveInput] = useState('');
  const [reclassifying, setReclassifying] = useState(false);
  const [reclassifyMsg, setReclassifyMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null,
  );

  const siteOrigin = useMemo(() => {
    if (typeof window === 'undefined') return 'https://versoborn.vercel.app';
    return window.location.origin;
  }, []);

  const reviewLink = `${siteOrigin}/?modo=revision`;

  const loadTraffic = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, countries] = await Promise.all([
        fetchSiteTraffic(60),
        fetchReadCountries(200).catch(() => [] as DailyReadCountryStat[]),
      ]);
      setRows(list);
      setCountryRows(countries);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('resource-exhausted') || msg.includes('Quota')) {
        setErrorMsg(
          'Cuota diaria gratuita de Firebase alcanzada. Las estadísticas volverán a cargar cuando se reinicie a medianoche (hora del Pacífico).',
        );
      } else {
        setErrorMsg('No pudimos cargar las estadísticas de tráfico.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTraffic();
  }, []);

  const handleToggleDeviceExcluded = () => {
    const next = !deviceExcluded;
    setOwnTrafficExcluded(next);
    setDeviceExcluded(next);
  };

  const handleCopyReviewLink = async () => {
    try {
      await navigator.clipboard.writeText(reviewLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCopyUtmLink = async (key: string, utmValue: string) => {
    try {
      await navigator.clipboard.writeText(`${siteOrigin}/?utm_source=${utmValue}`);
      setCopiedUtmKey(key);
      window.setTimeout(() => setCopiedUtmKey(null), 2000);
    } catch {
      setCopiedUtmKey(null);
    }
  };

  const summary = useMemo(() => {
    const series30 = buildDailyTrafficSeries(rows, 30);
    const series7 = series30.slice(-7);
    const todayKey = getTrafficDayKey();
    const today = series30.find((d) => d.dayKey === todayKey) ?? {
      dayKey: todayKey,
      visits: 0,
      uniqueVisitors: 0,
      signedInVisits: 0,
      mobileVisits: 0,
      desktopVisits: 0,
      internalVisits: 0,
      botVisits: 0,
      catalogVisits: 0,
      workOpens: 0,
      chapterReads: 0,
    };
    const yesterday = series30.length >= 2 ? series30[series30.length - 2] : null;

    const sumVisits7 = series7.reduce((s, d) => s + d.visits, 0);
    const sumUnique7 = series7.reduce((s, d) => s + d.uniqueVisitors, 0);
    const sumVisits30 = series30.reduce((s, d) => s + d.visits, 0);
    const sumUnique30 = series30.reduce((s, d) => s + d.uniqueVisitors, 0);
    const sumMobile30 = series30.reduce((s, d) => s + d.mobileVisits, 0);
    const sumDesktop30 = series30.reduce((s, d) => s + d.desktopVisits, 0);
    const sumSignedIn30 = series30.reduce((s, d) => s + d.signedInVisits, 0);
    const sumInternal30 = series30.reduce((s, d) => s + (d.internalVisits ?? 0), 0);
    const sumBots30 = series30.reduce((s, d) => s + (d.botVisits ?? 0), 0);

    const deviceTotal = sumMobile30 + sumDesktop30;
    const mobilePct = deviceTotal > 0 ? Math.round((sumMobile30 / deviceTotal) * 100) : 0;
    const desktopPct = deviceTotal > 0 ? 100 - mobilePct : 0;
    const signedInPct = sumVisits30 > 0 ? Math.round((sumSignedIn30 / sumVisits30) * 100) : 0;

    return {
      today,
      yesterday,
      sumVisits7,
      sumUnique7,
      sumVisits30,
      sumUnique30,
      sumMobile30,
      sumDesktop30,
      sumSignedIn30,
      sumInternal30,
      sumBots30,
      mobilePct,
      desktopPct,
      signedInPct,
    };
  }, [rows]);

  const chartSeries = useMemo(
    () => buildDailyTrafficSeries(rows, rangeDays),
    [rows, rangeDays],
  );

  const sourceBreakdown = useMemo(() => {
    const items = TRAFFIC_SOURCE_META.map((meta) => {
      const value = chartSeries.reduce((sum, day) => sum + (day[meta.key] ?? 0), 0);
      return {
        ...meta,
        value,
      };
    });
    const totalAttributed = items.reduce((s, item) => s + item.value, 0);
    const ranked = [...items]
      .sort((a, b) => b.value - a.value)
      .map((item) => ({
        ...item,
        pct: totalAttributed > 0 ? Math.round((item.value / totalAttributed) * 100) : 0,
      }));
    return {
      totalAttributed,
      ranked,
      activeCount: ranked.filter((x) => x.value > 0).length,
    };
  }, [chartSeries]);

  const funnel = useMemo(() => {
    const visits = chartSeries.reduce((s, d) => s + d.visits, 0);
    const catalog = chartSeries.reduce((s, d) => s + (d.catalogVisits ?? 0), 0);
    const works = chartSeries.reduce((s, d) => s + (d.workOpens ?? 0), 0);
    const reads = chartSeries.reduce((s, d) => s + (d.chapterReads ?? 0), 0);
    const base = Math.max(1, visits);

    return {
      visits,
      steps: [
        {
          id: 'visits',
          label: 'Visitas reales',
          value: visits,
          pct: visits > 0 ? 100 : 0,
          barColor: 'bg-[#F4C96B]',
          textColor: 'text-[#F4C96B]',
        },
        {
          id: 'catalog',
          label: 'Entraron al catálogo',
          value: catalog,
          pct: visits > 0 ? Math.min(100, Math.round((catalog / base) * 100)) : 0,
          barColor: 'bg-[#7DF3B4]',
          textColor: 'text-[#7DF3B4]',
        },
        {
          id: 'works',
          label: 'Abrieron una obra',
          value: works,
          pct: visits > 0 ? Math.min(100, Math.round((works / base) * 100)) : 0,
          barColor: 'bg-[#7AB8FF]',
          textColor: 'text-[#7AB8FF]',
        },
        {
          id: 'reads',
          label: 'Leyeron un capítulo',
          value: reads,
          pct: visits > 0 ? Math.min(100, Math.round((reads / base) * 100)) : 0,
          barColor: 'bg-[#F28482]',
          textColor: 'text-[#F28482]',
        },
      ],
    };
  }, [chartSeries]);

  const maxMetric = useMemo(
    () =>
      Math.max(
        1,
        ...chartSeries.map((d) => Math.max(d.visits, d.uniqueVisitors, d.chapterReads ?? 0)),
      ),
    [chartSeries],
  );

  const selectedDay =
    chartSeries.find((d) => d.dayKey === selectedDayKey) ??
    chartSeries[chartSeries.length - 1] ??
    null;

  const selectedDaySources = useMemo(() => {
    if (!selectedDay) return [];
    return TRAFFIC_SOURCE_META.map((meta) => ({
      label: meta.label,
      value: selectedDay[meta.key] ?? 0,
      textColor: meta.textColor,
    }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [selectedDay]);

  const countryBreakdown = useMemo(() => {
    const validDays = new Set(chartSeries.map((d) => d.dayKey));
    const totals = new Map<string, number>();
    for (const item of countryRows) {
      if (!validDays.has(item.dayKey)) continue;
      totals.set(item.countryCode, (totals.get(item.countryCode) ?? 0) + item.reads);
    }
    const totalReads = Array.from(totals.values()).reduce((s, n) => s + n, 0);
    const ranked = Array.from(totals.entries())
      .map(([countryCode, reads]) => ({
        countryCode,
        name: getCountryNameEs(countryCode),
        flag: getCountryFlag(countryCode),
        reads,
        pct: totalReads > 0 ? Math.round((reads / totalReads) * 100) : 0,
      }))
      .sort((a, b) => b.reads - a.reads);
    return { totalReads, ranked };
  }, [countryRows, chartSeries]);

  const topCountryByDay = useMemo(() => {
    const map = new Map<string, { countryCode: string; name: string; flag: string; reads: number }>();
    for (const item of countryRows) {
      const prev = map.get(item.dayKey);
      if (!prev || item.reads > prev.reads) {
        map.set(item.dayKey, {
          countryCode: item.countryCode,
          name: getCountryNameEs(item.countryCode),
          flag: getCountryFlag(item.countryCode),
          reads: item.reads,
        });
      }
    }
    return map;
  }, [countryRows]);

  const selectedDayCountries = useMemo(() => {
    if (!selectedDay) return [];
    return countryRows
      .filter((r) => r.dayKey === selectedDay.dayKey && r.reads > 0)
      .sort((a, b) => b.reads - a.reads)
      .map((r) => ({
        countryCode: r.countryCode,
        name: getCountryNameEs(r.countryCode),
        flag: getCountryFlag(r.countryCode),
        reads: r.reads,
      }));
  }, [countryRows, selectedDay]);

  const tableRows = useMemo(() => [...chartSeries].reverse(), [chartSeries]);

  const handleReclassifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReclassifyMsg(null);
    const visitsMove = Number.parseInt(visitsToMoveInput || '0', 10);
    const uniqueMove = Number.parseInt(uniqueToMoveInput || '0', 10);

    if (!Number.isFinite(visitsMove) || visitsMove <= 0) {
      setReclassifyMsg({
        type: 'error',
        text: 'Ingresa cuántas visitas de prueba deseas mover (mayor a 0).',
      });
      return;
    }

    if (visitsMove > summary.today.visits) {
      setReclassifyMsg({
        type: 'error',
        text: `No puedes mover más de ${summary.today.visits} visitas registradas hoy.`,
      });
      return;
    }

    const safeUnique =
      Number.isFinite(uniqueMove) && uniqueMove > 0
        ? Math.min(uniqueMove, summary.today.uniqueVisitors)
        : 0;

    setReclassifying(true);
    try {
      const updated = await reclassifyVisitsAsInternal(summary.today, visitsMove, safeUnique);
      setRows((prev) => {
        const idx = prev.findIndex((r) => r.dayKey === updated.dayKey);
        if (idx === -1) return [updated, ...prev];
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      });
      setVisitsToMoveInput('');
      setUniqueToMoveInput('');
      setReclassifyMsg({
        type: 'ok',
        text: `Listo: se movieron ${visitsMove} visitas${safeUnique > 0 ? ` y ${safeUnique} únicos` : ''} a revisiones propias.`,
      });
    } catch {
      setReclassifyMsg({
        type: 'error',
        text: 'No se pudo actualizar el conteo. Verifica que hayas desplegado las reglas de Firestore.',
      });
    } finally {
      setReclassifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F9F4E8] inline-flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#F4C96B]" />
            <span>Tráfico real y embudo</span>
          </h2>
          <p className="text-xs text-[#B0B7CF] mt-0.5">
            Visitas humanas reales separadas por plataforma de origen, excluyendo tus revisiones propias y bots/vistas previas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTraffic()}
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

      {/* Device Exclusion Bar */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/18 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                deviceExcluded
                  ? 'bg-[#7DF3B4]/14 text-[#7DF3B4]'
                  : 'bg-[#F4C96B]/14 text-[#F4C96B]'
              }`}
            >
              {deviceExcluded ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F9F4E8]">
                {deviceExcluded
                  ? 'Este dispositivo está en modo revisión propia'
                  : 'Este dispositivo cuenta como visitante normal'}
              </p>
              <p className="text-[11px] text-[#9EA6C2] mt-0.5">
                {deviceExcluded
                  ? 'Tus visitas y lecturas desde este navegador se guardan aparte y no alteran los datos públicos.'
                  : 'Activa la exclusión para que tus pruebas no se mezclen con las visitas de lectores reales.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleDeviceExcluded}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors shrink-0 ${
              deviceExcluded
                ? 'bg-[#090B14] border-white/15 text-[#D4DAEE] hover:bg-[#191F36]'
                : 'bg-[#F4C96B] border-[#F4C96B] text-[#090B14] hover:bg-[#FFE5A6]'
            }`}
          >
            {deviceExcluded ? 'Volver a contar aquí' : 'Excluir este dispositivo'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/8 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-[#B0B7CF] min-w-0">
            <span>Enlace rápido para tu celular (sin iniciar sesión admin):</span>
            <code className="px-2 py-1 rounded-md bg-[#090B14] border border-white/10 text-[#F4C96B] font-mono text-[11px] truncate max-w-[260px] sm:max-w-none">
              {reviewLink}
            </code>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyReviewLink()}
            className="min-h-[32px] px-2.5 rounded-lg bg-[#090B14] hover:bg-[#191F36] border border-white/12 text-[#D4DAEE] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#7DF3B4]" />
                <span className="text-[#7DF3B4]">Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar enlace</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Reclassify Today's Test Visits Tool */}
      {summary.today.visits > 0 && (
        <section className="rounded-2xl bg-[#111526] border border-white/10 p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[#F9F4E8]">
                Separar pruebas de hoy ({summary.today.visits} visitas registradas)
              </h3>
              <p className="text-[11px] text-[#9EA6C2] mt-0.5">
                Si parte de las visitas de hoy fueron pruebas tuyas antes de activar el filtro, muévelas a revisiones propias.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowReclassify((v) => !v);
                setReclassifyMsg(null);
              }}
              className="min-h-[34px] px-3 rounded-lg bg-[#090B14] hover:bg-[#191F36] border border-[#F4C96B]/20 text-[11px] font-semibold text-[#F4C96B] cursor-pointer"
            >
              {showReclassify ? 'Cerrar ajuste' : 'Ajustar visitas de hoy'}
            </button>
          </div>

          {showReclassify && (
            <form
              onSubmit={(e) => void handleReclassifySubmit(e)}
              className="flex flex-wrap items-end gap-3 pt-3 border-t border-white/8"
            >
              <label className="flex flex-col gap-1 text-[11px] text-[#B0B7CF]">
                <span>Visitas propias a mover</span>
                <input
                  type="number"
                  min={1}
                  max={summary.today.visits}
                  value={visitsToMoveInput}
                  onChange={(e) => setVisitsToMoveInput(e.target.value)}
                  placeholder="Ej: 12"
                  className="w-32 min-h-[36px] px-3 rounded-lg bg-[#090B14] border border-white/14 text-xs text-[#F9F4E8] placeholder:text-[#6D7590] focus:outline-none focus:border-[#F4C96B]/60"
                />
              </label>

              <label className="flex flex-col gap-1 text-[11px] text-[#B0B7CF]">
                <span>Únicos propios (opcional)</span>
                <input
                  type="number"
                  min={0}
                  max={summary.today.uniqueVisitors}
                  value={uniqueToMoveInput}
                  onChange={(e) => setUniqueToMoveInput(e.target.value)}
                  placeholder="Ej: 2"
                  className="w-32 min-h-[36px] px-3 rounded-lg bg-[#090B14] border border-white/14 text-xs text-[#F9F4E8] placeholder:text-[#6D7590] focus:outline-none focus:border-[#F4C96B]/60"
                />
              </label>

              <button
                type="submit"
                disabled={reclassifying}
                className="min-h-[36px] px-4 rounded-lg bg-[#F4C96B] hover:bg-[#FFE5A6] text-[#090B14] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {reclassifying ? 'Moviendo...' : 'Mover a revisiones propias'}
              </button>
            </form>
          )}

          {reclassifyMsg && (
            <p
              className={`text-[11px] ${
                reclassifyMsg.type === 'ok' ? 'text-[#7DF3B4]' : 'text-[#FFB3B9]'
              }`}
            >
              {reclassifyMsg.text}
            </p>
          )}
        </section>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#111526] border border-[#F4C96B]/20 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF]">Visitas reales hoy</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F4C96B] tabular-nums">
            {formatCompactCount(summary.today.visits)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            Ayer: {summary.yesterday ? formatCompactCount(summary.yesterday.visits) : 0}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-[#7DF3B4]/20 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#7DF3B4]" />
            <span>Visitantes únicos hoy</span>
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#7DF3B4] tabular-nums">
            {formatCompactCount(summary.today.uniqueVisitors)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            Ayer: {summary.yesterday ? formatCompactCount(summary.yesterday.uniqueVisitors) : 0}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF]">Últimos 7 días</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] tabular-nums">
            {formatCompactCount(summary.sumVisits7)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            {formatCompactCount(summary.sumUnique7)} únicos
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF]">Últimos 30 días</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F9F4E8] tabular-nums">
            {formatCompactCount(summary.sumVisits30)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            {formatCompactCount(summary.sumUnique30)} únicos
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#F4C96B]" />
            <span>Móvil / Escritorio (30d)</span>
          </p>
          <p className="font-display text-2xl font-bold text-[#F9F4E8] tabular-nums">
            {summary.mobilePct}%{' '}
            <span className="text-sm font-sans font-medium text-[#8C94B0]">
              / {summary.desktopPct}%
            </span>
          </p>
          <p className="text-[11px] text-[#8C94B0] inline-flex items-center gap-1 tabular-nums">
            <Monitor className="w-3 h-3" />
            <span>
              {summary.sumMobile30} móvil · {summary.sumDesktop30} PC
            </span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-[#F4C96B]" />
            <span>Sesiones con cuenta (30d)</span>
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F4C96B] tabular-nums">
            {summary.signedInPct}%
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            {summary.sumSignedIn30} de {summary.sumVisits30} visitas
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-[#7AB8FF]/20 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#7AB8FF]" />
            <span>Revisiones propias (30d)</span>
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#7AB8FF] tabular-nums">
            {formatCompactCount(summary.sumInternal30)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            Hoy: {formatCompactCount(summary.today.internalVisits ?? 0)} (separadas)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111526] border border-white/10 flex flex-col gap-1">
          <p className="text-[11px] text-[#B0B7CF] inline-flex items-center gap-1">
            <Bot className="w-3.5 h-3.5 text-[#B0B7CF]" />
            <span>Bots / vistas previas (30d)</span>
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#D4DAEE] tabular-nums">
            {formatCompactCount(summary.sumBots30)}
          </p>
          <p className="text-[11px] text-[#8C94B0] tabular-nums">
            Hoy: {formatCompactCount(summary.today.botVisits ?? 0)} (separados)
          </p>
        </div>
      </div>

      {/* Platform / Traffic Source Breakdown */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#F9F4E8] inline-flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#F4C96B]" />
              <span>Origen de las visitas ({rangeDays} días)</span>
            </h3>
            <p className="text-[11px] text-[#9EA6C2] mt-0.5">
              Detecta desde qué plataforma llega cada visita real (Facebook, Instagram, TikTok, WhatsApp, YouTube, X, Telegram, Google o Directo).
            </p>
          </div>
          <span className="text-[11px] text-[#B0B7CF] tabular-nums">
            {formatCompactCount(sourceBreakdown.totalAttributed)} con origen registrado
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          {sourceBreakdown.ranked.map((item) => (
            <div key={item.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className={`font-medium ${item.value > 0 ? 'text-[#F9F4E8]' : 'text-[#8C94B0]'}`}>
                  {item.label}
                </span>
                <span className="inline-flex items-center gap-2">
                  <strong className={item.value > 0 ? item.textColor : 'text-[#6D7590]'}>
                    {formatCompactCount(item.value)}
                  </strong>
                  <span className="text-[#8C94B0] w-9 text-right">{item.pct}%</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#090B14] overflow-hidden border border-white/6">
                <div
                  className={`h-full rounded-full transition-all ${item.barColor}`}
                  style={{ width: `${item.value > 0 ? Math.max(4, item.pct) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Shareable tagged links so WhatsApp / TikTok attribution is 100% exact even when apps strip referrer */}
        <div className="pt-3.5 border-t border-white/8 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D4DAEE]">
            <Link2 className="w-3.5 h-3.5 text-[#F4C96B]" />
            <span>Enlaces con etiqueta para tus redes (recomendado para WhatsApp y TikTok)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {TRAFFIC_SOURCE_META.filter((m) => m.utmValue !== null).map((meta) => {
              const isCopied = copiedUtmKey === meta.key;
              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => void handleCopyUtmLink(meta.key, meta.utmValue!)}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#090B14] hover:bg-[#191F36] border border-white/12 text-[11px] text-[#D4DAEE] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3 h-3 text-[#7DF3B4]" />
                      <span className="text-[#7DF3B4]">{meta.label} copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-[#8C94B0]" />
                      <span>{meta.label}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#8C94B0]">
            Nota: Facebook, Instagram y TikTok suelen detectarse solos al abrir el enlace dentro de su app; usar estos enlaces garantiza precisión exacta en WhatsApp, bio de TikTok o historias.
          </p>
        </div>
      </section>

      {/* Reads by Country Section */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#F9F4E8] inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#F28482]" />
              <span>Lecturas por país ({rangeDays} días)</span>
            </h3>
            <p className="text-[11px] text-[#9EA6C2] mt-0.5">
              País estimado de cada lectura de capítulo (solo código de país agregado, sin guardar direcciones IP ni datos personales).
            </p>
          </div>
          <span className="text-[11px] text-[#B0B7CF] tabular-nums">
            {formatCompactCount(countryBreakdown.totalReads)} lecturas con país registrado
          </span>
        </div>

        {countryBreakdown.ranked.length === 0 ? (
          <p className="text-xs text-[#8C94B0] py-2">
            Las lecturas por país comenzarán a aparecer cuando los lectores avancen dentro de un capítulo.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {countryBreakdown.ranked.map((item) => (
              <div key={item.countryCode} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#F9F4E8] inline-flex items-center gap-2 min-w-0 truncate">
                    <span aria-hidden="true" className="text-sm leading-none shrink-0">
                      {item.flag}
                    </span>
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-2 shrink-0">
                    <strong className="text-[#F28482]">{formatCompactCount(item.reads)}</strong>
                    <span className="text-[#8C94B0] w-9 text-right">{item.pct}%</span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#090B14] overflow-hidden border border-white/6">
                  <div
                    className="h-full rounded-full transition-all bg-[#F28482]"
                    style={{ width: `${Math.max(4, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-[#8C94B0]">
          Nota: este desglose comenzó a registrarse con esta actualización; las lecturas previas al cambio no incluyen país.
        </p>
      </section>

      {/* Funnel Section */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#F9F4E8] inline-flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#F4C96B]" />
              <span>Embudo real de lectura ({rangeDays} días)</span>
            </h3>
            <p className="text-[11px] text-[#9EA6C2] mt-0.5">
              Mide cuántas visitas reales avanzan al catálogo, abren una obra y leen al menos un capítulo.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#F28482]">
            <BookOpen className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {funnel.steps[3].value} lecturas registradas
            </span>
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {funnel.steps.map((step) => (
            <div key={step.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#D4DAEE] font-medium">{step.label}</span>
                <span className="inline-flex items-center gap-2">
                  <strong className={step.textColor}>{formatCompactCount(step.value)}</strong>
                  <span className="text-[#8C94B0] w-10 text-right">{step.pct}%</span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#090B14] overflow-hidden border border-white/6">
                <div
                  className={`h-full rounded-full transition-all ${step.barColor}`}
                  style={{ width: `${step.value > 0 ? Math.max(3, step.pct) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-[#8C94B0]">
          Nota: los pasos «Catálogo», «Obras» y «Lecturas» comenzaron a medirse con esta actualización; las visitas previas al cambio solo aparecen en la primera barra.
        </p>
      </section>

      {/* Bar Chart */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/16 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#F9F4E8]">
              Actividad diaria
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#B0B7CF] mt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F4C96B]" /> Visitas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#7DF3B4]" /> Únicos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F28482]" /> Lecturas
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {([7, 14, 30] as RangeDays[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  rangeDays === days
                    ? 'bg-[#F4C96B] text-[#090B14]'
                    : 'bg-[#090B14] text-[#B0B7CF] hover:text-white'
                }`}
              >
                {days} días
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-44 flex items-center justify-center text-xs text-[#B0B7CF]">
            Cargando tráfico...
          </div>
        ) : (
          <>
            <div className="overflow-x-auto no-scrollbar pb-1">
              <div
                className="flex items-end gap-1.5 sm:gap-2 h-44 pt-4"
                style={{ minWidth: rangeDays === 30 ? '540px' : '100%' }}
              >
                {chartSeries.map((day, idx) => {
                  const totalPct =
                    day.visits > 0 ? Math.max(6, Math.round((day.visits / maxMetric) * 100)) : 2;
                  const uniquePct =
                    day.uniqueVisitors > 0
                      ? Math.max(6, Math.round((day.uniqueVisitors / maxMetric) * 100))
                      : 0;
                  const readsCount = day.chapterReads ?? 0;
                  const readsPct =
                    readsCount > 0 ? Math.max(6, Math.round((readsCount / maxMetric) * 100)) : 0;
                  const isSelected = selectedDay?.dayKey === day.dayKey;

                  return (
                    <button
                      key={day.dayKey}
                      type="button"
                      onClick={() => setSelectedDayKey(day.dayKey)}
                      title={`${formatDayShort(day.dayKey)}: ${day.visits} visitas, ${day.uniqueVisitors} únicos, ${readsCount} lecturas`}
                      className={`flex-1 h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer focus-visible:outline-none ${
                        isSelected ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="w-full flex-1 flex items-end justify-center gap-0.5 px-0.5">
                        <span
                          className={`flex-1 max-w-[12px] rounded-t-sm transition-all ${
                            day.visits > 0
                              ? isSelected
                                ? 'bg-[#FFE5A6]'
                                : 'bg-[#F4C96B]/85 group-hover:bg-[#F4C96B]'
                              : 'bg-white/10'
                          }`}
                          style={{ height: `${totalPct}%` }}
                        />
                        {uniquePct > 0 && (
                          <span
                            className={`flex-1 max-w-[12px] rounded-t-sm transition-all ${
                              isSelected
                                ? 'bg-[#A7F3D0]'
                                : 'bg-[#7DF3B4]/85 group-hover:bg-[#7DF3B4]'
                            }`}
                            style={{ height: `${uniquePct}%` }}
                          />
                        )}
                        {readsPct > 0 && (
                          <span
                            className={`flex-1 max-w-[12px] rounded-t-sm transition-all ${
                              isSelected
                                ? 'bg-[#FCA5A5]'
                                : 'bg-[#F28482]/90 group-hover:bg-[#F28482]'
                            }`}
                            style={{ height: `${readsPct}%` }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-[10px] tabular-nums ${
                          isSelected ? 'text-[#F4C96B] font-bold' : 'text-[#8C94B0]'
                        }`}
                      >
                        {rangeDays === 30 && idx % 3 !== 0 && !isSelected
                          ? ''
                          : formatDayCompact(day.dayKey)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedDay && (
              <div className="flex flex-col gap-2 px-3.5 py-2.5 rounded-xl bg-[#090B14] border border-[#F4C96B]/14 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#F9F4E8]">
                    {formatDayShort(selectedDay.dayKey)}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#D4DAEE] tabular-nums">
                    <span>
                      Visitas: <strong className="text-[#F4C96B]">{selectedDay.visits}</strong>
                    </span>
                    <span>
                      Únicos: <strong className="text-[#7DF3B4]">{selectedDay.uniqueVisitors}</strong>
                    </span>
                    <span>
                      Catálogo: <strong>{selectedDay.catalogVisits ?? 0}</strong>
                    </span>
                    <span>
                      Obras: <strong>{selectedDay.workOpens ?? 0}</strong>
                    </span>
                    <span>
                      Lecturas: <strong className="text-[#F28482]">{selectedDay.chapterReads ?? 0}</strong>
                    </span>
                    <span>
                      Propias: <strong className="text-[#7AB8FF]">{selectedDay.internalVisits ?? 0}</strong>
                    </span>
                    <span>
                      Bots: <strong>{selectedDay.botVisits ?? 0}</strong>
                    </span>
                    <span>
                      Con cuenta: <strong>{selectedDay.signedInVisits}</strong>
                    </span>
                    <span>
                      Móvil: <strong>{selectedDay.mobileVisits}</strong>
                    </span>
                    <span>
                      PC: <strong>{selectedDay.desktopVisits}</strong>
                    </span>
                  </div>
                </div>
                {selectedDaySources.length > 0 && (
                  <div className="pt-2 border-t border-white/8 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
                    <span className="text-[#8C94B0]">Origen:</span>
                    {selectedDaySources.map((src) => (
                      <span key={src.label} className={src.textColor}>
                        {src.label}: <strong>{src.value}</strong>
                      </span>
                    ))}
                  </div>
                )}
                {selectedDayCountries.length > 0 && (
                  <div className="pt-2 border-t border-white/8 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
                    <span className="text-[#8C94B0]">Países (lecturas):</span>
                    {selectedDayCountries.map((c) => (
                      <span key={c.countryCode} className="text-[#F28482] inline-flex items-center gap-1">
                        <span aria-hidden="true">{c.flag}</span>
                        <span>{c.name}:</span>
                        <strong>{c.reads}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Daily breakdown table */}
      <section className="rounded-2xl bg-[#111526] border border-[#F4C96B]/14 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F4C96B]/10 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#F9F4E8]">
            Desglose diario ({rangeDays} días)
          </h3>
          {summary.sumVisits30 === 0 && !loading && (
            <span className="text-[11px] text-[#8C94B0]">
              Las visitas comenzarán a aparecer al entrar lectores
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-[#8C94B0]">
                <th className="py-2.5 px-4 font-semibold">Fecha</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Visitas</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Únicos</th>
                <th className="py-2.5 px-2.5 font-semibold">Origen top</th>
                <th className="py-2.5 px-2.5 font-semibold">País top</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Catálogo</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Obras</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Lecturas</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Propias</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Bots</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Con cuenta</th>
                <th className="py-2.5 px-2.5 font-semibold text-right">Móvil</th>
                <th className="py-2.5 px-4 font-semibold text-right">PC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 tabular-nums">
              {tableRows.map((d) => {
                const hasActivity =
                  d.visits > 0 || (d.internalVisits ?? 0) > 0 || (d.botVisits ?? 0) > 0;
                const topSrc = getTopSourceForDay(d);
                const topCountry = topCountryByDay.get(d.dayKey) ?? null;
                return (
                  <tr
                    key={d.dayKey}
                    className={hasActivity ? 'hover:bg-white/[0.03]' : 'text-[#6D7590]'}
                  >
                    <td className="py-2.5 px-4 font-medium whitespace-nowrap">
                      {formatDayShort(d.dayKey)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-[#F4C96B]">
                      {d.visits}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-[#7DF3B4]">
                      {d.uniqueVisitors}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      {topSrc ? (
                        <span className={topSrc.textColor}>
                          {topSrc.label}{' '}
                          <span className="text-[#8C94B0]">({topSrc.count})</span>
                        </span>
                      ) : (
                        <span className="text-[#6D7590]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      {topCountry ? (
                        <span className="text-[#F28482] inline-flex items-center gap-1">
                          <span aria-hidden="true">{topCountry.flag}</span>
                          <span>{topCountry.name}</span>
                          <span className="text-[#8C94B0]">({topCountry.reads})</span>
                        </span>
                      ) : (
                        <span className="text-[#6D7590]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">{d.catalogVisits ?? 0}</td>
                    <td className="py-2.5 px-2.5 text-right text-[#7AB8FF]">
                      {d.workOpens ?? 0}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-medium text-[#F28482]">
                      {d.chapterReads ?? 0}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-[#7AB8FF]">
                      {d.internalVisits ?? 0}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">{d.botVisits ?? 0}</td>
                    <td className="py-2.5 px-2.5 text-right">{d.signedInVisits}</td>
                    <td className="py-2.5 px-2.5 text-right">{d.mobileVisits}</td>
                    <td className="py-2.5 px-4 text-right">{d.desktopVisits}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
