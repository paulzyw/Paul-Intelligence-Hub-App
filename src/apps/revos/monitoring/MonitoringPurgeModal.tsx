import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import {
  previewPurgeMonitoringDataBackend,
  purgeMonitoringDataBackend,
  reauthenticateWithPasswordForFreshToken,
  type PurgeMonitoringDataset,
  type PurgeMonitoringResult
} from '../services/entitlementMonitoringService';
import { getPtDateOffsetStr } from './MonitoringDateRangePicker';

interface MonitoringPurgeModalProps {
  open: boolean;
  userEmail: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
  onClose: () => void;
  onPurged: (result: PurgeMonitoringResult) => void;
}

const DATASET_OPTIONS: Array<{
  key: PurgeMonitoringDataset;
  label: string;
  tableName: string;
  description: string;
}> = [
  {
    key: 'gemini_usage_logs',
    label: 'AI Usage Logs',
    tableName: 'gemini_usage_logs',
    description: 'Per-call Gemini token, credit, cost, and latency logs.'
  },
  {
    key: 'resource_consumption_events',
    label: 'Resource Consumption Events',
    tableName: 'resource_consumption_events',
    description: 'Historical create/archive/delete event feed (keeps actual commercial records).'
  },
  {
    key: 'storage_usage_snapshots',
    label: 'Storage Usage Snapshots',
    tableName: 'storage_usage_snapshots',
    description: 'Daily DB & bucket snapshots (+ cascaded org snapshots; newest row is preserved for saved quotas).'
  },
  {
    key: 'entitlement_reconciliation_logs',
    label: 'Reconciliation Audit Logs',
    tableName: 'entitlement_reconciliation_logs',
    description: 'Past EFME reconciliation audit discrepancy findings.'
  },
  {
    key: 'ai_credit_period_summaries',
    label: 'Monthly AI Credit Summaries',
    tableName: 'ai_credit_period_summaries',
    description: 'Archived monthly rollups (only fully covered calendar months inside the range).'
  }
];

const getPreviousMonthBoundsPt = (): { start: string; end: string } => {
  const todayPt = getPtDateOffsetStr(0); // YYYY-MM-DD
  const [yStr, mStr] = todayPt.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstPrev = new Date(Date.UTC(year, monthIdx - 1, 1));
  const lastPrev = new Date(Date.UTC(year, monthIdx, 0));
  return {
    start: firstPrev.toISOString().slice(0, 10),
    end: lastPrev.toISOString().slice(0, 10)
  };
};

type ModalStep = 'configure' | 'authorize' | 'completed';

