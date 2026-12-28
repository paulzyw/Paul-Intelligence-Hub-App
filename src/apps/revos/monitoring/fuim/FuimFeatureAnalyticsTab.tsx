import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import type {
  FuimFeatureAnalyticsData,
  FuimFeatureAnalyticsRow
} from '../../services/fuimMonitoringService';
import { formatCompactNumber, formatCredits, formatPtDateTime } from '../MonitoringFormatters';

type SortKey =
  | 'display_order'
  | 'total_events'
  | 'execute_count'
  | 'active_users'
  | 'adoption_rate_pct'
  | 'denied_count'
  | 'trend_delta_pct'
  | 'avg_duration_ms'
  | 'ai_credits_used'
  | 'last_used_at';

interface FuimFeatureAnalyticsTabProps {
  data: FuimFeatureAnalyticsData | null;
  loading: boolean;
  selectedFeatureId?: string;
  onRefresh: () => void;
  onExportFeatures: (format: 'csv' | 'json') => void;
  onInspectFeatureInLedger: (featureId: string) => void;
  onInspectFeatureInHeatmap: (featureId: string) => void;
}

export const FuimFeatureAnalyticsTab: React.FC<FuimFeatureAnalyticsTabProps> = ({
  data,
  loading,
  selectedFeatureId,
  onRefresh,
  onExportFeatures,
  onInspectFeatureInLedger,
  onInspectFeatureInHeatmap
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('total_events');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [inspectedFeature, setInspectedFeature] = useState<FuimFeatureAnalyticsRow | null>(null);

  const features = data?.features || [];

  const summary = useMemo(() => {
    const totalEvents = features.reduce((sum, f) => sum + Number(f.total_events || 0), 0);
    const totalExecutes = features.reduce((sum, f) => sum + Number(f.execute_count || 0), 0);
    const totalDenied = features.reduce((sum, f) => sum + Number(f.denied_count || 0), 0);
    const totalCredits = features.reduce((sum, f) => sum + Number(f.ai_credits_used || 0), 0);
    const topAdopted = [...features].sort((a, b) => b.adoption_rate_pct - a.adoption_rate_pct)[0] || null;
    return {
      totalEvents,
      totalExecutes,
      totalDenied,
      totalCredits,
      topAdopted
    };
  }, [features]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = features.filter((f) => {
      if (selectedFeatureId && f.feature_id !== selectedFeatureId) return false;
      if (!q) return true;
      return (
        f.feature_id.toLowerCase().includes(q) ||
        f.feature_name.toLowerCase().includes(q) ||
        f.feature_key.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'last_used_at') {
        const ta = a.last_used_at ? Date.parse(a.last_used_at) : 0;
        const tb = b.last_used_at ? Date.parse(b.last_used_at) : 0;
        cmp = ta - tb;
      } else {
        const va = Number(a[sortBy] ?? -Infinity);
        const vb = Number(b[sortBy] ?? -Infinity);
        cmp = va - vb;
      }
      if (cmp === 0) {
        cmp = a.display_order - b.display_order;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [features, search, selectedFeatureId, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'display_order' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortBy !== key) return <ArrowUpDown size={11} className="opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp size={11} className="text-accent" />
    ) : (
      <ArrowDown size={11} className="text-accent" />
    );
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface py-16 text-center space-y-2.5">
        <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
        <p className="text-xs text-text-secondary">Loading 31-feature catalog telemetry matrix...</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
            <div className="text-xs text-text-secondary">Catalog Features Evaluated</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {features.length} features
            </div>
            <div className="text-[11px] text-text-secondary">
              {data?.include_internal ? 'Includes PA-001 & PA-002 admin features' : 'Customer-facing EFME features'}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
            <div className="text-xs text-text-secondary">Total Activity / Executions</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {formatCompactNumber(summary.totalEvents)} / {formatCompactNumber(summary.totalExecutes)}
            </div>
            <div className="text-[11px] font-mono text-text-secondary">
              {summary.totalDenied.toLocaleString()} denied events
            </div>
          </div>

          <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
            <div className="text-xs text-text-secondary">Highest Entitled Adoption</div>
            <div className="text-xl font-bold font-mono tabular-nums text-accent truncate">
              {summary.topAdopted ? `${summary.topAdopted.adoption_rate_pct.toFixed(1)}%` : '—'}
            </div>
            <div className="text-[11px] text-text-secondary truncate">
              {summary.topAdopted
                ? `${summary.topAdopted.feature_id} · ${summary.topAdopted.feature_name}`
                : 'No active usage'}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-1">
            <div className="text-xs text-text-secondary">Attributed AI Credits</div>
            <div className="text-xl font-bold font-mono tabular-nums text-text-primary">
              {formatCredits(summary.totalCredits)}
            </div>
            <div className="text-[11px] text-text-secondary">Across Gemini-backed backend features</div>
          </div>
        </div>

        {/* Table Toolbar */}
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter catalog by ID (e.g. PIPE-006), key, name, or category..."
                aria-label="Filter catalog features"
                className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onExportFeatures('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onExportFeatures('json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {/* Sortable 31-Feature Table */}
          {filteredAndSorted.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-text-secondary">
              <p>No features match your current filter criteria.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  onRefresh();
                }}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent cursor-pointer"
              >
                Clear Table Search
              </button>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
              <table className="w-full text-left border-collapse text-xs min-w-[1140px]">
                <thead className="sticky top-0 z-10 bg-bg-surface border-b border-border text-text-secondary">
                  <tr>
                    <th className="py-2.5 pr-3 font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSort('display_order')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer"
                      >
                        <span>Feature</span>
                        {renderSortIcon('display_order')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold">Category</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('total_events')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Total Events</span>
                        {renderSortIcon('total_events')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Access / View / Export</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('execute_count')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Executes</span>
                        {renderSortIcon('execute_count')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('denied_count')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Denied</span>
                        {renderSortIcon('denied_count')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('active_users')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Active / Entitled</span>
                        {renderSortIcon('active_users')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('adoption_rate_pct')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Adoption %</span>
                        {renderSortIcon('adoption_rate_pct')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('trend_delta_pct')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Delta %</span>
                        {renderSortIcon('trend_delta_pct')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('avg_duration_ms')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Avg Latency</span>
                        {renderSortIcon('avg_duration_ms')}
                      </button>
                    </th>
                    <th className="py-2.5 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('last_used_at')}
                        className="inline-flex items-center gap-1 hover:text-text-primary cursor-pointer ml-auto"
                      >
                        <span>Last Used (PT)</span>
                        {renderSortIcon('last_used_at')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredAndSorted.map((f) => {
                    const pct = Math.min(100, Math.max(0, Number(f.adoption_rate_pct || 0)));
                    return (
                      <tr
                        key={f.feature_id}
                        onClick={() => setInspectedFeature(f)}
                        className="hover:bg-bg-primary/65 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-text-primary">
                            <span className="font-mono text-accent mr-1.5">{f.feature_id}</span>
                            {f.feature_name}
                            {f.is_internal_feature && (
                              <span className="ml-1.5 text-[10px] font-mono text-amber-400">
                                · Internal
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-text-secondary">
                            {f.feature_key}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-text-secondary whitespace-nowrap">
                          {f.category}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-text-primary">
                          {f.total_events.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {f.access_count} / {f.view_count} / {f.export_count}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary">
                          {f.execute_count.toLocaleString()}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono tabular-nums ${
                            f.denied_count > 0 ? 'text-amber-400 font-semibold' : 'text-text-secondary'
                          }`}
                        >
                          {f.denied_count.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                          {f.active_users.toLocaleString()} / {f.entitled_users.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-bg-primary overflow-hidden">
                              <div
                                className="h-full rounded-full bg-accent"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-text-primary w-12 text-right">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {f.trend_delta_pct === null ? (
                            <span className="text-text-secondary">—</span>
                          ) : f.trend_delta_pct > 0 ? (
                            <span className="text-emerald-400">+{f.trend_delta_pct}%</span>
                          ) : f.trend_delta_pct < 0 ? (
                            <span className="text-rose-400">{f.trend_delta_pct}%</span>
                          ) : (
                            <span className="text-text-secondary">0%</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {f.avg_duration_ms !== null ? `${Math.round(f.avg_duration_ms)} ms` : '—'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatPtDateTime(f.last_used_at)}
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

      {/* Feature Detail Drawer / Modal */}
      {inspectedFeature &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
            onClick={() => setInspectedFeature(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Feature Telemetry Detail Drawer"
          >
            <div
              className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-bg-surface border border-border shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4 shrink-0 bg-bg-primary/60">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-accent">
                    {inspectedFeature.feature_id} · {inspectedFeature.feature_key}
                  </div>
                  <h3 className="text-lg font-bold text-text-primary truncate">
                    {inspectedFeature.feature_name}
                  </h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    {inspectedFeature.category}
                    {inspectedFeature.is_internal_feature ? ' · Internal Admin Scope' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedFeature(null)}
                  aria-label="Close feature detail drawer"
                  className="p-2 rounded-lg border border-border bg-bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical p-6 space-y-5 text-xs">
                {inspectedFeature.description && (
                  <p className="text-text-secondary leading-relaxed">
                    {inspectedFeature.description}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Total Events', value: inspectedFeature.total_events.toLocaleString() },
                    { label: 'Backend Executes', value: inspectedFeature.execute_count.toLocaleString() },
                    { label: 'Route Accesses', value: inspectedFeature.access_count.toLocaleString() },
                    { label: 'Sub-Feature Views', value: inspectedFeature.view_count.toLocaleString() },
                    { label: 'Exports Generated', value: inspectedFeature.export_count.toLocaleString() },
                    { label: 'Denials / Failed', value: `${inspectedFeature.denied_count} / ${inspectedFeature.failed_count}` }
                  ].map((m) => (
                    <div key={m.label} className="rounded-lg border border-border bg-bg-primary/50 p-3 space-y-1">
                      <div className="text-[11px] text-text-secondary">{m.label}</div>
                      <div className="text-base font-bold font-mono tabular-nums text-text-primary">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-border bg-bg-primary/40 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      Entitled-User Adoption ({inspectedFeature.active_users} / {inspectedFeature.entitled_users})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-accent">
                      {Number(inspectedFeature.adoption_rate_pct || 0).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-bg-surface overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{
                        width: `${Math.min(100, Math.max(0, Number(inspectedFeature.adoption_rate_pct || 0)))}%`
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary pt-1 font-mono">
                    <span>Active Orgs: {inspectedFeature.active_orgs}</span>
                    <span>AI Credits: {formatCredits(inspectedFeature.ai_credits_used)}</span>
                    <span>
                      Avg Latency:{' '}
                      {inspectedFeature.avg_duration_ms !== null
                        ? `${Math.round(inspectedFeature.avg_duration_ms)} ms`
                        : 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => {
                      const fid = inspectedFeature.feature_id;
                      setInspectedFeature(null);
                      onInspectFeatureInHeatmap(fid);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent cursor-pointer"
                  >
                    Filter Heatmap by {inspectedFeature.feature_id}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fid = inspectedFeature.feature_id;
                      setInspectedFeature(null);
                      onInspectFeatureInLedger(fid);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Open in Event Ledger
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
