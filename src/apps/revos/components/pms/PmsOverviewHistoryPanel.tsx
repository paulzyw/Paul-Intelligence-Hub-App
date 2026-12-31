import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GitCompare,
  Layers,
  Archive,
  RotateCcw,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  Plus,
  AlertTriangle,
  X
} from 'lucide-react';
import {
  formatPmsMoney,
  getPricingVersionHistoryBackend,
  type PmsAccountPlan,
  type PmsPricingOffer,
  type PmsPricingPublication,
  type PmsPricingVersion,
  type PmsVersionBundle
} from '../../services/pmsAdminService';
import {
  formatPmsTimestamp,
  PmsReconciliationStatusBadge,
  PmsValidationStatusBadge,
  PmsVersionStatusBadge
} from './PmsTypesAndBadges';

interface PmsOverviewHistoryPanelProps {
  versions: PmsPricingVersion[];
  accountPlans: PmsAccountPlan[];
  activePublication: PmsPricingPublication | null;
  selectedVersionId: string | null;
  selectedBundle: PmsVersionBundle | null;
  busyAction: boolean;
  canCreate: boolean;
  canDelete: boolean;
  canArchive: boolean;
  canRestore: boolean;
  onSelectVersion: (versionId: string) => void;
  onOpenCreateModal: (cloneFromId?: string | null) => void;
  onJumpToTab: (
    tab: 'overview' | 'offers' | 'enterprise' | 'copy' | 'efme' | 'validation'
  ) => void;
  onDeleteDraft: (versionId: string, versionCode: string, status?: string) => Promise<void>;
  onArchiveVersion: (versionId: string, versionCode: string) => Promise<void>;
  onRestoreAsDraft: (versionId: string, versionCode: string) => Promise<void>;
}