export const MonitoringPurgeModal: React.FC<MonitoringPurgeModalProps> = ({
  open,
  userEmail,
  defaultStartDate,
  defaultEndDate,
  onClose,
  onPurged
}) => {
  const [step, setStep] = useState<ModalStep>('configure');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedDatasets, setSelectedDatasets] = useState<PurgeMonitoringDataset[]>(
    DATASET_OPTIONS.map((d) => d.key)
  );
  const [preview, setPreview] = useState<PurgeMonitoringResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [ackCurrentMonth, setAckCurrentMonth] = useState(false);

  // Step 2: double confirm + password re-authentication
  const [doubleConfirmed, setDoubleConfirmed] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [password, setPassword] = useState('');
  const [purging, setPurging] = useState(false);

  // Step 3: completed result
  const [completedResult, setCompletedResult] = useState<PurgeMonitoringResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevBounds = getPreviousMonthBoundsPt();
    setStep('configure');
    setStartDate(defaultStartDate || prevBounds.start);
    setEndDate(defaultEndDate || prevBounds.end);
    setSelectedDatasets(DATASET_OPTIONS.map((d) => d.key));
    setPreview(null);
    setPreviewLoading(false);
    setAckCurrentMonth(false);
    setDoubleConfirmed(false);
    setConfirmationText('');
    setPassword('');
    setPurging(false);
    setCompletedResult(null);
    setErrorMsg(null);
  }, [open, defaultStartDate, defaultEndDate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !purging && !previewLoading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, purging, previewLoading, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const toggleDataset = (key: PurgeMonitoringDataset) => {
    setPreview(null);
    setAckCurrentMonth(false);
    setErrorMsg(null);
    setSelectedDatasets((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleRunPreview = async () => {
    setErrorMsg(null);
    setPreview(null);
    setAckCurrentMonth(false);

    if (!startDate || !endDate) {
      setErrorMsg('Please select both a Start Date and End Date (PT).');
      return;
    }
    if (startDate > endDate) {
      setErrorMsg('Start Date cannot be later than End Date.');
      return;
    }
    if (selectedDatasets.length === 0) {
      setErrorMsg('Select at least one historical monitoring table to preview.');
      return;
    }

    setPreviewLoading(true);
    try {
      const res = await previewPurgeMonitoringDataBackend({
        start_date: startDate,
        end_date: endDate,
        datasets: selectedDatasets
      });
      setPreview(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to preview affected monitoring records.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const canProceedToAuthorize =
    Boolean(preview) &&
    selectedDatasets.length > 0 &&
    (!preview?.touches_current_month || ackCurrentMonth);

  const canSubmitPurge =
    Boolean(preview) &&
    doubleConfirmed &&
    confirmationText.trim() === 'DELETE' &&
    password.length > 0 &&
    (!preview?.touches_current_month || ackCurrentMonth) &&
    !purging;

  const handleConfirmPurge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPurge || !preview) return;
    setErrorMsg(null);
    setPurging(true);

    try {
      // 1. Verify password directly against Supabase Auth (isolated client, does not alter active session)
      const freshAccessToken = await reauthenticateWithPasswordForFreshToken(userEmail, password);

      // 2. Execute atomic purge with fresh password-authenticated JWT
      const result = await purgeMonitoringDataBackend(
        {
          start_date: startDate,
          end_date: endDate,
          datasets: selectedDatasets,
          confirmation_text: confirmationText.trim(),
          acknowledge_current_month: ackCurrentMonth
        },
        freshAccessToken
      );

      setCompletedResult(result);
      setStep('completed');
      onPurged(result);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Password verification or deletion failed. No records were deleted.');
    } finally {
      setPassword('');
      setPurging(false);
    }
  };

  const renderCountRows = (counts: PurgeMonitoringResult['counts']) => (
    <div className="divide-y divide-border/60 rounded-lg border border-border bg-bg-primary/60">
      {DATASET_OPTIONS.filter((opt) => selectedDatasets.includes(opt.key)).map((opt) => {
        const count = counts[opt.key] ?? 0;
        const cascaded =
          opt.key === 'storage_usage_snapshots' ? counts.org_storage_snapshots_cascaded ?? 0 : 0;
        return (
          <div key={opt.key} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-text-primary">{opt.label}</div>
              <div className="text-[11px] font-mono text-text-secondary truncate">
                {opt.tableName}
                {cascaded > 0 ? ` (+${cascaded.toLocaleString()} cascaded org rows)` : ''}
              </div>
            </div>
            <span className="font-mono tabular-nums font-semibold text-text-primary whitespace-nowrap">
              {count.toLocaleString()} row{count === 1 ? '' : 's'}
            </span>
          </div>
        );
      })}
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !purging && !previewLoading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="purge-monitoring-modal-title"
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 shrink-0">
              {step === 'completed' ? (
                <CheckCircle2 size={18} className="text-emerald-400" />
              ) : (
                <Trash2 size={18} />
              )}
            </div>
            <div>
              <h3
                id="purge-monitoring-modal-title"
                className="text-sm font-bold text-text-primary"
              >
                {step === 'configure' && 'Purge Historical Monitoring Data'}
                {step === 'authorize' && 'Confirm & Authorize Permanent Deletion'}
                {step === 'completed' && 'Monitoring Data Purge Complete'}
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {step === 'configure' &&
                  'Select a Pacific Time (PT) date range and historical monitoring tables to preview before deleting.'}
                {step === 'authorize' &&
                  'Double confirm this permanent deletion and verify your account password to execute.'}
                {step === 'completed' &&
                  'The selected monitoring records were permanently removed and logged in the immutable audit trail.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={purging || previewLoading}
            onClick={onClose}
            aria-label="Close purge monitoring data modal"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body — Primary Scrolling Bar */}
        <div className="p-5 space-y-4 overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
          {step === 'configure' && (
            <>
              {/* Date Range Pickers (PT) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="purge-start-date"
                    className="block text-xs font-semibold text-text-primary"
                  >
                    Start Date (PT)
                  </label>
                  <input
                    id="purge-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPreview(null);
                      setAckCurrentMonth(false);
                      setErrorMsg(null);
                    }}
                    className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="purge-end-date"
                    className="block text-xs font-semibold text-text-primary"
                  >
                    End Date (PT)
                  </label>
                  <input
                    id="purge-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPreview(null);
                      setAckCurrentMonth(false);
                      setErrorMsg(null);
                    }}
                    className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* 5 Historical Monitoring Tables Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary">
                    Historical Monitoring Tables ({selectedDatasets.length}/5 selected)
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDatasets(DATASET_OPTIONS.map((d) => d.key));
                        setPreview(null);
                        setAckCurrentMonth(false);
                      }}
                      className="text-accent hover:underline font-semibold cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-border">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDatasets([]);
                        setPreview(null);
                        setAckCurrentMonth(false);
                      }}
                      className="text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {DATASET_OPTIONS.map((opt) => {
                    const checked = selectedDatasets.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'border-accent/50 bg-accent/5'
                            : 'border-border bg-bg-primary/40 hover:bg-bg-primary/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDataset(opt.key)}
                          className="mt-0.5 rounded border-border accent-accent cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-text-primary">{opt.label}</span>
                            <span className="text-[11px] font-mono text-text-secondary">
                              {opt.tableName}
                            </span>
                          </div>
                          <p className="text-[11px] text-text-secondary mt-0.5">{opt.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Protected Data Callout */}
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-emerald-300">
                <ShieldCheck size={15} className="shrink-0 mt-0.5 text-emerald-400" />
                <span>
                  Always protected and never deleted: <code className="font-mono">revos_auth_audit_logs</code>, live consumed quota buckets, accounts, billing/subscriptions, pricing definitions, and commercial engine records.
                </span>
              </div>

              {/* Dry-Run Preview Results */}
              {preview && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-text-primary">
                      Dry-Run Preview ({preview.start_date_pt} to {preview.end_date_pt} PT)
                    </span>
                    <span className="font-mono tabular-nums font-bold text-rose-400">
                      Total: {preview.total_rows.toLocaleString()} row{preview.total_rows === 1 ? '' : 's'}
                    </span>
                  </div>
                  {renderCountRows(preview.counts)}

                  {preview.latest_snapshot_preserved && preview.latest_snapshot_date && (
                    <div className="text-[11px] text-text-secondary rounded-lg border border-border bg-bg-primary/50 px-3 py-2">
                      Latest storage snapshot (<span className="font-mono text-text-primary">{preview.latest_snapshot_date}</span>) will be preserved so your saved DB &amp; Storage quota benchmarks remain intact.
                    </div>
                  )}

                  {selectedDatasets.includes('ai_credit_period_summaries') && (
                    <div className="text-[11px] text-text-secondary rounded-lg border border-border bg-bg-primary/50 px-3 py-2">
                      {preview.covered_summary_months.length > 0 ? (
                        <>
                          Monthly archive summaries covered:{' '}
                          <span className="font-mono text-text-primary">
                            {preview.covered_summary_months.join(', ')}
                          </span>
                        </>
                      ) : (
                        'No full calendar months fall inside this date range, so monthly archive summaries will not be deleted.'
                      )}
                    </div>
                  )}

                  {preview.touches_current_month && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                      <div className="flex items-start gap-2 text-xs text-amber-300">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-400" />
                        <span>
                          <strong>Current PT Month Warning ({preview.current_pt_month}):</strong>{' '}
                          Deleting logs for the active month will cause historical charts to diverge from live consumed quota buckets, which remain active and unchanged.
                        </span>
                      </div>
                      <label className="flex items-start gap-2 text-[11px] text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ackCurrentMonth}
                          onChange={(e) => setAckCurrentMonth(e.target.checked)}
                          className="mt-0.5 accent-amber-400 cursor-pointer"
                        />
                        <span>
                          I understand this range includes the current PT month and live quota buckets will remain unchanged.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === 'authorize' && preview && (
            <form id="purge-authorize-form" onSubmit={(e) => void handleConfirmPurge(e)} className="space-y-4">
              <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-400">
                  <ShieldAlert size={16} className="shrink-0" />
                  <span>
                    Permanent Deletion: {preview.total_rows.toLocaleString()} row{preview.total_rows === 1 ? '' : 's'} ({preview.start_date_pt} to {preview.end_date_pt} PT)
                  </span>
                </div>
                <p className="text-[11px] text-rose-200/90">
                  This action cannot be undone. An immutable audit record of this deletion will be saved to <code className="font-mono">revos_auth_audit_logs</code>.
                </p>
              </div>

              {renderCountRows(preview.counts)}

              <label className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-primary/50 px-3 py-2.5 text-xs text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={doubleConfirmed}
                  onChange={(e) => setDoubleConfirmed(e.target.checked)}
                  className="mt-0.5 accent-rose-500 cursor-pointer"
                />
                <span>
                  I double-confirm that I want to permanently delete the selected historical monitoring records for{' '}
                  <span className="font-mono font-semibold">{preview.start_date_pt}</span> to{' '}
                  <span className="font-mono font-semibold">{preview.end_date_pt}</span> (PT).
                </span>
              </label>

              <div className="space-y-1.5">
                <label
                  htmlFor="purge-confirm-text"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Type <span className="font-mono text-rose-400">DELETE</span> to confirm
                </label>
                <input
                  id="purge-confirm-text"
                  type="text"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  placeholder="DELETE"
                  autoComplete="off"
                  className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="purge-account-password"
                    className="flex items-center gap-1.5 text-xs font-semibold text-text-primary"
                  >
                    <KeyRound size={13} className="text-accent" />
                    <span>Account Login Password</span>
                  </label>
                  <span className="text-[11px] font-mono text-text-secondary truncate max-w-[240px]">
                    {userEmail}
                  </span>
                </div>
                <input
                  id="purge-account-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your account password to authorize"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                />
                <p className="text-[11px] text-text-secondary">
                  Verified directly with Supabase Auth to issue a fresh authorization token. Your password is never sent to or stored in application logs.
                </p>
              </div>
            </form>
          )}

          {step === 'completed' && completedResult && (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-300 space-y-1">
                <div className="font-bold text-emerald-400">
                  Deleted {completedResult.total_rows.toLocaleString()} historical monitoring record{completedResult.total_rows === 1 ? '' : 's'}
                </div>
                <p className="text-[11px] text-emerald-200/90">
                  Date range: <span className="font-mono">{completedResult.start_date_pt}</span> to{' '}
                  <span className="font-mono">{completedResult.end_date_pt}</span> (PT). Audit event recorded in{' '}
                  <code className="font-mono">revos_auth_audit_logs</code>.
                </p>
              </div>
              {renderCountRows(completedResult.counts)}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-400">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3.5 shrink-0">
          {step === 'configure' && (
            <>
              <button
                type="button"
                disabled={previewLoading}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewLoading || selectedDatasets.length === 0 || !startDate || !endDate}
                  onClick={() => void handleRunPreview()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50 cursor-pointer"
                >
                  {previewLoading && <Loader2 size={13} className="animate-spin" />}
                  <span>Preview Affected Rows</span>
                </button>
                <button
                  type="button"
                  disabled={!canProceedToAuthorize}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('authorize');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Continue to Confirm
                </button>
              </div>
            </>
          )}

          {step === 'authorize' && (
            <>
              <button
                type="button"
                disabled={purging}
                onClick={() => {
                  setErrorMsg(null);
                  setPassword('');
                  setStep('configure');
                }}
                className="px-3.5 py-2 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                form="purge-authorize-form"
                disabled={!canSubmitPurge}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {purging ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>{purging ? 'Verifying & Deleting...' : 'Verify Password & Delete'}</span>
              </button>
            </>
          )}

          {step === 'completed' && (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
