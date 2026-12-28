import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Download, Layers, RefreshCw, Search, Users } from 'lucide-react';
import type {
  FuimAccountTierAnalyticsData,
  FuimAccountTierRoleRow,
  FuimRoleMatrixUsageCell
} from '../../services/fuimMonitoringService';
import { formatCompactNumber, formatCredits } from '../MonitoringFormatters';

export type RoleMatrixCellState =
  | 'entitled_active'
  | 'entitled_unused'
  | 'not_entitled'
  | 'unentitled_blocked';

export interface PivotedRoleMatrixFeatureRow {
  feature_id: string;
  feature_key: string;
  feature_name: string;
  category: string;
  display_order: number;
  hasGap: boolean;
  cellsByRole: Record<
    string,
    {
      matrix_enabled: boolean;
      events_count: number;
      unique_users: number;
      state: RoleMatrixCellState;
    }
  >;
}

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  free_user: 'Free User',
  paid_user: 'Paid User',
  super_paid_user: 'Super Paid',
  enterprise_user: 'Enterprise',
  strategic_partner: 'Strategic Partner',
  revos_admin: 'RevOS Admin',
  super_admin: 'Super Admin'
};

export const formatRoleDisplayName = (role: string): string =>
  ROLE_DISPLAY_NAMES[role] || role;

export const classifyRoleMatrixCellState = (
  matrixEnabled: boolean,
  eventsCount: number
): RoleMatrixCellState => {
  if (matrixEnabled && eventsCount > 0) return 'entitled_active';
  if (matrixEnabled && eventsCount <= 0) return 'entitled_unused';
  if (!matrixEnabled && eventsCount > 0) return 'unentitled_blocked';
  return 'not_entitled';
};

export const pivotRoleMatrixGap = (
  cells: FuimRoleMatrixUsageCell[],
  roles: FuimAccountTierRoleRow[]
): PivotedRoleMatrixFeatureRow[] => {
  const rowMap = new Map<string, PivotedRoleMatrixFeatureRow>();

  for (const cell of cells || []) {
    let entry = rowMap.get(cell.feature_id);
    if (!entry) {
      entry = {
        feature_id: cell.feature_id,
        feature_key: cell.feature_key,
        feature_name: cell.feature_name,
        category: cell.category,
        display_order: Number(cell.display_order || 0),
        hasGap: false,
        cellsByRole: {}
      };
      rowMap.set(cell.feature_id, entry);
    }
    const eventsCount = Number(cell.events_count || 0);
    const state = classifyRoleMatrixCellState(Boolean(cell.matrix_enabled), eventsCount);
    if (state === 'entitled_unused') {
      entry.hasGap = true;
    }
    entry.cellsByRole[cell.role] = {
      matrix_enabled: Boolean(cell.matrix_enabled),
      events_count: eventsCount,
      unique_users: Number(cell.unique_users || 0),
      state
    };
  }

  for (const row of rowMap.values()) {
    for (const r of roles || []) {
      if (!row.cellsByRole[r.role]) {
        row.cellsByRole[r.role] = {
          matrix_enabled: false,
          events_count: 0,
          unique_users: 0,
          state: 'not_entitled'
        };
      }
    }
  }

  return Array.from(rowMap.values()).sort((a, b) => a.display_order - b.display_order);
};

interface FuimAccountTierTabProps {
  data: FuimAccountTierAnalyticsData | null;
  loading: boolean;
  onRefresh: () => void;
  onExportTiers: (format: 'csv' | 'json') => void;
  onFilterByRole: (role: string) => void;
}

