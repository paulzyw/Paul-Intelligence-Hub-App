import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { RefreshCw, X } from 'lucide-react';
import type { OrgUsageDetailData } from '../services/entitlementMonitoringService';
import {
  ENGINE_LABELS,
  RESOURCE_LABELS,
  formatBytes,
  formatCompactNumber,
  formatCredits,
  formatPtDateTime,
  formatUsd,
  getRiskMeta
} from './MonitoringFormatters';

interface MonitoringOrgDetailDrawerProps {
  organizationId: string | null;
  detail: OrgUsageDetailData | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
}

export const MonitoringOrgDetailDrawer: React.FC<MonitoringOrgDetailDrawerProps> = ({
  organizationId,
  detail,
  loading,
  error,
  onClose,
  onRetry
}) => {
  useEffect(() => {
    if (!organizationId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [organizationId, onClose]);

  if (!organizationId) return null;

  const org = detail?.organization;

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Organization Entitlement Detail Modal"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-bg-surface border border-border shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4 shrink-0 bg-bg-primary/60">
          <div className="min-w-0">
            <div className="text-xs font-mono text-text-secondary">
              {org ? `${org.org_type} Workspace · ${org.plan_name} · ${org.status}` : 'Organization Dossier'}
            </div>
            <h2 className="text-lg font-bold text-text-primary truncate">
              {org?.name || organizationId}
            </h2>
            {org && (
              <div className="text-xs text-text-secondary truncate">
                Owner: {org.owner_name} ({org.owner_email || org.owner_role}) · Expires: {org.expires_at || 'Indefinite'} · Retention: {org.retention_days}d
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail modal"
            className="p-2 rounded-lg border border-border bg-bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical p-6 space-y-6">
          {loading && !detail ? (
            <div className="py-16 text-center space-y-2">
              <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
              <p className="text-xs text-text-secondary">Loading organization dossier and member attribution...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-text-primary">Failed to load organization detail</p>
              <p className="text-xs text-rose-400">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : detail && org ? (
            <>
              {/* Quota Gauges vs EFME Baseline */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-text-primary">Live Consumption vs. EFME Matrix Allocation</h3>
                  <span className="text-xs font-mono text-text-secondary">
                    Baseline role: {detail.matrix_baseline.compared_role} ({detail.matrix_baseline.seat_multiplier}× seats)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    {
                      label: 'Monthly AI Credits',
                      used: org.ai_credits_used,
                      limit: org.ai_credit_pool,
                      pct: org.ai_credit_pct,
                      band: org.ai_credit_band,
                      baseline: detail.matrix_baseline.expected.monthly_ai_credits,
                      fmt: formatCredits
                    },
                    {
                      label: 'GTMOS Campaigns',
                      ...org.gtmos,
                      baseline: detail.matrix_baseline.expected.gtmos_campaigns_quantity,
                      fmt: (v: number) => v.toLocaleString()
                    },
                    {
                      label: 'Leads MAX Column',
                      ...org.leads,
                      baseline: detail.matrix_baseline.expected.leads_quantity,
                      fmt: (v: number) => v.toLocaleString()
                    },
                    {
                      label: 'Pipeline Opportunities',
                      ...org.pipeline,
                      baseline: detail.matrix_baseline.expected.pipeline_opportunities_quantity,
                      fmt: (v: number) => v.toLocaleString()
                    },
                    {
                      label: 'VE Business Cases',
                      ...org.ve,
                      baseline: detail.matrix_baseline.expected.ve_business_case_quantity,
                      fmt: (v: number) => v.toLocaleString()
                    },
                    {
                      label: 'Seat Licenses',
                      ...org.seats,
                      baseline: org.purchased_licenses,
                      fmt: (v: number) => v.toLocaleString()
                    }
                  ].map((q) => {
                    const rm = getRiskMeta(q.band);
                    const hasCustomOverride =
                      q.baseline !== null &&
                      q.baseline !== undefined &&
                      Math.abs(Number(q.baseline) - Number(q.limit)) > 0.01;
                    return (
                      <div key={q.label} className="rounded-lg border border-border bg-bg-primary p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-text-primary">{q.label}</span>
                          <span className={`font-mono tabular-nums ${rm.textClass}`}>{q.pct.toFixed(1)}%</span>
                        </div>
                        <div className="font-mono tabular-nums text-sm font-bold text-text-primary">
                          {q.fmt(q.used)} / {q.fmt(q.limit)}
                        </div>
                        <div className="h-1.5 rounded-sm bg-bg-surface overflow-hidden">
                          <div
                            className={`h-full ${rm.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(q.used > 0 ? 3 : 0, q.pct))}%` }}
                          />
                        </div>
                        <div className="text-[11px] font-mono text-text-secondary">
                          {hasCustomOverride
                            ? `Matrix baseline: ${q.fmt(Number(q.baseline))} (Custom override)`
                            : 'Aligned with EFME matrix'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily AI Trend for This Organization */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-text-primary">Daily AI Credit Trend (Last 30 Days PT)</h3>
                <div className="h-52 w-full rounded-lg border border-border bg-bg-primary p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={detail.daily_ai_trend} margin={{ top: 6, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                      <XAxis dataKey="date_pt" tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v: string) => v.slice(5)} />
                      <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#121416', borderColor: '#2D3748', borderRadius: '8px', fontSize: '12px', color: '#F4F4F9' }}
                      />
                      <Area type="monotone" dataKey="credits_consumed" stroke="#ED8936" fill="rgba(237,137,54,0.22)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Member-Level Attribution */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-text-primary">Member License & Usage Attribution ({detail.members.length})</h3>
                <div className="overflow-x-auto custom-scrollbar-horizontal rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-bg-primary text-text-secondary text-left">
                        <th className="py-2 px-3 font-semibold">Member</th>
                        <th className="py-2 px-3 font-semibold">Role / License</th>
                        <th className="py-2 px-3 font-semibold text-right">Records</th>
                        <th className="py-2 px-3 font-semibold text-right">AI Calls</th>
                        <th className="py-2 px-3 font-semibold text-right">Tokens</th>
                        <th className="py-2 px-3 font-semibold text-right">Credits</th>
                        <th className="py-2 px-3 font-semibold text-right">Cost USD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {detail.members.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-text-secondary">
                            No active organization memberships found.
                          </td>
                        </tr>
                      ) : (
                        detail.members.map((m) => (
                          <tr key={m.membership_id}>
                            <td className="py-2 px-3">
                              <div className="font-medium text-text-primary">{m.full_name}</div>
                              <div className="text-[11px] text-text-secondary">{m.email}</div>
                            </td>
                            <td className="py-2 px-3 text-text-secondary whitespace-nowrap">
                              {m.membership_role} ·{' '}
                              <span className={m.license_status === 'active' ? 'text-emerald-500' : 'text-text-secondary'}>
                                {m.license_status}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">{m.records_created}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{m.calls}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">
                              {formatCompactNumber(m.input_tokens + m.output_tokens)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-text-primary">{formatCredits(m.credits_consumed)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">{formatUsd(m.cost_usd, 4)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Org Storage Footprint */}
              {detail.storage_snapshot && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-text-primary">
                    Storage Footprint (Snapshot {detail.storage_snapshot.snapshot_date})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-lg border border-border bg-bg-primary p-3">
                      <div className="text-text-secondary">Estimated DB</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-text-primary mt-1">
                        {formatBytes(detail.storage_snapshot.estimated_db_bytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-bg-primary p-3">
                      <div className="text-text-secondary">Bucket Objects</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-text-primary mt-1">
                        {formatBytes(detail.storage_snapshot.storage_object_bytes)} ({detail.storage_snapshot.storage_object_count})
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-bg-primary p-3">
                      <div className="text-text-secondary">Total Footprint</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-accent mt-1">
                        {formatBytes(detail.storage_snapshot.total_footprint_bytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-border bg-bg-primary p-3">
                      <div className="text-text-secondary">Tracked Rows</div>
                      <div className="text-sm font-bold font-mono tabular-nums text-text-primary mt-1">
                        {detail.storage_snapshot.total_records_count.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Recent AI Calls & Events */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-text-primary">Recent AI Calls ({detail.recent_ai_logs.length})</h3>
                  <div className="rounded-lg border border-border divide-y divide-border/60 max-h-64 overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
                    {detail.recent_ai_logs.length === 0 ? (
                      <div className="p-4 text-xs text-text-secondary text-center">No AI calls recorded.</div>
                    ) : (
                      detail.recent_ai_logs.slice(0, 20).map((l: any) => (
                        <div key={l.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-text-primary truncate">
                              {ENGINE_LABELS[l.engine] || l.engine} · {l.action}
                            </div>
                            <div className="text-[11px] font-mono text-text-secondary truncate">
                              {l.user_email || 'user'} · {l.model} · {l.request_status}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-text-primary">{formatCredits(l.credits_consumed)} cr</div>
                            <div className="text-[10px] text-text-secondary">{formatPtDateTime(l.created_at)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-text-primary">Recent Resource Events ({detail.recent_resource_events.length})</h3>
                  <div className="rounded-lg border border-border divide-y divide-border/60 max-h-64 overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
                    {detail.recent_resource_events.length === 0 ? (
                      <div className="p-4 text-xs text-text-secondary text-center">No resource events recorded.</div>
                    ) : (
                      detail.recent_resource_events.slice(0, 20).map((ev: any) => (
                        <div key={ev.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-text-primary truncate">
                              {RESOURCE_LABELS[ev.resource_type] || ev.resource_type} · {ev.event_type}
                            </div>
                            <div className="text-[11px] text-text-secondary truncate">
                              {ev.record_label || ev.source_record_id}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0 text-[11px] text-text-secondary">
                            {formatPtDateTime(ev.occurred_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
