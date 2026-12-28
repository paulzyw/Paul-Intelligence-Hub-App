import React from 'react';
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type {
  MonitoringExportDataset,
  MonitoringLedgerType,
  TransactionsLedgerData
} from '../services/entitlementMonitoringService';
import {
  ENGINE_LABELS,
  RESOURCE_LABELS,
  formatCredits,
  formatPtDateTime,
  formatUsd
} from './MonitoringFormatters';

const TRANSACTIONS_PAGE_SIZE = 20;

interface MonitoringTransactionsTabProps {
  data: TransactionsLedgerData | null;
  loading: boolean;
  reconciling: boolean;
  exporting: boolean;
  ledgerType: MonitoringLedgerType;
  search: string;
  requestStatus: string;
  severity: string;
  page: number;
  onChangeQuery: (next: {
    ledger_type?: MonitoringLedgerType;
    search?: string;
    request_status?: string;
    severity?: string;
    page?: number;
  }) => void;
  onRunReconciliation: (autoRemediate: boolean) => void;
  onExport: (dataset: MonitoringExportDataset, format: 'csv' | 'json') => void;
  onRefresh: () => void;
}

export const MonitoringTransactionsTab: React.FC<MonitoringTransactionsTabProps> = ({
  data,
  loading,
  reconciling,
  exporting,
  ledgerType,
  search,
  requestStatus,
  severity,
  page,
  onChangeQuery,
  onRunReconciliation,
  onExport,
  onRefresh
}) => {
  const total = data?.total || 0;
  const pageSize = data?.page_size || TRANSACTIONS_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const visibleItems = (data?.items || []).slice(0, TRANSACTIONS_PAGE_SIZE);
  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = total === 0 ? 0 : (page - 1) * pageSize + visibleItems.length;

  const currentExportDataset: MonitoringExportDataset =
    ledgerType === 'resource_events'
      ? 'resource_events'
      : ledgerType === 'reconciliation'
        ? 'reconciliation'
        : 'transactions';

  return (
    <div className="space-y-5">
      {/* Ledger Switcher & Actions Bar */}
      <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-bg-primary border border-border">
            {(
              [
                { id: 'ai_calls', label: 'AI Calls Ledger' },
                { id: 'resource_events', label: 'Resource Events' },
                { id: 'reconciliation', label: 'EFME Reconciliation' },
                { id: 'admin_audit', label: 'Governance Audit' }
              ] as Array<{ id: MonitoringLedgerType; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeQuery({ ledger_type: opt.id, page: 1 })}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  ledgerType === opt.id
                    ? 'bg-accent text-slate-950'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reconciling}
              onClick={() => onRunReconciliation(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck size={13} className="text-accent" />
              <span>{reconciling ? 'Auditing...' : 'Run EFME Audit'}</span>
            </button>

            <button
              type="button"
              disabled={reconciling}
              onClick={() => onRunReconciliation(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-400 text-xs font-semibold hover:bg-amber-500/15 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw size={13} className={reconciling ? 'animate-spin' : ''} />
              <span>Reconcile & Auto-Sync</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => onExport(currentExportDataset, 'csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => onExport(currentExportDataset, 'json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download size={13} />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              type="text"
              value={search}
              onChange={(e) => onChangeQuery({ search: e.target.value, page: 1 })}
              placeholder="Search trace ID, organization, user email, action, or discrepancy..."
              className="w-full rounded-lg border border-border bg-bg-primary pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
            />
          </div>

          {ledgerType === 'ai_calls' && (
            <select
              value={requestStatus}
              onChange={(e) => onChangeQuery({ request_status: e.target.value, page: 1 })}
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">All Request Statuses</option>
              <option value="success">Success</option>
              <option value="blocked_by_quota">Blocked by Quota</option>
              <option value="rate_limited_429">Rate Limited (429)</option>
              <option value="timeout">Timeout</option>
              <option value="upstream_error">Upstream Error</option>
            </select>
          )}

          {ledgerType === 'reconciliation' && (
            <select
              value={severity}
              onChange={(e) => onChangeQuery({ severity: e.target.value, page: 1 })}
              className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          )}

          {ledgerType === 'ai_calls' && data?.summary && (
            <div className="ml-auto text-xs font-mono tabular-nums text-text-secondary">
              {formatCredits(data.summary.total_credits)} credits · {formatUsd(data.summary.total_cost_usd, 4)}
            </div>
          )}
        </div>
      </div>

      {/* Paginated Ledger Table */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        {loading && !data ? (
          <div className="py-10 text-center space-y-2">
            <RefreshCw size={20} className="animate-spin text-accent mx-auto" />
            <p className="text-xs text-text-secondary">Loading immutable audit ledger...</p>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-semibold text-text-primary">No Ledger Entries Found</p>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3.5 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Refresh
            </button>
          </div>
        ) : (
          <>
            <div className="max-h-[764px] overflow-x-auto overflow-y-auto custom-scrollbar-horizontal-neutral pr-1.5 pb-1">
              {ledgerType === 'ai_calls' && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-text-secondary text-left">
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">Timestamp (PT)</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Organization / User</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Engine / Action</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Model</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Status</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Tokens (In/Out)</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Credits</th>
                      <th className="py-2 pl-3 font-semibold text-right whitespace-nowrap">Cost USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleItems.map((row: any) => (
                      <tr key={row.id} className="hover:bg-bg-primary/40 transition-colors">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatPtDateTime(row.created_at)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-text-primary truncate max-w-[160px]">{row.org_name}</div>
                          <div className="text-[11px] text-text-secondary truncate max-w-[160px]">
                            {row.user_email || row.user_name || row.user_id}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-text-primary">{ENGINE_LABELS[row.engine] || row.engine}</div>
                          <div className="text-[11px] font-mono text-text-secondary truncate max-w-[160px]">
                            {row.action}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-text-secondary whitespace-nowrap">{row.model}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`font-mono ${
                              row.request_status === 'success'
                                ? 'text-emerald-500'
                                : row.request_status === 'blocked_by_quota'
                                  ? 'text-amber-500'
                                  : 'text-rose-500'
                            }`}
                          >
                            {row.request_status}
                          </span>
                          <div className="text-[10px] text-text-secondary">{row.reservation_status}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {Number(row.input_tokens || 0).toLocaleString()} / {Number(row.output_tokens || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-primary whitespace-nowrap">
                          {formatCredits(row.credits_consumed)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatUsd(row.total_cost_usd, 6)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {ledgerType === 'resource_events' && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-text-secondary text-left">
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">Occurred (PT)</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Organization / User</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Resource Type</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Event</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Record Label / ID</th>
                      <th className="py-2 pl-3 font-semibold text-right whitespace-nowrap">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleItems.map((row: any) => (
                      <tr key={row.id} className="hover:bg-bg-primary/40 transition-colors">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatPtDateTime(row.occurred_at)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-text-primary">{row.org_name}</div>
                          <div className="text-[11px] text-text-secondary">{row.user_email || 'system'}</div>
                        </td>
                        <td className="py-2.5 px-3 text-text-primary">
                          {RESOURCE_LABELS[row.resource_type] || row.resource_type}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-text-secondary">{row.event_type}</td>
                        <td className="py-2.5 px-3 text-text-secondary truncate max-w-[240px]">
                          {row.record_label || row.source_record_id}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-text-primary">
                          {row.quantity_delta > 0 ? `+${row.quantity_delta}` : row.quantity_delta}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {ledgerType === 'reconciliation' && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-text-secondary text-left">
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">Detected (PT)</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Organization</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Category / Discrepancy</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Severity</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Expected vs Actual</th>
                      <th className="py-2 pl-3 font-semibold text-right whitespace-nowrap">Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleItems.map((row: any) => (
                      <tr key={row.id} className="hover:bg-bg-primary/40 transition-colors">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatPtDateTime(row.detected_at)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-text-primary">{row.org_name}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono text-text-primary">{row.discrepancy_type}</div>
                          <div className="text-[11px] text-text-secondary">{row.check_category}</div>
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono font-semibold uppercase ${
                            row.severity === 'critical'
                              ? 'text-rose-500'
                              : row.severity === 'warning'
                                ? 'text-amber-500'
                                : 'text-sky-400'
                          }`}
                        >
                          {row.severity}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-text-secondary">
                          {row.expected_value || '—'} vs {row.actual_value || '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono text-text-secondary whitespace-nowrap">
                          {row.auto_remediated ? 'Auto-Remediated' : row.resolved_at ? 'Resolved' : 'Open'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {ledgerType === 'admin_audit' && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-text-secondary text-left">
                      <th className="py-2 pr-3 font-semibold whitespace-nowrap">Timestamp (PT)</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Action</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Actor</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Target</th>
                      <th className="py-2 pl-3 font-semibold whitespace-nowrap">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleItems.map((row: any) => (
                      <tr key={row.id} className="hover:bg-bg-primary/40 transition-colors">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                          {formatPtDateTime(row.created_at)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-text-primary whitespace-nowrap">{row.action}</td>
                        <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">{row.actor_email || row.actor_user_id || 'System'}</td>
                        <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">{row.target_email || row.target_user_id || '—'}</td>
                        <td className="py-2.5 pl-3 font-mono text-[11px] text-text-secondary truncate max-w-[320px] whitespace-nowrap">
                          {JSON.stringify(row.details || {})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs text-text-secondary">
              <span className="font-mono tabular-nums">
                {total === 0
                  ? 'Showing 0 of 0 entries'
                  : `Showing ${startIdx}–${endIdx} of ${total} entries · ${pageSize} / page (Page ${page} of ${totalPages})`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onChangeQuery({ page: Math.max(1, page - 1) })}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onChangeQuery({ page: Math.min(totalPages, page + 1) })}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary font-semibold text-text-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
