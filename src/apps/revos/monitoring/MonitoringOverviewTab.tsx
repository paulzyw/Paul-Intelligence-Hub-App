import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Coins,
  Database,
  RefreshCw,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import type { MonitoringOverviewData } from '../services/entitlementMonitoringService';
import {
  formatBytes,
  formatCompactNumber,
  formatCredits,
  formatPtDateTime,
  formatUsd,
  getRiskMeta
} from './MonitoringFormatters';

type DailyAiTrendPoint = MonitoringOverviewData['daily_ai_trend'][number];
type MonthlyAiTrendPoint = MonitoringOverviewData['monthly_ai_trend'][number];

const buildContinuousRecordedMonths = (
  monthlyTrend: MonthlyAiTrendPoint[],
  dailyTrend: DailyAiTrendPoint[],
  currentPtMonth: string
): MonthlyAiTrendPoint[] => {
  const byMonth = new Map<string, MonthlyAiTrendPoint>();
  const archivedOrLive = new Set<string>();

  for (const m of monthlyTrend || []) {
    if (!m?.period_month) continue;
    const hasData = m.credits_consumed > 0 || m.requests > 0 || m.is_live_current_month;
    if (!hasData) continue;
    byMonth.set(m.period_month, m);
    archivedOrLive.add(m.period_month);
  }

  for (const d of dailyTrend || []) {
    const pm = d?.date_pt?.slice(0, 7);
    if (!pm || archivedOrLive.has(pm)) continue;
    if (Number(d.requests || 0) <= 0 && Number(d.credits_consumed || 0) <= 0) continue;
    const existing = byMonth.get(pm) || {
      period_month: pm,
      credits_consumed: 0,
      ai_credit_limit: 0,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
      requests: 0,
      is_live_current_month: pm === currentPtMonth
    };
    existing.credits_consumed = Number((existing.credits_consumed + Number(d.credits_consumed || 0)).toFixed(4));
    existing.input_tokens += Number(d.input_tokens || 0);
    existing.output_tokens += Number(d.output_tokens || 0);
    existing.cost_usd = Number((existing.cost_usd + Number(d.cost_usd || 0)).toFixed(6));
    existing.requests += Number(d.requests || 0);
    byMonth.set(pm, existing);
  }

  const sorted = Array.from(byMonth.keys()).sort((a, b) => a.localeCompare(b));
  if (sorted.length === 0) return [];
  if (sorted.length === 1) return [byMonth.get(sorted[0])!];

  const [sYr, sMo] = sorted[0].split('-').map(Number);
  const [eYr, eMo] = sorted[sorted.length - 1].split('-').map(Number);
  const spanMonths = (eYr - sYr) * 12 + (eMo - sMo) + 1;

  if (spanMonths >= 2 && spanMonths <= 120) {
    const filled: MonthlyAiTrendPoint[] = [];
    for (let i = 0; i < spanMonths; i++) {
      const dt = new Date(Date.UTC(sYr, sMo - 1 + i, 1));
      const pm = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      filled.push(
        byMonth.get(pm) || {
          period_month: pm,
          credits_consumed: 0,
          ai_credit_limit: 0,
          input_tokens: 0,
          output_tokens: 0,
          cost_usd: 0,
          requests: 0,
          is_live_current_month: pm === currentPtMonth
        }
      );
    }
    return filled;
  }

  return sorted.map((pm) => byMonth.get(pm)!);
};

const buildContinuousRecordedSeries = (points: DailyAiTrendPoint[]): DailyAiTrendPoint[] => {
  const byDate = new Map<string, DailyAiTrendPoint>();
  for (const pt of points || []) {
    if (!pt?.date_pt) continue;
    byDate.set(pt.date_pt, pt);
  }
  const activeDates = Array.from(byDate.values())
    .filter((pt) => Number(pt.requests || 0) > 0 || Number(pt.credits_consumed || 0) > 0)
    .map((pt) => pt.date_pt)
    .sort((a, b) => a.localeCompare(b));

  if (activeDates.length === 0) return [];
  if (activeDates.length === 1) return [byDate.get(activeDates[0])!];

  const firstMs = Date.parse(`${activeDates[0]}T12:00:00Z`);
  const lastMs = Date.parse(`${activeDates[activeDates.length - 1]}T12:00:00Z`);
  const spanDays = Number.isFinite(firstMs) && Number.isFinite(lastMs)
    ? Math.round((lastMs - firstMs) / 86_400_000) + 1
    : 0;

  if (spanDays >= 2 && spanDays <= 730) {
    const filled: DailyAiTrendPoint[] = [];
    for (let i = 0; i < spanDays; i++) {
      const dt = new Date(firstMs + i * 86_400_000).toISOString().slice(0, 10);
      filled.push(
        byDate.get(dt) || {
          date_pt: dt,
          requests: 0,
          blocked_requests: 0,
          input_tokens: 0,
          output_tokens: 0,
          credits_consumed: 0,
          cost_usd: 0
        }
      );
    }
    return filled;
  }

  return activeDates.map((d) => byDate.get(d)!);
};