export const PmsOverviewHistoryPanel: React.FC<PmsOverviewHistoryPanelProps> = ({
  versions,
  accountPlans,
  activePublication,
  selectedVersionId,
  selectedBundle,
  busyAction,
  canCreate,
  canDelete,
  canArchive,
  canRestore,
  onSelectVersion,
  onOpenCreateModal,
  onJumpToTab,
  onDeleteDraft,
  onArchiveVersion,
  onRestoreAsDraft
}) => {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [baseCompareId, setBaseCompareId] = useState<string>('');
  const [targetCompareId, setTargetCompareId] = useState<string>('');
  const [comparisonRows, setComparisonRows] = useState<
    Array<{
      offer_code: string;
      base: { price_amount: number; currency_code: string; discount_percentage: number; renewal_mode: string } | null;
      target: { price_amount: number; currency_code: string; discount_percentage: number; renewal_mode: string } | null;
    }> | null
  >(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [pendingDeleteVersion, setPendingDeleteVersion] = useState<{
    id: string;
    versionCode: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    if (!pendingDeleteVersion) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) {
        setPendingDeleteVersion(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingDeleteVersion, busyAction]);

  const publishedVersion = activePublication
    ? versions.find((v) => v.id === activePublication.pricing_version_id) || null
    : null;
  const draftCount = versions.filter((v) => v.status === 'DRAFT' || v.status === 'VALIDATED').length;
  const pendingApprovalCount = versions.filter((v) => v.status === 'VALIDATED' || v.status === 'APPROVED').length;
  const currentVersion = selectedBundle?.version || null;

  useEffect(() => {
    if (!baseCompareId && publishedVersion?.id) {
      setBaseCompareId(publishedVersion.id);
    } else if (!baseCompareId && versions.length > 0) {
      setBaseCompareId(versions[0].id);
    }
    if (!targetCompareId && selectedVersionId) {
      setTargetCompareId(selectedVersionId);
    }
  }, [versions, publishedVersion, selectedVersionId, baseCompareId, targetCompareId]);

  const handleRunDiff = async () => {
    if (!baseCompareId || !targetCompareId) return;
    setCompareLoading(true);
    setCompareError(null);
    try {
      const res = await getPricingVersionHistoryBackend({
        include_archived: true,
        base_version_id: baseCompareId,
        compare_version_id: targetCompareId
      });
      setComparisonRows(res.comparison);
    } catch (err: any) {
      setCompareError(err?.message || 'Failed comparing pricing versions.');
    } finally {
      setCompareLoading(false);
    }
  };

  const visibleVersions = includeArchived ? versions : versions.filter((v) => v.status !== 'ARCHIVED');
  const planById = new Map(accountPlans.map((p) => [p.id, p]));

  const currentOffersByPlanCode = new Map<string, PmsPricingOffer[]>();
  if (selectedBundle) {
    for (const offer of selectedBundle.offers) {
      const plan = planById.get(offer.plan_id);
      if (!plan) continue;
      const arr = currentOffersByPlanCode.get(plan.plan_code) || [];
      arr.push(offer);
      currentOffersByPlanCode.set(plan.plan_code, arr);
    }
  }

  return (
    <div className="space-y-6">
      {/* 6 KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => (publishedVersion ? onSelectVersion(publishedVersion.id) : onJumpToTab('overview'))}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Active Live Version</p>
          <p className="mt-1.5 text-lg font-bold text-text-primary tabular-nums truncate">
            {publishedVersion ? publishedVersion.version_code : 'None Live'}
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            {publishedVersion ? `${publishedVersion.currency_code} Live` : 'Withdrawn or unpublished'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('copy')}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Public Plans</p>
          <p className="mt-1.5 text-lg font-bold text-text-primary tabular-nums">
            {selectedBundle ? selectedBundle.plan_configs.filter((p) => p.is_visible).length : 0} / 4
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">Free, Pro, Elite, Ent</p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('offers')}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Open Drafts</p>
          <p className="mt-1.5 text-lg font-bold text-text-primary tabular-nums">{draftCount}</p>
          <p className="mt-1 text-[11px] text-text-secondary">Editable draft/validated</p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('validation')}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Ready for Release</p>
          <p className="mt-1.5 text-lg font-bold text-text-primary tabular-nums">{pendingApprovalCount}</p>
          <p className="mt-1 text-[11px] text-text-secondary">Validated or approved</p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('validation')}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Blocking Errors</p>
          <p
            className={`mt-1.5 text-lg font-bold tabular-nums ${
              (currentVersion?.validation_error_count ?? 0) > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {currentVersion?.validation_error_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">
            {currentVersion?.validation_status || 'NOT_RUN'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('efme')}
          className="text-left rounded-xl border border-border bg-bg-surface p-4 hover:border-accent/50 transition-colors"
        >
          <p className="text-[11px] font-medium text-text-secondary">Source Sync</p>
          <p className="mt-1.5 text-sm font-bold text-text-primary truncate">
            {currentVersion?.reconciliation_status || 'PENDING'}
          </p>
          <p className="mt-1 text-[11px] text-text-secondary">EFME + Catalog + UOAMS</p>
        </button>
      </div>

      {/* Selected Version Commercial Snapshot Table */}
      {selectedBundle && currentVersion && (
        <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Commercial Summary — {currentVersion.version_code}
              </h3>
              <p className="text-xs text-text-secondary">
                Selected workspace version snapshot ({currentVersion.currency_code}, rev #{currentVersion.revision_number})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onJumpToTab('offers')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-primary hover:border-accent"
              >
                <Layers size={13} />
                <span>Edit Offers</span>
              </button>
              <a
                href="/pricing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg-primary text-xs font-semibold text-text-secondary hover:text-text-primary"
              >
                <span>Open Public /pricing</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-primary/60 border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Public Tier</th>
                  <th className="py-2.5 px-4 font-semibold">Internal Role</th>
                  <th className="py-2.5 px-4 font-semibold">Monthly / Unit Rate</th>
                  <th className="py-2.5 px-4 font-semibold">12-Mo Annual Prepaid</th>
                  <th className="py-2.5 px-4 font-semibold">CTA Route</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {selectedBundle.plan_configs.map((cfg) => {
                  const plan = planById.get(cfg.plan_id);
                  const offers = plan ? currentOffersByPlanCode.get(plan.plan_code) || [] : [];
                  const monthly = offers.find(
                    (o) =>
                      o.offer_code === 'PAID_MONTHLY' ||
                      o.offer_code === 'SUPER_PAID_MONTHLY' ||
                      o.offer_code === 'FREE_ACCESS' ||
                      o.offer_code === 'ENTERPRISE_PER_SEAT'
                  );
                  const annualAuto = offers.find(
                    (o) => o.offer_code === 'PAID_ANNUAL_AUTO' || o.offer_code === 'SUPER_PAID_ANNUAL_AUTO'
                  );

                  return (
                    <tr key={cfg.id} className="hover:bg-bg-primary/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-text-primary">{cfg.display_name}</span>
                          {cfg.display_badge && (
                            <span className="px-2 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-semibold">
                              {cfg.display_badge}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-text-secondary">{plan?.efme_role_key}</td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-text-primary">
                        {plan?.plan_code === 'FREE'
                          ? `${formatPmsMoney(0, currentVersion.currency_code)} / ${cfg.validity_days || 7}d`
                          : plan?.plan_code === 'ENTERPRISE'
                            ? selectedBundle.enterprise_config && selectedBundle.enterprise_config.indicative_price_per_seat > 0
                              ? `${formatPmsMoney(
                                  selectedBundle.enterprise_config.indicative_price_per_seat,
                                  selectedBundle.enterprise_config.currency_code
                                )} / seat / ${selectedBundle.enterprise_config.reference_period.toLowerCase()}`
                              : 'Contact Sales Only'
                            : monthly
                              ? `${formatPmsMoney(monthly.price_amount, monthly.currency_code)} / mo`
                              : '—'}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-text-primary">
                        {plan?.plan_code === 'ENTERPRISE'
                          ? `${selectedBundle.enterprise_config?.minimum_term_months || 24}-month prepaid term`
                          : annualAuto
                            ? `${formatPmsMoney(annualAuto.price_amount, annualAuto.currency_code)} / yr (${annualAuto.discount_percentage}% off)`
                            : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-text-secondary">
                        {cfg.cta_route ? cfg.cta_route : <span className="italic opacity-70">Deferred (Paddle V1)</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Version Lifecycle Registry */}
      <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Pricing Version History & Lifecycle</h3>
            <p className="text-xs text-text-secondary">
              Select a draft to edit or switch between historical published, superseded, and withdrawn snapshots.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="rounded border-border accent-accent"
              />
              <span>Show Archived</span>
            </label>
            {canCreate && (
              <button
                type="button"
                onClick={() => onOpenCreateModal(selectedVersionId)}
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Plus size={14} />
                <span>New / Clone Draft</span>
              </button>
            )}
          </div>
        </div>

        <div className="max-h-[348px] overflow-y-auto overflow-x-auto custom-scrollbar-vertical custom-scrollbar-horizontal-neutral">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-bg-surface border-b border-border text-text-secondary">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Version</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Validation</th>
                <th className="py-2.5 px-4 font-semibold">Source Sync</th>
                <th className="py-2.5 px-4 font-semibold">Currency / Rev</th>
                <th className="py-2.5 px-4 font-semibold">Updated</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibleVersions.map((v) => {
                const isSelected = v.id === selectedVersionId;
                return (
                  <tr
                    key={v.id}
                    className={isSelected ? 'bg-accent/5' : 'hover:bg-bg-primary/40'}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectVersion(v.id)}
                        className="text-left group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-text-primary group-hover:text-accent">
                            {v.version_code}
                          </span>
                          {isSelected && <Check size={12} className="text-accent" />}
                        </div>
                        <p className="text-[11px] text-text-secondary">{v.version_name}</p>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <PmsVersionStatusBadge status={v.status} />
                    </td>
                    <td className="py-3 px-4">
                      <PmsValidationStatusBadge status={v.validation_status} />
                    </td>
                    <td className="py-3 px-4">
                      <PmsReconciliationStatusBadge status={v.reconciliation_status} />
                    </td>
                    <td className="py-3 px-4 tabular-nums text-text-primary">
                      {v.currency_code} · rev {v.revision_number}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-text-secondary">
                      {formatPmsTimestamp(v.updated_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => onSelectVersion(v.id)}
                            className="px-2.5 py-1 rounded border border-border text-[11px] font-semibold text-text-primary hover:border-accent"
                          >
                            Open
                          </button>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            title="Clone into new draft"
                            disabled={busyAction}
                            onClick={() => onOpenCreateModal(v.id)}
                            className="p-1.5 rounded border border-border text-text-secondary hover:text-text-primary hover:border-accent"
                          >
                            <Copy size={12} />
                          </button>
                        )}
                        {canRestore && (v.status === 'WITHDRAWN' || v.status === 'SUPERSEDED' || v.status === 'ARCHIVED') && (
                          <button
                            type="button"
                            title="Restore as new draft"
                            disabled={busyAction}
                            onClick={() => void onRestoreAsDraft(v.id, v.version_code)}
                            className="p-1.5 rounded border border-border text-sky-600 dark:text-sky-400 hover:border-sky-500"
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                        {canArchive &&
                          ['DRAFT', 'VALIDATED', 'APPROVED', 'SUPERSEDED', 'WITHDRAWN'].includes(v.status) && (
                            <button
                              type="button"
                              title="Archive version"
                              disabled={busyAction}
                              onClick={() => void onArchiveVersion(v.id, v.version_code)}
                              className="p-1.5 rounded border border-border text-text-secondary hover:text-amber-600 hover:border-amber-500"
                            >
                              <Archive size={12} />
                            </button>
                          )}
                        {canDelete && (v.status === 'DRAFT' || v.status === 'SUPERSEDED') && (
                          <button
                            type="button"
                            title={
                              v.status === 'SUPERSEDED'
                                ? 'Permanently delete superseded version'
                                : 'Delete draft'
                            }
                            disabled={busyAction}
                            onClick={() => {
                              if (v.status === 'SUPERSEDED') {
                                setPendingDeleteVersion({
                                  id: v.id,
                                  versionCode: v.version_code,
                                  status: v.status
                                });
                              } else {
                                void onDeleteDraft(v.id, v.version_code, v.status);
                              }
                            }}
                            className="p-1.5 rounded border border-border text-text-secondary hover:text-rose-600 hover:border-rose-500"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Version-to-Version Offer Comparison */}
      <div className="rounded-xl border border-border bg-bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitCompare size={16} className="text-accent" />
            <div>
              <h3 className="text-sm font-bold text-text-primary">Version Offer Diff Comparison</h3>
              <p className="text-xs text-text-secondary">
                Compare commercial offer rates and renewal discounts across any two versions.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={baseCompareId}
              onChange={(e) => setBaseCompareId(e.target.value)}
              className="rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  Base: {v.version_code} ({v.status})
                </option>
              ))}
            </select>
            <select
              value={targetCompareId}
              onChange={(e) => setTargetCompareId(e.target.value)}
              className="rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  Target: {v.version_code} ({v.status})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleRunDiff()}
              disabled={compareLoading || !baseCompareId || !targetCompareId}
              className="px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {compareLoading ? 'Comparing...' : 'Compare Offers'}
            </button>
          </div>
        </div>

        {compareError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {compareError}
          </div>
        )}

        {comparisonRows && (
          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-primary border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2 px-3 font-semibold">Offer Code</th>
                  <th className="py-2 px-3 font-semibold">Base Price</th>
                  <th className="py-2 px-3 font-semibold">Target Price</th>
                  <th className="py-2 px-3 font-semibold">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparisonRows.map((row) => {
                  const bAmt = row.base ? Number(row.base.price_amount) : null;
                  const tAmt = row.target ? Number(row.target.price_amount) : null;
                  const delta = bAmt !== null && tAmt !== null ? Number((tAmt - bAmt).toFixed(2)) : null;
                  return (
                    <tr key={row.offer_code}>
                      <td className="py-2 px-3 font-mono font-semibold text-text-primary">{row.offer_code}</td>
                      <td className="py-2 px-3 tabular-nums text-text-secondary">
                        {row.base ? formatPmsMoney(row.base.price_amount, row.base.currency_code) : '—'}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-text-primary">
                        {row.target ? formatPmsMoney(row.target.price_amount, row.target.currency_code) : '—'}
                      </td>
                      <td
                        className={`py-2 px-3 tabular-nums font-semibold ${
                          delta === null || delta === 0
                            ? 'text-text-secondary'
                            : delta > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {delta === null ? '—' : delta === 0 ? 'No Change' : `${delta > 0 ? '+' : ''}${delta.toFixed(2)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation modal for permanently deleting a SUPERSEDED version */}
      {pendingDeleteVersion &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pms-delete-superseded-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !busyAction) {
                setPendingDeleteVersion(null);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-border bg-bg-surface shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 shrink-0">
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <h4 id="pms-delete-superseded-title" className="text-sm font-bold text-text-primary">
                      Permanently Delete Superseded Version?
                    </h4>
                    <p className="text-xs text-text-secondary mt-0.5 font-mono">
                      {pendingDeleteVersion.versionCode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setPendingDeleteVersion(null)}
                  className="p-1 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-primary"
                  aria-label="Close modal"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-4 space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  This will permanently remove superseded version{' '}
                  <strong className="text-text-primary font-mono">{pendingDeleteVersion.versionCode}</strong>,
                  all of its version-scoped offers/copy/feature rows, and its historical non-active publication record.
                </p>
                <p>
                  This action cannot be undone. Existing audit log entries remain preserved and a new audit entry for this deletion will be recorded.
                </p>
              </div>
              <div className="px-5 py-3.5 border-t border-border bg-bg-primary/40 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setPendingDeleteVersion(null)}
                  className="px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-xs font-semibold text-text-primary hover:border-accent disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    const target = pendingDeleteVersion;
                    setPendingDeleteVersion(null);
                    await onDeleteDraft(target.id, target.versionCode, target.status);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50"
                >
                  Delete Permanently
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
