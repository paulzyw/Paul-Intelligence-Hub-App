import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RefreshCw,
  X
} from 'lucide-react';
import type {
  FuimAuditEventsData,
  FuimEventLedgerRow,
  FuimExportDataset
} from '../../services/fuimMonitoringService';
import { formatPtDateTime } from '../MonitoringFormatters';

const EXPORT_DATASET_OPTIONS: Array<{ value: FuimExportDataset; label: string }> = [
  { value: 'event_ledger', label: 'Raw Event Ledger' },
  { value: 'feature_analytics', label: 'Feature Analytics (31 Features)' },
  { value: 'overview_features', label: 'Overview Summary' },
  { value: 'heatmap', label: 'Daily Heatmap Matrix' },
  { value: 'account_tiers', label: 'Account Tier Breakdown' },
  { value: 'organizations', label: 'Organization Usage' },
  { value: 'users', label: 'User Adoption Analytics' }
];

interface FuimEventLedgerTabProps {
  data: FuimAuditEventsData | null;
  loading: boolean;
  exporting: boolean;
  eventType: string;
  executionStatus: string;
  page: number;
  pageSize: number;
  onChangeQuery: (next: {
    eventType?: string;
    executionStatus?: string;
    page?: number;
    pageSize?: number;
  }) => void;
  onExportDataset: (dataset: FuimExportDataset, format: 'csv' | 'json') => void;
  onInspectUser: (userId: string) => void;
  onRefresh: () => void;
}

