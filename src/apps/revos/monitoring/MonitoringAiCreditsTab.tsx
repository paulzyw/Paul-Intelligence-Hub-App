import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Activity, Coins, Gauge, Layers, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import type { AiCreditAnalyticsData } from '../services/entitlementMonitoringService';
import {
  ENGINE_LABELS,
  formatCompactNumber,
  formatCredits,
  formatPtDateTime,
  formatUsd
} from './MonitoringFormatters';

type DailySeriesPoint = AiCreditAnalyticsData['daily_series'][number];

const buildContinuousDailySeries = (points: DailySeriesPoint[]): DailySeriesPoint[] => {
  const byDate = new Map<string, DailySeriesPoint>();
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
    const filled: DailySeriesPoint[] = [];
    for (let i = 0; i < spanDays; i++) {
      const dt = new Date(firstMs + i * 86_400_000).toISOString().slice(0, 10);
      filled.push(
        byDate.get(dt) || {
          date_pt: dt,
          requests: 0,
          successful_requests: 0,
          failed_requests: 0,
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

interface MonitoringAiCreditsTabProps {
  data: AiCreditAnalyticsData | null;
  loading: boolean;
  selectedOrgId?: string;
  selectedModel: string;
  selectedEngine: string;
  selectedStatus: string;
  onFetchAllTimeDailySeries?: () => Promise<DailySeriesPoint[]>;
  onChangeFilters: (next: { model?: string; engine?: string; request_status?: string }) => void;
  onRefresh: () => void;
  onInspectOrg: (organizationId: string) => void;
}

export const MonitoringAiCreditsTab: React.FC<MonitoringAiCreditsTabProps> = ({
  data,
  loading,
  selectedOrgId = '',
  selectedModel,
  selectedEngine,
  selectedStatus,
  onFetchAllTimeDailySeries,
  onChangeFilters,
  onRefresh,
  onInspectOrg
}) => {
  const [chartMetric, setChartMetric] = useState<'credits' | 'tokens'>('credits');
  const [rangeView, setRangeView] = useState<'window' | 'all'>('window');
  const [fallbackAllTime, setFallbackAllTime] = useState<{
    filterKey: string;
    series: DailySeriesPoint[];
  } | null>(null);
  const [loadingAllTime, setLoadingAllTime] = useState(false);

  const filterKey = `${selectedOrgId}|${selectedModel}|${selectedEngine}|${selectedStatus}`;

  const serverAllTimeSeries = useMemo(() => {
    if (!data) return null;
    if (Array.isArray(data.daily_series_all_time)) {
      return data.daily_series_all_time;
    }
    if (data.filters.date_range === 'all') {
      return buildContinuousDailySeries(data.daily_series);
    }
    return null;
  }, [data]);

  useEffect(() => {
    if (rangeView !== 'all' || serverAllTimeSeries !== null || !onFetchAllTimeDailySeries) {
      return;
    }
    if (fallbackAllTime && fallbackAllTime.filterKey === filterKey) {
      return;
    }
    let cancelled = false;
    setLoadingAllTime(true);
    void onFetchAllTimeDailySeries()
      .then((raw) => {
        if (cancelled) return;
        setFallbackAllTime({
          filterKey,
          series: buildContinuousDailySeries(raw)
        });
      })
      .catch(() => {
        if (cancelled) return;
        setFallbackAllTime({ filterKey, series: [] });
      })
      .finally(() => {
        if (!cancelled) setLoadingAllTime(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rangeView, serverAllTimeSeries, onFetchAllTimeDailySeries, filterKey, fallbackAllTime]);

  const activeAllTimeSeries = useMemo(() => {
    if (serverAllTimeSeries !== null) return serverAllTimeSeries;
    if (fallbackAllTime && fallbackAllTime.filterKey === filterKey) return fallbackAllTime.series;
    return [];
  }, [serverAllTimeSeries, fallbackAllTime, filterKey]);

  const activeDailySeries = rangeView === 'all' ? activeAllTimeSeries : (data?.daily_series ?? []);
  const spansMultipleYears = useMemo(() => {
    if (activeDailySeries.length < 2) return false;
    const firstYear = activeDailySeries[0]?.date_pt?.slice(0, 4);
    const lastYear = activeDailySeries[activeDailySeries.length - 1]?.date_pt?.slice(0, 4);
    return Boolean(firstYear && lastYear && firstYear !== lastYear);
  }, [activeDailySeries]);

  const allRecordedChartMinWidth = useMemo(() => {
    if (rangeView !== 'all' || activeDailySeries.length <= 30) return undefined;
    return `${Math.min(activeDailySeries.length * 32, 12000)}px`;
  }, [rangeView, activeDailySeries.length]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-10 text-center space-y-2">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-sm font-semibold text-text-primary">Loading AI Credit Analytics...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-text-primary">AI Analytics Unavailable</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { summary, monthly_history, by_model, by_engine, by_status, top_organizations, top_users, active_rate_cards } = data;
  const successRate =
    summary.total_calls > 0 ? ((summary.successful_calls / summary.total_calls) * 100).toFixed(1) : '100.0';

  return (
    <div className="space-y-5">
      {/* Granular Filter Strip */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEngine}
            onChange={(e) => onChangeFilters({ engine: e.target.value })}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="">All AI Engines</option>
            <option value="gtmos-api">GTMOS Strategy Engine</option>
            <option value="lead-qualification">Lead Qualification</option>
            <option value="pipeline-assessment">Pipeline Assessment</option>
            <option value="revenue-intelligence">Revenue Intelligence</option>
            <option value="value-engineering">Value Engineering</option>
          </select>

          <select
            value={selectedModel}
            onChange={(e) => onChangeFilters({ model: e.target.value })}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="">All Models</option>
            {by_model.map((m) => (
              <option key={m.model} value={m.model}>
                {m.model}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => onChangeFilters({ request_status: e.target.value })}
            className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="">All Request Statuses</option>
            <option value="success">Success</option>
            <option value="blocked_by_quota">Blocked by Quota</option>
            <option value="rate_limited_429">Rate Limited (429)</option>
            <option value="timeout">Timeout</option>
            <option value="upstream_error">Upstream Error</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-bg-primary border border-border">
          <button
            type="button"
            onClick={() => setChartMetric('credits')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              chartMetric === 'credits' ? 'bg-accent text-slate-950' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Credits & Calls
          </button>
          <button
            type="button"
            onClick={() => setChartMetric('tokens')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              chartMetric === 'tokens' ? 'bg-accent text-slate-950' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Input / Output Tokens
          </button>
        </div>
      </div>

      {/* Summary KPIs — Enhanced aligned single-row score cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Card 1: Credits Consumed */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Credits Consumed
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-accent">
                <Sparkles size={14} />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
              {formatCredits(summary.total_credits_consumed)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">Window PT ledger</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${summary.total_credits_consumed > 0 ? 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Estimated Spend */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Estimated Spend
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-emerald-400">
                <Coins size={14} />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
              {formatUsd(summary.total_cost_usd, 4)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">Model rate snapshot</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-emerald-500/80 transition-all"
                style={{ width: `${summary.total_cost_usd > 0 ? 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 3: Total AI Calls */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Total AI Calls
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-sky-400">
                <Activity size={14} />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
              {summary.total_calls.toLocaleString()}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">Settled OK</span>
              <span className="shrink-0 font-semibold text-emerald-500">{successRate}%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-emerald-500/80 transition-all"
                style={{ width: `${Math.min(100, summary.total_calls > 0 ? Number(successRate) : 0)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 4: Input / Output Tokens */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Input / Output Tokens
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-indigo-400">
                <Layers size={14} />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
              {formatCompactNumber(summary.total_tokens)}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">{formatCompactNumber(summary.total_input_tokens)} in</span>
              <span className="shrink-0 text-text-primary">{formatCompactNumber(summary.total_output_tokens)} out</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full bg-indigo-400 transition-all"
                style={{
                  width: `${
                    summary.total_tokens > 0
                      ? Math.min(100, Math.max(4, (summary.total_input_tokens / summary.total_tokens) * 100))
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 5: Blocked / Throttled */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Blocked / Throttled
              </span>
              <span
                className={`w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 ${
                  summary.blocked_calls + summary.rate_limited_calls > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                <ShieldAlert size={14} />
              </span>
            </div>
            <div
              className={`mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none ${
                summary.blocked_calls + summary.rate_limited_calls > 0 ? 'text-amber-500' : 'text-text-primary'
              }`}
            >
              {(summary.blocked_calls + summary.rate_limited_calls).toLocaleString()}
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">{summary.blocked_calls} quota</span>
              <span className="shrink-0 text-text-primary">{summary.rate_limited_calls} 429s</span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className={`h-full transition-all ${
                  summary.blocked_calls + summary.rate_limited_calls > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{
                  width: `${
                    summary.total_calls > 0 && summary.blocked_calls + summary.rate_limited_calls > 0
                      ? Math.min(100, Math.max(8, ((summary.blocked_calls + summary.rate_limited_calls) / summary.total_calls) * 100))
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 6: Avg Model Latency */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/40 transition-colors">
          <div>
            <div className="min-h-[34px] flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary leading-4">
                Avg Model Latency
              </span>
              <span className="w-7 h-7 rounded-lg border border-border/80 bg-bg-primary flex items-center justify-center shrink-0 text-amber-400">
                <Gauge size={14} />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold font-mono tabular-nums tracking-tight leading-none text-text-primary">
              {summary.avg_latency_ms.toLocaleString()} ms
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-border/60 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums text-text-secondary">
              <span className="truncate">Upstream errors</span>
              <span className={`shrink-0 ${summary.error_calls > 0 ? 'font-semibold text-amber-500' : 'text-text-primary'}`}>
                {summary.error_calls}
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className={`h-full transition-all ${summary.error_calls > 0 ? 'bg-amber-500' : 'bg-sky-500/80'}`}
                style={{
                  width: `${
                    summary.total_calls > 0
                      ? summary.error_calls > 0
                        ? Math.min(100, Math.max(8, (summary.error_calls / summary.total_calls) * 100))
                        : 100
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Daily Chart + Monthly History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-text-primary">
                {chartMetric === 'credits' ? 'Daily AI Credits & Request Volume' : 'Daily Input vs Output Token Distribution'}
              </h3>
              <p className="text-xs text-text-secondary">
                {rangeView === 'all'
                  ? activeAllTimeSeries.length > 0
                    ? `All recorded dates: ${activeAllTimeSeries[0].date_pt} → ${activeAllTimeSeries[activeAllTimeSeries.length - 1].date_pt} (PT)`
                    : 'All recorded PT calendar days from gemini_usage_logs'
                  : 'PT calendar day aggregation from gemini_usage_logs'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Daily AI Credits chart range switch"
              className="inline-flex items-center rounded-lg border border-border bg-bg-primary p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setRangeView('window')}
                aria-pressed={rangeView === 'window'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  rangeView === 'window'
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Selected Window
              </button>
              <button
                type="button"
                onClick={() => setRangeView('all')}
                aria-pressed={rangeView === 'all'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  rangeView === 'all'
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
              rangeView === 'all'
                ? 'w-full overflow-x-auto custom-scrollbar-horizontal-neutral pb-1.5'
                : 'h-72 w-full'
            }
          >
            {rangeView === 'all' && loadingAllTime ? (
              <div className="h-72 w-full flex flex-col items-center justify-center gap-2 text-xs text-text-secondary">
                <RefreshCw size={18} className="animate-spin text-accent" />
                <span>Loading all recorded dates...</span>
              </div>
            ) : rangeView === 'all' && activeDailySeries.length === 0 ? (
              <div className="h-72 w-full flex items-center justify-center text-xs text-text-secondary">
                No recorded AI credit activity yet.
              </div>
            ) : (
              <div
                className="h-72 w-full"
                style={allRecordedChartMinWidth ? { minWidth: allRecordedChartMinWidth } : undefined}
              >
                <ResponsiveContainer width="100%" height="100%">
                  {chartMetric === 'credits' ? (
                    <ComposedChart data={activeDailySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                      <XAxis
                        dataKey="date_pt"
                        minTickGap={24}
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        tickFormatter={(v: string) =>
                          !v ? '' : spansMultipleYears ? v.slice(2) : v.slice(5)
                        }
                      />
                      <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#121416', borderColor: '#2D3748', borderRadius: '8px', fontSize: '12px', color: '#F4F4F9' }}
                        labelFormatter={(label: any) => (label ? `${label} (PT)` : '')}
                      />
                      <Bar yAxisId="left" dataKey="credits_consumed" name="Credits" fill="#ED8936" radius={[3, 3, 0, 0]} />
                      <Line yAxisId="right" type="monotone" dataKey="requests" name="Calls" stroke="#00A3E0" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  ) : (
                    <BarChart data={activeDailySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                      <XAxis
                        dataKey="date_pt"
                        minTickGap={24}
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        tickFormatter={(v: string) =>
                          !v ? '' : spansMultipleYears ? v.slice(2) : v.slice(5)
                        }
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v: number) => formatCompactNumber(v)} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#121416', borderColor: '#2D3748', borderRadius: '8px', fontSize: '12px', color: '#F4F4F9' }}
                        labelFormatter={(label: any) => (label ? `${label} (PT)` : '')}
                      />
                      <Bar dataKey="input_tokens" stackId="tok" name="Input Tokens" fill="#00A3E0" />
                      <Bar dataKey="output_tokens" stackId="tok" name="Output Tokens" fill="#10B981" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Execution Status Distribution</h3>
            <p className="text-xs text-text-secondary">Settled vs blocked calls (Option A zero-charge gating)</p>
          </div>
          <div className="divide-y divide-border/60">
            {by_status.length === 0 ? (
              <div className="py-8 text-center text-xs text-text-secondary">No calls recorded in range.</div>
            ) : (
              by_status.map((st) => (
                <div key={st.request_status} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-text-primary">{st.request_status}</span>
                  <span className="font-mono tabular-nums text-text-secondary">
                    {st.calls.toLocaleString()} calls · {formatCredits(st.credits_consumed)} cr
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="pt-2 border-t border-border/60">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-bold text-text-primary">Monthly Archive Totals (PT)</h4>
              <span className="text-[10px] font-mono tabular-nums text-text-secondary">
                {monthly_history.length} {monthly_history.length === 1 ? 'month' : 'months'}
              </span>
            </div>
            <div className="h-[192px] overflow-y-auto custom-scrollbar-vertical space-y-1 pr-1.5">
              {monthly_history.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-text-secondary">
                  No monthly archive totals recorded yet.
                </div>
              ) : (
                monthly_history.map((m) => (
                  <div
                    key={m.period_month}
                    className="h-7 shrink-0 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-mono tabular-nums hover:bg-bg-primary/50 transition-colors"
                  >
                    <span className="text-text-secondary truncate">
                      {m.period_month}{' '}
                      {m.is_live_current_month && (
                        <span className="text-accent font-semibold">(Live)</span>
                      )}
                    </span>
                    <span className="text-text-primary shrink-0">
                      {formatCredits(m.credits_consumed)} cr · {formatUsd(m.cost_usd, 2)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Engine & Model Attribution Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Consumption by RevOS Engine</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold">Engine</th>
                  <th className="py-2 px-3 font-semibold text-right">Calls</th>
                  <th className="py-2 px-3 font-semibold text-right">Errors</th>
                  <th className="py-2 px-3 font-semibold text-right">Credits</th>
                  <th className="py-2 pl-3 font-semibold text-right">Cost USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {by_engine.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-text-secondary">No engine records in window.</td>
                  </tr>
                ) : (
                  by_engine.map((row) => (
                    <tr key={row.engine}>
                      <td className="py-2 pr-3 font-medium text-text-primary">
                        {ENGINE_LABELS[row.engine] || row.engine}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{row.calls.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-500">{row.error_calls.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">{formatCredits(row.credits_consumed)}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-text-secondary">{formatUsd(row.cost_usd, 4)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Consumption by Gemini Model</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 px-3 font-semibold text-right">Calls</th>
                  <th className="py-2 px-3 font-semibold text-right">Avg Latency</th>
                  <th className="py-2 px-3 font-semibold text-right">Credits</th>
                  <th className="py-2 pl-3 font-semibold text-right">Cost USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {by_model.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-text-secondary">No model records in window.</td>
                  </tr>
                ) : (
                  by_model.map((row) => (
                    <tr key={row.model}>
                      <td className="py-2 pr-3 font-mono text-text-primary">{row.model}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{row.calls.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{row.avg_latency_ms} ms</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">{formatCredits(row.credits_consumed)}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-text-secondary">{formatUsd(row.cost_usd, 4)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Top Users & Orgs + Active Rate Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Top Consuming Users (Selected Window)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold">User</th>
                  <th className="py-2 px-3 font-semibold">Workspace</th>
                  <th className="py-2 px-3 font-semibold text-right">Calls</th>
                  <th className="py-2 pl-3 font-semibold text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {top_users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-text-secondary">No user activity in window.</td>
                  </tr>
                ) : (
                  top_users.slice(0, 10).map((u) => (
                    <tr key={u.user_id}>
                      <td className="py-2 pr-3">
                        <div className="font-medium text-text-primary truncate max-w-[180px]">{u.full_name}</div>
                        <div className="text-[11px] text-text-secondary truncate max-w-[180px]">{u.email}</div>
                      </td>
                      <td className="py-2 px-3 text-text-secondary truncate max-w-[140px]">{u.org_name}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{u.calls.toLocaleString()}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-text-primary">{formatCredits(u.credits_consumed)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-text-primary">Top Consuming Organizations (Selected Window)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-text-secondary text-left">
                  <th className="py-2 pr-3 font-semibold">Organization</th>
                  <th className="py-2 px-3 font-semibold text-right">Calls</th>
                  <th className="py-2 px-3 font-semibold text-right">Credits</th>
                  <th className="py-2 pl-3 font-semibold text-right">Spend USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {top_organizations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-text-secondary">No organization activity in window.</td>
                  </tr>
                ) : (
                  top_organizations.slice(0, 10).map((o) => (
                    <tr
                      key={o.organization_id}
                      onClick={() => o.organization_id !== 'unassigned' && onInspectOrg(o.organization_id)}
                      className={o.organization_id !== 'unassigned' ? 'hover:bg-bg-primary/60 cursor-pointer' : ''}
                    >
                      <td className="py-2 pr-3 font-medium text-text-primary truncate max-w-[200px]">{o.org_name}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{o.calls.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">{formatCredits(o.credits_consumed)}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-text-secondary">{formatUsd(o.cost_usd, 4)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Authoritative Rate Cards from ai_credit_definitions */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-text-primary">Authoritative AI Credit Rate Cards</h3>
          <p className="text-xs text-text-secondary">
            Live rates read from ai_credit_definitions (configured in Entitlement Management)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-text-secondary text-left">
                <th className="py-2 pr-3 font-semibold">AI Model</th>
                <th className="py-2 px-3 font-semibold text-right">Input / 1M</th>
                <th className="py-2 px-3 font-semibold text-right">Output / 1M</th>
                <th className="py-2 px-3 font-semibold text-right">1 Credit Equivalent</th>
                <th className="py-2 pl-3 font-semibold text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {active_rate_cards.map((rc) => (
                <tr key={rc.id}>
                  <td className="py-2 pr-3 font-mono text-text-primary">{rc.ai_model}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">
                    {formatUsd(rc.input_token_price_per_million, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">
                    {formatUsd(rc.output_token_price_per_million, 4)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">
                    {formatUsd(rc.one_unit_credit_equivalent, 6)} ({rc.equivalent_currency})
                  </td>
                  <td className="py-2 pl-3 text-right font-mono tabular-nums text-text-secondary">
                    {formatPtDateTime(rc.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