export const FuimAccountTierTab: React.FC<FuimAccountTierTabProps> = ({
  data,
  loading,
  onRefresh,
  onExportTiers,
  onFilterByRole
}) => {
  const [featureSearch, setFeatureSearch] = useState('');
  const [onlyGaps, setOnlyGaps] = useState(false);

  const roles = useMemo(
    () => [...(data?.roles || [])].sort((a, b) => a.display_order - b.display_order),
    [data?.roles]
  );

  const pivotedRows = useMemo(() => {
    const all = pivotRoleMatrixGap(data?.role_feature_matrix_usage || [], roles);
    const q = featureSearch.trim().toLowerCase();
    return all.filter((row) => {
      if (onlyGaps && !row.hasGap) return false;
      if (!q) return true;
      return (
        row.feature_id.toLowerCase().includes(q) ||
        row.feature_name.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
      );
    });
  }, [data?.role_feature_matrix_usage, roles, featureSearch, onlyGaps]);

  const roleChartData = useMemo(
    () =>
      roles.map((r) => ({
        roleLabel: formatRoleDisplayName(r.role),
        account_activation_pct: Number(r.account_activation_pct || 0),
        feature_breadth_pct: Number(r.feature_breadth_pct || 0),
        total_events: Number(r.total_events || 0)
      })),
    [roles]
  );

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">
          Comparing EFME role entitlements against actual active usage...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-3">
        <Users size={24} className="text-text-secondary mx-auto" />
        <p className="text-sm font-semibold text-text-primary">No Account Tier Analytics Loaded</p>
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

  return (
    <div className="space-y-4">
      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {roles.map((r) => (
          <button
            key={r.role}
            type="button"
            onClick={() => onFilterByRole(r.role)}
            className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/60 transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-primary">
                {formatRoleDisplayName(r.role)}
              </span>
              <span className="text-[11px] font-mono text-text-secondary">
                {r.is_internal ? 'Internal' : 'Commercial'}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold font-mono tabular-nums text-text-primary">
                {formatCompactNumber(r.total_events)} events
              </span>
              <span className="text-xs font-mono tabular-nums text-accent font-semibold">
                {Number(r.feature_breadth_pct || 0).toFixed(0)}% breadth
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-bg-primary overflow-hidden">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, Math.max(0, Number(r.feature_breadth_pct || 0)))}%` }}
              />
            </div>

            <div className="text-[11px] font-mono tabular-nums text-text-secondary flex items-center justify-between gap-2">
              <span>
                {r.active_using_users}/{r.total_accounts} users active ({Number(r.account_activation_pct || 0).toFixed(0)}%)
              </span>
              <span>
                {r.features_actually_used}/{r.matrix_enabled_features} feats
              </span>
            </div>

            <div className="text-[11px] font-mono text-text-secondary">
              {r.execute_events.toLocaleString()} exec · {r.denied_events.toLocaleString()} denied ·{' '}
              {formatCredits(r.total_ai_credits)} cr
            </div>
          </button>
        ))}
      </div>

      {/* Activation vs Feature Breadth Comparison Chart */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Account Activation % vs. Entitled Feature Breadth % by Tier
            </h3>
            <p className="text-xs text-text-secondary">
              {data.start_date_pt} → {data.end_date_pt} ·{' '}
              {data.include_internal ? 'All 7 RevOS roles' : '4 Commercial tiers (Internal excluded)'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExportTiers('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExportTiers('json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>JSON</span>
            </button>
          </div>
        </div>

        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={roleChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" opacity={0.4} />
              <XAxis
                dataKey="roleLabel"
                tick={{ fill: 'var(--text-primary)', fontSize: 11 }}
                stroke="var(--border-color)"
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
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
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="account_activation_pct"
                name="Account Activation %"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="feature_breadth_pct"
                name="Entitled Feature Breadth %"
                fill="#0A9FDE"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Matrix vs Actual Utilization Gap Heatmap */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
              <Layers size={15} className="text-accent shrink-0" />
              <span>EFME Matrix vs. Actual Utilization Gap Heatmap</span>
            </h3>
            <p className="text-xs text-text-secondary">
              Identifies entitled features with zero usage (&ldquo;Unused Gap&rdquo;) alongside blocked attempts per tier
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px]">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
              />
              <input
                type="text"
                value={featureSearch}
                onChange={(e) => setFeatureSearch(e.target.value)}
                placeholder="Filter feature..."
                aria-label="Filter matrix gap table"
                className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyGaps((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                onlyGaps
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
              }`}
            >
              {onlyGaps ? 'Showing Entitled Unused Gaps Only' : 'Filter: Unused Gaps Only'}
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-xs border border-accent/60"
              style={{ backgroundColor: 'color-mix(in srgb, var(--accent) 42%, transparent)' }}
            />
            Entitled &amp; Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-xs border border-amber-500/50 bg-amber-500/15" />
            Entitled &amp; Unused (Gap)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-xs border border-rose-500/50 bg-rose-500/15" />
            Unentitled Attempts / Denied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-xs border border-border bg-bg-primary/60" />
            Not Entitled (Matrix Off)
          </span>
        </div>

        <div className="max-h-[520px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral border border-border/70 rounded-xl">
          <table className="w-full border-collapse text-xs min-w-[820px]">
            <thead className="sticky top-0 z-20 bg-bg-surface border-b border-border text-text-secondary">
              <tr>
                <th className="sticky left-0 z-30 bg-bg-surface px-3 py-2.5 text-left font-semibold border-r border-border min-w-[240px]">
                  Feature (EFME Catalog)
                </th>
                {roles.map((r) => (
                  <th key={r.role} className="px-2.5 py-2.5 text-center font-semibold min-w-[105px]">
                    {formatRoleDisplayName(r.role)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {pivotedRows.length === 0 ? (
                <tr>
                  <td colSpan={roles.length + 1} className="py-10 text-center text-text-secondary">
                    No matching features found.
                  </td>
                </tr>
              ) : (
                pivotedRows.map((row) => (
                  <tr key={row.feature_id} className="hover:bg-bg-primary/35">
                    <td className="sticky left-0 z-10 bg-bg-surface px-3 py-2 border-r border-border">
                      <div className="font-semibold text-text-primary truncate max-w-[230px]">
                        <span className="font-mono text-accent mr-1.5">{row.feature_id}</span>
                        {row.feature_name}
                      </div>
                      <div className="text-[10px] text-text-secondary">{row.category}</div>
                    </td>
                    {roles.map((r) => {
                      const cell = row.cellsByRole[r.role];
                      if (!cell) return <td key={r.role} className="p-1.5" />;

                      let boxClass = 'border-border/50 bg-bg-primary/35 text-text-secondary/50';
                      let inlineStyle: React.CSSProperties | undefined;
                      let label = 'Off';

                      if (cell.state === 'entitled_active') {
                        boxClass = 'border-accent/50 text-text-primary font-semibold';
                        inlineStyle = {
                          backgroundColor: 'color-mix(in srgb, var(--accent) 36%, transparent)'
                        };
                        label = `${formatCompactNumber(cell.events_count)} (${cell.unique_users}u)`;
                      } else if (cell.state === 'entitled_unused') {
                        boxClass = 'border-amber-500/45 bg-amber-500/12 text-amber-300 font-medium';
                        label = 'Gap (0)';
                      } else if (cell.state === 'unentitled_blocked') {
                        boxClass = 'border-rose-500/45 bg-rose-500/15 text-rose-300 font-semibold';
                        label = `Blocked (${cell.events_count})`;
                      }

                      return (
                        <td key={`${row.feature_id}-${r.role}`} className="p-1 text-center">
                          <div
                            style={inlineStyle}
                            title={`${row.feature_id} × ${formatRoleDisplayName(r.role)}: matrix_enabled=${cell.matrix_enabled}, events=${cell.events_count}, users=${cell.unique_users}`}
                            className={`rounded-md border px-2 py-1.5 text-[11px] font-mono tabular-nums whitespace-nowrap ${boxClass}`}
                          >
                            {label}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