interface MonitoringOverviewTabProps {
  data: MonitoringOverviewData | null;
  loading: boolean;
  selectedOrgId?: string;
  onFetchAllTimeTrend?: () => Promise<DailyAiTrendPoint[]>;
  onRefresh: () => void;
  onInspectOrg: (organizationId: string) => void;
  onNavigateTab: (tab: 'ai_credits' | 'resources' | 'organizations' | 'storage' | 'transactions') => void;
}

export const MonitoringOverviewTab: React.FC<MonitoringOverviewTabProps> = ({
  data,
  loading,
  selectedOrgId = '',
  onFetchAllTimeTrend,
  onRefresh,
  onInspectOrg,
  onNavigateTab
}) => {
  const [velocityView, setVelocityView] = useState<'window' | 'all'>('window');
  const [monthlyView, setMonthlyView] = useState<'6m' | 'all'>('6m');
  const [fallbackAllTime, setFallbackAllTime] = useState<{
    orgId: string;
    series: DailyAiTrendPoint[];
  } | null>(null);
  const [loadingAllTime, setLoadingAllTime] = useState(false);

  const serverAllTimeTrend = useMemo(() => {
    if (!data) return null;
    if (Array.isArray(data.daily_ai_trend_all_time)) {
      return data.daily_ai_trend_all_time;
    }
    if (data.date_window.date_range === 'all') {
      return buildContinuousRecordedSeries(data.daily_ai_trend);
    }
    return null;
  }, [data]);

  const needsAllTimeFallback =
    (velocityView === 'all' && serverAllTimeTrend === null) ||
    (monthlyView === 'all' && !Array.isArray(data?.monthly_ai_trend_all_time) && serverAllTimeTrend === null);

  useEffect(() => {
    if (!needsAllTimeFallback || !onFetchAllTimeTrend) {
      return;
    }
    if (fallbackAllTime && fallbackAllTime.orgId === selectedOrgId) {
      return;
    }
    let cancelled = false;
    setLoadingAllTime(true);
    void onFetchAllTimeTrend()
      .then((raw) => {
        if (cancelled) return;
        setFallbackAllTime({
          orgId: selectedOrgId,
          series: buildContinuousRecordedSeries(raw)
        });
      })
      .catch(() => {
        if (cancelled) return;
        setFallbackAllTime({ orgId: selectedOrgId, series: [] });
      })
      .finally(() => {
        if (!cancelled) setLoadingAllTime(false);
      });
    return () => {
      cancelled = true;
    };
  }, [needsAllTimeFallback, onFetchAllTimeTrend, selectedOrgId, fallbackAllTime]);

  const activeAllTimeSeries = useMemo(() => {
    if (serverAllTimeTrend !== null) return serverAllTimeTrend;
    if (fallbackAllTime && fallbackAllTime.orgId === selectedOrgId) return fallbackAllTime.series;
    return [];
  }, [serverAllTimeTrend, fallbackAllTime, selectedOrgId]);

  const activeVelocityData = velocityView === 'all' ? activeAllTimeSeries : (data?.daily_ai_trend ?? []);
  const velocitySpansMultipleYears = useMemo(() => {
    if (activeVelocityData.length < 2) return false;
    const firstYear = activeVelocityData[0]?.date_pt?.slice(0, 4);
    const lastYear = activeVelocityData[activeVelocityData.length - 1]?.date_pt?.slice(0, 4);
    return Boolean(firstYear && lastYear && firstYear !== lastYear);
  }, [activeVelocityData]);

  const allRecordedChartMinWidth = useMemo(() => {
    if (velocityView !== 'all' || activeVelocityData.length <= 30) return undefined;
    return `${Math.min(activeVelocityData.length * 28, 12000)}px`;
  }, [velocityView, activeVelocityData.length]);

  const activeAllTimeMonths = useMemo(() => {
    if (!data) return [];
    if (Array.isArray(data.monthly_ai_trend_all_time)) {
      return data.monthly_ai_trend_all_time;
    }
    return buildContinuousRecordedMonths(data.monthly_ai_trend, activeAllTimeSeries, data.current_pt_month);
  }, [data, activeAllTimeSeries]);

  const activeMonthlyData = monthlyView === 'all' ? activeAllTimeMonths : (data?.monthly_ai_trend ?? []);
  const allRecordedMonthlyMinWidth = useMemo(() => {
    if (monthlyView !== 'all' || activeMonthlyData.length <= 6) return undefined;
    return `${Math.min(activeMonthlyData.length * 64, 7200)}px`;
  }, [monthlyView, activeMonthlyData.length]);
  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-10 text-center space-y-2">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-sm font-semibold text-text-primary">Loading Entitlement Monitoring Overview...</p>
        <p className="text-xs text-text-secondary">
          Aggregating live PT monthly AI credit consumption, EFME quotas, and storage telemetry.
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-text-primary">Overview Telemetry Unavailable</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Reload Overview
        </button>
      </div>
    );
  }

  const { kpis, resource_totals, monthly_ai_trend, daily_ai_trend, top_ai_orgs, watchlist, recent_alerts } = data;
  const aiRisk = getRiskMeta(kpis.ai_credit_band);

  const entityBars = [
    { key: 'gtmos', label: 'GTMOS Campaigns (ENT-002)', gauge: resource_totals.gtmos },
    { key: 'leads', label: 'Leads MAX Column (ENT-003)', gauge: resource_totals.leads },
    { key: 'pipeline', label: 'Pipeline Deals (ENT-004)', gauge: resource_totals.pipeline },
    { key: 've', label: 'VE Business Cases (ENT-005)', gauge: resource_totals.ve },
    { key: 'seats', label: 'Enterprise Seats (ENT-006)', gauge: resource_totals.enterprise_seats }
  ];

  return (
    <div className="space-y-5">
      {/* KPI Strip — Enhanced aligned single-row score cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* Card 1: AI Credits Consumed */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2.5">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                AI Credits Consumed ({data.current_pt_month})
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-accent">
                <Sparkles size={14} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold text-text-primary font-mono tabular-nums tracking-tight leading-none">
              {formatCredits(kpis.total_ai_credits_consumed)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
              <span className="truncate">Pool {formatCredits(kpis.total_ai_credits_entitled)}</span>
              <span className={`shrink-0 font-semibold ${aiRisk.textClass}`}>
                {kpis.ai_credit_utilization_pct.toFixed(1)}% · {aiRisk.label}
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className={`h-full transition-all ${aiRisk.barClass}`}
                style={{ width: `${Math.min(100, Math.max(kpis.total_ai_credits_consumed > 0 ? 3 : 0, kpis.ai_credit_utilization_pct))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Monthly Token & AI Spend */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2.5">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Monthly Token & AI Spend
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-emerald-400">
                <Coins size={14} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold text-text-primary font-mono tabular-nums tracking-tight leading-none">
              {formatUsd(kpis.total_ai_cost_usd_month, 2)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
              <span className="truncate">{formatCompactNumber(kpis.total_tokens_month)} tokens</span>
              <span className="shrink-0 text-text-primary">{kpis.requests_in_window.toLocaleString()} calls</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-emerald-500/80 transition-all"
                style={{ width: `${kpis.requests_in_window > 0 ? 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 3: Workspaces & Licensed Users */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2.5">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Workspaces & Licensed Users
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-sky-400">
                <Building2 size={14} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold text-text-primary font-mono tabular-nums tracking-tight leading-none">
              {kpis.active_organizations} / {kpis.total_organizations}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
              <span className="truncate">
                {kpis.enterprise_organizations} Ent · {kpis.personal_organizations} Pers
              </span>
              <span className="shrink-0 text-text-primary">{kpis.active_licensed_users} active</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-sky-500/80 transition-all"
                style={{
                  width: `${
                    kpis.total_organizations > 0
                      ? Math.min(100, (kpis.active_organizations / kpis.total_organizations) * 100)
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 4: Threshold & Quota Risk */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2.5">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Threshold & Quota Risk
              </span>
              <span
                className={`w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 ${
                  kpis.high_risk_org_count > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                <ShieldAlert size={14} />
              </span>
            </div>
            <div
              className={`mt-3 text-2xl font-bold font-mono tabular-nums tracking-tight leading-none ${
                kpis.high_risk_org_count > 0 ? 'text-amber-500' : 'text-emerald-500'
              }`}
            >
              {kpis.high_risk_org_count}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
              <span className="truncate">{kpis.exhausted_org_count} at 100% cap</span>
              <span className="shrink-0 text-text-primary">{kpis.blocked_requests_in_window} blocked</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className={`h-full transition-all ${kpis.high_risk_org_count > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{
                  width: `${
                    kpis.total_organizations > 0
                      ? Math.min(100, Math.max(kpis.high_risk_org_count > 0 ? 8 : 0, (kpis.high_risk_org_count / kpis.total_organizations) * 100))
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 5: Platform DB & Buckets */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2.5">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Platform DB & Buckets
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-indigo-400">
                <Database size={14} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold text-text-primary font-mono tabular-nums tracking-tight leading-none">
              {formatBytes(kpis.database_bytes + kpis.storage_bucket_bytes)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary font-mono tabular-nums">
              <span className="truncate">DB {kpis.database_pct.toFixed(1)}%</span>
              <span className="shrink-0 text-text-primary">Buckets {kpis.storage_pct.toFixed(1)}%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-indigo-400 transition-all"
                style={{ width: `${Math.min(100, Math.max(kpis.database_pct > 0 || kpis.storage_pct > 0 ? 3 : 0, Math.max(kpis.database_pct, kpis.storage_pct)))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row: Daily Consumption + 6-Month Archived/Live PT Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-text-primary">Daily AI Credit Velocity (PT)</h3>
              <p className="text-xs text-text-secondary">
                {velocityView === 'all'
                  ? activeAllTimeSeries.length > 0
                    ? `All recorded dates: ${activeAllTimeSeries[0].date_pt} → ${activeAllTimeSeries[activeAllTimeSeries.length - 1].date_pt} (PT)`
                    : 'Credit consumption and USD cost across all recorded dates (PT)'
                  : 'Credit consumption and USD cost across the selected observation window'}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div
                role="group"
                aria-label="Daily AI Credit Velocity range switch"
                className="inline-flex items-center rounded-lg border border-border bg-bg-primary p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setVelocityView('window')}
                  aria-pressed={velocityView === 'window'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    velocityView === 'window'
                      ? 'bg-accent text-slate-950'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Selected Window
                </button>
                <button
                  type="button"
                  onClick={() => setVelocityView('all')}
                  aria-pressed={velocityView === 'all'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    velocityView === 'all'
                      ? 'bg-accent text-slate-950'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  All Recorded
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('ai_credits')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Deep Analytics</span>
                <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
          <div
            className={
              velocityView === 'all'
                ? 'w-full overflow-x-auto custom-scrollbar-horizontal-neutral pb-1.5'
                : 'h-64 w-full'
            }
          >
            {velocityView === 'all' && loadingAllTime ? (
              <div className="h-64 w-full flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                <RefreshCw size={18} className="animate-spin text-accent" />
                <span>Loading all recorded dates...</span>
              </div>
            ) : velocityView === 'all' && activeVelocityData.length === 0 ? (
              <div className="h-64 w-full flex items-center justify-center text-xs text-text-secondary">
                No recorded AI credit activity yet.
              </div>
            ) : (
              <div
                className="h-64 w-full"
                style={allRecordedChartMinWidth ? { minWidth: allRecordedChartMinWidth } : undefined}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeVelocityData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="monCreditsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ED8936" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#ED8936" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                    <XAxis
                      dataKey="date_pt"
                      minTickGap={24}
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      tickFormatter={(v: string) =>
                        !v ? '' : velocitySpansMultipleYears ? v.slice(2) : v.slice(5)
                      }
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#121416',
                        borderColor: '#2D3748',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F4F4F9'
                      }}
                      labelFormatter={(label: any) => (label ? `${label} (PT)` : '')}
                      formatter={(value: any, name: any) =>
                        name === 'cost_usd'
                          ? [formatUsd(Number(value), 4), 'Cost USD']
                          : [formatCredits(Number(value)), 'Credits']
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="credits_consumed"
                      stroke="#ED8936"
                      strokeWidth={2}
                      fill="url(#monCreditsGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-text-primary">6-Month PT Consumption History</h3>
              <p className="text-xs text-text-secondary">
                {monthlyView === 'all'
                  ? activeAllTimeMonths.length > 0
                    ? `All recorded months: ${activeAllTimeMonths[0].period_month} → ${activeAllTimeMonths[activeAllTimeMonths.length - 1].period_month} (PT)`
                    : 'All recorded monthly archives merged with live totals (PT)'
                  : `Closed monthly archives merged with live ${data.current_pt_month} totals`}
              </p>
            </div>
            <div
              role="group"
              aria-label="PT Consumption History range switch"
              className="inline-flex items-center rounded-lg border border-border bg-bg-primary p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setMonthlyView('6m')}
                aria-pressed={monthlyView === '6m'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  monthlyView === '6m'
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                6 Months
              </button>
              <button
                type="button"
                onClick={() => setMonthlyView('all')}
                aria-pressed={monthlyView === 'all'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  monthlyView === 'all'
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                All Recorded
              </button>
            </div>
          </div>
          <div
            className={
              monthlyView === 'all'
                ? 'w-full overflow-x-auto custom-scrollbar-horizontal-neutral pb-1.5'
                : 'h-64 w-full'
            }
          >
            {monthlyView === 'all' && loadingAllTime && !Array.isArray(data.monthly_ai_trend_all_time) ? (
              <div className="h-64 w-full flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                <RefreshCw size={18} className="animate-spin text-accent" />
                <span>Loading all recorded months...</span>
              </div>
            ) : monthlyView === 'all' && activeMonthlyData.length === 0 ? (
              <div className="h-64 w-full flex items-center justify-center text-xs text-text-secondary">
                No recorded monthly AI credit consumption yet.
              </div>
            ) : (
              <div
                className="h-64 w-full"
                style={allRecordedMonthlyMinWidth ? { minWidth: allRecordedMonthlyMinWidth } : undefined}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonthlyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                    <XAxis dataKey="period_month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#121416',
                        borderColor: '#2D3748',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F4F4F9'
                      }}
                      labelFormatter={(label: any) => (label ? `${label} (PT)` : '')}
                      formatter={(value: any) => [formatCredits(Number(value)), 'Credits Consumed']}
                    />
                    <Bar dataKey="credits_consumed" fill="#00A3E0" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Authoritative EFME Entity Pools + Top Consuming Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Authoritative EFME Entity Pools</h3>
              <p className="text-xs text-text-secondary">
                Live platform allocation across active workspaces
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('resources')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Timeline</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="space-y-3.5">
            {entityBars.map(({ key, label, gauge }) => {
              const meta = getRiskMeta(gauge.band);
              const widthPct = Math.min(100, Math.max(gauge.used > 0 ? 2 : 0, gauge.pct));
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-text-primary font-medium truncate">{label}</span>
                    <span className="font-mono tabular-nums text-text-secondary shrink-0">
                      {gauge.used.toLocaleString()} / {gauge.limit.toLocaleString()} ·{' '}
                      <span className={meta.textClass}>{gauge.pct.toFixed(1)}%</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-sm bg-bg-primary overflow-hidden">
                    <div
                      className={`h-full transition-all ${meta.barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Top 10 AI-Consuming Organizations</h3>
              <p className="text-xs text-text-secondary">Click any workspace to inspect member attribution and EFME matrix alignment</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('organizations')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>All Organizations</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          {top_ai_orgs.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-secondary">
              No organization AI credit records found yet.
            </div>
          ) : (
            <div className="max-h-[196px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral pr-1.5">
              <table className="w-full text-xs border-separate border-spacing-0">
                <thead className="sticky top-0 z-10 bg-bg-surface">
                  <tr className="h-[34px] text-text-secondary text-left">
                    <th className="py-2 pr-3 font-semibold border-b border-border bg-bg-surface whitespace-nowrap">Organization</th>
                    <th className="py-2 px-3 font-semibold border-b border-border bg-bg-surface whitespace-nowrap">Tier</th>
                    <th className="py-2 px-3 font-semibold text-right border-b border-border bg-bg-surface whitespace-nowrap">Credits Used / Pool</th>
                    <th className="py-2 px-3 font-semibold text-right border-b border-border bg-bg-surface whitespace-nowrap">Util %</th>
                    <th className="py-2 pl-3 font-semibold text-right border-b border-border bg-bg-surface whitespace-nowrap">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child_td]:border-b-0">
                  {top_ai_orgs.map((org) => {
                    const risk = getRiskMeta(org.ai_credit_band);
                    return (
                      <tr
                        key={org.organization_id}
                        onClick={() => onInspectOrg(org.organization_id)}
                        className="h-[54px] hover:bg-bg-primary/60 cursor-pointer transition-colors"
                      >
                        <td className="py-2 pr-3 border-b border-border/60">
                          <div className="font-semibold text-text-primary truncate max-w-[200px]">{org.name}</div>
                          <div className="text-[11px] text-text-secondary truncate max-w-[200px]">
                            {org.org_type} · {org.owner_email || org.owner_name}
                          </div>
                        </td>
                        <td className="py-2 px-3 border-b border-border/60 text-text-secondary whitespace-nowrap">{org.plan_name}</td>
                        <td className="py-2 px-3 border-b border-border/60 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                          {formatCredits(org.ai_credits_used)} / {formatCredits(org.ai_credit_pool)}
                        </td>
                        <td className={`py-2 px-3 border-b border-border/60 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${risk.textClass}`}>
                          {org.ai_credit_pct.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-3 border-b border-border/60 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatUsd(org.estimated_ai_cost_usd_month, 3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Watchlist & Recent Reconciliation Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">Threshold & Expiration Watchlist (&ge;80% / &le;14d)</h3>
            <span className="text-xs font-mono text-text-secondary tabular-nums">{watchlist.length} flagged</span>
          </div>
          {watchlist.length === 0 ? (
            <div className="py-6 text-center text-xs text-text-secondary">
              All monitored organizations are below 80% threshold and outside the 14-day expiry window.
            </div>
          ) : (
            <div className="max-h-[324px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral divide-y divide-border/60 pr-1.5">
              {watchlist.map((org) => {
                const risk = getRiskMeta(org.highest_risk_band);
                const maxResourcePct = Math.max(
                  org.ai_credit_pct,
                  org.gtmos.pct,
                  org.leads.pct,
                  org.pipeline.pct,
                  org.ve.pct
                );
                return (
                  <button
                    key={org.organization_id}
                    type="button"
                    onClick={() => onInspectOrg(org.organization_id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-bg-primary/50 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-text-primary truncate">{org.name}</div>
                      <div className="text-[11px] text-text-secondary">
                        Peak utilization {maxResourcePct.toFixed(1)}%
                        {org.days_until_expiry !== null ? ` · Expires in ${org.days_until_expiry}d` : ''}
                      </div>
                    </div>
                    <span className={`text-xs font-mono font-semibold whitespace-nowrap ${risk.textClass}`}>
                      {risk.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-text-primary">Recent Reconciliation & Audit Findings</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Run Audit</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
          {recent_alerts.length === 0 ? (
            <div className="py-6 text-center text-xs text-text-secondary">
              No EFME reconciliation findings recorded yet. Run an audit from Transactions & Audit.
            </div>
          ) : (
            <div className="max-h-[324px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral divide-y divide-border/60 pr-1.5">
              {recent_alerts.map((al) => {
                const sevClass =
                  al.severity === 'critical'
                    ? 'text-rose-500'
                    : al.severity === 'warning'
                      ? 'text-amber-500'
                      : 'text-sky-400';
                return (
                  <div key={al.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 font-semibold text-text-primary">
                        {al.severity !== 'info' && <AlertTriangle size={12} className={sevClass} />}
                        <span className="truncate">{al.discrepancy_type}</span>
                      </div>
                      <div className="text-[11px] text-text-secondary truncate">
                        {al.org_name} · {al.expected_value || '—'} vs {al.actual_value || '—'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-[11px] font-semibold uppercase ${sevClass}`}>{al.severity}</div>
                      <div className="text-[10px] text-text-secondary font-mono tabular-nums">
                        {formatPtDateTime(al.detected_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
