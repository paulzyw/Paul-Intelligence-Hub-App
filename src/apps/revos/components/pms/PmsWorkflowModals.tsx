import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, CheckCircle2, Globe, Clock, Copy, Ban } from 'lucide-react';
import {
  SUPPORTED_PMS_CURRENCIES,
  type PmsPricingPublication,
  type PmsPricingVersion
} from '../../services/pmsAdminService';
import { PmsReconciliationStatusBadge, PmsValidationStatusBadge, PmsVersionStatusBadge } from './PmsTypesAndBadges';

interface CreateVersionModalProps {
  open: boolean;
  versions: PmsPricingVersion[];
  defaultCurrency: string;
  initialCloneSourceId?: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    version_code: string;
    version_name: string;
    currency_code: string;
    effective_from?: string | null;
    change_summary?: string | null;
    clone_from_version_id?: string | null;
  }) => Promise<void>;
}

export const CreateVersionModal: React.FC<CreateVersionModalProps> = ({
  open,
  versions,
  defaultCurrency,
  initialCloneSourceId,
  busy,
  onClose,
  onSubmit
}) => {
  const [cloneSourceId, setCloneSourceId] = useState<string>(initialCloneSourceId || '');
  const [versionCode, setVersionCode] = useState<string>(
    initialCloneSourceId ? `PMS-${versions.length + 1}.0` : 'PMS-2.0'
  );
  const [versionName, setVersionName] = useState<string>(
    initialCloneSourceId ? 'Commercial Revision Draft' : 'New Pricing Draft'
  );
  const [currencyCode, setCurrencyCode] = useState<string>(defaultCurrency || 'USD');
  const [effectiveFrom, setEffectiveFrom] = useState<string>('');
  const [changeSummary, setChangeSummary] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!versionCode.trim() || versionCode.trim().length < 2) {
      setLocalError('Version code must be at least 2 characters (letters, numbers, dots, hyphens).');
      return;
    }
    if (!versionName.trim()) {
      setLocalError('Version name is required.');
      return;
    }
    await onSubmit({
      version_code: versionCode.trim(),
      version_name: versionName.trim(),
      currency_code: currencyCode,
      effective_from: effectiveFrom ? new Date(effectiveFrom).toISOString() : null,
      change_summary: changeSummary.trim() || null,
      clone_from_version_id: cloneSourceId || null
    });
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg my-auto max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-bg-surface shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <Copy size={18} className="text-accent" />
            <h3 className="text-base font-bold text-text-primary">
              {cloneSourceId ? 'Clone Pricing Version into Draft' : 'Create New Pricing Draft'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {localError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {localError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Clone Source Version (Recommended)
            </label>
            <select
              value={cloneSourceId}
              onChange={(e) => setCloneSourceId(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">Blank Version (No cloned offers or copy)</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.version_code} — {v.version_name} ({v.status}, {v.currency_code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Version Code *
              </label>
              <input
                type="text"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                placeholder="PMS-2.0"
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary font-mono focus:outline-none focus:border-accent"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Version Currency *
              </label>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              >
                {SUPPORTED_PMS_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Version Name *
            </label>
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="Q1 Commercial Pricing Update"
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Planned Effective Start (Optional)
            </label>
            <input
              type="datetime-local"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Change Summary
            </label>
            <textarea
              rows={2}
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder="Describe commercial changes or seasonal update rationale..."
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-primary transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {busy ? 'Creating Draft...' : cloneSourceId ? 'Clone Draft Version' : 'Create Draft Version'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

interface ApproveVersionModalProps {
  open: boolean;
  version: PmsPricingVersion | null;
  requireMakerChecker: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (comment: string) => Promise<void>;
}

export const ApproveVersionModal: React.FC<ApproveVersionModalProps> = ({
  open,
  version,
  requireMakerChecker,
  busy,
  onClose,
  onConfirm
}) => {
  const [comment, setComment] = useState('Reviewed pricing, annual terms, EFME sync, and public copy.');

  if (!open || !version) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-md my-auto max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-bg-surface shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="text-indigo-500" />
            <h3 className="text-base font-bold text-text-primary">Approve Pricing Version</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-border bg-bg-primary p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-text-primary">{version.version_code}</span>
              <PmsVersionStatusBadge status={version.status} />
            </div>
            <p className="text-xs text-text-secondary">{version.version_name}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <PmsValidationStatusBadge status={version.validation_status} />
              <PmsReconciliationStatusBadge status={version.reconciliation_status} />
            </div>
            {version.validation_warning_count > 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400 pt-1">
                {version.validation_warning_count} non-blocking warning(s) recorded during validation.
              </p>
            )}
          </div>

          <p className="text-xs text-text-secondary leading-relaxed">
            Approving locks all edits on this version and computes an immutable content hash before publication.
            {requireMakerChecker
              ? ' Maker-checker policy is currently enabled: a different super_admin must approve.'
              : ' Single super_admin approval policy is active.'}
          </p>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Approval Comment
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm(comment.trim() || 'Reviewed and approved.')}
              className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Approving...' : 'Confirm Approval'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

interface PublishVersionModalProps {
  open: boolean;
  version: PmsPricingVersion | null;
  activePublication: PmsPricingPublication | null;
  activePublishedVersionCode?: string | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    schedule_only: boolean;
    effective_from?: string | null;
    publication_comment?: string;
  }) => Promise<void>;
}

export const PublishVersionModal: React.FC<PublishVersionModalProps> = ({
  open,
  version,
  activePublication,
  activePublishedVersionCode,
  busy,
  onClose,
  onConfirm
}) => {
  const [mode, setMode] = useState<'IMMEDIATE' | 'SCHEDULED'>('IMMEDIATE');
  const [scheduledAt, setScheduledAt] = useState('');
  const [comment, setComment] = useState('Approved release to public RevOS pricing.');
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open || !version) return null;

  const handlePublish = async () => {
    setLocalError(null);
    if (mode === 'SCHEDULED') {
      if (!scheduledAt) {
        setLocalError('Select a future date and time to schedule publication.');
        return;
      }
      const ts = new Date(scheduledAt).getTime();
      if (!Number.isFinite(ts) || ts <= Date.now() + 60000) {
        setLocalError('Scheduled time must be at least 1 minute in the future.');
        return;
      }
      await onConfirm({
        schedule_only: true,
        effective_from: new Date(ts).toISOString(),
        publication_comment: comment.trim()
      });
      return;
    }

    await onConfirm({
      schedule_only: false,
      effective_from: null,
      publication_comment: comment.trim()
    });
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg my-auto max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-bg-surface shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <Globe size={18} className="text-emerald-500" />
            <h3 className="text-base font-bold text-text-primary">Publish Pricing Version</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {localError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {localError}
            </div>
          )}

          {activePublication && mode === 'IMMEDIATE' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-text-primary space-y-0.5">
                <p className="font-semibold">
                  Publishing immediately supersedes active version{' '}
                  <span className="font-mono">{activePublishedVersionCode || 'LIVE'}</span>
                </p>
                <p className="text-text-secondary">
                  Customers visiting /pricing will immediately receive {version.version_code} commercial prices alongside live EFME entitlements.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('IMMEDIATE')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                mode === 'IMMEDIATE'
                  ? 'border-accent bg-accent/10 text-text-primary'
                  : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Globe size={14} />
                <span>Publish Immediately</span>
              </div>
              <p className="text-[11px] text-text-secondary mt-1">
                Go live right now and invalidate public cache.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setMode('SCHEDULED')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                mode === 'SCHEDULED'
                  ? 'border-accent bg-accent/10 text-text-primary'
                  : 'border-border bg-bg-primary text-text-secondary hover:text-text-primary'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Clock size={14} />
                <span>Schedule Release</span>
              </div>
              <p className="text-[11px] text-text-secondary mt-1">
                Hold status as Scheduled for a future window.
              </p>
            </button>
          </div>

          {mode === 'SCHEDULED' && (
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Scheduled Effective Timestamp (Local Time) *
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Publication Note
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePublish()}
              className="px-4 py-2 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {busy
                ? 'Processing...'
                : mode === 'SCHEDULED'
                  ? `Schedule ${version.version_code}`
                  : `Publish ${version.version_code} Live`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

interface WithdrawPublicationModalProps {
  open: boolean;
  versionCode: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export const WithdrawPublicationModal: React.FC<WithdrawPublicationModalProps> = ({
  open,
  versionCode,
  busy,
  onClose,
  onConfirm
}) => {
  const [reason, setReason] = useState('');
  const [confirmedNoFallback, setConfirmedNoFallback] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (reason.trim().length < 5) {
      setLocalError('Withdrawal reason must be at least 5 characters.');
      return;
    }
    if (!confirmedNoFallback) {
      setLocalError('Please acknowledge that withdrawing will not silently reactivate prior versions.');
      return;
    }
    await onConfirm(reason.trim());
  };

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-md my-auto max-h-[90dvh] overflow-y-auto rounded-2xl border border-rose-500/40 bg-bg-surface shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <Ban size={18} className="text-rose-500" />
            <h3 className="text-base font-bold text-text-primary">Withdraw Active Publication</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {localError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {localError}
            </div>
          )}

          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-text-primary space-y-1">
            <p className="font-semibold">Critical Governance Impact ({versionCode})</p>
            <p className="text-text-secondary leading-relaxed">
              Withdrawing removes the active public publication immediately and returns an unavailable pricing state to get-public-pricing. Prior superseded versions are never silently reactivated.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Mandatory Withdrawal Reason *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why the current live publication is being withdrawn..."
              className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-rose-500 resize-none"
              required
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-text-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmedNoFallback}
              onChange={(e) => setConfirmedNoFallback(e.target.checked)}
              className="mt-0.5 rounded border-border accent-rose-500"
            />
            <span>
              I understand the public pricing page will display a controlled unavailable notice until a replacement version is published.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-text-secondary hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
            >
              {busy ? 'Withdrawing...' : 'Withdraw Publication'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