export const FuimEventLedgerTab: React.FC<FuimEventLedgerTabProps> = ({
  data,
  loading,
  exporting,
  eventType,
  executionStatus,
  page,
  pageSize,
  onChangeQuery,
  onExportDataset,
  onInspectUser,
  onRefresh
}) => {
  const [exportDataset, setExportDataset] = useState<FuimExportDataset>('event_ledger');
  const [inspectedEvent, setInspectedEvent] = useState<FuimEventLedgerRow | null>(null);

  const items = data?.items || [];
  const totalCount = Number(data?.total_count || 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)));

  return (
    <>
      <div className="space-y-4">
        {/* Local Filters & Unified Report Exporter */}
        <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={eventType}
                onChange={(e) => onChangeQuery({ eventType: e.target.value, page: 1 })}
                aria-label="Filter Event Type"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">All Event Types (5)</option>
                <option value="ACCESS">ACCESS (Route Mount)</option>
                <option value="VIEW">VIEW (Sub-Feature Open)</option>
                <option value="EXECUTE">EXECUTE (Backend Action)</option>
                <option value="EXPORT">EXPORT (PDF / CSV)</option>
                <option value="DENIED">DENIED (EFME Block)</option>
              </select>

              <select
                value={executionStatus}
                onChange={(e) => onChangeQuery({ executionStatus: e.target.value, page: 1 })}
                aria-label="Filter Execution Status"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">All Outcomes</option>
                <option value="success">success</option>
                <option value="denied">denied</option>
                <option value="failed">failed</option>
              </select>

              <select
                value={String(pageSize)}
                onChange={(e) => onChangeQuery({ pageSize: Number(e.target.value), page: 1 })}
                aria-label="Rows per page"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="25">25 rows / page</option>
                <option value="50">50 rows / page</option>
                <option value="100">100 rows / page</option>
              </select>
            </div>

            {/* Dataset Export Center */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={exportDataset}
                onChange={(e) => setExportDataset(e.target.value as FuimExportDataset)}
                aria-label="Export Dataset"
                className="rounded-lg border border-border bg-bg-primary px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {EXPORT_DATASET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={exporting}
                onClick={() => onExportDataset(exportDataset, 'csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => onExportDataset(exportDataset, 'json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>JSON</span>
              </button>
            </div>
          </div>
        </div>

        {/* Paginated Raw Event Ledger */}
        <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <FileText size={15} className="text-accent shrink-0" />
                <span>Feature Telemetry &amp; Audit Event Ledger</span>
              </h3>
              <p className="text-xs text-text-secondary">
                {totalCount.toLocaleString()} matching PT events · Click any row to inspect trace_id &amp; metadata JSON
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => onChangeQuery({ page: page - 1 })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-bg-primary text-text-primary hover:border-accent disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span className="text-text-secondary tabular-nums">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={loading || page >= totalPages}
                onClick={() => onChangeQuery({ page: page + 1 })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-bg-primary text-text-primary hover:border-accent disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>

          {loading && !data ? (
            <div className="py-16 text-center space-y-2.5">
              <RefreshCw size={22} className="animate-spin text-accent mx-auto" />
              <p className="text-xs text-text-secondary">Querying immutable telemetry ledger...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-text-secondary">
              <p>No event telemetry records match the active filter combination.</p>
              <button
                type="button"
                onClick={onRefresh}
                className="px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-text-primary hover:border-accent cursor-pointer"
              >
                Refresh Ledger
              </button>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
              <table className="w-full text-left border-collapse text-xs min-w-[1080px]">
                <thead className="sticky top-0 z-10 bg-bg-surface border-b border-border text-text-secondary">
                  <tr>
                    <th className="py-2.5 pr-3 font-semibold">Timestamp (PT)</th>
                    <th className="py-2.5 pr-3 font-semibold">Feature</th>
                    <th className="py-2.5 pr-3 font-semibold">Type / Surface</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 pr-3 font-semibold">Actor</th>
                    <th className="py-2.5 pr-3 font-semibold">Organization</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Latency</th>
                    <th className="py-2.5 font-semibold">Action / Denial Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {items.map((ev) => (
                    <tr
                      key={ev.id}
                      onClick={() => setInspectedEvent(ev)}
                      className="hover:bg-bg-primary/60 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {formatPtDateTime(ev.event_ts)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="font-mono text-accent mr-1.5">{ev.feature_id}</span>
                        <span className="font-medium text-text-primary">{ev.feature_name}</span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-text-secondary whitespace-nowrap">
                        <span className="text-text-primary">{ev.event_type}</span> · {ev.source_surface}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-mono whitespace-nowrap ${
                          ev.execution_status === 'denied'
                            ? 'text-amber-400 font-semibold'
                            : ev.execution_status === 'failed'
                              ? 'text-rose-400 font-semibold'
                              : 'text-emerald-400'
                        }`}
                      >
                        {ev.execution_status}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {ev.user_id ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectUser(ev.user_id!);
                            }}
                            className="text-text-primary hover:text-accent hover:underline cursor-pointer"
                          >
                            {ev.user_email}
                          </button>
                        ) : (
                          <span className="text-text-secondary">{ev.user_email}</span>
                        )}
                        <span className="ml-1.5 text-[11px] font-mono text-text-secondary">
                          · {ev.user_role}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-text-secondary whitespace-nowrap">
                        {ev.organization_name}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-text-secondary whitespace-nowrap">
                        {ev.duration_ms !== null ? `${ev.duration_ms} ms` : '—'}
                      </td>
                      <td
                        className="py-2.5 text-text-secondary max-w-[260px] truncate"
                        title={ev.denial_reason || ev.action_name}
                      >
                        {ev.denial_reason || ev.action_name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Trace & Metadata Inspector Modal */}
      {inspectedEvent &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
            onClick={() => setInspectedEvent(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Event Trace Inspector"
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-bg-surface border border-border shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3 shrink-0 bg-bg-primary/60">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-accent">
                    {inspectedEvent.feature_id} · {inspectedEvent.event_type} ·{' '}
                    {inspectedEvent.execution_status}
                  </div>
                  <h3 className="text-base font-bold text-text-primary truncate">
                    {inspectedEvent.feature_name}
                  </h3>
                  <p className="text-xs font-mono text-text-secondary">
                    {formatPtDateTime(inspectedEvent.event_ts)} · ID: {inspectedEvent.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedEvent(null)}
                  aria-label="Close trace inspector"
                  className="p-1.5 rounded-lg border border-border bg-bg-surface text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar-vertical p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
                  <div className="rounded-lg border border-border bg-bg-primary/50 p-3 space-y-1">
                    <div className="text-text-secondary text-[11px]">Actor / Role</div>
                    <div className="text-text-primary truncate">
                      {inspectedEvent.user_email} ({inspectedEvent.user_role})
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-bg-primary/50 p-3 space-y-1">
                    <div className="text-text-secondary text-[11px]">Organization</div>
                    <div className="text-text-primary truncate">
                      {inspectedEvent.organization_name} ({inspectedEvent.org_type})
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-bg-primary/50 p-3 space-y-1">
                    <div className="text-text-secondary text-[11px]">Trace ID</div>
                    <div className="text-text-primary truncate">
                      {inspectedEvent.trace_id || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-bg-primary/50 p-3 space-y-1">
                    <div className="text-text-secondary text-[11px]">Resource ID</div>
                    <div className="text-text-primary truncate">
                      {inspectedEvent.resource_id || '—'}
                    </div>
                  </div>
                </div>

                {inspectedEvent.denial_reason && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-amber-300">
                    <strong>Denial Reason:</strong> {inspectedEvent.denial_reason}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="font-semibold text-text-primary">Event Metadata Payload</div>
                  <pre className="rounded-xl border border-border bg-bg-primary p-3.5 text-[11px] font-mono text-text-primary overflow-x-auto custom-scrollbar-horizontal-neutral">
                    {JSON.stringify(inspectedEvent.metadata || {}, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
