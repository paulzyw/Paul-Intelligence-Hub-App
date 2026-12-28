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
  previewPurgeFuimDataBackend,
  purgeFuimDataBackend,
  reauthenticateWithPasswordForFuimToken,
  type FuimPurgeDataset,
  type FuimPurgeResult
} from '../../services/fuimMonitoringService';
import { getPtDateOffsetStr } from '../MonitoringDateRangePicker';

interface FuimPurgeModalProps {
  open: boolean;
  userEmail: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
  onClose: () => void;
  onPurged: (result: FuimPurgeResult) => void;
}

export const FUIM_PURGE_DATASET_OPTIONS: Array<{
  key: FuimPurgeDataset;
  label: string;
  tableName: string;
  description: string;
}> = [
  {
    key: 'feature_usage_events',
    label: 'Feature Telemetry Event Ledger',
    tableName: 'feature_usage_events',
    description: 'Raw hybrid ACCESS, VIEW, EXECUTE, EXPORT, and DENIED event stream.'
  },
  {
    key: 'fuim_daily_feature_rollups',
    label: 'Daily Feature Rollups',
    tableName: 'fuim_daily_feature_rollups',
    description: 'PT daily pre-aggregated counts by feature, role, organization, and unit.'
  },
  {
    key: 'fuim_entitlement_daily_snapshots',
    label: 'Daily Entitled Denominator Snapshots',
    tableName: 'fuim_entitlement_daily_snapshots',
    description: 'Historical daily entitled-user denominators (today’s live snapshot is preserved).'
  },
  {
    key: 'fuim_entitlement_change_history',
    label: 'Entitlement Change History',
    tableName: 'fuim_entitlement_change_history',
    description: 'Historical EFME matrix/tier change snapshots used by FUIM backfill analytics.'
  }
];

