import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, RefreshCw, ShieldOff, User, X } from 'lucide-react';
import type { FuimUserDetailData } from '../../services/fuimMonitoringService';
import { formatPtDateTime } from '../MonitoringFormatters';

interface FuimUserDetailDrawerProps {
  userId: string | null;
  detail: FuimUserDetailData | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
  onInspectInLedger?: (userId: string) => void;
}

export const FuimUserDetailDrawer: React.FC<FuimUserDetailDrawerProps> = ({
  userId,
  detail,
  loading,
  error,
  onClose,
  onRetry,
  onInspectInLedger
}) => {
  useEffect(() => {
    if (!userId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [userId, onClose]);

  const summary = useMemo(() => {
    const feats = detail?.features || [];
    const entitledCount = feats.filter((f) => f.is_entitled).length;
    const usedEntitledCount = feats.filter((f) => f.is_entitled && f.total_events > 0).length;
    const totalEvents = feats.reduce((s, f) => s + Number(f.total_events || 0), 0);
    const totalDenied = feats.reduce((s, f) => s + Number(f.denied_events || 0), 0);
    return {
      entitledCount,
      usedEntitledCount,
      breadthPct: entitledCount > 0 ? Math.round((usedEntitledCount / entitledCount) * 100) : 0,
      totalEvents,
      totalDenied
    };
  }, [detail?.features]);

  if (!userId) return null;

  const profile = detail?.profile;

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="User Feature Adoption Dossier"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-bg-surface border border-border shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4 shrink-0 bg-bg-primary/60">
          <div className="min-w-0 flex items-start gap-3">
            <div className="p-2.5 rounded-xl border border-border bg-bg-surface text-accent shrink-0">
              <User size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-mono text-text-secondary">
                {profile
                  ? `${profile.role} · ${profile.organization_name} (${profile.org_type}) · ${profile.account_status}`
                  : 'User Feature Usage Dossier'}
              </div>
              <h2 className="text-lg font-bold text-text-primary truncate">
                {profile?.full_name || profile?.email || userId}
              </h2>
              {profile && (
                <div className="text-xs font-mono text-text-secondary truncate">
                  {profile.email} · {detail?.start_date_pt} → {detail?.end_date_pt} (PT)
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {profile && onInspectInLedger && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInspectInLedger(profile.id);
                }}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent cursor-pointer whitespace-nowrap"
              >
                Open in Ledger
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close user detail drawer"
              className="p-2 rounded-lg border border-border bg-bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical p-6 space-y-6">
          {loading && !detail ? (
            <div className="py-16 text-center space-y-2">
              <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
              <p className="text-xs text-text-secondary">
                Loading per-feature entitlement alignment and recent PT event feed...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-text-primary">Failed to load user dossier</p>
              <p className="text-xs text-rose-400">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : detail && detail.found && profile ? (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-1">
                  <div className="text-text-secondary">Feature Breadth</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-accent">
                    {summary.usedEntitledCount} / {summary.entitledCount} ({summary.breadthPct}%)
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-1">
                  <div className="text-text-secondary">Total Events</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                    {summary.totalEvents.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-1">
                  <div className="text-text-secondary">Denied Attempts</div>
                  <div
                    className={`text-lg font-bold font-mono tabular-nums ${
                      summary.totalDenied > 0 ? 'text-amber-400' : 'text-text-primary'
                    }`}
                  >
                    {summary.totalDenied.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-bg-primary/60 p-3.5 space-y-1">
                  <div className="text-text-secondary">Recent Events Loaded</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-text-primary">
                    {detail.recent_events.length}
                  </div>
                </div>
              </div>

              {/* 31-Feature Entitlement vs Usage Matrix */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-text-primary">
                  Feature Entitlement vs. Actual Usage ({detail.features.length})
                </h3>
                <div className="max-h-[300px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral rounded-xl border border-border">
                  <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                    <thead className="sticky top-0 bg-bg-surface border-b border-border text-text-secondary">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Feature</th>
                        <th className="py-2 px-3 font-semibold">Category</th>
                        <th className="py-2 px-3 font-semibold">Entitled</th>
                        <th className="py-2 px-3 font-semibold text-right">Total Events</th>
                        <th className="py-2 px-3 font-semibold text-right">Executes</th>
                        <th className="py-2 px-3 font-semibold text-right">Denied</th>
                        <th className="py-2 px-3 font-semibold text-right">Last Used (PT)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {detail.features.map((f) => (
                        <tr key={f.feature_id} className="hover:bg-bg-primary/50">
                          <td className="py-2 px-3">
                            <span className="font-mono text-accent mr-1.5">{f.feature_id}</span>
                            <span className="font-medium text-text-primary">{f.feature_name}</span>
                          </td>
                          <td className="py-2 px-3 text-text-secondary whitespace-nowrap">
                            {f.category}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {f.is_entitled ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 size={12} /> Entitled
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-text-secondary">
                                <ShieldOff size={12} /> Locked
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-text-primary">
                            {f.total_events.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">
                            {f.execute_events.toLocaleString()}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums ${
                              f.denied_events > 0 ? 'text-amber-400 font-semibold' : 'text-text-secondary'
                            }`}
                          >
                            {f.denied_events.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                            {formatPtDateTime(f.last_used_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent 30 Events */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-text-primary">
                  Recent User Activity Feed ({detail.recent_events.length})
                </h3>
                <div className="max-h-[260px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral rounded-xl border border-border">
                  {detail.recent_events.length === 0 ? (
                    <div className="p-6 text-center text-xs text-text-secondary">
                      No events recorded for this user in the selected PT date range.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                      <thead className="sticky top-0 bg-bg-surface border-b border-border text-text-secondary">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Timestamp (PT)</th>
                          <th className="py-2 px-3 font-semibold">Feature</th>
                          <th className="py-2 px-3 font-semibold">Type / Source</th>
                          <th className="py-2 px-3 font-semibold">Status</th>
                          <th className="py-2 px-3 font-semibold">Action / Denial Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {detail.recent_events.map((ev) => (
                          <tr key={ev.id} className="hover:bg-bg-primary/50">
                            <td className="py-2 px-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                              {formatPtDateTime(ev.event_ts)}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="font-mono text-accent mr-1">{ev.feature_id}</span>
                              <span className="text-text-primary">{ev.feature_name}</span>
                            </td>
                            <td className="py-2 px-3 font-mono text-text-secondary whitespace-nowrap">
                              {ev.event_type} · {ev.source_surface}
                            </td>
                            <td
                              className={`py-2 px-3 font-mono whitespace-nowrap ${
                                ev.execution_status === 'denied'
                                  ? 'text-amber-400 font-semibold'
                                  : ev.execution_status === 'failed'
                                    ? 'text-rose-400 font-semibold'
                                    : 'text-emerald-400'
                              }`}
                            >
                              {ev.execution_status}
                            </td>
                            <td className="py-2 px-3 text-text-secondary max-w-[260px] truncate">
                              {ev.denial_reason || ev.action_name}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-text-secondary">
              User profile could not be resolved for ID {userId}.
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
