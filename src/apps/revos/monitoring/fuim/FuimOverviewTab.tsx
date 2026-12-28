import React from 'react';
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
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Layers,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users
} from 'lucide-react';
import type {
  FuimOverviewData,
  FuimOverviewFeatureItem
} from '../../services/fuimMonitoringService';
import { formatCompactNumber, formatCredits, formatPtDateTime } from '../MonitoringFormatters';

export type FuimTabId =
  | 'overview'
  | 'features'
  | 'heatmap'
  | 'tiers'
  | 'organizations'
  | 'users'
  | 'events';

interface FuimOverviewTabProps {
  data: FuimOverviewData | null;
  loading: boolean;
  onRefresh: () => void;
  onInspectFeature: (featureId: string) => void;
  onInspectUser: (userId: string) => void;
  onNavigateTab: (tab: FuimTabId, presetFilter?: { featureId?: string; eventType?: string }) => void;
}

const computePctDelta = (current: number, previous: number): number | null => {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

export const FuimOverviewTab: React.FC<FuimOverviewTabProps> = ({
  data,
  loading,
  onRefresh,
  onInspectFeature,
  onInspectUser,
  onNavigateTab
}) => {
  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">
          Aggregating Pacific Time feature telemetry and entitlement denominators...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-3">
        <Activity size={24} className="text-text-secondary mx-auto" />
        <p className="text-sm font-semibold text-text-primary">No FUIM overview data loaded</p>
        <p className="text-xs text-text-secondary max-w-md mx-auto">
          Verify your filter selection or run an on-demand rollup reconciliation to load feature usage metrics.
        </p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
        >
          Retry Load
        </button>
      </div>
    );
  }

  const { kpis } = data;
  const eventsDelta = computePctDelta(kpis.total_events, kpis.prev_total_events);
  const usersDelta = computePctDelta(kpis.active_users, kpis.prev_active_users);

  const renderDeltaLabel = (delta: number | null) => {
    if (delta === null) {
      return <span className="text-[11px] font-mono text-text-secondary">No prior baseline</span>;
    }
    if (delta > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-emerald-400">
          <ArrowUpRight size={12} />+{delta}% vs prior window
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-rose-400">
          <ArrowDownRight size={12} />
          {delta}% vs prior window
        </span>
      );
    }
    return <span className="text-[11px] font-mono text-text-secondary">0.0% vs prior window</span>;
  };

  const renderFeatureRankRow = (item: FuimOverviewFeatureItem, variant: 'top' | 'least') => {
    const pct = Math.min(100, Math.max(0, Number(item.adoption_rate_pct || 0)));
    return (
      <button
        key={`${variant}-${item.feature_id}`}
        type="button"
        onClick={() => onInspectFeature(item.feature_id)}
        className="w-full text-left px-3.5 py-2.5 rounded-lg border border-border/70 bg-bg-primary/40 hover:border-accent/50 hover:bg-bg-primary/80 transition-colors cursor-pointer space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-text-primary truncate">
              <span className="font-mono text-accent mr-1.5">{item.feature_id}</span>
              {item.feature_name}
            </div>
            <div className="text-[11px] text-text-secondary truncate">
              {item.category} · {item.active_users.toLocaleString()}/{item.entitled_users.toLocaleString()} entitled users
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs font-mono tabular-nums font-bold text-text-primary">
              {item.total_events.toLocaleString()} events
            </div>
            <div className="text-[11px] font-mono tabular-nums text-text-secondary">
              {pct.toFixed(1)}% adoption
            </div>
          </div>
        </div>
        <div className="h-1.5 w-full rounded-full bg-bg-surface overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${pct}%`,
              backgroundColor: variant === 'least' && pct < 15 ? '#D97706' : 'var(--accent)'
            }}
          />
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Ribbon (6 Single-Elevation Summary Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Total Events</span>
            <Activity size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {formatCompactNumber(kpis.total_events)}
          </div>
          {renderDeltaLabel(eventsDelta)}
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Active Users</span>
            <Users size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {kpis.active_users.toLocaleString()}
          </div>
          {renderDeltaLabel(usersDelta)}
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Active Orgs</span>
            <Building2 size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {kpis.active_organizations.toLocaleString()}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-text-secondary">
            {kpis.execute_events.toLocaleString()} backend executions
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Features Used</span>
            <Layers size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {kpis.features_used} / {kpis.catalog_features_count}
          </div>
          <div className="text-[11px] text-text-secondary">
            {data.window.include_internal ? 'Full 31-feature catalog' : 'Customer-facing catalog'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Avg Adoption</span>
            <TrendingUp size={14} className="text-accent shrink-0" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {Number(kpis.avg_adoption_rate_pct || 0).toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono tabular-nums text-text-secondary">
            {formatCredits(kpis.total_ai_credits)} AI credits tied
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Denial Rate</span>
            <ShieldAlert
              size={14}
              className={kpis.denial_rate_pct > 10 ? 'text-rose-500' : 'text-amber-500'}
            />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-text-primary">
            {Number(kpis.denial_rate_pct || 0).toFixed(1)}%
          </div>
          <div className="text-[11px] font-mono tabular-nums text-text-secondary">
            {kpis.denied_events.toLocaleString()} denied · {kpis.failed_events.toLocaleString()} failed
          </div>
        </div>
      </div>

      {/* Main Chart Row: Daily Activity Trend + Category Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Feature Activity Velocity (Pacific Time)
              </h3>
              <p className="text-xs text-text-secondary">
                {data.window.start_date_pt} → {data.window.end_date_pt} · Total vs. Executed vs. Denied events
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('heatmap')}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Time-Series Heatmap →
            </button>
          </div>

          <div className="h-[260px] w-full">
            {data.daily_trend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-text-secondary">
                No telemetry events recorded for this date window.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fuimTotalAccentGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.45} />
                  <XAxis
                    dataKey="pt_date"
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    tickFormatter={(v: string) => (v ? v.slice(5) : '')}
                    stroke="var(--border-color)"
                  />
                  <YAxis
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    stroke="var(--border-color)"
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total_events"
                    name="Total Events"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#fuimTotalAccentGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="execute_events"
                    name="Backend Executes"
                    stroke="#0A9FDE"
                    strokeWidth={1.75}
                    fillOpacity={0}
                  />
                  <Area
                    type="monotone"
                    dataKey="denied_events"
                    name="Denied"
                    stroke="#E53E3E"
                    strokeWidth={1.5}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Category Share Breakdown */}
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Usage by Feature Category</h3>
              <p className="text-xs text-text-secondary">Volume across RevOS modules</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('features')}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              All Features →
            </button>
          </div>

          <div className="h-[260px] w-full">
            {data.category_breakdown.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-text-secondary">
                No category breakdown available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.category_breakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.4} />
                  <XAxis
                    type="number"
                    tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                    stroke="var(--border-color)"
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={118}
                    tick={{ fill: 'var(--text-primary)', fontSize: 11 }}
                    stroke="var(--border-color)"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <Bar dataKey="total_events" name="Events" fill="var(--accent)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Top 10 vs Least Used Features Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Top 10 Most Used Features</h3>
              <p className="text-xs text-text-secondary">
                Highest event volume &amp; entitled-user adoption
              </p>
            </div>
            <span className="text-[11px] font-mono text-text-secondary">Click row for detail</span>
          </div>
          <div className="max-h-[340px] overflow-y-auto custom-scrollbar-vertical pr-1 space-y-2">
            {data.top_features.length === 0 ? (
              <div className="py-10 text-center text-xs text-text-secondary">
                No feature usage recorded in this period.
              </div>
            ) : (
              data.top_features.map((f) => renderFeatureRankRow(f, 'top'))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Least Used / Under-Adopted Features
              </h3>
              <p className="text-xs text-text-secondary">
                Zero or minimal usage despite active entitlements
              </p>
            </div>
            <span className="text-[11px] font-mono text-text-secondary">Bottom 10</span>
          </div>
          <div className="max-h-[340px] overflow-y-auto custom-scrollbar-vertical pr-1 space-y-2">
            {data.least_used_features.length === 0 ? (
              <div className="py-10 text-center text-xs text-text-secondary">
                All eligible features show healthy engagement.
              </div>
            ) : (
              data.least_used_features.map((f) => renderFeatureRankRow(f, 'least'))
            )}
          </div>
        </div>
      </div>

      {/* Quick Anomaly & Denial Watchlist */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-500 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Recent Access Denials &amp; Execution Failures
              </h3>
              <p className="text-xs text-text-secondary">
                Entitlement gate blocks, quota throttling, and failed backend operations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('events', { eventType: 'DENIED' })}
            className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap"
          >
            Inspect Full Denial Ledger →
          </button>
        </div>

        {data.recent_anomalies.length === 0 ? (
          <div className="rounded-lg border border-border/60 bg-bg-primary/40 py-8 text-center text-xs text-text-secondary">
            Zero denials or execution failures detected in this window.
          </div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead className="sticky top-0 bg-bg-surface border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Timestamp (PT)</th>
                  <th className="py-2 pr-3 font-semibold">Feature</th>
                  <th className="py-2 pr-3 font-semibold">Actor</th>
                  <th className="py-2 pr-3 font-semibold">Organization</th>
                  <th className="py-2 pr-3 font-semibold">Outcome</th>
                  <th className="py-2 font-semibold">Denial Reason / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.recent_anomalies.map((row) => (
                  <tr key={row.id} className="hover:bg-bg-primary/50 transition-colors">
                    <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap text-text-secondary">
                      {formatPtDateTime(row.event_ts)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectFeature(row.feature_id)}
                        className="font-semibold text-text-primary hover:text-accent cursor-pointer"
                      >
                        <span className="font-mono text-accent mr-1">{row.feature_id}</span>
                        {row.feature_name}
                      </button>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {row.user_id ? (
                        <button
                          type="button"
                          onClick={() => onInspectUser(row.user_id!)}
                          className="text-text-primary hover:text-accent underline-offset-2 hover:underline cursor-pointer"
                        >
                          {row.user_email}
                        </button>
                      ) : (
                        <span className="text-text-secondary">{row.user_email}</span>
                      )}
                      <span className="ml-1.5 text-[11px] font-mono text-text-secondary">
                        · {row.user_role}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-text-secondary whitespace-nowrap">
                      {row.organization_name}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px]">
                      <span
                        className={
                          row.event_type === 'DENIED' ? 'text-amber-400 font-semibold' : 'text-rose-400 font-semibold'
                        }
                      >
                        {row.event_type} / {row.execution_status}
                      </span>
                    </td>
                    <td className="py-2.5 text-text-secondary max-w-[280px] truncate" title={row.denial_reason || row.action_name}>
                      {row.denial_reason || row.action_name}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