const getPreviousMonthBoundsPt = (): { start: string; end: string } => {
  const todayPt = getPtDateOffsetStr(0);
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

export const FuimPurgeModal: React.FC<FuimPurgeModalProps> = ({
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
  const [selectedDatasets, setSelectedDatasets] = useState<FuimPurgeDataset[]>(
    FUIM_PURGE_DATASET_OPTIONS.map((d) => d.key)
  );
  const [preview, setPreview] = useState<FuimPurgeResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [ackCurrentMonth, setAckCurrentMonth] = useState(false);

  const [doubleConfirmed, setDoubleConfirmed] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [password, setPassword] = useState('');
  const [purging, setPurging] = useState(false);

  const [completedResult, setCompletedResult] = useState<FuimPurgeResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevBounds = getPreviousMonthBoundsPt();
    setStep('configure');
    setStartDate(defaultStartDate || prevBounds.start);
    setEndDate(defaultEndDate || prevBounds.end);
    setSelectedDatasets(FUIM_PURGE_DATASET_OPTIONS.map((d) => d.key));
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

  const toggleDataset = (key: FuimPurgeDataset) => {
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
      setErrorMsg('Select at least one FUIM telemetry table to preview.');
      return;
    }

    setPreviewLoading(true);
    try {
      const res = await previewPurgeFuimDataBackend({
        start_date: startDate,
        end_date: endDate,
        datasets: selectedDatasets
      });
      setPreview(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to preview affected FUIM telemetry records.');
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
      const freshAccessToken = await reauthenticateWithPasswordForFuimToken(userEmail, password);
      const result = await purgeFuimDataBackend(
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

  const renderCountRows = (counts: FuimPurgeResult['counts']) => (
    <div className="divide-y divide-border/60 rounded-lg border border-border bg-bg-primary/60">
      {FUIM_PURGE_DATASET_OPTIONS.filter((opt) => selectedDatasets.includes(opt.key)).map((opt) => {
        const count = counts[opt.key] ?? 0;
        return (
          <div key={opt.key} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-text-primary">{opt.label}</div>
              <div className="text-[11px] font-mono text-text-secondary truncate">
                {opt.tableName}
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
        aria-labelledby="fuim-purge-modal-title"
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
              <h3 id="fuim-purge-modal-title" className="text-sm font-bold text-text-primary">
                {step === 'configure' && 'Purge Historical Feature Telemetry'}
                {step === 'authorize' && 'Confirm & Authorize Permanent FUIM Deletion'}
                {step === 'completed' && 'Feature Telemetry Purge Complete'}
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {step === 'configure' &&
                  'Select a Pacific Time (PT) date range and historical FUIM tables to preview before deleting.'}
                {step === 'authorize' &&
                  'Double confirm this permanent deletion and verify your Super Admin password to execute.'}
                {step === 'completed' &&
                  'The selected FUIM telemetry records were permanently removed and logged in the immutable audit trail.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={purging || previewLoading}
            onClick={onClose}
            aria-label="Close FUIM purge modal"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body — Primary Scrolling Bar */}
        <div className="p-5 space-y-4 overflow-y-auto overflow-x-auto custom-scrollbar-horizontal-neutral">
          {step === 'configure' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="fuim-purge-start-date"
                    className="block text-xs font-semibold text-text-primary"
                  >
                    Start Date (PT)
                  </label>
                  <input
                    id="fuim-purge-start-date"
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
                    htmlFor="fuim-purge-end-date"
                    className="block text-xs font-semibold text-text-primary"
                  >
                    End Date (PT)
                  </label>
                  <input
                    id="fuim-purge-end-date"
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

              {/* 4 Historical FUIM Telemetry Tables Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-text-primary">
                    Historical FUIM Telemetry Tables ({selectedDatasets.length}/4 selected)
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDatasets(FUIM_PURGE_DATASET_OPTIONS.map((d) => d.key));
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
                  {FUIM_PURGE_DATASET_OPTIONS.map((opt) => {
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

              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-emerald-300">
                <ShieldCheck size={15} className="shrink-0 mt-0.5 text-emerald-400" />
                <span>
                  Always protected and never deleted: <code className="font-mono">revos_auth_audit_logs</code>,{' '}
                  <code className="font-mono">feature_catalog</code>, EFME entitlements/quotas, and live commercial engine records.
                </span>
              </div>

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

                  {preview.today_snapshot_preserved && (
                    <div className="text-[11px] text-text-secondary rounded-lg border border-border bg-bg-primary/50 px-3 py-2">
                      Today’s PT entitled-user denominator snapshot (<span className="font-mono text-text-primary">{preview.pt_today}</span>) is automatically preserved so live adoption denominators stay accurate.
                    </div>
                  )}

                  {preview.touches_current_month && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                      <div className="flex items-start gap-2 text-xs text-amber-300">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-400" />
                        <span>
                          <strong>Current PT Month Warning ({preview.current_pt_month}):</strong>{' '}
                          Deleting events or rollups from the active month will permanently clear recent adoption and heatmap history.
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
                          I understand this range includes the current PT month and wish to proceed.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === 'authorize' && preview && (
            <form
              id="fuim-purge-authorize-form"
              onSubmit={(e) => void handleConfirmPurge(e)}
              className="space-y-4"
            >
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
                  I double-confirm permanent deletion of selected FUIM telemetry records for{' '}
                  <span className="font-mono font-semibold">{preview.start_date_pt}</span> to{' '}
                  <span className="font-mono font-semibold">{preview.end_date_pt}</span> (PT).
                </span>
              </label>

              <div className="space-y-1.5">
                <label
                  htmlFor="fuim-purge-confirm-text"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Type <span className="font-mono text-rose-400">DELETE</span> to confirm
                </label>
                <input
                  id="fuim-purge-confirm-text"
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
                    htmlFor="fuim-purge-account-password"
                    className="flex items-center gap-1.5 text-xs font-semibold text-text-primary"
                  >
                    <KeyRound size={13} className="text-accent" />
                    <span>Super Admin Login Password</span>
                  </label>
                  <span className="text-[11px] font-mono text-text-secondary truncate max-w-[240px]">
                    {userEmail}
                  </span>
                </div>
                <input
                  id="fuim-purge-account-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your account password to authorize"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </form>
          )}

          {step === 'completed' && completedResult && (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-300 space-y-1">
                <div className="font-bold text-emerald-400">
                  Deleted {completedResult.total_rows.toLocaleString()} FUIM telemetry record{completedResult.total_rows === 1 ? '' : 's'}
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
                form="fuim-purge-authorize-form"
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
